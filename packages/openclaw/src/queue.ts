// Put an OpenClaw session into the same reflection queue Claude Code sessions
// use. The worker reads one queue and does not care which host wrote it: the
// transcript parser detects the format from the records.

import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  fsx,
  paths,
  SKIPPED_BELOW_MIN_TOOL_USES, SKIPPED_TOO_OLD,
  SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX,
  worldForCwd,
  worldNamed,
  type Config,
  type QueueEntry,
} from "@sil/core";
import { DirLockTimeout, withDirLock } from "@sil/nudges";
import { loadEntry, moveEntry, writeEntry } from "@sil/store";
import { countToolUses, type TranscriptSource } from "@sil/transcript";
import * as ocPaths from "./paths.ts";
import type { OpenclawSession } from "./sessions.ts";
import { listSessions } from "./sessions.ts";
import { openAgentStore, type AgentStore } from "./agent-store.ts";
import type { PgConnect } from "./pgstore.ts";
import { agentStoreFile, StoreUnavailableError, TranscriptDecodeError, TranscriptSchemaError, type SessionReader, type StoreWindow } from "./store.ts";
import { decodeSession, SKIPPED_NO_EVENTS, transcriptRef } from "./transcripts.ts";

/** `failed`: the session was written to the failed bucket. `error`: nothing
 * was written (an agent without a store), the caller reports it and exits 1. */
export type EnqueueStatus = "queued" | "updated" | "skipped" | "failed" | "error";

export interface EnqueueResult {
  session_id: string;
  status: EnqueueStatus;
  world: string;
  reason: string;
}

export interface EnqueueOptions {
  /** The session is over, so the worker does not wait for the idle window. */
  ended?: boolean;
  /** Force a world instead of resolving one from the session cwd. */
  world?: string;
}

// The lock the worker holds across its generation compare and terminal move
// (packages/worker/src/index.ts withSessionLock) and the Claude Code hooks
// hold around their pending writes (apps/hook/src/queue.ts sessionLock). Same
// path: an enqueue that read the queue outside it could write a pending row
// the worker then deletes as the generation it already reflected.
const SESSION_LOCK_DIR = "lock.lockdir";

export const SKIPPED_SESSION_LOCKED = "session locked by another writer, retried next scan";

export const SKIPPED_NOT_IN_STORE = "not in the store at session_end (deleted by OpenClaw, or never persisted)";

/** One session of a scan. A lock held past the wait (the worker or a hook
 * mid-write) skips only that session; the next scan picks it up. Any other
 * error still aborts the scan. */
async function scanOne(sessionId: string, world: string, fn: () => Promise<EnqueueResult>): Promise<EnqueueResult> {
  try {
    return await fn();
  } catch (err) {
    if (!(err instanceof DirLockTimeout)) throw err;
    return { session_id: sessionId, status: "skipped", world, reason: SKIPPED_SESSION_LOCKED };
  }
}

export function withSessionLock<T>(sessionId: string, fn: () => T): T {
  const dir = paths.sessionDir(sessionId);
  mkdirSync(dir, { recursive: true });
  return withDirLock(join(dir, SESSION_LOCK_DIR), fn);
}

/** Queue one session. A session already reflected (done or failed) stays that
 * way; a session already pending has its stop counters refreshed. */
export function enqueueSession(cfg: Config, session: OpenclawSession, opts: EnqueueOptions = {}): EnqueueResult {
  return withSessionLock(session.session_id, () =>
    enqueueLocked(cfg, { session_id: session.session_id, transcript_path: session.file, cwd: session.cwd, mtime_ms: session.mtime_ms, records: session.file }, opts),
  );
}

interface EnqueueSource {
  session_id: string;
  transcript_path: string;
  cwd: string;
  mtime_ms: number;
  /** The store's own update time. Unset for a transcript file, which has an mtime. */
  transcript_updated_at?: number;
  records: TranscriptSource;
}

/** The transcript version an entry was written for. The store time is exact;
 * a file entry, or one queued before 1.13.0, only has the time it was queued. */
function versionOf(entry: QueueEntry): number {
  return entry.transcript_updated_at ?? Date.parse(entry.last_stop);
}

/** The world an entry goes to. An explicit --world wins; without one, a
 * world forced on an earlier enqueue of the session stays, so a session_end
 * or scan without --world cannot move it to the cwd's world. */
function resolveWorld(cfg: Config, cwd: string, opts: EnqueueOptions, priors: Array<QueueEntry | null>): { world: string; forced: boolean } {
  if (opts.world !== undefined) return { world: worldNamed(cfg, opts.world).name, forced: true };
  const forced = priors.find((e) => e?.world_forced === true);
  if (forced) return { world: forced.world, forced: true };
  return { world: worldForCwd(cfg, cwd).name, forced: false };
}

function enqueueLocked(cfg: Config, session: EnqueueSource, opts: EnqueueOptions): EnqueueResult {
  const existing = loadEntry("pending", session.session_id);
  let retired: QueueEntry | null = null;
  for (const bucket of ["done", "failed"] as const) {
    const prior = loadEntry(bucket, session.session_id);
    if (prior === null) continue;
    // One exception: the worker retires a session that is still below
    // min_tool_uses. An OpenClaw session keeps writing to the same transcript
    // and has no Stop hook to re-queue it, so the next scan must be able to,
    // or a session that grows past the bar is never reflected on.
    // Same for a session closed for its age that is active again, and for one
    // OpenClaw reported unavailable at session_end: once a
    // scan finds its events it is reflected like any other.
    if (bucket === "done" && (prior.result === SKIPPED_BELOW_MIN_TOOL_USES || prior.result === SKIPPED_TOO_OLD || prior.result?.startsWith(SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX) === true)) {
      retired = prior;
      continue;
    }
    // A forced world must exist now: the worker honors it without re-deriving
    // the owner from cwd, so a typo would otherwise fail only at reflect time.
    const { world } = resolveWorld(cfg, session.cwd, opts, [existing, prior]);
    return { session_id: session.session_id, status: "skipped", world, reason: `already ${bucket}` };
  }
  // The store is read before the lock, so a session_end can hold an older read
  // than the scan that just wrote this entry: keep the newer facts.
  const stale = existing?.transcript_updated_at !== undefined && session.mtime_ms < existing.transcript_updated_at;
  const cwd = stale ? existing.cwd : session.cwd;
  const { world, forced } = resolveWorld(cfg, cwd, opts, [existing, retired]);

  // Only growth can lift a session over min_tool_uses. Requeueing the same
  // transcript would retire it again on every scan, with pending and done
  // both on disk in between. The same holds for one closed for its age.
  if (existing === null && retired !== null && session.mtime_ms <= versionOf(retired)) {
    const kept = retired.result === SKIPPED_BELOW_MIN_TOOL_USES ? "retired below min_tool_uses"
      : retired.result === SKIPPED_TOO_OLD ? "closed for its age" : null;
    if (kept !== null) return { session_id: session.session_id, status: "skipped", world, reason: `unchanged since ${kept}` };
  }

  const now = fsx.nowIso();
  // A rewrite tells the worker there is newer work, so a scan of a session
  // that has not changed must leave the entry alone: rewriting it while the
  // worker reflects would make the worker reflect the same evidence again.
  const newlyEnded = opts.ended === true && existing?.ended !== true;
  if (existing && !newlyEnded && session.mtime_ms <= versionOf(existing)) {
    return { session_id: session.session_id, status: "skipped", world, reason: "unchanged since queued" };
  }
  const updatedAt = stale ? existing.transcript_updated_at : session.transcript_updated_at;
  const entry: QueueEntry = {
    session_id: session.session_id,
    transcript_path: session.transcript_path,
    ...(updatedAt === undefined ? {} : { transcript_updated_at: updatedAt }),
    cwd,
    world,
    world_forced: forced,
    git_head: existing?.git_head ?? null,
    first_stop: existing?.first_stop ?? now,
    last_stop: now,
    stops: (existing?.stops ?? 0) + 1,
    ended: opts.ended === true || existing?.ended === true,
    // Counted only here, past the unchanged skips, so a scan pays for changed transcripts alone.
    tool_uses: stale ? existing.tool_uses : countToolUses(session.records),
    attempts: existing?.attempts ?? 0,
    result: existing?.result ?? null,
  };
  writeEntry("pending", entry);
  return {
    session_id: session.session_id,
    status: existing ? "updated" : "queued",
    world,
    reason: entry.ended ? "ended" : "waiting for idle",
  };
}

export interface ScanOptions extends EnqueueOptions {
  /** Ignore transcripts older than this. 0 means no age limit. */
  maxAgeHours?: number;
  env?: NodeJS.ProcessEnv;
}

/** Queue every OpenClaw session that is not in the queue yet. This is the path
 * that works with no plugin installed in OpenClaw. */
export function scanSessions(cfg: Config, opts: ScanOptions = {}): EnqueueResult[] {
  const maxAgeHours = opts.maxAgeHours ?? 0;
  const cutoff = maxAgeHours > 0 ? Date.now() - maxAgeHours * 3_600_000 : 0;
  const out: EnqueueResult[] = [];

  for (const session of listSessions(opts.env ?? process.env)) {
    if (cutoff && session.mtime_ms < cutoff) continue;
    try {
      out.push(enqueueSession(cfg, session, { ended: opts.ended, world: opts.world }));
    } catch (err) {
      if (!(err instanceof DirLockTimeout)) throw err;
      out.push({ session_id: session.session_id, status: "skipped", world: opts.world ?? "", reason: SKIPPED_SESSION_LOCKED });
    }
  }
  return out;
}

export interface StoreEnqueueOptions extends EnqueueOptions {
  /** OpenClaw's reason the transcript was unavailable at session_end. Used
   * only when the store holds no events for the session. */
  unavailable?: string;
  env?: NodeJS.ProcessEnv;
  /** Opens the Postgres connection of a Postgres-backed agent. Tests inject one. */
  pgConnect?: PgConnect;
}

/** Retire a store session without a reflection. `done` (cold archived, no
 * events) leaves a session already queued or reflected alone. `failed` (the
 * store could not be decoded) must surface: a queued older snapshot moves to
 * failed so the worker does not reflect a stale transcript, and a session
 * already reflected reports an error. `updatedAt` is the version that could not
 * be decoded: a newer one queued meanwhile stays. Must run under the session lock. */
function retireLocked(cfg: Config, agentId: string, sessionId: string, bucket: "done" | "failed", result: string, opts: StoreEnqueueOptions, updatedAt: number | null = null): EnqueueResult {
  // No session header was decoded, so the agent workspace stands in for the
  // cwd, the same fallback the JSONL reader uses for a headerless session.
  const cwd = ocPaths.workspaceDir(opts.env ?? process.env);
  const pending = loadEntry("pending", sessionId);
  const { world, forced } = resolveWorld(cfg, cwd, opts, [pending]);
  if (bucket === "failed" && pending !== null) {
    if (updatedAt !== null && pending.transcript_updated_at !== undefined && updatedAt < pending.transcript_updated_at) {
      return { session_id: sessionId, status: "skipped", world: pending.world, reason: "a newer version is queued" };
    }
    moveEntry(pending, "pending", "failed", result);
    return { session_id: sessionId, status: "failed", world: pending.world, reason: result };
  }
  const prior = pending !== null ? "pending" : (["done", "failed"] as const).find((b) => loadEntry(b, sessionId) !== null);
  if (prior !== undefined) {
    if (bucket === "failed") return { session_id: sessionId, status: "error", world, reason: `already ${prior}, but ${result}` };
    return { session_id: sessionId, status: "skipped", world, reason: `already ${prior}` };
  }
  const now = fsx.nowIso();
  writeEntry(bucket, {
    session_id: sessionId,
    transcript_path: transcriptRef(agentId, sessionId),
    cwd,
    world,
    world_forced: forced,
    git_head: null,
    first_stop: now,
    last_stop: now,
    stops: 1,
    ended: opts.ended === true,
    tool_uses: 0,
    attempts: 0,
    result,
  });
  return { session_id: sessionId, status: bucket === "done" ? "skipped" : "failed", world, reason: result };
}

/** Read the session, then update the queue under the session lock, so neither
 * a concurrent scan nor the worker's terminal move can interleave with it. */
async function enqueueWindow(cfg: Config, store: AgentStore, agentId: string, window: StoreWindow, opts: StoreEnqueueOptions): Promise<EnqueueResult> {
  const prepared = await store.prepare(window.session_id);
  return withSessionLock(window.session_id, () => enqueueWindowLocked(cfg, prepared.reader, agentId, prepared.window ?? window, opts));
}

function enqueueWindowLocked(cfg: Config, reader: SessionReader, agentId: string, window: StoreWindow, opts: StoreEnqueueOptions): EnqueueResult {
  const sessionId = window.session_id;
  let out;
  try {
    out = decodeSession(reader, window);
  } catch (err) {
    if (err instanceof TranscriptDecodeError) return retireLocked(cfg, agentId, sessionId, "failed", err.message, opts, window.transcript_updated_at);
    throw err;
  }
  if ("skipped" in out) {
    if (out.skipped === SKIPPED_NO_EVENTS) {
      if (opts.unavailable === undefined) return { session_id: sessionId, status: "skipped", world: opts.world ?? "", reason: SKIPPED_NO_EVENTS };
      return retireLocked(cfg, agentId, sessionId, "done", SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX + opts.unavailable, opts);
    }
    return retireLocked(cfg, agentId, sessionId, "done", out.skipped, opts);
  }
  return enqueueLocked(
    cfg,
    { session_id: sessionId, transcript_path: transcriptRef(agentId, sessionId), cwd: out.cwd, mtime_ms: out.updated_at, transcript_updated_at: out.updated_at, records: out.events },
    // A window the store already closed is over, whether or not the plugin
    // saw its session_end.
    { ended: opts.ended === true || window.ended_at !== null, world: opts.world },
  );
}

export interface StoreStatus {
  agent: string;
  sessions: number;
  queued: number;
  /** Where the sessions live: the SQLite file, or Postgres for an anchored agent. */
  engine?: "sqlite" | "postgres";
  error?: string;
}

export interface StoreStatusOptions {
  pgConnect?: PgConnect;
}

/** Session and queue counts for every agent that has a store. A store that
 * cannot be read (including a Postgres-backed agent without a DSN) is
 * reported with its error, not counted as empty. */
export async function storeStatus(env: NodeJS.ProcessEnv = process.env, opts: StoreStatusOptions = {}): Promise<StoreStatus[]> {
  const dir = ocPaths.agentsDir(env);
  if (!existsSync(dir)) return [];
  const out: StoreStatus[] = [];
  for (const agent of readdirSync(dir).sort()) {
    let file: string;
    try {
      file = agentStoreFile(agent, env);
    } catch {
      continue;
    }
    if (!existsSync(file)) continue;
    try {
      const store = await openAgentStore(agent, env, opts.pgConnect);
      try {
        const windows = await store.listWindows(0);
        out.push({ agent, engine: store.engine, sessions: windows.length, queued: windows.filter((w) => loadEntry("pending", w.session_id) !== null).length });
      } finally {
        await store.close();
      }
    } catch (err) {
      out.push({ agent, sessions: 0, queued: 0, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return out;
}

/** Queue one session from an agent's store, read by primary key. */
export async function enqueueStoreSession(cfg: Config, agentId: string, sessionId: string, opts: StoreEnqueueOptions = {}): Promise<EnqueueResult> {
  const env = opts.env ?? process.env;
  let store: AgentStore;
  try {
    store = await openAgentStore(agentId, env, opts.pgConnect);
  } catch (err) {
    if (err instanceof TranscriptSchemaError) {
      const message = err.message;
      return withSessionLock(sessionId, () => retireLocked(cfg, agentId, sessionId, "failed", message, opts));
    }
    throw err;
  }
  try {
    const window = await store.getWindow(sessionId);
    if (window === null) {
      // OpenClaw deletes subagent and cron-run sessions and then fires session_end, so
      // the plugin's --ended call finds nothing; a manual enqueue of a wrong id still fails.
      if (opts.ended === true) return { session_id: sessionId, status: "skipped", world: opts.world ?? "", reason: SKIPPED_NOT_IN_STORE };
      throw new Error(`no OpenClaw session ${sessionId} in the ${agentId} store`);
    }
    return await enqueueWindow(cfg, store, agentId, window, opts);
  } finally {
    await store.close();
  }
}

export interface StoreScanOptions {
  /** Agent ids whose stores are read. Required: there is no default agent. */
  agents: string[];
  /** Only sessions updated within this many hours. 0 means no age limit. */
  maxAgeHours: number;
  world?: string;
  env?: NodeJS.ProcessEnv;
  pgConnect?: PgConnect;
}

/** Queue every session in the allowlisted agents' stores updated within the
 * window. A store that is missing, whose schema changed, or that cannot be
 * reached (a Postgres-backed agent without a DSN) is one `error` result for
 * that agent; the other agents are still scanned. */
export async function scanStore(cfg: Config, opts: StoreScanOptions): Promise<EnqueueResult[]> {
  if (opts.agents.length === 0) throw new Error("scanStore needs at least one agent id");
  const env = opts.env ?? process.env;
  const since = opts.maxAgeHours > 0 ? Date.now() - opts.maxAgeHours * 3_600_000 : 0;
  const out: EnqueueResult[] = [];
  for (const agentId of opts.agents) {
    const file = agentStoreFile(agentId, env);
    if (!existsSync(file)) {
      out.push({ session_id: "", status: "error", world: opts.world ?? "", reason: `agent ${agentId}: no OpenClaw store at ${file}` });
      continue;
    }
    let store: AgentStore;
    try {
      store = await openAgentStore(agentId, env, opts.pgConnect);
    } catch (err) {
      if (!(err instanceof TranscriptSchemaError) && !(err instanceof StoreUnavailableError)) throw err;
      out.push({ session_id: "", status: "error", world: opts.world ?? "", reason: `agent ${agentId}: ${err.message}` });
      continue;
    }
    try {
      for (const window of await store.listWindows(since)) {
        out.push(await scanOne(window.session_id, opts.world ?? "", () => enqueueWindow(cfg, store, agentId, window, { world: opts.world, env })));
      }
    } catch (err) {
      // The store went away mid-scan. The next scan reads what is left.
      if (!(err instanceof TranscriptSchemaError) && !(err instanceof StoreUnavailableError)) throw err;
      out.push({ session_id: "", status: "error", world: opts.world ?? "", reason: `agent ${agentId}: ${err.message}` });
    } finally {
      await store.close();
    }
  }
  return out;
}
