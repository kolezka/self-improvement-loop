// The postgres backend beyond the shared contract (design Phase 3): id order
// under concurrent writers, awkward data, session hygiene, the three failure
// outcomes, readiness, connection release. Runs only with
// SIL_TEST_STATE_PG_DSN set (see test/pg/fixture.ts).

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError, paths, StateReadError, StateWriteError } from "@sil/core";
import {
  appendRecord,
  closeState,
  exportJsonl,
  readAliases,
  readDoc,
  readRecords,
  readReflectionIndex,
  readRowsAfter,
  replaceAliases,
  replaceStream,
  saveDoc,
  trimStream,
  updateReflectionIndex,
  usageCompactionCandidates,
  deleteRecordIds,
  type ReflectionIndexUpsert,
} from "../src/index.ts";
import { PgStateReadError, PgStateWriteError } from "../src/pg-backend.ts";
import { sqliteBackend } from "../src/sqlite-backend.ts";
import { PG_SCHEMA_VERSION, postgresBackend, stateBackend, writerLockKey } from "../src/testing.ts";
import { admin, dropSchema, eventually, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn, separateConnection, sessionOf, setBackendState } from "./pg/fixture.ts";

const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", PG_DSN_ENV] as const;

let tmp = "";
let schema = "";
const saved: Record<string, string | undefined> = {};

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

function writeConfig(yaml: string): void {
  mkdirSync(paths.configDir(), { recursive: true });
  // Through a rename, as saveConfig does, so the selection sees a new inode.
  const next = `${paths.configFile()}.next`;
  writeFileSync(next, yaml);
  renameSync(next, paths.configFile());
}

/** The pid of the backend's own server session, opening one if needed. */
const backendPid = (): number => Number(postgresBackend.runForTest([{ text: "SELECT pg_backend_pid() AS pid" }])[0]!.rows[0]!["pid"]);

const q = (table: string): string => `"${schema}".${table}`;

describe.skipIf(pgDsn === null)("postgres backend", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-"));
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    process.env[PG_DSN_ENV] = pgDsn!;
    schema = await freshSchema();
    writeConfig(pgConfigYaml(schema));
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
  });

  afterEach(async () => {
    try {
      closeState();
      postgresBackend.setTuningForTest(null);
      await dropSchema(schema);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  describe("id order (design 3.2 item 1)", () => {
    /** Two writers on their own connections: the first holds its insert
     * open, the second inserts and commits. A reader on the backend looks
     * while the first is still open, then again once both committed. What
     * it saw first must be a prefix of what it sees at the end, or the sync
     * exporter would skip the first row for good. */
    async function concurrentInserts(): Promise<{ early: number[]; late: number[]; first: number; second: number; secondWaited: boolean }> {
      const insert = `INSERT INTO ${q("log_records")} (stream, body, recorded_at) VALUES ('usage_events', '{}', 'now') RETURNING id`;
      const a = separateConnection();
      const b = separateConnection();
      try {
        const held = await a.reserve();
        await held.unsafe("BEGIN");
        const first = Number([...(await held.unsafe(insert))][0]!["id"]);
        // Bun.SQL sends a query only once it is awaited or executed.
        let done = false;
        const pending = b.unsafe(insert).execute().then((rows) => {
          done = true;
          return rows;
        });
        // The second insert has reached the server: it either committed or waits on the writer lock.
        const waiting = async (): Promise<boolean> =>
          [...(await admin().unsafe("SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND wait_event = 'advisory' AND query LIKE 'INSERT INTO %'"))].length > 0;
        let secondWaited = false;
        expect(await eventually(async () => done || (secondWaited = await waiting()))).toBe(true);
        const early = readRowsAfter("usage_events", 0, 100).map((r) => r.id);
        await held.unsafe("COMMIT");
        held.release();
        const second = Number([...(await pending)][0]!["id"]);
        const late = readRowsAfter("usage_events", 0, 100).map((r) => r.id);
        return { early, late, first, second, secondWaited };
      } finally {
        await a.close();
        await b.close();
      }
    }

    const isPrefix = (early: number[], late: number[]): boolean => early.every((id, i) => late[i] === id);

    test("a reader never sees a later id while an earlier insert is still open", async () => {
      const { early, late, first, second, secondWaited } = await concurrentInserts();
      expect(isPrefix(early, late)).toBe(true);
      expect(early).toEqual([]);
      expect(late).toEqual([first, second]);
      expect(second).toBeGreaterThan(first);
      // The second insert reached the server and waited, so the check above was not vacuous.
      expect(secondWaited).toBe(true);
    });

    test("negative control: without the writer lock trigger the reader sees the second id first", async () => {
      await admin().unsafe(`DROP TRIGGER log_records_writer_lock ON ${q("log_records")}`);
      const { early, late, first, second, secondWaited } = await concurrentInserts();
      expect(secondWaited).toBe(false);
      expect(late).toEqual([first, second]);
      expect(early).toEqual([second]);
      expect(isPrefix(early, late)).toBe(false);
    });

    test("every identity sequence hands out one id at a time", async () => {
      const rows = [...(await admin().unsafe("SELECT sequencename, cache_size FROM pg_sequences WHERE schemaname = $1 ORDER BY sequencename", [schema]))];
      expect(rows.map((r) => [r["sequencename"], Number(r["cache_size"])])).toEqual([
        ["legacy_imports_id_seq", 1],
        ["log_records_id_seq", 1],
        ["quarantine_id_seq", 1],
      ]);
    });
  });

  test("replaceStream without force sees rows committed while it waited for the lock, even under repeatable read", async () => {
    // A role, database or session may default to repeatable read; the write transaction must not inherit it.
    postgresBackend.runForTest([{ text: "SET default_transaction_isolation = 'repeatable read'" }]);
    expect(postgresBackend.runForTest([{ text: "SHOW default_transaction_isolation" }])[0]!.rows).toEqual([{ default_transaction_isolation: "repeatable read" }]);
    const holder = separateConnection();
    try {
      // The holder writes a host row under the writer lock and commits a second later, all server side.
      const held = holder
        .unsafe(
          `BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)});
           INSERT INTO ${q("log_records")} (stream, body, recorded_at) VALUES ('reflect_runs', '{"host":true}', 'now');
           SELECT pg_sleep(1); COMMIT`,
        )
        .execute();
      expect(await eventually(async () => [...(await admin().unsafe("SELECT 1 FROM pg_stat_activity WHERE wait_event = 'PgSleep'"))].length > 0)).toBe(true);
      const result = replaceStream("reflect_runs", '{"bundle":1}\n', "bundle", false);
      await held;
      expect(result).toEqual({ written: false, imported: 0, quarantined: 0 });
      expect(readRecords("reflect_runs", "strict").records).toEqual([{ host: true }]);
    } finally {
      await holder.close();
    }
  });

  test("deleteRecordIds and trimStream are all or nothing: a server error on a late row deletes nothing", async () => {
    await admin().unsafe(
      `INSERT INTO ${q("log_records")} (stream, body, recorded_at) SELECT 'hook_runs', '{"i":' || g || '}', 'now' FROM generate_series(1, 1500) g`,
    );
    await admin().unsafe(`CREATE FUNCTION "${schema}".refuse_late() RETURNS trigger LANGUAGE plpgsql AS $fn$
      BEGIN IF OLD.body = '{"i":1201}' THEN RAISE EXCEPTION 'late row refused'; END IF; RETURN OLD; END $fn$;
      CREATE TRIGGER refuse_late BEFORE DELETE ON ${q("log_records")} FOR EACH ROW EXECUTE FUNCTION "${schema}".refuse_late()`);
    const ids = readRowsAfter("hook_runs", 0, 10_000).map((r) => r.id);
    expect(ids).toHaveLength(1500);
    for (const op of [() => deleteRecordIds("hook_runs", ids), () => trimStream("hook_runs", null, 0)]) {
      const error = caught(op);
      expect(error).toBeInstanceOf(PgStateWriteError);
      expect((error as PgStateWriteError).outcome).toBe("rolled_back");
      expect(readRowsAfter("hook_runs", 0, 10_000)).toHaveLength(1500);
    }
  });

  describe("data that does not survive a naive mapping", () => {
    test("a \\u0000 escape, a lone surrogate and 1000 levels of nesting round trip", () => {
      let deep: unknown = "leaf";
      for (let i = 0; i < 1000; i++) deep = [deep];
      const records = [{ nul: "a\u0000b" }, { lone: "x\ud800y", low: "\udc00" }, { deep }];
      for (const r of records) appendRecord("critic", r);
      expect(readRecords("critic", "strict").records).toEqual(records);
      expect(exportJsonl("critic")).toContain("a\\u0000b");
      // A per-world stream keyed by a world with a lone surrogate finds its rows again.
      appendRecord("payload_samples", { tool: "Bash" }, "w\ud800");
      expect(readRecords("payload_samples", "strict", "w\ud800").records).toEqual([{ tool: "Bash" }]);
      // The same lines through a bundle replace.
      const jsonl = records.map((r) => JSON.stringify(r)).join("\n");
      expect(replaceStream("human", jsonl, "bundle", false)).toEqual({ written: true, imported: 3, quarantined: 0 });
      expect(readRecords("human", "strict").records).toEqual(records);
    });

    test("a ts, world, ref or kind with a NUL character is refused on append and quarantined on replace", () => {
      const error = caught(() => appendRecord("usage_events", { ref: "a\u0000b" }));
      expect(error).toBeInstanceOf(StateWriteError);
      expect((error as Error).message).toBe("the usage log cannot be written (ts, world, ref or kind holds a NUL character)");
      expect(replaceStream("usage_events", `${JSON.stringify({ ts: "t\u0000" })}\n{"ok":1}\n`, "bundle", false)).toEqual({ written: true, imported: 1, quarantined: 1 });
      expect(readRecords("usage_events", "counted")).toEqual({ records: [{ ok: 1 }], quarantined: 1 });
    });

    test("a quarantined line keeps a raw NUL byte", async () => {
      replaceStream("human", "bad\u0000line\n", "bundle", false);
      const rows = [...(await admin().unsafe(`SELECT raw FROM ${q("quarantine")}`))];
      expect(Buffer.from(rows[0]!["raw"] as Uint8Array).toString("utf8")).toBe("bad\u0000line");
    });

    test("a duplicated key: the body keeps both, readers and the ref column take the last (open question 8)", async () => {
      const dup = '{"ts":"2026-01-01T00:00:00Z","world":"alpha","ref":"skill:a","ref":"skill:b"}';
      const later = '{"ts":"2026-01-02T00:00:00Z","world":"alpha","ref":"skill:b"}';
      replaceStream("usage_events", `${dup}\n${later}\n`, "bundle", false);
      expect(exportJsonl("usage_events")).toBe(`${dup}\n${later}\n`);
      expect(readRecords("usage_events", "strict").records[0]).toEqual({ ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:b" });
      const refs = [...(await admin().unsafe(`SELECT ref FROM ${q("log_records")} ORDER BY id`))].map((r) => r["ref"]);
      expect(refs).toEqual(["skill:b", "skill:b"]);
      // Both rows are one (world, ref): the older one is a compaction candidate.
      const ids = readRowsAfter("usage_events", 0, 10).map((r) => r.id);
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!]);
    });

    test("text sorts by byte, as SQLite does, whatever the database collation", () => {
      const names = ["/r/b.md", "/r/B.md", "/r/a_b.md", "/r/a-b.md", "/r/a.b.md", "/r/Z.md", "/r/a.md", "/r/é.md", "/r/0.md"];
      const row = (path: string): ReflectionIndexUpsert => ({
        path, dirWorld: "alpha", id: path, world: "alpha", pattern: "p", sessionId: null, created: "c", createdAt: null, head: "{}", size: 1, mtimeMs: 0.1, ino: 1,
      });
      updateReflectionIndex("alpha", names.map(row), []);
      expect(readReflectionIndex("alpha").map((r) => r.path)).toEqual([...names].sort());
      replaceAliases("alpha", { "b-2": "x", a: "x", "a-b": "x", a1: "x", "0z": "x", ab: "x" });
      expect(Object.keys(readAliases("alpha", "strict"))).toEqual(["0z", "a", "a-b", "a1", "ab", "b-2"]);
    });

    test("ids above 2^31 come back exact; an id above 2^53 is refused, not rounded", async () => {
      await admin().unsafe(`SELECT setval(pg_get_serial_sequence('${q("log_records")}', 'id'), 2147483658)`);
      appendRecord("hook_runs", { n: 1 });
      const [row] = readRowsAfter("hook_runs", 2 ** 31, 10);
      expect(row!.id).toBe(2147483659);
      expect(readRowsAfter("hook_runs", 2147483659, 10)).toEqual([]);
      expect(deleteRecordIds("hook_runs", [2147483659])).toBe(1);
      await admin().unsafe(`SELECT setval(pg_get_serial_sequence('${q("log_records")}', 'id'), 9007199254740992)`);
      appendRecord("hook_runs", { n: 2 });
      const error = caught(() => readRowsAfter("hook_runs", 0, 10));
      expect(error).toBeInstanceOf(StateReadError);
      expect((error as Error).message).toBe("the hook runs log cannot be read (row id 9007199254740993 is not an integer below 2^53)");
    });
  });

  test("after every operation the session is idle, not idle in transaction", async () => {
    const pid = backendPid();
    const idle = async (): Promise<boolean> => (await sessionOf(pid))[0]?.state === "idle";
    const ops: [string, () => unknown][] = [
      ["append", () => appendRecord("critic", { a: 1 })],
      ["read", () => readRecords("critic", "strict")],
      ["replace", () => replaceStream("critic", '{"b":1}\nnope\n', "bundle", true)],
      ["replace refused", () => replaceStream("critic", '{"c":1}\n', "bundle", false)],
      ["save doc", () => saveDoc("worker_status", null, { s: 1 })],
      ["read doc", () => readDoc("worker_status", null, "strict")],
      ["aliases", () => replaceAliases("alpha", { a: "b" })],
      ["aliases chain", () => caught(() => replaceAliases("alpha", { a: "b", b: "c" }))],
      ["index", () => updateReflectionIndex("alpha", [{ path: "/p", dirWorld: "alpha", id: "i", world: "alpha", pattern: "p", sessionId: null, created: "c", createdAt: null, head: "{}", size: 1, mtimeMs: 1, ino: 1 }], [])],
      ["trim", () => trimStream("critic", null, 0)],
      ["server error", () => caught(() => postgresBackend.runForTest([{ text: "SELECT 1/0" }]))],
    ];
    for (const [name, op] of ops) {
      op();
      expect([name, await eventually(idle, 1000)]).toEqual([name, true]);
    }
    expect(backendPid()).toBe(pid);
    expect((await sessionOf(pid))[0]?.application_name).toBe("sil-state");
  });

  describe("failures keep their outcome apart (design 2.3)", () => {
    test("a lock timeout is busy, rolled back, and leaves the session idle", async () => {
      const holder = separateConnection();
      const held = await holder.reserve();
      try {
        await held.unsafe(`BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
        const pid = backendPid();
        for (const op of [() => appendRecord("critic", { a: 1 }), () => replaceAliases("alpha", { a: "b" })]) {
          const error = caught(op);
          expect(error).toBeInstanceOf(PgStateWriteError);
          expect(error).toBeInstanceOf(StateWriteError);
          expect({ outcome: (error as PgStateWriteError).outcome, busy: (error as PgStateWriteError).busy }).toEqual({ outcome: "rolled_back", busy: true });
          expect((error as Error).message).toEndWith("(busy: another writer held the lock past the lock timeout)");
          expect((await sessionOf(pid))[0]?.state).toBe("idle");
        }
      } finally {
        await held.unsafe("ROLLBACK");
        held.release();
        await holder.close();
      }
      appendRecord("critic", { a: 2 });
      expect(readRecords("critic", "strict").records).toEqual([{ a: 2 }]);
    });

    test("a dead worker is an unknown outcome for a write and a read error for a read; the next call respawns it", () => {
      postgresBackend.setTuningForTest({ callMs: 800 });
      appendRecord("critic", { a: 1 });
      postgresBackend.bridgeForTest()!.killWorkerForTest();
      const write = caught(() => appendRecord("critic", { a: 2 }));
      expect(write).toBeInstanceOf(PgStateWriteError);
      expect((write as PgStateWriteError).outcome).toBe("unknown");
      expect((write as Error).message).toBe("the critic feedback log cannot be written (outcome unknown: no reply from the postgres worker within 800 ms)");
      appendRecord("critic", { a: 3 });
      postgresBackend.bridgeForTest()!.killWorkerForTest();
      const read = caught(() => readRecords("critic", "strict"));
      expect(read).toBeInstanceOf(PgStateReadError);
      expect((read as PgStateReadError).outcome).toBe("unknown");
      expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }, { a: 3 }]);
    });

    test("a dropped connection: a write fails as unknown, a read is retried once on a fresh one", async () => {
      appendRecord("critic", { a: 1 });
      const first = backendPid();
      await admin().unsafe("SELECT pg_terminate_backend($1)", [first]);
      const write = caught(() => appendRecord("critic", { a: 2 }));
      expect(write).toBeInstanceOf(PgStateWriteError);
      expect((write as PgStateWriteError).outcome).toBe("unknown");
      expect((write as Error).message).toStartWith("the critic feedback log cannot be written (outcome unknown, postgres connection lost: ");
      appendRecord("critic", { a: 3 });
      const second = backendPid();
      expect(second).not.toBe(first);
      await admin().unsafe("SELECT pg_terminate_backend($1)", [second]);
      expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }, { a: 3 }]);
      expect(backendPid()).not.toBe(second);
    });

    test("no message carries the DSN or its password, even when the server echoes it", () => {
      const password = new URL(pgDsn!).password;
      expect(password.length).toBeGreaterThan(0);
      // The database name repeats the password, and the server's refusal names the database.
      const url = new URL(pgDsn!);
      url.pathname = `/${password}`;
      process.env[PG_DSN_ENV] = url.toString();
      writeConfig(pgConfigYaml(schema) + "# echo\n");
      for (const op of [() => readRecords("critic", "strict"), () => appendRecord("critic", { a: 1 })]) {
        const error = caught(op) as Error;
        expect(error).toBeInstanceOf(Error);
        expect(error.message).not.toContain(password);
        expect(error.message).not.toContain(url.toString());
        expect(error.message).toContain("cannot connect to postgres");
        expect(error.message).toContain("<redacted>");
      }
    });
  });

  test.each(["password", "Password", "PASSWORD", "%50assword"])("a password in the query string under the key %s is scrubbed too", (key) => {
    const url = new URL(pgDsn!);
    const password = url.password;
    // The database name repeats the password, so a server that gets that far echoes it.
    const dsn = `postgres://${url.username}@${url.host}/${password}?sslmode=disable&${key}=${password}`;
    process.env[PG_DSN_ENV] = dsn;
    writeConfig(pgConfigYaml(schema) + `# query password ${key}\n`);
    for (const op of [() => readRecords("critic", "strict"), () => appendRecord("critic", { a: 1 })]) {
      const error = caught(op) as Error;
      expect(error).toBeInstanceOf(Error);
      expect(error.message).not.toContain(password);
      expect(error.message).not.toContain(dsn);
      // Bun 1.4.4 sends the query password and reaches the database check; 1.4.2 fails authentication first.
      if (error.message.includes("does not exist")) expect(error.message).toContain("<redacted>");
    }
  });

  test("a query password with an invalid UTF-8 escape is scrubbed in the decoded form the server echoes", async () => {
    // Bun decodes %FF in a query value to U+FFFD; the role's password is that decoded form.
    const role = `sil_t_ff_${process.pid}`;
    const tail = `k7q9${Date.now().toString(36)}`;
    const decoded = `\uFFFD${tail}`;
    await admin().unsafe(`DROP ROLE IF EXISTS ${role}; CREATE ROLE ${role} LOGIN PASSWORD '${decoded}'`);
    try {
      const url = new URL(pgDsn!);
      // The database name is the same decoded string, so a server that authenticates echoes it.
      const dsn = `postgres://${role}@${url.host}/${encodeURIComponent(decoded)}?sslmode=disable&Password=%FF${tail}`;
      process.env[PG_DSN_ENV] = dsn;
      writeConfig(pgConfigYaml(schema) + "# ff password\n");
      for (const op of [() => readRecords("critic", "strict"), () => appendRecord("critic", { a: 1 })]) {
        const error = caught(op) as Error;
        expect(error).toBeInstanceOf(Error);
        expect(error.message).not.toContain(decoded);
        expect(error.message).not.toContain(`%FF${tail}`);
        // Bun 1.4.4 sends the query password and reaches the database check; 1.4.2 fails authentication first.
        if (error.message.includes("does not exist")) expect(error.message).toContain("<redacted>");
      }
    } finally {
      closeState();
      await admin().unsafe(`DROP ROLE IF EXISTS ${role}`);
    }
  });

  test("a TCP DSN without sslmode still asks for verified TLS, and never falls back to plaintext", () => {
    // The test server has no TLS. Verify-by-default must refuse it, not send credentials in the clear.
    const url = new URL(pgDsn!);
    url.searchParams.delete("sslmode");
    process.env[PG_DSN_ENV] = url.toString();
    writeConfig(pgConfigYaml(schema) + "# tcp without sslmode\n");
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(postgresBackend.driverOptionsForTest()).toEqual({ tls: { rejectUnauthorized: true }, socketPath: null });
    const error = caught(() => readRecords("critic", "strict"));
    expect(error).toBeInstanceOf(PgStateReadError);
    expect((error as PgStateReadError).outcome).toBe("not_sent");
    expect((error as Error).message).toContain("cannot connect to postgres");
  });

  describe("readiness (design 3.5)", () => {
    test("a schema whose backend_state is not ready refuses every handle, and nothing is written", async () => {
      for (const state of [null, "backfilling", "draining"]) {
        closeState();
        const other = await freshSchema(state);
        try {
          writeConfig(pgConfigYaml(other));
          const read = caught(() => readRecords("critic", "strict"));
          expect(read).toBeInstanceOf(PgStateReadError);
          expect((read as PgStateReadError).outcome).toBe("not_sent");
          expect((read as Error).message).toStartWith("the critic feedback log cannot be read (postgres loop state is not ready: backend_state is ");
          const write = caught(() => appendRecord("critic", { a: 1 }));
          expect(write).toBeInstanceOf(PgStateWriteError);
          expect((write as PgStateWriteError).outcome).toBe("not_sent");
          expect(Number([...(await admin().unsafe(`SELECT count(*) AS n FROM "${other}".log_records`))][0]!["n"])).toBe(0);
          // Readied by Phase 5's command, the next handle works.
          await setBackendState(other, "ready");
          appendRecord("critic", { a: 1 });
          expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }]);
        } finally {
          closeState();
          await dropSchema(other);
        }
      }
    });

    test("a refusal throws from tolerant reads too, never an empty result", async () => {
      await setBackendState(schema, "draining");
      const ops: [string, () => unknown][] = [
        ["stream", () => readRecords("critic", "tolerant")],
        ["per-world stream", () => readRecords("payload_samples", "tolerant", "alpha")],
        ["document", () => readDoc("worker_status", null, "tolerant")],
        ["aliases", () => readAliases("alpha", "tolerant")],
      ];
      for (const [name, op] of ops) {
        const error = caught(op);
        expect([name, error instanceof PgStateReadError]).toEqual([name, true]);
        expect((error as Error).message).toContain("postgres loop state is not ready: backend_state is \"draining\"");
      }
    });

    test("a malformed or newer schema_version is a refusal in every read mode, never a ladder run or empty state", async () => {
      await admin().unsafe(`INSERT INTO ${q("log_records")} (stream, body, recorded_at) VALUES ('critic', '{"known":1}', 'now')`);
      const setVersion = async (value: string): Promise<void> => {
        closeState();
        await admin().unsafe(`UPDATE ${q("meta")} SET value = $1 WHERE key = 'schema_version'`, [value]);
      };
      const future = String(PG_SCHEMA_VERSION + 1);
      for (const [value, reason] of [
        ["", 'schema_version "" is not a version'],
        ["-1", 'schema_version "-1" is not a version'],
        ["abc", 'schema_version "abc" is not a version'],
        ["0", 'schema_version "0" is not a version'],
        [future, `schema_version ${future} is newer than this build (${PG_SCHEMA_VERSION})`],
      ] as const) {
        await setVersion(value);
        for (const mode of ["strict", "tolerant"] as const) {
          const error = caught(() => readRecords("critic", mode));
          expect([value, mode, error instanceof PgStateReadError && error.refused]).toEqual([value, mode, true]);
          expect((error as Error).message).toBe(`the critic feedback log cannot be read (postgres loop state is not ready: ${reason})`);
        }
        // Nothing was laddered over the existing tables.
        expect([...(await admin().unsafe(`SELECT value FROM ${q("meta")} WHERE key = 'schema_version'`))][0]!["value"]).toBe(value);
        // Positive control on the same fixture: the known version reads the known row.
        await setVersion(String(PG_SCHEMA_VERSION));
        expect(readRecords("critic", "strict").records).toEqual([{ known: 1 }]);
      }
    });

    test("a schema with no loop state at all is refused without creating anything", async () => {
      const name = `sil_t_empty_${process.pid}`;
      await admin().unsafe(`DROP SCHEMA IF EXISTS "${name}" CASCADE; CREATE SCHEMA "${name}"`);
      try {
        writeConfig(pgConfigYaml(name));
        const error = caught(() => appendRecord("critic", { a: 1 }));
        expect((error as Error).message).toBe(`the critic feedback log cannot be written (postgres loop state is not ready: schema ${name} holds no loop state)`);
        expect([...(await admin().unsafe("SELECT count(*) AS n FROM pg_tables WHERE schemaname = $1", [name]))][0]!["n"]).toBe("0");
      } finally {
        await dropSchema(name);
      }
    });
  });

  describe("connection release (design 2.3)", () => {
    test("switching config.yaml away from postgres closes the backend and ends its session", async () => {
      appendRecord("critic", { a: 1 });
      const pid = backendPid();
      expect(await sessionOf(pid)).toHaveLength(1);
      writeConfig("state:\n  backend: sqlite\n");
      expect(readRecords("critic", "strict").records).toEqual([]);
      expect(stateBackend()).toBe(sqliteBackend);
      expect(postgresBackend.bridgeForTest()).toBeNull();
      expect(await eventually(async () => (await sessionOf(pid)).length === 0)).toBe(true);
      expect(existsSync(paths.loopStateDb())).toBe(true);
    });

    test("a config.yaml that stops parsing closes the postgres backend and ends its session", async () => {
      appendRecord("critic", { a: 1 });
      const pid = backendPid();
      writeConfig("state: [unclosed\n");
      expect(caught(() => readRecords("critic", "strict"))).toBeInstanceOf(ConfigError);
      expect(postgresBackend.bridgeForTest()).toBeNull();
      expect(await eventually(async () => (await sessionOf(pid)).length === 0)).toBe(true);
    });

    test("the reservation is released after the idle timeout and taken again on the next call", async () => {
      postgresBackend.setTuningForTest({ idleReleaseMs: 300 });
      appendRecord("critic", { a: 1 });
      const pid = backendPid();
      expect(await sessionOf(pid)).toHaveLength(1);
      expect(await eventually(async () => (await sessionOf(pid)).length === 0, 3000)).toBe(true);
      // The worker lives on; only the server session went.
      expect(postgresBackend.bridgeForTest()?.running).toBe(true);
      expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }]);
      expect(backendPid()).not.toBe(pid);
    });

    test("without the idle timeout passing, the same session serves every call", async () => {
      appendRecord("critic", { a: 1 });
      const pid = backendPid();
      await Bun.sleep(300);
      readRecords("critic", "strict");
      expect(backendPid()).toBe(pid);
    });
  });
});
