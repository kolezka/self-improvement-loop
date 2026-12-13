// The postgres import beyond the shared contract (design Phase 4): the data
// error class quarantines a line as the constraint class does, a NUL
// character in a derived column is quarantined before it reaches the
// server, and legacy_imports takes the writer lock on every insert, as
// log_records does. Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { paths, StateWriteError } from "@sil/core";
import { appendRecord, closeState, exportLegacy, migrateLegacy, readRecords, setImportIoForTest, stateStatus, STREAMS } from "../src/index.ts";
import { PostgresBackend, PgStateWriteError } from "../src/pg-backend.ts";
import { postgresBackend, stateBackend, writerLockKey } from "../src/testing.ts";
import { admin, dropSchema, eventually, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn, separateConnection } from "./pg/fixture.ts";

const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", PG_DSN_ENV] as const;

let tmp = "";
let schema = "";
const saved: Record<string, string | undefined> = {};
const q = (table: string): string => `"${schema}".${table}`;
const run = (text: string): Record<string, unknown>[] => postgresBackend.runForTest([{ text }])[0]!.rows;

const seed = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

describe.skipIf(pgDsn === null)("postgres import", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-import-"));
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    process.env[PG_DSN_ENV] = pgDsn!;
    schema = await freshSchema();
    mkdirSync(paths.configDir(), { recursive: true });
    const next = `${paths.configFile()}.next`;
    writeFileSync(next, pgConfigYaml(schema));
    renameSync(next, paths.configFile());
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
  });

  afterEach(async () => {
    try {
      setImportIoForTest(null);
      postgresBackend.setTuningForTest(null);
      closeState();
      await dropSchema(schema);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("a data error (class 22) on one line quarantines that line alone, like a constraint error", () => {
    run(`CREATE FUNCTION ${q("test_data_error")}() RETURNS trigger LANGUAGE plpgsql AS $fn$
      BEGIN IF NEW.body LIKE '%bad-value%' THEN RAISE EXCEPTION 'injected data error' USING ERRCODE = '22023'; END IF; RETURN NEW; END $fn$;
      CREATE TRIGGER test_data_error BEFORE INSERT ON ${q("log_records")} FOR EACH ROW EXECUTE FUNCTION ${q("test_data_error")}()`);
    seed(STREAMS.critic.legacyPath(null), '{"n":1}\n{"n":2,"v":"bad-value"}\n{"n":3}\n');
    expect(readRecords("critic", "counted")).toEqual({ records: [{ n: 1 }, { n: 3 }], quarantined: 1 });
    expect(run(`SELECT line_no, reason, convert_from(raw, 'UTF8') AS raw FROM ${q("quarantine")}`)).toEqual([
      { line_no: "2", reason: "rejected by the database", raw: '{"n":2,"v":"bad-value"}' },
    ]);
    // Ids follow the file order of the lines that went in.
    const ids = run(`SELECT id, body FROM ${q("log_records")} ORDER BY id`).map((r) => JSON.parse(r["body"] as string).n);
    expect(ids).toEqual([1, 3]);
  });

  test("a ts, world, ref or kind with a NUL character is quarantined in JS, with its raw line kept", () => {
    const lines = ['{"n":1}', '{"n":2,"ts":"a\\u0000b"}', '{"n":3,"ref":"x\\u0000"}', '{"n":4,"world":"w\\u0000"}', '{"n":5,"kind":"\\u0000"}', '{"n":6,"other":"\\u0000"}'];
    seed(STREAMS.usage_events.legacyPath(null), `${lines.join("\n")}\n`);
    expect(readRecords("usage_events", "counted")).toEqual({ records: [{ n: 1 }, { n: 6, other: "\u0000" }], quarantined: 4 });
    expect(run(`SELECT line_no, reason, convert_from(raw, 'UTF8') AS raw FROM ${q("quarantine")} ORDER BY id`)).toEqual(
      [2, 3, 4, 5].map((n) => ({ line_no: String(n), reason: "ts, world, ref or kind holds a NUL character", raw: lines[n - 1] })),
    );
  });

  /** The pid of the backend's own server session. */
  const backendPid = (): number => Number(run("SELECT pg_backend_pid() AS pid")[0]!["pid"]);

  /** A second backend on the same schema, for statements that must not run on the session under test. */
  function sideBackend(): PostgresBackend {
    const side = new PostgresBackend();
    side.configure({ dsn: pgDsn!, dsnEnv: PG_DSN_ENV, schema });
    return side;
  }

  describe("a write transaction never continues on a replacement session", () => {
    test("the idle release never fires inside an open transaction: a paused claim read still imports once", () => {
      postgresBackend.setTuningForTest({ idleReleaseMs: 150 });
      const p = STREAMS.critic.legacyPath(null);
      seed(p, '{"n":1}\n{"n":2}\n');
      setImportIoForTest({
        stat: (path) => statSync(path),
        rename: (from, to) => renameSync(from, to),
        readFile: (path) => {
          // Inside the import transaction: twice the idle release.
          if (path.endsWith(".importing")) Bun.sleepSync(400);
          return readFileSync(path);
        },
      });
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      setImportIoForTest(null);
      expect(run(`SELECT state, lines_imported, size FROM ${q("legacy_imports")} ORDER BY id`)).toEqual([
        { state: "verified", lines_imported: "2", size: String(Buffer.byteLength('{"n":1}\n{"n":2}\n')) },
      ]);
      expect(existsSync(`${p}.importing`)).toBe(false);
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
    });

    test("a statement of a transaction whose session is gone is refused as lost, never run on a new connection", () => {
      const sql = (postgresBackend.currentForTest as unknown as { sql(): { begin(): void; insertImport(...args: unknown[]): number; rollback(): void } }).sql();
      sql.begin();
      // The worker and its session go away without any error reaching the transaction.
      postgresBackend.bridgeForTest()!.close();
      let error: unknown = null;
      try {
        sql.insertImport({ store: "critic", world: null }, "/x", null, 1, 2, "t");
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(PgStateWriteError);
      expect(error).toMatchObject({ outcome: "unknown" });
      sql.rollback();
      expect(run(`SELECT count(*) AS n FROM ${q("legacy_imports")}`)).toEqual([{ n: "0" }]);
    });
  });

  describe("an export that loses its transaction publishes nothing", () => {
    function seedStreams(): void {
      appendRecord("reflect_runs", { r: 1 });
      appendRecord("critic", { c: 1 });
      appendRecord("human", { h: 1 });
    }
    const targets = (): string[] => ["reflect_runs", "critic", "human"].map((s) => STREAMS[s as "critic"].legacyPath(null));
    const leftovers = (): string[] =>
      targets().flatMap((t) => (existsSync(dirname(t)) ? readdirSync(dirname(t)).filter((n) => n.includes(".export-")) : []));

    test("control: without a disconnect the export publishes every stream and migrate imports nothing twice", () => {
      seedStreams();
      const result = exportLegacy(false);
      expect(result.failures).toEqual([]);
      expect(targets().every((t) => existsSync(t))).toBe(true);
      migrateLegacy();
      expect(readRecords("critic", "strict").records).toEqual([{ c: 1 }]);
      expect(readRecords("reflect_runs", "strict").records).toEqual([{ r: 1 }]);
    });

    test("a session terminated after the first stream is staged: the export fails, no file is published, migrate duplicates nothing", () => {
      seedStreams();
      const pid = backendPid();
      const side = sideBackend();
      let killed = false;
      // Kill the session right before the second stream's read: the first
      // stream is staged and recorded inside the transaction by then.
      const sql = (postgresBackend.currentForTest as unknown as { sql(): { exportBodies(...args: unknown[]): unknown } }).sql();
      const exportBodies = sql.exportBodies.bind(sql);
      let reads = 0;
      sql.exportBodies = (...args: unknown[]) => {
        reads += 1;
        if (reads === 2) {
          killed = true;
          side.runForTest([{ text: `SELECT pg_terminate_backend(${pid})` }]);
        }
        return exportBodies(...args);
      };
      try {
        let error: unknown = null;
        try {
          exportLegacy(false);
        } catch (e) {
          error = e;
        }
        expect(killed).toBe(true);
        expect(error).toBeInstanceOf(StateWriteError);
        expect(targets().filter((t) => existsSync(t))).toEqual([]);
        expect(leftovers()).toEqual([]);
        expect(stateStatus().suspended).toBeNull();
        migrateLegacy();
        expect(readRecords("reflect_runs", "strict").records).toEqual([{ r: 1 }]);
        expect(readRecords("critic", "strict").records).toEqual([{ c: 1 }]);
        expect(readRecords("human", "strict").records).toEqual([{ h: 1 }]);
      } finally {
        sql.exportBodies = exportBodies;
        side.close();
      }
    });
  });

  describe("legacy_imports takes the writer lock on every insert (design 3.2 item 1)", () => {
    /** Hold the writer lock on one session and insert a legacy_imports row
     * on another: whether the insert waits for the lock. */
    async function insertWaits(): Promise<boolean> {
      const a = separateConnection();
      const b = separateConnection();
      try {
        const held = await a.reserve();
        await held.unsafe("BEGIN");
        await held.unsafe(`SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
        let done = false;
        const pending = b
          .unsafe(`INSERT INTO ${q("legacy_imports")} (store, original_path, state, started_at) VALUES ('critic', '/x', 'failed', 't') RETURNING id`)
          .execute()
          .then(() => {
            done = true;
          });
        const waiting = async (): Promise<boolean> =>
          [...(await admin().unsafe("SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND wait_event = 'advisory' AND query LIKE 'INSERT INTO %legacy_imports%'"))].length > 0;
        let waited = false;
        expect(await eventually(async () => done || (waited = await waiting()))).toBe(true);
        await held.unsafe("COMMIT");
        held.release();
        await pending;
        return waited;
      } finally {
        await a.close();
        await b.close();
      }
    }

    test("an insert waits while another session holds the lock", async () => {
      expect(await insertWaits()).toBe(true);
    });

    test("negative control: without the trigger the insert does not wait", async () => {
      await admin().unsafe(`DROP TRIGGER legacy_imports_writer_lock ON ${q("legacy_imports")}`);
      expect(await insertWaits()).toBe(false);
    });
  });
});
