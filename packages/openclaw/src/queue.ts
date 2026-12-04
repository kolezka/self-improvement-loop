// Put an OpenClaw session into the same reflection queue Claude Code sessions
// use. The worker reads one queue and does not care which host wrote it: the
// transcript parser detects the format from the file.

import { existsSync, readdirSync } from "node:fs";
import {
  fsx,
  SKIPPED_BELOW_MIN_TOOL_USES,
  SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX,
  worldForCwd,
  worldNamed,
  type Config,
  type QueueEntry,
} from "@sil/core";
import { loadEntry, writeEntry } from "@sil/store";
import * as ocPaths from "./paths.ts";
import type { OpenclawSession } from "./sessions.ts";
import { listSessions } from "./sessions.ts";
import { materializedFile, materializeSession, SKIPPED_NO_EVENTS } from "./materialize.ts";
import { agentStoreFile, checkSchema, listWindows, openStore, TranscriptDecodeError, TranscriptSchemaError, type StoreWindow } from "./store.ts";
import type { Database } from "bun:sqlite";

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

/** Queue one session. A session already reflected (done or failed) stays that
 * way; a session already pending has its stop counters refreshed. */
export function enqueueSession(cfg: Config, session: OpenclawSession, opts: EnqueueOptions = {}): EnqueueResult {
  // A forced world must exist now: the worker honors it without re-deriving
  // the owner from cwd, so a typo would otherwise fail only at reflect time.
  const world = opts.world !== undefined ? worldNamed(cfg, opts.world).name : worldForCwd(cfg, session.cwd).name;

  for (const bucket of ["done", "failed"] as const) {
    const prior = loadEntry(bucket, session.session_id);
    if (prior === null) continue;
    // One exception: the worker retires a session that is still below
    // min_tool_uses. An OpenClaw session keeps writing to the same transcript
    // and has no Stop hook to re-queue it, so the next scan must be able to,
    // or a session that grows past the bar is never reflected on.
    if (bucket === "done" && prior.result === SKIPPED_BELOW_MIN_TOOL_USES) continue;
    // Same for a session OpenClaw reported unavailable at session_end: once a
    // scan finds its events it is reflected like any other.
    if (bucket === "done" && prior.result?.startsWith(SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX) === true) continue;
    return { session_id: session.session_id, status: "skipped", world, reason: `already ${bucket}` };
  }

  const now = fsx.nowIso();
  const existing = loadEntry("pending", session.session_id);
  // A rewrite tells the worker there is newer work, so a scan of a session
  // that has not changed must leave the entry alone: rewriting it while the
  // worker reflects would make the worker reflect the same evidence again.
  const newlyEnded = opts.ended === true && existing?.ended !== true;
  if (existing && !newlyEnded && session.mtime_ms <= Date.parse(existing.last_stop)) {
    return { session_id: session.session_id, status: "skipped", world, reason: "unchanged since queued" };
  }
  const entry: QueueEntry = {
    session_id: session.session_id,
    transcript_path: session.file,
    cwd: session.cwd,
    world,
    world_forced: opts.world !== undefined,
    git_head: existing?.git_head ?? null,
    first_stop: existing?.first_stop ?? now,
    last_stop: now,
    stops: (existing?.stops ?? 0) + 1,
    ended: opts.ended === true || existing?.ended === true,
    tool_uses: existing?.tool_uses ?? 0,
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
    out.push(enqueueSession(cfg, session, { ended: opts.ended, world: opts.world }));
  }
  return out;
}

export interface StoreEnqueueOptions extends EnqueueOptions {
  /** OpenClaw's reason the transcript was unavailable at session_end. Used
   * only when the store holds no events for the session. */
  unavailable?: string;
  env?: NodeJS.ProcessEnv;
}

/** Retire a store session without a reflection, unless it is already queued
 * or reflected. */
function retire(cfg: Config, agentId: string, sessionId: string, bucket: "done" | "failed", result: string, opts: StoreEnqueueOptions): EnqueueResult {
  // No session header was decoded, so the agent workspace stands in for the
  // cwd, the same fallback the JSONL reader uses for a headerless session.
  const cwd = ocPaths.workspaceDir(opts.env ?? process.env);
  const world = opts.world !== undefined ? worldNamed(cfg, opts.world).name : worldForCwd(cfg, cwd).name;
  for (const b of ["pending", "done", "failed"] as const) {
    if (loadEntry(b, sessionId) !== null) return { session_id: sessionId, status: "skipped", world, reason: `already ${b}` };
  }
  const now = fsx.nowIso();
  writeEntry(bucket, {
    session_id: sessionId,
    transcript_path: materializedFile(agentId, sessionId),
    cwd,
    world,
    world_forced: opts.world !== undefined,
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

function enqueueWindow(cfg: Config, db: Database, agentId: string, window: StoreWindow, opts: StoreEnqueueOptions): EnqueueResult {
  const sessionId = window.session_id;
  let out;
  try {
    out = materializeSession(db, agentId, window);
  } catch (err) {
    if (err instanceof TranscriptDecodeError) return retire(cfg, agentId, sessionId, "failed", err.message, opts);
    throw err;
  }
  if ("skipped" in out) {
    if (out.skipped === SKIPPED_NO_EVENTS) {
      if (opts.unavailable === undefined) return { session_id: sessionId, status: "skipped", world: opts.world ?? "", reason: SKIPPED_NO_EVENTS };
      return retire(cfg, agentId, sessionId, "done", SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX + opts.unavailable, opts);
    }
    return retire(cfg, agentId, sessionId, "done", out.skipped, opts);
  }
  return enqueueSession(
    cfg,
    { agent_id: agentId, session_id: sessionId, file: out.file, cwd: out.cwd, mtime_ms: out.mtime_ms },
    // A window the store already closed is over, whether or not the plugin
    // saw its session_end.
    { ended: opts.ended === true || window.ended_at !== null, world: opts.world },
  );
}

export interface StoreStatus {
  agent: string;
  sessions: number;
  queued: number;
  error?: string;
}

/** Session and queue counts for every agent that has a SQLite store. A store
 * that cannot be read is reported with its error, not counted as empty. */
export function storeStatus(env: NodeJS.ProcessEnv = process.env): StoreStatus[] {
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
      const db = openChecked(agent, env);
      try {
        const windows = listWindows(db, 0);
        out.push({ agent, sessions: windows.length, queued: windows.filter((w) => loadEntry("pending", w.session_id) !== null).length });
      } finally {
        db.close();
      }
    } catch (err) {
      out.push({ agent, sessions: 0, queued: 0, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return out;
}

function openChecked(agentId: string, env: NodeJS.ProcessEnv): Database {
  const db = openStore(agentStoreFile(agentId, env));
  try {
    checkSchema(db);
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}

/** Queue one session from an agent's SQLite store, read by primary key. */
export function enqueueStoreSession(cfg: Config, agentId: string, sessionId: string, opts: StoreEnqueueOptions = {}): EnqueueResult {
  const env = opts.env ?? process.env;
  let db: Database;
  try {
    db = openChecked(agentId, env);
  } catch (err) {
    if (err instanceof TranscriptSchemaError) return retire(cfg, agentId, sessionId, "failed", err.message, opts);
    throw err;
  }
  try {
    const window = db
      .query("SELECT session_id, session_key, started_at, ended_at, status, transcript_updated_at FROM session_windows WHERE session_id = ?")
      .get(sessionId) as StoreWindow | null;
    if (window === null) throw new Error(`no OpenClaw session ${sessionId} in the ${agentId} store`);
    return enqueueWindow(cfg, db, agentId, window, opts);
  } finally {
    db.close();
  }
}

export interface StoreScanOptions {
  /** Agent ids whose stores are read. Required: there is no default agent. */
  agents: string[];
  /** Only sessions updated within this many hours. 0 means no age limit. */
  maxAgeHours: number;
  world?: string;
  env?: NodeJS.ProcessEnv;
}

/** Queue every session in the allowlisted agents' stores updated within the
 * window. A store that is missing or whose schema changed is one `error`
 * result for that agent; the other agents are still scanned. */
export function scanStore(cfg: Config, opts: StoreScanOptions): EnqueueResult[] {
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
    let db: Database;
    try {
      db = openChecked(agentId, env);
    } catch (err) {
      if (!(err instanceof TranscriptSchemaError)) throw err;
      out.push({ session_id: "", status: "error", world: opts.world ?? "", reason: `agent ${agentId}: ${err.message}` });
      continue;
    }
    try {
      for (const window of listWindows(db, since)) {
        out.push(enqueueWindow(cfg, db, agentId, window, { world: opts.world, env }));
      }
    } finally {
      db.close();
    }
  }
  return out;
}
