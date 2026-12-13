// sil state migrate-backend (design 3.3 to 3.5, Phase 5): a round trip on a
// fixture with the awkward rows, the verifier's negative control, the fence
// against a writer, a kill mid copy and its resume, repeated runs, the guard
// on a migrated SQLite file and the quiesce refusal. Each test gets its own
// postgres schema in a database of its own, so the session check of the
// reverse direction sees no other test's sessions. Runs only with
// SIL_TEST_STATE_PG_DSN set.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { paths, StateWriteError } from "@sil/core";
import {
  appendRecord,
  closeState,
  deleteRecordIds,
  readAliases,
  readDoc,
  readRecords,
  readReflectionIndex,
  readRowsAfter,
  replaceAliases,
  replaceStream,
  saveDoc,
  STREAMS,
  updateReflectionIndex,
} from "../src/index.ts";
import { closeHookDb, hookWrite } from "../src/hook.ts";
import { journalPath, MigrateError, migrateBackend, type MigrateResult } from "../src/migrate-backend.ts";
import { PostgresBackend } from "../src/pg-backend.ts";
import { openState } from "../src/testing.ts";
import { admin, pgDsn } from "./pg/fixture.ts";

const DSN_ENV = "SIL_P5_STATE_DSN";
const CHILD = join(import.meta.dir, "fixtures", "migrate-child.ts");
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", DSN_ENV] as const;

let database = "";
let dsn = "";
let tmp = "";
let schema = "";
let counter = 0;
const saved: Record<string, string | undefined> = {};

const q = (table: string): string => `"${schema}".${table}`;
const pgRows = async (text: string, params: unknown[] = []): Promise<Record<string, unknown>[]> => [
  ...(await (await dbAdmin()).unsafe(text, params)),
];

let dbAdminSql: InstanceType<typeof Bun.SQL> | null = null;
/** A pool on the test's own database. */
async function dbAdmin(): Promise<InstanceType<typeof Bun.SQL>> {
  dbAdminSql ??= new Bun.SQL({ url: dsn, max: 2, tls: false });
  return dbAdminSql;
}

function writeConfig(backend: "sqlite" | "postgres"): void {
  mkdirSync(paths.configDir(), { recursive: true });
  const next = `${paths.configFile()}.next`;
  writeFileSync(next, `state:\n  backend: ${backend}\n  dsn_env: ${DSN_ENV}\n  schema: ${schema}\n`);
  renameSync(next, paths.configFile());
}

const configBackend = (): string => /backend: (\w+)/.exec(readFileSync(paths.configFile(), "utf8"))![1]!;

/** Environment for a child process: the tmp dirs and the DSN, nothing else of ours. */
const childEnv = (): Record<string, string> => ({
  PATH: process.env["PATH"] ?? "",
  HOME: join(tmp, "home"),
  SIL_CONFIG_DIR: process.env["SIL_CONFIG_DIR"]!,
  SIL_STATE_DIR: process.env["SIL_STATE_DIR"]!,
  SIL_DATA_DIR: process.env["SIL_DATA_DIR"]!,
  [DSN_ENV]: dsn,
});

function child(...args: string[]): { code: number | null; signal: string | null; out: string; err: string } {
  const p = Bun.spawnSync(["bun", "run", CHILD, ...args], { env: childEnv(), cwd: tmp, stdout: "pipe", stderr: "pipe" });
  return { code: p.exitCode, signal: p.signalCode ?? null, out: p.stdout.toString(), err: p.stderr.toString() };
}

const USAGE_ROWS = 2500;

/** The awkward fixture: a legacy import with a quarantined line holding a NUL
 * byte, more rows than two copy batches, a duplicated key, a \u0000 escape, a
 * lone surrogate escape, deep nesting, worlds whose byte order differs from
 * case-folded order, documents, aliases, a reflections index row with an
 * inode above 2^53, a superseded import, and a deleted newest row so
 * sqlite_sequence is above max(id). */
function seed(): void {
  const critic = STREAMS.critic.legacyPath(null);
  mkdirSync(dirname(critic), { recursive: true });
  writeFileSync(critic, '{"n":1,"ts":"2026-01-01T00:00:00Z"}\n{"bad\u0000line\n{"n":2}\n');
  const usage: string[] = [];
  for (let i = 0; i < USAGE_ROWS; i++) usage.push(JSON.stringify({ ts: `2026-02-01T00:00:${String(i % 60).padStart(2, "0")}Z`, ref: `skill-${i % 7}`, kind: i % 3 === 0 ? "hook_run" : "fire", i }));
  usage.push('{"ref":"first","ref":"last","kind":"k"}');
  usage.push('{"ts":"2026-03-01T00:00:00Z","note":"nul \\u0000 escape","lone":"\\ud800"}');
  usage.push(`{"deep":${"[".repeat(500)}1${"]".repeat(500)}}`);
  expect(replaceStream("usage_events", `${usage.join("\n")}\n`, "fixture", true).written).toBe(true);
  appendRecord("human", { verdict: "keep", world: "default" });
  for (const world of ["default", "Zeta", "alpha", "éclair"]) appendRecord("payload_samples", { world, sample: world }, world);
  saveDoc("queue_cleared", null, { default: "2026-10-01T00:00:00.000Z" });
  saveDoc("refine_attempts", "default", { "skill-a": 2 });
  replaceAliases("default", { "old-name": "new-name", "other-old": "new-name" });
  updateReflectionIndex(
    "default",
    [
      {
        path: "/r/default/a.md",
        dirWorld: "default",
        id: "r1",
        world: "default",
        pattern: "p",
        sessionId: null,
        created: "2026-01-01",
        createdAt: null,
        head: '{"id":"r1","tags":["x"]}',
        size: 10,
        mtimeMs: 1734000000123.5,
        ino: 2 ** 53 + 2,
      },
    ],
    [],
  );
  const db = openState();
  const now = "2026-01-01T00:00:00.000Z";
  db.run("INSERT INTO legacy_imports (store, original_path, state, started_at) VALUES ('proposal_events', '/old/a', 'verified', ?)", [now]);
  const older = Number((db.query("SELECT max(id) AS id FROM legacy_imports").get() as { id: number }).id);
  db.run("INSERT INTO legacy_imports (store, original_path, state, started_at) VALUES ('proposal_events', '/old/b', 'verified', ?)", [now]);
  db.run("UPDATE legacy_imports SET superseded_by = ? WHERE id = ?", [older + 1, older]);
  // The newest row overall goes, so sqlite_sequence ends above max(id).
  appendRecord("human", { verdict: "gone" });
  const newest = readRowsAfter("human", 0, 100).at(-1)!.id;
  expect(deleteRecordIds("human", [newest])).toBe(1);
}

/** Everything the public readers return, on whatever backend config.yaml selects. */
function readAll(): unknown {
  const out: Record<string, unknown> = {};
  for (const stream of Object.keys(STREAMS) as (keyof typeof STREAMS)[]) {
    if (STREAMS[stream].perWorld) {
      for (const world of ["default", "Zeta", "alpha", "éclair"]) out[`${stream}/${world}`] = readRecords(stream, "counted", world);
    } else out[stream] = readRecords(stream, "counted");
  }
  out["queue_cleared"] = readDoc("queue_cleared", null, "strict");
  out["refine_attempts"] = readDoc("refine_attempts", "default", "strict");
  out["aliases"] = readAliases("default", "strict");
  out["reflection_index"] = readReflectionIndex("default");
  return out;
}

const sqliteSeq = (path: string): Record<string, number> => {
  const db = new Database(path, { readwrite: true, create: false });
  try {
    return Object.fromEntries((db.query("SELECT name, seq FROM sqlite_sequence ORDER BY name").all() as { name: string; seq: number }[]).map((r) => [r.name, r.seq]));
  } finally {
    db.close();
  }
};

const migratedFile = (): string => {
  const name = readdirSync(paths.stateDir()).find((n) => n.startsWith("loop-state.sqlite.migrated-"));
  if (name === undefined) throw new Error("no .migrated file");
  return join(paths.stateDir(), name);
};

async function caught(p: Promise<unknown>): Promise<Error> {
  try {
    await p;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a rejection");
}

const pgState = async (): Promise<string | null> => {
  const rows = await pgRows(`SELECT value FROM ${q("meta")} WHERE key = 'backend_state'`).catch(() => []);
  return (rows[0]?.["value"] as string | undefined) ?? null;
};

describe.skipIf(pgDsn === null)("sil state migrate-backend", () => {
  beforeAll(async () => {
    database = `sil_p5_${process.pid}_${Date.now().toString(36)}`;
    await admin().unsafe(`CREATE DATABASE "${database}"`);
    const url = new URL(pgDsn!);
    url.pathname = `/${database}`;
    dsn = url.toString();
  });

  afterAll(async () => {
    await dbAdminSql?.close();
    dbAdminSql = null;
    await admin().unsafe(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  });

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), "sil-migrate-backend-")));
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    process.env[DSN_ENV] = dsn;
    schema = `sil_m_${counter++}`;
    writeConfig("sqlite");
  });

  afterEach(async () => {
    try {
      closeState();
      await pgRows(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("SQLite to postgres to SQLite keeps every row, id and sequence: identical digests both ways", async () => {
    seed();
    const before = readAll();
    const dbPath = paths.loopStateDb();
    const seqBefore = Object.fromEntries(
      (openState().query("SELECT name, seq FROM sqlite_sequence ORDER BY name").all() as { name: string; seq: number }[]).map((r) => [r.name, r.seq]),
    );
    closeState();

    const forward = await migrateBackend({ to: "postgres" });
    expect([forward.outcome, forward.parity?.ok, forward.parity?.mismatches]).toEqual(["migrated", true, []]);
    expect(forward.parity!.source).toEqual(forward.parity!.target);
    expect(forward.parity!.source["log_records"]!.rows).toBe(USAGE_ROWS + 3 + 2 + 1 + 4);
    expect(forward.parity!.readers).toBeGreaterThan(10);
    expect(forward.parity!.positiveControls).toBeGreaterThan(0);
    expect(configBackend()).toBe("postgres");
    expect(await pgState()).toBe("ready");
    // The guard directory took the file's place; the sealed file is 0400.
    expect(statSync(dbPath).isDirectory()).toBe(true);
    expect(statSync(migratedFile()).mode & 0o777).toBe(0o400);
    expect(JSON.parse(readFileSync(paths.hookSnapshotFile(), "utf8")).state_backend).toBe("postgres");
    // Postgres hands out the id after sqlite_sequence, not after max(id).
    const next = await pgRows(`SELECT nextval(pg_get_serial_sequence('${q("log_records")}', 'id'))::text AS id`);
    expect(BigInt(next[0]!["id"] as string)).toBe(BigInt(seqBefore["log_records"]!) + 1n);
    await pgRows(`SELECT setval(pg_get_serial_sequence('${q("log_records")}', 'id'), ${seqBefore["log_records"]!}, true)`);

    // The public readers on postgres return what they returned on SQLite.
    expect(readAll()).toEqual(before);
    closeState();

    const reverse = await migrateBackend({ to: "sqlite" });
    expect([reverse.outcome, reverse.parity?.ok, reverse.parity?.mismatches]).toEqual(["migrated", true, []]);
    // Identical digests: the original file, postgres, and the file copied back.
    expect(reverse.parity!.source).toEqual(forward.parity!.source);
    expect(reverse.parity!.target).toEqual(forward.parity!.source);
    expect(configBackend()).toBe("sqlite");
    expect(await pgState()).toBe("draining");
    expect(statSync(dbPath).isFile()).toBe(true);
    expect(sqliteSeq(dbPath)).toEqual(seqBefore);
    expect(readAll()).toEqual(before);
    // The test server runs without TLS (sslmode=disable), and the result and report say so.
    expect([forward.tls, reverse.tls]).toEqual(["off", "off"]);
    // The reports hold counts and digests, never a row or the DSN.
    for (const path of [forward.reportPath!, reverse.reportPath!]) {
      const text = readFileSync(path, "utf8");
      expect(JSON.parse(text).tls).toBe("off");
      expect(text).not.toContain("skill-");
      expect(text).not.toContain(dsn);
      expect(statSync(path).mode & 0o777).toBe(0o600);
    }
  }, 60_000);

  test("verifier negative control: one changed byte in postgres fails parity, nothing switches", async () => {
    seed();
    closeState();
    const error = await caught(
      migrateBackend({
        to: "postgres",
        faultForTest: async (step) => {
          // A middle row, in a column no reader returns: only the table digest can see it.
          if (step === "parity") await pgRows(`UPDATE ${q("log_records")} SET recorded_at = recorded_at || 'x' WHERE id = (SELECT id FROM ${q("log_records")} ORDER BY id OFFSET 100 LIMIT 1)`);
        },
      }),
    );
    expect(error).toBeInstanceOf(MigrateError);
    expect(error.message).toStartWith("parity failed, nothing was switched: log_records: sha256 (report: ");
    expect(configBackend()).toBe("sqlite");
    expect(await pgState()).toBe("backfilling");
    expect(statSync(paths.loopStateDb()).isFile()).toBe(true);
    expect(JSON.parse(readFileSync(journalPath(), "utf8")).status).toBe("failed");
    // SQLite is writable, and a plain run afterwards succeeds (positive control).
    appendRecord("critic", { after: "failure" });
    closeState();
    const again = await migrateBackend({ to: "postgres" });
    expect([again.outcome, again.parity?.ok]).toEqual(["migrated", true]);
  }, 60_000);

  test("verifier negative control: a changed body fails the digest and the real readers", async () => {
    seed();
    closeState();
    const error = await caught(
      migrateBackend({
        to: "postgres",
        faultForTest: async (step) => {
          if (step === "parity") await pgRows(`UPDATE ${q("docs")} SET body = '{"skill-a":3}' WHERE name = 'refine_attempts'`);
        },
      }),
    );
    expect(error.message).toContain("docs: sha256");
    expect(error.message).toContain("reader doc refine_attempts");
    expect(configBackend()).toBe("sqlite");
  }, 60_000);

  test("a writer during the copy gets busy, then succeeds after the switch, on postgres", async () => {
    seed();
    closeState();
    let during: ReturnType<typeof child> | null = null;
    const result = await migrateBackend({
      to: "postgres",
      faultForTest: (step) => {
        if (step !== "copy") return;
        during = child("append", "during-copy");
        // Checked here, while the fence is held: the writer hit it and failed loudly.
        expect([during.code, during.out]).toEqual([3, expect.stringMatching(/SQLITE_BUSY|busy|locked/i)]);
      },
    });
    expect(result.outcome).toBe("migrated");
    expect(during!.code).toBe(3);
    const after = child("append", "after-switch");
    expect([after.code, after.out.trim()]).toEqual([0, "ok"]);
    const rows = await pgRows(`SELECT body FROM ${q("log_records")} WHERE stream = 'critic' AND body LIKE '%"marker"%' ORDER BY id`);
    expect(rows.map((r) => JSON.parse(r["body"] as string).marker)).toEqual(["after-switch"]);
    // Nothing landed in the sealed file.
    const sealed = new Database(migratedFile(), { readonly: true });
    expect((sealed.query("SELECT count(*) AS n FROM log_records WHERE body LIKE '%marker%'").get() as { n: number }).n).toBe(0);
    sealed.close();
  }, 60_000);

  test("a kill mid copy leaves SQLite writable, postgres not ready, and the journal resumable", async () => {
    seed();
    closeState();
    const killed = child("migrate-kill", "2");
    expect([killed.signal, killed.out]).toEqual(["SIGKILL", ""]);
    const journal = JSON.parse(readFileSync(journalPath(), "utf8"));
    expect([journal.status, journal.steps.at(-1).name]).toEqual(["running", "copy"]);
    expect(configBackend()).toBe("sqlite");
    expect(await pgState()).toBe("backfilling");
    // The copy transaction died with its session: no row reached postgres.
    expect(await pgRows(`SELECT count(*)::int AS n FROM ${q("log_records")}`)).toEqual([{ n: 0 }]);
    appendRecord("critic", { written: "after the kill" });
    closeState();
    const refused = await caught(migrateBackend({ to: "postgres" }));
    expect(refused.message).toBe("a migration to postgres stopped at step copy; run sil state migrate-backend --to postgres --resume");
    const resumed = await migrateBackend({ to: "postgres", resume: true });
    expect([resumed.outcome, resumed.parity?.ok]).toEqual(["migrated", true]);
    const rows = await pgRows(`SELECT count(*)::int AS n FROM ${q("log_records")} WHERE body LIKE '%after the kill%'`);
    expect(rows).toEqual([{ n: 1 }]);
    expect(JSON.parse(readFileSync(journalPath(), "utf8")).status).toBe("done");
  }, 60_000);

  test("reverse: losing the postgres session after config switched keeps the copied file and ends migrated", async () => {
    seed();
    closeState();
    expect((await migrateBackend({ to: "postgres" })).outcome).toBe("migrated");
    closeState();
    const result = await migrateBackend({
      to: "sqlite",
      faultForTest: async (step) => {
        if (step === "release") throw new Error("injected: session lost before the fence commit");
      },
    });
    expect([result.outcome, result.parity?.ok]).toEqual(["migrated", true]);
    expect(result.restart.join("\n")).toContain("injected: session lost before the fence commit");
    expect(configBackend()).toBe("sqlite");
    expect(statSync(paths.loopStateDb()).isFile()).toBe(true);
    expect(await pgState()).toBe("draining");
    expect(JSON.parse(readFileSync(journalPath(), "utf8")).status).toBe("done");
    appendRecord("critic", { after: "release failure" });
    expect(JSON.stringify(readRecords("critic", "counted"))).toContain("release failure");
  }, 60_000);

  test("--to sqlite on a host already on SQLite is a no-op even without the DSN variable", async () => {
    seed();
    closeState();
    delete process.env[DSN_ENV];
    const result = await migrateBackend({ to: "sqlite" });
    expect([result.outcome, result.message]).toEqual(["noop", `loop state is already on SQLite (${resolve(paths.loopStateDb())}); nothing to do`]);
  });

  test("running the migration twice in either direction is a clear no-op", async () => {
    seed();
    closeState();
    expect((await migrateBackend({ to: "postgres" })).outcome).toBe("migrated");
    const again = await migrateBackend({ to: "postgres" });
    expect([again.outcome, again.message]).toEqual(["noop", `loop state is already on postgres schema ${schema}; nothing to do`]);
    expect(await pgState()).toBe("ready");
    closeState();
    expect((await migrateBackend({ to: "sqlite" })).outcome).toBe("migrated");
    const back = await migrateBackend({ to: "sqlite" });
    expect(back.outcome).toBe("noop");
    expect(back.message).toStartWith("loop state is already on SQLite");
    expect(await migrateBackend({ to: "postgres", resume: true }).catch((e: Error) => e.message)).toBe("nothing to resume: no interrupted migration in the journal");
  }, 60_000);

  test("a dry run copies and checks parity, then changes nothing", async () => {
    seed();
    closeState();
    const dry = await migrateBackend({ to: "postgres", dryRun: true });
    expect([dry.outcome, dry.parity?.ok, dry.parity?.readers]).toEqual(["dry_run", true, null]);
    expect(configBackend()).toBe("sqlite");
    expect(await pgRows(`SELECT to_regclass('${q("meta")}') IS NULL AS gone`)).toEqual([{ gone: true }]);
    expect(statSync(paths.loopStateDb()).isFile()).toBe(true);
    expect(existsSync(journalPath())).toBe(false);
  }, 60_000);

  test("guard: the guard directory and a file carrying migrated_to_postgres_at refuse explicitly", async () => {
    seed();
    closeState();
    await migrateBackend({ to: "postgres" });
    // A process that still selects sqlite meets the guard directory.
    writeConfig("sqlite");
    closeState();
    expect(() => appendRecord("critic", { n: 1 })).toThrow(
      "loop-state.sqlite is the guard directory sil state migrate-backend left after moving loop state to postgres",
    );
    expect(() => readRecords("critic", "strict")).toThrow("guard directory");
    closeState();
    // The sealed file put back by hand: refused by its meta key, never read as empty.
    const file = migratedFile();
    rmSync(paths.loopStateDb(), { recursive: true });
    chmodSync(file, 0o600);
    renameSync(file, paths.loopStateDb());
    const write = (() => {
      try {
        appendRecord("critic", { n: 2 });
      } catch (error) {
        return error as Error;
      }
      return null;
    })();
    expect(write).toBeInstanceOf(StateWriteError);
    expect(write!.message).toContain("this SQLite file was migrated to postgres at ");
    expect(write!.message).toContain("is read-only; state.backend in config.yaml must be postgres");
    expect(() => readRecords("critic", "strict")).toThrow("was migrated to postgres");
  }, 60_000);

  test("guard: a migrated_to_postgres_at file without the seal triggers still refuses the opener", () => {
    // Bypasses the triggers: only the opener's own check stands.
    appendRecord("critic", { n: 1 });
    openState().run("INSERT INTO meta (key, value) VALUES ('migrated_to_postgres_at', '2026-12-13T00:00:00.000Z')");
    closeState();
    expect(() => appendRecord("critic", { n: 2 })).toThrow(
      "loop state: this SQLite file was migrated to postgres at 2026-12-13T00:00:00.000Z and is read-only",
    );
  });

  test("guard: the hook spills instead of writing to a file carrying migrated_to_postgres_at", () => {
    appendRecord("critic", { n: 1 });
    closeState();
    // Positive control on the same file: the hook writes while the key is absent.
    expect(hookWrite("usage_events", [{ ts: "2026-12-13T00:00:00.000Z", n: 1 }])).toBe("db");
    closeHookDb();
    openState().run("INSERT INTO meta (key, value) VALUES ('migrated_to_postgres_at', '2026-12-13T00:00:00.000Z')");
    closeState();
    expect(hookWrite("usage_events", [{ ts: "2026-12-13T00:00:01.000Z", n: 2 }])).toBe("spilled");
    closeHookDb();
    const db = new Database(paths.loopStateDb(), { readwrite: true, create: false });
    expect((db.query("SELECT count(*) AS n FROM log_records WHERE stream = 'usage_events'").get() as { n: number }).n).toBe(1);
    db.close();
  });

  test("an id above 2^53 stops the copy before postgres is touched", async () => {
    appendRecord("critic", { n: 1 });
    openState().run("INSERT INTO log_records (id, stream, body, recorded_at, cols) VALUES (9007199254740993, 'critic', '{}', 'now', 1)");
    closeState();
    const error = await caught(migrateBackend({ to: "postgres" }));
    expect(error.message).toBe("log_records has an id above 2^53; the copy stops instead of rounding it");
    expect(await pgState()).toBeNull();
    expect(configBackend()).toBe("sqlite");
  });

  test("guard: a handle opened before the seal cannot write after it", async () => {
    // Bypasses the opener: a process that cached its handle before the cutover.
    seed();
    closeState();
    const early = new Database(paths.loopStateDb(), { readwrite: true });
    const tries: string[] = [];
    await migrateBackend({
      to: "postgres",
      faultForTest: (step) => {
        // Sealed and committed, not renamed yet: the handle still reaches the file.
        if (step !== "checkpoint") return;
        for (const sql of ["INSERT INTO docs (name, world, body, updated_at) VALUES ('x', '', '{}', 'now')", "DELETE FROM meta", "UPDATE log_records SET ts = NULL"]) {
          try {
            early.run(sql);
            tries.push("written");
          } catch (error) {
            tries.push((error as Error).message);
          }
        }
        early.close();
      },
    });
    expect(tries).toEqual(Array(3).fill("loop state was migrated to postgres; this SQLite file is read-only"));
  }, 60_000);

  test("quiesce: a live worker lock holder makes the command refuse, and a dead one does not", async () => {
    seed();
    closeState();
    const holder = Bun.spawn(["sleep", "30"]);
    try {
      mkdirSync(dirname(paths.workerLockFile()), { recursive: true });
      writeFileSync(paths.workerLockFile(), String(holder.pid));
      const error = await caught(migrateBackend({ to: "postgres" }));
      expect(error.message).toStartWith("another sil process holds the worker lock");
      expect(configBackend()).toBe("sqlite");
      expect(await pgState()).toBeNull();
      expect(readFileSync(paths.workerLockFile(), "utf8")).toBe(String(holder.pid));
    } finally {
      holder.kill();
      await holder.exited;
    }
    // The same lock file, its holder gone: the lock is reclaimed and the run goes ahead.
    expect((await migrateBackend({ to: "postgres", dryRun: true })).outcome).toBe("dry_run");
  }, 60_000);

  test("quiesce: the reverse direction refuses while a sil-state postgres session is connected", async () => {
    seed();
    closeState();
    await migrateBackend({ to: "postgres" });
    const live = new PostgresBackend();
    live.configure({ dsn, dsnEnv: DSN_ENV, schema });
    try {
      live.readRecords("critic", "counted");
      const error = await caught(migrateBackend({ to: "sqlite" }));
      expect(error.message).toBe("1 sil-state postgres session(s) are still connected; stop sil web, the worker and the timers, then run this again");
      expect(await pgState()).toBe("ready");
      expect(configBackend()).toBe("postgres");
    } finally {
      live.close();
    }
  }, 60_000);

  test("refuses while legacy imports are suspended", async () => {
    appendRecord("critic", { n: 1 });
    openState().run("INSERT INTO meta (key, value) VALUES ('legacy_import_suspended', '2026-12-01T00:00:00.000Z')");
    closeState();
    const error = await caught(migrateBackend({ to: "postgres" }));
    expect(error.message).toStartWith("legacy imports are suspended since 2026-12-01T00:00:00.000Z");
    expect(await pgState()).toBeNull();
  });
});

describe.skipIf(pgDsn === null)("sil state migrate-backend: no DSN or password in any output", () => {
  test("the CLI's success, no-op and failure output, the journal and the report", async () => {
    const tmpDir = realpathSync(mkdtempSync(join(tmpdir(), "sil-migrate-cli-")));
    const db = `sil_p5c_${process.pid}_${Date.now().toString(36)}`;
    // A role of its own with a long password, so "not in the output" means something.
    const password = `pw-${crypto.randomUUID()}`;
    await admin().unsafe(`CREATE ROLE "${db}" LOGIN PASSWORD '${password}'`);
    await admin().unsafe(`CREATE DATABASE "${db}" OWNER "${db}"`);
    try {
      const url = new URL(pgDsn!);
      url.pathname = `/${db}`;
      url.username = db;
      url.password = password;
      const env: Record<string, string> = {
        PATH: process.env["PATH"] ?? "",
        HOME: join(tmpDir, "home"),
        SIL_CONFIG_DIR: join(tmpDir, "config"),
        SIL_STATE_DIR: join(tmpDir, "state"),
        SIL_DATA_DIR: join(tmpDir, "data"),
        [DSN_ENV]: url.toString(),
      };
      mkdirSync(env["SIL_CONFIG_DIR"]!, { recursive: true });
      writeFileSync(join(env["SIL_CONFIG_DIR"]!, "config.yaml"), `state:\n  backend: sqlite\n  dsn_env: ${DSN_ENV}\n  schema: sil_cli\n`);
      const cli = join(import.meta.dir, "..", "..", "..", "apps", "cli", "src", "main.ts");
      const sil = (e: Record<string, string>, ...args: string[]): { code: number | null; text: string } => {
        const p = Bun.spawnSync(["bun", "run", cli, ...args], { env: e, cwd: tmpDir, stdout: "pipe", stderr: "pipe" });
        return { code: p.exitCode, text: p.stdout.toString() + p.stderr.toString() };
      };
      expect(sil(env, "state", "migrate").code).toBe(0);
      const outputs: string[] = [];
      const first = sil(env, "state", "migrate-backend", "--to", "postgres", "--json");
      outputs.push(first.text);
      expect(first.code).toBe(0);
      expect((JSON.parse(first.text) as MigrateResult & { ok: boolean }).outcome).toBe("migrated");
      const second = sil(env, "state", "migrate-backend", "--to", "postgres");
      outputs.push(second.text);
      expect([second.code, second.text.trim()]).toEqual([0, "loop state is already on postgres schema sil_cli; nothing to do"]);
      // A wrong password: the server's refusal, scrubbed.
      const bad = new URL(url.toString());
      bad.password = "not-the-password-123";
      const wrong = sil({ ...env, [DSN_ENV]: bad.toString() }, "state", "migrate-backend", "--to", "sqlite");
      outputs.push(wrong.text);
      expect(wrong.code).toBe(1);
      expect(wrong.text).toStartWith("error: cannot connect to postgres");
      const stateDir = env["SIL_STATE_DIR"]!;
      for (const name of readdirSync(stateDir).filter((n) => n.startsWith("migrate-backend"))) outputs.push(readFileSync(join(stateDir, name), "utf8"));
      expect(outputs.length).toBeGreaterThanOrEqual(5);
      for (const text of outputs) {
        expect(text).not.toContain(url.toString());
        expect(text).not.toContain(password);
        expect(text).not.toContain("not-the-password-123");
      }
    } finally {
      await admin().unsafe(`DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
      await admin().unsafe(`DROP ROLE IF EXISTS "${db}"`);
      rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 60_000);
});
