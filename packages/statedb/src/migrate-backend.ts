// sil state migrate-backend (design 3.3 to 3.5): move loop state between the
// SQLite file and a PostgreSQL schema, under a fence, with parity checked on
// real content before the switch. Each step is journaled before it runs, so a
// crash is resumed (--resume) instead of guessed. Its own Bun.SQL session,
// not the backend's worker: the backend refuses a schema that is not ready,
// and this command is what makes it ready. The CLI loads this module by its
// own subpath, so nothing else carries Bun.SQL through it.

import { SQL } from "bun";
import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, renameSync, rmdirSync, statSync, unlinkSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type Config, ConfigError, fsx, LockHeld, loadConfig, paths, saveConfig, stateBackendChoice, writeHookSnapshot } from "@sil/core";
import { scrubDsn } from "@sil/core/pg-url";
import { Lock } from "@sil/core/worker-lock";
import { readAliasesOn } from "./aliases.ts";
import { readDocOn, storeRef } from "./docs.ts";
import { SUSPENDED_KEY } from "./import.ts";
import { deriveColumns, insertLogRowWithId, StoredRecord } from "./log-row.ts";
import { MIGRATED_KEY, migratedAt } from "./migrations.ts";
import { connect, prepare, probeDir, recordProbe } from "./open.ts";
import { pgConnection, PostgresBackend, type PgTlsMode, tlsMode } from "./pg-backend.ts";
import { checkSchemaName, ladderSql, PG_SCHEMA_VERSION, READY } from "./pg-schema.ts";
import { readReflectionIndexOn } from "./reflection-index.ts";
import { closeState } from "./select.ts";
import { STORES, type StoreName, type StoreRef, worldKey } from "./stores.ts";
import { readRecordsOn } from "./streams.ts";
import { type Stream, STREAMS } from "./stream-table.ts";

export type Target = "postgres" | "sqlite";

/** A refusal or a failed step. The message names what to do and never holds
 * the DSN, its password or any row content. */
export class MigrateError extends Error {
  override name = "MigrateError";
}

export interface MigrateOptions {
  to: Target;
  dryRun?: boolean;
  resume?: boolean;
  env?: NodeJS.ProcessEnv;
  /** Tests only: called with each step name before it runs (after it is
   * journaled), and with "copy-batch" after each batch the copy sends. */
  faultForTest?: (step: string) => void | Promise<void>;
}

export interface TableParity {
  rows: number;
  sha256: string;
}

export interface ParityReport {
  ok: boolean;
  /** Per table, as read back from each side. */
  source: Record<string, TableParity>;
  target: Record<string, TableParity>;
  /** log_records rows per stream and world, source side. */
  streams: { stream: string; world: string | null; rows: number }[];
  /** Tables and checks that differ, by name only. */
  mismatches: string[];
  positiveControls: number;
  sequences: Record<string, { maxId: string; next: string }>;
  /** Reader calls compared deep equal; null when skipped (a dry run of the forward copy). */
  readers: number | null;
}

export interface MigrateResult {
  to: Target;
  outcome: "migrated" | "noop" | "dry_run";
  message: string;
  steps: string[];
  parity: ParityReport | null;
  reportPath: string | null;
  restart: string[];
  /** The postgres connection's TLS, once one was opened. */
  tls?: PgTlsMode;
}

// --- table layout ------------------------------------------------------------

type Kind = "int" | "text" | "real" | "bytes";

interface TableSpec {
  name: string;
  cols: readonly (readonly [string, Kind])[];
  /** Key columns, in order; an id key sorts as an integer. */
  key: readonly string[];
}

/** Every loop-state table both backends hold, in copy order (foreign keys:
 * legacy_imports first). delete_permit is always empty outside a delete. */
const TABLES: readonly TableSpec[] = [
  {
    name: "legacy_imports",
    key: ["id"],
    cols: [
      ["id", "int"],
      ["store", "text"],
      ["world", "text"],
      ["original_path", "text"],
      ["backup_path", "text"],
      ["state", "text"],
      ["origin", "text"],
      ["superseded_by", "int"],
      ["lines_imported", "int"],
      ["lines_quarantined", "int"],
      ["lines_blank", "int"],
      ["sha256", "text"],
      ["size", "int"],
      ["dev", "int"],
      ["ino", "int"],
      ["failure", "text"],
      ["started_at", "text"],
      ["verified_at", "text"],
    ],
  },
  {
    name: "log_records",
    key: ["id"],
    cols: [
      ["id", "int"],
      ["stream", "text"],
      ["ts", "text"],
      ["world", "text"],
      ["body", "text"],
      ["recorded_at", "text"],
      ["import_id", "int"],
      ["ref", "text"],
      ["kind", "text"],
    ],
  },
  {
    name: "quarantine",
    key: ["id"],
    cols: [
      ["id", "int"],
      ["store", "text"],
      ["source", "text"],
      ["import_id", "int"],
      ["line_no", "int"],
      ["reason", "text"],
      ["raw", "bytes"],
      ["quarantined_at", "text"],
      ["world", "text"],
    ],
  },
  {
    name: "docs",
    key: ["name", "world"],
    cols: [
      ["name", "text"],
      ["world", "text"],
      ["body", "text"],
      ["updated_at", "text"],
    ],
  },
  {
    name: "aliases",
    key: ["world", "alias"],
    cols: [
      ["world", "text"],
      ["alias", "text"],
      ["canonical", "text"],
    ],
  },
  {
    name: "reflection_index",
    key: ["path"],
    cols: [
      ["path", "text"],
      ["dir_world", "text"],
      ["id", "text"],
      ["world", "text"],
      ["pattern", "text"],
      ["session_id", "text"],
      ["created", "text"],
      ["created_at", "text"],
      ["head", "text"],
      ["size", "int"],
      ["mtime_ms", "real"],
      ["ino", "int"],
      ["indexed_at", "text"],
    ],
  },
  {
    name: "meta",
    key: ["key"],
    cols: [
      ["key", "text"],
      ["value", "text"],
    ],
  },
];

const spec = (name: string): TableSpec => TABLES.find((t) => t.name === name)!;
const colIndex = (t: TableSpec, col: string): number => t.cols.findIndex(([c]) => c === col);

/** meta keys that belong to one backend or one host, never copied or compared:
 * the filesystem probe, the postgres ladder and state, and the seal. */
const LOCAL_META = new Set(["fs_class", "fs_dev", "fs_probed_at", "schema_version", "backend_state", MIGRATED_KEY]);

/** Tables with an identity sequence on postgres and AUTOINCREMENT on SQLite. */
const AUTOINCREMENT = ["log_records", "legacy_imports"] as const;
const WITH_SEQUENCE = ["log_records", "legacy_imports", "quarantine"] as const;

export const BATCH_ROWS = 1000;
const MAX_SAFE_ID = 2n ** 53n;

const BACKFILLING = "backfilling";
const DRAINING = "draining";

// --- canonical rows ----------------------------------------------------------

/** One row as both sides serialize it: every value a string or null. */
type Canon = (string | null)[];
type Snapshot = Map<string, Canon[]>;

function intText(v: unknown, where: string): string {
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "number" && Number.isInteger(v)) return BigInt(v).toString();
  if (typeof v === "string" && /^-?[0-9]+$/.test(v)) return BigInt(v).toString();
  throw new MigrateError(`${where} holds a value that is not an integer`);
}

function canonValue(kind: Kind, v: unknown, where: string): string | null {
  if (v === null || v === undefined) return null;
  switch (kind) {
    case "int":
      return intText(v, where);
    case "real": {
      const n = typeof v === "bigint" ? Number(v) : Number(v);
      if (!Number.isFinite(n)) throw new MigrateError(`${where} holds a value that is not a finite number`);
      return String(n);
    }
    case "text":
      if (typeof v !== "string") throw new MigrateError(`${where} holds a value that is not text`);
      return v;
    case "bytes":
      if (typeof v === "string") return Buffer.from(v, "utf8").toString("base64");
      if (v instanceof Uint8Array) return Buffer.from(v).toString("base64");
      throw new MigrateError(`${where} holds a value that is not text or bytes`);
  }
}

function canonRow(t: TableSpec, raw: Record<string, unknown>): Canon {
  return t.cols.map(([col, kind]) => canonValue(kind, raw[col], `${t.name}.${col}`));
}

function compareKeys(t: TableSpec, a: Canon, b: Canon): number {
  for (const k of t.key) {
    const i = colIndex(t, k);
    const x = a[i] ?? null;
    const y = b[i] ?? null;
    if (x === y) continue;
    if (x === null) return -1;
    if (y === null) return 1;
    if (k === "id") return BigInt(x) < BigInt(y) ? -1 : 1;
    // Byte order, as SQLite's BINARY and postgres' "C" collation compare.
    const c = Buffer.compare(Buffer.from(x, "utf8"), Buffer.from(y, "utf8"));
    if (c !== 0) return c;
  }
  return 0;
}

const sortRows = (t: TableSpec, rows: Canon[]): Canon[] => rows.sort((a, b) => compareKeys(t, a, b));

function digest(rows: Canon[]): string {
  const h = createHash("sha256");
  for (const row of rows) h.update(`${JSON.stringify(row)}\n`);
  return h.digest("hex");
}

/** Refuse an id a JS number would round (design 3.3 step 3). */
function checkIds(snap: Snapshot): void {
  for (const t of TABLES) {
    const i = colIndex(t, "id");
    if (t.key[0] !== "id" || i < 0) continue;
    for (const row of snap.get(t.name) ?? []) {
      if (BigInt(row[i]!) > MAX_SAFE_ID) throw new MigrateError(`${t.name} has an id above 2^53; the copy stops instead of rounding it`);
    }
  }
}

// --- SQLite side -------------------------------------------------------------

/** Run `fn` on a statement prepared for it, then finalize it: a statement
 * left open keeps its connection alive past close(), on a file this command
 * is about to rename. */
function withStatement<T>(db: Database, sql: string, fn: (statement: ReturnType<Database["prepare"]>) => T): T {
  const statement = db.prepare(sql);
  try {
    return fn(statement);
  } finally {
    statement.finalize();
  }
}

/** Every row of `sql`, integers as bigint so no id or inode is rounded.
 * bun:sqlite has safeIntegers; its type declarations lack it. */
const bigRows = (db: Database, sql: string, ...params: bigint[]): Record<string, unknown>[] =>
  withStatement(db, sql, (statement) => {
    (statement as unknown as { safeIntegers(on: boolean): unknown }).safeIntegers(true);
    return statement.all(...params) as Record<string, unknown>[];
  });

/** Every table of the SQLite file, canonical and in key order. log_records
 * rows a schema 4 writer left underived (cols NULL) get ref and kind from
 * their body here, as the next delete or migration would give them. */
function readSqlite(db: Database): Snapshot {
  const snap: Snapshot = new Map();
  for (const t of TABLES) {
    const extra = t.name === "log_records" ? ", cols" : "";
    const raw = bigRows(db, `SELECT ${t.cols.map(([c]) => c).join(", ")}${extra} FROM ${t.name}`);
    const rows: Canon[] = [];
    for (const r of raw) {
      if (t.name === "meta" && LOCAL_META.has(String(r["key"]))) continue;
      if (t.name === "log_records" && (r["cols"] === null || r["cols"] === undefined)) {
        const stored = StoredRecord.fromText(String(r["body"]));
        const d = typeof stored === "string" ? null : deriveColumns(stored, null);
        r["ref"] = d?.ref ?? null;
        r["kind"] = d?.kind ?? null;
      }
      rows.push(canonRow(t, r));
    }
    snap.set(t.name, sortRows(t, rows));
  }
  return snap;
}

function sqliteSequences(db: Database): Map<string, bigint> {
  const out = new Map<string, bigint>();
  const rows = bigRows(db, "SELECT name, seq FROM sqlite_sequence") as { name: string; seq: bigint }[];
  for (const r of rows) out.set(r.name, BigInt(r.seq));
  return out;
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

function removeIfPresent(path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

/** Triggers that make a sealed file refuse every write, even through a
 * handle a running process opened before the seal (design 3.7: an open
 * handle follows the renamed file). */
function sealSql(): string {
  const out: string[] = [];
  for (const t of TABLES) {
    for (const op of ["INSERT", "UPDATE", "DELETE"]) {
      out.push(
        `CREATE TRIGGER IF NOT EXISTS sealed_${t.name}_${op.toLowerCase()} BEFORE ${op} ON ${t.name} BEGIN SELECT RAISE(ABORT, 'loop state was migrated to postgres; this SQLite file is read-only'); END;`,
      );
    }
  }
  return out.join("\n");
}

// --- postgres side -----------------------------------------------------------

type Reserved = Awaited<ReturnType<SQL["reserve"]>>;

/** The migration's own session. Every error leaves here scrubbed of the DSN
 * and its password. */
class Pg {
  private constructor(
    private readonly pool: SQL,
    private readonly conn: Reserved,
    private readonly secrets: string[],
    readonly schema: string,
    readonly tls: PgTlsMode,
  ) {}

  static async open(choice: { dsn: string; dsnEnv: string; schema: string }, env: NodeJS.ProcessEnv): Promise<Pg> {
    const c = pgConnection(choice, env);
    const secrets = [c.dsn, c.url];
    const pool = new SQL({
      url: c.url,
      ...(c.socketPath === null ? {} : { path: c.socketPath }),
      max: 1,
      tls: c.tls,
      connectionTimeout: 10,
      connection: { application_name: "sil-migrate", lock_timeout: "10s" },
    });
    try {
      return new Pg(pool, await pool.reserve(), secrets, c.schema, tlsMode(c.tls));
    } catch (error) {
      await pool.close({ timeout: 1 }).catch(() => undefined);
      throw new MigrateError(`cannot connect to postgres: ${scrubAll(error, secrets)}`);
    }
  }

  t(table: string): string {
    return `"${this.schema}".${table}`;
  }

  async q(text: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
    try {
      return [...(await this.conn.unsafe(text, params))] as Record<string, unknown>[];
    } catch (error) {
      throw new MigrateError(`postgres: ${scrubAll(error, this.secrets)}`);
    }
  }

  async rollback(): Promise<void> {
    await this.conn.unsafe("ROLLBACK").catch(() => undefined);
  }

  async close(): Promise<void> {
    try {
      this.conn.release();
    } catch {
      // Already gone with its connection.
    }
    await this.pool.close({ timeout: 1 }).catch(() => undefined);
  }

  /** meta.backend_state, "absent" without a schema or meta table. */
  async state(): Promise<string | null | "absent"> {
    const rows = await this.q(`SELECT to_regclass($1) IS NOT NULL AS present`, [`"${this.schema}".meta`]);
    if (rows[0]?.["present"] !== true) return "absent";
    const st = await this.q(`SELECT value FROM ${this.t("meta")} WHERE key = 'backend_state'`);
    return (st[0]?.["value"] as string | undefined) ?? null;
  }

  async setState(state: string): Promise<void> {
    await this.q(`INSERT INTO ${this.t("meta")} (key, value) VALUES ('backend_state', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [state]);
  }

  /** The schema and its ladder, inside the caller's transaction. */
  async ensureSchema(): Promise<void> {
    await this.q(`CREATE SCHEMA IF NOT EXISTS "${this.schema}"`);
    const present = (await this.q(`SELECT to_regclass($1) IS NOT NULL AS present`, [`"${this.schema}".meta`]))[0]?.["present"] === true;
    const version = present ? Number((await this.q(`SELECT value FROM ${this.t("meta")} WHERE key = 'schema_version'`))[0]?.["value"] ?? 0) : 0;
    if (version > PG_SCHEMA_VERSION) throw new MigrateError(`postgres schema ${this.schema} has schema_version ${version}, newer than this build (${PG_SCHEMA_VERSION})`);
    if (version < PG_SCHEMA_VERSION) await this.q(ladderSql(this.schema, version));
  }

  /** Lock every table against writers until this transaction ends: the
   * postgres twin of SQLite's BEGIN IMMEDIATE. Readers still read. */
  async fence(): Promise<void> {
    await this.q(`LOCK TABLE ${TABLES.map((t) => this.t(t.name)).join(", ")} IN EXCLUSIVE MODE`);
  }

  async read(): Promise<Snapshot> {
    const snap: Snapshot = new Map();
    for (const t of TABLES) {
      const rows: Canon[] = [];
      for (const r of await this.q(`SELECT ${t.cols.map(([c]) => c).join(", ")} FROM ${this.t(t.name)}`)) {
        if (t.name === "meta" && LOCAL_META.has(String(r["key"]))) continue;
        rows.push(canonRow(t, r));
      }
      snap.set(t.name, sortRows(t, rows));
    }
    return snap;
  }

  async sequenceName(table: string): Promise<string> {
    const rows = await this.q(`SELECT pg_get_serial_sequence($1, 'id') AS seq`, [this.t(table)]);
    const seq = rows[0]?.["seq"];
    if (typeof seq !== "string") throw new MigrateError(`postgres table ${table} has no id sequence`);
    return seq;
  }

  /** The id the sequence hands out next. */
  async nextId(table: string): Promise<bigint> {
    const seq = await this.sequenceName(table);
    const r = (await this.q(`SELECT last_value::text AS last, is_called FROM ${seq}`))[0]!;
    const last = BigInt(String(r["last"]));
    return r["is_called"] === true ? last + 1n : last;
  }
}

function scrubAll(error: unknown, secrets: string[]): string {
  let message = error instanceof Error ? error.message : String(error);
  for (const s of secrets) message = scrubDsn(message, s);
  return message;
}

/** Postgres text refuses a NUL character (design 3.2 item 5). */
function checkNul(t: TableSpec, rows: Canon[]): void {
  for (const row of rows) {
    t.cols.forEach(([col, kind], i) => {
      if (kind === "text" && row[i]?.includes("\u0000")) {
        throw new MigrateError(`${t.name}.${col} holds a NUL character, which postgres text refuses; the copy stops`);
      }
    });
  }
}

/** The SQL that turns element `e` (a JSON array of canonical values, text as
 * base64 of its UTF-8) back into one column value. */
function pgValue(kind: Kind, i: number): string {
  switch (kind) {
    case "int":
      return `(e->>${i})::numeric`;
    case "real":
      return `(e->>${i})::double precision`;
    case "text":
      return `convert_from(decode(e->>${i}, 'base64'), 'UTF8')`;
    case "bytes":
      return `decode(e->>${i}, 'base64')`;
  }
}

const wire = (t: TableSpec, row: Canon): (string | null)[] =>
  row.map((v, i) => (v !== null && t.cols[i]![1] === "text" ? Buffer.from(v, "utf8").toString("base64") : v));

async function copyToPg(pg: Pg, source: Snapshot, seqs: Map<string, bigint>, fault: (step: string) => Promise<void>): Promise<void> {
  // Whatever a failed or drained earlier attempt left. Never ready here.
  await pg.q(`TRUNCATE ${TABLES.filter((t) => t.name !== "meta").map((t) => pg.t(t.name)).join(", ")} RESTART IDENTITY`);
  await pg.q(`DELETE FROM ${pg.t("meta")} WHERE key <> ALL($1::text[])`, [`{${[...LOCAL_META].join(",")}}`]);
  for (const t of TABLES) {
    const rows = source.get(t.name) ?? [];
    checkNul(t, rows);
    const sup = colIndex(t, "superseded_by");
    const cols = t.cols.map(([c]) => c).join(", ");
    const values = t.cols.map(([, kind], i) => (i === sup ? "NULL" : pgValue(kind, i))).join(", ");
    const conflict = t.name === "meta" ? " ON CONFLICT (key) DO UPDATE SET value = excluded.value" : "";
    for (let at = 0; at < rows.length; at += BATCH_ROWS) {
      const batch = rows.slice(at, at + BATCH_ROWS).map((r) => wire(t, r));
      await pg.q(
        `INSERT INTO ${pg.t(t.name)} (${cols}) SELECT ${values} FROM json_array_elements($1::text::json) WITH ORDINALITY AS x(e, ord) ORDER BY ord${conflict}`,
        [JSON.stringify(batch)],
      );
      await fault("copy-batch");
    }
    if (sup >= 0) {
      // superseded_by may point at a later row, so it is set once every row exists.
      const pairs = rows.filter((r) => r[sup] !== null).map((r) => [r[0], r[sup]]);
      for (let at = 0; at < pairs.length; at += BATCH_ROWS) {
        await pg.q(
          `UPDATE ${pg.t(t.name)} l SET superseded_by = (e->>1)::bigint FROM json_array_elements($1::text::json) e WHERE l.id = (e->>0)::bigint`,
          [JSON.stringify(pairs.slice(at, at + BATCH_ROWS))],
        );
      }
    }
  }
  // Sequences: sqlite_sequence for AUTOINCREMENT tables, never max(id): after
  // a delete they differ, and sync floors forbid reusing an id. quarantine
  // has no sqlite_sequence row and starts above max(id).
  for (const name of WITH_SEQUENCE) {
    const t = spec(name);
    const rows = source.get(name) ?? [];
    const max = rows.length === 0 ? 0n : BigInt(rows[rows.length - 1]![0]!);
    const seq = (AUTOINCREMENT as readonly string[]).includes(name) ? (seqs.get(name) ?? 0n) : 0n;
    const last = seq > max ? seq : max;
    const seqName = await pg.sequenceName(t.name);
    if (last === 0n) await pg.q(`SELECT setval($1::regclass, 1, false)`, [seqName]);
    else await pg.q(`SELECT setval($1::regclass, $2::bigint, true)`, [seqName, last.toString()]);
  }
}

// --- parity ------------------------------------------------------------------

interface ParityInput {
  source: Snapshot;
  target: Snapshot;
  /** One row by id from the side that was written, for the positive control. */
  fetchTarget: (table: string, id: string) => Promise<Canon | null>;
  sequences: Record<string, { maxId: bigint; next: bigint; expectedNext: bigint }>;
  readers: (() => Promise<{ checked: number; mismatched: string[] }>) | null;
}

async function parity(input: ParityInput): Promise<ParityReport> {
  const mismatches: string[] = [];
  const side = (snap: Snapshot): Record<string, TableParity> =>
    Object.fromEntries(TABLES.map((t) => [t.name, { rows: snap.get(t.name)?.length ?? 0, sha256: digest(snap.get(t.name) ?? []) }]));
  const source = side(input.source);
  const target = side(input.target);
  for (const t of TABLES) {
    if (source[t.name]!.rows !== target[t.name]!.rows) mismatches.push(`${t.name}: row count`);
    else if (source[t.name]!.sha256 !== target[t.name]!.sha256) mismatches.push(`${t.name}: sha256`);
  }
  // Rows per (stream, world), both sides.
  const lr = spec("log_records");
  const [si, wi] = [colIndex(lr, "stream"), colIndex(lr, "world")];
  const perStream = (snap: Snapshot): Map<string, number> => {
    const m = new Map<string, number>();
    for (const r of snap.get("log_records") ?? []) {
      const k = JSON.stringify([r[si], r[wi]]);
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const a = perStream(input.source);
  const b = perStream(input.target);
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(k) !== b.get(k)) mismatches.push(`log_records ${k}: row count`);
  }
  const streams = [...a.entries()].map(([k, rows]) => {
    const [stream, world] = JSON.parse(k) as [string, string | null];
    return { stream, world, rows };
  });
  // Positive control: the oldest and newest row of every stream, fetched by id.
  let positiveControls = 0;
  const ends = new Map<string, Canon[]>();
  for (const r of input.source.get("log_records") ?? []) {
    const s = r[si]!;
    const e = ends.get(s);
    if (e === undefined) ends.set(s, [r, r]);
    else e[1] = r;
  }
  for (const [stream, [oldest, newest]] of ends) {
    for (const row of oldest === newest ? [oldest!] : [oldest!, newest!]) {
      const got = await input.fetchTarget("log_records", row[0]!);
      positiveControls += 1;
      if (got === null || JSON.stringify(got) !== JSON.stringify(row)) mismatches.push(`log_records ${JSON.stringify(stream)}: positive control`);
    }
  }
  const sequences: Record<string, { maxId: string; next: string }> = {};
  for (const [name, s] of Object.entries(input.sequences)) {
    sequences[name] = { maxId: s.maxId.toString(), next: s.next.toString() };
    if (s.next <= s.maxId) mismatches.push(`${name}: next id is not above the highest id`);
    if (s.next !== s.expectedNext) mismatches.push(`${name}: next id differs between the backends`);
  }
  let readers: number | null = null;
  if (input.readers !== null) {
    const r = await input.readers();
    readers = r.checked;
    for (const m of r.mismatched) mismatches.push(`reader ${m}`);
  }
  return { ok: mismatches.length === 0, source, target, streams, mismatches, positiveControls, sequences, readers };
}

const maxId = (snap: Snapshot, table: string): bigint => {
  const rows = snap.get(table) ?? [];
  return rows.length === 0 ? 0n : BigInt(rows[rows.length - 1]![0]!);
};

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** The real readers on both sides, compared deep equal: every stream and
 * world, every document, every aliases world and every reflections index
 * world the data names. `pgReader` is a read-only backend on the schema; the
 * SQLite side reads through the readers' own on-handle functions. */
function readerCheck(db: Database, pgReader: PostgresBackend, snap: Snapshot): () => Promise<{ checked: number; mismatched: string[] }> {
  return async () => {
    const mismatched: string[] = [];
    let checked = 0;
    const same = (label: string, x: unknown, y: unknown): void => {
      checked += 1;
      if (!Bun.deepEquals(x, y, true)) mismatched.push(label);
    };
    const lr = spec("log_records");
    const q = spec("quarantine");
    const worldsOf = (stream: string): Set<string> => {
      const out = new Set<string>();
      for (const r of snap.get("log_records") ?? []) if (r[colIndex(lr, "stream")] === stream && r[colIndex(lr, "world")] !== null) out.add(r[colIndex(lr, "world")]!);
      for (const r of snap.get("quarantine") ?? []) if (r[colIndex(q, "store")] === stream && r[colIndex(q, "world")] !== null) out.add(r[colIndex(q, "world")]!);
      return out;
    };
    for (const stream of Object.keys(STREAMS) as Stream[]) {
      const refs: StoreRef[] = STREAMS[stream].perWorld ? [...worldsOf(stream)].map((w) => ({ store: stream, world: w })) : [{ store: stream, world: null }];
      for (const ref of refs) {
        const mine = readRecordsOn(db, ref);
        const theirs = pgReader.readRecords(stream, "counted", ref.world ?? undefined);
        same(`${stream}${ref.world === null ? "" : ` ${JSON.stringify(ref.world)}`}`, mine, theirs);
      }
    }
    const d = spec("docs");
    for (const r of snap.get("docs") ?? []) {
      const name = r[colIndex(d, "name")]!;
      if (!Object.hasOwn(STORES, name) || STORES[name as StoreName].kind !== "doc") continue;
      const world = r[colIndex(d, "world")] === "" ? null : r[colIndex(d, "world")]!;
      let ref: StoreRef;
      try {
        ref = storeRef(name as StoreName, world);
      } catch {
        continue;
      }
      const found = readDocOn(db, ref);
      const mine = found !== null && isRecord(found.body) ? found.body : null;
      same(`doc ${name}`, mine, pgReader.readDoc(name as never, ref.world, "tolerant"));
    }
    const al = spec("aliases");
    for (const w of new Set((snap.get("aliases") ?? []).map((r) => r[colIndex(al, "world")]!))) {
      let ref: StoreRef;
      try {
        ref = storeRef("aliases", w);
      } catch {
        continue;
      }
      same(`aliases ${JSON.stringify(w)}`, readAliasesOn(db, ref.world), pgReader.readAliases(w, "tolerant"));
    }
    const ri = spec("reflection_index");
    for (const w of new Set((snap.get("reflection_index") ?? []).map((r) => r[colIndex(ri, "dir_world")]!))) {
      same(`reflection index ${JSON.stringify(w)}`, readReflectionIndexOn(db, worldKey(w)), pgReader.readReflectionIndex(w));
    }
    return { checked, mismatched };
  };
}

// --- journal -----------------------------------------------------------------

interface Journal {
  version: 1;
  to: Target;
  stamp: string;
  started_at: string;
  status: "running" | "failed" | "done";
  steps: { name: string; at: string }[];
  failure?: string;
}

export const journalPath = (): string => resolve(paths.stateDir(), "migrate-backend.journal.json");

function readJournal(): Journal | null {
  const text = fsx.readTextIfPresent(journalPath());
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new MigrateError(`${journalPath()} is not JSON; inspect it before running migrate-backend again`);
  }
  const j = value as Partial<Journal> | null;
  const ok =
    isRecord(j) &&
    j.version === 1 &&
    (j.to === "postgres" || j.to === "sqlite") &&
    typeof j.stamp === "string" &&
    /^[0-9TZ]+$/.test(j.stamp) &&
    (j.status === "running" || j.status === "failed" || j.status === "done") &&
    Array.isArray(j.steps) &&
    j.steps.every((s) => isRecord(s) && typeof s["name"] === "string");
  if (!ok) throw new MigrateError(`${journalPath()} is not a migrate-backend journal; inspect it before running migrate-backend again`);
  return j as Journal;
}

class Run {
  readonly steps: string[] = [];
  constructor(
    private journal: Journal | null,
    private readonly fault: (step: string) => Promise<void>,
  ) {}

  get stamp(): string {
    return this.journal!.stamp;
  }

  /** Record `name` in the journal, then let a test fault in before it runs. */
  async step(name: string): Promise<void> {
    if (this.journal !== null) {
      this.journal.steps.push({ name, at: new Date().toISOString() });
      this.write();
    }
    this.steps.push(name);
    await this.fault(name);
  }

  finish(status: "failed" | "done", failure?: string): void {
    if (this.journal === null) return;
    this.journal.status = status;
    if (failure !== undefined) this.journal.failure = failure;
    this.write();
  }

  private write(): void {
    fsx.atomicWrite(journalPath(), `${JSON.stringify(this.journal, null, 2)}\n`);
  }
}

const newStamp = (): string => new Date().toISOString().replace(/[-:.]/g, "");

// --- config ------------------------------------------------------------------

/** config.yaml as it was, to put back when a step before the commit fails. */
interface SavedConfig {
  path: string;
  text: string | null;
}

function switchConfig(cfg: Config, to: Target, path: string): SavedConfig {
  const saved = { path, text: fsx.readTextIfPresent(path) };
  const next = { ...cfg, state: { ...cfg.state, backend: to } };
  saveConfig(next, path);
  writeHookSnapshot(next);
  return saved;
}

/** Put config.yaml back on `source`: its old bytes when they selected
 * `source`, else (a resumed run whose crash left the switch behind) the
 * same config with state.backend set to `source`. */
function restoreConfig(saved: SavedConfig, cfg: Config, source: Target): void {
  const back = { ...cfg, state: { ...cfg.state, backend: source } };
  if (cfg.state.backend === source && saved.text === null) removeIfPresent(saved.path);
  else if (cfg.state.backend === source && saved.text !== null) fsx.atomicWrite(saved.path, saved.text);
  else saveConfig(back, saved.path);
  writeHookSnapshot(back);
}

// --- the command -------------------------------------------------------------

function writeReport(stamp: string, to: Target, pg: Pg, report: ParityReport): string {
  const path = resolve(paths.stateDir(), `migrate-backend-report-${stamp}.json`);
  fsx.atomicWrite(path, `${JSON.stringify({ to, stamp, schema: pg.schema, tls: pg.tls, ...report }, null, 2)}\n`);
  chmodSync(path, 0o600);
  return path;
}

function parityFailure(report: ParityReport, path: string): MigrateError {
  return new MigrateError(`parity failed, nothing was switched: ${report.mismatches.join("; ")} (report: ${path})`);
}

/** Take the worker lock for the whole run: the worker, sync and every other
 * holder refuse while it is held, and a live holder makes this refuse. */
function quiesce(): Lock {
  const lock = new Lock();
  try {
    lock.acquire();
  } catch (error) {
    if (error instanceof LockHeld) {
      throw new MigrateError(`another sil process holds the worker lock (${paths.workerLockFile()}); stop sil web, the worker and the timers, then run this again`);
    }
    throw error;
  }
  return lock;
}

export async function migrateBackend(opts: MigrateOptions): Promise<MigrateResult> {
  const env = opts.env ?? process.env;
  const fault = async (step: string): Promise<void> => {
    await opts.faultForTest?.(step);
  };
  const cfgPath = resolve(paths.configFile());
  const cfg = loadConfig(cfgPath);
  const journal = readJournal();
  const open = journal !== null && journal.status === "running";
  // Already on SQLite needs no database, so a host without the DSN variable
  // gets the no-op rather than a missing-DSN error.
  if (opts.to === "sqlite" && !opts.resume && !open && cfg.state.backend === "sqlite") {
    const dbPath = resolve(paths.loopStateDb());
    if (existsSync(dbPath) && !isDirectory(dbPath)) return noop("sqlite", `loop state is already on SQLite (${dbPath}); nothing to do`);
  }
  const choice = stateBackendChoice({ ...cfg, state: { ...cfg.state, backend: "postgres" } }, env);
  if (choice.backend !== "postgres") throw new ConfigError("unreachable: postgres choice");
  checkSchemaName(choice.schema);

  if (open && !opts.resume) {
    const last = journal.steps.at(-1)?.name ?? "start";
    throw new MigrateError(`a migration to ${journal.to} stopped at step ${last}; run sil state migrate-backend --to ${journal.to} --resume`);
  }
  if (opts.resume && !open && journal?.status !== "failed") throw new MigrateError("nothing to resume: no interrupted migration in the journal");
  if (opts.resume && journal !== null && journal.to !== opts.to) throw new MigrateError(`the interrupted migration went to ${journal.to}, not ${opts.to}`);
  if (opts.resume && opts.dryRun) throw new MigrateError("--resume and --dry-run do not go together");

  // This process's own handles and connections, so none outlives the switch.
  closeState();
  const lock = quiesce();
  let pg: Pg | null = null;
  try {
    pg = await Pg.open(choice, env);
    const stamp = opts.resume && journal !== null ? journal.stamp : newStamp();
    const fresh: Journal = { version: 1, to: opts.to, stamp, started_at: new Date().toISOString(), status: "running", steps: [] };
    const ctx: Ctx = { cfg, cfgPath, choice, pg, opts, stamp, journalFor: () => (opts.dryRun ? null : opts.resume && journal !== null ? { ...journal, status: "running" } : fresh), fault };
    const result = opts.to === "postgres" ? await toPostgres(ctx) : await toSqlite(ctx);
    return { ...result, tls: pg.tls };
  } finally {
    await pg?.close();
    lock.release();
  }
}

interface Ctx {
  cfg: Config;
  cfgPath: string;
  choice: { dsn: string; dsnEnv: string; schema: string };
  pg: Pg;
  opts: MigrateOptions;
  stamp: string;
  journalFor: () => Journal | null;
  fault: (step: string) => Promise<void>;
}

const noop = (to: Target, message: string): MigrateResult => ({ to, outcome: "noop", message, steps: [], parity: null, reportPath: null, restart: [] });

// --- SQLite to postgres ------------------------------------------------------

async function toPostgres(ctx: Ctx): Promise<MigrateResult> {
  const { pg, cfg, opts } = ctx;
  const dbPath = resolve(paths.loopStateDb());
  const pgState = await pg.state();
  const resuming = opts.resume === true;

  if (!resuming && cfg.state.backend === "postgres") {
    if (pgState === READY) return noop("postgres", `loop state is already on postgres schema ${pg.schema}; nothing to do`);
    throw new MigrateError(`config.yaml already selects postgres, but schema ${pg.schema} is not ready; if a migration was interrupted, run with --resume`);
  }
  if (pgState === READY) {
    if (resuming) return finishToPostgres(ctx, new Run(ctx.journalFor(), ctx.fault), dbPath);
    throw new MigrateError(`postgres schema ${pg.schema} is already ready and holds loop state; refusing to copy over it`);
  }
  if (!existsSync(dbPath) || isDirectory(dbPath)) throw new MigrateError(`${dbPath} is not a SQLite file; nothing to migrate`);

  const run = new Run(ctx.journalFor(), ctx.fault);
  const db = connect(dbPath);
  let saved: SavedConfig | null = null;
  let committed = false;
  try {
    prepare(db);
    const suspended = db.query("SELECT value FROM meta WHERE key = ?").get(SUSPENDED_KEY) as { value: string } | null;
    if (suspended !== null) {
      throw new MigrateError(
        `legacy imports are suspended since ${suspended.value} (sil state export): run sil state migrate first, or the postgres backend would never drain the spill files`,
      );
    }
    await run.step("quiesce");
    await run.step("fence");
    // The fence: every other SQLite writer now gets SQLITE_BUSY after its
    // busy timeout and fails loudly. A dry run only takes a read snapshot.
    if (opts.dryRun) {
      db.run("BEGIN");
      db.query("SELECT 1 FROM meta LIMIT 1").get();
    } else db.run("BEGIN IMMEDIATE");
    const source = readSqlite(db);
    checkIds(source);
    const seqs = sqliteSequences(db);

    await run.step("backfilling");
    if (!opts.dryRun) {
      await pg.q("BEGIN");
      await pg.ensureSchema();
      await pg.setState(BACKFILLING);
      await pg.q("COMMIT");
    }
    await run.step("copy");
    await pg.q("BEGIN");
    if (opts.dryRun) {
      await pg.ensureSchema();
      await pg.setState(BACKFILLING);
    }
    await pg.fence();
    await copyToPg(pg, source, seqs, ctx.fault);
    if (!opts.dryRun) await pg.q("COMMIT");

    await run.step("parity");
    const target = await pg.read();
    const sequences: ParityInput["sequences"] = {};
    for (const name of WITH_SEQUENCE) {
      const max = maxId(source, name);
      const seq = (AUTOINCREMENT as readonly string[]).includes(name) ? (seqs.get(name) ?? 0n) : 0n;
      sequences[name] = { maxId: max, next: await pg.nextId(name), expectedNext: (seq > max ? seq : max) + 1n };
    }
    const fetchTarget = async (table: string, id: string): Promise<Canon | null> => {
      const t = spec(table);
      const r = (await pg.q(`SELECT ${t.cols.map(([c]) => c).join(", ")} FROM ${pg.t(table)} WHERE id = $1::bigint`, [id]))[0];
      return r === undefined ? null : canonRow(t, r);
    };
    let verifier: PostgresBackend | null = null;
    let report: ParityReport;
    try {
      // The readers need committed rows on their own connection: a dry run has none.
      if (!opts.dryRun) verifier = PostgresBackend.forVerify(ctx.choice, BACKFILLING, opts.env ?? process.env);
      report = await parity({ source, target, fetchTarget, sequences, readers: verifier === null ? null : readerCheck(db, verifier, source) });
    } finally {
      verifier?.close();
    }
    const reportPath = writeReport(ctx.stamp, "postgres", pg, report);
    if (opts.dryRun) {
      await pg.rollback();
      db.run("ROLLBACK");
      if (!report.ok) throw parityFailure(report, reportPath);
      return {
        to: "postgres",
        outcome: "dry_run",
        message: `dry run: ${source.get("log_records")!.length} log records would move to postgres schema ${pg.schema}; parity holds; nothing was changed`,
        steps: run.steps,
        parity: report,
        reportPath,
        restart: [],
      };
    }
    if (!report.ok) throw parityFailure(report, reportPath);

    // Still under the fence: from here a hook sees postgres and spills.
    await run.step("config");
    saved = switchConfig(cfg, "postgres", ctx.cfgPath);
    await run.step("ready");
    await pg.setState(READY);
    committed = true;
    await run.step("seal");
    db.run(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [MIGRATED_KEY, new Date().toISOString()]);
    db.run(sealSql());
    db.run("COMMIT");
    const result = await finishToPostgres(ctx, run, dbPath, db, report, reportPath);
    return result;
  } catch (error) {
    if (db.inTransaction) db.run("ROLLBACK");
    await pg.rollback();
    if (!committed) {
      // Before the commit nothing is switched: put config.yaml back. postgres
      // stays not ready, and SQLite was only read.
      if (saved !== null || cfg.state.backend !== "sqlite") restoreConfig(saved ?? { path: ctx.cfgPath, text: null }, cfg, "sqlite");
      run.finish("failed", error instanceof Error ? error.message : String(error));
    }
    throw error;
  } finally {
    try {
      db.close();
    } catch {
      // Closed by the finish steps already.
    }
  }
}

/** The steps after the postgres commit: seal (when resuming before it ran),
 * checkpoint, rename, guard. Safe to repeat: each checks what is on disk. */
async function finishToPostgres(ctx: Ctx, run: Run, dbPath: string, open: Database | null = null, report: ParityReport | null = null, reportPath: string | null = null): Promise<MigrateResult> {
  const migratedPath = `${dbPath}.migrated-${ctx.stamp}`;
  let stillWal = false;
  if (existsSync(dbPath) && !isDirectory(dbPath)) {
    const db = open ?? connect(dbPath);
    try {
      if (migratedAt(db) === null) {
        await run.step("seal");
        db.run("BEGIN IMMEDIATE");
        try {
          db.run(`INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [MIGRATED_KEY, new Date().toISOString()]);
          db.run(sealSql());
          db.run("COMMIT");
        } finally {
          if (db.inTransaction) db.run("ROLLBACK");
        }
      }
      await run.step("checkpoint");
      db.run("PRAGMA wal_checkpoint(TRUNCATE)");
      // A rollback-journal file is one self-contained file that opens read
      // only without a -shm next to it. Another open handle keeps it in WAL.
      try {
        db.run("PRAGMA journal_mode = DELETE");
      } catch (error) {
        if (!String((error as { code?: unknown }).code ?? "").startsWith("SQLITE_BUSY")) throw error;
        stillWal = true;
      }
    } finally {
      db.close();
    }
    await run.step("rename");
    renameSync(dbPath, migratedPath);
    chmodSync(migratedPath, 0o400);
  }
  await run.step("guard");
  if (!existsSync(dbPath)) mkdirSync(dbPath, { mode: 0o700 });
  run.finish("done");
  return {
    to: "postgres",
    outcome: "migrated",
    message: `loop state moved to postgres schema ${ctx.pg.schema}; config.yaml now selects postgres`,
    steps: run.steps,
    parity: report,
    reportPath,
    restart: [
      `every sil process needs ${ctx.choice.dsnEnv} set in its environment from now on`,
      "start sil web, the worker and the review timers again",
      `keep ${migratedPath} until the cutover is confirmed; a copy on this machine alone is not a backup`,
      ...(stillWal ? [`another process still had ${dbPath} open, so the sealed file stayed in WAL mode; find and stop that process`] : []),
    ],
  };
}

// --- postgres to SQLite ------------------------------------------------------

async function toSqlite(ctx: Ctx): Promise<MigrateResult> {
  const { pg, cfg, opts } = ctx;
  const dbPath = resolve(paths.loopStateDb());
  const pgState = await pg.state();
  const resuming = opts.resume === true;
  const fileInPlace = existsSync(dbPath) && !isDirectory(dbPath);

  if (!resuming && cfg.state.backend === "sqlite") {
    if (fileInPlace) return noop("sqlite", `loop state is already on SQLite (${dbPath}); nothing to do`);
    throw new MigrateError("config.yaml already selects sqlite and there is no SQLite file; nothing to copy from");
  }
  if (pgState === "absent" || pgState === null) throw new MigrateError(`postgres schema ${pg.schema} holds no loop state`);
  if (pgState !== READY && pgState !== DRAINING) throw new MigrateError(`postgres schema ${pg.schema} is ${JSON.stringify(pgState)}, neither ready nor draining`);
  if (pgState === DRAINING && !resuming) {
    throw new MigrateError(`postgres schema ${pg.schema} is already draining; if a migration to sqlite was interrupted, run with --resume`);
  }
  const run = new Run(ctx.journalFor(), ctx.fault);
  if (resuming && fileInPlace && pgState === DRAINING) {
    // Interrupted after the install: only the switch is left.
    await run.step("config");
    switchConfig(cfg, "sqlite", ctx.cfgPath);
    run.finish("done");
    return reverseDone(ctx, run, null, null);
  }
  if (fileInPlace) throw new MigrateError(`${dbPath} already exists; move it away before copying postgres back into it`);
  if (isDirectory(dbPath) && !isGuardDir(dbPath)) throw new MigrateError(`${dbPath} is a directory that is not migrate-backend's empty guard; inspect it first`);

  await run.step("quiesce");
  const live = await pg.q(
    `SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name = 'sil-state' AND datname = current_database() AND pid <> pg_backend_pid()`,
  );
  if (Number(live[0]?.["n"] ?? 0) > 0) {
    throw new MigrateError(`${String(live[0]!["n"])} sil-state postgres session(s) are still connected; stop sil web, the worker and the timers, then run this again`);
  }
  const tmpPath = `${dbPath}.reverse-${ctx.stamp}`;
  let drained = false;
  let installed = false;
  let switched: { report: ParityReport; reportPath: string | null } | null = null;
  let db: Database | null = null;
  try {
    if (!opts.dryRun) {
      // Every new postgres handle refuses from here (design 3.3, reverse).
      await run.step("drain");
      await pg.setState(DRAINING);
      drained = pgState === READY;
    }
    await run.step("fence");
    await pg.q("BEGIN ISOLATION LEVEL REPEATABLE READ");
    // The handles opened before the drain: their writes wait on this lock.
    if (!opts.dryRun) await pg.fence();
    const source = await pg.read();
    checkIds(source);
    const pgNext: Record<string, bigint> = {};
    for (const name of AUTOINCREMENT) pgNext[name] = await pg.nextId(name);

    await run.step("copy");
    for (const p of [tmpPath, `${tmpPath}-wal`, `${tmpPath}-shm`]) removeIfPresent(p);
    closeSync(openSync(tmpPath, "wx", 0o600));
    db = connect(tmpPath);
    prepare(db);
    recordProbe(db, probeDir(dirname(dbPath)));
    copyToSqlite(db, source, pgNext);

    await run.step("parity");
    db.run("BEGIN");
    const target = readSqlite(db);
    const seqs = sqliteSequences(db);
    const sequences: ParityInput["sequences"] = {};
    for (const name of AUTOINCREMENT) {
      const max = maxId(target, name);
      const seq = seqs.get(name) ?? 0n;
      sequences[name] = { maxId: max, next: seq + 1n, expectedNext: pgNext[name]! };
    }
    const handle = db;
    const fetchTarget = async (table: string, id: string): Promise<Canon | null> => {
      const t = spec(table);
      const r = bigRows(handle, `SELECT ${t.cols.map(([c]) => c).join(", ")} FROM ${table} WHERE id = ?`, BigInt(id))[0];
      return r === undefined ? null : canonRow(t, r);
    };
    let verifier: PostgresBackend | null = null;
    let report: ParityReport;
    try {
      verifier = PostgresBackend.forVerify(ctx.choice, opts.dryRun ? READY : DRAINING, opts.env ?? process.env);
      report = await parity({ source, target, fetchTarget, sequences, readers: readerCheck(handle, verifier, target) });
    } finally {
      verifier?.close();
      if (handle.inTransaction) handle.run("ROLLBACK");
    }
    const reportPath = writeReport(ctx.stamp, "sqlite", pg, report);
    if (!report.ok) throw parityFailure(report, reportPath);
    db.run("PRAGMA wal_checkpoint(TRUNCATE)");
    db.close();
    db = null;
    if (opts.dryRun) {
      await pg.rollback();
      for (const p of [tmpPath, `${tmpPath}-wal`, `${tmpPath}-shm`]) removeIfPresent(p);
      return {
        to: "sqlite",
        outcome: "dry_run",
        message: `dry run: ${source.get("log_records")!.length} log records would move back to SQLite; parity holds; nothing was changed`,
        steps: run.steps,
        parity: report,
        reportPath,
        restart: [],
      };
    }

    await run.step("install");
    if (isDirectory(dbPath)) rmdirSync(dbPath);
    renameSync(tmpPath, dbPath);
    for (const p of [`${tmpPath}-wal`, `${tmpPath}-shm`]) removeIfPresent(p);
    installed = true;
    await run.step("config");
    switchConfig(cfg, "sqlite", ctx.cfgPath);
    switched = { report, reportPath };
    await ctx.fault("release");
    // The postgres fence goes last; the schema stays draining.
    await pg.q("COMMIT");
    run.finish("done");
    return reverseDone(ctx, run, report, reportPath);
  } catch (error) {
    if (switched !== null) {
      // The file is in and config.yaml selects it; the drain was committed
      // before the fence. Only the fence's own COMMIT failed, and a dead
      // session drops its lock anyway, so undoing now would strand both stores.
      await pg.rollback().catch(() => undefined);
      run.finish("done");
      const done = reverseDone(ctx, run, switched.report, switched.reportPath);
      const reason = error instanceof Error ? error.message : String(error);
      return { ...done, restart: [`the postgres fence ended with its session (${reason}); the copy was already switched in`, ...done.restart] };
    }
    try {
      db?.close();
    } catch {
      // Already closed.
    }
    await pg.rollback();
    if (installed) {
      // The file went in but config.yaml did not switch: take it out again.
      renameSync(dbPath, tmpPath);
      mkdirSync(dbPath, { mode: 0o700 });
    }
    for (const p of [tmpPath, `${tmpPath}-wal`, `${tmpPath}-shm`]) removeIfPresent(p);
    // Nothing switched: postgres serves again, as before the drain.
    if (drained) await pg.setState(READY).catch(() => undefined);
    if (!opts.dryRun) run.finish("failed", error instanceof Error ? error.message : String(error));
    throw error;
  }
}

function isGuardDir(path: string): boolean {
  try {
    rmdirSync(path);
  } catch {
    return false;
  }
  mkdirSync(path, { mode: 0o700 });
  return true;
}

function reverseDone(ctx: Ctx, run: Run, report: ParityReport | null, reportPath: string | null): MigrateResult {
  return {
    to: "sqlite",
    outcome: "migrated",
    message: `loop state copied back to SQLite; config.yaml now selects sqlite; postgres schema ${ctx.pg.schema} stays draining and refuses every handle`,
    steps: run.steps,
    parity: report,
    reportPath,
    restart: ["start sil web, the worker and the review timers again"],
  };
}

/** Write the postgres snapshot into a fresh SQLite file, ids kept. */
function copyToSqlite(db: Database, source: Snapshot, pgNext: Record<string, bigint>): void {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const value = (kind: Kind, v: string | null, where: string): unknown => {
    if (v === null) return null;
    if (kind === "int") return BigInt(v);
    if (kind === "real") return Number(v);
    if (kind === "bytes") {
      try {
        return decoder.decode(Buffer.from(v, "base64"));
      } catch {
        throw new MigrateError(`${where} holds bytes that are not UTF-8, which the SQLite column cannot keep`);
      }
    }
    return v;
  };
  db.run("BEGIN IMMEDIATE");
  try {
    for (const t of TABLES) {
      const rows = source.get(t.name) ?? [];
      const sup = colIndex(t, "superseded_by");
      if (t.name === "log_records") {
        const at = (c: string): number => colIndex(t, c);
        for (const r of rows) {
          const stored = StoredRecord.fromText(r[at("body")]!);
          if (typeof stored === "string") throw new MigrateError(`log_records row ${r[0]} has a body that is ${stored}`);
          const importId = r[at("import_id")];
          insertLogRowWithId(db, BigInt(r[0]!), r[at("stream")]!, stored, r[at("recorded_at")]!, importId === null ? null : BigInt(importId!), r[at("world")] ?? null);
        }
        continue;
      }
      const cols = t.cols.map(([c]) => c);
      const verb = t.name === "meta" ? "INSERT OR REPLACE" : "INSERT";
      withStatement(db, `${verb} INTO ${t.name} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, (insert) => {
        for (const r of rows) {
          insert.run(...(t.cols.map(([c, kind], i) => (i === sup ? null : value(kind, r[i] ?? null, `${t.name}.${c}`))) as never[]));
        }
      });
      if (sup >= 0) {
        withStatement(db, `UPDATE ${t.name} SET superseded_by = ? WHERE id = ?`, (update) => {
          for (const r of rows) if (r[sup] !== null) update.run(BigInt(r[sup]!), BigInt(r[0]!));
        });
      }
    }
    // The next AUTOINCREMENT id matches the postgres sequence, so no id is reused.
    for (const name of AUTOINCREMENT) {
      const last = pgNext[name]! - 1n;
      if (last <= 0n) continue;
      const changed = withStatement(db, "UPDATE sqlite_sequence SET seq = ? WHERE name = ?", (st) => st.run(last, name).changes);
      if (changed === 0) withStatement(db, "INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)", (st) => st.run(last, name));
    }
    db.run("COMMIT");
  } finally {
    if (db.inTransaction) db.run("ROLLBACK");
  }
}
