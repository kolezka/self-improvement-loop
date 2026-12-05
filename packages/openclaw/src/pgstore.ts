// Read OpenClaw sessions from Postgres. OpenClaw 2026.11 with
// `storage.engine: "postgres"` gives each agent a schema
// `openclaw_agent_<hex>` holding the same tables as the SQLite agent store;
// the stub SQLite file at the agent's store path names that schema
// (store.ts readStoreAnchor).
//
// Strictly read only: the connection starts with
// default_transaction_read_only=on, the session is set READ ONLY, and every
// read runs in one READ ONLY REPEATABLE READ transaction, so a session's
// window and events come from the same snapshot. The DSN never reaches a log
// or an error message.

import { readFileSync } from "node:fs";
import { SQL } from "bun";
import {
  decodeSessionRows,
  REQUIRED,
  StoreUnavailableError,
  TranscriptDecodeError,
  TranscriptSchemaError,
  validAgentSchema,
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

/** TLS for Bun.SQL. A mode in the `tls` option beats the URL's sslmode, so
 * a DSN with sslmode=require (encrypt, never verify) is verified unless the
 * operator opts out. sslmode=disable is honoured: no TLS at all. */
export function tlsOption(dsn: string, env: NodeJS.ProcessEnv): false | "require" | { rejectUnauthorized: true; ca?: string } {
  let sslmode: string | null = null;
  try {
    sslmode = new URL(dsn).searchParams.get("sslmode");
  } catch {
    throw new StoreUnavailableError(`${dsnEnvName(env)} is not a postgres:// URL`);
  }
  if (env[TLS_INSECURE_ENV] === "1") return "require";
  const caFile = env[CA_FILE_ENV]?.trim();
  if (caFile) {
    let ca: string;
    try {
      ca = readFileSync(caFile, "utf8");
    } catch (err) {
      throw new StoreUnavailableError(`${CA_FILE_ENV}: cannot read ${caFile}: ${(err as Error).message}`);
    }
    return { rejectUnauthorized: true, ca };
  }
  if (sslmode === "disable") return false;
  return { rejectUnauthorized: true };
}

/** Remove the DSN and its password from a driver message before it travels. */
export function scrubDsn(message: string, dsn: string): string {
  let out = message.split(dsn).join("<dsn>");
  try {
    const password = new URL(dsn).password;
    if (password) {
      for (const p of new Set([password, decodeURIComponent(password)])) if (p) out = out.split(p).join("<redacted>");
    }
  } catch {
    // not a URL: the whole-string replacement above is all we can do
  }
  return out;
}

/** URL query parameters that only node-pg understands. Bun.SQL sends unknown
 * parameters to the server at startup, which refuses them, so OpenClaw's own
 * DSN (`uselibpqcompat=true`) could not connect. */
export const CLIENT_ONLY_PARAMS = ["uselibpqcompat"] as const;

/** The DSN Bun.SQL gets: the same URL without node-pg-only parameters. */
export function driverUrl(dsn: string): string {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return dsn;
  }
  let changed = false;
  for (const name of CLIENT_ONLY_PARAMS) {
    if (url.searchParams.has(name)) {
      url.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? url.toString() : dsn;
}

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

const WINDOW_COLUMNS = "session_id, session_key, started_at, ended_at, status, transcript_updated_at";

/** One session read in one snapshot: what the locked materialize step needs,
 * so no await happens while the session lock is held. */
export interface PgSessionSnapshot {
  window: StoreWindow | null;
  source: SessionSource;
  offBranchFirst: EventRow | null;
  rows: Array<EventRow & { pointer?: number | null }>;
}

export class PgAgentStore {
  private readonly t: (table: string) => string;

  constructor(
    readonly agentId: string,
    readonly schema: string,
    private readonly client: PgClient,
    private readonly dsn: string,
  ) {
    validAgentSchema(schema);
    this.t = (table) => `"${schema}".${table}`;
  }

  /** Connect, then check the columns the reader needs. */
  static async open(agentId: string, schema: string, env: NodeJS.ProcessEnv, connect: PgConnect = connectPg): Promise<PgAgentStore> {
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
    for (const [table, columns] of Object.entries(REQUIRED)) {
      for (const column of columns) {
        if (!present.has(`${table}.${column}`)) throw new TranscriptSchemaError(table, column, `Postgres schema ${this.schema}`);
      }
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
      if ((await q(`SELECT 1 AS x FROM ${this.t("transcript_events")} WHERE session_id = $1 LIMIT 1`, [sessionId])).length === 0) {
        const cold = await q(`SELECT 1 AS x FROM ${this.t("session_transcript_cold_archives")} WHERE session_id = $1 LIMIT 1`, [sessionId]);
        return cold.length > 0 ? { ...none, source: { kind: "cold-archived" } } : none;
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

/** A sync reader over one pre-read session, for materializeSession. */
export function snapshotReader(snap: PgSessionSnapshot): SessionReader {
  return {
    source: () => snap.source,
    events: (sessionId) => decodeSessionRows(sessionId, snap.offBranchFirst, snap.rows),
  };
}
