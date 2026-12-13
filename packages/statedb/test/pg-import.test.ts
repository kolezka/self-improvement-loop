// The postgres import beyond the shared contract (design Phase 4): the data
// error class quarantines a line as the constraint class does, a NUL
// character in a derived column is quarantined before it reaches the
// server, and legacy_imports takes the writer lock on every insert, as
// log_records does. Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { paths } from "@sil/core";
import { closeState, readRecords, STREAMS } from "../src/index.ts";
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
