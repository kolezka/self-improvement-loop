// Install the OpenClaw side of the integration: the plugin, the workspace
// skill, and the small config file that tells the plugin how to call sil.
//
// The plugin is copied, never symlinked, so an update to the sil checkout does
// not silently change what the gateway loads. Re-running install overwrites
// the copy.

import { copyFileSync, existsSync, lstatSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { ConfigError, fsx, loadConfig, paths, targetRoot, type World } from "@sil/core";
import { isWithin } from "@sil/core/layout";
import { deliveryCacheFile } from "./delivery.ts";
import * as ocPaths from "./paths.ts";

/** Config the plugin reads at load time. */
export interface PluginConfigFile {
  sil: string;
  world: string;
  state_dir: string;
  agents: string[];
  webPort: number;
  tokenFile: string;
  cacheFile: string;
}

export const PLUGIN_CONFIG_FILE = "sil-config.json";

/** Source of the workspace skill inside the sil checkout or plugin root. */
export function sourceDir(): string {
  return join(paths.pluginRoot(), "integrations", "openclaw");
}

/** How the plugin should invoke sil: the shim from this checkout when it is
 * there, else whatever `sil` resolves to on PATH. */
export function silCommand(): string {
  const shim = join(paths.pluginRoot(), "scripts", "sil");
  return fsx.exists(shim) ? shim : "sil";
}

function copyDir(from: string, to: string): string[] {
  fsx.ensureDir(to);
  const written: string[] = [];
  for (const name of readdirSync(from).sort()) {
    const src = join(from, name);
    if (statSync(src).isDirectory()) {
      written.push(...copyDir(src, join(to, name)));
      continue;
    }
    const dest = join(to, name);
    copyFileSync(src, dest);
    written.push(dest);
  }
  return written;
}

export interface InstallOptions {
  world: string;
  workspace?: string;
  /** Check the accepted-skill target when the world has a gateway link dir. */
  skillWorld?: World;
  /** Enable the plugin and grant its accepted-skill target in openclaw.json. */
  enable?: boolean;
  env?: NodeJS.ProcessEnv;
  agents?: string[];
  webPort?: number;
  /** Absolute command the plugin runs as sil; defaults to silCommand(). */
  sil?: string;
}

export interface InstallResult {
  plugin_dir: string;
  skill_file: string;
  files: string[];
  enabled: boolean;
  config_file: string;
  skill_targets?: SkillTargetsResult;
}

export function installIntegration(opts: InstallOptions): InstallResult {
  const env = opts.env ?? process.env;
  const pluginSource = join(paths.pluginRoot(), "dist", "openclaw-plugin");
  if (!fsx.exists(join(pluginSource, "openclaw.plugin.json"))) {
    throw new ConfigError(`openclaw plugin bundle missing: ${pluginSource}. Run \`bun run build\` from the sil checkout.`);
  }
  const skillSource = join(sourceDir(), "skill", "SKILL.md");
  if (!fsx.exists(skillSource)) throw new ConfigError(`openclaw skill source missing: ${skillSource}`);
  const webPort = opts.webPort ?? loadConfig().web.port;
  if (opts.sil !== undefined && !isAbsolute(opts.sil)) throw new ConfigError(`--sil must be an absolute path: ${opts.sil}`);

  const gatewayWorld = opts.skillWorld?.skills_link_dir ? opts.skillWorld : undefined;
  const enable = opts.enable === true;
  const configFile = ocPaths.configFile(env);
  const configDoc = gatewayWorld || enable ? readOpenclawConfig(configFile, enable) : undefined;
  const skillTargets = gatewayWorld && configDoc ? checkSkillTargets(gatewayWorld, enable, configDoc.cfg) : undefined;
  const config: PluginConfigFile = {
    sil: opts.sil ?? silCommand(),
    world: opts.world,
    state_dir: paths.stateDir(),
    agents: opts.agents ?? [],
    webPort,
    tokenFile: paths.webTokenFile(),
    cacheFile: deliveryCacheFile(opts.world),
  };
  const enabled = enable && configDoc ? setPluginEnabled(configDoc.cfg) : false;
  const entryChanged = enable && configDoc ? setEntrySettings(configDoc.cfg, config, manifestConfigKeys(pluginSource)) : false;

  // One backup for both grants, so restoring it undoes the entire config edit.
  // Written before any copy: a refused config write leaves no half install.
  if (configDoc && (enabled || entryChanged || skillTargets?.written)) writeOpenclawConfig(configFile, configDoc);

  const pluginDir = ocPaths.pluginDir(env);
  const files = copyDir(pluginSource, pluginDir);

  const configPath = join(pluginDir, PLUGIN_CONFIG_FILE);
  fsx.writeJson(configPath, config);
  files.push(configPath);

  const workspace = opts.workspace ?? ocPaths.workspaceDir(env);
  const skillDir = ocPaths.skillDir(workspace);
  fsx.ensureDir(skillDir);
  const skillFile = join(skillDir, "SKILL.md");
  copyFileSync(skillSource, skillFile);
  files.push(skillFile);

  return { plugin_dir: pluginDir, skill_file: skillFile, files, enabled, config_file: configFile, ...(skillTargets && { skill_targets: skillTargets }) };
}

type JsonObject = Record<string, unknown>;

function configObject(value: unknown, field: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError(`openclaw.json: ${field} must be an object`);
  }
  return value as JsonObject;
}

function childObject(parent: JsonObject, key: string, field: string): JsonObject {
  return Object.hasOwn(parent, key) ? configObject(parent[key], field) : {};
}

function readOpenclawConfig(path: string, required: boolean): { cfg: JsonObject; before: string | null } {
  const before = fsx.readTextIfPresent(path);
  if (before === null) {
    if (required) throw new ConfigError(`openclaw config missing: ${path}`);
    return { cfg: {}, before };
  }
  let value: unknown;
  try {
    value = JSON.parse(before);
  } catch {
    throw new ConfigError(`invalid JSON in ${path}`);
  }
  return { cfg: configObject(value, "root"), before };
}

/** Atomic write that creates the file with `mode` from the start, so a 0600
 * config is never briefly world readable. */
function writePrivate(path: string, text: string, mode: number): void {
  const tmp = join(dirname(path), `.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  writeFileSync(tmp, text, { encoding: "utf8", mode });
  renameSync(tmp, path);
}

/** openclaw.json may hold gateway credentials: both the new file and the
 * backup keep the original permission bits. The backup is written once, so it
 * stays the config from before sil touched it; later installs do not replace it. */
function writeOpenclawConfig(path: string, doc: { cfg: JsonObject; before: string | null }): void {
  if (doc.before === null) throw new ConfigError(`openclaw config missing: ${path}`);
  const mode = statSync(path).mode & 0o777;
  const backup = `${path}.sil-bak`;
  if (!existsSync(backup)) writePrivate(backup, doc.before, mode);
  writePrivate(path, JSON.stringify(doc.cfg, null, 2) + "\n", mode);
}

/** The entry config keys the plugin manifest declares. Its schema sets
 * additionalProperties false, so any other key makes the gateway reject it. */
function manifestConfigKeys(pluginSource: string): ReadonlySet<string> {
  const file = join(pluginSource, "openclaw.plugin.json");
  const manifest = fsx.readJsonOr<unknown>(file, null);
  const schema = manifest && typeof manifest === "object" ? (manifest as JsonObject)["configSchema"] : undefined;
  const props = schema && typeof schema === "object" ? (schema as JsonObject)["properties"] : undefined;
  if (!props || typeof props !== "object" || Array.isArray(props)) {
    throw new ConfigError(`openclaw plugin manifest has no configSchema.properties: ${file}`);
  }
  return new Set(Object.keys(props));
}

function setPluginEnabled(cfg: JsonObject): boolean {
  const plugins = childObject(cfg, "plugins", "plugins");
  const entries = childObject(plugins, "entries", "plugins.entries");
  const entry = childObject(entries, ocPaths.PLUGIN_ID, `plugins.entries.${ocPaths.PLUGIN_ID}`);
  if (entry["enabled"] === true) return false;
  entry["enabled"] = true;
  entries[ocPaths.PLUGIN_ID] = entry;
  plugins["entries"] = entries;
  cfg["plugins"] = plugins;
  return true;
}

function pluginEntry(cfg: JsonObject): JsonObject {
  const plugins = childObject(cfg, "plugins", "plugins");
  const entries = childObject(plugins, "entries", "plugins.entries");
  const entry = childObject(entries, ocPaths.PLUGIN_ID, `plugins.entries.${ocPaths.PLUGIN_ID}`);
  entries[ocPaths.PLUGIN_ID] = entry;
  plugins["entries"] = entries;
  cfg["plugins"] = plugins;
  return entry;
}

/** The gateway replaces the plugin dir on `openclaw plugins install`, which
 * drops sil-config.json, so the settings also live in the entry config. Non
 * bundled plugins need hooks.allowConversationAccess for before_prompt_build. */
function setEntrySettings(cfg: JsonObject, settings: PluginConfigFile, allowed: ReadonlySet<string>): boolean {
  const entry = pluginEntry(cfg);
  const before = JSON.stringify({ config: entry["config"], hooks: entry["hooks"] });
  const { state_dir: _stateDir, ...entrySettings } = settings;
  const merged: JsonObject = { ...childObject(entry, "config", `plugins.entries.${ocPaths.PLUGIN_ID}.config`), ...entrySettings };
  // Legacy keys (reflect, sync, bootstrapFile, stateDir) and anything else the
  // schema does not define are dropped, or the upgrade leaves an invalid config.
  entry["config"] = Object.fromEntries(Object.entries(merged).filter(([key]) => allowed.has(key)));
  entry["hooks"] = { ...childObject(entry, "hooks", `plugins.entries.${ocPaths.PLUGIN_ID}.hooks`), allowConversationAccess: true };
  return JSON.stringify({ config: entry["config"], hooks: entry["hooks"] }) !== before;
}

/** Set `plugins.entries.<id>.enabled = true` in openclaw.json, keeping a copy
 * of the previous file next to it. The gateway needs a restart afterwards. */
export function enablePlugin(env: NodeJS.ProcessEnv = process.env): boolean {
  const path = ocPaths.configFile(env);
  const doc = readOpenclawConfig(path, true);
  if (!setPluginEnabled(doc.cfg)) return false;
  writeOpenclawConfig(path, doc);
  return true;
}

export interface SkillTargetsResult {
  target: string;
  listed: boolean;
  written: boolean;
}

/** A fresh target repo may not have a skill yet. Resolve existing ancestors
 * without creating directories or silently treating dangling links as absent. */
function realDirectory(path: string): string {
  let stat;
  try {
    stat = lstatSync(path);
  } catch (err) {
    if (fsx.errnoCode(err) !== "ENOENT") throw err;
    return join(realDirectory(dirname(path)), basename(path));
  }
  if (stat.isSymbolicLink()) stat = statSync(path);
  if (!stat.isDirectory()) throw new ConfigError(`not a directory: ${path}`);
  return realpathSync(path);
}

function checkSkillTargets(world: World, enable: boolean, cfg: JsonObject): SkillTargetsResult {
  const root = resolve(targetRoot(world));
  const skillPath = join(root, world.layout.skills_dir);
  const outside = () => new ConfigError(`world ${world.name}: the skills directory must be inside its target repo`);
  if (skillPath === root || !isWithin(skillPath, root)) throw outside();
  const realRoot = realDirectory(root);
  const target = realDirectory(skillPath);
  if (target === realRoot || !isWithin(target, realRoot)) throw outside();

  const skills = childObject(cfg, "skills", "skills");
  const load = childObject(skills, "load", "skills.load");
  const key = "allowSymlinkTargets";
  const entries = Object.hasOwn(load, key) ? load[key] : [];
  if (!Array.isArray(entries) || !entries.every((value): value is string => typeof value === "string" && value.trim().length > 0)) {
    throw new ConfigError(`openclaw.json: skills.load.${key} must be an array of paths`);
  }
  const listed = entries.some((entry) => {
    const path = paths.expandHome(entry);
    if (!isAbsolute(path)) return false;
    try {
      return realDirectory(resolve(path)) === target;
    } catch {
      // An entry that cannot resolve does not establish this grant.
      return false;
    }
  });
  if (listed || !enable) return { target, listed, written: false };

  load[key] = [...entries, target];
  skills["load"] = load;
  cfg["skills"] = skills;
  return { target, listed: true, written: true };
}

/** Check the world's target skills directory and, when enabled, add exactly
 * that directory to the OpenClaw symlink allowlist. */
export function installSkillTargets(opts: { world: World; enable?: boolean; env?: NodeJS.ProcessEnv }): SkillTargetsResult {
  const path = ocPaths.configFile(opts.env);
  const enable = opts.enable === true;
  const doc = readOpenclawConfig(path, enable);
  const result = checkSkillTargets(opts.world, enable, doc.cfg);
  if (result.written) writeOpenclawConfig(path, doc);
  return result;
}

/** True when openclaw.json already enables the plugin. */
export function pluginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const cfg = fsx.readJsonOr<Record<string, unknown>>(ocPaths.configFile(env), {});
  const plugins = cfg["plugins"] as Record<string, unknown> | undefined;
  const entries = plugins?.["entries"] as Record<string, unknown> | undefined;
  const entry = entries?.[ocPaths.PLUGIN_ID] as Record<string, unknown> | undefined;
  return entry?.["enabled"] === true;
}
