// Retention on a schema 5 database next to processes that may still run
// schema 4 code on a handle they opened before the migration, and next to
// writers that hold the lock.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paths, StateReadError } from "@sil/core";
import { appendRecord, closeState, deleteRecordIds, nudgeFireTrimCandidates, readRecords, replaceStream, usageCompactionCandidates } from "../src/index.ts";
import { openState } from "../src/testing.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-retention-v5-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  try {
    closeState();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

const CUTOFF = "2026-06-01T00:00:00Z";

// What f268486 (schema 4) runs, word for word: its insert, its compaction
// candidates (json_extract, first duplicated key wins) and its delete by id.
const V4_INSERT = "INSERT INTO log_records (stream, ts, world, body, recorded_at, import_id) VALUES (?, ?, ?, ?, ?, NULL)";
const V4_CANDIDATES = `
SELECT id FROM log_records WHERE stream = 'usage_events' AND (
  json_extract(body, '$.kind') = 'hook_run'
  OR ts IS NULL
  OR (ts < ?1 AND id NOT IN (
    SELECT id FROM (
      SELECT id, row_number() OVER (PARTITION BY world, json_extract(body, '$.ref') ORDER BY ts DESC, id DESC) AS rank
      FROM log_records
      WHERE stream = 'usage_events' AND ts IS NOT NULL AND json_extract(body, '$.kind') IS NOT 'hook_run'
    ) WHERE rank = 1
  ))
)
ORDER BY id`;
const V4_DELETE = "DELETE FROM log_records WHERE stream = ?2 AND id IN (SELECT value FROM json_each(?1))";

const rowCount = (db: Database, stream: string): number =>
  (db.query("SELECT count(*) AS n FROM log_records WHERE stream = ?").get(stream) as { n: number }).n;

test("a schema 4 handle cannot delete log rows after the migration; schema 5 compaction still can", () => {
  const jsonl = [
    '{"ts":"2026-01-01T00:00:00Z","world":"w","ref":"collides","ref":"unique"}',
    '{"ts":"2026-01-02T00:00:00Z","world":"w","ref":"collides"}',
  ];
  // A bundle restore, as the reviewer used.
  replaceStream("usage_events", jsonl.join("\n"), "bundle", true);
  const db = openState();
  // A schema 4 worker picks the "unique" row: its first key collides.
  const v4Ids = (db.query(V4_CANDIDATES).all(CUTOFF) as { id: number }[]).map((r) => r.id);
  expect(v4Ids).toHaveLength(1);
  let error: unknown = null;
  db.run("BEGIN IMMEDIATE");
  try {
    db.query(V4_DELETE).run(JSON.stringify(v4Ids), "usage_events");
    db.run("COMMIT");
  } catch (caught) {
    error = caught;
  } finally {
    if (db.inTransaction) db.run("ROLLBACK");
  }
  expect(String((error as Error | null)?.message)).toContain("log_records delete needs schema v5 or newer");
  expect(rowCount(db, "usage_events")).toBe(2);
  // Schema 5 reads the last key: both rows are the only one of their ref.
  expect(usageCompactionCandidates(CUTOFF, new Map())).toEqual([]);
  // And a schema 5 delete goes through.
  appendRecord("usage_events", { ts: "2026-01-03T00:00:00Z", world: "w", ref: "unique" });
  const ids = usageCompactionCandidates(CUTOFF, new Map());
  expect(ids).toHaveLength(1);
  expect(deleteRecordIds("usage_events", ids)).toBe(1);
  expect(readRecords("usage_events", "strict").records.map((r) => r["ref"])).toEqual(["collides", "unique"]);
});

test("with nothing to repair, compaction reads while another connection holds the write lock", () => {
  appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "w", ref: "a" });
  appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "w", ref: "a" });
  const db = openState();
  db.run("PRAGMA busy_timeout = 50");
  const other = new Database(paths.loopStateDb());
  try {
    other.run("BEGIN IMMEDIATE");
    const first = (db.query("SELECT min(id) AS id FROM log_records").get() as { id: number }).id;
    expect(usageCompactionCandidates(CUTOFF, new Map())).toEqual([first]);
    expect(deleteRecordIds("usage_events", [])).toBe(0);
  } finally {
    other.run("ROLLBACK");
    other.close();
  }
});

test("repair touches only usage rows, at most a bounded batch per write transaction", () => {
  const db = openState();
  const old = db.query(V4_INSERT);
  db.run("BEGIN IMMEDIATE");
  for (let i = 0; i < 2500; i++) {
    const record = { ts: "2026-01-01T00:00:00Z", world: "w", ref: `r${i % 2}` };
    old.run("usage_events", record.ts, record.world, JSON.stringify(record), "r");
  }
  for (let i = 0; i < 3000; i++) old.run("hook_runs", null, null, JSON.stringify({ i }), "r");
  db.run("COMMIT");
  const run = db.run;
  let begins = 0;
  db.run = ((sql: string, ...args: unknown[]) => {
    if (sql === "BEGIN IMMEDIATE") begins += 1;
    return (run as (...a: unknown[]) => unknown).call(db, sql, ...args);
  }) as typeof db.run;
  let candidates: number[];
  try {
    candidates = usageCompactionCandidates(CUTOFF, new Map());
  } finally {
    db.run = run;
  }
  // Two refs, the newest of each by id stays.
  expect(candidates).toHaveLength(2498);
  const pending = (stream: string): number =>
    (db.query("SELECT count(*) AS n FROM log_records WHERE stream = ? AND cols IS NULL").get(stream) as { n: number }).n;
  expect(pending("usage_events")).toBe(0);
  expect(pending("hook_runs")).toBe(3000);
  expect(begins).toBe(3);
});

test("retention refuses, deleting nothing, when a row id is past 2^53", () => {
  for (let i = 0; i < 3; i++) appendRecord("nudge_fires", { world: "w", i });
  appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "w", ref: "a" });
  appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "w", ref: "a" });
  const db = openState();
  const last = (db.query("SELECT max(id) AS id FROM log_records WHERE stream = 'nudge_fires'").get() as { id: number }).id;
  db.run(`UPDATE log_records SET id = 9007199254740993 WHERE id = ${last}`);
  // 9007199254740993 reads back as ...992, which a floor of ...992 would pass.
  const floors = new Map([["w", 9007199254740992]]);
  const caught = (fn: () => unknown): unknown => {
    try {
      fn();
    } catch (error) {
      return error;
    }
    return null;
  };
  const nudge = caught(() => nudgeFireTrimCandidates(0, floors));
  expect(nudge).toBeInstanceOf(StateReadError);
  expect((nudge as Error).message).toContain("above 2^53");
  const usage = caught(() => usageCompactionCandidates(CUTOFF, new Map()));
  expect(usage).toBeInstanceOf(StateReadError);
  expect((usage as Error).message).toContain("above 2^53");
  expect(caught(() => deleteRecordIds("nudge_fires", [9007199254740992]))).toBeInstanceOf(StateReadError);
  expect(rowCount(db, "nudge_fires")).toBe(3);
  expect(rowCount(db, "usage_events")).toBe(2);
});

test("retention refuses, deleting nothing, when a row id is below -2^53", () => {
  for (let i = 0; i < 3; i++) appendRecord("nudge_fires", { world: "w", i });
  appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "w", ref: "a" });
  appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "w", ref: "a" });
  const db = openState();
  const first = (db.query("SELECT min(id) AS id FROM log_records WHERE stream = 'nudge_fires'").get() as { id: number }).id;
  db.run(`UPDATE log_records SET id = -9007199254740993 WHERE id = ${first}`);
  const caught = (fn: () => unknown): unknown => {
    try {
      fn();
    } catch (error) {
      return error;
    }
    return null;
  };
  const nudge = caught(() => nudgeFireTrimCandidates(0, new Map()));
  expect(nudge).toBeInstanceOf(StateReadError);
  expect((nudge as Error).message).toContain("2^53");
  const usage = caught(() => usageCompactionCandidates(CUTOFF, new Map()));
  expect(usage).toBeInstanceOf(StateReadError);
  expect(rowCount(db, "nudge_fires")).toBe(3);
  expect(rowCount(db, "usage_events")).toBe(2);
});
