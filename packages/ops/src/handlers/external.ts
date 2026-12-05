// Artifacts the host already has that sil did not promote: skills, agents,
// hooks and rules files found on disk, minus every pattern in the world's
// ledger. Read only. What is not there contributes nothing; what is there but
// cannot be read raises StateReadError, so a partial list never looks whole.
//
// A gateway world (skills_link_dir set) reads OpenClaw's dirs and never the
// Claude config dir; any other world reads the Claude config dir and never
// OpenClaw's. Both read world.skill_inventory_dirs.

import { accessSync, constants, readdirSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fsx, ledgerPath, paths, servedType, StateReadError, worldClaudeConfigDir, type Config, type Scorecard, type World } from "@sil/core";
import * as feedback from "@sil/feedback";
import { paths as ocPaths } from "@sil/openclaw";
import { listReflectionHeadsStrict, loadLedger } from "@sil/store";
import type { ExternalPreviewArgs, WorldArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";

export type ExternalType = "skill" | "agent" | "hook" | "rules";

/** The scorecard fields the console's table shows, and no others: up to
 * EXTERNAL_ROW_CAP rows go through OpenClaw's 262144 byte reply cap. */
export type ExternalScorecard = Pick<
  Scorecard,
  | "uses_30d"
  | "helpful"
  | "misfired"
  | "human_good"
  | "human_bad"
  | "recurrence_30d"
  | "proposal"
  | "reason"
  | "rate_baseline"
  | "rate_since_promotion"
  | "rate_since_revision"
>;

export interface ExternalRow {
  ref: string;
  artifact_type: ExternalType;
  name: string;
  source: string;
  path: string;
  uses_30d: number | null;
  // The rest mirror a router.inventory row, so the console shows both alike.
  served_by: string;
  status: "external";
  reflections: number;
  scorecard: ExternalScorecard | null;
}

export interface ExternalList {
  rows: ExternalRow[];
  truncated: boolean;
}

/** Total rows returned. A host with more than this is reported as truncated. */
export const EXTERNAL_ROW_CAP = 2000;
/** Preview bodies are cut here, on a character boundary. */
export const EXTERNAL_PREVIEW_MAX_CHARS = 256 * 1024;
// A hook command naming sil's plugin is sil's own and not listed.
const SIL_HOOK_MARKERS = ["self-improvement-loop", "SIL_HOOK_MODULE"];

interface Found {
  row: ExternalRow;
  // A hook row has no file of its own; its preview is this settings fragment.
  inline: string | null;
}

class Collector {
  readonly found: Found[] = [];
  readonly refs = new Set<string>();
  truncated = false;
  constructor(private readonly excluded: ReadonlySet<string>) {}

  get full(): boolean {
    return this.found.length >= EXTERNAL_ROW_CAP;
  }

  add(type: ExternalType, name: string, source: string, path: string, inline: string | null = null): void {
    const ref = `${type}:${name}`;
    // The first source in scan order wins; a skill in two dirs is one row.
    if (this.refs.has(ref)) return;
    if (type !== "rules" && this.excluded.has(ref)) return;
    if (this.full) {
      this.truncated = true;
      return;
    }
    this.refs.add(ref);
    this.found.push({
      row: { ref, artifact_type: type, name, source, path, uses_30d: null, served_by: path, status: "external", reflections: 0, scorecard: null },
      inline,
    });
  }
}

function listDir(dir: string, label: string): string[] {
  try {
    return readdirSync(dir).sort();
  } catch (err) {
    const code = fsx.errnoCode(err);
    if (code === "ENOENT" || code === "ENOTDIR") return [];
    throw new StateReadError(`${label} cannot be listed (${code})`);
  }
}

/** True for a readable file, false when it is not there. Raises when it
 * exists but cannot be read. */
function readableFile(path: string, label: string): boolean {
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, constants.R_OK);
    return true;
  } catch (err) {
    const code = fsx.errnoCode(err);
    if (code === "ENOENT" || code === "ENOTDIR") return false;
    throw new StateReadError(`${label} cannot be read (${code})`);
  }
}

function readJsonIfPresent(path: string, label: string): Record<string, unknown> | null {
  let text: string | null;
  try {
    text = fsx.readTextIfPresent(path);
  } catch (err) {
    throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
  }
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new StateReadError(`${label} is not valid JSON`);
  }
  if (!isRecord(parsed)) throw new StateReadError(`${label} is not a JSON object`);
  return parsed;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function scanSkills(c: Collector, dir: string, source: string, prefix = ""): void {
  for (const name of listDir(dir, `the skills dir of ${source}`)) {
    if (c.full) {
      c.truncated = true;
      return;
    }
    const file = join(dir, name, "SKILL.md");
    if (readableFile(file, `the skill ${name} of ${source}`)) c.add("skill", `${prefix}${name}`, source, file);
  }
}

function scanAgents(c: Collector, dir: string, source: string, prefix = ""): void {
  for (const name of listDir(dir, `the agents dir of ${source}`)) {
    if (c.full) {
      c.truncated = true;
      return;
    }
    if (!name.endsWith(".md")) continue;
    const file = join(dir, name);
    if (readableFile(file, `the agent ${name} of ${source}`)) c.add("agent", `${prefix}${name.slice(0, -3)}`, source, file);
  }
}

function scanRulesFile(c: Collector, file: string, source: string, name: string): void {
  if (readableFile(file, `${name} of ${source}`)) c.add("rules", name, source, file);
}

function scanInventoryDirs(c: Collector, world: World, skip: ReadonlySet<string>): void {
  for (const dir of world.skill_inventory_dirs) {
    const base = resolve(paths.expandHome(dir));
    if (skip.has(base)) continue;
    scanSkills(c, base, "inventory");
  }
}

// --- Claude Code host ----------------------------------------------------------

function scanClaude(c: Collector, world: World): void {
  const dir = worldClaudeConfigDir(world);
  scanSkills(c, join(dir, "skills"), "claude:skills");
  scanAgents(c, join(dir, "agents"), "claude:agents");
  const settings = readJsonIfPresent(join(dir, "settings.json"), "the Claude settings.json");
  scanPlugins(c, dir, settings);
  scanHooks(c, join(dir, "settings.json"), settings);
  scanRulesFile(c, join(dir, "CLAUDE.md"), "claude", "CLAUDE.md");
  scanInventoryDirs(c, world, new Set());
}

interface PluginInstall {
  installPath: string;
  stamp: string;
}

/** The newest install of each plugin, by lastUpdated then installedAt. When
 * settings.json carries enabledPlugins, only the plugins it sets true. */
function scanPlugins(c: Collector, dir: string, settings: Record<string, unknown> | null): void {
  const manifest = readJsonIfPresent(join(dir, "plugins", "installed_plugins.json"), "installed_plugins.json");
  if (manifest === null) return;
  const plugins = manifest["plugins"];
  if (!isRecord(plugins)) throw new StateReadError("installed_plugins.json has no plugins object");
  const enabled = settings !== null && isRecord(settings["enabledPlugins"]) ? settings["enabledPlugins"] : null;
  for (const key of Object.keys(plugins).sort()) {
    if (enabled !== null && !(Object.hasOwn(enabled, key) && enabled[key] === true)) continue;
    const entries = plugins[key];
    if (!Array.isArray(entries)) throw new StateReadError(`installed_plugins.json entry ${key} is not a list`);
    let newest: PluginInstall | null = null;
    for (const entry of entries) {
      if (!isRecord(entry) || typeof entry["installPath"] !== "string" || !entry["installPath"]) {
        throw new StateReadError(`installed_plugins.json entry ${key} has no installPath`);
      }
      const stamp = String(entry["lastUpdated"] ?? entry["installedAt"] ?? "");
      if (newest === null || stamp > newest.stamp) newest = { installPath: entry["installPath"], stamp };
    }
    if (newest === null) continue;
    const name = key.includes("@") ? key.slice(0, key.indexOf("@")) : key;
    // Claude Code names plugin skills and agents "<plugin>:<name>", and the
    // usage log records them under that name.
    scanSkills(c, join(newest.installPath, "skills"), `plugin:${name}`, `${name}:`);
    scanAgents(c, join(newest.installPath, "agents"), `plugin:${name}`, `${name}:`);
  }
}

/** One row per event and matcher group. sil's own hooks are skipped. */
function scanHooks(c: Collector, file: string, settings: Record<string, unknown> | null): void {
  if (settings === null || settings["hooks"] === undefined) return;
  const hooks = settings["hooks"];
  if (!isRecord(hooks)) throw new StateReadError("the hooks in the Claude settings.json are not an object");
  for (const event of Object.keys(hooks).sort()) {
    const groups = hooks[event];
    if (!Array.isArray(groups)) throw new StateReadError(`the ${event} hooks in the Claude settings.json are not a list`);
    groups.forEach((group, i) => {
      const text = JSON.stringify(group, null, 2) ?? "";
      if (SIL_HOOK_MARKERS.some((m) => text.includes(m))) return;
      const matcher = isRecord(group) && typeof group["matcher"] === "string" && group["matcher"] ? group["matcher"] : null;
      let name = matcher ? `${event}:${matcher}` : event;
      if (c.refs.has(`hook:${name}`)) name = `${name}#${i + 1}`;
      c.add("hook", name, "claude:settings", file, text);
    });
  }
}

// --- OpenClaw gateway ----------------------------------------------------------

function scanGateway(c: Collector, world: World): void {
  const ocDir = ocPaths.openclawDir();
  const config = readJsonIfPresent(ocPaths.configFile(), "openclaw.json");
  // sil's own skills live in skills_link_dir; they are listed as promoted.
  const own = new Set<string>([resolve(paths.expandHome(world.skills_link_dir!))]);
  scanInventoryDirs(c, world, own);

  const skills = config !== null && isRecord(config["skills"]) ? config["skills"] : null;
  const load = skills !== null && isRecord(skills["load"]) ? skills["load"] : null;
  const extra = load?.["extraDirs"];
  if (extra !== undefined) {
    if (!Array.isArray(extra)) throw new StateReadError("openclaw.json skills.load.extraDirs is not a list");
    for (const raw of extra) {
      if (typeof raw !== "string" || !raw) throw new StateReadError("openclaw.json skills.load.extraDirs has a non-string entry");
      const expanded = paths.expandHome(raw);
      const dir = isAbsolute(expanded) ? resolve(expanded) : resolve(ocDir, expanded);
      if (own.has(dir)) continue;
      scanSkills(c, dir, "openclaw:extraDirs");
    }
  }

  // Safe after the strict read above: workspaceDir's own read of the same
  // file is tolerant, and the file has already been proven readable JSON.
  const workspace = ocPaths.workspaceDir();
  const workspaceSkills = resolve(join(workspace, "skills"));
  if (!own.has(workspaceSkills)) scanSkills(c, workspaceSkills, "openclaw:workspace");
  scanSkills(c, join(ocDir, "plugin-skills"), "openclaw:plugin-skills");
  scanRulesFile(c, join(workspace, "AGENTS.md"), "openclaw:workspace", "AGENTS.md");
}

// --- shared --------------------------------------------------------------------

/** Every "type:name" the ledger knows, whatever its status, so a pattern sil
 * staged, retired or deleted is never shown as somebody else's. */
function ledgerRefs(world: World): Set<string> {
  const ledger = loadLedger(ledgerPath(world));
  const out = new Set<string>();
  for (const entry of Object.values(ledger.entries)) {
    out.add(`${entry.artifact_type}:${entry.pattern}`);
    out.add(`${servedType(entry)}:${entry.pattern}`);
  }
  return out;
}

function compactCard(card: Scorecard): ExternalScorecard {
  return {
    uses_30d: card.uses_30d,
    helpful: card.helpful,
    misfired: card.misfired,
    human_good: card.human_good,
    human_bad: card.human_bad,
    recurrence_30d: card.recurrence_30d,
    proposal: card.proposal,
    reason: card.reason,
    rate_baseline: card.rate_baseline,
    rate_since_promotion: card.rate_since_promotion,
    rate_since_revision: card.rate_since_revision,
  };
}

/** Scorecard, reflection count and uses_30d for each row, read strictly as
 * router.inventory reads them: an input that is there but unreadable raises.
 *
 * uses_30d comes from the card. It counts the same usage_events stream over
 * the same 30 day window the old per-row count did, and a skill or agent with
 * any use in the world has a card, so no card means 0 uses. A hook or rules
 * row without a card has no use record at all and stays null. */
function fillStats(world: World, cfg: Config, rows: ExternalRow[], now: Date): void {
  const cards = new Map<string, Scorecard>();
  for (const card of feedback.scorecards(world, cfg, { strict: true, now })) cards.set(card.ref, card);
  // Reflections that cite the ref in artifacts_used, artifacts_helpful or
  // artifacts_misfired, each reflection once. feedback_events repeats those
  // lists and adds only rule: refs, which no row here carries.
  const reflections = new Map<string, number>();
  for (const head of listReflectionHeadsStrict(world.name)) {
    for (const ref of new Set([...head.artifacts_used, ...head.artifacts_helpful, ...head.artifacts_misfired])) {
      reflections.set(ref, (reflections.get(ref) ?? 0) + 1);
    }
  }
  for (const row of rows) {
    const card = cards.get(row.ref);
    row.scorecard = card ? compactCard(card) : null;
    row.reflections = reflections.get(row.ref) ?? 0;
    if (card) row.uses_30d = card.uses_30d;
    else if (row.artifact_type === "skill" || row.artifact_type === "agent") row.uses_30d = 0;
  }
}

function collect(world: World): Collector {
  const c = new Collector(ledgerRefs(world));
  if (world.skills_link_dir) scanGateway(c, world);
  else scanClaude(c, world);
  return c;
}

export function listExternal(world: World, cfg: Config, now: Date = new Date()): ExternalList {
  const c = collect(world);
  const rows = c.found.map((f) => f.row);
  fillStats(world, cfg, rows, now);
  return { rows, truncated: c.truncated };
}

export interface ExternalPreview {
  ref: string;
  path: string;
  body: string;
  truncated: boolean;
}

/** The body behind one ref of the current list. The ref is looked up, never
 * turned into a path, so only a file the list itself found can be read. */
export function previewExternal(world: World, ref: string): ExternalPreview {
  const hit = collect(world).found.find((f) => f.row.ref === ref);
  if (!hit) throw new StateReadError(`${ref} is not an artifact on this host`);
  let body: string;
  if (hit.inline !== null) {
    body = hit.inline;
  } else {
    try {
      body = readFileSync(hit.row.path, "utf8");
    } catch (err) {
      throw new StateReadError(`${ref} cannot be read (${fsx.errnoCode(err)})`);
    }
  }
  const truncated = body.length > EXTERNAL_PREVIEW_MAX_CHARS;
  return { ref, path: hit.row.path, body: truncated ? body.slice(0, EXTERNAL_PREVIEW_MAX_CHARS) : body, truncated };
}

export function artifactsExternal(args: WorldArgs): ExternalList {
  const [cfg, world] = cfgWorld(args.world);
  return listExternal(world, cfg);
}

export function artifactsExternalPreview(args: ExternalPreviewArgs): ExternalPreview {
  const [, world] = cfgWorld(args.world);
  return previewExternal(world, args.ref);
}
