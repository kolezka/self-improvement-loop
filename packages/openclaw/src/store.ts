// Read OpenClaw transcripts from the agent SQLite store. An agent whose
// store lives in Postgres (OpenClaw storage.engine "postgres") keeps a stub
// here that names its schema; pgstore.ts reads that one.
//
// OpenClaw 2026.10 keeps one store per agent at
// <openclawDir>/agents/<agentId>/agent/openclaw-agent.sqlite. The schema is
// internal to OpenClaw, so the reader checks the columns it needs and fails
// loud when they change. The store is opened read only and read one session
// at a time by primary key.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ConfigError } from "@sil/core";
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

/** The store exists but cannot be read: a Postgres-backed agent without a
 * DSN, a failed connection, or an anchor sil does not understand. A
 * configuration problem, not a property of any one session. */
export class StoreUnavailableError extends ConfigError {
  override name = "StoreUnavailableError";
}

export type SessionSource = { kind: "events" } | { kind: "cold-archived" } | { kind: "missing" };

export const REQUIRED: Record<string, string[]> = {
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

export function storeVersion(db: Database): string {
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

/** Where an agent keeps its sessions. OpenClaw 2026.11 with
 * `storage.engine: "postgres"` leaves a stub at the SQLite path whose
 * `openclaw_engine_anchor` table names the agent's Postgres schema and the
 * store id that schema records about itself (pgstore.ts checkIdentity). */
export type StoreAnchor = { engine: "sqlite" } | { engine: "postgres"; schema: string; storeId: string };

export function readStoreAnchor(db: Database, file: string): StoreAnchor {
  if (db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'openclaw_engine_anchor'").get() === null) return { engine: "sqlite" };
  const columns = new Set((db.query("PRAGMA table_info(openclaw_engine_anchor)").all() as Array<{ name: string }>).map((c) => c.name));
  for (const column of ["store_id", "engine", "schema"]) {
    if (!columns.has(column)) throw new StoreUnavailableError(`OpenClaw store anchor in ${file} has no ${column} column`);
  }
  const rows = db.query("SELECT store_id, engine, schema FROM openclaw_engine_anchor").all() as Array<{ store_id: unknown; engine: unknown; schema: unknown }>;
  if (rows.length === 0) return { engine: "sqlite" };
  const engines = new Set(rows.map((r) => String(r.engine).toLowerCase()));
  const schemas = new Set(rows.map((r) => String(r.schema)));
  if (engines.size !== 1 || schemas.size !== 1) throw new StoreUnavailableError(`OpenClaw store anchor in ${file} names more than one engine or schema`);
  const engine = [...engines][0]!;
  if (engine === "sqlite") return { engine: "sqlite" };
  if (engine === "postgres" || engine === "postgresql") {
    const storeId = rows.length === 1 ? rows[0]!.store_id : null;
    if (typeof storeId !== "string" || storeId === "") throw new StoreUnavailableError(`OpenClaw store anchor in ${file} does not name exactly one store id`);
    return { engine: "postgres", schema: validAgentSchema([...schemas][0]!), storeId };
  }
  throw new StoreUnavailableError(`OpenClaw store anchor in ${file} names engine ${JSON.stringify(engine)}, which sil cannot read`);
}

const AGENT_SCHEMA = /^openclaw_agent_[0-9a-f]+$/;

/** The schema name is spliced into SQL as a quoted identifier, so only the
 * shape OpenClaw generates is accepted (63 bytes is Postgres's limit). */
export function validAgentSchema(schema: string): string {
  if (!AGENT_SCHEMA.test(schema) || schema.length > 63) {
    throw new StoreUnavailableError(`OpenClaw store anchor names an unexpected Postgres schema ${JSON.stringify(schema)}`);
  }
  return schema;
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

export interface EventRow {
  seq: number;
  event_json: string | null;
  event_zstd: Uint8Array | null;
}

export function decodeEventRow(sessionId: string, row: EventRow): Record<string, unknown> {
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

/** Decode a session from its raw rows: the first event off the active branch
 * (null without a branch), then the branch or the whole log. The SQLite and
 * Postgres readers both go through here, so they yield the same events. */
export function* decodeSessionRows(
  sessionId: string,
  offBranchFirst: EventRow | null,
  rows: Iterable<EventRow & { pointer?: number | null }>,
): Generator<Record<string, unknown>> {
  // OpenClaw 2026.11.5 leaves the session header (seq 0, the only event with
  // the cwd) off the active branch, so it is read separately.
  if (offBranchFirst !== null && offBranchFirst.seq === 0) {
    const header = decodeEventRow(sessionId, offBranchFirst);
    if (header["type"] === "session") yield header;
  }
  for (const row of rows) {
    // A dropped event would silently cut the transcript the critic reads.
    if (row.seq === null) throw new TranscriptDecodeError(sessionId, row.pointer ?? -1, "active branch points at a missing event");
    yield decodeEventRow(sessionId, row);
  }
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
  const first = hasActive
    ? (db
        .query(`SELECT seq, event_json, event_zstd FROM transcript_events WHERE session_id = ?
              AND seq NOT IN (SELECT event_seq FROM session_transcript_active_events WHERE session_id = ?)
              ORDER BY seq LIMIT 1`)
        .get(sessionId, sessionId) as EventRow | null)
    : null;
  yield* decodeSessionRows(sessionId, first, db.query(sql).iterate(sessionId) as IterableIterator<EventRow & { pointer?: number }>);
}

export function getWindow(db: Database, sessionId: string): StoreWindow | null {
  return db
    .query("SELECT session_id, session_key, started_at, ended_at, status, transcript_updated_at FROM session_windows WHERE session_id = ?")
    .get(sessionId) as StoreWindow | null;
}

/** What materializeSession needs from a store, synchronously: the SQLite
 * reader reads on demand, the Postgres reader serves a session read earlier
 * in one snapshot (pgstore.ts snapshotReader). */
export interface SessionReader {
  source(sessionId: string): SessionSource;
  events(sessionId: string): Iterable<Record<string, unknown>>;
}

export function sqliteReader(db: Database): SessionReader {
  return { source: (id) => sessionSource(db, id), events: (id) => readSessionEvents(db, id) };
}
