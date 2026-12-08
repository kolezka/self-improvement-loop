// sil sync: enable, disable, now, status. Sync shares a world's evidence
// across the operator's machines through the sil-data branch of its target.

import { hostname } from "node:os";
import { Config, ConfigError, loadConfig, paths, saveConfig, SLUG_RE, syncOn, targetRoot, ValidationError, type World, worldNamed, writeHookSnapshot } from "@sil/core";
import { git } from "@sil/curriculum";
import { checkOriginHistory, ensureDataTree, exportNew, fetchData, readMachineClaims, requireSyncGit, SyncError } from "@sil/sync";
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
  }
  for (const [step, error] of Object.entries(r.errors)) console.error(`${world}: error: ${step}: ${error}`);
  if (r.pull_outcome === "blocked" || r.pull_outcome === "incomplete") {
    if (r.errors.pull === undefined) console.error(`${world}: error: pull ${r.pull_outcome}: ${r.pull_detail}`);
  }
}

/** A pass that failed a step, or whose pull is blocked or incomplete. */
const failed = (r: SyncPassResult): boolean => Object.keys(r.errors).length > 0 || r.pull_outcome === "blocked" || r.pull_outcome === "incomplete";

export interface SyncEnableOptions {
  world: string;
  curator?: boolean;
  machineId?: string;
}

/** Refuses while any other machine's claim says it is the curator: the old
 * curator is demoted first, and its next export publishes that. A claim that
 * cannot be read refuses too. */
function requireNoOtherCurator(world: World, self: string): void {
  for (const peer of readMachineClaims(world)) {
    if (peer.id === self) continue;
    if (peer.problem !== null) throw new SyncError(`cannot tell whether machine ${peer.id} is the curator (${peer.problem}); not switching the curator`);
    if (peer.curator) {
      const pending = peer.pending_proposals ?? [];
      throw new SyncError(
        `machine ${peer.id} is the curator${pending.length > 0 ? ` with pending proposals (${pending.join(", ")})` : ""}; ` +
          `demote it first (sil sync enable --world ${world.name} there, then sil sync now), then retry`,
      );
    }
  }
}

/** Enable writes the config only once this attempt has pulled the default
 * branch and recorded it as ready: until then synced reads refuse, so a config
 * that says "synced" without it would break the world. A ref left by an earlier
 * attempt proves nothing about this one. */
export async function cmdSyncEnable(opts: SyncEnableOptions, deps: Deps = defaultDeps): Promise<number> {
  requireSyncGit();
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

  const outcome = await deps.worker.withLock(async () => {
    const { branch } = checkOriginHistory(target);
    // Joined as a non-curator: the claim says curator only once the config does.
    const probe = { ...enabled, sync: { ...enabled.sync!, curator: false } };
    ensureDataTree(probe);
    fetchData(probe);
    if (opts.curator) requireNoOtherCurator(probe, machineId);
    const result = await deps.worker.syncPass(probe, next, new Date(), { push: false, fetch: false });
    // Both refs, written by this pull: problems or a ready error mean it wrote neither, whatever an earlier attempt left.
    const pull = result.pull;
    const ready =
      pull !== null && pull.ready_error === null && pull.problems.length === 0 && (pull.pulled || pull.reason === null) &&
      git.readOriginHead(target) === branch && git.readReadyTip(target) === pull.to;
    if (!ready) return { result, branch, saved: false, claim: null };
    saveConfig(next);
    writeHookSnapshot(next);
    let claim: string | null = null;
    if (opts.curator) {
      try {
        exportNew(enabled);
      } catch (e) {
        claim = (e as Error).message;
      }
    }
    return { result, branch, saved: true, claim };
  });

  const { result, branch, saved, claim } = outcome;
  printPass(world.name, result);
  if (!saved) {
    const why = result.pull_detail ?? result.errors.pull ?? `origin's ${branch} was not recorded as ready`;
    console.error(`error: sync not enabled for world ${world.name}: the default branch ${branch} could not be pulled and recorded as ready (${why}); the config is unchanged`);
    return 1;
  }
  console.log(`sync enabled for world ${world.name}: machine ${machineId}${opts.curator ? " (curator)" : ""}, data tree ${paths.syncDir(world.name)}`);
  if (claim !== null) console.error(`${world.name}: error: the curator claim could not be exported (${claim}); the worker retries`);
  return failed(result) || claim !== null ? 1 : 0;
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
  requireSyncGit();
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
  console.log(`  local export quarantine: ${counts(r.local_export_quarantined)}`);
  const p = r.last_pull_result;
  console.log(`  last pull: ${r.pull_outcome ?? "never"}${r.pull_detail ? ` (${r.pull_detail})` : ""}`);
  if (p !== null) {
    if (p.pulled) console.log(`  moved ${p.from.slice(0, 12)}..${p.to.slice(0, 12)}`);
    for (const k of p.kept) console.log(`  kept link ${k.link} (${k.pattern}): ${k.reason}`);
  }
  for (const problem of deps.worker.syncProblems(r)) console.log(`  error: ${problem}`);
  if (r.peers.length === 0) console.log("  peers: none seen");
  for (const peer of r.peers) {
    if (peer.problem !== null) console.log(`  peer ${peer.id}: ${peer.problem}`);
    else console.log(`  peer ${peer.id}: updated ${peer.updated ?? "?"}${peer.curator ? ` (curator, ${peer.pending_proposals!.length} pending)` : ""}`);
    const events = Object.entries(peer.events ?? {}).filter(([, c]) => c.readable > 0 || c.bad > 0);
    for (const [stream, c] of events) console.log(`    ${stream}: ${c.readable} readable${c.bad > 0 ? `, ${c.bad} malformed` : ""}`);
  }
  for (const problem of r.peer_reflection_problems ?? []) console.log(`  peer reflection skipped: ${problem}`);
}

export function cmdSyncStatus(opts: { world?: string; json?: boolean }, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const worlds = opts.world === undefined ? cfg.worlds.filter(syncOn) : [worldNamed(cfg, opts.world)];
  const reports = worlds.map((w) => (syncOn(w) ? { enabled: true as const, ...deps.worker.syncReport(w, { evidence: true }) } : { enabled: false as const, world: w.name }));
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
