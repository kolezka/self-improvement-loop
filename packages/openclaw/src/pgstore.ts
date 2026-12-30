// Read OpenClaw sessions from Postgres. OpenClaw 2026.11 with
// `storage.engine: "postgres"` gives each agent a schema
// `openclaw_agent_<hex>` holding the same tables as the SQLite agent store;
// the stub SQLite file at the agent's store path names that schema
// (store.ts readStoreAnchor). OpenClaw can leave an older schema of the same
// agent behind, so the schema must also name that agent and the anchor's
// store id before anything is read (checkIdentity).
//
// Strictly read only: the connection starts with
// default_transaction_read_only=on, the session is set READ ONLY, and every
// read runs in one READ ONLY REPEATABLE READ transaction, so a session's
// window and events come from the same snapshot. The DSN never reaches a log
// or an error message.

import { CLIENT_ONLY_PARAMS, driverUrl, type PgTls, scrubDsn, tlsOption as sharedTlsOption } from "@sil/core/pg-url";
import { SQL } from "bun";
import {
  COLD_COLUMNS,
  decodeArchive,
  decodeSessionRows,
  OPTIONAL,
  REQUIRED,
  StoreUnavailableError,
  TranscriptDecodeError,
  TranscriptSchemaError,
  validAgentSchema,
  type ArchiveRow,
  type ColdArchive,
  type ColdPiece,
  type EventRow,
  type SessionReader,
  type SessionSource,
  type StoreWindow,
} from "./store.ts";

export const DEFAULT_DSN_ENV = "OPENCLAW_DATABASE_DSN";
/** Names the variable that holds the DSN, when it is not OPENCLAW_DATABASE_DSN. */
export const DSN_ENV_OVERRIDE = "SIL_OPENCLAW_PG_DSN_ENV";
/** `1`: encrypt without verifying the server certificate (libpq sslmode=require). */
export const TLS_INSECURE_ENV = "SIL_OPENCLAW_PG_TLS_INSECURE";
/** PEM file with the CA that signed the server certificate; verifies it and the host name. */
export const CA_FILE_ENV = "SIL_OPENCLAW_PG_CA_FILE";

export type PgQuery = (text: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>;

/** One read only connection. `snapshot` runs `fn` in a single READ ONLY
 * REPEATABLE READ transaction. Tests inject their own. */
export interface PgClient {
  snapshot<T>(fn: (q: PgQuery) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export type PgConnect = (dsn: string, env: NodeJS.ProcessEnv) => Promise<PgClient>;

export function dsnEnvName(env: NodeJS.ProcessEnv): string {
  const name = env[DSN_ENV_OVERRIDE]?.trim();
  return name ? name : DEFAULT_DSN_ENV;
}

/** The DSN for a Postgres-anchored agent. Missing is a configuration error,
 * never an empty store. */
export function requireDsn(agentId: string, schema: string, env: NodeJS.ProcessEnv): string {
  const name = dsnEnvName(env);
  const dsn = env[name]?.trim();
  if (!dsn) {
    throw new StoreUnavailableError(
      `agent ${agentId} stores its sessions in Postgres schema ${schema}, but ${name} is not set: export the OpenClaw gateway's database DSN (see docs/OPENCLAW.md, Postgres session store)`,
    );
  }
  return dsn;
}

/** TLS for Bun.SQL, from the OpenClaw reader's variables (see @sil/core/pg-url). */
export function tlsOption(dsn: string, env: NodeJS.ProcessEnv): PgTls {
  return sharedTlsOption(dsn, {
    dsnName: dsnEnvName(env),
    insecure: env[TLS_INSECURE_ENV] === "1",
    caFile: env[CA_FILE_ENV],
    caFileName: CA_FILE_ENV,
    fail: (message) => new StoreUnavailableError(message),
  });
}

export { CLIENT_ONLY_PARAMS, driverUrl, scrubDsn };

export const connectPg: PgConnect = async (dsn, env) => {
  const sql = new SQL({
    url: driverUrl(dsn),
    max: 1,
    tls: tlsOption(dsn, env),
    // Server side: every transaction on this connection is read only, even a
    // statement sent outside snapshot().
    connection: { default_transaction_read_only: "on", application_name: "sil-openclaw" },
  });
  try {
    const conn = await sql.reserve();
    await conn.unsafe("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    return {
      async snapshot(fn) {
        await conn.unsafe("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        try {
          const out = await fn((text, params) => conn.unsafe(text, params) as Promise<Array<Record<string, unknown>>>);
          await conn.unsafe("COMMIT");
          return out;
        } catch (err) {
          await conn.unsafe("ROLLBACK").catch(() => undefined);
          throw err;
        }
      },
      async close() {
        conn.release();
        await sql.close({ timeout: 5 });
      },
    };
  } catch (err) {
    await sql.close({ timeout: 1 }).catch(() => undefined);
    throw err;
  }
};

function num(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  // int8 arrives as a string (or a BigInt with `bigint: true`).
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`not a number: ${String(value)}`);
  return n;
}

function windowRow(row: Record<string, unknown>): StoreWindow {
  return {
    session_id: String(row["session_id"]),
    session_key: String(row["session_key"]),
    started_at: num(row["started_at"]),
    ended_at: num(row["ended_at"]),
    status: row["status"] === null || row["status"] === undefined ? null : String(row["status"]),
    transcript_updated_at: num(row["transcript_updated_at"]),
  } as StoreWindow;
}

function eventRow(row: Record<string, unknown>): EventRow & { pointer?: number | null } {
  const zstd = row["event_zstd"];
  return {
    pointer: num(row["pointer"]),
    seq: num(row["seq"]) as number,
    event_json: row["event_json"] === null || row["event_json"] === undefined ? null : String(row["event_json"]),
    event_zstd: zstd === null || zstd === undefined ? null : (zstd as Uint8Array),
  };
}

function coldPiece(row: Record<string, unknown>): ColdPiece {
  const blob = row["archive_blob"];
  return {
    archive_name: String(row["archive_name"]),
    archive_sha256: String(row["archive_sha256"]),
    archive_bytes: num(row["archive_bytes"]) as number,
    event_count: num(row["event_count"]) as number,
    last_seq: num(row["last_seq"]) as number,
    archive_blob: blob == null ? null : (blob as Uint8Array),
  };
}

/** Where an OpenClaw agent schema says whose it is (OpenClaw 2026.12). */
export const IDENTITY: Record<string, string[]> = {
  schema_meta: ["meta_key", "agent_id"],
  openclaw_schema_meta: ["store", "store_id"],
};

export interface PgAnchor {
  schema: string;
  storeId: string;
}

function describe(values: unknown[]): string {
  return values.length === 1 ? JSON.stringify(values[0]) : `(${values.length} rows)`;
}

const WINDOW_COLUMNS = "session_id, session_key, started_at, ended_at, status, transcript_updated_at";

/** One session read in one snapshot: what the locked enqueue step needs,
 * so no await happens while the session lock is held. */
export interface PgSessionSnapshot {
  window: StoreWindow | null;
  source: SessionSource;
  offBranchFirst: EventRow | null;
  rows: Array<EventRow & { pointer?: number | null }>;
  /** Set when the source is `deleted`. */
  archive?: ArchiveRow;
  /** Set when the source is `cold`. */
  cold?: ColdArchive;
}

export class PgAgentStore {
  private readonly t: (table: string) => string;
  private readonly optional = new Set<string>();

  constructor(
    readonly agentId: string,
    readonly schema: string,
    private readonly client: PgClient,
    private readonly dsn: string,
  ) {
    validAgentSchema(schema);
    this.t = (table) => `"${schema}".${table}`;
  }

  /** Connect, then check the columns the reader needs and that the schema
   * is the one the anchor means. */
  static async open(agentId: string, anchor: PgAnchor, env: NodeJS.ProcessEnv, connect: PgConnect = connectPg): Promise<PgAgentStore> {
    const { schema, storeId } = anchor;
    const dsn = requireDsn(agentId, schema, env);
    let client: PgClient;
    try {
      client = await connect(dsn, env);
    } catch (err) {
      throw new StoreUnavailableError(`agent ${agentId}: cannot connect to Postgres for schema ${schema}: ${scrubDsn(String((err as Error)?.message ?? err), dsn)}`);
    }
    const store = new PgAgentStore(agentId, schema, client, dsn);
    try {
      await store.checkSchema();
      await store.checkIdentity(storeId);
    } catch (err) {
      await store.close();
      throw err;
    }
    return store;
  }

  private async run<T>(fn: (q: PgQuery) => Promise<T>): Promise<T> {
    try {
      return await this.client.snapshot(fn);
    } catch (err) {
      if (err instanceof TranscriptDecodeError || err instanceof TranscriptSchemaError || err instanceof StoreUnavailableError) throw err;
      throw new StoreUnavailableError(`agent ${this.agentId}: Postgres schema ${this.schema}: ${scrubDsn(String((err as Error)?.message ?? err), this.dsn)}`);
    }
  }

  async checkSchema(): Promise<void> {
    const rows = await this.run((q) => q("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = $1", [this.schema]));
    // information_schema lists only what the user may read, so nothing at all
    // means a missing schema or a user without grants, not a schema change.
    if (rows.length === 0) {
      throw new StoreUnavailableError(`agent ${this.agentId}: Postgres schema ${this.schema} is missing or the user has no SELECT grant on it`);
    }
    const present = new Set(rows.map((r) => `${String(r["table_name"])}.${String(r["column_name"])}`));
    for (const table of Object.keys(IDENTITY)) {
      // A role granted only the transcript tables sees nothing of these; that
      // is a grant to fix, not a schema change that fails the session.
      if (![...present].some((key) => key.startsWith(`${table}.`))) {
        throw new StoreUnavailableError(`agent ${this.agentId}: Postgres table ${this.schema}.${table} is missing or the user has no SELECT grant on it`);
      }
    }
    const visible = (table: string) => [...present].some((key) => key.startsWith(`${table}.`));
    // pg_class lists a table without a grant on it. That is a grant to fix:
    // reading on would retire sessions as gone or broken.
    for (const table of [...Object.keys(REQUIRED), ...Object.keys(OPTIONAL)]) {
      if (visible(table)) continue;
      const hidden = await this.run((q) =>
        q("SELECT 1 AS x FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2", [this.schema, table]),
      );
      if (hidden.length > 0) throw new StoreUnavailableError(`agent ${this.agentId}: the user has no SELECT grant on Postgres table ${this.schema}.${table}`);
    }
    for (const [table, columns] of [...Object.entries(REQUIRED), ...Object.entries(IDENTITY)]) {
      for (const column of columns) {
        if (!present.has(`${table}.${column}`)) throw new TranscriptSchemaError(table, column, `Postgres schema ${this.schema}`);
      }
    }
    for (const [table, columns] of Object.entries(OPTIONAL)) {
      if (!visible(table)) continue;
      for (const column of columns) {
        if (!present.has(`${table}.${column}`)) throw new TranscriptSchemaError(table, column, `Postgres schema ${this.schema}`);
      }
      this.optional.add(table);
    }
  }

  /** Refuse a schema that belongs to another agent or store: a stale schema
   * read in its place would look like a healthy, quiet agent. */
  async checkIdentity(storeId: string): Promise<void> {
    const [agents, stores] = await this.run(async (q) => [
      await q(`SELECT agent_id FROM ${this.t("schema_meta")} WHERE meta_key = 'primary'`, []),
      await q(`SELECT store_id FROM ${this.t("openclaw_schema_meta")} WHERE store = 'agent'`, []),
    ]);
    const agentIds = agents.map((r) => r["agent_id"]);
    if (agentIds.length !== 1 || agentIds[0] !== this.agentId) {
      throw new StoreUnavailableError(`agent ${this.agentId}: Postgres schema ${this.schema} records agent ${describe(agentIds)}, not ${this.agentId}`);
    }
    const storeIds = stores.map((r) => r["store_id"]);
    if (storeIds.length !== 1 || storeIds[0] !== storeId) {
      throw new StoreUnavailableError(`agent ${this.agentId}: Postgres schema ${this.schema} records store ${describe(storeIds)}, but the anchor names ${storeId}`);
    }
  }

  async listWindows(sinceMs: number): Promise<StoreWindow[]> {
    const rows = await this.run((q) =>
      q(`SELECT ${WINDOW_COLUMNS} FROM ${this.t("session_windows")} WHERE transcript_updated_at >= $1 ORDER BY transcript_updated_at DESC`, [sinceMs]),
    );
    return rows.map(windowRow);
  }

  async getWindow(sessionId: string): Promise<StoreWindow | null> {
    const rows = await this.run((q) => q(`SELECT ${WINDOW_COLUMNS} FROM ${this.t("session_windows")} WHERE session_id = $1`, [sessionId]));
    return rows.length === 0 ? null : windowRow(rows[0]!);
  }

  /** Same queries and order as the SQLite reader (store.ts readSessionEvents). */
  async readSession(sessionId: string): Promise<PgSessionSnapshot> {
    return this.run(async (q) => {
      const win = await q(`SELECT ${WINDOW_COLUMNS} FROM ${this.t("session_windows")} WHERE session_id = $1`, [sessionId]);
      const window = win.length === 0 ? null : windowRow(win[0]!);
      const none: PgSessionSnapshot = { window, source: { kind: "missing" }, offBranchFirst: null, rows: [] };
      // Cold storage first: it leaves rows without content in transcript_events.
      const [cold] = await q(`SELECT generation, storage, ${COLD_COLUMNS} FROM ${this.t("session_transcript_cold_archives")} WHERE session_id = $1`, [sessionId]);
      if (cold !== undefined) {
        const chunks = this.optional.has("session_transcript_cold_archive_chunks")
          ? await q(`SELECT ${COLD_COLUMNS} FROM ${this.t("session_transcript_cold_archive_chunks")} WHERE session_id = $1 ORDER BY chunk_index`, [sessionId])
          : [];
        const pieces = (chunks.length > 0 ? chunks : [cold]).map(coldPiece);
        return { ...none, source: { kind: "cold" }, cold: { generation: String(cold["generation"]), storage: String(cold["storage"]), event_count: num(cold["event_count"]) as number, pieces } };
      }
      if ((await q(`SELECT 1 AS x FROM ${this.t("transcript_events")} WHERE session_id = $1 LIMIT 1`, [sessionId])).length === 0) {
        if (!this.optional.has("session_transcript_archives")) return none;
        const [archive] = await q(
          `SELECT encoding, archive_blob FROM ${this.t("session_transcript_archives")} WHERE session_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [sessionId],
        );
        if (archive === undefined) return none;
        const blob = archive["archive_blob"];
        return { ...none, source: { kind: "deleted" }, archive: { encoding: String(archive["encoding"]), archive_blob: blob == null ? null : (blob as Uint8Array) } };
      }
      const hasActive = (await q(`SELECT 1 AS x FROM ${this.t("session_transcript_active_events")} WHERE session_id = $1 LIMIT 1`, [sessionId])).length > 0;
      let offBranchFirst: EventRow | null = null;
      let rows;
      if (hasActive) {
        const first = await q(
          `SELECT seq, event_json, event_zstd FROM ${this.t("transcript_events")} WHERE session_id = $1
           AND seq NOT IN (SELECT event_seq FROM ${this.t("session_transcript_active_events")} WHERE session_id = $1)
           ORDER BY seq LIMIT 1`,
          [sessionId],
        );
        offBranchFirst = first.length === 0 ? null : eventRow(first[0]!);
        rows = await q(
          `SELECT a.event_seq AS pointer, e.seq, e.event_json, e.event_zstd FROM ${this.t("session_transcript_active_events")} a
           LEFT JOIN ${this.t("transcript_events")} e ON e.session_id = a.session_id AND e.seq = a.event_seq
           WHERE a.session_id = $1 ORDER BY a.active_position`,
          [sessionId],
        );
      } else {
        rows = await q(`SELECT seq, event_json, event_zstd FROM ${this.t("transcript_events")} WHERE session_id = $1 ORDER BY seq`, [sessionId]);
      }
      return { window, source: { kind: "events" }, offBranchFirst, rows: rows.map(eventRow) };
    });
  }

  async close(): Promise<void> {
    await this.client.close().catch(() => undefined);
  }
}

/** A sync reader over one pre-read session. */
export function snapshotReader(snap: PgSessionSnapshot): SessionReader {
  return {
    source: () => snap.source,
    events: (sessionId) => snap.archive !== undefined ? decodeArchive(sessionId, snap.archive) : decodeSessionRows(sessionId, snap.offBranchFirst, snap.rows),
  };
}
