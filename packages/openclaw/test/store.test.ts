import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  agentStoreFile,
  checkSchema,
  listWindows,
  openStore,
  readSessionEvents,
  sessionSource,
  TranscriptDecodeError,
  TranscriptSchemaError,
} from "../src/store.ts";
import { buildStore, freezeSession, type FixtureSession } from "./fixtures/store.ts";

let tmp: string;
let file: string;
const opened: Database[] = [];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-oc-store-"));
  file = join(tmp, "openclaw-agent.sqlite");
});

afterEach(() => {
  for (const db of opened.splice(0)) db.close();
  rmSync(tmp, { recursive: true, force: true });
});

function open(): Database {
  const db = openStore(file);
  opened.push(db);
  return db;
}

const EVENTS = [
  { type: "session", id: "s1", cwd: "/work" },
  { type: "message", message: { role: "user", content: "hello" } },
];

function session(over: Partial<FixtureSession> = {}): FixtureSession {
  return { id: "s1", key: "agent:software-factory:s1", events: EVENTS, updatedAt: 1_700_000_000_000, ...over };
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

describe("store reader", () => {
  test("reads plain events in seq order", () => {
    buildStore(file, [session()]);
    const db = open();
    checkSchema(db);
    const events = [...readSessionEvents(db, "s1")];
    expect(events.map((e) => e["type"])).toEqual(["session", "message"]);
    expect(events).toEqual(EVENTS);
  });

  test("decodes zstd events", () => {
    buildStore(file, [session({ zstd: true })]);
    expect([...readSessionEvents(open(), "s1")]).toEqual(EVENTS);
  });

  test("follows the active branch", () => {
    const events = [0, 1, 2, 3].map((n) => ({ type: "message", n, message: { role: "user", content: `m${n}` } }));
    buildStore(file, [session({ events, active: [0, 1, 3] })]);
    expect([...readSessionEvents(open(), "s1")].map((e) => e["n"])).toEqual([0, 1, 3]);
  });

  test("an active-branch pointer to a missing event fails loud", () => {
    const events = [0, 1, 2].map((n) => ({ type: "message", n, message: { role: "user", content: `m${n}` } }));
    buildStore(file, [session({ events, active: [0, 7, 2] })]);
    expect(() => [...readSessionEvents(open(), "s1")]).toThrow(TranscriptDecodeError);
    expect(() => [...readSessionEvents(open(), "s1")]).toThrow(/s1#7/);
  });

  test("keeps the session header when the active branch leaves it out", () => {
    // OpenClaw 2026.11.5 starts the active branch at seq 1; the header at seq 0
    // is not listed, and it is the only event that carries the cwd.
    const header = { type: "session", version: 4, id: "s1", cwd: "/work" };
    const events = [header, ...[1, 2, 3].map((n) => ({ type: "message", n, message: { role: "user", content: `m${n}` } }))];
    buildStore(file, [session({ events, active: [1, 3] })]);
    const read = [...readSessionEvents(open(), "s1")];
    expect(read[0]).toEqual(header);
    expect(read.slice(1).map((e) => e["n"])).toEqual([1, 3]);
  });

  test("reports a session with events", () => {
    buildStore(file, [session()]);
    expect(sessionSource(open(), "s1")).toEqual({ kind: "events" });
  });

  test("reports a session in cold storage, whose emptied rows are still there", () => {
    buildStore(file, [session()]);
    freezeSession(file, "s1");
    expect(sessionSource(open(), "s1")).toEqual({ kind: "cold" });
  });

  test("reports a missing session", () => {
    buildStore(file, [session()]);
    expect(sessionSource(open(), "nope")).toEqual({ kind: "missing" });
  });

  test("fails loud on a missing column", () => {
    buildStore(file, [session()], { omitEventColumns: ["event_zstd"] });
    const db = open();
    let caught: unknown = null;
    try {
      checkSchema(db);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(TranscriptSchemaError);
    const err = caught as TranscriptSchemaError;
    expect(err.table).toBe("transcript_events");
    expect(err.column).toBe("event_zstd");
    expect(err.message).toContain("event_zstd");
  });

  test("fails loud when session_windows lacks started_at, which both readers select", () => {
    buildStore(file, [session()]);
    const rw = new Database(file);
    rw.run("ALTER TABLE session_windows DROP COLUMN started_at");
    rw.close();
    let caught: unknown = null;
    try {
      checkSchema(open());
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(TranscriptSchemaError);
    expect((caught as TranscriptSchemaError).column).toBe("started_at");
  });

  test("an agent id that could leave the agents dir is refused", () => {
    for (const bad of ["../other", "a/b", "..", ".hidden", "", "a\\b"]) {
      expect(() => agentStoreFile(bad, {})).toThrow(/invalid OpenClaw agent id/);
    }
    expect(agentStoreFile("software-factory", { OPENCLAW_CONFIG_DIR: "/oc" })).toBe("/oc/agents/software-factory/agent/openclaw-agent.sqlite");
  });

  test("fails loud on an undecodable row", () => {
    buildStore(file, [session({ zstd: true })]);
    const rw = new Database(file);
    rw.query("UPDATE transcript_events SET event_zstd = ? WHERE session_id = 's1' AND seq = 1").run(new Uint8Array([9, 8, 7, 6, 5, 4]));
    rw.close();
    const it = readSessionEvents(open(), "s1");
    expect(it.next().value).toEqual(EVENTS[0]!);
    let caught: unknown = null;
    try {
      it.next();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(TranscriptDecodeError);
    const err = caught as TranscriptDecodeError;
    expect(err.sessionId).toBe("s1");
    expect(err.seq).toBe(1);
    expect(err.message).toContain("s1");
  });

  test("fails loud on a row that decodes to invalid JSON", () => {
    buildStore(file, [session()]);
    const rw = new Database(file);
    rw.query("UPDATE transcript_events SET event_json = '{not json' WHERE session_id = 's1' AND seq = 0").run();
    rw.close();
    expect(() => [...readSessionEvents(open(), "s1")]).toThrow(TranscriptDecodeError);
  });

  test("opens read only", () => {
    buildStore(file, [session()]);
    const before = sha256(file);
    const db = open();
    expect(() => db.run("INSERT INTO session_windows (session_id, session_key) VALUES ('x', 'y')")).toThrow();
    db.close();
    opened.length = 0;
    expect(sha256(file)).toBe(before);
  });

  // The store is opened by plain path: Linux bun's SQLite ignores `file:` URIs,
  // and a URI would also cut the path at `?` or `#`.
  test("opens a store whose path contains URI characters", () => {
    const dir = join(tmp, "a?b#c%20d");
    mkdirSync(dir);
    file = join(dir, "openclaw-agent.sqlite");
    buildStore(file, [session()]);
    expect([...readSessionEvents(open(), "s1")]).toEqual(EVENTS);
  });

  test("a missing store file throws with the path", () => {
    const missing = join(tmp, "nope.sqlite");
    expect(() => openStore(missing)).toThrow(missing);
  });

  test("lists windows since a time", () => {
    buildStore(file, [
      session({ id: "old", updatedAt: 1000 }),
      session({ id: "mid", updatedAt: 2000 }),
      session({ id: "new", updatedAt: 3000 }),
    ]);
    const windows = listWindows(open(), 1500);
    expect(windows.map((w) => w.session_id)).toEqual(["new", "mid"]);
    expect(windows[0]!.transcript_updated_at).toBe(3000);
  });

  test("agentStoreFile is under the OpenClaw agents dir", () => {
    expect(agentStoreFile("software-factory", { OPENCLAW_CONFIG_DIR: tmp })).toBe(
      join(tmp, "agents", "software-factory", "agent", "openclaw-agent.sqlite"),
    );
  });
});
