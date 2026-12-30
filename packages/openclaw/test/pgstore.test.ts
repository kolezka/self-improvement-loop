import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Config } from "@sil/core";
import { loadEntry } from "@sil/store";
import {
  connectPg,
  driverUrl,
  PgAgentStore,
  requireDsn,
  scrubDsn,
  snapshotReader,
  tlsOption,
} from "../src/pgstore.ts";
import { coldDir } from "../src/cold.ts";
import { enqueueStoreSession, scanStore, storeStatus } from "../src/queue.ts";
import {
  agentStoreFile,
  openStore,
  readSessionEvents,
  readStoreAnchor,
  StoreUnavailableError,
  TranscriptSchemaError,
  validAgentSchema,
} from "../src/store.ts";
import { TranscriptStores } from "../src/transcripts.ts";
import { buildAnchorStub, buildStore, fakePgConnect, FIXTURE_IDENTITY, freezeSession, sampleEvents, type FixtureSession } from "./fixtures/store.ts";

const AGENT = "software-factory";
const SCHEMA = "openclaw_agent_416b4a95c3474bd6";
const ANCHOR = { schema: SCHEMA, storeId: FIXTURE_IDENTITY.storeId };
const DSN = "postgres://sil_reader:s3cr%3Ft@db.example.internal:5432/openclaw?sslmode=require";

let tmp: string;
let ocDir: string;
let work: string;
let backing: string;
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "OPENCLAW_CONFIG_DIR"];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-oc-pg-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
  process.env["SIL_STATE_DIR"] = join(tmp, "state");
  process.env["SIL_DATA_DIR"] = join(tmp, "data");
  ocDir = join(tmp, "openclaw");
  process.env["OPENCLAW_CONFIG_DIR"] = ocDir;
  work = join(tmp, "work");
  mkdirSync(work, { recursive: true });
  // The fixture SQLite store standing in for the agent's Postgres schema.
  backing = join(tmp, "pg-backing.sqlite");
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

const cfg = () => Config.parse({});
const env = (extra: Record<string, string> = {}) => ({ OPENCLAW_CONFIG_DIR: ocDir, OPENCLAW_DATABASE_DSN: DSN, ...extra });

function session(id: string, over: Partial<FixtureSession> = {}): FixtureSession {
  return { id, key: `agent:${AGENT}:${id}`, events: sampleEvents(id, work), updatedAt: Date.now() - 60_000, ...over };
}

/** A Postgres-anchored agent: the stub at the SQLite path, sessions "in Postgres". */
function pgAgent(sessions: FixtureSession[], schema = SCHEMA): string {
  const stub = agentStoreFile(AGENT, env());
  mkdirSync(dirname(stub), { recursive: true });
  buildAnchorStub(stub, schema);
  buildStore(backing, sessions);
  return stub;
}

describe("store anchor", () => {
  test("a store without the anchor table is SQLite", () => {
    const file = join(tmp, "plain.sqlite");
    buildStore(file, []);
    const db = openStore(file);
    expect(readStoreAnchor(db, file)).toEqual({ engine: "sqlite" });
    db.close();
  });

  test("a postgres anchor names the schema", () => {
    const file = join(tmp, "stub.sqlite");
    buildAnchorStub(file, SCHEMA);
    const db = openStore(file);
    expect(readStoreAnchor(db, file)).toEqual({ engine: "postgres", schema: SCHEMA, storeId: FIXTURE_IDENTITY.storeId });
    db.close();
  });

  test("a postgres anchor without a store id is refused", () => {
    const file = join(tmp, "stub.sqlite");
    buildAnchorStub(file, SCHEMA, "postgres", "");
    const db = openStore(file);
    expect(() => readStoreAnchor(db, file)).toThrow(/does not name exactly one store id/);
    db.close();
  });

  test("an anchor that names sqlite keeps the SQLite path", () => {
    const file = join(tmp, "stub.sqlite");
    buildAnchorStub(file, SCHEMA, "sqlite");
    const db = openStore(file);
    expect(readStoreAnchor(db, file)).toEqual({ engine: "sqlite" });
    db.close();
  });

  test("an unknown engine fails loud", () => {
    const file = join(tmp, "stub.sqlite");
    buildAnchorStub(file, SCHEMA, "mysql");
    const db = openStore(file);
    expect(() => readStoreAnchor(db, file)).toThrow(StoreUnavailableError);
    db.close();
  });

  test("a schema name that is not OpenClaw's shape is refused", () => {
    const file = join(tmp, "stub.sqlite");
    buildAnchorStub(file, 'openclaw_agent_1"; DROP SCHEMA x; --');
    const db = openStore(file);
    expect(() => readStoreAnchor(db, file)).toThrow(/unexpected Postgres schema/);
    db.close();
  });
});

describe("schema name validation", () => {
  test.each([SCHEMA, "openclaw_agent_0"])("accepts %s", (s) => {
    expect(validAgentSchema(s)).toBe(s);
  });
  test.each([
    "openclaw_state_ef79b6b1c17c4d8a",
    "openclaw_agent_",
    "openclaw_agent_ABCDEF",
    'openclaw_agent_ab"cd',
    "public",
    `openclaw_agent_${"a".repeat(60)}`,
  ])("refuses %s", (s) => {
    expect(() => validAgentSchema(s)).toThrow(StoreUnavailableError);
  });
});

describe("Postgres configuration", () => {
  test("a missing DSN names the variable and the schema", () => {
    expect(() => requireDsn(AGENT, SCHEMA, {})).toThrow(/OPENCLAW_DATABASE_DSN is not set/);
    expect(() => requireDsn(AGENT, SCHEMA, {})).toThrow(SCHEMA);
  });

  test("the DSN variable name can be overridden", () => {
    expect(requireDsn(AGENT, SCHEMA, { SIL_OPENCLAW_PG_DSN_ENV: "MY_DSN", MY_DSN: DSN })).toBe(DSN);
    expect(() => requireDsn(AGENT, SCHEMA, { SIL_OPENCLAW_PG_DSN_ENV: "MY_DSN", OPENCLAW_DATABASE_DSN: DSN })).toThrow(/MY_DSN is not set/);
  });

  test("TLS verifies by default, even when the DSN says sslmode=require", () => {
    expect(tlsOption(DSN, {})).toEqual({ rejectUnauthorized: true });
  });

  test("skipping certificate verification is opt in", () => {
    expect(tlsOption(DSN, { SIL_OPENCLAW_PG_TLS_INSECURE: "1" })).toBe("require");
    expect(tlsOption(DSN, { SIL_OPENCLAW_PG_TLS_INSECURE: "true" })).toEqual({ rejectUnauthorized: true });
  });

  test("a CA file verifies against that CA", () => {
    const ca = join(tmp, "ca.pem");
    writeFileSync(ca, "-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----\n");
    expect(tlsOption(DSN, { SIL_OPENCLAW_PG_CA_FILE: ca })).toEqual({ rejectUnauthorized: true, ca: readFileSync(ca, "utf8") });
    expect(() => tlsOption(DSN, { SIL_OPENCLAW_PG_CA_FILE: join(tmp, "nope.pem") })).toThrow(StoreUnavailableError);
  });

  test("node-pg-only parameters never reach the driver", () => {
    const out = new URL(driverUrl("postgres://u:p%3Fw@h:5432/db?sslmode=require&uselibpqcompat=true&application_name=x"));
    expect(out.searchParams.has("uselibpqcompat")).toBe(false);
    expect(out.searchParams.get("sslmode")).toBe("require");
    expect(out.searchParams.get("application_name")).toBe("x");
    expect(out.password).toBe("p%3Fw");
    expect(driverUrl(DSN)).toBe(DSN);
  });

  test("sslmode=disable is honoured", () => {
    expect(tlsOption("postgres://u@localhost/db?sslmode=disable", {})).toBe(false);
  });

  test("driver messages lose the DSN and the password", () => {
    const msg = `connect failed for ${DSN}: password s3cr?t rejected, raw s3cr%3Ft`;
    const out = scrubDsn(msg, DSN);
    expect(out).not.toContain("s3cr");
    expect(out).toContain("<dsn>");
  });

  test("a connection error does not leak the DSN", async () => {
    const failing = async () => {
      throw new Error(`could not connect to ${DSN}`);
    };
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), failing).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect((err as Error).message).not.toContain("s3cr");
    expect((err as Error).message).not.toContain("db.example.internal");
  });
});

describe("Postgres reader", () => {
  async function sameAsSqlite(sessions: FixtureSession[], id: string): Promise<void> {
    buildStore(backing, sessions);
    const db = openStore(backing);
    const expected = [...readSessionEvents(db, id)];
    db.close();
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing));
    try {
      const snap = await store.readSession(id);
      expect([...snapshotReader(snap).events(id)]).toEqual(expected);
      expect(expected.length).toBeGreaterThan(0);
    } finally {
      await store.close();
    }
  }

  test("plain events in seq order", async () => {
    await sameAsSqlite([session("s1")], "s1");
  });

  test("zstd events decode", async () => {
    await sameAsSqlite([session("s1", { zstd: true })], "s1");
  });

  test("the active branch plus the off-branch seq 0 header", async () => {
    const events = [...sampleEvents("s1", work), { type: "message", message: { role: "user", content: "rewound" } }];
    await sameAsSqlite([session("s1", { events, active: [1, 3] })], "s1");
  });

  test("every statement is schema-qualified and read only", async () => {
    buildStore(backing, [session("s1", { active: [0, 1, 2] })]);
    const log: string[] = [];
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing, log));
    await store.listWindows(0);
    await store.readSession("s1");
    await store.close();
    const reads = log.filter((s) => !s.includes("information_schema"));
    expect(reads.length).toBeGreaterThan(3);
    for (const s of reads) {
      expect(s.trimStart().startsWith("SELECT")).toBe(true);
      for (const t of s.matchAll(/(?:FROM|JOIN)\s+(\S+)/g)) {
        if (t[1] !== "(SELECT") expect(t[1]!.startsWith(`"${SCHEMA}".`)).toBe(true);
      }
    }
  });

  test("windows come back as numbers, newest first", async () => {
    buildStore(backing, [session("old", { updatedAt: 1000 }), session("new", { updatedAt: 3000 })]);
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing));
    const windows = await store.listWindows(500);
    await store.close();
    expect(windows.map((w) => [w.session_id, w.transcript_updated_at])).toEqual([["new", 3000], ["old", 1000]]);
  });

  test("cold and missing sessions", async () => {
    buildStore(backing, [session("cold")]);
    freezeSession(backing, "cold");
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing));
    expect((await store.readSession("cold")).source).toEqual({ kind: "cold" });
    expect((await store.readSession("nope")).source).toEqual({ kind: "missing" });
    await store.close();
  });

  test("a session OpenClaw deleted is read from its archive", async () => {
    buildStore(backing, [session("gone", { deleted: true })]);
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing));
    const snap = await store.readSession("gone");
    await store.close();
    expect([snap.window, snap.source]).toEqual([null, { kind: "deleted" }]);
    expect([...snapshotReader(snap).events("gone")]).toEqual(sampleEvents("gone", work));
  });

  test("a store without the archive table reports a deleted session as missing", async () => {
    buildStore(backing, [], { archives: false });
    const store = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing));
    expect((await store.readSession("gone")).source).toEqual({ kind: "missing" });
    await store.close();
  });

  // Without this, every deleted session would be retired as gone for good
  // while its archive is still there.
  test("an archive table without a grant is unavailable, not an empty archive", async () => {
    buildStore(backing, [session("gone", { deleted: true })]);
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing, [], ["session_transcript_archives"])).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(String(err)).toContain(`no SELECT grant on Postgres table ${SCHEMA}.session_transcript_archives`);
  });

  // A schema error would move the session to failed on session_end.
  test("a required table without a grant is unavailable, not a schema change", async () => {
    buildStore(backing, [session("s1")]);
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing, [], ["session_transcript_cold_archives"])).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(err).not.toBeInstanceOf(TranscriptSchemaError);
  });

  // Regression: OpenClaw left an older schema of the same agent next to the
  // live one; only the anchor's store id tells them apart.
  test("a schema that records another store is refused", async () => {
    buildStore(backing, [session("s1")], { identity: { agentId: AGENT, storeId: "e55144f4-847f-435d-0000-000000000000" } });
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(String(err)).toContain(`records store "e55144f4-847f-435d-0000-000000000000", but the anchor names ${FIXTURE_IDENTITY.storeId}`);
  });

  test("a schema that records another agent is refused", async () => {
    buildStore(backing, [session("s1")], { identity: { agentId: "sre", storeId: FIXTURE_IDENTITY.storeId } });
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(String(err)).toContain(`records agent "sre", not ${AGENT}`);
  });

  /** Open against the fixture after one SQL change to its identity tables. */
  async function openAfter(sql: string): Promise<unknown> {
    buildStore(backing, [session("s1")]);
    const db = new Database(backing);
    db.run(sql);
    db.close();
    return PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing)).catch((e: unknown) => e);
  }

  // A role granted only the transcript tables sees no identity columns: a
  // grant to fix, not a schema change that would retire sessions as failed.
  for (const table of ["schema_meta", "openclaw_schema_meta"]) {
    test(`an invisible ${table} is unavailable, not a schema change`, async () => {
      const err = await openAfter(`DROP TABLE ${table}`);
      expect(err).toBeInstanceOf(StoreUnavailableError);
      expect(err).not.toBeInstanceOf(TranscriptSchemaError);
      expect(String(err)).toContain(`${SCHEMA}.${table} is missing or the user has no SELECT grant on it`);
    });
  }

  test("an identity table without its column is a schema change", async () => {
    const err = await openAfter("ALTER TABLE openclaw_schema_meta DROP COLUMN store_id");
    expect(err).toBeInstanceOf(TranscriptSchemaError);
    expect(String(err)).toContain("openclaw_schema_meta.store_id is missing");
  });

  test("no primary row is refused", async () => {
    const err = await openAfter("DELETE FROM schema_meta WHERE meta_key = 'primary'");
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(String(err)).toContain("records agent (0 rows)");
  });

  test("two agent store rows are refused", async () => {
    const err = await openAfter("INSERT INTO openclaw_schema_meta SELECT * FROM openclaw_schema_meta");
    expect(err).toBeInstanceOf(StoreUnavailableError);
    expect(String(err)).toContain("records store (2 rows)");
  });

  test("a missing column is a schema change", async () => {
    buildStore(backing, [], { omitEventColumns: ["event_zstd"] });
    const err = await PgAgentStore.open(AGENT, ANCHOR, env(), fakePgConnect(backing)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(TranscriptSchemaError);
  });
});

// Regression: before the Postgres reader, a Postgres-anchored agent's stub
// failed the SQLite schema check and the scan queued nothing.
describe("Postgres-anchored agent", () => {
  test("scan queues its sessions", async () => {
    pgAgent([session("s1")]);
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env(), pgConnect: fakePgConnect(backing) });
    expect(results.map((r) => [r.session_id, r.status])).toEqual([["s1", "queued"]]);
    const entry = loadEntry("pending", "s1");
    expect(entry?.cwd).toBe(work);
  });

  test("enqueue reads one session", async () => {
    pgAgent([session("s1", { endedAt: Date.now() - 1000 })]);
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { env: env(), pgConnect: fakePgConnect(backing) });
    expect([result.status, loadEntry("pending", "s1")?.ended]).toEqual(["queued", true]);
  });

  for (const chunk of [undefined, 2]) {
    test(`a session in cold storage files is queued and read, ${chunk === undefined ? "whole" : "in chunks"}`, async () => {
      pgAgent([session("s1", { active: [1, 2] })]);
      freezeSession(backing, "s1", { dir: coldDir(AGENT, env()), ...(chunk === undefined ? {} : { chunk }) });
      const result = await enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, env: env(), pgConnect: fakePgConnect(backing) });
      expect(result.status).toBe("queued");
      const stores = new TranscriptStores({ env: env(), pgConnect: fakePgConnect(backing) });
      const out = await stores.read(AGENT, "s1");
      await stores.close();
      expect("events" in out && out.events).toEqual(sampleEvents("s1", work));
    });
  }

  test("a session restored while its cold file is being read is read from the store", async () => {
    pgAgent([session("s1")]);
    const hot = `${backing}.hot`;
    copyFileSync(backing, hot);
    freezeSession(backing, "s1", { dir: coldDir(AGENT, env()) });
    for (const f of readdirSync(coldDir(AGENT, env()))) rmSync(join(coldDir(AGENT, env()), f));
    const [cold, restored] = [await fakePgConnect(backing)(DSN, env()), await fakePgConnect(hot)(DSN, env())];
    let sessionReads = 0;
    const connect = async () => ({
      snapshot: <T>(fn: Parameters<typeof cold.snapshot<T>>[0]) =>
        cold.snapshot<T>((q) => fn((text, params) => {
          if (text.includes("session_windows")) sessionReads += 1;
          return sessionReads > 1 ? restored.snapshot((r) => r(text, params)) : q(text, params);
        })),
      close: async () => { await cold.close(); await restored.close(); },
    });
    const stores = new TranscriptStores({ env: env(), pgConnect: connect });
    const out = await stores.read(AGENT, "s1");
    await stores.close();
    expect([sessionReads, "events" in out && out.events]).toEqual([2, sampleEvents("s1", work)]);
  });

  test("without a DSN the scan is an error, not an empty result", async () => {
    pgAgent([session("s1")]);
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: { OPENCLAW_CONFIG_DIR: ocDir }, pgConnect: fakePgConnect(backing) });
    expect(results).toHaveLength(1);
    expect(results[0]!.status).toBe("error");
    expect(results[0]!.reason).toContain("OPENCLAW_DATABASE_DSN is not set");
  });

  test("without a DSN status reports the store as unreadable", async () => {
    pgAgent([session("s1")]);
    const status = await storeStatus({ OPENCLAW_CONFIG_DIR: ocDir }, { pgConnect: fakePgConnect(backing) });
    expect(status).toEqual([{ agent: AGENT, sessions: 0, queued: 0, error: expect.stringContaining("OPENCLAW_DATABASE_DSN is not set") }]);
  });

  test("an anchor without a store_id column is an error for that agent; the next agent is still scanned", async () => {
    pgAgent([session("s1")]);
    const other = "aaa-old-stub";
    const stub = agentStoreFile(other, env());
    mkdirSync(dirname(stub), { recursive: true });
    const db = new Database(stub, { create: true });
    db.run("CREATE TABLE openclaw_engine_anchor (engine TEXT, schema TEXT)");
    db.query("INSERT INTO openclaw_engine_anchor VALUES ('postgres', ?)").run(SCHEMA);
    db.close();
    const results = await scanStore(cfg(), { agents: [other, AGENT], maxAgeHours: 0, env: env(), pgConnect: fakePgConnect(backing) });
    expect(results.map((r) => [r.session_id, r.status])).toEqual([["", "error"], ["s1", "queued"]]);
    expect(results[0]!.reason).toContain("has no store_id column");
  });

  test("a stale schema makes the scan an error for that agent, not an empty result", async () => {
    const stub = pgAgent([session("s1")]);
    rmSync(stub);
    buildAnchorStub(stub, SCHEMA, "postgres", "03b81f6c-8f18-4f58-bd52-582ff1e2a670");
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env(), pgConnect: fakePgConnect(backing) });
    expect(results.map((r) => [r.status, r.reason])).toEqual([["error", expect.stringContaining("but the anchor names 03b81f6c-8f18-4f58-bd52-582ff1e2a670")]]);
    expect(loadEntry("pending", "s1")).toBeNull();
  });

  test("status counts its sessions", async () => {
    pgAgent([session("s1"), session("s2")]);
    const status = await storeStatus(env(), { pgConnect: fakePgConnect(backing) });
    expect(status).toEqual([{ agent: AGENT, engine: "postgres", sessions: 2, queued: 0 }]);
  });

  test("without a DSN enqueue throws a configuration error", async () => {
    pgAgent([session("s1")]);
    const err = await enqueueStoreSession(cfg(), AGENT, "s1", { env: { OPENCLAW_CONFIG_DIR: ocDir } }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StoreUnavailableError);
  });
});

// Opt in: SIL_TEST_PG_DSN=postgres://... against a throwaway database the test
// may create a schema in (for example `docker run -e POSTGRES_PASSWORD=x -p 5433:5432 postgres:17`).
const PG = process.env["SIL_TEST_PG_DSN"];
describe.skipIf(!PG)("Postgres integration (SIL_TEST_PG_DSN)", () => {
  const schema = `openclaw_agent_${Date.now().toString(16)}`;

  test("reads a real schema read only", async () => {
    const { SQL } = await import("bun");
    const admin = new SQL({ url: PG!, max: 1 });
    try {
      await admin.unsafe(`CREATE SCHEMA "${schema}"`);
      await admin.unsafe(`CREATE TABLE "${schema}".transcript_events (session_id text, seq bigint, event_json text, created_at bigint, event_zstd bytea)`);
      await admin.unsafe(
        `CREATE TABLE "${schema}".session_windows (session_id text, session_key text, started_at bigint, ended_at bigint, status text, transcript_updated_at bigint)`,
      );
      await admin.unsafe(`CREATE TABLE "${schema}".session_transcript_active_events (session_id text, active_position bigint, event_seq bigint)`);
      await admin.unsafe(`CREATE TABLE "${schema}".session_transcript_cold_archives (session_id text, generation text, archive_name text, archive_sha256 text, archive_bytes bigint, event_count bigint, last_seq bigint, storage text, archive_blob bytea)`);
      await admin.unsafe(`CREATE TABLE "${schema}".session_transcript_archives (session_id text, generation text, encoding text, archive_blob bytea, created_at bigint)`);
      await admin.unsafe(`CREATE TABLE "${schema}".schema_meta (meta_key text, role text, schema_version bigint, agent_id text)`);
      await admin.unsafe(`INSERT INTO "${schema}".schema_meta VALUES ('primary', 'agent', 43, '${AGENT}')`);
      await admin.unsafe(`CREATE TABLE "${schema}".openclaw_schema_meta (store text, store_id text, version bigint)`);
      await admin.unsafe(`INSERT INTO "${schema}".openclaw_schema_meta VALUES ('agent', '${FIXTURE_IDENTITY.storeId}', 43)`);
      const events = sampleEvents("s1", work);
      await admin.unsafe(`INSERT INTO "${schema}".session_windows VALUES ('s1', 'k', 1, NULL, 'active', 1760000000000)`);
      await admin.unsafe(`INSERT INTO "${schema}".transcript_events (session_id, seq, event_json) VALUES ('s1', 0, $1)`, [JSON.stringify(events[0])]);
      await admin.unsafe(`INSERT INTO "${schema}".transcript_events (session_id, seq, event_zstd) VALUES ('s1', 1, $1)`, [
        Buffer.from(Bun.zstdCompressSync(JSON.stringify(events[1]))),
      ]);
      await admin.unsafe(`INSERT INTO "${schema}".transcript_events (session_id, seq, event_json) VALUES ('s1', 2, $1)`, [JSON.stringify(events[2])]);

      const e = { SIL_TEST_DSN: PG!, SIL_OPENCLAW_PG_DSN_ENV: "SIL_TEST_DSN" };
      const store = await PgAgentStore.open(AGENT, { schema, storeId: FIXTURE_IDENTITY.storeId }, e);
      try {
        const windows = await store.listWindows(0);
        expect(windows).toEqual([{ session_id: "s1", session_key: "k", started_at: 1, ended_at: null, status: "active", transcript_updated_at: 1760000000000 }]);
        const snap = await store.readSession("s1");
        expect([...snapshotReader(snap).events("s1")]).toEqual(events);
      } finally {
        await store.close();
      }

      // The connection itself refuses writes.
      const client = await connectPg(PG!, e);
      try {
        const err = await client.snapshot((q) => q(`INSERT INTO "${schema}".session_windows (session_id) VALUES ('x')`, [])).catch((x: unknown) => x);
        expect(String(err)).toMatch(/read-only transaction/);
      } finally {
        await client.close();
      }
    } finally {
      await admin.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin.close();
    }
  });

  test("connects with OpenClaw's DSN shape (uselibpqcompat=true)", async () => {
    const url = new URL(PG!);
    url.searchParams.set("uselibpqcompat", "true");
    const client = await connectPg(url.toString(), {});
    try {
      const rows = await client.snapshot((q) => q("SELECT current_setting('transaction_read_only') AS ro", []));
      expect(rows).toEqual([{ ro: "on" }]);
    } finally {
      await client.close();
    }
  });
});
