import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Config, paths, SKIPPED_BELOW_MIN_TOOL_USES, SKIPPED_COLD_ARCHIVED, SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX } from "@sil/core";
import { DirLockTimeout } from "@sil/nudges";
import { loadEntry, writeEntry } from "@sil/store";
import { evidencePack, isOpenclawRecord } from "@sil/transcript";
import { materializedFile, materializeSession } from "../src/materialize.ts";
import { enqueueStoreSession, scanStore, SKIPPED_NOT_IN_STORE } from "../src/queue.ts";
import { agentStoreFile, openStore, TranscriptDecodeError, type StoreWindow } from "../src/store.ts";
import { appendEvents, buildStore, sampleEvents, type FixtureSession } from "./fixtures/store.ts";

const AGENT = "software-factory";
let tmp: string;
let ocDir: string;
let work: string;
const opened: Database[] = [];
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "OPENCLAW_CONFIG_DIR"];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-oc-mat-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
  process.env["SIL_STATE_DIR"] = join(tmp, "state");
  process.env["SIL_DATA_DIR"] = join(tmp, "data");
  ocDir = join(tmp, "openclaw");
  process.env["OPENCLAW_CONFIG_DIR"] = ocDir;
  work = join(tmp, "work");
  mkdirSync(work, { recursive: true });
});

afterEach(() => {
  for (const db of opened.splice(0)) db.close();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

const cfg = () => Config.parse({});
const env = () => ({ OPENCLAW_CONFIG_DIR: ocDir });

function store(agentId: string, sessions: FixtureSession[]): string {
  const file = agentStoreFile(agentId, env());
  mkdirSync(dirname(file), { recursive: true });
  buildStore(file, sessions);
  return file;
}

function open(file: string): Database {
  const db = openStore(file);
  opened.push(db);
  return db;
}

function session(id: string, over: Partial<FixtureSession> = {}): FixtureSession {
  return { id, key: `agent:${AGENT}:${id}`, events: sampleEvents(id, work), updatedAt: 1_760_000_000_000, ...over };
}

function windowOf(db: Database, id: string): StoreWindow {
  return db.query("SELECT session_id, session_key, started_at, ended_at, status, transcript_updated_at FROM session_windows WHERE session_id = ?").get(id) as StoreWindow;
}

function lines(file: string): Array<Record<string, unknown>> {
  return readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe("materialize", () => {
  test("materializes a session as OpenClaw JSONL", () => {
    const file = store(AGENT, [session("s1")]);
    const db = open(file);
    const out = materializeSession(db, AGENT, windowOf(db, "s1"));
    if ("skipped" in out) throw new Error(out.skipped);
    expect(out.file).toBe(materializedFile(AGENT, "s1"));
    expect(out.cwd).toBe(work);
    const recs = lines(out.file);
    expect(recs).toHaveLength(3);
    expect(recs[0]!["type"]).toBe("session");
    expect(recs[0]!["cwd"]).toBe(work);
    expect(isOpenclawRecord(recs[0]!)).toBe(true);
  });

  test("sets mtime to transcript_updated_at", () => {
    const file = store(AGENT, [session("s1")]);
    const db = open(file);
    const out = materializeSession(db, AGENT, windowOf(db, "s1"));
    if ("skipped" in out) throw new Error(out.skipped);
    expect(statSync(out.file).mtimeMs).toBe(1_760_000_000_000);
    expect(out.mtime_ms).toBe(1_760_000_000_000);
  });

  test("rewrites, never appends, on a second run", () => {
    const file = store(AGENT, [session("s1")]);
    let db = open(file);
    const first = materializeSession(db, AGENT, windowOf(db, "s1"));
    if ("skipped" in first) throw new Error(first.skipped);
    db.close();
    opened.length = 0;

    appendEvents(file, "s1", [
      { type: "message", message: { role: "user", content: "and the tests" } },
      { type: "message", message: { role: "assistant", content: [{ type: "text", text: "ok" }] } },
    ], 1_760_000_060_000);
    db = open(file);
    const second = materializeSession(db, AGENT, windowOf(db, "s1"));
    if ("skipped" in second) throw new Error(second.skipped);
    expect(lines(second.file)).toHaveLength(5);
    expect(statSync(second.file).mtimeMs).toBe(1_760_000_060_000);
    expect(second.mtime_ms).toBeGreaterThan(first.mtime_ms);
  });

  test("a component that tries to escape the transcripts dir stays inside it", () => {
    const target = materializedFile("../../evil", "../x");
    expect(dirname(dirname(target))).toBe(join(tmp, "state", "openclaw", "transcripts"));
    expect(target.split("/").slice(-2).every((c) => c !== ".." && c !== ".")).toBe(true);
  });

  test("a session without a cwd header fails loud", () => {
    const file = store(AGENT, [session("s1", { events: [{ type: "message", message: { role: "user", content: "hi" } }] })]);
    const db = open(file);
    expect(() => materializeSession(db, AGENT, windowOf(db, "s1"))).toThrow(TranscriptDecodeError);
    expect(() => materializeSession(db, AGENT, windowOf(db, "s1"))).toThrow(/s1.*cwd/);
  });
});

describe("enqueue store sessions", () => {
  test("cold-archived session is skipped with a reason", async () => {
    const file = store(AGENT, [session("s1", { coldOnly: true })]);
    const db = open(file);
    expect(materializeSession(db, AGENT, windowOf(db, "s1"))).toEqual({ skipped: SKIPPED_COLD_ARCHIVED });
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, env: env() });
    expect(result.status).toBe("skipped");
    expect(loadEntry("done", "s1")?.result).toBe(SKIPPED_COLD_ARCHIVED);
    expect(loadEntry("pending", "s1")).toBeNull();
  });

  test("a retired entry carries the agent workspace as cwd and its owning world", async () => {
    store(AGENT, [session("s1", { coldOnly: true })]);
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, env: env() });
    const entry = loadEntry("done", "s1");
    expect(entry?.cwd).toBe(join(ocDir, "workspace"));
    expect(entry?.world).not.toBe("");
    expect(result.world).toBe(entry!.world);
  });

  test("unavailable reason is recorded", async () => {
    store(AGENT, [session("empty", { events: [] }), session("full")]);
    await enqueueStoreSession(cfg(), AGENT, "empty", { ended: true, unavailable: "incognito", env: env() });
    expect(loadEntry("done", "empty")?.result).toBe(SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX + "incognito");

    const queued = await enqueueStoreSession(cfg(), AGENT, "full", { ended: true, unavailable: "incognito", env: env() });
    expect(queued.status).toBe("queued");
    expect(loadEntry("pending", "full")).not.toBeNull();
    expect(loadEntry("done", "full")).toBeNull();
  });

  test("an unavailable session is queued once the scan finds its events", async () => {
    const file = store(AGENT, [session("s1", { events: [] })]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, unavailable: "incognito", env: env() });
    expect(loadEntry("done", "s1")).not.toBeNull();

    appendEvents(file, "s1", sampleEvents("s1", work), 1_760_000_100_000);
    const [result] = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(result!.status).toBe("queued");
    expect(loadEntry("pending", "s1")?.transcript_path).toBe(materializedFile(AGENT, "s1"));
  });

  test("a session with no events and no reason is reported, not retired", async () => {
    store(AGENT, [session("s1", { events: [] })]);
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect(result.status).toBe("skipped");
    expect(result.reason).toContain("no transcript events");
    expect(loadEntry("done", "s1")).toBeNull();
    expect(loadEntry("pending", "s1")).toBeNull();
  });

  test("an ended session the store no longer has is skipped without a queue write", async () => {
    // OpenClaw deletes subagent and cron-run sessions, then fires session_end.
    store(AGENT, [session("other")]);
    const result = await enqueueStoreSession(cfg(), AGENT, "gone", { ended: true, env: env() });
    expect(result).toMatchObject({ session_id: "gone", status: "skipped", reason: SKIPPED_NOT_IN_STORE });
    expect(loadEntry("pending", "gone")).toBeNull();
    expect(loadEntry("done", "gone")).toBeNull();
    expect(loadEntry("failed", "gone")).toBeNull();
  });

  test("a session missing from the store without --ended is still an error", async () => {
    store(AGENT, [session("other")]);
    await expect(enqueueStoreSession(cfg(), AGENT, "gone", { env: env() })).rejects.toThrow(/no OpenClaw session gone/);
  });

  test("an undecodable session lands in failed with the session id and seq", async () => {
    const file = store(AGENT, [session("s1", { zstd: true })]);
    const rw = new Database(file);
    rw.query("UPDATE transcript_events SET event_zstd = ? WHERE seq = 1").run(new Uint8Array([1, 2, 3, 4]));
    rw.close();
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect(result.status).toBe("failed");
    expect(loadEntry("failed", "s1")?.result).toContain("s1#1");
    expect(loadEntry("pending", "s1")).toBeNull();
  });

  test("a headerless session lands in failed and the scan goes on to the next one", async () => {
    store(AGENT, [
      session("good", { updatedAt: Date.now() - 2000 }),
      session("headless", { events: [{ type: "message", message: { role: "user", content: "hi" } }], updatedAt: Date.now() - 1000 }),
    ]);
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(Object.fromEntries(results.map((r) => [r.session_id, r.status]))).toEqual({ good: "queued", headless: "failed" });
    expect(loadEntry("failed", "headless")?.result).toContain("cwd");
    expect(loadEntry("pending", "good")).not.toBeNull();
  });

  test("a rescan of an unchanged session leaves its pending entry alone", async () => {
    store(AGENT, [session("s1", { updatedAt: Date.now() - 60_000 })]);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    const before = loadEntry("pending", "s1");
    const again = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(again.map((r) => [r.status, r.reason])).toEqual([["skipped", "unchanged since queued"]]);
    expect(loadEntry("pending", "s1")).toEqual(before);
  });

  test("a rescan after new events refreshes the entry", async () => {
    const file = store(AGENT, [session("s1", { updatedAt: Date.now() - 60_000 })]);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    const before = loadEntry("pending", "s1")!;
    appendEvents(file, "s1", [{ type: "message", message: { role: "user", content: "more" } }], Date.now() + 1000);
    const again = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(again[0]!.status).toBe("updated");
    expect(loadEntry("pending", "s1")!.stops).toBe(before.stops + 1);
  });

  test("a window the store closed is queued as ended", async () => {
    store(AGENT, [session("s1", { endedAt: Date.now() - 1000, updatedAt: Date.now() - 2000 })]);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(loadEntry("pending", "s1")?.ended).toBe(true);
  });

  test("scan only queues allowlisted agents", async () => {
    store(AGENT, [session("sf1"), session("sf2", { updatedAt: 1_760_000_001_000 })]);
    store("inkitt", [session("ik1")]);
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(results.map((r) => r.session_id)).toEqual(["sf2", "sf1"]);
    expect(results.every((r) => r.status === "queued")).toBe(true);
    expect(loadEntry("pending", "ik1")).toBeNull();
  });

  test("scan reports an agent without a store as an error", async () => {
    store(AGENT, [session("sf1")]);
    const results = await scanStore(cfg(), { agents: [AGENT, "ghost"], maxAgeHours: 0, env: env() });
    const ghost = results.find((r) => r.status === "error");
    expect(ghost?.reason).toContain(agentStoreFile("ghost", env()));
    expect(results.some((r) => r.session_id === "sf1" && r.status === "queued")).toBe(true);
  });

  test("scan honors the age window", async () => {
    const now = Date.now();
    store(AGENT, [session("old", { updatedAt: now - 5 * 3_600_000 }), session("new", { updatedAt: now - 60_000 })]);
    const results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 1, env: env() });
    expect(results.map((r) => r.session_id)).toEqual(["new"]);
  });

  test("queue entry points at the materialized file", async () => {
    store(AGENT, [session("s1")]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, world: "default", env: env() });
    const entry = loadEntry("pending", "s1")!;
    expect(entry.transcript_path).toBe(materializedFile(AGENT, "s1"));
    expect(entry.world).toBe("default");
    expect(entry.world_forced).toBe(true);
    expect(entry.cwd).toBe(work);
    expect(entry.ended).toBe(true);
  });

  test("worker reads a materialized session end to end", async () => {
    store(AGENT, [session("s1")]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    const entry = loadEntry("pending", "s1")!;
    const pack = evidencePack(entry.transcript_path, entry.cwd);
    expect(pack.counts.user_prompts).toBeGreaterThanOrEqual(1);
  });
});

describe("tool_uses", () => {
  const call = (id: string, name: string, args: Record<string, unknown>) => ({ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id, name, arguments: args }] } });

  test("a store enqueue counts the toolCall blocks of the materialized transcript", async () => {
    const file = store(AGENT, [session("s1", { events: [...sampleEvents("s1", work), call("t1", "exec", { command: "ls" }), call("t2", "read", { path: "/x/SKILL.md" })], updatedAt: Date.now() - 2000 })]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect(loadEntry("pending", "s1")?.tool_uses).toBe(2);
    appendEvents(file, "s1", [call("t3", "exec", { command: "pwd" })], Date.now() + 1000);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect(loadEntry("pending", "s1")?.tool_uses).toBe(3);
  });
});

describe("review fixes", () => {
  // The worker holds this lock across its generation compare and terminal
  // move (packages/worker/src/index.ts moveToTerminal).
  function holdSessionLock(sessionId: string): string {
    const dir = join(paths.sessionDir(sessionId), "lock.lockdir");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pid"), `${process.pid}\n`);
    return dir;
  }

  test("enqueue does not write the pending row while the worker holds the session lock", async () => {
    store(AGENT, [session("s1", { updatedAt: Date.now() - 60_000 })]);
    const file = agentStoreFile(AGENT, env());
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    const before = loadEntry("pending", "s1");
    appendEvents(file, "s1", [{ type: "message", message: { role: "user", content: "more" } }], Date.now() + 1000);
    const lock = holdSessionLock("s1");
    try {
      await expect(enqueueStoreSession(cfg(), AGENT, "s1", { ended: true, env: env() })).rejects.toThrow(DirLockTimeout);
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
    expect(loadEntry("pending", "s1")).toEqual(before);
  });

  test("a scan skips a session whose lock is held and queues the rest", async () => {
    store(AGENT, [session("busy", { updatedAt: Date.now() - 2000 }), session("free", { updatedAt: Date.now() - 1000 })]);
    const lock = holdSessionLock("busy");
    let results;
    try {
      results = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
    const byId = Object.fromEntries(results.map((r) => [r.session_id, r]));
    expect(byId["busy"]).toMatchObject({ status: "skipped", reason: "session locked by another writer, retried next scan" });
    expect(byId["free"]!.status).toBe("queued");
    expect(loadEntry("pending", "busy")).toBeNull();
    expect(loadEntry("pending", "free")).not.toBeNull();
    // The skip leaves nothing behind: the next scan queues it.
    const again = Object.fromEntries((await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() })).map((r) => [r.session_id, r.status]));
    expect(again["busy"]).toBe("queued");
  });

  test("an older snapshot is not published over a newer one", () => {
    const file = store(AGENT, [session("s1")]);
    const stale = windowOf(open(file), "s1");
    appendEvents(file, "s1", [{ type: "message", message: { role: "user", content: "newer" } }], 1_760_000_060_000);
    const db = open(file);
    materializeSession(db, AGENT, windowOf(db, "s1"));
    materializeSession(db, AGENT, stale);
    expect(statSync(materializedFile(AGENT, "s1")).mtimeMs).toBe(1_760_000_060_000);
  });

  test("an unchanged snapshot does not rewrite the transcript", () => {
    const file = store(AGENT, [session("s1")]);
    const db = open(file);
    materializeSession(db, AGENT, windowOf(db, "s1"));
    const ino = statSync(materializedFile(AGENT, "s1")).ino;
    materializeSession(db, AGENT, windowOf(db, "s1"));
    expect(statSync(materializedFile(AGENT, "s1")).ino).toBe(ino);
  });

  test("a decode failure moves a queued older snapshot to failed", async () => {
    const file = store(AGENT, [session("s1", { zstd: true })]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect(loadEntry("pending", "s1")).not.toBeNull();
    const rw = new Database(file);
    rw.query("UPDATE transcript_events SET event_zstd = ? WHERE seq = 1").run(new Uint8Array([1, 2, 3, 4]));
    rw.close();
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect([result.status, loadEntry("pending", "s1"), loadEntry("failed", "s1")?.result]).toEqual(["failed", null, expect.stringContaining("s1#1")]);
  });

  test("a decode failure on a reflected session is reported as an error", async () => {
    const file = store(AGENT, [session("s1", { zstd: true })]);
    await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    const entry = loadEntry("pending", "s1")!;
    writeEntry("done", { ...entry, result: "reflected" });
    rmSync(join(paths.queueDir("pending"), "s1.json"));
    const rw = new Database(file);
    rw.query("UPDATE transcript_events SET event_zstd = ? WHERE seq = 1").run(new Uint8Array([1, 2, 3, 4]));
    rw.close();
    const result = await enqueueStoreSession(cfg(), AGENT, "s1", { env: env() });
    expect([result.status, result.reason]).toEqual(["error", expect.stringContaining("s1#1")]);
  });

  test("an unchanged session retired below min_tool_uses is not queued again", async () => {
    store(AGENT, [session("s1", { endedAt: Date.now() - 1000, updatedAt: Date.now() - 2000 })]);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    const entry = loadEntry("pending", "s1")!;
    writeEntry("done", { ...entry, result: SKIPPED_BELOW_MIN_TOOL_USES });
    rmSync(join(paths.queueDir("pending"), "s1.json"));
    const again = await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    expect([again[0]!.status, loadEntry("pending", "s1")]).toEqual(["skipped", null]);
  });

  test("a session retired below min_tool_uses that grew is queued again", async () => {
    const file = store(AGENT, [session("s1", { updatedAt: Date.now() - 2000 })]);
    await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() });
    const entry = loadEntry("pending", "s1")!;
    writeEntry("done", { ...entry, result: SKIPPED_BELOW_MIN_TOOL_USES });
    rmSync(join(paths.queueDir("pending"), "s1.json"));
    appendEvents(file, "s1", [{ type: "message", message: { role: "user", content: "more" } }], Date.now() + 1000);
    expect((await scanStore(cfg(), { agents: [AGENT], maxAgeHours: 0, env: env() }))[0]!.status).toBe("queued");
  });

  test("an automatic enqueue keeps an explicitly forced world", async () => {
    const multi = Config.parse({ worlds: [{ name: "default" }, { name: "gateway" }] });
    store(AGENT, [session("s1", { updatedAt: Date.now() - 60_000 })]);
    const file = agentStoreFile(AGENT, env());
    await enqueueStoreSession(multi, AGENT, "s1", { world: "gateway", env: env() });
    appendEvents(file, "s1", [{ type: "message", message: { role: "user", content: "more" } }], Date.now() + 1000);
    const result = await enqueueStoreSession(multi, AGENT, "s1", { ended: true, env: env() });
    const entry = loadEntry("pending", "s1")!;
    expect([result.world, entry.world, entry.world_forced, entry.ended]).toEqual(["gateway", "gateway", true, true]);
  });

  test("transcripts are private to the user", () => {
    const old = process.umask(0o022);
    try {
      const file = store(AGENT, [session("s1")]);
      const db = open(file);
      materializeSession(db, AGENT, windowOf(db, "s1"));
    } finally {
      process.umask(old);
    }
    const out = materializedFile(AGENT, "s1");
    expect([statSync(out).mode & 0o777, statSync(dirname(out)).mode & 0o777, statSync(dirname(dirname(out))).mode & 0o777]).toEqual([0o600, 0o700, 0o700]);
  });
});
