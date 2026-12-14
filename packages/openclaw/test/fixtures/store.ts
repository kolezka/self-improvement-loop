// Builds an OpenClaw agent store with the tables and columns verified on the
// host (OpenClaw 2026.10.8). Only what the reader touches is created.

import { Database } from "bun:sqlite";

export interface FixtureSession {
  id: string;
  key: string;
  events: Array<Record<string, unknown>>;
  zstd?: boolean;
  /** Seqs on the active branch, in order. */
  active?: number[];
  /** The session left transcript_events and lives only in the cold archive. */
  coldOnly?: boolean;
  endedAt?: number | null;
  updatedAt: number;
}

export interface StoreIdentity {
  agentId: string;
  storeId: string;
}

/** What the Postgres schema anchored by buildAnchorStub records about itself. */
export const FIXTURE_IDENTITY: StoreIdentity = { agentId: "software-factory", storeId: "416b4a95-c347-4bd6-a831-9dd585851fa5" };

export interface BuildOptions {
  /** Columns of transcript_events to leave out, to simulate a schema change. */
  omitEventColumns?: string[];
  /** The agent and store the schema says it belongs to; null leaves both
   * identity tables out. */
  identity?: StoreIdentity | null;
}

const EVENT_COLUMNS: Array<[string, string]> = [
  ["session_id", "TEXT NOT NULL"],
  ["seq", "INTEGER NOT NULL"],
  ["event_json", "TEXT"],
  ["created_at", "INTEGER"],
  ["event_zstd", "BLOB"],
  ["event_utf8_bytes", "INTEGER"],
  ["navigation_json", "TEXT"],
];

export function buildStore(file: string, sessions: FixtureSession[], opts: BuildOptions = {}): void {
  const omit = new Set(opts.omitEventColumns ?? []);
  const db = new Database(file, { create: true });
  try {
    const cols = EVENT_COLUMNS.filter(([name]) => !omit.has(name)).map(([name, type]) => `${name} ${type}`);
    db.run(`CREATE TABLE transcript_events (${cols.join(", ")}, PRIMARY KEY (session_id, seq))`);
    db.run(
      `CREATE TABLE session_windows (session_id TEXT PRIMARY KEY, session_key TEXT NOT NULL, started_at INTEGER,
        ended_at INTEGER, status TEXT, transcript_updated_at INTEGER, model_provider TEXT, model TEXT,
        parent_session_key TEXT, spawned_by TEXT)`,
    );
    db.run(
      `CREATE TABLE session_transcript_active_events (session_id TEXT NOT NULL, active_position INTEGER NOT NULL,
        event_seq INTEGER NOT NULL, PRIMARY KEY (session_id, active_position))`,
    );
    db.run(`CREATE TABLE session_transcript_cold_archives (session_id TEXT PRIMARY KEY, storage TEXT, archive_blob BLOB)`);
    const identity = opts.identity === undefined ? FIXTURE_IDENTITY : opts.identity;
    if (identity !== null) {
      db.run("CREATE TABLE schema_meta (meta_key TEXT PRIMARY KEY, role TEXT, schema_version INTEGER, agent_id TEXT)");
      db.query("INSERT INTO schema_meta VALUES ('primary', 'agent', 43, ?)").run(identity.agentId);
      db.query("INSERT INTO schema_meta VALUES ('media-persistence-rows-v1', 'agent', 1, ?)").run(identity.agentId);
      db.run("CREATE TABLE openclaw_schema_meta (store TEXT PRIMARY KEY, store_id TEXT, version INTEGER)");
      db.query("INSERT INTO openclaw_schema_meta VALUES ('agent', ?, 43)").run(identity.storeId);
    }
    for (const s of sessions) addSession(db, s, omit);
  } finally {
    db.close();
  }
}

/** Append events to a session already in the store and move its update time. */
export function appendEvents(file: string, sessionId: string, events: Array<Record<string, unknown>>, updatedAt: number): void {
  const db = new Database(file);
  try {
    const row = db.query("SELECT COALESCE(MAX(seq), -1) AS seq FROM transcript_events WHERE session_id = ?").get(sessionId) as { seq: number };
    let seq = row.seq + 1;
    for (const ev of events) {
      db.query("INSERT INTO transcript_events (session_id, seq, event_json, created_at) VALUES (?, ?, ?, ?)").run(sessionId, seq, JSON.stringify(ev), updatedAt);
      seq += 1;
    }
    db.query("UPDATE session_windows SET transcript_updated_at = ? WHERE session_id = ?").run(updatedAt, sessionId);
  } finally {
    db.close();
  }
}

function addSession(db: Database, s: FixtureSession, omit: Set<string>): void {
  db.query(
    "INSERT INTO session_windows (session_id, session_key, started_at, ended_at, status, transcript_updated_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(s.id, s.key, s.updatedAt - 1000, s.endedAt ?? null, s.endedAt ? "ended" : "active", s.updatedAt);
  if (s.coldOnly === true) {
    db.query("INSERT INTO session_transcript_cold_archives (session_id, storage, archive_blob) VALUES (?, 'sqlite', ?)").run(s.id, new Uint8Array([1, 2, 3]));
    return;
  }
  s.events.forEach((ev, seq) => {
    const json = JSON.stringify(ev);
    if (s.zstd === true && !omit.has("event_zstd")) {
      db.query("INSERT INTO transcript_events (session_id, seq, event_zstd, created_at) VALUES (?, ?, ?, ?)").run(s.id, seq, Bun.zstdCompressSync(json), s.updatedAt);
    } else {
      db.query("INSERT INTO transcript_events (session_id, seq, event_json, created_at) VALUES (?, ?, ?, ?)").run(s.id, seq, json, s.updatedAt);
    }
  });
  (s.active ?? []).forEach((eventSeq, position) => {
    db.query("INSERT INTO session_transcript_active_events (session_id, active_position, event_seq) VALUES (?, ?, ?)").run(s.id, position, eventSeq);
  });
}

/** A minimal OpenClaw transcript: header with cwd, one user prompt, one reply. */
export function sampleEvents(sessionId: string, cwd: string, prompt = "fix the build"): Array<Record<string, unknown>> {
  return [
    { type: "session", id: sessionId, cwd },
    { type: "message", message: { role: "user", content: prompt } },
    { type: "message", message: { role: "assistant", content: [{ type: "text", text: "done" }] } },
  ];
}

/** The 8 KB stub OpenClaw 2026.11 leaves at the agent's SQLite path when
 * `storage.engine` is "postgres": only the anchor naming the schema. */
export function buildAnchorStub(file: string, schema: string, engine = "postgres", storeId = FIXTURE_IDENTITY.storeId): void {
  const db = new Database(file, { create: true });
  try {
    db.run("CREATE TABLE openclaw_engine_anchor (store_id TEXT PRIMARY KEY, engine TEXT NOT NULL, schema TEXT NOT NULL)");
    db.query("INSERT INTO openclaw_engine_anchor (store_id, engine, schema) VALUES (?, ?, ?)").run(storeId, engine, schema);
  } finally {
    db.close();
  }
}

/** A Postgres connection faked over a fixture SQLite store with the same
 * tables: the reader's SQL runs with the schema prefix removed and $n made
 * ?n, information_schema is answered from PRAGMA, and int8 columns come back
 * as strings like Bun.SQL returns them. Records every statement. */
export function fakePgConnect(file: string, log: string[] = []) {
  return async (_dsn: string, _env: NodeJS.ProcessEnv) => {
    const db = new Database(file, { readonly: true });
    const q = async (text: string, params: unknown[]): Promise<Array<Record<string, unknown>>> => {
      log.push(text);
      if (text.includes("information_schema.columns")) {
        const tables = db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>;
        return tables.flatMap(({ name }) =>
          (db.query(`PRAGMA table_info(${name})`).all() as Array<{ name: string }>).map((c) => ({ table_name: name, column_name: c.name })),
        );
      }
      const sqliteText = text.replace(/"openclaw_agent_[0-9a-f]+"\./g, "").replace(/\$(\d+)/g, "?$1");
      const rows = db.query(sqliteText).all(...(params as Array<string | number>)) as Array<Record<string, unknown>>;
      return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "number" ? String(v) : v])));
    };
    return {
      async snapshot<T>(fn: (q: (text: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>) => Promise<T>): Promise<T> {
        return fn(q);
      },
      async close() {
        db.close();
      },
    };
  };
}
