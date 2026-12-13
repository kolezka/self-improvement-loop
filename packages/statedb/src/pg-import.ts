// The postgres statements of the legacy import, status and export protocols
// (import.ts, status.ts), run on the backend's one reserved connection. A
// write transaction spans several bridge calls here, because the protocol
// renames and stats files between its statements; the writer lock is taken
// by the opener and held to COMMIT, as BEGIN IMMEDIATE holds SQLite's.
//
// A failed statement aborts a postgres transaction (design 3.2 item 4), so a
// file's lines go in as one batch under a savepoint, and only a constraint
// (SQLSTATE class 23) or data (class 22) error rolls back to it and redoes
// the batch one row at a time, each under its own savepoint. Only those two
// classes quarantine a line; any other error propagates and the protocol
// rolls the whole file back.
//
// Quarantine ids come from their own CACHE 1 identity, but no trigger orders
// them: two importers at once can commit them out of id order. They only
// order a listing and no cursor reads them (design 3.2 item 1), so that
// weaker order is accepted, not enforced.

import { type StateReadError, StateWriteError } from "@sil/core";
import { type BackupRow, capRaw, type Counts, DB_REJECTED, type ImportLine, type ImportRow, storedCheck, SUSPENDED_KEY } from "./import.ts";
import { deriveColumns } from "./log-row.ts";
import { classify, PgStateReadError, PgStateWriteError, serverSqlstate, sessionGone } from "./pg-errors.ts";
import type { Step, StepResult } from "./pg-protocol.ts";
import { writeOpener } from "./pg-schema.ts";
import { IMPORT_ROWS_SQL, type ImportRowFull, type StatusDb, type StatusFacts } from "./status.ts";
import type { StoreRef } from "./stores.ts";

/** The backend's connection, as this module needs it. */
export interface PgConn {
  /** Run steps on the reserved connection; `tx`: the worker rolls back when
   * one fails. `session` pins the steps to an open transaction's session,
   * `hold` keeps that transaction open past the call (pg-protocol.ts). */
  runIn(steps: Step[], tx: boolean, session: string | null, hold: boolean): { results: StepResult[]; session: string | null };
  /** The schema-qualified name of a table. */
  t(table: string): string;
  schema: string;
  /** Drop the session, so nothing left open on it can outlive this call. */
  reset(): void;
}

const NUL = "\u0000";
export const NUL_REASON = "ts, world, ref or kind holds a NUL character";

/** A text value in a JSON batch: base64 of its UTF-8, so no JSON escape (\u0000, a lone surrogate) reaches the server's JSON parser. */
const b64 = (value: string | null): string | null => (value === null ? null : Buffer.from(value, "utf8").toString("base64"));
const unb64 = (expr: string): string => `convert_from(decode(${expr}, 'base64'), 'UTF8')`;

/** numeric(20,0) and bigint parameters travel as decimal text, so a value past 2^31 is never narrowed. */
const dec = (n: number): string => BigInt(Math.trunc(n)).toString();

const num = (value: unknown): number => Number(value);
const numOrNull = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value));

function safeId(value: unknown): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new StateWriteError(`row id ${String(value)} is not an integer below 2^53`);
  return n;
}

/** The constraint (23) and data (22) classes: the line's content is what the database refused. */
const contentRejected = (sqlstate: string | null): boolean => sqlstate !== null && (sqlstate.startsWith("23") || sqlstate.startsWith("22"));

type BatchItem =
  | { t: "r"; ts: string | null; world: string | null; ref: string | null; kind: string | null; body: string | null }
  | { t: "q"; line: number; reason: string; raw: string };

const importRowOf = (r: Record<string, unknown>): ImportRow => ({
  id: safeId(r["id"]),
  backup_path: (r["backup_path"] as string | null) ?? null,
  size: num(r["size"]),
  sha256: r["sha256"] as string,
  dev: num(r["dev"]),
  ino: num(r["ino"]),
});

export class PgStateSql implements StatusDb {
  /** A write transaction is open on the session. */
  private open = false;
  /** The token of the session the open transaction runs on. Every statement
   * of the transaction is pinned to it, so none ever runs on a replacement
   * session in autocommit. */
  private session: string | null = null;

  constructor(private readonly conn: PgConn) {}

  private t(table: string): string {
    return this.conn.t(table);
  }

  /** Run steps inside the caller's transaction, or autocommit. A failure
   * comes back as PgStateWriteError, with the raw failure kept as `cause`
   * for the batch's class check. */
  private exec(steps: Step[], tx = false, end = false): StepResult[] {
    try {
      return this.conn.runIn(steps, tx, this.open ? this.session : null, this.open && !end).results;
    } catch (error) {
      // A lost session leaves the transaction open here, with its old
      // token: every later statement of it is refused by the worker, until
      // the caller's commit or rollback ends it.
      const c = classify(error);
      const wrapped = new PgStateWriteError(c.reason, c.outcome, c.busy, c.unreachable);
      (wrapped as { cause?: unknown }).cause = error;
      throw wrapped;
    }
  }

  private one(text: string, params: unknown[] = []): StepResult {
    return this.exec([{ text, params }])[0]!;
  }

  // --- transaction --------------------------------------------------------

  begin(): void {
    if (this.open) throw new StateWriteError("a write transaction is already open");
    // tx: a lock timeout inside the opener is rolled back by the worker.
    let opened: { session: string | null };
    try {
      opened = this.conn.runIn([{ text: writeOpener(this.conn.schema) }], true, null, true);
    } catch (error) {
      const c = classify(error);
      const wrapped = new PgStateWriteError(c.reason, c.outcome, c.busy, c.unreachable);
      (wrapped as { cause?: unknown }).cause = error;
      throw wrapped;
    }
    this.open = true;
    this.session = opened.session;
  }

  commit(): void {
    try {
      this.exec([{ text: "COMMIT" }], false, true);
    } finally {
      // A failed COMMIT ends the transaction too.
      this.open = false;
      this.session = null;
    }
  }

  rollback(): void {
    if (!this.open) return;
    try {
      this.exec([{ text: "ROLLBACK" }], false, true);
      this.open = false;
      this.session = null;
    } catch (error) {
      this.open = false;
      this.session = null;
      // Its session is gone, and the transaction with it.
      if (sessionGone((error as { cause?: unknown }).cause)) return;
      // A session that cannot confirm its rollback is dropped, which ends the transaction.
      this.conn.reset();
    }
  }

  isBusy(error: unknown): boolean {
    return error instanceof PgStateWriteError && error.busy;
  }

  // --- import -------------------------------------------------------------

  suspendedAt(): string | null {
    const row = this.one(`SELECT value FROM ${this.t("meta")} WHERE key = $1`, [SUSPENDED_KEY]).rows[0];
    return (row?.["value"] as string | undefined) ?? null;
  }

  verifiedByInode(ref: StoreRef, dev: number, ino: number): ImportRow | null {
    const row = this.one(
      `SELECT id, backup_path, size, sha256, dev, ino FROM ${this.t("legacy_imports")}
       WHERE store = $1 AND world IS NOT DISTINCT FROM $2 AND dev = $3::numeric AND ino = $4::numeric AND state = 'verified' ORDER BY id DESC LIMIT 1`,
      [ref.store, ref.world, dec(dev), dec(ino)],
    ).rows[0];
    return row === undefined ? null : importRowOf(row);
  }

  importRow(id: number): ImportRow {
    const row = this.one(`SELECT id, backup_path, size, sha256, dev, ino FROM ${this.t("legacy_imports")} WHERE id = $1::bigint`, [dec(id)]).rows[0];
    if (row === undefined) throw new StateWriteError(`import row ${id} is missing`);
    return importRowOf(row);
  }

  recentBackups(ref: StoreRef, limit: number): ImportRow[] {
    return this.one(
      `SELECT id, backup_path, size, sha256, dev, ino FROM ${this.t("legacy_imports")}
       WHERE store = $1 AND world IS NOT DISTINCT FROM $2 AND state = 'verified' AND backup_path IS NOT NULL ORDER BY id DESC LIMIT $3`,
      [ref.store, ref.world, limit],
    ).rows.map(importRowOf);
  }

  recentBackupsAll(limit: number): BackupRow[] {
    return this.one(
      `SELECT id, store, world, backup_path, size, sha256, dev, ino FROM (
         SELECT id, store, world, backup_path, size, sha256, dev, ino,
           row_number() OVER (PARTITION BY store, world ORDER BY id DESC) AS rank
         FROM ${this.t("legacy_imports")} WHERE state = 'verified' AND backup_path IS NOT NULL) x
       WHERE rank <= $1`,
      [limit],
    ).rows.map((r) => ({ ...importRowOf(r), store: r["store"] as string, world: (r["world"] as string | null) ?? null }));
  }

  setBackupPath(id: number, backupPath: string): void {
    this.one(`UPDATE ${this.t("legacy_imports")} SET backup_path = $1 WHERE id = $2::bigint`, [backupPath, dec(id)]);
  }

  insertImport(ref: StoreRef, original: string, failure: string | null, dev: number | null, ino: number | null, startedAt: string): number {
    const row = this.one(
      `INSERT INTO ${this.t("legacy_imports")} (store, world, original_path, state, failure, dev, ino, started_at)
       VALUES ($1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8) RETURNING id`,
      [ref.store, ref.world, original, failure === null ? "verified" : "failed", failure, dev === null ? null : dec(dev), ino === null ? null : dec(ino), startedAt],
    ).rows[0]!;
    return safeId(row["id"]);
  }

  verifyImport(id: number, backupPath: string, counts: Counts, digest: string, size: number, verifiedAt: string): void {
    this.one(
      `UPDATE ${this.t("legacy_imports")} SET backup_path = $1, lines_imported = $2::bigint, lines_quarantined = $3::bigint, lines_blank = $4::bigint,
         sha256 = $5, size = $6::bigint, verified_at = $7 WHERE id = $8::bigint`,
      [backupPath, dec(counts.imported), dec(counts.quarantined), dec(counts.blank), digest, dec(size), verifiedAt, dec(id)],
    );
  }

  growImport(id: number, size: number, digest: string, counts: Counts, verifiedAt: string): void {
    this.one(
      `UPDATE ${this.t("legacy_imports")} SET size = $1::bigint, sha256 = $2, lines_imported = lines_imported + $3::bigint,
         lines_quarantined = lines_quarantined + $4::bigint, lines_blank = lines_blank + $5::bigint, verified_at = $6 WHERE id = $7::bigint`,
      [dec(size), digest, dec(counts.imported), dec(counts.quarantined), dec(counts.blank), verifiedAt, dec(id)],
    );
  }

  /** One statement for rows and quarantine rows of `items`, in item order. */
  private batchStep(ref: StoreRef, importId: number, source: string, items: BatchItem[], now: string): Step {
    return {
      text: `WITH input AS (SELECT e, ord FROM jsonb_array_elements($1::text::jsonb) WITH ORDINALITY AS x(e, ord)),
          ins_rows AS (
            INSERT INTO ${this.t("log_records")} (stream, ts, world, body, recorded_at, import_id, ref, kind)
            SELECT $2, ${unb64("e->>'ts'")}, ${unb64("e->>'world'")}, ${unb64("e->>'body'")}, $3, $4::bigint, ${unb64("e->>'ref'")}, ${unb64("e->>'kind'")}
            FROM input WHERE e->>'t' = 'r' ORDER BY ord RETURNING 1),
          ins_quarantine AS (
            INSERT INTO ${this.t("quarantine")} (store, world, source, import_id, line_no, reason, raw, quarantined_at)
            SELECT $2, $5::text, $6, $4::bigint, (e->>'line')::bigint, e->>'reason', decode(e->>'raw', 'base64'), $3
            FROM input WHERE e->>'t' = 'q' ORDER BY ord RETURNING 1)
        SELECT (SELECT count(*) FROM ins_rows) AS rows, (SELECT count(*) FROM ins_quarantine) AS quarantined`,
      params: [JSON.stringify(items), ref.store, now, dec(importId), ref.world, source],
    };
  }

  insertLines(ref: StoreRef, importId: number, source: string, lines: ImportLine[], now: string): { imported: number; quarantined: number } {
    // Validated in JS first. Postgres text refuses a NUL character (design 3.2 item 5).
    const items: BatchItem[] = lines.map((line) => {
      const d = line.record === null ? null : deriveColumns(line.record, ref.world, false);
      if (d !== null && line.record !== null && ![d.ts, d.world, d.ref, d.kind].some((v) => v !== null && v.includes(NUL))) {
        return { t: "r", ts: b64(d.ts), world: b64(d.world), ref: b64(d.ref), kind: b64(d.kind), body: b64(line.record.body) };
      }
      return { t: "q", line: line.lineNo, reason: line.reason ?? NUL_REASON, raw: Buffer.from(capRaw(line.piece), "utf8").toString("base64") };
    });
    const counted = (): { imported: number; quarantined: number } => ({
      imported: items.filter((i) => i.t === "r").length,
      quarantined: items.filter((i) => i.t === "q").length,
    });
    /** Rows and quarantine rows one batch statement stored. */
    const stored = (result: StepResult): { rows: number; quarantined: number } => ({
      rows: Number(result.rows[0]!["rows"]),
      quarantined: Number(result.rows[0]!["quarantined"]),
    });
    if (items.length === 0) return counted();
    let batch: StepResult | null = null;
    try {
      batch = this.exec([{ text: "SAVEPOINT sil_import_batch" }, this.batchStep(ref, importId, source, items, now), { text: "RELEASE SAVEPOINT sil_import_batch" }])[1]!;
    } catch (error) {
      if (!contentRejected(serverSqlstate((error as { cause?: unknown }).cause))) throw error;
    }
    if (batch !== null) {
      const want = counted();
      const got = stored(batch);
      storedCheck("rows", got.rows, want.imported);
      storedCheck("quarantine rows", got.quarantined, want.quarantined);
      return want;
    }
    this.exec([{ text: "ROLLBACK TO SAVEPOINT sil_import_batch" }, { text: "RELEASE SAVEPOINT sil_import_batch" }]);
    // Row by row: only the lines the database refuses are quarantined.
    const counts = { imported: 0, quarantined: 0 };
    const got = { rows: 0, quarantined: 0 };
    const add = (result: StepResult): void => {
      const one = stored(result);
      got.rows += one.rows;
      got.quarantined += one.quarantined;
    };
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      if (item.t === "q") {
        add(this.exec([this.batchStep(ref, importId, source, [item], now)])[0]!);
        counts.quarantined += 1;
        continue;
      }
      try {
        add(this.exec([{ text: "SAVEPOINT sil_import_row" }, this.batchStep(ref, importId, source, [item], now), { text: "RELEASE SAVEPOINT sil_import_row" }])[1]!);
        counts.imported += 1;
        continue;
      } catch (error) {
        if (!contentRejected(serverSqlstate((error as { cause?: unknown }).cause))) throw error;
      }
      this.exec([{ text: "ROLLBACK TO SAVEPOINT sil_import_row" }, { text: "RELEASE SAVEPOINT sil_import_row" }]);
      const line = lines[i]!;
      const rejected: BatchItem = { t: "q", line: line.lineNo, reason: DB_REJECTED, raw: Buffer.from(capRaw(line.piece), "utf8").toString("base64") };
      add(this.exec([this.batchStep(ref, importId, source, [rejected], now)])[0]!);
      counts.quarantined += 1;
    }
    storedCheck("rows", got.rows, counts.imported);
    storedCheck("quarantine rows", got.quarantined, counts.quarantined);
    return counts;
  }

  quarantineFile(ref: StoreRef, importId: number, source: string, reason: string, raw: string, now: string): void {
    this.one(
      `INSERT INTO ${this.t("quarantine")} (store, world, source, import_id, line_no, reason, raw, quarantined_at)
       VALUES ($1, $2, $3, $4::bigint, NULL, $5, decode($6, 'base64'), $7)`,
      [ref.store, ref.world, source, dec(importId), reason, Buffer.from(capRaw(raw), "utf8").toString("base64"), now],
    );
  }

  upsertDoc(ref: StoreRef, body: string, now: string): void {
    this.one(
      `INSERT INTO ${this.t("docs")} (name, world, body, updated_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (name, world) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
      [ref.store, ref.world ?? "", body, now],
    );
  }

  replaceAliasRows(world: string, pairs: [string, string][]): void {
    this.exec([
      { text: `DELETE FROM ${this.t("aliases")} WHERE world = $1`, params: [world] },
      {
        text: `INSERT INTO ${this.t("aliases")} (world, alias, canonical) SELECT $1, e->>0, e->>1 FROM json_array_elements($2::text::json) e`,
        params: [world, JSON.stringify(pairs)],
      },
    ]);
  }

  // --- status and export ----------------------------------------------------

  private factSteps(): Step[] {
    return [
      {
        text: `SELECT (SELECT value FROM ${this.t("meta")} WHERE key = 'schema_version') AS version,
          (SELECT value FROM ${this.t("meta")} WHERE key = $1) AS suspended`,
        params: [SUSPENDED_KEY],
      },
      { text: `SELECT stream, world, count(*) AS n FROM ${this.t("log_records")} GROUP BY stream, world` },
      { text: `SELECT store, world, count(*) AS n FROM ${this.t("quarantine")} GROUP BY store, world` },
      {
        text: `SELECT name AS store, world, count(*) AS n FROM ${this.t("docs")} GROUP BY name, world
          UNION ALL SELECT 'aliases', world, count(*) FROM ${this.t("aliases")} GROUP BY world`,
      },
      { text: `SELECT DISTINCT store, world FROM ${this.t("legacy_imports")}` },
      { text: IMPORT_ROWS_SQL((table) => this.t(table)) },
      { text: `SELECT dir_world AS world, count(*) AS "rows" FROM ${this.t("reflection_index")} GROUP BY dir_world ORDER BY dir_world` },
    ];
  }

  private factsOf(results: StepResult[]): StatusFacts {
    const [head, rows, quarantine, docs, importRefs, imports, reflection] = results.map((r) => r.rows);
    return {
      version: Number(head![0]!["version"]),
      fsClass: null,
      suspended: (head![0]!["suspended"] as string | null) ?? null,
      rows: rows!.map((r) => ({ stream: r["stream"] as string, world: (r["world"] as string | null) ?? null, n: num(r["n"]) })),
      quarantine: quarantine!.map((r) => ({ store: r["store"] as string, world: (r["world"] as string | null) ?? null, n: num(r["n"]) })),
      docs: docs!.map((r) => ({ store: r["store"] as string, world: r["world"] as string, n: num(r["n"]) })),
      importRefs: importRefs!.map((r) => ({ store: r["store"] as string, world: (r["world"] as string | null) ?? null })),
      imports: imports!.map(
        (r): ImportRowFull => ({
          id: safeId(r["id"]),
          store: r["store"] as string,
          world: (r["world"] as string | null) ?? null,
          state: r["state"] as string,
          backup_path: (r["backup_path"] as string | null) ?? null,
          failure: (r["failure"] as string | null) ?? null,
          lines_imported: num(r["lines_imported"]),
          sha256: (r["sha256"] as string | null) ?? null,
          size: numOrNull(r["size"]),
          original_path: r["original_path"] as string,
          dev: numOrNull(r["dev"]),
          ino: numOrNull(r["ino"]),
        }),
      ),
      reflectionIndex: reflection!.map((r) => ({ world: r["world"] as string, rows: num(r["rows"]) })),
    };
  }

  snapshotFacts(): StatusFacts {
    // One round trip and one snapshot: every count is as of the same moment.
    const results = this.exec([{ text: "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" }, ...this.factSteps(), { text: "COMMIT" }], true);
    return this.factsOf(results.slice(1, -1));
  }

  facts(): StatusFacts {
    return this.factsOf(this.exec(this.factSteps()));
  }

  exportBodies(ref: StoreRef): { bodies: string[]; quarantined: number } {
    const perWorld = ref.world !== null;
    const { rows } = this.one(
      `SELECT r.body, q.n FROM (SELECT count(*) AS n FROM ${this.t("quarantine")} WHERE ${perWorld ? "store = $1 AND world IS NOT DISTINCT FROM $2" : "store = $1"}) q
       LEFT JOIN LATERAL (SELECT id, body FROM ${this.t("log_records")} WHERE ${perWorld ? "stream = $1 AND world = $2" : "stream = $1"}) r ON true
       ORDER BY r.id`,
      perWorld ? [ref.store, ref.world] : [ref.store],
    );
    const bodies: string[] = [];
    for (const row of rows) if (typeof row["body"] === "string") bodies.push(row["body"]);
    return { bodies, quarantined: rows.length === 0 ? 0 : num(rows[0]!["n"]) };
  }

  quarantineCount(ref: StoreRef): number {
    return num(this.one(`SELECT count(*) AS n FROM ${this.t("quarantine")} WHERE store = $1 AND world IS NOT DISTINCT FROM $2`, [ref.store, ref.world]).rows[0]!["n"]);
  }

  aliasRows(rowWorld: string): [string, string][] {
    return this.one(`SELECT alias, canonical FROM ${this.t("aliases")} WHERE world = $1 ORDER BY alias`, [rowWorld]).rows.map(
      (r): [string, string] => [r["alias"] as string, r["canonical"] as string],
    );
  }

  docBody(name: string, rowWorld: string): string | null {
    return (this.one(`SELECT body FROM ${this.t("docs")} WHERE name = $1 AND world = $2`, [name, rowWorld]).rows[0]?.["body"] as string | undefined) ?? null;
  }

  matchVerified(target: string, dev: number, ino: number, size: number, digest: string): { id: number; origin: string } | null {
    const row = this.one(
      `SELECT id, origin FROM ${this.t("legacy_imports")} WHERE state = 'verified' AND original_path = $1 AND dev = $2::numeric AND ino = $3::numeric
         AND size = $4::bigint AND sha256 = $5 ORDER BY id DESC LIMIT 1`,
      [target, dec(dev), dec(ino), dec(size), digest],
    ).rows[0];
    return row === undefined ? null : { id: safeId(row["id"]), origin: row["origin"] as string };
  }

  recordExport(ref: StoreRef, target: string, lines: number, digest: string, size: number, dev: number, ino: number, now: string): number {
    const row = this.one(
      `INSERT INTO ${this.t("legacy_imports")} (store, world, original_path, backup_path, state, origin, lines_imported, sha256, size, dev, ino, started_at, verified_at)
       VALUES ($1, $2, $3, NULL, 'verified', 'export', $4::bigint, $5, $6::bigint, $7::numeric, $8::numeric, $9, $9) RETURNING id`,
      [ref.store, ref.world, target, dec(lines), digest, dec(size), dec(dev), dec(ino), now],
    ).rows[0]!;
    return safeId(row["id"]);
  }

  setSuspended(now: string): void {
    this.one(`INSERT INTO ${this.t("meta")} (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [SUSPENDED_KEY, now]);
  }

  markSuperseded(rowId: number, supersedes: number): void {
    this.one(`UPDATE ${this.t("legacy_imports")} SET superseded_by = $1::bigint WHERE id = $2::bigint AND origin = 'export'`, [dec(rowId), dec(supersedes)]);
  }

  readError(label: string, error: unknown): StateReadError {
    const c = classify(error);
    return new PgStateReadError(`${label} cannot be read (${c.reason})`, c.outcome, c.busy, c.refused === true, c.unreachable);
  }

  /** `sil state migrate`'s first step: clear the suspension; the export time it cleared, or null. */
  clearSuspended(): string | null {
    const row = this.one(`DELETE FROM ${this.t("meta")} WHERE key = $1 RETURNING value`, [SUSPENDED_KEY]).rows[0];
    return (row?.["value"] as string | undefined) ?? null;
  }
}
