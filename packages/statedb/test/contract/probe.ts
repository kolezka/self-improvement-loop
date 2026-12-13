// Test-only eyes and faults for the contract suites that check the import
// protocol on every backend: the legacy_imports and quarantine rows as the
// database holds them, a constraint or another error injected on chosen
// bodies, a hook on the protocol's COMMIT, and the writer lock held from a
// second session. Each backend answers the same questions with its own SQL,
// so a suite asserts one contract and never a dialect.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { paths } from "@sil/core";
import { openState, postgresBackend, writerLockKey } from "../../src/testing.ts";
import { PG_DSN_ENV, pgDsn, separateConnection } from "../pg/fixture.ts";

export interface ImportRowView {
  id: number;
  store: string;
  world: string | null;
  state: string;
  origin: string;
  original_path: string;
  backup_path: string | null;
  lines_imported: number;
  lines_quarantined: number;
  lines_blank: number;
  sha256: string | null;
  size: number | null;
  dev: number | null;
  ino: number | null;
  failure: string | null;
}

export interface QuarantineView {
  store: string;
  world: string | null;
  line_no: number | null;
  raw: string;
  import_id: number | null;
  reason: string;
}

export interface Probe {
  kind: "sqlite" | "postgres";
  /** legacy_imports rows in id order, of one store when given. */
  importRows(store?: string): ImportRowView[];
  quarantineRows(): QuarantineView[];
  rowCount(stream: string): number;
  /** The database refuses, with a constraint error, every log_records insert whose body contains `marker`. */
  rejectBodies(marker: string): void;
  /** The database fails, with an error that is neither a constraint nor a data error, on a body containing `marker`. */
  failBodies(marker: string): void;
  /** The database silently skips (stores nothing, raises nothing) every log_records insert whose body contains `marker`. */
  skipBodies(marker: string): void;
  /** The database fails, with an error that is not a content error, any update of legacy_imports row `id`. */
  failImportUpdate(id: number): void;
  /** Run `fn` right after each COMMIT the import protocol sends. Returns the undo. */
  onCommit(fn: () => void): () => void;
  /** Environment a child sil process needs to reach this backend, on top of the SIL dirs. */
  childEnv(): Record<string, string>;
  /** Take the writer lock from another session; resolves to its release. */
  holdWriterLock(): Promise<() => Promise<void>>;
  /** Empty the loop state that outlives a change of SIL_STATE_DIR: the postgres schema's rows. */
  reset(): void;
}

const IMPORT_COLUMNS =
  "id, store, world, state, origin, original_path, backup_path, lines_imported, lines_quarantined, lines_blank, sha256, size, dev, ino, failure";

const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function importView(r: Record<string, unknown>): ImportRowView {
  return {
    id: Number(r["id"]),
    store: r["store"] as string,
    world: (r["world"] as string | null) ?? null,
    state: r["state"] as string,
    origin: r["origin"] as string,
    original_path: r["original_path"] as string,
    backup_path: (r["backup_path"] as string | null) ?? null,
    lines_imported: Number(r["lines_imported"]),
    lines_quarantined: Number(r["lines_quarantined"]),
    lines_blank: Number(r["lines_blank"]),
    sha256: (r["sha256"] as string | null) ?? null,
    size: numOrNull(r["size"]),
    dev: numOrNull(r["dev"]),
    ino: numOrNull(r["ino"]),
    failure: (r["failure"] as string | null) ?? null,
  };
}

/** SQLite, read through a handle of its own: the probe never runs the
 * first-open import that openState() would. */
function sqliteProbe(): Probe {
  const read = <T>(fn: (db: Database) => T, empty: T): T => {
    if (!existsSync(paths.loopStateDb())) return empty;
    const db = new Database(paths.loopStateDb(), { readonly: true });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  };
  const ddl = (sql: string): void => {
    const db = new Database(paths.loopStateDb(), { readwrite: true, create: false });
    try {
      db.run(sql);
    } finally {
      db.close();
    }
  };
  return {
    kind: "sqlite",
    importRows: (store) =>
      read(
        (db) =>
          (store === undefined
            ? db.query(`SELECT ${IMPORT_COLUMNS} FROM legacy_imports ORDER BY id`).all()
            : db.query(`SELECT ${IMPORT_COLUMNS} FROM legacy_imports WHERE store = ? ORDER BY id`).all(store)
          ).map((r) => importView(r as Record<string, unknown>)),
        [],
      ),
    quarantineRows: () =>
      read((db) => db.query("SELECT store, world, line_no, raw, import_id, reason FROM quarantine ORDER BY id").all() as QuarantineView[], []),
    rowCount: (stream) => read((db) => (db.query("SELECT count(*) AS n FROM log_records WHERE stream = ?").get(stream) as { n: number }).n, 0),
    rejectBodies: (marker) =>
      ddl(`CREATE TRIGGER test_reject_${marker} BEFORE INSERT ON log_records WHEN NEW.body LIKE '%${marker}%' BEGIN SELECT RAISE(ABORT, 'rejected'); END`),
    // json() on bad text is a plain SQLITE_ERROR, not a constraint.
    skipBodies: (marker) => ddl(`CREATE TRIGGER test_skip_${marker} BEFORE INSERT ON log_records WHEN NEW.body LIKE '%${marker}%' BEGIN SELECT RAISE(IGNORE); END`),
    failImportUpdate: (id) => ddl(`CREATE TRIGGER test_fail_update_${id} BEFORE UPDATE ON legacy_imports WHEN OLD.id = ${id} BEGIN SELECT json('not json'); END`),
    failBodies: (marker) => ddl(`CREATE TRIGGER test_fail_${marker} BEFORE INSERT ON log_records WHEN NEW.body LIKE '%${marker}%' BEGIN SELECT json('not json'); END`),
    onCommit: (fn) => {
      const db = openState();
      const run = db.run.bind(db);
      db.run = ((sql: string, ...args: unknown[]) => {
        const result = args.length ? run(sql, args as string[]) : run(sql);
        if (sql === "COMMIT") fn();
        return result;
      }) as typeof db.run;
      return () => {
        db.run = run;
      };
    },
    childEnv: () => ({}),
    // A new SIL_STATE_DIR is a new database file.
    reset: () => {},
    holdWriterLock: async () => {
      const db = new Database(paths.loopStateDb(), { readwrite: true, create: false });
      db.run("BEGIN IMMEDIATE");
      return async () => {
        if (db.inTransaction) db.run("ROLLBACK");
        db.close();
      };
    },
  };
}

function postgresProbe(schema: string): Probe {
  const q = (table: string): string => `"${schema}".${table}`;
  const run = (text: string, params: unknown[] = []): Record<string, unknown>[] => postgresBackend.runForTest([{ text, params }])[0]!.rows;
  return {
    kind: "postgres",
    importRows: (store) =>
      (store === undefined
        ? run(`SELECT ${IMPORT_COLUMNS} FROM ${q("legacy_imports")} ORDER BY id`)
        : run(`SELECT ${IMPORT_COLUMNS} FROM ${q("legacy_imports")} WHERE store = $1 ORDER BY id`, [store])
      ).map(importView),
    quarantineRows: () =>
      run(`SELECT store, world, line_no, convert_from(raw, 'UTF8') AS raw, import_id, reason FROM ${q("quarantine")} ORDER BY id`).map((r) => ({
        store: r["store"] as string,
        world: (r["world"] as string | null) ?? null,
        line_no: numOrNull(r["line_no"]),
        raw: r["raw"] as string,
        import_id: numOrNull(r["import_id"]),
        reason: r["reason"] as string,
      })),
    rowCount: (stream) => Number(run(`SELECT count(*) AS n FROM ${q("log_records")} WHERE stream = $1`, [stream])[0]!["n"]),
    // 23514, check_violation.
    rejectBodies: (marker) => void run(`ALTER TABLE ${q("log_records")} ADD CONSTRAINT test_reject_${marker} CHECK (body NOT LIKE '%${marker}%')`),
    // A BEFORE ROW trigger that returns NULL skips the row without an error.
    skipBodies: (marker) =>
      void run(`CREATE FUNCTION ${q(`test_skip_${marker}`)}() RETURNS trigger LANGUAGE plpgsql AS $fn$
        BEGIN IF NEW.body LIKE '%${marker}%' THEN RETURN NULL; END IF; RETURN NEW; END $fn$;
        CREATE TRIGGER test_skip_${marker} BEFORE INSERT ON ${q("log_records")} FOR EACH ROW EXECUTE FUNCTION ${q(`test_skip_${marker}`)}()`),
    failImportUpdate: (id) =>
      void run(`CREATE FUNCTION ${q(`test_fail_update_${id}`)}() RETURNS trigger LANGUAGE plpgsql AS $fn$
        BEGIN IF OLD.id = ${id} THEN RAISE EXCEPTION 'injected ledger failure' USING ERRCODE = 'P0001'; END IF; RETURN NEW; END $fn$;
        CREATE TRIGGER test_fail_update_${id} BEFORE UPDATE ON ${q("legacy_imports")} FOR EACH ROW EXECUTE FUNCTION ${q(`test_fail_update_${id}`)}()`),
    // P0001, raise_exception: neither class 23 nor class 22.
    failBodies: (marker) =>
      void run(`CREATE FUNCTION ${q(`test_fail_${marker}`)}() RETURNS trigger LANGUAGE plpgsql AS $fn$
        BEGIN IF NEW.body LIKE '%${marker}%' THEN RAISE EXCEPTION 'injected failure' USING ERRCODE = 'P0001'; END IF; RETURN NEW; END $fn$;
        CREATE TRIGGER test_fail_${marker} BEFORE INSERT ON ${q("log_records")} FOR EACH ROW EXECUTE FUNCTION ${q(`test_fail_${marker}`)}()`),
    onCommit: (fn) => {
      const sql = (postgresBackend.currentForTest as unknown as { sql(): { commit(): void } }).sql();
      const commit = sql.commit.bind(sql);
      sql.commit = () => {
        commit();
        fn();
      };
      return () => {
        sql.commit = commit;
      };
    },
    childEnv: () => ({ [PG_DSN_ENV]: pgDsn! }),
    reset: () =>
      void run(`TRUNCATE ${["log_records", "quarantine", "legacy_imports", "docs", "aliases", "reflection_index"].map(q).join(", ")} RESTART IDENTITY;
        DELETE FROM ${q("meta")} WHERE key = 'legacy_import_suspended'`),
    holdWriterLock: async () => {
      const sql = separateConnection();
      const conn = await sql.reserve();
      await conn.unsafe("BEGIN");
      await conn.unsafe(`SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
      return async () => {
        await conn.unsafe("ROLLBACK");
        conn.release();
        await sql.close();
      };
    },
  };
}

let current: Probe | null = null;

/** The probe of the backend the running contract test uses. */
export function probe(): Probe {
  if (current === null) throw new Error("probe() outside a contract test");
  return current;
}

/** Set by the harness before each test. */
export function setProbe(kind: string, schema: string | null): void {
  current = kind === "postgres" ? postgresProbe(schema!) : sqliteProbe();
}

export function clearProbe(): void {
  current = null;
}
