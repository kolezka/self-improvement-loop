// Other machines' evidence, read in place from the sync tree. It never enters
// the local store or its quarantine; a malformed peer line is reported to the
// caller, which owns where it is recorded.

import { type Dirent, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fsx, isSyncCurator, paths, StateReadError, type World } from "@sil/core";
import type { Stream } from "@sil/statedb";
import { dirEntry, type ExtraDir, readReflectionInto, walkEntry } from "./reflections.ts";

export const SYNC_STREAMS: readonly Stream[] = ["usage_events", "nudge_fires", "critic", "human", "reflect_runs", "openclaw_rule_deliveries"];

const BATCH_RE = /^(\d{8,})\.jsonl$/;

/** Names in `dir` that pass `keep`, sorted. A dir that is not there is empty;
 * one that cannot be listed raises StateReadError named by `label`. */
function listDir(dir: string, label: string, keep: (e: Dirent) => boolean): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return [];
    throw new StateReadError(`${label} cannot be listed (${fsx.errnoCode(err)})`);
  }
  return entries
    .filter((e) => !e.name.startsWith(".") && keep(e))
    .map((e) => e.name)
    .sort();
}

/** Every peer machine id under the world's sync tree except `self`, sorted.
 * A symlinked machine entry is listed so its reader reports it; peers write
 * this tree, so no reader follows a symlink in it. */
function peerMachines(world: string, self: string): string[] {
  const dir = join(paths.syncDir(world), "machines");
  return listDir(dir, `the sync machines dir of world ${JSON.stringify(world)}`, (e) => (e.isDirectory() || e.isSymbolicLink()) && e.name !== self);
}

/** The first of `rels` under `machineDir` that is a symlink, as named in `bad`
 * ("." for the machine dir itself), or null. A missing one ends the check. */
function firstLink(machineDir: string, rels: string[], label: string): string | null {
  for (const rel of rels) {
    let isLink: boolean;
    try {
      isLink = lstatSync(join(machineDir, rel)).isSymbolicLink();
    } catch (err) {
      if (fsx.errnoCode(err) === "ENOENT") return null;
      throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
    }
    if (isLink) return rel === "" ? "." : rel;
  }
  return null;
}

/** The sync dir or its `machines` dir when either is a symlink ("." or
 * "machines"), else null. A missing one is no tree. */
function syncRootLink(world: string): "." | "machines" | null {
  for (const rel of [".", "machines"] as const) {
    const p = rel === "." ? paths.syncDir(world) : join(paths.syncDir(world), rel);
    let isLink: boolean;
    try {
      isLink = lstatSync(p).isSymbolicLink();
    } catch (err) {
      if (fsx.errnoCode(err) === "ENOENT") return null;
      throw new StateReadError(`the sync dir of world ${JSON.stringify(world)} cannot be read (${fsx.errnoCode(err)})`);
    }
    if (isLink) return rel;
  }
  return null;
}

const rootLabel = (world: string, root: "." | "machines"): string =>
  root === "." ? `the sync dir of world ${JSON.stringify(world)}` : `the sync machines dir of world ${JSON.stringify(world)}`;

/** Labels of the peer reflection files and dirs a tolerant read of the world
 * skips: symlinks, unreadable entries and malformed files. A linked sync root
 * is one problem; nothing under it is listed. */
export function peerReflectionProblems(world: string, self: string): string[] {
  const root = syncRootLink(world);
  if (root !== null) return [rootLabel(world, root)];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const peer of peerReflectionDirs(world, self)) {
    const e = dirEntry(world, peer);
    for (const { path: p } of walkEntry(e, seen, problems, true)) readReflectionInto(p, world, e.label(p), problems, true);
  }
  return problems;
}

/** Every peer's reflections dir, sorted by machine. A linked sync dir or
 * `machines` dir throws in every mode, so a curator fails loud rather than
 * reading an empty or foreign tree as no peers. */
export function peerReflectionDirs(world: string, self: string): { dir: string; machine: string }[] {
  const root = syncRootLink(world);
  if (root !== null) throw new StateReadError(`${rootLabel(world, root)} is a symlink; peer reflections are not read through it`);
  return peerMachines(world, self).map((machine) => ({ dir: join(paths.syncDir(world), "machines", machine, "reflections"), machine }));
}

/** The reflection dirs the world's evidence is read from: `extra`, plus every
 * peer's reflections when this machine is the world's sync curator. */
export function evidenceDirs(world: World, extra: ExtraDir[] = []): ExtraDir[] {
  if (!isSyncCurator(world)) return extra;
  const self = world.sync?.machine_id;
  // Without its own id the curator would read its own dir as a peer's and count it twice.
  if (!self) throw new Error(`world ${JSON.stringify(world.name)} is a sync curator without a machine_id`);
  return [...extra, ...peerReflectionDirs(world.name, self)];
}

export interface PeerEvents {
  records: Record<string, unknown>[];
  /** `file` is relative to the machine dir; `line` 0 means the path itself (a
   * symlink or not a file). A linked sync root has `machine` "" and `file`
   * "." (the sync dir) or "machines". */
  bad: { machine: string; file: string; line: number }[];
  /** Records read per machine, after dedup. */
  by_machine: Record<string, number>;
}

/** The `_src` of a peer line, or null when it does not name `machine` and an integer row. */
function srcRow(v: unknown, machine: string): number | null {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const src = v as Record<string, unknown>;
  if (src["machine"] !== machine || !Number.isSafeInteger(src["row"])) return null;
  return src["row"] as number;
}

/** Every peer's records of `stream` (one of SYNC_STREAMS) in `world`,
 * machine then batch order. A line of another world is skipped. A line that is
 * not a JSON object, has no string world, or whose `_src` does not name its own
 * machine and a row, is reported in `bad`, as is a symlink or a non-file batch
 * on the peer's path; strict mode throws on any. Rows are deduplicated on
 * `_src`, session ids are qualified by the machine and `_src` is removed. A dir
 * or batch that cannot be read throws in both modes. */
export function readPeerEvents(world: string, stream: Stream, self: string, mode: "strict" | "tolerant"): PeerEvents {
  if (!SYNC_STREAMS.includes(stream)) throw new Error(`${stream} is not a synced stream`);
  const records: Record<string, unknown>[] = [];
  const bad: PeerEvents["bad"] = [];
  // A Map: peer dir names are untrusted, and `constructor` or `__proto__` must count like any other.
  const byMachine = new Map<string, number>();
  const seen = new Set<string>();
  const root = syncRootLink(world);
  if (root !== null) bad.push({ machine: "", file: root, line: 0 });
  for (const machine of root === null ? peerMachines(world, self) : []) {
    const machineDir = join(paths.syncDir(world), "machines", machine);
    const dir = join(machineDir, "events", stream);
    const label = `the ${stream} batches of machine ${JSON.stringify(machine)} in world ${JSON.stringify(world)}`;
    const link = firstLink(machineDir, ["", "events", `events/${stream}`], label);
    if (link !== null) {
      bad.push({ machine, file: link, line: 0 });
      continue;
    }
    const batches = listDir(dir, label, (e) => BATCH_RE.test(e.name));
    // Zero padding sorts by name until a counter outgrows it.
    batches.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    for (const name of batches) {
      const file = `events/${stream}/${name}`;
      let isFile: boolean;
      try {
        isFile = lstatSync(join(dir, name)).isFile();
      } catch (err) {
        throw new StateReadError(`peer batch ${file} of machine ${JSON.stringify(machine)} in world ${JSON.stringify(world)} cannot be read (${fsx.errnoCode(err)})`);
      }
      if (!isFile) {
        bad.push({ machine, file, line: 0 });
        continue;
      }
      let text: string;
      try {
        text = fsx.readText(join(dir, name));
      } catch (err) {
        throw new StateReadError(`peer batch ${file} of machine ${JSON.stringify(machine)} in world ${JSON.stringify(world)} cannot be read (${fsx.errnoCode(err)})`);
      }
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (lines[i]!.trim() === "") continue;
        let v: unknown;
        try {
          v = JSON.parse(lines[i]!);
        } catch {
          v = null;
        }
        if (v === null || typeof v !== "object" || Array.isArray(v)) {
          bad.push({ machine, file, line: i + 1 });
          continue;
        }
        const { _src: src, ...rec } = v as Record<string, unknown>;
        // Export writes only rows with a world, so a line without one is malformed.
        if (typeof rec["world"] !== "string") {
          bad.push({ machine, file, line: i + 1 });
          continue;
        }
        if (rec["world"] !== world) continue;
        const row = srcRow(src, machine);
        if (row === null) {
          bad.push({ machine, file, line: i + 1 });
          continue;
        }
        const key = `${machine}\0${row}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (typeof rec["session_id"] === "string") rec["session_id"] = `${machine}/${rec["session_id"]}`;
        records.push(rec);
        byMachine.set(machine, (byMachine.get(machine) ?? 0) + 1);
      }
    }
  }
  if (mode === "strict" && bad.length > 0) {
    const where = bad.map((b) => (b.line === 0 ? `${b.machine} ${b.file}` : `${b.machine} ${b.file} line ${b.line}`)).join(", ");
    throw new StateReadError(`peer ${stream} of world ${JSON.stringify(world)} has ${bad.length} malformed ${bad.length === 1 ? "entry" : "entries"}: ${where}`);
  }
  return { records, bad, by_machine: Object.fromEntries(byMachine) };
}
