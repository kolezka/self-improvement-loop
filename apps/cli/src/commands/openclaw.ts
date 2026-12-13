// sil openclaw: run the loop against an OpenClaw install.
//
// install  copy the plugin and the skill into ~/.openclaw
// sync     write rules and pending lessons into the workspace bootstrap file
// scan     queue OpenClaw session transcripts for reflection
// enqueue  queue one session, normally called by the plugin at session_end
// status   what is installed and what is queued

import { existsSync } from "node:fs";
import { join } from "node:path";
import { ConfigError, fsx, loadConfig, OpenClawRuleDelivery, ValidationError, worldNamed } from "@sil/core";
import { appendUsageOrSpill } from "@sil/feedback";
import { appendRecordOrSpill } from "@sil/statedb";
import {
  agentStoreFile,
  enqueueSession,
  enqueueStoreSession,
  findSession,
  installIntegration,
  installSkillTargets,
  listSessions,
  paths as ocPaths,
  pluginEnabled,
  recordSessionDelivery,
  scanSessions,
  scanStore,
  storeStatus,
  syncWorkspace,
  writeDeliveryCache,
  type EnqueueResult,
} from "@sil/openclaw";
import { loadEntry } from "@sil/store";
import { resolveWorld } from "../common.ts";

function requireOpenclaw(): void {
  if (!ocPaths.installed()) {
    throw new ConfigError(`no OpenClaw install at ${ocPaths.openclawDir()}. Set OPENCLAW_CONFIG_DIR when it lives elsewhere`);
  }
}

function printResults(results: EnqueueResult[], json: boolean | undefined): void {
  if (json === true) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  for (const r of results) console.log(`${r.status.padEnd(7)} ${r.session_id}  world=${r.world}  ${r.reason}`);
  if (results.length === 0) console.log("no OpenClaw sessions found");
}

export interface InstallOptions {
  world?: string;
  workspace?: string;
  enable?: boolean;
  agents?: string[];
  sil?: string;
}

export function cmdOpenclawInstall(opts: InstallOptions): number {
  requireOpenclaw();
  const cfg = loadConfig();
  const world = resolveWorld(cfg, opts.world);
  const agents = opts.agents ?? [];
  const result = installIntegration({
    world: world.name, skillWorld: world, workspace: opts.workspace, enable: opts.enable === true,
    agents, webPort: cfg.web.port, sil: opts.sil,
  });
  if (agents.length === 0) console.error("warning: no agents configured; OpenClaw hooks are disabled. Re-run install with --agents <id...>");

  console.log(`plugin  ${result.plugin_dir}`);
  console.log(`skill   ${result.skill_file}`);
  console.log(`world   ${world.name}`);
  if (result.skill_targets) console.log(formatSkillTarget(result.skill_targets));
  if (opts.enable === true) {
    console.log(result.enabled ? `enabled in ${result.config_file} (backup at ${result.config_file}.sil-bak)` : "already enabled");
    console.log("restart the OpenClaw gateway to load the plugin");
  } else {
    console.log(`not enabled yet. Run: openclaw plugins enable ${ocPaths.PLUGIN_ID}`);
  }
  return 0;
}

export interface SyncOptions {
  world?: string;
  workspace?: string;
  file?: string;
  limit?: number;
  dryRun?: boolean;
}

function warnIfSyncDeprecated(): void {
  // Older installs may not have written version metadata. Keep legacy sync
  // usable without launching the gateway or requiring its executable.
  const config = fsx.readJsonOr<{ meta?: { lastTouchedVersion?: unknown } } | null>(ocPaths.configFile(), null);
  const version = config?.meta?.lastTouchedVersion;
  const match = typeof version === "string" && /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);
  if (!match) return;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  if (year > 2026 || (year === 2026 && (month > 9 || (month === 9 && day >= 4)))) {
    console.error("warning: sil openclaw sync is deprecated on OpenClaw 2026.9.4 or newer; use sil openclaw deliver and the plugin instead");
  }
}

export function cmdOpenclawSync(opts: SyncOptions): number {
  warnIfSyncDeprecated();
  const cfg = loadConfig();
  const world = resolveWorld(cfg, opts.world);
  const workspace = opts.workspace ?? ocPaths.workspaceDir();
  const result = syncWorkspace(world, { workspace, file: opts.file, limit: opts.limit, dryRun: opts.dryRun === true });

  if (opts.dryRun === true) {
    console.log(result.block);
    console.log(`would write ${result.path}`);
    return 0;
  }
  console.log(`${result.path}: rules=${result.rules ? "yes" : "no"} lessons=${result.lessons.length}`);
  return 0;
}

export interface ScanOptions {
  /** Comma separated agent ids. Given: read their SQLite stores. Absent: the
   * legacy per-session JSONL files. */
  agents?: string;
  world?: string;
  maxAgeHours?: number;
  json?: boolean;
}

export async function cmdOpenclawScan(opts: ScanOptions): Promise<number> {
  requireOpenclaw();
  const cfg = loadConfig();
  // No --world: each session goes to the world that owns its own cwd, not the
  // cwd of this process.
  if (opts.agents !== undefined) {
    const agents = opts.agents.split(",").map((a) => a.trim()).filter((a) => a !== "");
    if (agents.length === 0) throw new ValidationError("--agents needs at least one agent id");
    const results = await scanStore(cfg, { agents, maxAgeHours: opts.maxAgeHours ?? 0, world: opts.world });
    printResults(results, opts.json);
    return results.some((r) => r.status === "error") ? 1 : 0;
  }
  printResults(scanSessions(cfg, { world: opts.world, maxAgeHours: opts.maxAgeHours }), opts.json);
  return 0;
}

export interface EnqueueOptions {
  session?: string;
  agent?: string;
  ended?: boolean;
  world?: string;
  /** OpenClaw's reason the transcript was unavailable at session_end. */
  unavailable?: string;
  json?: boolean;
}

export async function cmdOpenclawEnqueue(opts: EnqueueOptions): Promise<number> {
  requireOpenclaw();
  if (!opts.session) throw new ValidationError("--session <id> is required");
  const cfg = loadConfig();
  // An agent with a store file is read from the store (SQLite, or the
  // Postgres schema its anchor names); one without keeps the legacy JSONL path.
  if (opts.agent !== undefined && existsSync(agentStoreFile(opts.agent))) {
    const result = await enqueueStoreSession(cfg, opts.agent, opts.session, {
      ended: opts.ended === true,
      world: opts.world,
      unavailable: opts.unavailable,
    });
    printResults([result], opts.json);
    // Nonzero so the plugin, which only sees the exit code, logs it.
    return result.status === "failed" || result.status === "error" ? 1 : 0;
  }
  if (opts.unavailable !== undefined) {
    throw new ValidationError(`--unavailable needs --agent with an OpenClaw store (none at ${opts.agent === undefined ? "<no --agent>" : agentStoreFile(opts.agent)})`);
  }
  const session = findSession(opts.session, opts.agent);
  if (!session) {
    console.error(`error: no OpenClaw transcript for session ${opts.session}`);
    return 1;
  }
  printResults([enqueueSession(cfg, session, { ended: opts.ended === true, world: opts.world })], opts.json);
  return 0;
}

export function cmdOpenclawDeliver(opts: { world: string }): number {
  console.log(writeDeliveryCache(worldNamed(loadConfig(), opts.world)));
  return 0;
}

export function cmdOpenclawDelivered(opts: { world: string; session: string; lessons: string }): number {
  const world = worldNamed(loadConfig(), opts.world);
  const ids = opts.lessons.split(",").map((id) => id.trim());
  if (ids.some((id) => id.length === 0)) throw new ValidationError("--lessons requires comma-separated lesson ids");
  const counted = recordSessionDelivery(world.name, opts.session, ids);
  console.log(`counted ${counted.length} lesson deliveries`);
  return 0;
}

export function cmdOpenclawRuleDelivered(opts: { world: string; session: string; revisions: string; at: string }): number {
  const world = worldNamed(loadConfig(), opts.world);
  const event = OpenClawRuleDelivery.safeParse({
    world: world.name, session_id: opts.session, ts: opts.at, revisions: [...new Set(opts.revisions.split(","))],
  });
  if (!event.success || !Number.isFinite(Date.parse(opts.at))) throw new ValidationError("invalid OpenClaw rule delivery receipt");
  reportSpilled(appendRecordOrSpill("openclaw_rule_deliveries", event.data));
  return 0;
}

/** The plugin's detached appends: a record spilled while postgres is out of
 * reach is kept and imported later, so the command still succeeds (design 2.5). */
function reportSpilled(outcome: "db" | "spilled"): void {
  if (outcome === "spilled") console.error("loop state database out of reach: record kept in its spill file for the next import");
}

export function cmdOpenclawUsage(opts: { world: string; session: string; skill: string }): number {
  const world = worldNamed(loadConfig(), opts.world);
  if (!opts.session.trim()) throw new ValidationError("--session requires a nonempty id");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(opts.skill)) throw new ValidationError("--skill requires a skill name");
  reportSpilled(appendUsageOrSpill({ ts: fsx.nowIso(), session_id: opts.session, world: world.name, kind: "skill", ref: `skill:${opts.skill}`, detail: {} }));
  return 0;
}

function formatSkillTarget({ target, listed }: { target: string; listed: boolean }): string {
  return `skill symlink target ${target}: ${listed ? "listed" : "not listed"}`;
}

export interface StatusOptions {
  json?: boolean;
}

export async function cmdOpenclawStatus(opts: StatusOptions): Promise<number> {
  const installed = ocPaths.installed();
  const workspace = installed ? ocPaths.workspaceDir() : null;
  const sessions = installed ? listSessions() : [];
  const stores = installed ? await storeStatus() : [];
  const skillTargets = installed ? loadConfig().worlds.filter((world) => world.skills_link_dir).map((world) => {
    const { target, listed } = installSkillTargets({ world });
    return { world: world.name, target, listed };
  }) : [];

  const status = {
    openclaw_dir: ocPaths.openclawDir(),
    installed,
    workspace,
    plugin_dir: ocPaths.pluginDir(),
    plugin_installed: existsSync(join(ocPaths.pluginDir(), "openclaw.plugin.json")),
    plugin_enabled: installed ? pluginEnabled() : false,
    skill_installed: workspace ? existsSync(join(ocPaths.skillDir(workspace), "SKILL.md")) : false,
    skill_targets: skillTargets,
    sessions: sessions.length,
    queued: sessions.filter((s) => loadEntry("pending", s.session_id) !== null).length,
    stores,
  };

  if (opts.json === true) {
    console.log(JSON.stringify(status, null, 2));
    return status.stores.some((s) => s.error) ? 1 : 0;
  }
  console.log(`openclaw dir     ${status.openclaw_dir}${status.installed ? "" : " (missing)"}`);
  console.log(`workspace        ${status.workspace ?? "-"}`);
  console.log(`plugin           ${status.plugin_installed ? "installed" : "not installed"}, ${status.plugin_enabled ? "enabled" : "not enabled"}`);
  console.log(`skill            ${status.skill_installed ? "installed" : "not installed"}`);
  for (const target of status.skill_targets) console.log(`${target.world}: ${formatSkillTarget(target)}`);
  console.log(`sessions         ${status.sessions} (${status.queued} pending in queue)`);
  for (const s of status.stores) {
    console.log(`store ${s.agent.padEnd(10)} ${s.error ? `error: ${s.error}` : `${s.sessions} sessions (${s.queued} pending in queue)${s.engine === "postgres" ? ", postgres" : ""}`}`);
  }
  return status.stores.some((s) => s.error) ? 1 : 0;
}
