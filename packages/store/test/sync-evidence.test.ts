// Readers of other machines' evidence in the sync tree. Foreign evidence is
// read in place and never enters the local store or its quarantine.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paths, StateReadError, World } from "@sil/core";
import { closeState, readRecords } from "@sil/statedb";
import {
  evidenceDirs,
  listReflectionHeads,
  listReflectionHeadsStrict,
  listReflections,
  listReflectionsStrict,
  patternCounts,
  peerReflectionDirs,
  readPeerEvents,
  SYNC_STREAMS,
  writeReflection,
} from "../src/index.ts";

const W = "default";
let tmp: string;
const saved: Record<string, string | undefined> = {};
const locked: string[] = [];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-sync-evidence-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  closeState();
  for (const p of locked.splice(0)) chmodSync(p, 0o700);
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

function thrown(fn: () => unknown): Error | undefined {
  try {
    fn();
  } catch (err) {
    return err as Error;
  }
  return undefined;
}

const machineDir = (machine: string, world = W): string => join(paths.syncDir(world), "machines", machine);

function peerReflection(machine: string, id: string, sessionId: string | null, world = W): string {
  const dir = join(machineDir(machine, world), "reflections");
  mkdirSync(dir, { recursive: true });
  const p = join(dir, `${id}.md`);
  const sid = sessionId === null ? "" : `session_id: ${sessionId}\n`;
  writeFileSync(p, `---\nid: ${id}\nworld: ${world}\npattern: shared-pattern\ncreated: 2026-12-01\ncreated_at: 2026-12-01T10:00:00.000Z\n${sid}---\nPattern: shared-pattern\n\n## Reusable lesson\nlesson\n`);
  return p;
}

function batch(machine: string, stream: string, seq: number, lines: string[], world = W): string {
  const dir = join(machineDir(machine, world), "events", stream);
  mkdirSync(dir, { recursive: true });
  const p = join(dir, `${String(seq).padStart(8, "0")}.jsonl`);
  writeFileSync(p, lines.map((l) => `${l}\n`).join(""));
  return p;
}

const line = (machine: string, row: number, body: Record<string, unknown>): string => JSON.stringify({ ...body, _src: { machine, row } });

const worldWith = (sync: Record<string, unknown> | undefined): World => World.parse({ name: W, remote: "push", ...(sync ? { sync } : {}) });

test("SYNC_STREAMS are exactly the six synced streams", () => {
  expect([...SYNC_STREAMS].sort()).toEqual(["critic", "human", "nudge_fires", "openclaw_rule_deliveries", "reflect_runs", "usage_events"]);
});

describe("peer reflections", () => {
  test("peer reflection with a colliding id counts twice with distinct qualified ids", () => {
    writeReflection(W, { id: "r-1", session_id: "s-1", created: "2026-12-01", created_at: "2026-12-01T09:00:00.000Z" }, "Pattern: shared-pattern\n\n## Reusable lesson\nlocal\n");
    const peerPath = peerReflection("laptop", "r-1", "s-1");
    const extra = peerReflectionDirs(W, "desktop");

    for (const list of [listReflections(W, extra), listReflectionsStrict(W, extra)]) {
      expect(list.map((r) => r.id).sort()).toEqual(["laptop/r-1", "r-1"]);
      expect(list.find((r) => r.id === "laptop/r-1")!.path).toBe(peerPath);
    }
    // Twice: the first pass parses and fills the index, the second serves from it.
    for (let pass = 0; pass < 2; pass++) {
      for (const heads of [listReflectionHeads(W, extra), listReflectionHeadsStrict(W, extra)]) {
        expect(heads.map((r) => r.id).sort()).toEqual(["laptop/r-1", "r-1"]);
        expect(heads.find((r) => r.id === "laptop/r-1")!.path).toBe(peerPath);
      }
    }
    expect(patternCounts(W, extra)).toEqual({ "shared-pattern": 2 });
  });

  test("peer session ids are qualified", () => {
    peerReflection("laptop", "r-1", "s-1");
    peerReflection("laptop", "r-2", null);
    const extra = peerReflectionDirs(W, "desktop");
    for (let pass = 0; pass < 2; pass++) {
      for (const list of [listReflections(W, extra), listReflectionsStrict(W, extra), listReflectionHeads(W, extra), listReflectionHeadsStrict(W, extra)]) {
        const byId = new Map(list.map((r) => [r.id, r.session_id]));
        expect(byId.get("laptop/r-1")).toBe("laptop/s-1");
        expect(byId.get("laptop/r-2")).toBeNull();
      }
    }
  });

  test("own machine dir is never read as a peer", () => {
    peerReflection("desktop", "own", "s-own");
    peerReflection("laptop", "r-1", "s-1");
    peerReflection("server", "r-2", "s-2");
    const dirs = peerReflectionDirs(W, "desktop");
    expect(dirs).toEqual([
      { dir: join(machineDir("laptop"), "reflections"), machine: "laptop" },
      { dir: join(machineDir("server"), "reflections"), machine: "server" },
    ]);
    expect(listReflections(W, dirs).map((r) => r.id).sort()).toEqual(["laptop/r-1", "server/r-2"]);
  });

  test("a missing sync dir reads as empty", () => {
    expect(peerReflectionDirs(W, "desktop")).toEqual([]);
  });

  test("an unreadable sync dir throws", () => {
    peerReflection("laptop", "r-1", "s-1");
    const machines = join(paths.syncDir(W), "machines");
    chmodSync(machines, 0o000);
    locked.push(machines);
    const err = thrown(() => peerReflectionDirs(W, "desktop"));
    expect(err).toBeInstanceOf(StateReadError);
    expect(err!.message).toContain("EACCES");
  });
});

describe("evidenceDirs", () => {
  test("a curator gets the peer dirs after the extra ones", () => {
    peerReflection("laptop", "r-1", "s-1");
    peerReflection("desktop", "own", "s-own");
    const world = worldWith({ enabled: true, machine_id: "desktop", curator: true });
    expect(evidenceDirs(world, ["/v1/mirror"])).toEqual(["/v1/mirror", { dir: join(machineDir("laptop"), "reflections"), machine: "laptop" }]);
  });

  test("a non-curator and a world without sync get extra only", () => {
    peerReflection("laptop", "r-1", "s-1");
    for (const world of [worldWith({ enabled: true, machine_id: "desktop", curator: false }), worldWith({ enabled: false, machine_id: "desktop", curator: true }), worldWith(undefined)]) {
      expect(evidenceDirs(world, ["/v1/mirror"])).toEqual(["/v1/mirror"]);
    }
  });
});

describe("readPeerEvents", () => {
  const usage = (machine: string, row: number, extra: Record<string, unknown> = {}): string =>
    line(machine, row, { world: W, session_id: `s-${row}`, artifact: "skill:x", ...extra });

  test("reads peers in machine then seq order with qualified session ids and no _src", () => {
    batch("server", "usage_events", 1, [usage("server", 1)]);
    batch("laptop", "usage_events", 2, [usage("laptop", 7)]);
    batch("laptop", "usage_events", 1, [usage("laptop", 5)]);
    batch("desktop", "usage_events", 1, [usage("desktop", 1)]);
    const { records, bad } = readPeerEvents(W, "usage_events", "desktop", "strict");
    expect(bad).toEqual([]);
    expect(records).toEqual([
      { world: W, session_id: "laptop/s-5", artifact: "skill:x" },
      { world: W, session_id: "laptop/s-7", artifact: "skill:x" },
      { world: W, session_id: "server/s-1", artifact: "skill:x" },
    ]);
  });

  test("duplicate _src rows are read once", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1), usage("laptop", 2)]);
    batch("laptop", "usage_events", 2, [usage("laptop", 2), usage("laptop", 3)]);
    const { records } = readPeerEvents(W, "usage_events", "desktop", "strict");
    expect(records.map((r) => r["session_id"])).toEqual(["laptop/s-1", "laptop/s-2", "laptop/s-3"]);
  });

  test("records of another world are skipped", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1), usage("laptop", 2, { world: "other" }), line("laptop", 3, { session_id: "s-3" })]);
    const { records } = readPeerEvents(W, "usage_events", "desktop", "strict");
    expect(records.map((r) => r["session_id"])).toEqual(["laptop/s-1"]);
  });

  test("a null session id stays null", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1, { session_id: null })]);
    expect(readPeerEvents(W, "usage_events", "desktop", "strict").records[0]!["session_id"]).toBeNull();
  });

  test("malformed peer line: tolerant returns the good rows and reports bad; strict throws naming the machine", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1), "{not json", JSON.stringify({ world: W, session_id: "s-9" }), usage("laptop", 4)]);
    // A line claiming another machine's _src cannot be deduplicated or qualified safely.
    batch("server", "usage_events", 1, [usage("laptop", 9)]);

    const tolerant = readPeerEvents(W, "usage_events", "desktop", "tolerant");
    expect(tolerant.records.map((r) => r["session_id"])).toEqual(["laptop/s-1", "laptop/s-4"]);
    expect(tolerant.bad).toEqual([
      { machine: "laptop", file: "events/usage_events/00000001.jsonl", line: 2 },
      { machine: "laptop", file: "events/usage_events/00000001.jsonl", line: 3 },
      { machine: "server", file: "events/usage_events/00000001.jsonl", line: 1 },
    ]);

    const err = thrown(() => readPeerEvents(W, "usage_events", "desktop", "strict"));
    expect(err).toBeInstanceOf(StateReadError);
    expect(err!.message).toContain("laptop");
    expect(err!.message).toContain("server");
    expect(err!.message).toContain("events/usage_events/00000001.jsonl");

    // Never the store's quarantine, and no store rows either.
    expect(readRecords("usage_events", "tolerant")).toEqual({ records: [], quarantined: 0 });
  });

  test("a missing sync dir reads as empty", () => {
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [], bad: [] });
    // A peer without this stream is empty too.
    batch("laptop", "critic", 1, [line("laptop", 1, { world: W })]);
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [], bad: [] });
  });

  test("symlinks in the peer tree are not followed", () => {
    const outside = join(tmp, "outside");
    mkdirSync(join(outside, "events", "usage_events"), { recursive: true });
    writeFileSync(join(outside, "events", "usage_events", "00000001.jsonl"), `${usage("ghost", 1)}\n`);
    mkdirSync(join(paths.syncDir(W), "machines"), { recursive: true });
    symlinkSync(outside, machineDir("ghost"));
    batch("laptop", "usage_events", 1, [usage("laptop", 1)]);
    symlinkSync(join(tmp, "elsewhere.jsonl"), join(machineDir("laptop"), "events", "usage_events", "00000002.jsonl"));
    writeFileSync(join(tmp, "elsewhere.jsonl"), `${usage("laptop", 2)}\n`);
    expect(peerReflectionDirs(W, "desktop").map((d) => d.machine)).toEqual(["laptop"]);
    expect(readPeerEvents(W, "usage_events", "desktop", "strict").records.map((r) => r["session_id"])).toEqual(["laptop/s-1"]);
  });

  test("an unreadable peer stream dir throws in both modes", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1)]);
    const dir = join(machineDir("laptop"), "events", "usage_events");
    chmodSync(dir, 0o000);
    locked.push(dir);
    for (const mode of ["strict", "tolerant"] as const) {
      const err = thrown(() => readPeerEvents(W, "usage_events", "desktop", mode));
      expect(err).toBeInstanceOf(StateReadError);
      expect(err!.message).toContain("laptop");
    }
  });

  test("an unreadable batch file throws in both modes", () => {
    const p = batch("laptop", "usage_events", 1, [usage("laptop", 1)]);
    chmodSync(p, 0o000);
    locked.push(p);
    for (const mode of ["strict", "tolerant"] as const) {
      const err = thrown(() => readPeerEvents(W, "usage_events", "desktop", mode));
      expect(err).toBeInstanceOf(StateReadError);
      expect(err!.message).toContain("events/usage_events/00000001.jsonl");
    }
  });
});
