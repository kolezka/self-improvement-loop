// sil sync: enable, disable, now, status. Sync shares a world's evidence
// across the operator's machines through the sil-data branch of its target.

import { hostname } from "node:os";
import { Config, ConfigError, loadConfig, paths, saveConfig, SLUG_RE, syncOn, targetRoot, ValidationError, type World, worldNamed, writeHookSnapshot } from "@sil/core";
import { git } from "@sil/curriculum";
import { checkOriginHistory, ensureDataTree, fetchData, readMachineClaims, SyncError } from "@sil/sync";
import type { SyncPassResult, SyncReport } from "@sil/worker";
import { defaultDeps, type Deps } from "../deps.ts";

/** A machine id from a host name: its first label, lower case, runs of
 * anything else as one dash. Empty when nothing usable is left. */
export function hostSlug(host: string): string {
  return (host.split(".")[0] ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 64)
    .replace(/-+$/, "");
}

/** `cfg` with `world`'s sync block replaced, validated as a whole. */
function withSync(cfg: Config, world: World, sync: NonNullable<World["sync"]>): Config {
  return Config.parse({ ...cfg, worlds: cfg.worlds.map((w) => (w.name === world.name ? { ...w, sync } : w)) });
}

function printPass(world: string, r: SyncPassResult): void {
  for (const [step, what] of Object.entries(r.done)) console.log(`${world}: ${step}: ${what}`);
  const p = r.pull;
  if (p !== null) {
    if (p.note) console.log(`${world}: pull note: ${p.note}`);
    for (const k of p.kept) console.log(`${world}: kept link ${k.link} (${k.pattern}): ${k.reason}`);
    if (p.removed.length > 0) console.log(`${world}: removed links: ${p.removed.join(", ")}`);
    if (p.ready_error) console.error(`${world}: error: ready: ${p.ready_error}`);
  }
  for (const [step, error] of Object.entries(r.errors)) console.error(`${world}: error: ${step}: ${error}`);
}

const failed = (r: SyncPassResult): boolean => Object.keys(r.errors).length > 0 || Boolean(r.pull?.ready_error);

export interface SyncEnableOptions {
  world: string;
  curator?: boolean;
  machineId?: string;
}

/** Refuses when another machine claims the curator role with proposals still
 * pending: moving them is out of scope, and they would be orphaned. */
function requireCuratorFree(world: World, self: string): void {
  for (const peer of readMachineClaims(world)) {
    if (peer.id === self) continue;
    if (peer.problem !== null) throw new SyncError(`cannot tell whether machine ${peer.id} is the curator (${peer.problem}); not switching the curator`);
    if (peer.curator && (peer.pending_proposals ?? []).length > 0) {
      throw new SyncError(
        `machine ${peer.id} is the curator with pending proposals (${peer.pending_proposals!.join(", ")}); ` +
          "accept or reject them there, or let it finish, before making this machine the curator",
      );
    }
  }
}

export async function cmdSyncEnable(opts: SyncEnableOptions, deps: Deps = defaultDeps): Promise<number> {
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  // Keep a machine id once set: changing it orphans the old directory in sil-data.
  const machineId = opts.machineId ?? world.sync?.machine_id ?? hostSlug(hostname());
  if (!SLUG_RE.test(machineId) || machineId.length > 64) {
    throw new ValidationError(`machine id ${JSON.stringify(machineId)} is not a slug; pass --machine-id <slug>`);
  }
  const next = withSync(cfg, world, {
    enabled: true,
    machine_id: machineId,
    push_interval_minutes: world.sync?.push_interval_minutes ?? 30,
    curator: opts.curator === true,
  });
  const enabled = worldNamed(next, world.name);
  const target = targetRoot(enabled);
  const { branch } = checkOriginHistory(target);

  const result = await deps.worker.withLock(async () => {
    // Joined as a non-curator first: the peers' claims are read from origin
    // before this machine claims the role.
    const probe = { ...enabled, sync: { ...enabled.sync!, curator: false } };
    ensureDataTree(probe);
    fetchData(probe);
    if (opts.curator) requireCuratorFree(probe, machineId);
    saveConfig(next);
    writeHookSnapshot(next);
    return deps.worker.syncPass(enabled, next, new Date(), { push: false, fetch: false });
  });
  console.log(`sync enabled for world ${world.name}: machine ${machineId}${opts.curator ? " (curator)" : ""}, data tree ${paths.syncDir(world.name)}`);
  printPass(world.name, result);
  const ready = git.readOriginHead(target);
  if (ready === null) {
    const why = result.pull?.reason ?? result.errors.pull ?? "no pull reached it";
    console.error(`error: origin's default branch ${branch} is not recorded as ready yet (${why}); fix that and run sil sync now --world ${world.name}`);
    return 1;
  }
  return failed(result) ? 1 : 0;
}

export function cmdSyncDisable(opts: { world: string }): number {
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  if (!syncOn(world)) {
    console.log(`sync is already off for world ${world.name}`);
    return 0;
  }
  const next = withSync(cfg, world, { ...world.sync!, enabled: false });
  saveConfig(next);
  writeHookSnapshot(next);
  console.log(`sync disabled for world ${world.name}; the data tree at ${paths.syncDir(world.name)} and the sil-data branch stay`);
  return 0;
}

function syncedWorlds(cfg: Config, name: string | undefined): World[] {
  if (name === undefined) return cfg.worlds.filter(syncOn);
  const world = worldNamed(cfg, name);
  if (!syncOn(world)) throw new ConfigError(`sync is not enabled for world ${JSON.stringify(name)}; run sil sync enable --world ${name}`);
  return [world];
}

export async function cmdSyncNow(opts: { world?: string }, deps: Deps = defaultDeps): Promise<number> {
  const cfg = loadConfig();
  const worlds = syncedWorlds(cfg, opts.world);
  if (worlds.length === 0) {
    console.log("no world has sync enabled");
    return 0;
  }
  const results = await deps.worker.withLock(async () => {
    const out: [string, SyncPassResult][] = [];
    for (const w of worlds) out.push([w.name, await deps.worker.syncPass(w, cfg, new Date(), { force: true, fetch: true })]);
    return out;
  });
  for (const [name, r] of results) printPass(name, r);
  return results.some(([, r]) => failed(r)) ? 1 : 0;
}

const counts = (m: Record<string, number>): string =>
  Object.keys(m).length === 0 ? "none" : Object.entries(m).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join(" ");

function printReport(r: SyncReport, deps: Deps): void {
  console.log(`world ${r.world}: machine ${r.machine_id ?? "?"}${r.curator ? " (curator)" : ""}`);
  console.log(`  last export ${r.last_export ?? "never"}, push ${r.last_push ?? "never"}, fetch ${r.last_fetch ?? "never"}, pull ${r.last_pull ?? "never"}`);
  console.log(`  exported up to row: ${counts(r.exported)}`);
  console.log(`  rows without a world: ${counts(r.worldless)}`);
  console.log(`  quarantined: ${counts(r.quarantined)}`);
  const p = r.last_pull_result;
  if (p !== null) {
    console.log(`  last pull: ${p.pulled ? `pulled ${p.from.slice(0, 12)}..${p.to.slice(0, 12)}` : (p.reason ?? "up to date")}`);
    if (p.note) console.log(`  pull note: ${p.note}`);
    for (const k of p.kept) console.log(`  kept link ${k.link} (${k.pattern}): ${k.reason}`);
  }
  for (const problem of deps.worker.syncProblems(r)) console.log(`  error: ${problem}`);
  if (r.peers.length === 0) console.log("  peers: none seen");
  for (const peer of r.peers) {
    if (peer.problem !== null) console.log(`  peer ${peer.id}: ${peer.problem}`);
    else console.log(`  peer ${peer.id}: updated ${peer.updated ?? "?"}${peer.curator ? ` (curator, ${peer.pending_proposals!.length} pending)` : ""}`);
  }
}

export function cmdSyncStatus(opts: { world?: string; json?: boolean }, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const worlds = opts.world === undefined ? cfg.worlds.filter(syncOn) : [worldNamed(cfg, opts.world)];
  const reports = worlds.map((w) => (syncOn(w) ? { enabled: true as const, ...deps.worker.syncReport(w) } : { enabled: false as const, world: w.name }));
  if (opts.json) {
    console.log(JSON.stringify({ worlds: reports }, null, 2));
    return 0;
  }
  if (reports.length === 0) console.log("no world has sync enabled");
  for (const r of reports) {
    if (!r.enabled) console.log(`world ${r.world}: sync off`);
    else printReport(r, deps);
  }
  return 0;
}
