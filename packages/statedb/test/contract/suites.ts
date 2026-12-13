// Behavior every StateBackend must show, through the public operations only.
// No SQL and no handle: a suite that needs either belongs in the SQLite
// suites next to this directory, not here.

import { expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { paths, StateReadError, StateWriteError, ValidationError } from "@sil/core";
import {
  appendRecord,
  countQuarantined,
  deleteRecordIds,
  dropQuarantine,
  ensureImported,
  exportJsonl,
  importAll,
  listQuarantine,
  nudgeFireTrimCandidates,
  readAliases,
  readDoc,
  readRecords,
  readReflectionIndex,
  readRowsAfter,
  readSyncState,
  replaceAliases,
  replaceStream,
  saveDoc,
  stateStatus,
  streamWorlds,
  trimStream,
  updateReflectionIndex,
  usageCompactionCandidates,
  writeSyncState,
  type ReflectionIndexUpsert,
  type Stream,
} from "../../src/index.ts";
import { caught, type ContractSuite } from "./harness.ts";
import { IMPORT_SUITES } from "./import-suites.ts";

const idsOf = (stream: Stream): number[] => readRowsAfter(stream, 0, 1_000_000).map((r) => r.id);

const streams: ContractSuite = {
  capability: "streams",
  name: "streams",
  define() {
    test("appends read back in append order, strict and counted", () => {
      const a = { ts: "2026-10-25T10:00:00Z", world: "default", verdict: "good" };
      const b = { ts: "2026-10-25T09:00:00Z", world: "default", verdict: "bad", nested: { n: 1 } };
      appendRecord("critic", a);
      appendRecord("critic", b);
      expect(readRecords("critic", "strict")).toEqual({ records: [a, b], quarantined: 0 });
      expect(readRecords("critic", "counted")).toEqual({ records: [a, b], quarantined: 0 });
      expect(readRecords("human", "strict")).toEqual({ records: [], quarantined: 0 });
    });

    test("a record whose toJSON throws is refused with that reason and writes nothing", () => {
      const record = { ts: "2026-10-25T10:00:00Z", toJSON: () => { throw new Error("toJSON exploded"); } };
      const error = caught(() => appendRecord("critic", record));
      expect(error).toBeInstanceOf(StateWriteError);
      expect((error as Error).message).toContain("toJSON exploded");
      expect(readRecords("critic", "strict").records).toEqual([]);
    });

    test("a per-world stream keeps worlds apart and refuses a write without one", () => {
      appendRecord("payload_samples", { tool: "Bash" }, "alpha");
      appendRecord("payload_samples", { tool: "Read" }, "beta");
      expect(readRecords("payload_samples", "strict", "alpha").records).toEqual([{ tool: "Bash" }]);
      expect(readRecords("payload_samples", "strict", "beta").records).toEqual([{ tool: "Read" }]);
      expect(caught(() => appendRecord("payload_samples", { tool: "Edit" }))).toBeInstanceOf(StateWriteError);
    });

    test("readRowsAfter is an ascending id cursor with a limit", () => {
      for (let i = 0; i < 5; i++) appendRecord("usage_events", { i });
      const all = readRowsAfter("usage_events", 0, 100);
      expect(all.map((r) => JSON.parse(r.body))).toEqual([0, 1, 2, 3, 4].map((i) => ({ i })));
      const ids = all.map((r) => r.id);
      expect([...ids].sort((x, y) => x - y)).toEqual(ids);
      expect(readRowsAfter("usage_events", ids[1]!, 2).map((r) => r.id)).toEqual(ids.slice(2, 4));
      expect(readRowsAfter("usage_events", ids[4]!, 10)).toEqual([]);
    });

    test("exportJsonl is null when empty, else the bodies one per line", () => {
      expect(exportJsonl("human")).toBeNull();
      appendRecord("human", { n: 1 });
      appendRecord("human", { n: 2 });
      expect(exportJsonl("human")).toBe('{"n":1}\n{"n":2}\n');
    });

    test("replaceStream leaves host rows alone unless forced, and quarantines bad lines", () => {
      appendRecord("reflect_runs", { host: true });
      expect(replaceStream("reflect_runs", '{"b":1}\n', "bundle", false)).toEqual({ written: false, imported: 0, quarantined: 0 });
      expect(readRecords("reflect_runs", "strict").records).toEqual([{ host: true }]);
      expect(replaceStream("reflect_runs", '{"b":1}\nnot json\n', "bundle", true)).toEqual({ written: true, imported: 1, quarantined: 1 });
      expect(readRecords("reflect_runs", "counted")).toEqual({ records: [{ b: 1 }], quarantined: 1 });
      expect(countQuarantined("reflect_runs")).toBe(1);
      expect(caught(() => readRecords("reflect_runs", "strict"))).toBeInstanceOf(StateReadError);
      expect(caught(() => exportJsonl("reflect_runs"))).toBeInstanceOf(StateReadError);
    });
  },
};

const docs: ContractSuite = {
  capability: "docs",
  name: "documents",
  define() {
    test("a saved document reads back; a missing one is null", () => {
      expect(readDoc("worker_status", null, "strict")).toBeNull();
      saveDoc("worker_status", null, { state: "idle", n: 1 });
      expect(readDoc("worker_status", null, "strict")).toEqual({ state: "idle", n: 1 });
      saveDoc("worker_status", null, { state: "running" });
      expect(readDoc("worker_status", null, "tolerant")).toEqual({ state: "running" });
    });

    test("per-world documents keep worlds apart", () => {
      saveDoc("refine_attempts", "alpha", { a: 1 });
      saveDoc("refine_attempts", "beta", { b: 2 });
      expect(readDoc("refine_attempts", "alpha", "strict")).toEqual({ a: 1 });
      expect(readDoc("refine_attempts", "beta", "strict")).toEqual({ b: 2 });
      expect(caught(() => readDoc("refine_attempts", "not a world!", "strict"))).toBeInstanceOf(ValidationError);
    });

    test("saveDoc refuses a value that is not a JSON object", () => {
      expect(caught(() => saveDoc("queue_cleared", null, [1] as unknown as Record<string, unknown>))).toBeInstanceOf(StateWriteError);
      expect(readDoc("queue_cleared", null, "strict")).toBeNull();
    });

    test("sync state round trips through the document operations", () => {
      const s = readSyncState("alpha");
      writeSyncState("alpha", { ...s, last_export: "2026-12-01T00:00:00Z", exported: { critic: 4 } });
      expect(readSyncState("alpha")).toMatchObject({ last_export: "2026-12-01T00:00:00Z", exported: { critic: 4 } });
      expect(readSyncState("beta")).toEqual(s);
    });
  },
};

const aliases: ContractSuite = {
  capability: "aliases",
  name: "aliases",
  define() {
    test("a replace reads back sorted by alias and replaces the whole map", () => {
      expect(readAliases("alpha", "strict")).toEqual({});
      replaceAliases("alpha", { zeta: "canon-z", beta: "canon-b" });
      expect(Object.keys(readAliases("alpha", "strict"))).toEqual(["beta", "zeta"]);
      replaceAliases("alpha", { gamma: "canon-g" });
      expect(readAliases("alpha", "strict")).toEqual({ gamma: "canon-g" });
      expect(readAliases("beta", "strict")).toEqual({});
    });

    test("a chain is refused with the core ValidationError and writes nothing", () => {
      replaceAliases("alpha", { a: "b" });
      expect(caught(() => replaceAliases("alpha", { a: "b", b: "c" }))).toBeInstanceOf(ValidationError);
      expect(readAliases("alpha", "strict")).toEqual({ a: "b" });
    });
  },
};

const row = (path: string, over: Partial<ReflectionIndexUpsert> = {}): ReflectionIndexUpsert => ({
  path,
  dirWorld: "alpha",
  id: `id-${path}`,
  world: "alpha",
  pattern: "some-pattern",
  sessionId: null,
  created: "2026-12-01",
  createdAt: null,
  head: "{}",
  size: 10,
  mtimeMs: 1.5,
  ino: 7,
  ...over,
});

const reflectionIndex: ContractSuite = {
  capability: "reflection_index",
  name: "reflections index",
  define() {
    test("upserts read back ordered by path, per world", () => {
      updateReflectionIndex("alpha", [row("/r/b.md"), row("/r/a.md", { sessionId: "s1", size: 3 })], []);
      updateReflectionIndex("beta", [row("/q/c.md", { dirWorld: "beta" })], []);
      const rows = readReflectionIndex("alpha");
      expect(rows.map((r) => r.path)).toEqual(["/r/a.md", "/r/b.md"]);
      expect(rows[0]).toMatchObject({ dirWorld: "alpha", sessionId: "s1", size: 3, mtimeMs: 1.5, ino: 7 });
      expect(typeof rows[0]!.indexedAt).toBe("string");
      expect(readReflectionIndex("beta").map((r) => r.path)).toEqual(["/q/c.md"]);
    });

    test("an inode above 2^53 reads back as the number it was written as", () => {
      updateReflectionIndex("alpha", [row("/r/big.md", { ino: 9007199254740996 })], []);
      expect(readReflectionIndex("alpha").map((r) => r.ino)).toEqual([9007199254740996]);
    });

    test("a delete only removes a row still carrying the indexedAt the caller read", () => {
      updateReflectionIndex("alpha", [row("/r/a.md"), row("/r/b.md")], []);
      const [a, b] = readReflectionIndex("alpha");
      updateReflectionIndex("alpha", [], [{ path: a!.path, indexedAt: a!.indexedAt }, { path: b!.path, indexedAt: "1999-01-01T00:00:00.000Z" }]);
      expect(readReflectionIndex("alpha").map((r) => r.path)).toEqual(["/r/b.md"]);
    });
  },
};

const retention: ContractSuite = {
  capability: "retention",
  name: "retention",
  define() {
    test("trimStream keeps the newest rows, per world when asked", () => {
      for (let i = 0; i < 5; i++) appendRecord("hook_runs", { i });
      expect(trimStream("hook_runs", null, 2)).toBe(3);
      expect(readRecords("hook_runs", "strict").records).toEqual([{ i: 3 }, { i: 4 }]);
      for (let i = 0; i < 3; i++) appendRecord("nudge_fires", { world: "alpha", i });
      appendRecord("nudge_fires", { world: "beta", i: 9 });
      expect(trimStream("nudge_fires", "alpha", 1)).toBe(2);
      expect(readRecords("nudge_fires", "strict").records).toEqual([{ world: "alpha", i: 2 }, { world: "beta", i: 9 }]);
      expect(streamWorlds("nudge_fires").sort()).toEqual(["alpha", "beta"]);
    });

    test("deleteRecordIds deletes only the given ids of the given stream", () => {
      for (let i = 0; i < 4; i++) appendRecord("usage_events", { i });
      appendRecord("hook_runs", { other: true });
      const ids = idsOf("usage_events");
      const foreign = idsOf("hook_runs");
      expect(deleteRecordIds("usage_events", [ids[0]!, ids[2]!, ...foreign])).toBe(2);
      expect(readRecords("usage_events", "strict").records).toEqual([{ i: 1 }, { i: 3 }]);
      expect(readRecords("hook_runs", "strict").records).toEqual([{ other: true }]);
    });

    test("nudge fire candidates are the rows past the newest keep, minus unexported rows of a synced world", () => {
      for (let i = 0; i < 4; i++) appendRecord("nudge_fires", { world: i % 2 === 0 ? "synced" : "local", i });
      const ids = idsOf("nudge_fires");
      expect(nudgeFireTrimCandidates(1, new Map())).toEqual(ids.slice(0, 3));
      // synced rows are ids[0] and ids[2]; the floor exports only ids[0].
      expect(nudgeFireTrimCandidates(1, new Map([["synced", ids[0]!]]))).toEqual([ids[0]!, ids[1]!]);
    });

    test("usage compaction keeps the newest row of each (world, ref) and drops hook_run rows", () => {
      appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:x" });
      appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "alpha", ref: "skill:x" });
      appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:y" });
      appendRecord("usage_events", { ts: "2026-12-01T00:00:00Z", world: "alpha", kind: "hook_run" });
      const ids = idsOf("usage_events");
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!, ids[3]!]);
    });

    // Design open question 8: a duplicated `ref` or `kind` resolves to its
    // last value, as JSON.parse reads it. Only raw JSONL can carry one.
    test("usage compaction groups a duplicated ref by its last value", () => {
      const jsonl = [
        '{"ts":"2026-01-01T00:00:00Z","world":"alpha","ref":"skill:a","ref":"skill:b"}',
        '{"ts":"2026-01-02T00:00:00Z","world":"alpha","ref":"skill:b"}',
      ].join("\n");
      expect(replaceStream("usage_events", jsonl, "bundle", true)).toEqual({ written: true, imported: 2, quarantined: 0 });
      const ids = idsOf("usage_events");
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!]);
    });

    test("usage compaction reads a duplicated kind by its last value", () => {
      const jsonl = [
        '{"ts":"2026-12-01T00:00:00Z","world":"alpha","ref":"skill:c","kind":"skill","kind":"hook_run"}',
        '{"ts":"2026-12-01T00:00:00Z","world":"alpha","ref":"skill:d","kind":"hook_run","kind":"skill"}',
      ].join("\n");
      expect(replaceStream("usage_events", jsonl, "bundle", true)).toEqual({ written: true, imported: 2, quarantined: 0 });
      const ids = idsOf("usage_events");
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!]);
    });

    // The columns come from the stored body, so a toJSON that rewrites ref
    // groups the row by what was written, not by the object handed in.
    test("usage compaction groups an appended record by the ref its stored body holds", () => {
      const rewritten = { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:x", toJSON: () => ({ ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:y" }) };
      appendRecord("usage_events", rewritten);
      appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "alpha", ref: "skill:y" });
      expect(readRecords("usage_events", "strict").records[0]).toEqual({ ts: "2026-01-01T00:00:00Z", world: "alpha", ref: "skill:y" });
      const ids = idsOf("usage_events");
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!]);
    });

    test("usage compaction treats a non-string ref as no ref", () => {
      appendRecord("usage_events", { ts: "2026-01-01T00:00:00Z", world: "alpha", ref: 7 });
      appendRecord("usage_events", { ts: "2026-01-02T00:00:00Z", world: "alpha", ref: { name: "skill:e" } });
      appendRecord("usage_events", { ts: "2026-01-03T00:00:00Z", world: "alpha" });
      const ids = idsOf("usage_events");
      expect(usageCompactionCandidates("2026-06-01T00:00:00Z", new Map())).toEqual([ids[0]!, ids[1]!]);
    });
  },
};

const imports: ContractSuite = {
  capability: "import",
  name: "legacy import",
  define() {
    test("a legacy file waiting at its old path is imported before a read and before an append", () => {
      const legacy = paths.criticFeedbackFile();
      mkdirSync(dirname(legacy), { recursive: true });
      writeFileSync(legacy, '{"old":1}\n{"old":2}\n');
      appendRecord("critic", { new: true });
      expect(readRecords("critic", "strict").records).toEqual([{ old: 1 }, { old: 2 }, { new: true }]);
    });

    test("ensureImported reports what it imported and quarantined, once", () => {
      // Touch the state first: a backend may import every pending file when it first opens.
      expect(readRecords("human", "strict").records).toEqual([]);
      const legacy = paths.humanFeedbackFile();
      mkdirSync(dirname(legacy), { recursive: true });
      writeFileSync(legacy, '{"h":1}\n[1]\n');
      const outcomes = ensureImported({ store: "human", world: null });
      expect(outcomes.map((o) => [o.store, o.world, o.imported, o.quarantined])).toEqual([["human", null, 1, 1]]);
      expect(ensureImported({ store: "human", world: null })).toEqual([]);
      expect(importAll()).toEqual({ outcomes: [], failures: [] });
      expect(readRecords("human", "counted")).toEqual({ records: [{ h: 1 }], quarantined: 1 });
    });
  },
};

const status: ContractSuite = {
  capability: "status",
  name: "status and quarantine",
  define() {
    test("stateStatus counts rows and quarantined lines per stream", () => {
      appendRecord("critic", { a: 1 });
      appendRecord("critic", { a: 2 });
      replaceStream("human", "nope\n", "bundle", false);
      const s = stateStatus();
      expect(s.streams.critic).toMatchObject({ rows: 2, quarantined: 0 });
      expect(s.streams.human).toMatchObject({ rows: 0, quarantined: 1 });
    });

    test("listQuarantine lists in id order and dropQuarantine removes one store's lines", () => {
      replaceStream("human", "bad one\n", "bundle-h", false);
      replaceStream("critic", "bad two\n", "bundle-c", false);
      expect(listQuarantine().map((q) => [q.store, q.source, q.lineNo])).toEqual([
        ["human", "bundle-h", 1],
        ["critic", "bundle-c", 1],
      ]);
      expect(listQuarantine("critic").map((q) => q.store)).toEqual(["critic"]);
      expect(dropQuarantine("human")).toBe(1);
      expect(listQuarantine().map((q) => q.store)).toEqual(["critic"]);
    });
  },
};

export const SUITES: readonly ContractSuite[] = [streams, docs, aliases, reflectionIndex, retention, imports, status, ...IMPORT_SUITES];
