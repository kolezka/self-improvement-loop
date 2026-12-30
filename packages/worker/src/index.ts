// Background worker: reflect, curriculum, feedback, outline export. Runs
// under a single-instance lock; a queue entry's failure never stops the run.

import { mkdirSync, readdirSync, readFileSync, utimesSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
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
  SKIPPED_BELOW_MIN_TOOL_USES, SKIPPED_TOO_OLD,
  StateReadError,
  isSyncCurator,
  syncOn,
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
import { storeAgentOf, StoreUnavailableError, TranscriptDecodeError, TranscriptStores, type TranscriptStoreOptions } from "@sil/openclaw";
import { countToolUses } from "@sil/transcript";
import { run as curriculumRun } from "@sil/curriculum";
import { pidAlive, withLock } from "@sil/core/worker-lock";
export { Lock, withLock } from "@sil/core/worker-lock";
import { exportNew } from "./outline.ts";
import { syncPass, type SyncPassResult } from "./sync.ts";
export {
  type PeerReport,
  type PullOutcome,
  pullOutcome,
  syncLine,
  syncPass,
  syncProblems,
  syncReport,
  type SyncPassOptions,
  type SyncPassResult,
  type SyncReport,
  type SyncReportOptions,
} from "./sync.ts";
import { claimOperatorRequest, finishOperatorRequest, listOperatorRequests, relinquishRequestWake, type OperatorRequest } from "./requests.ts";
export { cancelOperatorRequest, listOperatorRequests, LiveState, OperatorRequestId, submitOperatorRequest, wakeOperatorRequests, type OperatorRequest } from "./requests.ts";

export interface RunCounts { reflected: number; failed: number; skipped: number }
// `counts` holds the full totals when the id lists are a sample; it is absent
// on the in-process summary, where every list is complete.
/** `errors`: session id to the reason, for entries this pass moved to failed
 * because worker state of theirs could not be read (an unreadable
 * finalize-deferred.json). Absent when there were none. */
export interface RunSummary { reflected: string[]; failed: string[]; skipped: string[];
  /** Pending sessions closed for being past worker.reflect_max_age_days. */
  expired?: number; curriculum: Record<string, unknown>; duration_s: number; locked?: boolean; counts?: RunCounts; errors?: Record<string, string>; sync?: Record<string, SyncPassResult> }
export interface WorkerStatus { lock_held: boolean; lock_pid: number | null; pending: number; done: number; failed: number; last_run: string | null; last_summary: RunSummary | null; last_curriculum: Record<string, string>; world?: string }
export interface RunOnceOptions { worldName?: string; reflect?: boolean; curriculum?: boolean; chat?: ChatFn; requestsOnly?: boolean;
  /** How OpenClaw transcripts are reached. Tests inject a connection. */
  openclaw?: TranscriptStoreOptions }

export const MAX_ATTEMPTS = 3;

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
 * (attempts, result) go onto the newer row, so the hook's Stop survives. A row
 * another writer retired in between stays where it went. */
export function rewritePending(seen: QueueEntry, next: QueueEntry): void {
  withSessionLock(seen.session_id, () => {
    const state = pendingGenerationState(seen);
    if (state === "gone") return;
    const current = state === "changed" ? loadEntry("pending", seen.session_id) : null;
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

// An OpenClaw scan looks back 24 hours and knows a session is finished only by
// its done or failed row. Twice that, so a pruned session is out of its reach.
const PRUNE_MIN_AGE_MS = 48 * 3_600_000;

/** Keep only the newest `keep` entries (by last_stop) in a queue bucket so
 * done/failed cannot grow without bound. An entry a scan could still queue
 * again is kept past that count: without its row the session would be
 * reflected on twice. */
export function pruneQueueBucket(bucket: Bucket, keep = 500, now = new Date()): number {
  const entries = listQueue(bucket);
  if (entries.length <= keep) return 0;
  const sorted = [...entries].sort((a, b) => (a.last_stop < b.last_stop ? 1 : a.last_stop > b.last_stop ? -1 : 0));
  const stale = sorted.slice(keep).filter((e) => !(now.getTime() - Date.parse(e.last_stop) < PRUNE_MIN_AGE_MS));
  if (stale.length === 0) return 0;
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

/** When the session was last active, in ms: OpenClaw's own time, or the last
 * write to the transcript file. The queue's times are only the fallback: a
 * resumed session writes before its next Stop, and a SessionEnd queues an old
 * transcript under the current time. An unreadable date counts as the oldest,
 * so the entry cannot sit behind newer ones for ever. */
function lastActivity(entry: QueueEntry): number {
  const file = storeAgentOf(entry) === null ? fsx.mtimeMs(entry.transcript_path) : null;
  return entry.transcript_updated_at ?? file ?? (Date.parse(entry.last_stop) || 0);
}

/** The same verdicts for a session whose transcript is in the OpenClaw store,
 * from an update time and a tool count. Called with what the entry recorded,
 * so a pass over a long backlog opens no store for a session it will not
 * reflect, and again with what the store returned. `updatedAt` null: the
 * session is deleted there and cannot change. */
export function eligibleStored(entry: QueueEntry, cfg: Config, now: Date, updatedAt: number | null, toolUses: number): [boolean, string] {
  const age = updatedAt === null ? Infinity : now.getTime() - updatedAt;
  if (!entry.ended && age / 60_000 < cfg.worker.idle_minutes) return [false, "not idle"];
  if (toolUses >= cfg.worker.min_tool_uses) return [true, "eligible"];
  const closed = entry.ended || age >= ABANDONED_AFTER_DAYS * 86_400_000;
  return [false, closed ? SKIPPED_BELOW_MIN_TOOL_USES : "below min_tool_uses"];
}

export function eligible(entry: QueueEntry, cfg: Config, now: Date): [boolean, string] {
  if (storeAgentOf(entry) !== null) {
    // Entries queued from a transcript copy carry no store time; last_stop is at most a scan later.
    return eligibleStored(entry, cfg, now, lastActivity(entry), entry.tool_uses);
  }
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

const REQUEST_BATCH_SIZE = 2;

function pendingRequests(worlds: World[]): [World, OperatorRequest][] {
  return worlds.flatMap((world): [World, OperatorRequest][] => listOperatorRequests(world.name)
    .filter((row) => row.state === "queued" || row.state === "running")
    .map((row) => [world, row]))
    .sort(([, a], [, b]) => a.submitted_at.localeCompare(b.submitted_at) || a.id.localeCompare(b.id));
}

async function drainRequests(worlds: World[], cfg: Config, chat?: ChatFn): Promise<void> {
  const batch = pendingRequests(worlds).slice(0, REQUEST_BATCH_SIZE);
  if (batch.length === 0) return;
  const { executeOperatorRequest, StaleOperatorRequest } = await import("@sil/review");
  for (const [world, candidate] of batch) {
    const request = claimOperatorRequest(world.name, candidate.id);
    if (!request) continue;
    let outcome: Parameters<typeof finishOperatorRequest>[1];
    try {
      outcome = { state: "done", result: await executeOperatorRequest(world, cfg, request, { chat }) };
    } catch (err) {
      outcome = { state: err instanceof StaleOperatorRequest ? "stale" : "failed", error: (err as Error).message };
    }
    finishOperatorRequest(request, outcome);
  }
}

async function runRequestsOnly(worlds: World[], cfg: Config, chat?: ChatFn): Promise<void> {
  while (pendingRequests(worlds).length > 0 || !relinquishRequestWake(() => pendingRequests(worlds).length > 0)) {
    try {
      await withLock(() => drainRequests(worlds, cfg, chat));
    } catch (err) {
      if (!(err instanceof LockHeld)) throw err;
      await Bun.sleep(500);
    }
  }
}

/** Without `cfg`, the config is read under the lock, on every call: a
 * long-running loop must see a sync disable or a curator change made since its
 * last tick. */
export async function runOnce(cfg?: Config, opts: RunOnceOptions = {}): Promise<RunSummary> {
  const started = Date.now();
  const summary: RunSummary = { reflected: [], failed: [], skipped: [], curriculum: {}, duration_s: 0 };
  const sessionWorlds = new Map<string, string>();
  const select = (c: Config): World[] => c.worlds.filter((w) => opts.worldName === undefined || w.name === opts.worldName);
  let config: Config;
  let worlds: World[];
  if (opts.requestsOnly) {
    config = cfg ?? loadConfig();
    worlds = select(config);
    await runRequestsOnly(worlds, config, opts.chat);
    summary.duration_s = (Date.now() - started) / 1000;
    return summary;
  }
  const drain = async () => {
    try {
      await drainRequests(worlds, config, opts.chat);
    } catch (err) {
      if (!(err instanceof StateReadError)) throw err;
      log({ action: "operator_requests", result: `failed: ${err.message}` });
    }
  };

  try {
    await withLock(async () => {
      config = cfg ?? loadConfig();
      worlds = select(config);
      writeHookSnapshot(config);
      const now = new Date();
      const worldByName = new Map(config.worlds.map((w) => [w.name, w]));
      await drain();
      for (const world of worlds.filter(syncOn)) {
        const result = await syncPass(world, config, now);
        summary.sync = { ...summary.sync, [world.name]: result };
        logSync(world.name, result);
      }
      if (opts.reflect ?? true) {
        const stores = new TranscriptStores(opts.openclaw);
        try {
          await reflectPending(config, worldByName, opts.worldName, now, opts.chat, summary, sessionWorlds, drain, stores);
        } finally {
          await stores.close();
        }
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
        const trimmed = trimStreams(config.worlds.filter(syncOn).map((w) => w.name));
        const deleted = trimmed.hook_runs + trimmed.nudge_fires + Object.values(trimmed.payload_samples).reduce((a, b) => a + b, 0);
        if (deleted > 0 || Object.keys(trimmed.sync_state_errors).length > 0) {
          log({ action: "trim_streams", result: trimmed });
        }
      } catch (e) {
        log({ action: "trim_streams", result: `failed: ${(e as Error).message}` });
      }

      for (const world of worlds) {
        await drain();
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

      await drain();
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
  drainRequests: () => Promise<void>,
  stores: TranscriptStores,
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

  /** This world holds a reflection that covers the entry's work. */
  const alreadyReflected = (entry: QueueEntry): boolean => {
    const at = reflectedIn(entry.world).get(entry.session_id);
    return at !== undefined && !(at < Date.parse(entry.first_stop));
  };

  // A world that just raised ModelNotConfigured will raise the identical
  // error for every other entry of that world this pass: the model role
  // resolution it failed on depends only on llm.yaml and the world, never on
  // the session. Recorded here so the rest of this pass skips straight past
  // them instead of repeating the same failing call once per entry.
  const configBrokenWorlds = new Set<string>();
  // The same for an agent whose OpenClaw store cannot be read: that says
  // nothing about its sessions, so they stay pending for the next pass.
  const unreadableAgents = new Set<string>();

  // One pass is bounded, like a curriculum tick: a backlog of sessions put back
  // in line costs a provider session each and would otherwise hold the worker
  // lock for hours. Entries past the budget stay pending, unread, for the next
  // pass: they are not skipped in the summary, because nothing was decided.
  const maxSessions = cfg.worker.reflect_max_sessions;
  const deadline = cfg.worker.reflect_max_minutes > 0 ? now.getTime() + cfg.worker.reflect_max_minutes * 60_000 : undefined;
  let attempted = 0;
  // Past the budget the walk goes on only to apply deferred finalizes and to
  // close sessions past the age limit: both sit behind newer sessions, cost no
  // model call, and would otherwise never be reached.
  let overBudget = false;
  const maxAgeMs = cfg.worker.reflect_max_age_days * 86_400_000;
  let expired = 0;

  // Newest first: when more sessions arrive than a pass can take, the ones left
  // waiting are the ones that matter least.
  const pending = listQueue("pending")
    .map((entry) => ({ entry, at: lastActivity(entry) }))
    .sort((a, b) => b.at - a.at);
  for (let { entry } of pending) {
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

    const tooOld = maxAgeMs > 0 && now.getTime() - lastActivity(entry) > maxAgeMs;
    if (tooOld && !(worldByName.has(entry.world) && alreadyReflected(entry))) {
      // Counted, not listed: the first pass over an old backlog closes thousands.
      if (finalize(entry, "done", SKIPPED_TOO_OLD) === "moved") expired += 1;
      continue;
    }
    // One past the limit that already has its reflection goes on: completing an
    // interrupted one below costs no model call, and closing it would lose it.
    if (overBudget && !tooOld) continue;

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

    const agent = storeAgentOf(entry);
    if (agent !== null && unreadableAgents.has(agent)) {
      summary.skipped.push(entry.session_id);
      continue;
    }

    const refuse = (reason: string): void => {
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
    };
    const [ok, reason] = eligible(entry, cfg, now);
    if (!ok) {
      refuse(reason);
      continue;
    }

    // A reflection this world already holds for this session, written after the
    // entry's first stop, covers exactly this work: a re-queued session, a
    // replayed hook payload, or a crash between the reflection write and the
    // queue move. Reflecting again doubles the session's weight behind its
    // pattern and buys a promotion with one event. An older reflection does not
    // count: a resumed session keeps its id and the new work is new evidence.
    const writtenAt = reflectedIn(entry.world).get(entry.session_id);
    if (writtenAt !== undefined && alreadyReflected(entry)) {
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
      overBudget = true;
      continue;
    }
    if (deadline !== undefined && Date.now() >= deadline) {
      log({ action: "reflect", result: "over the reflection time budget; the rest wait for the next pass" });
      overBudget = true;
      continue;
    }

    let transcript: Array<Record<string, unknown>> | undefined;
    if (agent !== null) {
      try {
        const read = await stores.read(agent, entry.session_id);
        if ("skipped" in read) {
          refuse(read.skipped);
          continue;
        }
        // The session may have moved on since it was queued.
        const [still, why] = eligibleStored(entry, cfg, now, read.updated_at, countToolUses(read.events));
        if (!still) {
          refuse(why);
          continue;
        }
        transcript = read.events;
      } catch (e) {
        if (e instanceof TranscriptDecodeError) {
          refuse(`failed: ${e.message}`.slice(0, 300));
          continue;
        }
        if (!(e instanceof StoreUnavailableError)) throw e;
        const reason = `${CONFIG_ERROR_RESULT_PREFIX} ${e.message}`.slice(0, 300);
        unreadableAgents.add(agent);
        tryRewritePending(entry, { ...entry, result: reason });
        summary.skipped.push(entry.session_id);
        log({ action: "reflect", session_id: entry.session_id, result: `${reason}; no session of agent ${agent} is read this pass` });
        continue;
      }
    }

    if (attempted > 0) await drainRequests();
    attempted += 1;
    try {
      const result = await reflectSession(entry, { cfg, world, chat, transcript });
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
  if (expired > 0) {
    summary.expired = expired;
    log({ action: "expire_pending", result: `closed ${expired} session(s) with no activity for over ${cfg.worker.reflect_max_age_days} day(s)` });
  }
}

/** Every failed step, and a pull that moved nothing, with all it reported. */
function logSync(world: string, result: SyncPassResult): void {
  for (const [step, error] of Object.entries(result.errors)) log({ action: `sync_${step}`, world, result: `failed: ${error}` });
  const p = result.pull;
  if (p !== null && (!p.pulled || p.note !== null || p.ready_error !== null || p.kept.length > 0 || p.problems.length > 0)) {
    log({ action: "sync_pull", world, result: p });
  }
}

async function runCurriculumIfDue(world: World, cfg: Config, curriculumEnabled: boolean, now: Date, summary: RunSummary): Promise<void> {
  // A non-curator of a synced world never stages; that is its role, not a failure.
  if (syncOn(world) && !isSyncCurator(world)) return;
  // Two curators would both stage and decide. No marker: the next pass checks again.
  const conflict = summary.sync?.[world.name]?.curator_conflict ?? null;
  if (curriculumEnabled && conflict !== null) {
    summary.curriculum[world.name] = { skipped: conflict };
    return;
  }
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
// tolerant worker lock reader: acquire and release race other writers on purpose.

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
    const sync = summary.sync !== undefined && Object.hasOwn(summary.sync, name) ? { sync: { [name]: summary.sync[name]! } } : {};
    out[name] = {
      last_run: lastRun,
      last_summary: sampleSummary({
        reflected: own(summary.reflected), failed: own(summary.failed), skipped: own(summary.skipped),
        curriculum, duration_s: summary.duration_s, ...sync,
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

export interface LoopOptions {
  /** Stop after this many ticks. For tests; the CLI loop runs forever. */
  maxTicks?: number;
  /** Called after each tick with its summary. For tests. */
  afterTick?: (summary: RunSummary, tick: number) => Promise<void> | void;
}

/** Runs a tick every `intervalS`. Without `cfg` each tick reads the config anew under the lock. */
export async function loop(cfg: Config | undefined, intervalS: number, opts: LoopOptions = {}): Promise<void> {
  for (let tick = 0; opts.maxTicks === undefined || tick < opts.maxTicks; tick++) {
    const summary = await runOnce(cfg);
    await opts.afterTick?.(summary, tick);
    if (opts.maxTicks !== undefined && tick + 1 >= opts.maxTicks) return;
    await sleep(intervalS * 1000);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
