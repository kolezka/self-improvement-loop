// Other machines' evidence, read in place from the sync tree. It never enters
// the local store or its quarantine; a malformed peer line is reported to the
// caller, which owns where it is recorded.

import { type Dirent, readdirSync } from "node:fs";
import { join } from "node:path";
import { fsx, isSyncCurator, paths, StateReadError, type World } from "@sil/core";
import type { Stream } from "@sil/statedb";
import type { ExtraDir } from "./reflections.ts";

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
 * Peers write this tree, so a symlink in it is never followed. */
function peerMachines(world: string, self: string): string[] {
  const dir = join(paths.syncDir(world), "machines");
  return listDir(dir, `the sync machines dir of world ${JSON.stringify(world)}`, (e) => e.isDirectory() && e.name !== self);
}

export function peerReflectionDirs(world: string, self: string): { dir: string; machine: string }[] {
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
  bad: { machine: string; file: string; line: number }[];
}

/** The `_src` of a peer line, or null when it does not name `machine` and an integer row. */
function srcRow(v: unknown, machine: string): number | null {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return null;
  const src = v as Record<string, unknown>;
  if (src["machine"] !== machine || !Number.isSafeInteger(src["row"])) return null;
  return src["row"] as number;
}

/** Every peer's records of `stream` in `world`, machine then batch order.
 * Rows are deduplicated on their `_src`, session ids are qualified by the
 * machine and `_src` is removed. A line that is not a JSON object, or whose
 * `_src` does not name its own machine and a row, is reported in `bad`; strict
 * mode throws on any. A dir or batch that cannot be read throws in both modes. */
export function readPeerEvents(world: string, stream: Stream, self: string, mode: "strict" | "tolerant"): PeerEvents {
  const records: Record<string, unknown>[] = [];
  const bad: PeerEvents["bad"] = [];
  const seen = new Set<string>();
  for (const machine of peerMachines(world, self)) {
    const dir = join(paths.syncDir(world), "machines", machine, "events", stream);
    const label = `the ${stream} batches of machine ${JSON.stringify(machine)} in world ${JSON.stringify(world)}`;
    const batches = listDir(dir, label, (e) => e.isFile() && BATCH_RE.test(e.name));
    // Zero padding sorts by name until a counter outgrows it.
    batches.sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    for (const name of batches) {
      const file = `events/${stream}/${name}`;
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
        const row = v !== null && typeof v === "object" && !Array.isArray(v) ? srcRow((v as Record<string, unknown>)["_src"], machine) : null;
        if (row === null) {
          bad.push({ machine, file, line: i + 1 });
          continue;
        }
        const { _src: _drop, ...rec } = v as Record<string, unknown>;
        if (rec["world"] !== world) continue;
        const key = `${machine}\0${row}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (typeof rec["session_id"] === "string") rec["session_id"] = `${machine}/${rec["session_id"]}`;
        records.push(rec);
      }
    }
  }
  if (mode === "strict" && bad.length > 0) {
    const where = bad.map((b) => `${b.machine} ${b.file} line ${b.line}`).join(", ");
    throw new StateReadError(`peer ${stream} of world ${JSON.stringify(world)} has ${bad.length} malformed ${bad.length === 1 ? "line" : "lines"}: ${where}`);
  }
  return { records, bad };
}
