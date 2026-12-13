// Operation-level retention functions, on the branches the feedback suites do
// not pin: exact chunk boundaries, the floor boundary on the candidate reads,
// per-world trims and the world listing.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  closeState,
  deleteRecordIds,
  nudgeFireTrimCandidates,
  type Stream,
  streamWorlds,
  TRIM_CHUNK_ROWS,
  trimStream,
  usageCompactionCandidates,
} from "../src/index.ts";
import { openState } from "../src/testing.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-retention-"));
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

/** Insert `n` rows in one transaction and return their ids, ascending. */
function seed(stream: Stream, n: number, body: (i: number) => Record<string, unknown> = () => ({})): number[] {
  const db = openState();
  const insert = db.query("INSERT INTO log_records (stream, ts, world, body, recorded_at) VALUES (?, ?, ?, ?, '2026-01-01T00:00:00Z') RETURNING id");
  const ids: number[] = [];
  db.transaction(() => {
    for (let i = 0; i < n; i++) {
      const record = body(i);
      const ts = typeof record["ts"] === "string" ? record["ts"] : null;
      const world = typeof record["world"] === "string" ? record["world"] : null;
      ids.push((insert.get(stream, ts, world, JSON.stringify(record)) as { id: number }).id);
    }
  })();
  return ids;
}

const idsOf = (stream: Stream): number[] =>
  (openState().query("SELECT id FROM log_records WHERE stream = ? ORDER BY id").all(stream) as { id: number }[]).map((r) => r.id);

/** Run `fn` and count the BEGIN IMMEDIATE statements it issues on the state
 * handle, calling `onCommit` after each COMMIT. */
function countBegins(fn: () => number, onCommit: () => void = () => {}): { result: number; begins: number } {
  const db = openState();
  const run = db.run;
  let begins = 0;
  db.run = ((sql: string, ...args: unknown[]) => {
    if (sql === "BEGIN IMMEDIATE") begins += 1;
    const out = (run as (...a: unknown[]) => unknown).call(db, sql, ...args);
    if (sql === "COMMIT") onCommit();
    return out;
  }) as typeof db.run;
  try {
    return { result: fn(), begins };
  } finally {
    db.run = run;
  }
}

describe("deleteRecordIds", () => {
  test("is the D11 chunk size", () => {
    expect(TRIM_CHUNK_ROWS).toBe(1000);
  });

  test("exactly TRIM_CHUNK_ROWS ids commit in one transaction, one more in two", () => {
    const ids = seed("nudge_fires", TRIM_CHUNK_ROWS + 1);
    const one = countBegins(() => deleteRecordIds("nudge_fires", ids.slice(0, TRIM_CHUNK_ROWS)));
    expect(one).toEqual({ result: TRIM_CHUNK_ROWS, begins: 1 });
    expect(idsOf("nudge_fires")).toEqual(ids.slice(TRIM_CHUNK_ROWS));

    const more = seed("nudge_fires", TRIM_CHUNK_ROWS);
    // Rows left after each COMMIT: the first transaction takes a full chunk, not more.
    const left: number[] = [];
    const two = countBegins(() => deleteRecordIds("nudge_fires", [...ids.slice(TRIM_CHUNK_ROWS), ...more]), () => left.push(idsOf("nudge_fires").length));
    expect(two).toEqual({ result: TRIM_CHUNK_ROWS + 1, begins: 2 });
    expect(left).toEqual([1, 0]);
    expect(idsOf("nudge_fires")).toEqual([]);
  });

  test("no ids opens no transaction", () => {
    seed("nudge_fires", 3);
    expect(countBegins(() => deleteRecordIds("nudge_fires", []))).toEqual({ result: 0, begins: 0 });
  });

  test("an id of another stream is not deleted", () => {
    const hook = seed("hook_runs", 2);
    const fires = seed("nudge_fires", 2);
    expect(deleteRecordIds("nudge_fires", [...hook, fires[0]!])).toBe(1);
    expect(idsOf("hook_runs")).toEqual(hook);
    expect(idsOf("nudge_fires")).toEqual([fires[1]!]);
  });
});

describe("trimStream", () => {
  test("exactly TRIM_CHUNK_ROWS rows past the bound: one deleting chunk, then an empty one", () => {
    const ids = seed("hook_runs", TRIM_CHUNK_ROWS + 5);
    expect(countBegins(() => trimStream("hook_runs", null, 5))).toEqual({ result: TRIM_CHUNK_ROWS, begins: 2 });
    expect(idsOf("hook_runs")).toEqual(ids.slice(TRIM_CHUNK_ROWS));
  });

  test("one row more than a chunk: two deleting chunks, then an empty one", () => {
    const ids = seed("hook_runs", TRIM_CHUNK_ROWS + 6);
    expect(countBegins(() => trimStream("hook_runs", null, 5))).toEqual({ result: TRIM_CHUNK_ROWS + 1, begins: 3 });
    expect(idsOf("hook_runs")).toEqual(ids.slice(TRIM_CHUNK_ROWS + 1));
  });

  test("a per-world trim keeps the newest of that world only and leaves other worlds and streams alone", () => {
    const a = seed("payload_samples", 4, () => ({ world: "a" }));
    const b = seed("payload_samples", 4, () => ({ world: "b" }));
    const hook = seed("hook_runs", 4);
    expect(trimStream("payload_samples", "a", 1)).toBe(3);
    expect(idsOf("payload_samples")).toEqual([a[3]!, ...b]);
    expect(idsOf("hook_runs")).toEqual(hook);
  });

  test("a stream within its bound deletes nothing", () => {
    const ids = seed("hook_runs", 3);
    expect(trimStream("hook_runs", null, 3)).toBe(0);
    expect(idsOf("hook_runs")).toEqual(ids);
  });
});

describe("candidate reads apply the floor as id <= floor", () => {
  test("nudge fires: a synced world's row at the floor is a candidate, the next is not; unsynced worlds are", () => {
    const a = seed("nudge_fires", 4, () => ({ world: "a" }));
    const b = seed("nudge_fires", 2, () => ({ world: "b" }));
    seed("nudge_fires", 1, () => ({ world: "a" })); // the newest, inside the bound
    const floors = new Map([["a", a[1]!]]);
    expect(nudgeFireTrimCandidates(1, floors)).toEqual([a[0]!, a[1]!, ...b]);
    // Without floors every row past the bound is a candidate.
    expect(nudgeFireTrimCandidates(1, new Map())).toEqual([...a, ...b]);
    // A read only.
    expect(idsOf("nudge_fires")).toHaveLength(7);
  });

  test("usage events: the floor keeps a synced world's old rows above it; empty floors take the SQL-only path", () => {
    const old = "2020-01-01T00:00:00Z";
    const cutoff = "2025-01-01T00:00:00Z";
    // Three old rows on one ref per world: the newest of each (world, ref) stays.
    const a = seed("usage_events", 3, (i) => ({ world: "a", ref: "r", ts: `2020-01-0${i + 1}T00:00:00Z` }));
    const b = seed("usage_events", 3, (i) => ({ world: "b", ref: "r", ts: `2020-01-0${i + 1}T00:00:00Z` }));
    const hookRun = seed("usage_events", 1, () => ({ world: "a", kind: "hook_run", ts: old }));
    const noTs = seed("usage_events", 1, () => ({ world: "b", ref: "r" }));
    const all = [a[0]!, a[1]!, b[0]!, b[1]!, ...hookRun, ...noTs];
    expect(usageCompactionCandidates(cutoff, new Map())).toEqual(all);
    expect(usageCompactionCandidates(cutoff, new Map([["a", a[0]!]]))).toEqual([a[0]!, b[0]!, b[1]!, ...noTs]);
    expect(usageCompactionCandidates(cutoff, new Map([["a", hookRun[0]!]]))).toEqual(all);
    expect(idsOf("usage_events")).toHaveLength(8);
  });
});

describe("streamWorlds", () => {
  test("lists each non-null world of the stream once, and only that stream", () => {
    seed("payload_samples", 2, () => ({ world: "a" }));
    seed("payload_samples", 1, () => ({ world: "b" }));
    seed("payload_samples", 1);
    seed("hook_runs", 1, () => ({ world: "c" }));
    expect(streamWorlds("payload_samples").sort()).toEqual(["a", "b"]);
    expect(streamWorlds("nudge_fires")).toEqual([]);
  });
});
