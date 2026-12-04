// Background worker: reflect, curriculum, feedback, outline export. Runs
// under a single-instance lock; a queue entry's failure never stops the run.

import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, utimesSync, rmSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import {
  ConfigError,
  CONFIG_ERROR_RESULT_PREFIX,
  fsx,
  loadConfig,
  LockHeld,
  ModelNotConfigured,
  paths,
  ProviderError,
  QueueEntry as QueueEntrySchema,
  SKIPPED_BELOW_MIN_TOOL_USES,
  StateReadError,
  worldForCwd,
  writeHookSnapshot,
  type Config,
  type QueueEntry,
  type World,
} from "@sil/core";
import type { ChatFn } from "@sil/providers";
import { completeReflection, InvalidCriticOutput, reflectSession } from "@sil/critic";
import { compactUsageEvents, rebuild as rebuildScorecards, recordReflectRun, trimStreams } from "@sil/feedback";
import { entryPath, listQueue, listQueueStrict, loadEntry, moveEntry, pendingGenerationState, reflectedSessions, writeEntry, type Bucket } from "@sil/store";
import { DirLockTimeout, withDirLock } from "@sil/nudges";
import { readDoc, readRecords, saveDoc } from "@sil/statedb";
import { countToolUses } from "@sil/transcript";
import { run as curriculumRun } from "@sil/curriculum";
import { exportNew } from "./outline.ts";

export interface RunCounts { reflected: number; failed: number; skipped: number }
// `counts` holds the full totals when the id lists are a sample; it is absent
// on the in-process summary, where every list is complete.
/** `errors`: session id to the reason, for entries this pass moved to failed
 * because worker state of theirs could not be read (an unreadable
 * finalize-deferred.json). Absent when there were none. */
export interface RunSummary { reflected: string[]; failed: string[]; skipped: string[]; curriculum: Record<string, unknown>; duration_s: number; locked?: boolean; counts?: RunCounts; errors?: Record<string, string> }
export interface WorkerStatus { lock_held: boolean; lock_pid: number | null; pending: number; done: number; failed: number; last_run: string | null; last_summary: RunSummary | null; last_curriculum: Record<string, string>; world?: string }
export interface RunOnceOptions { worldName?: string; reflect?: boolean; curriculum?: boolean; chat?: ChatFn }

export const MAX_ATTEMPTS = 3;

// --- lock --------------------------------------------------------------------

function readPid(path: string): number | null {
  const text = fsx.readTextOr(path, "").trim();
  if (!text) return null;
  const pid = Number.parseInt(text, 10);
  return Number.isFinite(pid) ? pid : null;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    return err.code === "EPERM"; // exists, owned by someone else
  }
}

// The file is created empty and its pid written a moment later, so an empty lock
// file can be a live acquire microseconds old. Re-read before calling it a
// leftover; a crash between the two writes costs this long, once.
const PID_SETTLE_TRIES = 5;
const PID_SETTLE_MS = 10;
// A reclaim mutex is held across a read, an unlink and a create, so a file older
// than this is a leftover from a process that died inside that section. Set far
// above any plausible stall: taking a mutex that is still live is what produces
// two holders, and the only cost of waiting too long is one skipped worker run.
const RECLAIM_MUTEX_STALE_MS = 60_000;

/** Create `path` holding `text`, or return false when it already exists.
 *
 * The exclusive create is the only way ownership is ever taken: it is one
 * atomic operation, so two processes racing for the same free path cannot both
 * win. Reading and then writing left a window in which both read "free". */
function createExclusive(path: string, text: string): boolean {
  let fd: number;
  try {
    fd = openSync(path, "wx");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
  return true;
}

/** The pid in the lock file once it has stopped being empty, or null.
 *
 * Reclaiming on the first empty read is how two processes both end up holding
 * the lock: one is between its create and its write, the other calls the file
 * abandoned and takes it. */
function settledPid(path: string): number | null {
  for (let i = 0; i < PID_SETTLE_TRIES; i++) {
    const pid = readPid(path);
    if (pid !== null) return pid;
    if (!fsx.exists(path)) return null;
    Bun.sleepSync(PID_SETTLE_MS);
  }
  return readPid(path);
}

/** Take the right to reclaim a crashed lock, or return false.
 *
 * A reclaimer that loses this does not get the lock. Losing is the correct
 * answer: the winner is about to become the holder. */
function takeReclaimMutex(mutex: string): boolean {
  if (createExclusive(mutex, String(process.pid))) return true;
  let ageMs: number;
  try {
    ageMs = Date.now() - statSync(mutex).mtimeMs;
  } catch {
    return createExclusive(mutex, String(process.pid)); // vanished between the two calls
  }
  if (ageMs < RECLAIM_MUTEX_STALE_MS) return false;
  try {
    unlinkSync(mutex);
  } catch {
    // another reclaimer cleared it first
  }
  return createExclusive(mutex, String(process.pid));
}

/** Single-instance guard on `paths.workerLockFile()`. A lock file whose
 * recorded pid is no longer alive, missing, or empty is reclaimed. */
export class Lock {
  private readonly path: string;

  constructor() {
    this.path = paths.workerLockFile();
  }

  /** Take the lock, or throw LockHeld.
   *
   * Ownership is only ever taken by the exclusive create, on both the fast path
   * and the reclaim path, so it is never decided by timing. */
  acquire(): void {
    fsx.ensureDir(dirname(this.path));
    if (createExclusive(this.path, String(process.pid))) return;
    const pid = settledPid(this.path);
    if (pid !== null && pidAlive(pid)) throw new LockHeld(`worker lock held: ${this.path}`);

    // A crashed worker's file: no pid, an unparsable one, or a dead one.
    // Removing it is the one step that must never run twice at once, so the
    // reclaim runs behind a second exclusive create. Before this, every
    // reclaimer wrote its own pid and slept a fixed 60ms to see whose write
    // came last; a process descheduled for longer than that sleep wrote after
    // the earlier winner had already checked, and both held the lock. Measured
    // on CI, 8 racing processes, 2 holders.
    const mutex = `${this.path}.reclaim`;
    if (!takeReclaimMutex(mutex)) throw new LockHeld(`worker lock held: ${this.path}`);
    try {
      // Re-read under the mutex: the holder may have changed since the check
      // above, and a live lock must never be unlinked.
      const current = settledPid(this.path);
      if (current !== null && pidAlive(current)) throw new LockHeld(`worker lock held: ${this.path}`);
      // A mutex old enough to look abandoned can be taken from under us. Check
      // it here so a stalled reclaimer cannot unlink the new holder's lock.
      if (readPid(mutex) !== process.pid) throw new LockHeld(`worker lock held: ${this.path}`);
      try {
        unlinkSync(this.path);
      } catch {
        // already gone
      }
      // A process on the fast path can create the lock in the moment between
      // the unlink and this create. It then owns it and this one does not.
      if (!createExclusive(this.path, String(process.pid))) throw new LockHeld(`worker lock held: ${this.path}`);
    } finally {
      // Only ours. Clearing a mutex another process now holds would let a third
      // one into the reclaim alongside it.
      if (readPid(mutex) === process.pid) {
        try {
          unlinkSync(mutex);
        } catch {
          // already gone
        }
      }
    }
  }

  release(): void {
    // Truncate first. If the unlink then fails, what is left reads as free.
    try {
      writeFileSync(this.path, "", "utf8");
    } catch {
      // no lock file to truncate
    }
    try {
      unlinkSync(this.path);
    } catch {
      // already gone
    }
  }

  static held(): boolean {
    const pid = readPid(paths.workerLockFile());
    return pid !== null && pidAlive(pid);
  }
}

export async function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const lock = new Lock();
  lock.acquire();
  try {
    return await fn();
  } finally {
    lock.release();
  }
}

// --- queue helpers -------------------------------------------------------------

// The lock the Stop/SessionEnd hooks hold while they read-modify-write the
// pending row (apps/hook/src/queue.ts sessionLock). Same path, so the worker's
// compare-and-swap below cannot interleave with a hook's write.
const SESSION_LOCK_DIR = "lock.lockdir";

function withSessionLock<T>(sessionId: string, fn: () => T): T {
  const dir = paths.sessionDir(sessionId);
  mkdirSync(dir, { recursive: true });
  return withDirLock(join(dir, SESSION_LOCK_DIR), fn);
}

/** Move the entry the worker read into a terminal bucket, as a
 * compare-and-swap on its generation: a Stop that rewrote the pending row
 * while the critic ran is newer work, so that row stays pending, with its
 * session dir, and this returns false. A row another writer already moved
 * out of pending is left where it went, dir included, and this returns false.
 *
 * `done` reaps the session dir. `failed` keeps it: for a DeepSeek Harness
 * session it holds the only transcript copy, and `sil queue requeue` needs it
 * to retry. reapStaleSessionDirs drops a failed session's dir once it has sat
 * ABANDONED_AFTER_DAYS untouched, which is the retry window. */
export function moveToTerminal(entry: QueueEntry, to: "done" | "failed", result: string): boolean {
  const moved = withSessionLock(entry.session_id, () => {
    const state = pendingGenerationState(entry);
    if (state === "gone") {
      // Another writer already retired the row (the OpenClaw scan moves a row
      // it cannot decode to failed). Writing done too would leave the session
      // in two buckets, and reaping would drop the dir that failed keeps.
      return false;
    }
    if (state === "changed") {
      // A reflection written for the row as read covers only the work up to
      // that read. The dedup check in reflectPending counts a reflection
      // written at or after first_stop as covering the row, so move first_stop
      // past now: the newer Stop's work gets its own reflection.
      const current = to === "done" ? loadEntry("pending", entry.session_id) : null;
      if (current !== null) writeEntry("pending", { ...current, first_stop: new Date(Date.now() + 1).toISOString() });
      return false;
    }
    moveEntry(entry, "pending", to, result);
    if (to === "done") reapSessionDir(entry.session_id);
    // The retry window runs ABANDONED_AFTER_DAYS from the failure, not from
    // the dir's last change.
    else touchSessionDir(entry.session_id);
    return true;
  });
  if (!moved) log({ action: "finalize", session_id: entry.session_id, result: `superseded: pending row changed or left the queue since it was read (not ${to})` });
  return moved;
}

/** Write `next`, the worker's update of the pending row it read as `seen`.
 * When a hook rewrote the row in between, only the worker's own fields
 * (attempts, result) go onto the newer row, so the hook's Stop survives. */
export function rewritePending(seen: QueueEntry, next: QueueEntry): void {
  withSessionLock(seen.session_id, () => {
    const current = pendingGenerationState(seen) === "changed" ? loadEntry("pending", seen.session_id) : null;
    writeEntry("pending", current === null ? next : { ...current, attempts: next.attempts, result: next.result });
  });
}

// A finalize the worker could not apply because a hook held the session lock
// past the wait. It records the row as read, so the next pass can still run
// the compare-and-swap against that generation instead of guessing.
const FINALIZE_DEFERRED = "finalize-deferred.json";

interface DeferredFinalize {
  entry: QueueEntry;
  to: "done" | "failed";
  result: string;
}

/** moveToTerminal, except that a busy session lock defers the move to the
 * next pass instead of throwing: the work already done must not be lost or
 * turned into a failure, and one locked session must not stop the pass. */
function finalize(entry: QueueEntry, to: "done" | "failed", result: string): "moved" | "superseded" | "deferred" {
  try {
    return moveToTerminal(entry, to, result) ? "moved" : "superseded";
  } catch (e) {
    if (!(e instanceof DirLockTimeout)) throw e;
    const deferred: DeferredFinalize = { entry, to, result };
    fsx.writeJson(join(paths.sessionDir(entry.session_id), FINALIZE_DEFERRED), deferred);
    log({ action: "finalize", session_id: entry.session_id, result: `deferred: session lock busy, ${to} applied next pass` });
    return "deferred";
  }
}

function readDeferredFinalize(sessionId: string): DeferredFinalize | null {
  const path = join(paths.sessionDir(sessionId), FINALIZE_DEFERRED);
  if (!fsx.exists(path)) return null;
  const raw = JSON.parse(readFileSync(path, "utf8")) as { entry: unknown; to: unknown; result: unknown };
  if ((raw.to !== "done" && raw.to !== "failed") || typeof raw.result !== "string") {
    throw new Error(`malformed ${path}: to=${JSON.stringify(raw.to)}`);
  }
  return { entry: QueueEntrySchema.parse(raw.entry), to: raw.to, result: raw.result };
}

/** rewritePending, or false when the session lock stays busy: the row is
 * left as it was and the next pass retries it. */
function tryRewritePending(seen: QueueEntry, next: QueueEntry): boolean {
  try {
    rewritePending(seen, next);
    return true;
  } catch (e) {
    if (!(e instanceof DirLockTimeout)) throw e;
    log({ action: "reflect", session_id: seen.session_id, result: "session lock busy, pending row left unchanged" });
    return false;
  }
}

function touchSessionDir(sessionId: string): void {
  const now = new Date();
  try {
    utimesSync(paths.sessionDir(sessionId), now, now);
  } catch {
    // no session dir: nothing to keep
  }
}

/** Empties the session dir. The dir and its lock stay, so a hook waiting on
 * that lock still has a parent to create it in; reapStaleSessionDirs drops
 * the empty dir later. Call with the session lock held. */
export function reapSessionDir(sessionId: string): void {
  const dir = paths.sessionDir(sessionId);
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (name !== SESSION_LOCK_DIR) rmSync(join(dir, name), { recursive: true, force: true });
  }
  log({ action: "reap_session_dir", session_id: sessionId, result: "removed" });
}

/** Catch session dirs whose queue entry never closed (crash, manual
 * deletion), emptied dirs of done sessions, and failed sessions' dirs past
 * their retry window. Never a pending session's dir. Bounded per run so a
 * huge backlog cannot stall a worker pass. */
export function reapStaleSessionDirs(now: Date, maxAgeDays = ABANDONED_AFTER_DAYS, limit = 500): number {
  const root = join(paths.stateDir(), "sessions");
  let names: string[];
  try {
    names = readdirSync(root).sort();
  } catch {
    return 0;
  }
  const cutoff = now.getTime() - maxAgeDays * 86_400_000;
  let removed = 0;
  for (const name of names) {
    if (removed >= limit) break;
    const p = join(root, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (!st.isDirectory()) continue;
    // A pending session still needs its dir (a kept transcript, the hook
    // lock) however old it is.
    if (fsx.exists(join(paths.queueDir("pending"), `${name}.json`))) continue;
    if (st.mtimeMs < cutoff) {
      rmSync(p, { recursive: true, force: true });
      removed += 1;
    }
  }
  if (removed) log({ action: "reap_stale_sessions", result: `removed ${removed}` });
  return removed;
}

/** Keep only the newest `keep` entries (by last_stop) in a queue bucket so
 * done/failed cannot grow without bound. */
export function pruneQueueBucket(bucket: Bucket, keep = 500): number {
  const entries = listQueue(bucket);
  if (entries.length <= keep) return 0;
  const sorted = [...entries].sort((a, b) => (a.last_stop < b.last_stop ? 1 : a.last_stop > b.last_stop ? -1 : 0));
  const stale = sorted.slice(keep);
  for (const e of stale) {
    try {
      rmSync(entryPath(bucket, e.session_id), { force: true });
    } catch {
      // already gone
    }
  }
  log({ action: "prune_queue", bucket, result: `removed ${stale.length}` });
  return stale.length;
}

export function skipSession(sessionId: string): boolean {
  const entry = loadEntry("pending", sessionId);
  if (entry === null) return false;
  moveToTerminal(entry, "done", "skipped by operator");
  return true;
}

// A transcript that is not on disk is not a broken reflection: Claude Code
// writes none for `claude --print --no-session-persistence`, and an old one
// can be cleaned up before the worker gets to it. Either way there is nothing
// to read, so the entry retires as skipped and `failed` keeps meaning
// "reflection ran and broke".
const NO_TRANSCRIPT = "skipped: transcript not persisted";

// A transcript untouched this long belongs to a session that is over, so a
// count below the threshold is final for it. Without that cutoff a short
// session that never set `ended` stayed pending for ever and every worker run
// re-read its transcript: 482 of 487 pending entries, 155 MB re-parsed per run.
// Same window as reapStaleSessionDirs, which drops the session dir anyway.
export const ABANDONED_AFTER_DAYS = 7;

export function eligible(entry: QueueEntry, cfg: Config, now: Date): [boolean, string] {
  if (!fsx.exists(entry.transcript_path)) return [false, NO_TRANSCRIPT];
  const mtime = fsx.mtimeMs(entry.transcript_path);
  if (mtime === null) return [false, NO_TRANSCRIPT];

  const idleOk = entry.ended || (now.getTime() - mtime) / 60_000 >= cfg.worker.idle_minutes;
  if (!idleOk) return [false, "not idle"];

  if ((entry.tool_uses || countToolUses(entry.transcript_path)) < cfg.worker.min_tool_uses) {
    // "skipped:" makes the verdict terminal in reflectPending. Keep the soft
    // verdict while the session can still come back and pass the bar.
    const closed = entry.ended || now.getTime() - mtime >= ABANDONED_AFTER_DAYS * 86_400_000;
    if (!closed) return [false, "below min_tool_uses"];
    // The stored count can lag the transcript: SessionEnd marks a session
    // ended without scanning, and an oversized line defers the rest of the
    // file. Retiring is final, so count the file itself once before it.
    if (countToolUses(entry.transcript_path) < cfg.worker.min_tool_uses) return [false, SKIPPED_BELOW_MIN_TOOL_USES];
  }
  return [true, "eligible"];
}

// --- run -----------------------------------------------------------------------

function isTransient(e: unknown): boolean {
  return e instanceof ProviderError || e instanceof ConfigError || e instanceof InvalidCriticOutput;
}

// The web UI polls worker.status every 5 seconds, so the file it reads keeps
// counts plus a sample of session ids. A full backlog pass wrote one id per
// entry and pushed the payload to 19 KB.
export const STATUS_SUMMARY_IDS = 25;

export function sampleSummary(summary: RunSummary): RunSummary {
  return {
    ...summary,
    reflected: summary.reflected.slice(0, STATUS_SUMMARY_IDS),
    failed: summary.failed.slice(0, STATUS_SUMMARY_IDS),
    skipped: summary.skipped.slice(0, STATUS_SUMMARY_IDS),
    counts: { reflected: summary.reflected.length, failed: summary.failed.length, skipped: summary.skipped.length },
  };
}

export async function runOnce(cfg?: Config, opts: RunOnceOptions = {}): Promise<RunSummary> {
  const config = cfg ?? loadConfig();
  const started = Date.now();
  const summary: RunSummary = { reflected: [], failed: [], skipped: [], curriculum: {}, duration_s: 0 };
  const sessionWorlds = new Map<string, string>();

  try {
    await withLock(async () => {
      writeHookSnapshot(config);
      const now = new Date();
      const worlds = config.worlds.filter((w) => opts.worldName === undefined || w.name === opts.worldName);
      const worldByName = new Map(config.worlds.map((w) => [w.name, w]));

      if (opts.reflect ?? true) {
        await reflectPending(config, worldByName, opts.worldName, now, opts.chat, summary, sessionWorlds);
      }

      reapStaleSessionDirs(now);
      pruneQueueBucket("done");
      pruneQueueBucket("failed");
      // Row deletes in loop state; a failure is logged and the run goes on.
      try {
        const droppedEvents = compactUsageEvents(config, now);
        if (droppedEvents) log({ action: "compact_usage_events", result: `dropped ${droppedEvents}` });
      } catch (e) {
        log({ action: "compact_usage_events", result: `failed: ${(e as Error).message}` });
      }
      try {
        const trimmed = trimStreams();
        if (trimmed.hook_runs + trimmed.nudge_fires + Object.values(trimmed.payload_samples).reduce((a, b) => a + b, 0) > 0) {
          log({ action: "trim_streams", result: trimmed });
        }
      } catch (e) {
        log({ action: "trim_streams", result: `failed: ${(e as Error).message}` });
      }

      for (const world of worlds) {
        await runCurriculumIfDue(world, config, opts.curriculum ?? true, now, summary);
        try {
          rebuildScorecards(world, config);
        } catch (e) {
          log({ action: "feedback", world: world.name, result: `failed: ${(e as Error).message}` });
        }
        if (world.outline) {
          try {
            await exportNew(world, config);
          } catch (e) {
            log({ action: "outline", world: world.name, result: `failed: ${(e as Error).message}` });
          }
        }
      }

      summary.duration_s = Math.round(((Date.now() - started) / 1000) * 1000) / 1000;
      const lastRun = fsx.nowIso();
      saveDoc("worker_status", null, {
        last_run: lastRun,
        last_summary: sampleSummary(summary),
        by_world: byWorld(worlds.map((w) => w.name), summary, sessionWorlds, lastRun),
      });
      log({ action: "run", reflected: summary.reflected.length, failed: summary.failed.length, skipped: summary.skipped.length });
    });
  } catch (e) {
    if (e instanceof LockHeld) return { reflected: [], failed: [], skipped: [], curriculum: {}, duration_s: 0, locked: true };
    throw e;
  }
  return summary;
}

/** Completes a reflection whose critic run was interrupted after the file was
 * written: the feedback lines and inbox lesson it stored (completeReflection)
 * and this session's reflect run, which is appended only when no run of this
 * session in this world is on record at or after the entry's first stop. A
 * finished duplicate writes nothing. Returns what was replayed, for the queue
 * entry's result, or null when there was nothing to do. */
function completeInterruptedReflection(world: string, sessionId: string, writtenAt: number, firstStopMs: number): string | null {
  const since = Math.min(writtenAt, Number.isFinite(firstStopMs) ? firstStopMs : writtenAt);
  const completed = completeReflection(world, sessionId, since);
  if (completed === null) return null;
  const parts: string[] = [];
  if (!completed.replayable) parts.push("its feedback predates replay and was not checked");
  if (completed.feedback_replayed > 0) parts.push(`replayed ${completed.feedback_replayed} feedback line(s)`);
  if (completed.lesson_replayed) parts.push("replayed its lesson");

  const runs = readRecords("reflect_runs", "tolerant").records;
  const hasRun = runs.some((r) => {
    if (r["world"] !== world || r["session_id"] !== sessionId) return false;
    const at = Date.parse(String(r["ts"] ?? ""));
    return Number.isFinite(at) && at >= since;
  });
  if (!hasRun) {
    // The second of two places a run is recorded: the critic did finish for
    // this session, the crash only cost its record. Timestamped at the
    // reflection, so a rate window counts it where the first run would have.
    recordReflectRun({ ts: new Date(completed.created_ms).toISOString(), world, session_id: sessionId, recorded: true, pattern: completed.pattern });
    parts.push("recorded its reflect run");
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

async function reflectPending(
  cfg: Config,
  worldByName: Map<string, World>,
  worldName: string | undefined,
  now: Date,
  chat: ChatFn | undefined,
  summary: RunSummary,
  sessionWorlds: Map<string, string>,
): Promise<void> {
  // Per world, read once and only when an entry gets as far as reflecting: a
  // full listing of the reflections directory is not free, and most runs walk
  // past entries that are not idle yet.
  const already = new Map<string, Map<string, number>>();
  const reflectedIn = (name: string): Map<string, number> => {
    let seen = already.get(name);
    if (!seen) {
      seen = reflectedSessions(name);
      already.set(name, seen);
    }
    return seen;
  };

  // A world that just raised ModelNotConfigured will raise the identical
  // error for every other entry of that world this pass: the model role
  // resolution it failed on depends only on llm.yaml and the world, never on
  // the session. Recorded here so the rest of this pass skips straight past
  // them instead of repeating the same failing call once per entry.
  const configBrokenWorlds = new Set<string>();

  // One pass is bounded, like a curriculum tick: a backlog of sessions put back
  // in line costs a provider session each and would otherwise hold the worker
  // lock for hours. Entries past the budget stay pending, unread, for the next
  // pass: they are not skipped in the summary, because nothing was decided.
  const maxSessions = cfg.worker.reflect_max_sessions;
  const deadline = cfg.worker.reflect_max_minutes > 0 ? now.getTime() + cfg.worker.reflect_max_minutes * 60_000 : undefined;
  let attempted = 0;

  for (let entry of listQueue("pending")) {
    if (worldName !== undefined && entry.world !== worldName) continue;
    sessionWorlds.set(entry.session_id, entry.world);

    // A finalize a busy session lock pushed to this pass. The compare-and-swap
    // runs against the row as it was read then; a row a Stop rewrote since is
    // newer work and goes through the normal path below.
    let deferred: DeferredFinalize | null;
    try {
      deferred = readDeferredFinalize(entry.session_id);
    } catch (e) {
      // Skipping it every pass left the session pending forever with nothing
      // to show for it. It goes to failed instead, naming the error, and the
      // file stays in the kept session dir as evidence. Not finalize(): its
      // lock-busy path would overwrite that file.
      const reason =
        `failed: ${FINALIZE_DEFERRED} cannot be read: ${(e as Error).message}`.slice(0, 300) +
        `; file kept in the session dir, remove it before sil queue requeue`;
      let moved = false;
      try {
        moved = moveToTerminal(entry, "failed", reason);
      } catch (err) {
        if (!(err instanceof DirLockTimeout)) throw err;
      }
      (moved ? summary.failed : summary.skipped).push(entry.session_id);
      if (moved) summary.errors = { ...summary.errors, [entry.session_id]: reason };
      log({ action: "finalize", session_id: entry.session_id, result: moved ? reason : `skipped: session lock busy; ${reason}` });
      continue;
    }
    if (deferred !== null) {
      const outcome = finalize(deferred.entry, deferred.to, deferred.result);
      if (outcome === "deferred") {
        summary.skipped.push(entry.session_id);
        continue;
      }
      rmSync(join(paths.sessionDir(entry.session_id), FINALIZE_DEFERRED), { force: true });
      if (outcome === "moved") {
        (deferred.to === "failed" ? summary.failed : summary.skipped).push(entry.session_id);
        log({ action: "reflect", session_id: entry.session_id, result: `deferred ${deferred.to} applied: ${deferred.result}` });
        continue;
      }
      const current = loadEntry("pending", entry.session_id);
      if (current === null) continue;
      entry = current;
    }

    const world = worldByName.get(entry.world);
    if (world === undefined) {
      const reason = `failed: unknown world ${JSON.stringify(entry.world)}`;
      finalize(entry, "failed", reason);
      summary.failed.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: reason });
      continue;
    }

    // The queue entry's world was decided by a hook from a snapshot that may
    // be stale, torn, or written by an older hook that fell back to "default".
    // Its transcript goes to that world's model, so ownership is re-checked
    // against the live config first and a mismatch never reaches a provider.
    // A relative or empty cwd would resolve against the worker's own cwd.
    // An operator's explicit world (`sil openclaw --world`) owns the entry by
    // choice; the unknown-world check above already covers a removed world.
    const forced = entry.world_forced === true;
    let owner: string | null = forced ? entry.world : null;
    if (!forced && isAbsolute(entry.cwd)) {
      try {
        owner = worldForCwd(cfg, entry.cwd).name;
      } catch (err) {
        if (!(err instanceof ConfigError)) throw err;
      }
    }
    if (owner !== entry.world) {
      const reason =
        owner === null
          ? `failed: no world owns cwd ${JSON.stringify(entry.cwd)}, queued under world ${JSON.stringify(entry.world)}`
          : `failed: cwd ${JSON.stringify(entry.cwd)} belongs to world ${JSON.stringify(owner)}, queued under world ${JSON.stringify(entry.world)}`;
      moveToTerminal(entry, "failed", reason);
      summary.failed.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: reason });
      continue;
    }

    if (configBrokenWorlds.has(entry.world)) {
      summary.skipped.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: "skipped: model not configured, not retried this pass" });
      continue;
    }

    const [ok, reason] = eligible(entry, cfg, now);
    if (!ok) {
      if (reason.startsWith("failed")) {
        finalize(entry, "failed", reason);
        summary.failed.push(entry.session_id);
      } else if (reason.startsWith("skipped")) {
        // Nothing here will ever become reflectable, so the entry leaves the
        // queue instead of being re-read on every run.
        finalize(entry, "done", reason);
        summary.skipped.push(entry.session_id);
      } else {
        summary.skipped.push(entry.session_id);
      }
      log({ action: "reflect", session_id: entry.session_id, result: reason });
      continue;
    }

    // A reflection this world already holds for this session, written after the
    // entry's first stop, covers exactly this work: a re-queued session, a
    // replayed hook payload, or a crash between the reflection write and the
    // queue move. Reflecting again doubles the session's weight behind its
    // pattern and buys a promotion with one event. An older reflection does not
    // count: a resumed session keeps its id and the new work is new evidence.
    const writtenAt = reflectedIn(entry.world).get(entry.session_id);
    if (writtenAt !== undefined && !(writtenAt < Date.parse(entry.first_stop))) {
      // The reflection file is written before its feedback lines, its lesson
      // and the reflect run below. A crash in between left those missing, and
      // a plain "done" here would lose them for good, so they are completed
      // from what the reflection stored, once, without a second critic call.
      let done = "done: a reflection for this session already exists";
      try {
        const completed = completeInterruptedReflection(entry.world, entry.session_id, writtenAt, Date.parse(entry.first_stop));
        if (completed) done = `${done}; ${completed}`;
      } catch (e) {
        const err = e as Error;
        const reason = `could not complete the existing reflection: ${err.constructor.name}: ${err.message}`.slice(0, 300);
        log({ action: "reflect-complete-failed", session_id: entry.session_id, error: reason });
        // Retried on the next pass: completing costs no model call. A reason
        // that never clears ends as done after MAX_ATTEMPTS, as before.
        if (entry.attempts + 1 < MAX_ATTEMPTS) {
          tryRewritePending(entry, { ...entry, attempts: entry.attempts + 1, result: reason });
          summary.skipped.push(entry.session_id);
          continue;
        }
        done = `${done}; ${reason}`;
      }
      finalize(entry, "done", done);
      summary.skipped.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: done });
      continue;
    }

    if (maxSessions > 0 && attempted >= maxSessions) {
      log({ action: "reflect", result: `over the reflection budget of ${maxSessions} session(s); the rest wait for the next pass` });
      break;
    }
    if (deadline !== undefined && Date.now() >= deadline) {
      log({ action: "reflect", result: "over the reflection time budget; the rest wait for the next pass" });
      break;
    }
    attempted += 1;
    try {
      const result = await reflectSession(entry, { cfg, world, chat });
      if (result.recorded) reflectedIn(entry.world).set(entry.session_id, Date.now());
      // The one place a critic outcome is finalised: recorded or not, this
      // session's critic run finished, so it counts in the scorecard rate
      // denominator. Never reached for a session `eligible` skipped before
      // the critic ran. Its own try/catch: a failed append here is a lost
      // rate sample, not a lost reflection, and must never turn a critic run
      // that already succeeded into a `failed` queue entry.
      try {
        recordReflectRun({ ts: new Date().toISOString(), world: entry.world, session_id: entry.session_id, recorded: result.recorded, pattern: result.pattern });
      } catch (e) {
        const err = e as Error;
        log({ action: "reflect-run-log-failed", session_id: entry.session_id, error: `${err.constructor.name}: ${err.message}`.slice(0, 300) });
      }
      const outcome = result.recorded ? `recorded:${result.pattern}` : result.reason || "not recorded";
      finalize(entry, "done", outcome);
      summary.reflected.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: "done" });
    } catch (e) {
      const err = e as Error;
      const reason = `failed: ${err.constructor.name}: ${err.message}`.slice(0, 300);

      if (e instanceof ModelNotConfigured) {
        // An operator mistake, not a transient outage: nothing about the next
        // attempt will differ until llm.yaml changes, so this must not burn
        // one of MAX_ATTEMPTS the way a flaky provider does. The entry stays
        // pending exactly as it was, every session recorded before the
        // operator fixes config survives, and the rest of this world's
        // entries are skipped above instead of repeating the same failure.
        const updated = { ...entry, result: `${CONFIG_ERROR_RESULT_PREFIX} ${reason}` };
        tryRewritePending(entry, updated);
        configBrokenWorlds.add(entry.world);
        summary.skipped.push(entry.session_id);
        log({ action: "reflect", session_id: entry.session_id, result: `config error, not retried: ${reason}` });
        continue;
      }

      if (isTransient(e) && entry.attempts + 1 < MAX_ATTEMPTS) {
        // Provider down: keep the session queued so the next run retries
        // once the operator fixes it.
        const updated = { ...entry, attempts: entry.attempts + 1, result: reason };
        tryRewritePending(entry, updated);
        summary.skipped.push(entry.session_id);
        log({ action: "reflect", session_id: entry.session_id, result: `retry later (${updated.attempts}/${MAX_ATTEMPTS}): ${reason}` });
        continue;
      }
      finalize(entry, "failed", reason);
      summary.failed.push(entry.session_id);
      log({ action: "reflect", session_id: entry.session_id, result: reason });
    }
  }
}

async function runCurriculumIfDue(world: World, cfg: Config, curriculumEnabled: boolean, now: Date, summary: RunSummary): Promise<void> {
  const marker = join(paths.stateDir(), `last-curriculum-${world.name}`);
  if (!curriculumEnabled || !curriculumDue(marker, cfg.worker.curriculum_interval_minutes, now)) return;
  try {
    const report = await curriculumRun(world, cfg, { apply: true, ...curriculumBudget(cfg) });
    summary.curriculum[world.name] = report as unknown as Record<string, unknown>;
  } catch (e) {
    summary.curriculum[world.name] = { error: (e as Error).message };
  }
  fsx.ensureDir(dirname(marker));
  writeFileSync(marker, now.toISOString(), "utf8");
}

/** What one curriculum tick may spend, from the worker config. Extracted so a
 * test can lock the mapping: a per-pattern provider call can take minutes, so
 * the deadline is what actually bounds the run, the count only stops the queue
 * from growing. */
export function curriculumBudget(cfg: Config, now = Date.now()): { maxAttempts: number; deadline?: number } {
  const minutes = cfg.worker.curriculum_max_minutes;
  return {
    maxAttempts: cfg.worker.curriculum_max_patterns,
    deadline: minutes > 0 ? now + minutes * 60_000 : undefined,
  };
}

function curriculumDue(markerPath: string, intervalMinutes: number, now: Date): boolean {
  const mtime = fsx.mtimeMs(markerPath);
  if (mtime === null) return true;
  return (now.getTime() - mtime) / 60_000 >= intervalMinutes;
}

function log(payload: Record<string, unknown>): void {
  const line = { ts: fsx.nowIso(), ...payload };
  fsx.appendLine(paths.logFile("worker"), JSON.stringify(line));
}

// --- status: strict reads ------------------------------------------------------
// What status() reports is shown as the worker's state, so each input is read
// once and either answers truly or raises StateReadError. Absence (no status
// file, no lock, no state dir) is a real answer. The lock itself keeps the
// tolerant readPid above: acquire and release race other writers on purpose.

/** The lock's pid, read once: null when there is no lock file, or when it is
 * still empty (an acquire between its create and its write). */
function statusLockPid(path: string): number | null {
  let text: string | null;
  try {
    text = fsx.readTextIfPresent(path);
  } catch (err) {
    throw new StateReadError(`worker lock cannot be read (${fsx.errnoCode(err)})`);
  }
  if (text === null) return null;
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) throw new StateReadError("worker lock does not hold a pid");
  return Number.parseInt(t, 10);
}

/** The last run's record, or nulls when the worker never wrote one. A
 * legacy file that cannot be imported, or an import still in progress, throws. */
function statusLastRun(world?: string): { last_run: string | null; last_summary: RunSummary | null } {
  const raw = readDoc("worker_status", null, "strict");
  if (raw === null) return { last_run: null, last_summary: null };
  if (typeof raw !== "object" || Array.isArray(raw)) throw new StateReadError("the worker status is not a status record");
  if (world !== undefined) {
    const stored = (raw as { by_world?: unknown }).by_world;
    // A status written before by_world existed has no record for any world.
    if (stored === undefined) return { last_run: null, last_summary: null };
    if (stored === null || typeof stored !== "object" || Array.isArray(stored)) throw new StateReadError("the worker status has a by_world that is not a record");
    if (!Object.hasOwn(stored, world)) return { last_run: null, last_summary: null };
    const run = (stored as Record<string, unknown>)[world];
    if (!isWorldRun(run)) throw new StateReadError(`the worker status record of world ${JSON.stringify(world)} is malformed`);
    return { last_run: run.last_run, last_summary: run.last_summary };
  }
  const rec = raw as { last_run?: unknown; last_summary?: unknown };
  const lastRun = rec.last_run ?? null;
  const lastSummary = rec.last_summary ?? null;
  if (lastRun !== null && typeof lastRun !== "string") throw new StateReadError("the worker status has a last_run that is not a time");
  if (lastSummary !== null && (typeof lastSummary !== "object" || Array.isArray(lastSummary))) {
    throw new StateReadError("the worker status has a last_summary that is not a record");
  }
  return { last_run: lastRun, last_summary: lastSummary as RunSummary | null };
}

interface WorldRun { last_run: string; last_summary: RunSummary }

/** This run's record for each world it covered, merged over the stored
 * records of worlds it did not cover, so a gateway held to one world can show
 * that world's last run without the sessions of any other. */
function byWorld(covered: string[], summary: RunSummary, sessionWorlds: Map<string, string>, lastRun: string): Record<string, WorldRun> {
  const prior = readDoc("worker_status", null, "tolerant");
  const out: Record<string, WorldRun> = {};
  const stored = prior === null ? null : prior["by_world"];
  if (stored !== null && typeof stored === "object" && !Array.isArray(stored)) {
    for (const [name, run] of Object.entries(stored as Record<string, unknown>)) {
      if (isWorldRun(run)) out[name] = run;
    }
  }
  for (const name of covered) {
    const own = (ids: string[]) => ids.filter((id) => sessionWorlds.get(id) === name);
    const curriculum = Object.hasOwn(summary.curriculum, name) ? { [name]: summary.curriculum[name] } : {};
    out[name] = {
      last_run: lastRun,
      last_summary: sampleSummary({
        reflected: own(summary.reflected), failed: own(summary.failed), skipped: own(summary.skipped),
        curriculum, duration_s: summary.duration_s,
      }),
    };
  }
  return out;
}

function isWorldRun(value: unknown): value is WorldRun {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const run = value as Record<string, unknown>;
  const summary = run["last_summary"];
  return typeof run["last_run"] === "string" && summary !== null && typeof summary === "object" && !Array.isArray(summary);
}

/** When each world's curriculum last ran, from its marker's mtime. A marker
 * removed between the listing and its stat is skipped: it moved on. */
function statusLastCurriculum(dir: string): Record<string, string> {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return {};
    throw new StateReadError(`the state dir cannot be listed (${fsx.errnoCode(err)})`);
  }
  const out: Record<string, string> = {};
  for (const name of names.sort()) {
    if (!name.startsWith("last-curriculum-")) continue;
    const world = name.slice("last-curriculum-".length);
    let mtime: number;
    try {
      mtime = statSync(join(dir, name)).mtimeMs;
    } catch (err) {
      if (fsx.errnoCode(err) === "ENOENT") continue;
      throw new StateReadError(`the curriculum marker of world ${JSON.stringify(world)} cannot be read (${fsx.errnoCode(err)})`);
    }
    out[world] = new Date(mtime).toISOString();
  }
  return out;
}

/** With `world`, every count, the last run and the curriculum time are that
 * world's only, and the reply names the world it was held to. Counts are
 * uncapped and ignore queue.clear, the same as without. */
export function status(world?: string): WorkerStatus {
  const { last_run, last_summary } = statusLastRun(world);
  const allCurriculum = statusLastCurriculum(paths.stateDir());
  const lastCurriculum = world === undefined ? allCurriculum : Object.hasOwn(allCurriculum, world) ? { [world]: allCurriculum[world]! } : {};
  const count = (bucket: Bucket) => {
    const rows = listQueueStrict(bucket);
    return world === undefined ? rows.length : rows.filter((e) => e.world === world).length;
  };
  // Both lock fields come from this one read, never a second, tolerant one.
  const pid = statusLockPid(paths.workerLockFile());
  return {
    lock_held: pid !== null && pidAlive(pid),
    lock_pid: pid,
    // Strict: a count shown as complete must not skip what it cannot read.
    pending: count("pending"),
    done: count("done"),
    failed: count("failed"),
    last_run,
    last_summary,
    last_curriculum: lastCurriculum,
    ...(world === undefined ? {} : { world }),
  };
}

export async function loop(cfg: Config, intervalS: number): Promise<never> {
  for (;;) {
    await runOnce(cfg);
    await sleep(intervalS * 1000);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
