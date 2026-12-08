// Who may stage and decide on a synced world. Lives in core because both
// @sil/curriculum (apply) and @sil/review (accept, reject, ...) gate on it, and
// review depends on curriculum.

import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ReviewError, StateReadError } from "./errors.ts";
import * as fsx from "./fsx.ts";
import { syncDir } from "./paths.ts";
import type { World } from "./schemas.ts";
import { isSyncCurator, syncOn } from "./sync-config.ts";

const MAX_CLAIM_BYTES = 64 * 1024;

interface CuratorClaim {
  id: string;
  updated: string;
}

function readClaim(dir: string, machine: string): CuratorClaim | null {
  const label = `machines/${machine}/MACHINE.json`;
  const file = join(dir, machine, "MACHINE.json");
  let stat;
  try {
    stat = lstatSync(file);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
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
  if (typeof c["id"] !== "string" || !c["id"] || typeof c["updated"] !== "string") {
    throw new StateReadError(`${label} claims the curator role without an id and updated time`);
  }
  return { id: c["id"], updated: c["updated"] };
}

/** The curator's machine_id as the world's sil-data tree records it: the newest
 * `updated` among the MACHINE.json files claiming the role, "unknown" when none
 * does. A claim that cannot be read throws StateReadError rather than reading as
 * "no curator". */
export function syncCuratorId(world: World): string {
  const dir = join(syncDir(world.name), "machines");
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return "unknown";
    throw new StateReadError(`machines/ in the sync tree cannot be listed (${fsx.errnoCode(err)})`);
  }
  let best: CuratorClaim | null = null;
  for (const name of names.sort()) {
    if (!lstatSync(join(dir, name)).isDirectory()) continue;
    const claim = readClaim(dir, name);
    if (claim && (best === null || claim.updated > best.updated)) best = claim;
  }
  return best?.id ?? "unknown";
}

/** Why this machine may not run `action` on `world`, or null when it may.
 * Sync-off worlds and the curator itself are never refused. */
export function curatorProblem(world: World, action: string): string | null {
  if (!syncOn(world) || isSyncCurator(world)) return null;
  const self = world.sync?.machine_id ?? "unknown";
  let curator: string;
  try {
    curator = syncCuratorId(world);
  } catch (err) {
    if (!(err instanceof StateReadError)) throw err;
    return `${action} runs on the sync curator, which cannot be told from the sync tree (${err.message}); this machine is ${self}`;
  }
  return `${action} runs on the sync curator ${curator}; this machine is ${self}`;
}

/** Throws ReviewError naming the curator when this machine is not it. */
export function requireCurator(world: World, action: string): void {
  const problem = curatorProblem(world, action);
  if (problem) throw new ReviewError(problem);
}
