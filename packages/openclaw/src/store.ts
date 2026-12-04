// Read OpenClaw transcripts from the agent SQLite store.
//
// OpenClaw 2026.10 keeps one store per agent at
// <openclawDir>/agents/<agentId>/agent/openclaw-agent.sqlite. The schema is
// internal to OpenClaw, so the reader checks the columns it needs and fails
// loud when they change. The store is opened read only and read one session
// at a time by primary key.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import * as ocPaths from "./paths.ts";

export class TranscriptSchemaError extends Error {
  override name = "TranscriptSchemaError";
  constructor(
    readonly table: string,
    readonly column: string,
    version: string,
  ) {
    super(`OpenClaw store schema changed: ${table}.${column} is missing (OpenClaw ${version})`);
  }
}

export class TranscriptDecodeError extends Error {
  override name = "TranscriptDecodeError";
  constructor(
    readonly sessionId: string,
    readonly seq: number,
    detail: string,
  ) {
    super(`OpenClaw transcript event ${sessionId}#${seq} cannot be decoded: ${detail}`);
  }
}

export interface StoreWindow {
  session_id: string;
  session_key: string;
  started_at: number | null;
  ended_at: number | null;
  status: string | null;
  transcript_updated_at: number | null;
}

export type SessionSource = { kind: "events" } | { kind: "cold-archived" } | { kind: "missing" };

const REQUIRED: Record<string, string[]> = {
  transcript_events: ["session_id", "seq", "event_json", "event_zstd"],
  session_windows: ["session_id", "session_key", "started_at", "ended_at", "status", "transcript_updated_at"],
  session_transcript_active_events: ["session_id", "active_position", "event_seq"],
  session_transcript_cold_archives: ["session_id"],
};

const AGENT_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** The agent id becomes a path component, so anything that could leave the
 * agents dir is refused before a path is built. */
export function agentStoreFile(agentId: string, env: NodeJS.ProcessEnv = process.env): string {
  if (!AGENT_ID.test(agentId) || agentId.includes("..")) throw new Error(`invalid OpenClaw agent id ${JSON.stringify(agentId)}`);
  return join(ocPaths.agentsDir(env), agentId, "agent", "openclaw-agent.sqlite");
}

/** Open a store read only, by plain path: Linux bun's SQLite has no URI
 * filenames, and `readonly` alone never creates the file. */
export function openStore(file: string): Database {
  if (!existsSync(file)) throw new Error(`no OpenClaw store at ${file}`);
  return new Database(file, { readonly: true });
}

function storeVersion(db: Database): string {
  try {
    const rows = db.query("SELECT * FROM meta").all() as Array<Record<string, unknown>>;
    for (const row of rows) {
      const key = row["key"] ?? row["name"];
      if (typeof key === "string" && /version/i.test(key) && row["value"] != null) return String(row["value"]);
    }
    return "version not recorded in meta";
  } catch {
    return "version unknown: no readable meta table";
  }
}

export function checkSchema(db: Database): void {
  for (const [table, columns] of Object.entries(REQUIRED)) {
    const present = new Set((db.query(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((r) => r.name));
    for (const column of columns) {
      if (!present.has(column)) throw new TranscriptSchemaError(table, column, storeVersion(db));
    }
  }
}

export function listWindows(db: Database, sinceMs: number): StoreWindow[] {
  return db
    .query(
      `SELECT session_id, session_key, started_at, ended_at, status, transcript_updated_at
       FROM session_windows WHERE transcript_updated_at >= ? ORDER BY transcript_updated_at DESC`,
    )
    .all(sinceMs) as StoreWindow[];
}

export function sessionSource(db: Database, sessionId: string): SessionSource {
  if (db.query("SELECT 1 FROM transcript_events WHERE session_id = ? LIMIT 1").get(sessionId) !== null) return { kind: "events" };
  if (db.query("SELECT 1 FROM session_transcript_cold_archives WHERE session_id = ? LIMIT 1").get(sessionId) !== null) {
    return { kind: "cold-archived" };
  }
  return { kind: "missing" };
}

interface EventRow {
  seq: number;
  event_json: string | null;
  event_zstd: Uint8Array | null;
}

function decode(sessionId: string, row: EventRow): Record<string, unknown> {
  let text: string;
  if (row.event_json !== null) {
    text = row.event_json;
  } else if (row.event_zstd !== null) {
    if (typeof Bun.zstdDecompressSync !== "function") {
      throw new TranscriptDecodeError(sessionId, row.seq, `Bun ${Bun.version} has no zstd support`);
    }
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(Bun.zstdDecompressSync(row.event_zstd));
    } catch (err) {
      throw new TranscriptDecodeError(sessionId, row.seq, `zstd: ${(err as Error).message}`);
    }
  } else {
    throw new TranscriptDecodeError(sessionId, row.seq, "neither event_json nor event_zstd is set");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (err) {
    throw new TranscriptDecodeError(sessionId, row.seq, `json: ${(err as Error).message}`);
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TranscriptDecodeError(sessionId, row.seq, "event is not a JSON object");
  }
  return value as Record<string, unknown>;
}

/** The session's events: the active branch when OpenClaw recorded one (after a
 * rewind or compaction), else every event by seq. */
export function* readSessionEvents(db: Database, sessionId: string): Generator<Record<string, unknown>> {
  const hasActive = db.query("SELECT 1 FROM session_transcript_active_events WHERE session_id = ? LIMIT 1").get(sessionId) !== null;
  const sql = hasActive
    ? `SELECT a.event_seq AS pointer, e.seq, e.event_json, e.event_zstd FROM session_transcript_active_events a
       LEFT JOIN transcript_events e ON e.session_id = a.session_id AND e.seq = a.event_seq
       WHERE a.session_id = ? ORDER BY a.active_position`
    : "SELECT seq, event_json, event_zstd FROM transcript_events WHERE session_id = ? ORDER BY seq";
  if (hasActive) {
    // OpenClaw 2026.11.5 leaves the session header (seq 0, the only event with
    // the cwd) off the active branch, so read it separately.
    const first = db
      .query(`SELECT seq, event_json, event_zstd FROM transcript_events WHERE session_id = ?
              AND seq NOT IN (SELECT event_seq FROM session_transcript_active_events WHERE session_id = ?)
              ORDER BY seq LIMIT 1`)
      .get(sessionId, sessionId) as EventRow | null;
    if (first !== null && first.seq === 0) {
      const header = decode(sessionId, first);
      if (header["type"] === "session") yield header;
    }
  }
  for (const row of db.query(sql).iterate(sessionId) as IterableIterator<EventRow & { pointer?: number }>) {
    // A dropped event would silently cut the transcript the critic reads.
    if (row.seq === null) throw new TranscriptDecodeError(sessionId, row.pointer ?? -1, "active branch points at a missing event");
    yield decode(sessionId, row);
  }
}
