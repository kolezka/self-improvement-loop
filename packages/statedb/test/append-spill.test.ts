// appendRecordOrSpill (design 2.5): a record goes to its stream's spill file
// only when postgres was out of reach before the insert was sent. An unknown
// outcome is never spilled, a failed spill write throws, and SQLite never
// spills. The cases that reach a real server run only with
// SIL_TEST_STATE_PG_DSN set; the refused ones need no server.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, mkdirSync, statSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { paths, StateReadError, StateWriteError } from "@sil/core";
import { appendRecord, appendRecordOrSpill, closeState, readRecords, setImportIoForTest, STREAMS } from "../src/index.ts";
import { PgStateWriteError } from "../src/pg-backend.ts";
import { postgresBackend } from "../src/testing.ts";
import { admin, dropSchema, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn } from "./pg/fixture.ts";

const DSN_ENV = "SIL_TEST_STATE_DSN_SPILL";
// Nothing listens on port 1, so a connect is refused at once.
const REFUSED_DSN = "postgres://sil_state:hunter2@127.0.0.1:1/sil?sslmode=disable";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", DSN_ENV, PG_DSN_ENV] as const;

let tmp = "";
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-append-spill-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
  process.env["SIL_STATE_DIR"] = join(tmp, "state");
  process.env["SIL_DATA_DIR"] = join(tmp, "data");
  delete process.env[DSN_ENV];
});

afterEach(() => {
  try {
    closeState();
    postgresBackend.setTuningForTest(null);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

function writeConfig(yaml: string): void {
  mkdirSync(paths.configDir(), { recursive: true });
  const next = `${paths.configFile()}.next`;
  writeFileSync(next, yaml);
  renameSync(next, paths.configFile());
}

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

const openSpill = (stream: "usage_events" | "openclaw_rule_deliveries" | "payload_samples", world: string | null = null): string =>
  join(`${STREAMS[stream].legacyPath(world)}.spill`, "current.jsonl");
const spilled = (path: string): unknown[] => (existsSync(path) ? readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
const stateFiles = (): string[] => (existsSync(paths.stateDir()) ? readdirSync(paths.stateDir()).filter((n) => n.startsWith("loop-state.sqlite")) : []);

describe("postgres out of reach before the insert", () => {
  beforeEach(() => {
    writeConfig(`state:\n  backend: postgres\n  dsn_env: ${DSN_ENV}\n`);
    process.env[DSN_ENV] = REFUSED_DSN;
  });

  test("a refused connect spills the record and reports it; no SQLite file appears", () => {
    const usage = { ts: "2026-12-13T00:00:00Z", world: "default", kind: "skill", ref: "skill:x" };
    expect(appendRecordOrSpill("usage_events", usage)).toBe("spilled");
    const delivery = { world: "default", session_id: "s", ts: "2026-12-13T00:00:00Z", revisions: ["r1"] };
    expect(appendRecordOrSpill("openclaw_rule_deliveries", delivery)).toBe("spilled");
    expect(spilled(openSpill("usage_events"))).toEqual([usage]);
    expect(spilled(openSpill("openclaw_rule_deliveries"))).toEqual([delivery]);
    expect(stateFiles()).toEqual([]);
  });

  test("a per-world stream spills into that world's spill file", () => {
    expect(appendRecordOrSpill("payload_samples", { tool: "Bash" }, "alpha")).toBe("spilled");
    expect(spilled(openSpill("payload_samples", "alpha"))).toEqual([{ tool: "Bash" }]);
  });

  test("plain appendRecord still throws: only the opt-in spills", () => {
    const error = caught(() => appendRecord("usage_events", { a: 1 }));
    expect(error).toBeInstanceOf(PgStateWriteError);
    expect(error).toMatchObject({ outcome: "not_sent", unreachable: true });
    expect(existsSync(openSpill("usage_events"))).toBe(false);
  });

  test("a spill file that cannot be written throws StateWriteError and nothing is kept", () => {
    // A spill dir the process cannot write to: nothing is pending, the append fails.
    const dir = `${STREAMS.usage_events.legacyPath(null)}.spill`;
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o555);
    try {
      const error = caught(() => appendRecordOrSpill("usage_events", { a: 1 }));
      expect(error).toBeInstanceOf(StateWriteError);
      expect((error as Error).message).toBe("the usage log cannot be written (postgres is out of reach and the spill file cannot be written)");
      expect(readdirSync(dir)).toEqual([]);
    } finally {
      chmodSync(dir, 0o755);
    }
  });

  test("a record that is not valid is refused, never spilled", () => {
    const error = caught(() => appendRecordOrSpill("payload_samples", { tool: "Bash" }));
    expect(error).toBeInstanceOf(StateWriteError);
    expect(error).not.toBeInstanceOf(PgStateWriteError);
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    expect(caught(() => appendRecordOrSpill("usage_events", cyclic))).toBeInstanceOf(StateWriteError);
    expect(existsSync(openSpill("usage_events"))).toBe(false);
  });
});

test("SQLite never spills: a busy database throws as appendRecord does", () => {
  writeConfig("state:\n  backend: sqlite\n");
  appendRecord("usage_events", { a: 1 });
  const locker = new Database(paths.loopStateDb(), { readwrite: true, create: false });
  try {
    locker.run("BEGIN IMMEDIATE");
    const error = caught(() => appendRecordOrSpill("usage_events", { a: 2 }));
    expect(error).toBeInstanceOf(StateWriteError);
  } finally {
    locker.run("ROLLBACK");
    locker.close();
  }
  expect(existsSync(openSpill("usage_events"))).toBe(false);
  expect(readRecords("usage_events", "strict").records).toEqual([{ a: 1 }]);
});

describe.skipIf(pgDsn === null)("postgres reached", () => {
  let schema = "";

  beforeEach(async () => {
    process.env[PG_DSN_ENV] = pgDsn!;
    schema = await freshSchema();
    writeConfig(pgConfigYaml(schema));
  });

  afterEach(async () => {
    closeState();
    await dropSchema(schema);
  });

  const backendPid = (): number => Number(postgresBackend.runForTest([{ text: "SELECT pg_backend_pid() AS pid" }])[0]!.rows[0]!["pid"]);

  test("a reachable database takes the row and nothing spills", () => {
    expect(appendRecordOrSpill("usage_events", { a: 1 })).toBe("db");
    expect(readRecords("usage_events", "strict").records).toEqual([{ a: 1 }]);
    expect(existsSync(openSpill("usage_events"))).toBe(false);
  });

  test("an unknown outcome (connection lost after the insert was sent) throws and never spills", async () => {
    appendRecordOrSpill("usage_events", { a: 1 });
    await admin().unsafe("SELECT pg_terminate_backend($1)", [backendPid()]);
    const error = caught(() => appendRecordOrSpill("usage_events", { a: 2 }));
    expect(error).toBeInstanceOf(PgStateWriteError);
    expect(error).toMatchObject({ outcome: "unknown" });
    expect(existsSync(openSpill("usage_events"))).toBe(false);
  });

  test("a bridge timeout is an unknown outcome too: it throws and never spills", () => {
    postgresBackend.setTuningForTest({ callMs: 800 });
    appendRecordOrSpill("usage_events", { a: 1 });
    postgresBackend.bridgeForTest()!.killWorkerForTest();
    const error = caught(() => appendRecordOrSpill("usage_events", { a: 2 }));
    expect(error).toMatchObject({ outcome: "unknown" });
    expect(existsSync(openSpill("usage_events"))).toBe(false);
  });

  test("a schema that refuses the handle is out of reach before any insert: the record spills", async () => {
    closeState();
    const other = await freshSchema("backfilling");
    try {
      writeConfig(pgConfigYaml(other));
      expect(appendRecordOrSpill("usage_events", { a: 1 })).toBe("spilled");
      expect(spilled(openSpill("usage_events"))).toEqual([{ a: 1 }]);
      expect(Number([...(await admin().unsafe(`SELECT count(*) AS n FROM "${other}".log_records`))][0]!["n"])).toBe(0);
    } finally {
      closeState();
      await dropSchema(other);
    }
  });

  test("a session the server ends for idling in a transaction is lost: the append was never sent, so it spills", () => {
    expect(appendRecordOrSpill("usage_events", { a: 0 })).toBe("db");
    // The server's own limit, shortened on this session: a claim read paused
    // past it ends the session with SQLSTATE 25P03.
    postgresBackend.runForTest([{ text: "SET idle_in_transaction_session_timeout = '150ms'" }]);
    const p = STREAMS.usage_events.legacyPath(null);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, '{"n":1}\n');
    setImportIoForTest({
      stat: (path) => statSync(path),
      rename: (from, to) => renameSync(from, to),
      readFile: (path) => {
        if (path.endsWith(".importing")) Bun.sleepSync(600);
        return readFileSync(path);
      },
    });
    try {
      expect(appendRecordOrSpill("usage_events", { a: 1 })).toBe("spilled");
    } finally {
      setImportIoForTest(null);
    }
    expect(spilled(openSpill("usage_events"))).toEqual([{ a: 1 }]);
    // The next access, on a fresh session, imports the legacy file and the spill.
    expect(readRecords("usage_events", "strict").records).toEqual([{ a: 0 }, { n: 1 }, { a: 1 }]);
  });

  test("an import that fails on a reachable database is not a reason to spill", () => {
    const p = STREAMS.usage_events.legacyPath(null);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, '{"n":1}\n');
    expect(readRecords("usage_events", "strict").records).toEqual([{ n: 1 }]);
    // The backup renamed back to the claim, with other bytes under the same inode.
    const backup = readdirSync(dirname(p)).find((n) => n.startsWith("events.jsonl.imported-"))!;
    renameSync(join(dirname(p), backup), `${p}.importing`);
    writeFileSync(`${p}.importing`, '{"n":9}\n{"n":8}\n');
    const error = caught(() => appendRecordOrSpill("usage_events", { a: 1 }));
    expect(error).toBeInstanceOf(StateWriteError);
    expect((error as Error).message).toBe("the usage log cannot be imported (claimed file changed after import)");
    expect(error).toMatchObject({ outcome: "not_sent", unreachable: false });
    expect(existsSync(openSpill("usage_events"))).toBe(false);
    expect(caught(() => readRecords("usage_events", "strict"))).toBeInstanceOf(StateReadError);
  });
});
