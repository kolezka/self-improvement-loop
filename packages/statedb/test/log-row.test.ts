// Every SQLite writer of log_records stores ref and kind as JSON.parse reads
// the stored body: the last value of a duplicated key, null when not a string.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendRecord, closeState, readRecords, replaceStream, STREAMS, usageCompactionCandidates } from "../src/index.ts";
import { REPAIR_ROWS_PER_TXN } from "../src/retention.ts";
import { closeHookDb, hookWrite } from "../src/hook.ts";
import { deriveColumns, StoredRecord } from "../src/log-row.ts";
import { openState } from "../src/testing.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-log-row-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  try {
    closeHookDb();
    closeState();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

interface Row {
  stream: string;
  ref: string | null;
  kind: string | null;
  body: string;
}

test("legacy import, spill import, append, replace and the hook all derive ref and kind from the last key", () => {
  const legacy = STREAMS.usage_events.legacyPath(null);
  mkdirSync(join(`${legacy}.spill`), { recursive: true });
  writeFileSync(legacy, '{"ref":"legacy:a","ref":"legacy:b","kind":"skill"}\n');
  writeFileSync(join(`${legacy}.spill`, "0001.jsonl"), '{"ref":"spill:a","ref":"spill:b","kind":"x","kind":"hook_run"}\n');
  // The first open imports both, the sealed spill segment first.
  expect(readRecords("usage_events", "strict").records).toHaveLength(2);

  appendRecord("usage_events", { ref: 7, kind: "skill" });
  replaceStream("critic", '{"ref":"replace:a","ref":"replace:b","kind":{"k":1}}\n', "bundle", true);
  expect(hookWrite("usage_events", [{ ref: "hook:a", kind: "hook_run" }])).toBe("db");

  const rows = openState().query("SELECT stream, ref, kind, body FROM log_records ORDER BY id").all() as Row[];
  expect(rows.map(({ stream, ref, kind }) => ({ stream, ref, kind }))).toEqual([
    { stream: "usage_events", ref: "spill:b", kind: "hook_run" },
    { stream: "usage_events", ref: "legacy:b", kind: "skill" },
    { stream: "usage_events", ref: null, kind: "skill" },
    { stream: "critic", ref: "replace:b", kind: null },
    { stream: "usage_events", ref: "hook:a", kind: "hook_run" },
  ]);
  // The invariant itself, for every row whatever wrote it.
  for (const row of rows) {
    const stored = StoredRecord.fromText(row.body);
    if (typeof stored === "string") throw new Error(`row body is ${stored}`);
    const d = deriveColumns(stored, null);
    expect({ ref: row.ref, kind: row.kind }).toEqual({ ref: d.ref, kind: d.kind });
  }
});

test("the hook derives ref and kind from the body it stores, not the object it was given", () => {
  openState();
  const record = { ts: "2026-01-01T00:00:00Z", ref: "skill:x", kind: "skill", toJSON: () => ({ ts: "2026-01-01T00:00:00Z", ref: "skill:y", kind: "hook_run" }) };
  expect(hookWrite("usage_events", [record])).toBe("db");
  const rows = openState().query("SELECT ref, kind, body FROM log_records").all() as Row[];
  expect(rows.map(({ ref, kind }) => ({ ref, kind }))).toEqual([{ ref: "skill:y", kind: "hook_run" }]);
});

// What f268486 (schema 4) inserts, word for word. A process that opened its
// handle before another one migrated keeps using it.
const V4_INSERT = "INSERT INTO log_records (stream, ts, world, body, recorded_at, import_id) VALUES (?, ?, ?, ?, ?, NULL)";

test("rows a schema 4 writer adds after the migration count by their own ref in compaction", () => {
  appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:a" });
  const old = openState().query(V4_INSERT);
  for (const record of [
    { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:b" },
    { ts: "2026-01-02T00:00:00Z", world: "alpha", ref: "skill:a" },
  ]) {
    old.run("usage_events", record.ts, record.world, JSON.stringify(record), "r");
  }
  const ids = (openState().query("SELECT id FROM log_records ORDER BY id").all() as { id: number }[]).map((r) => r.id);
  // skill:a has a newer row, so its older one goes; skill:b's only row stays.
  expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!]);
  const rows = openState().query("SELECT ref FROM log_records ORDER BY id").all() as { ref: string | null }[];
  expect(rows.map((r) => r.ref)).toEqual(["skill:a", "skill:b", "skill:a"]);
});

test("a schema 4 backlog past the repair bound at the last snapshot skips compaction; the next run completes it", () => {
  appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:a" });
  const db = openState();
  const old = db.query(V4_INSERT);
  const oldRow = (day: number): void => {
    const record = { ts: `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`, world: "alpha", ref: "skill:a" };
    old.run("usage_events", record.ts, record.world, JSON.stringify(record), "r");
  };
  const pending = (): number => (db.query("SELECT count(*) AS n FROM log_records WHERE cols IS NULL").get() as { n: number }).n;
  const run = db.run;
  let snapshots = 0;
  let before = 0;
  let largestRepair = 0;
  // Before each read snapshot an old writer adds rows: one, one, then a
  // backlog past the repair bound. Each write transaction is measured.
  db.run = ((sql: string, ...args: unknown[]) => {
    if (sql === "BEGIN") {
      snapshots += 1;
      if (snapshots <= 2) oldRow(snapshots + 1);
      else if (snapshots === 3) for (let i = 0; i < REPAIR_ROWS_PER_TXN * 5; i++) oldRow(3);
    }
    if (sql === "BEGIN IMMEDIATE") before = pending();
    const out = (run as (...a: unknown[]) => unknown).call(db, sql, ...args);
    if (sql === "COMMIT" && before > 0) {
      largestRepair = Math.max(largestRepair, before - pending());
      before = 0;
    }
    return out;
  }) as typeof db.run;
  let candidates: number[];
  try {
    candidates = usageCompactionCandidates("2026-06-01T00:00:00Z", new Map());
  } finally {
    db.run = run;
  }
  // Skipped: nothing to delete this run, and no write transaction repaired past the bound.
  expect(candidates).toEqual([]);
  expect(largestRepair).toBeLessThanOrEqual(REPAIR_ROWS_PER_TXN);
  expect(snapshots).toBe(3);
  expect(pending()).toBe(REPAIR_ROWS_PER_TXN * 5);
  // The next run, with no writer racing, repairs in bounded batches and completes.
  const ids = (db.query("SELECT id FROM log_records ORDER BY id").all() as { id: number }[]).map((r) => r.id);
  expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual(ids.slice(0, -1));
  expect(pending()).toBe(0);
});
