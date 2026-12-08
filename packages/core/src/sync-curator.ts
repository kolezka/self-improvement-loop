// Who may stage and decide on a synced world. Lives in core because both
// @sil/curriculum (apply) and @sil/review (accept, reject, ...) gate on it, and
// review depends on curriculum.

import { type Dirent, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ReviewError, StateReadError } from "./errors.ts";
import * as fsx from "./fsx.ts";
import { syncDir } from "./paths.ts";
import type { World } from "./schemas.ts";
import { isSyncCurator, syncOn } from "./sync-config.ts";

const MAX_CLAIM_BYTES = 64 * 1024;

interface CuratorClaim {
  id: string;
  at: number;
}

/** Epoch ms of `updated` when it is exactly what the exporter writes,
 * `Date.prototype.toISOString()` (YYYY-MM-DDTHH:mm:ss.sssZ), else NaN. The
 * round trip refuses a date that only parses by normalizing, like Feb 30. */
function exportedTime(updated: unknown): number {
  if (typeof updated !== "string") return NaN;
  const at = Date.parse(updated);
  return !Number.isNaN(at) && new Date(at).toISOString() === updated ? at : NaN;
}

/** Whether `path` is a symlink; null when it is not there. */
function isLink(path: string, label: string): boolean | null {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
  }
}

/** One machine's claim. A symlinked file or a claim without an ISO `updated`
 * is skipped into `problems`; content that is not a claim throws. */
function readClaim(dir: string, machine: string, problems: string[]): CuratorClaim | null {
  const label = `machines/${machine}/MACHINE.json`;
  const file = join(dir, machine, "MACHINE.json");
  let stat;
  try {
    stat = lstatSync(file);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
  }
  if (stat.isSymbolicLink()) {
    problems.push(`${label} is a symlink`);
    return null;
  }
  if (!stat.isFile()) throw new StateReadError(`${label} is not a regular file`);
  if (stat.size > MAX_CLAIM_BYTES) throw new StateReadError(`${label} is larger than ${MAX_CLAIM_BYTES} bytes`);
  let v: unknown;
  try {
    v = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new StateReadError(`${label} is not JSON`);
  }
  const c = v as Record<string, unknown> | null;
  if (c === null || typeof c !== "object" || Array.isArray(c)) throw new StateReadError(`${label} is not an object`);
  if (typeof c["curator"] !== "boolean") throw new StateReadError(`${label} has no boolean curator`);
  if (!c["curator"]) return null;
  if (typeof c["id"] !== "string" || !c["id"]) throw new StateReadError(`${label} claims the curator role without an id`);
  const at = exportedTime(c["updated"]);
  if (Number.isNaN(at)) {
    problems.push(`${label} has no ISO updated time`);
    return null;
  }
  return { id: c["id"], at };
}

/** Throws StateReadError when the world's sync dir or its `machines` dir is a
 * symlink: peers write that tree, so no reader follows a link at its root. A
 * missing dir passes. */
export function requireSyncRoot(world: string): void {
  const root = syncDir(world);
  if (isLink(root, "the sync dir")) throw new StateReadError("the sync dir is a symlink");
  if (isLink(join(root, "machines"), "the sync machines dir")) throw new StateReadError("the sync machines dir is a symlink");
}

export interface SyncCurator {
  id: string;
  /** Claims skipped, by label: symlinks and claims without an ISO `updated`. */
  problems: string[];
}

/** The curator's machine_id as the world's sil-data tree records it: the newest
 * `updated` among the MACHINE.json files claiming the role, "unknown" when none
 * does. Peers write this tree, so no symlink in it is followed: a linked sync
 * or machines dir throws, a linked machine dir or claim is skipped and reported.
 * Content that is not a claim throws StateReadError rather than reading as "no
 * curator". */
export function readSyncCurator(world: World): SyncCurator {
  const dir = join(syncDir(world.name), "machines");
  requireSyncRoot(world.name);
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return { id: "unknown", problems: [] };
    throw new StateReadError(`the sync machines dir cannot be listed (${fsx.errnoCode(err)})`);
  }
  const problems: string[] = [];
  let best: CuratorClaim | null = null;
  for (const e of entries.filter((x) => !x.name.startsWith(".")).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.isSymbolicLink()) {
      problems.push(`machines/${e.name} is a symlink`);
      continue;
    }
    if (!e.isDirectory()) continue;
    const claim = readClaim(dir, e.name, problems);
    if (claim && (best === null || claim.at > best.at)) best = claim;
  }
  return { id: best?.id ?? "unknown", problems };
}

/** Why this machine may not run `action` on `world`, or null when it may.
 * Sync-off worlds and the curator itself are never refused. */
export function curatorProblem(world: World, action: string): string | null {
  if (!syncOn(world) || isSyncCurator(world)) return null;
  const self = world.sync?.machine_id ?? "unknown";
  let curator: SyncCurator;
  try {
    curator = readSyncCurator(world);
  } catch (err) {
    if (!(err instanceof StateReadError)) throw err;
    return `${action} runs on the sync curator, which cannot be told from the sync tree (${err.message}); this machine is ${self}`;
  }
  const ignored = curator.problems.length > 0 ? ` (ignored: ${curator.problems.join("; ")})` : "";
  return `${action} runs on the sync curator ${curator.id}; this machine is ${self}${ignored}`;
}

/** Throws ReviewError naming the curator when this machine is not it. */
export function requireCurator(world: World, action: string): void {
  const problem = curatorProblem(world, action);
  if (problem) throw new ReviewError(problem);
}
