// The PostgreSQL backend (design Phases 3 and 4): streams, documents,
// aliases, the reflections index and retention, each written as one
// statement wherever one will do (section 2.1), run on the one reserved
// connection the worker owns (pg-bridge.ts). Legacy and spill import, status,
// quarantine and the legacy export run the shared protocol of import.ts and
// status.ts on the statements of pg-import.ts. As on SQLite, every operation
// on a store first imports that store's pending legacy and spill files.
//
// Errors keep the three outcomes of section 2.3 apart: not sent (safe to
// retry or spill), outcome unknown (sent, then the reply was lost, a bridge
// timeout included), and a server error after which the server rolled back.
// A read is retried once on a fresh connection when its session was lost;
// a write never is. Driver text reaches this file only through the worker,
// which scrubs the DSN and its password out of it.

import { assertOneHop, ConfigError, isSlug, StateReadError, StateWriteError, ValidationError } from "@sil/core";
import { driverUrl, type PgTls, tlsOption } from "@sil/core/pg-url";
import type { Capability, StateBackend } from "./backend.ts";
import { type DocMode, quarantinedMessage, storeRef, strictStoreImportError } from "./docs.ts";
import { capRaw, type ImportAllResult, importAllWith, ImportError, type ImportOutcome, importStoreWith, isPending, reasonOf, unreachableResult } from "./import.ts";
import { type Derived, deriveColumns, StoredRecord } from "./log-row.ts";
import { PgBridge } from "./pg-bridge.ts";
import { classify, PgStateReadError, PgStateWriteError } from "./pg-errors.ts";
import type { Step, StepResult } from "./pg-protocol.ts";
import { checkSchemaName, writeOpener } from "./pg-schema.ts";
import type { ReflectionIndexRow, ReflectionIndexUpsert } from "./reflection-index.ts";
import { PgStateSql } from "./pg-import.ts";
import { type ExportLegacyResult, exportLegacyWith, type QuarantineEntry, quarantineLabel, type StateStatus, stateStatusWith } from "./status.ts";
import { type DocName, type StoreName, STORES, type StoreRef, worldKey } from "./stores.ts";
import { logStateOnce, type ReadMode, type ReadResult, type ReplaceResult, strictImportError } from "./streams.ts";
import { type Stream, STREAMS } from "./stream-table.ts";

/** Every capability: import and status joined in Phase 4. */
export const PG_CAPABILITIES: readonly Capability[] = ["streams", "docs", "aliases", "reflection_index", "retention", "import", "status"];

export { type PgFailure, type PgOutcome, PgStateReadError, PgStateWriteError } from "./pg-errors.ts";

/** PEM file with the CA of the state database's server certificate. */
export const STATE_PG_CA_FILE_ENV = "SIL_STATE_PG_CA_FILE";

/** "1" encrypts without verifying the server certificate, for a gateway whose
 * CA is unavailable (design 4.3). Any other value keeps verification on, the
 * same rule as SIL_OPENCLAW_PG_TLS_INSECURE. */
export const STATE_PG_TLS_INSECURE_ENV = "SIL_STATE_PG_TLS_INSECURE";

/** What `sil state status` and migrate-backend's report say about TLS. */
export type PgTlsMode = "verified" | "unverified" | "off";

export const tlsMode = (tls: PgTls): PgTlsMode => (tls === false ? "off" : tls === "require" ? "unverified" : "verified");

export interface PgTuning {
  /** Release the reservation after this long without a call (design 2.3). */
  idleReleaseMs: number;
  /** How long the caller waits for one reply before the outcome is unknown.
   * Above connectionTimeout plus statement_timeout, so a slow statement ends
   * as a server error first. */
  callMs: number;
  startupMs: number;
  closeMs: number;
  connectTimeoutS: number;
}

const DEFAULT_TUNING: PgTuning = { idleReleaseMs: 60_000, callMs: 45_000, startupMs: 5_000, closeMs: 2_000, connectTimeoutS: 10 };

export interface PgSettings {
  dsn: string;
  dsnEnv: string;
  schema: string;
  tls: PgTls;
  socketPath: string | null;
}

/** The unix socket a DSN names: ?path= (a socket file, or a directory) or,
 * libpq style, ?host= with an absolute directory. Null for TCP. */
function socketOf(url: URL): string | null {
  const path = url.searchParams.get("path");
  if (path !== null && path.startsWith("/")) return path;
  const host = url.searchParams.get("host");
  if (host !== null && host.startsWith("/")) return host;
  return null;
}

/** What Bun.SQL gets: driverUrl, minus the socket parameters the worker passes as an option. */
function connectUrl(dsn: string, socketPath: string | null): string {
  const cleaned = driverUrl(dsn);
  if (socketPath === null) return cleaned;
  const url = new URL(cleaned);
  url.searchParams.delete("path");
  url.searchParams.delete("host");
  return url.toString();
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

const isRefusal = (error: unknown): boolean => error instanceof PgStateReadError && error.refused;

/** Bun.SQL picks its driver from the URL scheme: anything else could open a
 * local SQLite file, the second copy of the truth this backend replaces. */
const POSTGRES_SCHEMES = new Set(["postgres:", "postgresql:"]);

/** sslmodes that demand TLS. Over a unix socket none of them can hold. */
const SOCKET_REFUSED_SSLMODES = new Set(["require", "verify-ca", "verify-full"]);

/** A text column's value as the worker passes it in a JSON batch: base64 of
 * its UTF-8, so no JSON escape (\u0000, a lone surrogate) reaches the
 * server's JSON parser. */
const b64 = (value: string | null): string | null => (value === null ? null : Buffer.from(value, "utf8").toString("base64"));
/** SQL that decodes one b64() field of a JSON batch element. */
const unb64 = (expr: string): string => `convert_from(decode(${expr}, 'base64'), 'UTF8')`;

const NUL = "\u0000";

/** int8 and numeric arrive as strings. An id past 2^53 would be rounded, so it is refused. */
function safeInt(value: unknown, what: string): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(n)) throw new StateReadError(`${what} ${String(value)} is not an integer below 2^53`);
  return n;
}

/** Postgres text refuses a NUL character (design 3.2 item 5). */
const holdsNul = (d: Derived): boolean => [d.ts, d.world, d.ref, d.kind].some((v) => v !== null && v.includes(NUL));

/** Where one call of a stream reads or writes, as in streams.ts. */
function streamTarget(stream: Stream, world: string | undefined): { ref: StoreRef; label: string } | null {
  if (!STREAMS[stream].perWorld) return { ref: { store: stream, world: null }, label: STREAMS[stream].label(null) };
  if (world === undefined) return null;
  const key = world.normalize("NFC");
  return { ref: { store: stream, world: key }, label: STREAMS[stream].label(key) };
}

const worldMissing = (stream: Stream, verb: string): string => `${stream.replace(/_/g, " ")} cannot be ${verb} (world missing)`;

/** A stream's label for retention, which may name no world on a per-world stream. */
const streamLabel = (stream: Stream, world: string | null): string =>
  !STREAMS[stream].perWorld ? STREAMS[stream].label(null) : world === null ? `the ${stream.replace(/_/g, " ")} rows` : STREAMS[stream].label(world);

const EMPTY = (): ReadResult => ({ records: [], quarantined: 0 });

const logKey = (ref: StoreRef): string => (ref.world === null ? ref.store : `${ref.store}\0${ref.world}`);
const docLogKey = (ref: StoreRef): string => `${ref.store}\0${ref.world ?? ""}`;

/** What a connection to the configured database needs: the URL Bun.SQL gets,
 * the TLS option, the unix socket and the checked schema. Throws ConfigError
 * for a DSN that is not a postgres URL, a missing host, a schema that is not
 * an identifier, an unreadable CA file, or an sslmode a socket cannot keep. */
export function pgConnection(choice: { dsn: string; dsnEnv: string; schema: string }, env: NodeJS.ProcessEnv = process.env): PgSettings & { url: string } {
  let schema: string;
  try {
    schema = checkSchemaName(choice.schema);
  } catch (error) {
    throw new ConfigError((error as Error).message);
  }
  let url: URL | null = null;
  try {
    url = new URL(choice.dsn);
  } catch {
    url = null;
  }
  if (url === null || !POSTGRES_SCHEMES.has(url.protocol)) throw new ConfigError(`${choice.dsnEnv} is not a postgres:// or postgresql:// URL`);
  // Bun.SQL quietly fills a missing host with localhost:5432, which may be
  // some other server. Only a host or an explicit unix socket passes.
  const socketPath = socketOf(url);
  if (url.hostname === "" && socketPath === null) {
    throw new ConfigError(`${choice.dsnEnv} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`);
  }
  const insecure = Object.hasOwn(env, STATE_PG_TLS_INSECURE_ENV) && env[STATE_PG_TLS_INSECURE_ENV] === "1";
  const caFile = Object.hasOwn(env, STATE_PG_CA_FILE_ENV) ? env[STATE_PG_CA_FILE_ENV] : undefined;
  // Both set reads as "verified against my CA" while nothing is verified.
  if (insecure && caFile?.trim()) {
    throw new ConfigError(`${STATE_PG_TLS_INSECURE_ENV} and ${STATE_PG_CA_FILE_ENV} are both set: unset one (the CA file is never checked without verification)`);
  }
  // The insecure flag beats sslmode in the DSN, sslmode=disable included: TLS stays on.
  const verified = tlsOption(choice.dsn, {
    dsnName: choice.dsnEnv,
    insecure,
    caFile,
    caFileName: STATE_PG_CA_FILE_ENV,
    fail: (message) => new ConfigError(message),
  });
  // libpq never uses TLS over a unix socket, and a server there refuses the
  // SSL request; TCP verifies by default. A mode that demands TLS cannot be
  // kept over a socket (Bun 1.4.4 connects without it, 1.4.2 refuses), so it
  // is refused here rather than quietly dropped.
  const sslmode = url.searchParams.get("sslmode");
  if (socketPath !== null && sslmode !== null && SOCKET_REFUSED_SSLMODES.has(sslmode)) {
    throw new ConfigError(`sslmode=${sslmode} cannot be enforced over a unix socket`);
  }
  const tls = socketPath !== null ? false : verified;
  return { dsn: choice.dsn, dsnEnv: choice.dsnEnv, schema, tls, socketPath, url: connectUrl(choice.dsn, socketPath) };
}

export class PostgresBackend implements StateBackend {
  private settings: PgSettings | null = null;
  /** The backend_state this instance works in; only migrate-backend's verifier changes it. */
  private acceptState: string | null = null;
  /** No legacy or spill import before an operation: the verifier only reads. */
  private noImport = false;
  private bridge: PgBridge | null = null;
  private tuning: PgTuning = { ...DEFAULT_TUNING };
  /** Pinned runs (withStatePin) using this instance right now. */
  private pins = 0;
  /** close() was asked for while pinned: done when the last pin goes. */
  private closeWhenUnpinned = false;

  /** Point the backend at the configured database. A change of DSN, schema
   * or TLS closes the old connection first. Throws ConfigError for a DSN
   * that is not a URL, a schema that is not an identifier, or an unreadable
   * CA file. */
  configure(choice: { dsn: string; dsnEnv: string; schema: string }, env: NodeJS.ProcessEnv = process.env): void {
    const { url: _url, ...next } = pgConnection(choice, env);
    // An instance never changes what it points at: a pinned run may hold it.
    // PostgresBackends makes a new instance for new settings instead.
    if (this.settings !== null && settingsKey(this.settings) !== settingsKey(next)) throw new Error("a configured PostgresBackend cannot be pointed elsewhere");
    this.settings = next;
  }

  /** A read-only instance for migrate-backend's parity check: it works on a
   * schema in `acceptState` (backfilling or draining) instead of ready, and
   * never imports a legacy or spill file, so reading cannot change what it
   * verifies. Never selected by config.yaml. */
  static forVerify(choice: { dsn: string; dsnEnv: string; schema: string }, acceptState: string, env: NodeJS.ProcessEnv = process.env): PostgresBackend {
    const backend = new PostgresBackend();
    backend.configure(choice, env);
    backend.acceptState = acceptState;
    backend.noImport = true;
    return backend;
  }

  /** Identity of what this instance connects to. */
  get key(): string {
    return settingsKey(this.s);
  }

  pin(): void {
    this.pins += 1;
  }

  unpin(): void {
    this.pins -= 1;
    if (this.pins === 0 && this.closeWhenUnpinned) {
      this.closeWhenUnpinned = false;
      this.close();
    }
  }

  /** Close now, or when the last pinned run lets go. */
  closeOrDefer(): void {
    if (this.pins > 0) this.closeWhenUnpinned = true;
    else this.close();
  }

  /** Tests only: shorter timeouts. Applies from the next connection. */
  setTuningForTest(tuning: Partial<PgTuning> | null): void {
    this.close();
    this.tuning = { ...DEFAULT_TUNING, ...(tuning ?? {}) };
  }

  /** Tests only: what the worker hands Bun.SQL for the configured DSN. */
  driverOptionsForTest(): { tls: PgTls; socketPath: string | null } {
    return { tls: this.s.tls, socketPath: this.s.socketPath };
  }

  /** Tests only: the bridge, to kill its worker. */
  bridgeForTest(): PgBridge | null {
    return this.bridge;
  }

  /** Tests only: run raw steps on this backend's own connection. */
  runForTest(steps: Step[]): StepResult[] {
    return this.run(steps, false);
  }

  /** Release the connection now, pinned or not. The next call reconnects,
   * and imports what is pending first, as a new SQLite handle does. */
  close(): void {
    const bridge = this.bridge;
    this.bridge = null;
    this.opened = false;
    bridge?.close();
  }

  private get s(): PgSettings {
    if (this.settings === null) throw new ConfigError("the postgres backend was used before config.yaml selected it");
    return this.settings;
  }

  /** The schema-qualified name of a table. */
  private t(table: string): string {
    return `"${this.s.schema}".${table}`;
  }

  private run(steps: Step[], tx: boolean): StepResult[] {
    return this.runIn(steps, tx, null, false).results;
  }

  private runIn(steps: Step[], tx: boolean, session: string | null, hold: boolean): { results: StepResult[]; session: string | null } {
    const s = this.s;
    this.bridge ??= new PgBridge(
      {
        url: connectUrl(s.dsn, s.socketPath),
        dsn: s.dsn,
        tls: s.tls,
        socketPath: s.socketPath,
        schema: s.schema,
        idleReleaseMs: this.tuning.idleReleaseMs,
        connectTimeoutS: this.tuning.connectTimeoutS,
        ...(this.acceptState === null ? {} : { acceptState: this.acceptState }),
      },
      { startupMs: this.tuning.startupMs, callMs: this.tuning.callMs, closeMs: this.tuning.closeMs },
    );
    return this.bridge.runIn(steps, tx, session, hold);
  }

  private one(text: string, params: unknown[] = []): StepResult {
    return this.run([{ text, params }], false)[0]!;
  }

  /** A multi-statement write: the opener (transaction, lock timeout, writer
   * lock) as one message, the steps, then COMMIT. */
  private locked(steps: Step[]): StepResult[] {
    return this.run([{ text: writeOpener(this.s.schema) }, ...steps, { text: "COMMIT" }], true).slice(1, -1);
  }

  /** Run a read, once more on a fresh connection when the session was lost.
   * Throws PgStateReadError naming `label`. */
  private read<T>(label: string, fn: () => T): T {
    for (let attempt = 0; ; attempt++) {
      try {
        return fn();
      } catch (error) {
        if (error instanceof ConfigError) throw error;
        const c = classify(error);
        if (c.retry && attempt === 0) continue;
        throw new PgStateReadError(`${label} cannot be read (${c.reason})`, c.outcome, c.busy, c.refused === true, c.unreachable);
      }
    }
  }

  /** Run a write; never again after a failure. Throws PgStateWriteError
   * naming `label`; a ValidationError or an error already naming `label`
   * passes through. */
  private write<T>(label: string, fn: () => T): T {
    try {
      return fn();
    } catch (error) {
      if (error instanceof ConfigError || error instanceof ValidationError) throw error;
      const c = classify(error);
      // The import before the write failed: its own message, as on SQLite,
      // with the fields that say the write itself was never sent.
      if (error instanceof ImportError) throw new PgStateWriteError(error.message, c.outcome, c.busy, c.unreachable);
      if (error instanceof StateWriteError && error.message.startsWith(label)) throw error;
      throw new PgStateWriteError(`${label} cannot be written (${c.reason})`, c.outcome, c.busy, c.unreachable);
    }
  }

  // --- streams ------------------------------------------------------------

  private rowsWhere(perWorld: boolean): string {
    return perWorld ? "stream = $1 AND world = $2" : "stream = $1";
  }

  private quarantineWhere(perWorld: boolean): string {
    return perWorld ? "store = $1 AND world IS NOT DISTINCT FROM $2" : "store = $1";
  }

  /** Bodies in id order and the quarantine count, from one statement and so one snapshot. */
  private bodiesAndQuarantine(ref: StoreRef): { bodies: string[]; quarantined: number } {
    const perWorld = ref.world !== null;
    const params = perWorld ? [ref.store, ref.world] : [ref.store];
    const { rows } = this.one(
      `SELECT r.body, q.n FROM (SELECT count(*) AS n FROM ${this.t("quarantine")} WHERE ${this.quarantineWhere(perWorld)}) q
       LEFT JOIN LATERAL (SELECT id, body FROM ${this.t("log_records")} WHERE ${this.rowsWhere(perWorld)}) r ON true
       ORDER BY r.id`,
      params,
    );
    const bodies: string[] = [];
    for (const row of rows) if (typeof row["body"] === "string") bodies.push(row["body"]);
    return { bodies, quarantined: rows.length === 0 ? 0 : safeInt(rows[0]!["n"], "quarantine count") };
  }

  appendRecord(stream: Stream, record: Record<string, unknown>, world?: string): void {
    const target = streamTarget(stream, world);
    if (!target) throw new StateWriteError(worldMissing(stream, "written"));
    const { ref, label } = target;
    this.write(label, () => {
      if (!isRecord(record)) throw new StateWriteError(`${label} cannot be written (not a JSON object)`);
      let stored: StoredRecord;
      try {
        stored = StoredRecord.fromRecord(record);
      } catch (error) {
        // fromRecord names the reason: not an object, or the serializer's own message.
        throw new StateWriteError(`${label} cannot be written (${(error as Error).message})`);
      }
      const d = deriveColumns(stored, ref.world, false);
      if (holdsNul(d)) throw new StateWriteError(`${label} cannot be written (ts, world, ref or kind holds a NUL character)`);
      this.importFirst(ref);
      this.one(
        `INSERT INTO ${this.t("log_records")} (stream, ts, world, body, recorded_at, import_id, ref, kind)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, $7)`,
        [stream, d.ts, d.world, stored.body, new Date().toISOString(), d.ref, d.kind],
      );
    });
  }

  readRecords(stream: Stream, mode: ReadMode, world?: string): ReadResult {
    const target = streamTarget(stream, world);
    if (!target) throw new StateReadError(worldMissing(stream, "read"));
    const { ref, label } = target;
    try {
      this.importFirst(ref);
    } catch (error) {
      if (mode !== "tolerant") throw strictImportError(stream, error, ref.world);
      logStateOnce(logKey(ref), label, reasonOf(error));
      // An import failure alone still leaves the database readable.
      if (!(error instanceof ImportError)) return EMPTY();
    }
    let result: ReadResult;
    try {
      result = this.read(label, () => {
        const { bodies, quarantined } = this.bodiesAndQuarantine(ref);
        return { records: bodies.map((body) => JSON.parse(body) as Record<string, unknown>), quarantined };
      });
    } catch (error) {
      if (mode !== "tolerant" || isRefusal(error)) throw error;
      logStateOnce(logKey(ref), label, (error as Error).message);
      return EMPTY();
    }
    const bad = result.quarantined;
    if (mode === "strict" && bad > 0) throw new StateReadError(`${label} has ${bad} ${bad === 1 ? "line" : "lines"} that could not be imported`);
    return result;
  }

  readRowsAfter(stream: Stream, afterId: number, limit: number): { id: number; body: string }[] {
    if (STREAMS[stream].perWorld) throw new Error(`readRowsAfter reads global streams only, not ${stream}`);
    const label = STREAMS[stream].label(null);
    try {
      this.importFirst({ store: stream, world: null });
    } catch (error) {
      throw strictImportError(stream, error);
    }
    return this.read(label, () =>
      this.one(`SELECT id, body FROM ${this.t("log_records")} WHERE stream = $1 AND id > $2 ORDER BY id LIMIT $3`, [stream, afterId, limit]).rows.map((row) => ({
        id: safeInt(row["id"], "row id"),
        body: row["body"] as string,
      })),
    );
  }

  countQuarantined(stream: Stream): number {
    if (STREAMS[stream].perWorld) throw new Error(`countQuarantined counts global streams only, not ${stream}`);
    const label = STREAMS[stream].label(null);
    return this.read(label, () => safeInt(this.one(`SELECT count(*) AS n FROM ${this.t("quarantine")} WHERE store = $1`, [stream]).rows[0]!["n"], "quarantine count"));
  }

  exportJsonl(stream: Stream, world?: string): string | null {
    const target = streamTarget(stream, world);
    if (!target) throw new StateReadError(worldMissing(stream, "read"));
    const { ref, label } = target;
    try {
      this.importFirst(ref);
    } catch (error) {
      throw strictImportError(stream, error, ref.world);
    }
    const { bodies, quarantined } = this.read(label, () => this.bodiesAndQuarantine(ref));
    if (quarantined > 0) throw new StateReadError(`${label} has ${quarantined} ${quarantined === 1 ? "quarantined line" : "quarantined lines"}; see sil state quarantine`);
    return bodies.length === 0 ? null : `${bodies.join("\n")}\n`;
  }

  replaceStream(stream: Stream, jsonl: string, source: string, force: boolean, world?: string): ReplaceResult {
    const target = streamTarget(stream, world);
    if (!target) throw new StateWriteError(worldMissing(stream, "written"));
    const { ref, label } = target;
    const perWorld = STREAMS[stream].perWorld;
    // Parsed in JS, sent as one batch: rows keep their exact text, bad lines become quarantine rows.
    const batch: Record<string, unknown>[] = [];
    let imported = 0;
    let quarantined = 0;
    const pieces = jsonl.split("\n");
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i]!;
      const text = piece.trim();
      if (!text) continue;
      const stored = StoredRecord.fromText(text);
      const d = typeof stored === "string" ? null : deriveColumns(stored, ref.world, perWorld);
      if (d !== null && !holdsNul(d)) {
        batch.push({ t: "r", ts: b64(d.ts), world: b64(d.world), ref: b64(d.ref), kind: b64(d.kind), body: b64(text) });
        imported += 1;
      } else {
        const reason = typeof stored === "string" ? stored : "ts, world, ref or kind holds a NUL character";
        batch.push({ t: "q", line: i + 1, reason, raw: Buffer.from(capRaw(piece), "utf8").toString("base64") });
        quarantined += 1;
      }
    }
    const rw = this.rowsWhere(perWorld);
    const qw = this.quarantineWhere(perWorld);
    // $1 stream, $2 world (per-world only), then the rest by position.
    const base = perWorld ? [stream, ref.world] : [stream];
    const n = base.length;
    const [P, NOW, SRC, FORCE, W] = [`$${n + 1}`, `$${n + 2}`, `$${n + 3}`, `$${n + 4}`, perWorld ? "$2" : "NULL::text"];
    const written = this.write(label, () => {
      // A legacy file still waiting at the old path is host data too.
      this.importFirst(ref);
      const [result] = this.locked([
        {
          text: `WITH host AS (
              SELECT (SELECT count(*) FROM ${this.t("log_records")} WHERE ${rw}) + (SELECT count(*) FROM ${this.t("quarantine")} WHERE ${qw}) AS n),
            go AS (SELECT ${FORCE}::boolean OR n = 0 AS ok FROM host),
            del_rows AS (DELETE FROM ${this.t("log_records")} WHERE ${rw} AND (SELECT ok FROM go)),
            del_quarantine AS (DELETE FROM ${this.t("quarantine")} WHERE ${qw} AND (SELECT ok FROM go)),
            input AS (SELECT e, ord FROM json_array_elements(${P}::text::json) WITH ORDINALITY AS x(e, ord)),
            ins_rows AS (
              INSERT INTO ${this.t("log_records")} (stream, ts, world, body, recorded_at, import_id, ref, kind)
              SELECT $1, ${unb64("e->>'ts'")}, ${unb64("e->>'world'")}, ${unb64("e->>'body'")}, ${NOW}, NULL, ${unb64("e->>'ref'")}, ${unb64("e->>'kind'")}
              FROM input WHERE e->>'t' = 'r' AND (SELECT ok FROM go) ORDER BY ord),
            ins_quarantine AS (
              INSERT INTO ${this.t("quarantine")} (store, world, source, import_id, line_no, reason, raw, quarantined_at)
              SELECT $1, ${W}, ${SRC}, NULL, (e->>'line')::bigint, e->>'reason', decode(e->>'raw', 'base64'), ${NOW}
              FROM input WHERE e->>'t' = 'q' AND (SELECT ok FROM go) ORDER BY ord)
            SELECT ok FROM go`,
          params: [...base, JSON.stringify(batch), new Date().toISOString(), source, force],
        },
      ]);
      return result!.rows[0]?.["ok"] === true;
    });
    return written ? { written: true, imported, quarantined } : { written: false, imported: 0, quarantined: 0 };
  }

  // --- documents and aliases ----------------------------------------------

  /** The shared document read: the value and the quarantine count of the
   * store and world from one statement. Strict throws; tolerant logs once and
   * returns `empty`. */
  private readStore<T>(ref: StoreRef, mode: DocMode, empty: T, read: () => { value: T; quarantined: number }): T {
    const label = STORES[ref.store].label(ref.world);
    try {
      this.importFirst(ref);
    } catch (error) {
      if (mode === "strict") throw strictStoreImportError(ref, error);
      logStateOnce(docLogKey(ref), label, reasonOf(error));
      // An import failure alone still leaves the database readable.
      if (!(error instanceof ImportError)) return empty;
    }
    let out: { value: T; quarantined: number };
    try {
      out = this.read(label, read);
    } catch (error) {
      if (mode === "strict" || isRefusal(error)) throw error;
      logStateOnce(docLogKey(ref), label, (error as Error).message);
      return empty;
    }
    if (out.quarantined > 0) {
      if (mode === "strict") throw new StateReadError(quarantinedMessage(ref));
      logStateOnce(docLogKey(ref), label, "the legacy file was quarantined");
    }
    return out.value;
  }

  private quarantineCount(): string {
    return `(SELECT count(*) FROM ${this.t("quarantine")} WHERE store = $1 AND world IS NOT DISTINCT FROM $2)`;
  }

  readDoc(name: DocName, world: string | null, mode: DocMode): Record<string, unknown> | null {
    const ref = storeRef(name, world);
    const found = this.readStore<{ body: unknown } | null>(ref, mode, null, () => {
      const row = this.one(
        `SELECT d.body, ${this.quarantineCount()} AS n FROM (SELECT 1) one
         LEFT JOIN ${this.t("docs")} d ON d.name = $1 AND d.world = $3`,
        [name, ref.world, ref.world ?? ""],
      ).rows[0]!;
      const body = row["body"];
      return { value: typeof body === "string" ? { body: JSON.parse(body) as unknown } : null, quarantined: safeInt(row["n"], "quarantine count") };
    });
    if (found === null) return null;
    if (isRecord(found.body)) return found.body;
    const label = STORES[name].label(ref.world);
    if (mode === "strict") throw new StateReadError(`${label} is not a JSON object`);
    logStateOnce(docLogKey(ref), label, "not a JSON object");
    return null;
  }

  saveDoc(name: DocName, world: string | null, value: Record<string, unknown>): void {
    const ref = storeRef(name, world);
    const label = STORES[name].label(ref.world);
    this.write(label, () => {
      if (!isRecord(value)) throw new StateWriteError(`${label} cannot be written (not a JSON object)`);
      // A legacy file still waiting can never land over this write.
      this.importFirst(ref);
      this.one(
        `INSERT INTO ${this.t("docs")} (name, world, body, updated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (name, world) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
        [name, ref.world ?? "", JSON.stringify(value), new Date().toISOString()],
      );
    });
  }

  readAliases(world: string, mode: DocMode): Record<string, string> {
    const ref = storeRef("aliases", world);
    return this.readStore<Record<string, string>>(ref, mode, {}, () => {
      const { rows } = this.one(
        `SELECT a.alias, a.canonical, q.n FROM (SELECT ${this.quarantineCount()} AS n) q
         LEFT JOIN LATERAL (SELECT alias, canonical FROM ${this.t("aliases")} WHERE world = $2) a ON true
         ORDER BY a.alias`,
        ["aliases", ref.world],
      );
      const pairs: [string, string][] = [];
      for (const row of rows) if (typeof row["alias"] === "string") pairs.push([row["alias"], row["canonical"] as string]);
      // fromEntries defines own keys, so a "__proto__" row is not lost to the setter.
      return { value: Object.fromEntries(pairs), quarantined: rows.length === 0 ? 0 : safeInt(rows[0]!["n"], "quarantine count") };
    });
  }

  replaceAliases(world: string, aliases: Record<string, string>): void {
    const ref = storeRef("aliases", world);
    const label = STORES.aliases.label(ref.world);
    this.write(label, () => {
      const notNames = new StateWriteError(`${label} cannot be written (not a map of names)`);
      if (aliases === null || typeof aliases !== "object" || Array.isArray(aliases)) throw notNames;
      const pairs = Object.entries(aliases);
      for (const [alias, canonical] of pairs) {
        if (typeof canonical !== "string" || !isSlug(alias) || !isSlug(canonical)) throw notNames;
      }
      assertOneHop(aliases);
      // A legacy file still waiting at the old path is older than this write.
      this.importFirst(ref);
      // Delete what the new map lacks and upsert the rest, in one statement,
      // after the writer lock: two replaces cannot interleave into a union.
      this.locked([
        {
          text: `WITH input AS (SELECT (e->>0) COLLATE "C" AS alias, e->>1 AS canonical FROM json_array_elements($2::text::json) e),
            gone AS (DELETE FROM ${this.t("aliases")} a WHERE a.world = $1 AND NOT EXISTS (SELECT 1 FROM input i WHERE i.alias = a.alias))
            INSERT INTO ${this.t("aliases")} (world, alias, canonical) SELECT $1, alias, canonical FROM input ORDER BY alias
            ON CONFLICT (world, alias) DO UPDATE SET canonical = excluded.canonical`,
          params: [ref.world, JSON.stringify(pairs)],
        },
      ]);
    });
  }

  // --- reflections index --------------------------------------------------

  readReflectionIndex(dirWorld: string): ReflectionIndexRow[] {
    const key = worldKey(dirWorld);
    const label = `the reflections index of world ${JSON.stringify(key)}`;
    return this.read(label, () =>
      this.one(
        `SELECT path, dir_world, id, world, pattern, session_id, created, created_at, head, size, mtime_ms, ino, indexed_at
         FROM ${this.t("reflection_index")} WHERE dir_world = $1 ORDER BY path`,
        [key],
      ).rows.map((r) => ({
        path: r["path"] as string,
        dirWorld: r["dir_world"] as string,
        id: r["id"] as string,
        world: r["world"] as string,
        pattern: r["pattern"] as string,
        sessionId: (r["session_id"] as string | null) ?? null,
        created: r["created"] as string,
        createdAt: (r["created_at"] as string | null) ?? null,
        head: r["head"] as string,
        size: safeInt(r["size"], "size"),
        mtimeMs: Number(r["mtime_ms"]),
        // As SQLite returns it: a number, which past 2^53 is the nearest double.
        ino: Number(r["ino"]),
        indexedAt: r["indexed_at"] as string,
      })),
    );
  }

  updateReflectionIndex(dirWorld: string, upserts: ReflectionIndexUpsert[], deletes: { path: string; indexedAt: string }[]): void {
    const key = worldKey(dirWorld);
    if (upserts.length === 0 && deletes.length === 0) return;
    const label = `the reflections index of world ${JSON.stringify(key)}`;
    // One row per path, the last upsert of a path winning as it does on
    // SQLite, in path order so two passes lock rows in the same order.
    const byPath = new Map<string, ReflectionIndexUpsert>();
    for (const u of upserts) byPath.set(u.path, u);
    const ups = [...byPath.values()]
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .map((u) => ({
        path: b64(u.path),
        id: b64(u.id),
        world: b64(u.world),
        pattern: b64(u.pattern),
        session: b64(u.sessionId),
        created: b64(u.created),
        createdAt: b64(u.createdAt),
        head: b64(u.head),
        size: u.size,
        mtime: u.mtimeMs,
        ino: u.ino,
      }));
    const dels = deletes.map((d) => ({ path: b64(d.path), at: b64(d.indexedAt) }));
    const f = (name: string): string => unb64(`e->>'${name}'`);
    this.write(label, () => {
      // One statement, no writer lock: the upsert is idempotent and the
      // delete rechecks indexed_at on a row another pass rewrote. A path
      // upserted here is not deleted, as on SQLite (its indexed_at is new).
      this.one(
        `WITH up AS (
            SELECT ${f("path")} AS path, ${f("id")} AS id, ${f("world")} AS world, ${f("pattern")} AS pattern, ${f("session")} AS session_id,
              ${f("created")} AS created, ${f("createdAt")} AS created_at, ${f("head")} AS head, (e->>'size')::bigint AS size,
              (e->>'mtime')::double precision AS mtime_ms, (e->>'ino')::numeric(20,0) AS ino
            FROM json_array_elements($2::text::json) e),
          ins AS (
            INSERT INTO ${this.t("reflection_index")} (path, dir_world, id, world, pattern, session_id, created, created_at, head, size, mtime_ms, ino, indexed_at)
            SELECT path, $1, id, world, pattern, session_id, created, created_at, head, size, mtime_ms, ino, $4 FROM up ORDER BY path
            ON CONFLICT (path) DO UPDATE SET dir_world = excluded.dir_world, id = excluded.id, world = excluded.world,
              pattern = excluded.pattern, session_id = excluded.session_id, created = excluded.created, created_at = excluded.created_at,
              head = excluded.head, size = excluded.size, mtime_ms = excluded.mtime_ms, ino = excluded.ino, indexed_at = excluded.indexed_at)
        DELETE FROM ${this.t("reflection_index")} r USING json_array_elements($3::text::json) e
        WHERE r.path = ${f("path")} AND r.indexed_at = ${f("at")} AND NOT EXISTS (SELECT 1 FROM up WHERE up.path = r.path)`,
        [key, JSON.stringify(ups), JSON.stringify(dels), new Date().toISOString()],
      );
    });
  }

  // --- retention ----------------------------------------------------------

  /** Ids of candidate rows (id, body), minus a synced world's rows above its
   * floor. The world is read with JSON.parse, as on SQLite and as the exporter does. */
  private exportedOrUnsynced(rows: Record<string, unknown>[], floors: ReadonlyMap<string, number>): number[] {
    const ids: number[] = [];
    for (const row of rows) {
      const id = safeInt(row["id"], "row id");
      if (floors.size === 0) {
        ids.push(id);
        continue;
      }
      const world = (JSON.parse(row["body"] as string) as Record<string, unknown>)["world"];
      const floor = typeof world === "string" ? floors.get(world) : undefined;
      if (floor === undefined || id <= floor) ids.push(id);
    }
    return ids;
  }

  usageCompactionCandidates(cutoff: string, floors: ReadonlyMap<string, number>): number[] {
    const columns = floors.size === 0 ? "id" : "id, body";
    const lr = this.t("log_records");
    return this.read(STREAMS.usage_events.label(null), () =>
      this.exportedOrUnsynced(
        this.one(
          `SELECT ${columns} FROM ${lr} WHERE stream = 'usage_events' AND (
            kind = 'hook_run'
            OR ts IS NULL
            OR (ts < $1 AND id NOT IN (
              SELECT id FROM (
                SELECT id, row_number() OVER (PARTITION BY world, ref ORDER BY ts DESC, id DESC) AS rank
                FROM ${lr}
                WHERE stream = 'usage_events' AND ts IS NOT NULL AND kind IS DISTINCT FROM 'hook_run'
              ) ranked WHERE rank = 1
            ))
          )
          ORDER BY id`,
          [cutoff],
        ).rows,
        floors,
      ),
    );
  }

  nudgeFireTrimCandidates(keep: number, floors: ReadonlyMap<string, number>): number[] {
    const lr = this.t("log_records");
    return this.read(STREAMS.nudge_fires.label(null), () =>
      this.exportedOrUnsynced(
        this.one(
          `SELECT id, body FROM ${lr} WHERE stream = 'nudge_fires' AND id NOT IN (
            SELECT id FROM ${lr} WHERE stream = 'nudge_fires' ORDER BY id DESC LIMIT $1
          )
          ORDER BY id`,
          [keep],
        ).rows,
        // Bodies are read either way; with no floors every candidate goes.
        floors,
      ),
    );
  }

  /** One statement, so all of `ids` go or none do. Ids travel as JSON text:
   * Bun 1.4.2 binds a JS array as "1,3,5", which no array type accepts. */
  deleteRecordIds(stream: Stream, ids: readonly number[]): number {
    if (ids.length === 0) return 0;
    const label = streamLabel(stream, null);
    return this.write(
      label,
      () =>
        this.one(`DELETE FROM ${this.t("log_records")} WHERE stream = $1 AND id IN (SELECT json_array_elements_text($2::text::json)::bigint)`, [
          stream,
          JSON.stringify(ids),
        ]).count ?? 0,
    );
  }

  /** One statement, so a failure deletes nothing. SQLite chunks its trim so
   * a hook waits on one chunk at most; no hook writes to postgres. */
  trimStream(stream: Stream, world: string | null, keep: number): number {
    const label = streamLabel(stream, world);
    const lr = this.t("log_records");
    const where = world !== null ? "stream = $1 AND world = $2" : "stream = $1";
    const params = world !== null ? [stream, world, keep] : [stream, keep];
    const bound = world !== null ? "$3" : "$2";
    return this.write(
      label,
      () =>
        this.one(
          `DELETE FROM ${lr} WHERE ${where} AND id NOT IN (
            SELECT id FROM ${lr} WHERE ${where} ORDER BY id DESC LIMIT ${bound}
          )`,
          params,
        ).count ?? 0,
    );
  }

  streamWorlds(stream: Stream): string[] {
    return this.read(streamLabel(stream, null), () =>
      this.one(`SELECT DISTINCT world FROM ${this.t("log_records")} WHERE stream = $1 AND world IS NOT NULL`, [stream]).rows.map((r) => r["world"] as string),
    );
  }

  // --- legacy and spill import, status, quarantine, export ------------------

  private sqlFor: PgStateSql | null = null;

  /** The import, status and export statements on this backend's connection. */
  private sql(): PgStateSql {
    const backend = this;
    this.sqlFor ??= new PgStateSql({
      runIn: (steps, tx, session, hold) => backend.runIn(steps, tx, session, hold),
      t: (table) => backend.t(table),
      get schema(): string {
        return backend.s.schema;
      },
      reset: () => backend.close(),
    });
    return this.sqlFor;
  }

  /** The store's pending legacy and spill files, imported before an
   * operation on it, as on SQLite. No connection when nothing is pending. */
  private importFirst(ref: StoreRef): void {
    if (!this.noImport && isPending(ref)) importStoreWith(this.sql(), ref);
  }

  ensureImported(ref: StoreRef): ImportOutcome[] {
    if (!isPending(ref)) return [];
    return importStoreWith(this.sql(), ref);
  }

  /** The first access of this instance has imported what was pending. */
  private opened = false;

  /** SQLite's first open, on postgres (design 3.3): the first operation of
   * this instance runs the import every SQLite open runs, which imports
   * every pending legacy and spill file and every tail left in a recent
   * backup. Its result, or null when it ran before. With nothing pending it
   * costs two statements: the suspension check and the backup list. */
  firstAccess(): ImportAllResult | null {
    if (this.opened || this.noImport) return null;
    this.opened = true;
    return this.importAllNow();
  }

  private importAllNow(): ImportAllResult {
    try {
      return importAllWith(this.sql());
    } catch (error) {
      if (error instanceof ConfigError) throw error;
      // The suspension check is the one statement outside a store's import:
      // when it fails, nothing was imported, as when SQLite cannot open.
      return unreachableResult(error);
    }
  }

  /** When this call is the first access, the import it ran is its result, as on SQLite. */
  importAll(): ImportAllResult {
    return this.firstAccess() ?? this.importAllNow();
  }

  stateStatus(): StateStatus {
    return { ...stateStatusWith(this.sql(), `postgres schema ${this.s.schema}`), tls: tlsMode(this.s.tls) };
  }

  listQuarantine(store?: StoreName): QuarantineEntry[] {
    return this.read("the quarantine", () => {
      const sql = `SELECT id, store, world, source, line_no, reason FROM ${this.t("quarantine")}`;
      const { rows } = store === undefined ? this.one(`${sql} ORDER BY id`) : this.one(`${sql} WHERE store = $1 ORDER BY id`, [store]);
      return rows.map((r) => ({
        id: safeInt(r["id"], "quarantine id"),
        store: r["store"] as string,
        world: (r["world"] as string | null) ?? null,
        source: r["source"] as string,
        lineNo: r["line_no"] === null ? null : safeInt(r["line_no"], "line number"),
        reason: r["reason"] as string,
      }));
    });
  }

  dropQuarantine(store: StoreName, world?: string): number {
    const ref = world === undefined ? null : storeRef(store, world);
    return this.write(quarantineLabel(store, ref?.world ?? null), () =>
      ref === null
        ? (this.one(`DELETE FROM ${this.t("quarantine")} WHERE store = $1`, [store]).count ?? 0)
        : (this.one(`DELETE FROM ${this.t("quarantine")} WHERE store = $1 AND world IS NOT DISTINCT FROM $2`, [store, ref.world]).count ?? 0),
    );
  }

  exportLegacy(force: boolean): ExportLegacyResult {
    return exportLegacyWith(() => this.sql(), (ref) => this.ensureImported(ref), force);
  }

  migrateLegacy(): ImportAllResult & { resumed: string | null } {
    const first = this.firstAccess();
    let resumed: string | null;
    try {
      resumed = this.sql().clearSuspended();
    } catch (error) {
      if (error instanceof ConfigError) throw error;
      const c = classify(error);
      // Out of reach before the delete was sent: reported per store, as a failed SQLite open is.
      if (c.outcome === "not_sent" && c.unreachable) return { resumed: null, ...unreachableResult(error) };
      throw new PgStateWriteError(`loop state cannot resume legacy imports (${c.reason})`, c.outcome, c.busy, c.unreachable);
    }
    // While suspended, the first access imported nothing, so import now.
    if (resumed === null && first !== null) return { resumed, ...first };
    return { resumed, ...this.importAllNow() };
  }
}

const settingsKey = (s: PgSettings): string => JSON.stringify([s.dsn, s.schema, s.socketPath, s.tls]);

/** Every StateBackend operation, for the forwarding below. */
const OPERATIONS = [
  "appendRecord",
  "readRecords",
  "readRowsAfter",
  "countQuarantined",
  "exportJsonl",
  "replaceStream",
  "readDoc",
  "saveDoc",
  "readAliases",
  "replaceAliases",
  "readReflectionIndex",
  "updateReflectionIndex",
  "usageCompactionCandidates",
  "nudgeFireTrimCandidates",
  "deleteRecordIds",
  "trimStream",
  "streamWorlds",
  "ensureImported",
  "importAll",
  "stateStatus",
  "listQuarantine",
  "dropQuarantine",
  "exportLegacy",
  "migrateLegacy",
] as const satisfies readonly Exclude<keyof StateBackend, "close">[];
// Fails to compile when StateBackend gains an operation this list lacks.
const everyOperation: Exclude<keyof StateBackend, "close" | (typeof OPERATIONS)[number]> extends never ? true : never = true;
void everyOperation;

// Every operation starts with the first-access import, as every SQLite
// operation starts with openState(). importAll and migrateLegacy call it
// themselves, since its result is theirs.
for (const name of OPERATIONS) {
  if (name === "importAll" || name === "migrateLegacy") continue;
  const op = PostgresBackend.prototype[name] as (...args: unknown[]) => unknown;
  Object.defineProperty(PostgresBackend.prototype, name, {
    value(this: PostgresBackend, ...args: unknown[]): unknown {
      this.firstAccess();
      return op.apply(this, args);
    },
    writable: true,
    configurable: true,
  });
}

/** The postgres backends of this process: the current one, and older ones a
 * pinned run may still use. A config.yaml change to another database, DSN
 * or schema makes a new instance; the old one closes once it is no longer
 * current and no run has it pinned. Operations called on this object go to
 * the current instance. */
export class PostgresBackends {
  private current: PostgresBackend | null = null;
  private tuning: Partial<PgTuning> | null = null;

  /** The instance for `choice`: the current one when it points at the same
   * database, else a new one, which becomes current. The caller retires the
   * one it replaces (select.ts, the only caller, does). Throws ConfigError as
   * PostgresBackend.configure does. */
  select(choice: { dsn: string; dsnEnv: string; schema: string }, env: NodeJS.ProcessEnv = process.env): PostgresBackend {
    const fresh = new PostgresBackend();
    fresh.configure(choice, env);
    const old = this.current;
    if (old !== null && old.key === fresh.key) return old;
    if (this.tuning !== null) fresh.setTuningForTest(this.tuning);
    this.current = fresh;
    return fresh;
  }

  /** Whether `backend` is one of these instances. */
  owns(backend: unknown): backend is PostgresBackend {
    return backend instanceof PostgresBackend;
  }

  /** Close the current instance, or defer that until its pinned runs end.
   * An older instance closed, or deferred, when it stopped being current. */
  close(): void {
    this.current?.closeOrDefer();
  }

  private get live(): PostgresBackend {
    if (this.current === null) throw new ConfigError("the postgres backend was used before config.yaml selected it");
    return this.current;
  }

  /** Tests only: the current instance. */
  get currentForTest(): PostgresBackend | null {
    return this.current;
  }

  /** Tests only: shorter timeouts, for the current instance and every later one. */
  setTuningForTest(tuning: Partial<PgTuning> | null): void {
    this.tuning = tuning;
    this.current?.setTuningForTest(tuning);
  }

  driverOptionsForTest(): { tls: PgTls; socketPath: string | null } {
    return this.live.driverOptionsForTest();
  }

  bridgeForTest(): PgBridge | null {
    return this.current?.bridgeForTest() ?? null;
  }

  runForTest(steps: Step[]): StepResult[] {
    return this.live.runForTest(steps);
  }
}

export interface PostgresBackends extends Omit<StateBackend, "close"> {}
for (const name of OPERATIONS) {
  Object.defineProperty(PostgresBackends.prototype, name, {
    value(this: PostgresBackends, ...args: unknown[]): unknown {
      const target = (this as unknown as { live: PostgresBackend }).live;
      return (target[name] as (...a: unknown[]) => unknown).apply(target, args);
    },
  });
}

export const postgresBackend = new PostgresBackends();
