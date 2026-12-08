// Readers of other machines' evidence in the sync tree. Foreign evidence is
// read in place and never enters the local store or its quarantine.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paths, StateReadError, World } from "@sil/core";
import { closeState, readRecords, readReflectionIndex } from "@sil/statedb";
import {
  evidenceDirs,
  listReflectionHeads,
  listReflectionHeadsStrict,
  listReflections,
  listReflectionsStrict,
  patternCounts,
  peerReflectionDirs,
  peerReflectionProblems,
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

function peerFile(machine: string, name: string, text: string): string {
  const dir = join(machineDir(machine), "reflections");
  mkdirSync(dir, { recursive: true });
  const p = join(dir, name);
  writeFileSync(p, text);
  return p;
}

const stateLog = (): string => (existsSync(paths.logFile("state")) ? readFileSync(paths.logFile("state"), "utf8") : "");

const VALID = (id: string, world = W): string => `---\nid: ${id}\nworld: ${world}\ncreated: 2026-12-01\n---\nPattern: shared-pattern\n`;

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

  test("a combined heads scan indexes local reflections only", () => {
    const local = writeReflection(W, { id: "r-1" }, "Pattern: shared-pattern\n");
    peerReflection("laptop", "r-1", "s-1");
    peerFile("laptop", "r-other.md", VALID("r-other", "other"));
    const extra = peerReflectionDirs(W, "desktop");
    for (let pass = 0; pass < 2; pass++) {
      expect(listReflectionHeads(W, extra).map((h) => h.id).sort()).toEqual(["laptop/r-1", "r-1"]);
      listReflectionHeadsStrict(W, extra);
    }
    expect(readReflectionIndex(W).map((r) => r.path)).toEqual([realpathSync(local)]);
  });

  test("a peer .md symlink pointing outside the sync tree is refused", () => {
    const outside = join(tmp, "outside.md");
    writeFileSync(outside, VALID("x"));
    mkdirSync(join(machineDir("laptop"), "reflections"), { recursive: true });
    symlinkSync(outside, join(machineDir("laptop"), "reflections", "x.md"));
    peerReflection("laptop", "r-1", "s-1");
    const extra = peerReflectionDirs(W, "desktop");
    expect(listReflections(W, extra).map((r) => r.id)).toEqual(["laptop/r-1"]);
    expect(listReflectionHeads(W, extra).map((r) => r.id)).toEqual(["laptop/r-1"]);
    expect(stateLog()).toContain("laptop/x.md");
    for (const strict of [() => listReflectionsStrict(W, extra), () => listReflectionHeadsStrict(W, extra)]) {
      expect(thrown(strict)?.message).toContain("laptop/x.md");
    }
  });

  test("a symlinked peer machine or reflections dir is refused", () => {
    const outside = join(tmp, "outside-dir");
    mkdirSync(join(outside, "reflections"), { recursive: true });
    writeFileSync(join(outside, "reflections", "x.md"), VALID("x"));
    mkdirSync(join(paths.syncDir(W), "machines"), { recursive: true });
    symlinkSync(outside, machineDir("ghost"));
    mkdirSync(machineDir("laptop"), { recursive: true });
    symlinkSync(join(outside, "reflections"), join(machineDir("laptop"), "reflections"));
    const extra = peerReflectionDirs(W, "desktop");
    expect(extra.map((d) => d.machine)).toEqual(["ghost", "laptop"]);
    expect(listReflections(W, extra)).toEqual([]);
    expect(listReflectionHeads(W, extra)).toEqual([]);
    expect(stateLog()).toContain("ghost");
    const err = thrown(() => listReflectionsStrict(W, extra));
    expect(err?.message).toContain("ghost");
    expect(err?.message).toContain("laptop");
    expect(thrown(() => listReflectionHeadsStrict(W, extra))?.message).toContain("ghost");
  });

  test("a peer reflection with an unclosed header is never reinterpreted", () => {
    peerFile("laptop", "r-9.md", "---\nid: r-9\nworld: other\nPattern: shared-pattern\n");
    peerReflection("laptop", "r-1", "s-1");
    const extra = peerReflectionDirs(W, "desktop");
    expect(listReflections(W, extra).map((r) => r.id)).toEqual(["laptop/r-1"]);
    expect(listReflectionHeads(W, extra).map((r) => r.id)).toEqual(["laptop/r-1"]);
    expect(stateLog()).toContain("laptop/r-9.md");
    for (const strict of [() => listReflectionsStrict(W, extra), () => listReflectionHeadsStrict(W, extra)]) {
      expect(thrown(strict)?.message).toContain("laptop/r-9.md");
    }
  });

  test("an unreadable peer reflections dir is surfaced, not read as empty", () => {
    peerReflection("laptop", "r-1", "s-1");
    const dir = join(machineDir("laptop"), "reflections");
    chmodSync(dir, 0o000);
    locked.push(dir);
    const extra = peerReflectionDirs(W, "desktop");
    expect(listReflections(W, extra)).toEqual([]);
    expect(listReflectionHeads(W, extra)).toEqual([]);
    expect(stateLog()).toContain(JSON.stringify(`the reflections dir of machine "laptop"`));
    for (const strict of [() => listReflectionsStrict(W, extra), () => listReflectionHeadsStrict(W, extra)]) {
      const err = thrown(strict);
      expect(err).toBeInstanceOf(StateReadError);
      expect(err!.message).toContain("machine \"laptop\"");
    }
  });

  test("a linked sync root fails loud, even when it points at an empty dir", () => {
    const curator = worldWith({ enabled: true, machine_id: "desktop", curator: true });
    for (const [root, label] of [["machines", `the sync machines dir of world "${W}"`], [".", `the sync dir of world "${W}"`]] as const) {
      rmSync(paths.syncDir(W), { recursive: true, force: true });
      const empty = mkdtempSync(join(tmp, "empty-"));
      if (root === "machines") {
        mkdirSync(paths.syncDir(W), { recursive: true });
        symlinkSync(empty, join(paths.syncDir(W), "machines"));
      } else {
        mkdirSync(join(paths.syncDir(W), ".."), { recursive: true });
        symlinkSync(empty, paths.syncDir(W));
      }
      for (const read of [() => peerReflectionDirs(W, "desktop"), () => evidenceDirs(curator), () => listReflections(W, evidenceDirs(curator)), () => listReflectionsStrict(W, evidenceDirs(curator))]) {
        const err = thrown(read);
        expect(err).toBeInstanceOf(StateReadError);
        expect(err!.message).toContain(label);
      }
      expect(peerReflectionProblems(W, "desktop")).toEqual([label]);
    }
  });

  test("a missing machines dir reads as no peers", () => {
    mkdirSync(paths.syncDir(W), { recursive: true });
    expect(peerReflectionDirs(W, "desktop")).toEqual([]);
    expect(evidenceDirs(worldWith({ enabled: true, machine_id: "desktop", curator: true }))).toEqual([]);
  });

  test("peer metadata that cannot be converted is reported, not thrown as a TypeError", () => {
    peerReflection("laptop", "ok", "s-1");
    peerFile("laptop", "lf.md", "---\nid: {toString: invalid}\nworld: default\n---\nPattern: shared-pattern\n");
    peerFile("laptop", "crlf.md", "---\r\nid: {toString: invalid}\r\nworld: default\r\n---\r\nPattern: shared-pattern\r\n");
    const extra = peerReflectionDirs(W, "desktop");
    expect(listReflections(W, extra).map((r) => r.id)).toEqual(["laptop/ok"]);
    expect(listReflectionHeads(W, extra).map((r) => r.id)).toEqual(["laptop/ok"]);
    expect(peerReflectionProblems(W, "desktop")).toEqual(["laptop/crlf.md", "laptop/lf.md"]);
    for (const strict of [() => listReflectionsStrict(W, extra), () => listReflectionHeadsStrict(W, extra)]) {
      const err = thrown(strict);
      expect(err).toBeInstanceOf(StateReadError);
      expect(err!.message).toContain("laptop/crlf.md");
      expect(err!.message).toContain("laptop/lf.md");
    }
  });

  test("a peer CRLF header is read as its LF form", () => {
    peerFile("laptop", "c.md", "---\r\nid: c\r\nworld: other\r\ncreated: 2026-12-01\r\n---\r\nPattern: shared-pattern\r\n");
    peerFile("laptop", "d.md", "---\r\nid: d\r\nworld: default\r\ncreated: 2026-12-01\r\n---\r\nPattern: shared-pattern\r\n");
    const extra = peerReflectionDirs(W, "desktop");
    for (const list of [listReflections(W, extra), listReflectionsStrict(W, extra), listReflectionHeads(W, extra), listReflectionHeadsStrict(W, extra)]) {
      expect(list.map((r) => r.id)).toEqual(["laptop/d"]);
    }
    expect(peerReflectionProblems(W, "desktop")).toEqual([]);
  });

  test("an unclosed peer CRLF header is malformed", () => {
    peerFile("laptop", "u.md", "---\r\nid: u\r\nworld: other\r\nPattern: shared-pattern\r\n");
    const extra = peerReflectionDirs(W, "desktop");
    expect(listReflections(W, extra)).toEqual([]);
    expect(listReflectionHeads(W, extra)).toEqual([]);
    for (const strict of [() => listReflectionsStrict(W, extra), () => listReflectionHeadsStrict(W, extra)]) {
      expect(thrown(strict)?.message).toContain("laptop/u.md");
    }
    expect(peerReflectionProblems(W, "desktop")).toEqual(["laptop/u.md"]);
  });

  test("peerReflectionProblems names what a tolerant read skips", () => {
    expect(peerReflectionProblems(W, "desktop")).toEqual([]);
    peerReflection("laptop", "ok", "s-1");
    peerFile("laptop", "bad.md", "---\nid: bad\nPattern: shared-pattern\n");
    peerFile("laptop", "elsewhere.md", VALID("elsewhere", "other"));
    writeFileSync(join(tmp, "out.md"), VALID("out"));
    symlinkSync(join(tmp, "out.md"), join(machineDir("laptop"), "reflections", "link.md"));
    peerReflection("server", "ok", "s-2");
    const locked1 = join(machineDir("server"), "reflections");
    chmodSync(locked1, 0o000);
    locked.push(locked1);
    peerFile("desktop", "own-bad.md", "---\nid: own\nPattern: shared-pattern\n");
    expect(peerReflectionProblems(W, "desktop")).toEqual(["laptop/bad.md", "laptop/link.md", `the reflections dir of machine "server"`]);
  });

  test("the skipped-peer log line escapes each label", () => {
    peerFile("laptop", "a\nb.md", "---\nid: x\nPattern: shared-pattern\n");
    listReflections(W, peerReflectionDirs(W, "desktop"));
    const log = stateLog();
    expect(log).toContain(JSON.stringify("laptop/a\nb.md"));
    expect(log.trimEnd().split("\n")).toHaveLength(1);
  });

  test("a pattern named like an Object.prototype member counts once", () => {
    writeReflection(W, {}, "Pattern: constructor\n");
    writeReflection(W, {}, "Pattern: to-string\n");
    expect(patternCounts(W)).toEqual({ constructor: 1, "to-string": 1 });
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

  test("records of another world are skipped before their _src is checked", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1), usage("laptop", 2, { world: "other" }), JSON.stringify({ world: "other", session_id: "s-3" }), line("server", 4, { world: "other" })]);
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [{ world: W, session_id: "laptop/s-1", artifact: "skill:x" }], bad: [], by_machine: { laptop: 1 } });
  });

  test("a line without a string world is bad, since export never writes one", () => {
    batch("laptop", "usage_events", 1, [usage("laptop", 1), line("laptop", 2, { session_id: "s-2" }), line("laptop", 3, { world: 7 })]);
    const { records, bad } = readPeerEvents(W, "usage_events", "desktop", "tolerant");
    expect(records.map((r) => r["session_id"])).toEqual(["laptop/s-1"]);
    expect(bad).toEqual([
      { machine: "laptop", file: "events/usage_events/00000001.jsonl", line: 2 },
      { machine: "laptop", file: "events/usage_events/00000001.jsonl", line: 3 },
    ]);
  });

  test("a stream outside the six synced ones is refused", () => {
    batch("laptop", "proposal_events", 1, [line("laptop", 1, { world: W, pattern: "p" })]);
    for (const mode of ["strict", "tolerant"] as const) {
      expect(thrown(() => readPeerEvents(W, "proposal_events", "desktop", mode))?.message).toContain("proposal_events is not a synced stream");
    }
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
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [], bad: [], by_machine: {} });
    // A peer without this stream is empty too.
    batch("laptop", "critic", 1, [line("laptop", 1, { world: W })]);
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [], bad: [], by_machine: {} });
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
    const tolerant = readPeerEvents(W, "usage_events", "desktop", "tolerant");
    expect(tolerant.records.map((r) => r["session_id"])).toEqual(["laptop/s-1"]);
    expect(tolerant.bad).toEqual([
      { machine: "ghost", file: ".", line: 0 },
      { machine: "laptop", file: "events/usage_events/00000002.jsonl", line: 0 },
    ]);
    const err = thrown(() => readPeerEvents(W, "usage_events", "desktop", "strict"));
    expect(err).toBeInstanceOf(StateReadError);
    expect(err!.message).toContain("ghost");
  });

  test("a linked machines or sync dir is reported, not followed", () => {
    const outside = join(tmp, "outside-machines");
    mkdirSync(join(outside, "laptop", "events", "usage_events"), { recursive: true });
    writeFileSync(join(outside, "laptop", "events", "usage_events", "00000001.jsonl"), `${usage("laptop", 1)}\n`);
    mkdirSync(paths.syncDir(W), { recursive: true });
    symlinkSync(outside, join(paths.syncDir(W), "machines"));
    expect(readPeerEvents(W, "usage_events", "desktop", "tolerant")).toEqual({ records: [], bad: [{ machine: "", file: "machines", line: 0 }], by_machine: {} });
    expect(thrown(() => readPeerEvents(W, "usage_events", "desktop", "strict"))?.message).toContain("machines");

    rmSync(paths.syncDir(W), { recursive: true });
    const outsideSync = join(tmp, "outside-sync");
    mkdirSync(outsideSync, { recursive: true });
    mkdirSync(join(outsideSync, "machines", "laptop", "events", "usage_events"), { recursive: true });
    writeFileSync(join(outsideSync, "machines", "laptop", "events", "usage_events", "00000001.jsonl"), `${usage("laptop", 1)}\n`);
    symlinkSync(outsideSync, paths.syncDir(W));
    expect(readPeerEvents(W, "usage_events", "desktop", "tolerant")).toEqual({ records: [], bad: [{ machine: "", file: ".", line: 0 }], by_machine: {} });
    expect(peerReflectionProblems(W, "desktop")).toEqual([`the sync dir of world "${W}"`]);
  });

  test("a symlinked events or stream dir is reported, not followed", () => {
    const outside = join(tmp, "outside-stream");
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "00000001.jsonl"), `${usage("laptop", 1)}\n`);
    mkdirSync(join(machineDir("laptop"), "events"), { recursive: true });
    symlinkSync(outside, join(machineDir("laptop"), "events", "usage_events"));
    const outsideEvents = join(tmp, "outside-events");
    mkdirSync(join(outsideEvents, "usage_events"), { recursive: true });
    writeFileSync(join(outsideEvents, "usage_events", "00000001.jsonl"), `${usage("server", 1)}\n`);
    mkdirSync(machineDir("server"), { recursive: true });
    symlinkSync(outsideEvents, join(machineDir("server"), "events"));

    expect(readPeerEvents(W, "usage_events", "desktop", "tolerant")).toEqual({
      records: [],
      bad: [
        { machine: "laptop", file: "events/usage_events", line: 0 },
        { machine: "server", file: "events", line: 0 },
      ],
      by_machine: {},
    });
    expect(thrown(() => readPeerEvents(W, "usage_events", "desktop", "strict"))).toBeInstanceOf(StateReadError);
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
