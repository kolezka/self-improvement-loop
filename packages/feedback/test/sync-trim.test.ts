// Rows of a synced world not yet exported to the sil-data branch survive the
// retention trim and usage compaction; exported rows go as before.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AliasSemanticConfig, StateWriteError, type Config, type World } from "@sil/core";
import { appendRecord, closeState, replaceStream, saveDoc, type Stream } from "@sil/statedb";
import { openState } from "@sil/statedb/testing";
import { compactUsageEvents, trimStreams } from "../src/index.ts";
import { setTrimBoundsForTest } from "@sil/feedback/testing";
import { restoreEnv, setSilDirs } from "../../transcript/test/fixture.ts";

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "sil-feedback-sync-trim-"));
  savedEnv = setSilDirs(tmpDir);
  setTrimBoundsForTest({ nudge_fires: 5 });
});

afterEach(() => {
  try {
    setTrimBoundsForTest(null);
    closeState();
  } finally {
    restoreEnv(savedEnv);
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

const NOW = new Date("2026-09-14T12:00:00.000Z");
const ago = (days: number, seconds = 0): string => new Date(NOW.getTime() - days * 86_400_000 - seconds * 1000).toISOString();

function world(name: string, synced: boolean): World {
  return {
    name,
    ...(synced && { sync: { enabled: true, machine_id: "desktop", push_interval_minutes: 30, curator: false } }),
    llm: "cloud",
    repos: [],
    target: null,
    layout: { skills_dir: "skills", nudges_dir: "nudges", agents_dir: "agents", rules_file: "RULES.md", ledger: "promotions.json" },
    remote: "none",
    rules_inject: true,
    outline: null,
    llm_config: null, claude_config_dir: null, skills_link_dir: null, skill_inventory_dirs: [],
  };
}

function cfg(worlds: World[]): Config {
  return { version: 1, worlds, promotion: { threshold: 3, per_run_cap: 3, max_rule_chars: 500,
    max_total_rule_chars: 12000, auto_merge: false, retire_after_days: 45, observe_min_sessions: 8, observe_max_days: 14, max_rewords: 2, escalate_ratio: 0.9 }, worker: { idle_minutes: 10, curriculum_interval_minutes: 60, curriculum_max_patterns: 6, curriculum_max_minutes: 15, reflect_max_sessions: 8, reflect_max_minutes: 20, reflect_max_age_days: 0, min_tool_uses: 6, auto_kick: false }, web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] }, alias_semantic: AliasSemanticConfig.parse({}), state: { backend: "sqlite", dsn_env: "SIL_STATE_DATABASE_DSN", schema: "sil" } };
}

/** Append `n` records and return their row ids, oldest first. */
function append(stream: Stream, n: number, record: (i: number) => Record<string, unknown>): number[] {
  for (let i = 0; i < n; i++) appendRecord(stream, record(i));
  const rows = openState().query("SELECT id FROM log_records WHERE stream = ? ORDER BY id DESC LIMIT ?").all(stream, n) as { id: number }[];
  return rows.map((r) => r.id).reverse();
}

const idsOf = (stream: Stream, world: string | null): number[] =>
  (openState().query("SELECT id FROM log_records WHERE stream = ? AND world IS ? ORDER BY id").all(stream, world) as { id: number }[]).map((r) => r.id);

function exported(world: string, floors: Record<string, number>, extra: Record<string, unknown> = {}): void {
  saveDoc("sync_state", world, {
    last_export: null, last_push: null, last_fetch: null, last_pull: null,
    exported: floors, worldless: {}, worldless_scanned: {}, quarantined: {},
    remote_seen: null, errors: { tree: null, export: null, push: null, fetch: null }, pull_error: null,
    ...extra,
  });
}

/** Raw JSONL lines through replaceStream, kept as written (duplicate keys included); returns their ids. */
function rawLines(stream: Stream, lines: string[]): number[] {
  replaceStream(stream, `${lines.join("\n")}\n`, "test", true);
  return (openState().query("SELECT id FROM log_records WHERE stream = ? ORDER BY id").all(stream) as { id: number }[]).map((r) => r.id);
}

const allIds = (stream: Stream): number[] =>
  (openState().query("SELECT id FROM log_records WHERE stream = ? ORDER BY id").all(stream) as { id: number }[]).map((r) => r.id);

/** Every DELETE of `stream` rows aborts with `message`, as a failing write would. */
function failDeletes(stream: Stream, message: string): void {
  openState().run(`CREATE TRIGGER fail_${stream} BEFORE DELETE ON log_records WHEN old.stream = '${stream}' BEGIN SELECT RAISE(ABORT, '${message}'); END`);
}

/** Run `fn` and return how many log_records statements it prepared that return a body column. */
function bodyReads(fn: () => unknown): number {
  const db = openState();
  const query = db.query.bind(db);
  let reads = 0;
  db.query = ((sql: string) => {
    const statement = query(sql);
    if (sql.includes("log_records") && statement.columnNames.includes("body")) reads += 1;
    return statement;
  }) as typeof db.query;
  try {
    fn();
  } finally {
    db.query = query;
  }
  return reads;
}

const thrown = (fn: () => unknown): Error => {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a throw");
};

/** A sync_state row that is not a JSON object: a strict read throws. */
function corruptSyncState(world: string): void {
  openState().query("INSERT INTO docs (name, world, body, updated_at) VALUES ('sync_state', ?, '[1]', ?)").run(world, NOW.toISOString());
}

const fire = (world: string | null) => (i: number): Record<string, unknown> => ({ ts: NOW.toISOString(), pattern: `p${i}`, ...(world !== null && { world }) });

describe("trimStreams keeps unexported rows of synced worlds", () => {
  test("no sync state yet: every row of the synced world survives; once exported, the oldest go", () => {
    const ids = append("nudge_fires", 10, fire("a"));
    const first = trimStreams(["a"]);
    expect(first.nudge_fires).toBe(0);
    expect(first.sync_state_errors).toEqual({});
    expect(idsOf("nudge_fires", "a")).toEqual(ids);

    exported("a", { nudge_fires: ids.at(-1)! });
    expect(trimStreams(["a"]).nudge_fires).toBe(5);
    expect(idsOf("nudge_fires", "a")).toEqual(ids.slice(5));
  });

  test("only rows at or below the exported floor are trimmed", () => {
    const ids = append("nudge_fires", 10, fire("a"));
    exported("a", { nudge_fires: ids[2]! });
    expect(trimStreams(["a"]).nudge_fires).toBe(3);
    expect(idsOf("nudge_fires", "a")).toEqual(ids.slice(3));
  });

  test("rows of other worlds and worldless rows trim as before", () => {
    const other = append("nudge_fires", 10, fire("b"));
    const worldless = append("nudge_fires", 10, fire(null));
    const synced = append("nudge_fires", 10, fire("a"));
    expect(other.length + worldless.length).toBe(20);
    const result = trimStreams(["a"]);
    expect(result.nudge_fires).toBe(20);
    expect(idsOf("nudge_fires", "b")).toEqual([]);
    expect(idsOf("nudge_fires", null)).toEqual([]);
    expect(idsOf("nudge_fires", "a")).toEqual(synced);
  });

  test("an unreadable sync state keeps every row of its world and is reported", () => {
    const synced = append("nudge_fires", 10, fire("a"));
    append("nudge_fires", 10, fire("b"));
    corruptSyncState("a");
    const result = trimStreams(["a", "b"]);
    expect(Object.keys(result.sync_state_errors)).toEqual(["a"]);
    expect(result.sync_state_errors["a"]).toContain('the sync state of world "a"');
    expect(idsOf("nudge_fires", "a")).toEqual(synced);
    // b has no sync state: its rows are unexported too, so nothing goes.
    expect(result.nudge_fires).toBe(0);
  });

  test("an exported floor that is not a row id keeps every row of its world and is reported", () => {
    // b first, so the newest five, never trimmed, are a's.
    const other = append("nudge_fires", 10, fire("b"));
    const synced = append("nudge_fires", 10, fire("a"));
    exported("a", { nudge_fires: -1 });
    exported("b", { nudge_fires: other.at(-1)! });
    const result = trimStreams(["a", "b"]);
    expect(result.sync_state_errors["a"]).toContain("nudge_fires");
    expect(result.nudge_fires).toBe(10);
    expect(idsOf("nudge_fires", "a")).toEqual(synced);
  });

  test("a row with two world keys belongs to the last one, as the exporter reads it", () => {
    // The exporter's JSON.parse keeps the last key: these rows are a's, unexported.
    const kept = rawLines("nudge_fires", Array.from({ length: 10 }, (_, i) => `{"world":"b","world":"a","pattern":"p${i}"}`));
    expect(trimStreams(["a"]).nudge_fires).toBe(0);
    expect(allIds("nudge_fires")).toEqual(kept);
  });

  test("a row whose last world key is unsynced trims as before", () => {
    const ids = rawLines("nudge_fires", Array.from({ length: 10 }, (_, i) => `{"world":"a","world":"b","pattern":"p${i}"}`));
    expect(trimStreams(["a"]).nudge_fires).toBe(5);
    expect(allIds("nudge_fires")).toEqual(ids.slice(5));
  });

  test("a sync state the sync reader rejects keeps every row of its world, whatever its floor", () => {
    const ids = append("nudge_fires", 10, fire("a"));
    // A valid floor covering every row: only the whole-doc validation keeps them.
    exported("a", { nudge_fires: ids.at(-1)! }, { last_export: 5 });
    const result = trimStreams(["a"]);
    expect(result.sync_state_errors["a"]).toContain("last_export");
    expect(result.nudge_fires).toBe(0);
    expect(idsOf("nudge_fires", "a")).toEqual(ids);
  });

  test("a later trim failure keeps the sync state diagnostic", () => {
    append("nudge_fires", 10, fire("a"));
    corruptSyncState("a");
    setTrimBoundsForTest({ nudge_fires: 5, payload_samples: 1 });
    appendRecord("payload_samples", { world: "w", i: 0 }, "w");
    appendRecord("payload_samples", { world: "w", i: 1 }, "w");
    failDeletes("payload_samples", "disk gone");
    const error = thrown(() => trimStreams(["a"]));
    expect(error).toBeInstanceOf(StateWriteError);
    expect(error.message).toContain("disk gone");
    expect(error.message).toContain('the sync state of world "a"');
  });

  test("without synced worlds the trim is unchanged", () => {
    append("nudge_fires", 10, fire("a"));
    expect(trimStreams().nudge_fires).toBe(5);
  });
});

const oldUse = (world: string) => (i: number): Record<string, unknown> => ({ ts: ago(200, i), session_id: `s${i}`, world, kind: "skill", ref: "skill:r" });

describe("compactUsageEvents keeps unexported rows of synced worlds", () => {
  test("no sync state yet: old rows of the synced world survive; once exported, they compact", () => {
    const ids = append("usage_events", 5, oldUse("a"));
    const config = cfg([world("a", true)]);
    expect(compactUsageEvents(config, NOW)).toBe(0);
    expect(idsOf("usage_events", "a")).toEqual(ids);

    exported("a", { usage_events: ids.at(-1)! });
    // The newest of the ref stays whatever its age.
    expect(compactUsageEvents(config, NOW)).toBe(4);
    expect(idsOf("usage_events", "a")).toEqual([ids[0]!]);
  });

  test("a row with two world keys belongs to the last one, as the exporter reads it", () => {
    const kept = rawLines("usage_events", Array.from({ length: 5 }, (_, i) => `{"ts":"${ago(200, i)}","session_id":"s${i}","world":"b","world":"a","kind":"skill","ref":"skill:r"}`));
    expect(compactUsageEvents(cfg([world("a", true), world("b", false)]), NOW)).toBe(0);
    expect(allIds("usage_events")).toEqual(kept);
  });

  test("a sync state the sync reader rejects keeps every row of its world, whatever its floor", () => {
    const ids = append("usage_events", 5, oldUse("a"));
    exported("a", { usage_events: ids.at(-1)! }, { last_export: 5 });
    const error = thrown(() => compactUsageEvents(cfg([world("a", true)]), NOW));
    expect(error).toBeInstanceOf(StateWriteError);
    expect(error.message).toContain("last_export");
    expect(idsOf("usage_events", "a")).toEqual(ids);
  });

  test("a later compaction failure keeps the sync state diagnostic", () => {
    append("usage_events", 5, oldUse("b"));
    corruptSyncState("a");
    failDeletes("usage_events", "disk gone");
    const error = thrown(() => compactUsageEvents(cfg([world("a", true), world("b", false)]), NOW));
    expect(error).toBeInstanceOf(StateWriteError);
    expect(error.message).toContain("disk gone");
    expect(error.message).toContain('the sync state of world "a"');
  });

  test("rows of a world without sync compact as before", () => {
    append("usage_events", 5, oldUse("a"));
    expect(compactUsageEvents(cfg([world("a", false)]), NOW)).toBe(4);
  });

  test("an unreadable sync state keeps every row of its world and throws after the rest compact", () => {
    const synced = append("usage_events", 5, oldUse("a"));
    append("usage_events", 5, oldUse("b"));
    corruptSyncState("a");
    let error: unknown = null;
    try {
      compactUsageEvents(cfg([world("a", true), world("b", false)]), NOW);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(StateWriteError);
    expect((error as Error).message).toStartWith("the usage log");
    expect((error as Error).message).toContain('the sync state of world "a"');
    expect((error as Error).message).toContain("4 other rows were compacted");
    expect(idsOf("usage_events", "a")).toEqual(synced);
    expect(idsOf("usage_events", "b")).toHaveLength(1);
  });
});

describe("retention reads row bodies only when a world syncs", () => {
  test("trim without synced worlds deletes in SQL alone", () => {
    append("nudge_fires", 10, fire("a"));
    let deleted = 0;
    expect(bodyReads(() => (deleted = trimStreams().nudge_fires))).toBe(0);
    expect(deleted).toBe(5);
  });

  test("compaction without synced worlds deletes in SQL alone", () => {
    append("usage_events", 5, oldUse("a"));
    let deleted = 0;
    expect(bodyReads(() => (deleted = compactUsageEvents(cfg([world("a", false)]), NOW)))).toBe(0);
    expect(deleted).toBe(4);
  });

  test("with a synced world the bodies are read (positive control for the spy)", () => {
    const ids = append("nudge_fires", 10, fire("a"));
    exported("a", { nudge_fires: ids.at(-1)! });
    expect(bodyReads(() => trimStreams(["a"]))).toBeGreaterThan(0);
  });
});
