// The plain-JSON view of config.yaml the engine writes and the hook reads,
// plus world resolution over it. Pure: the Node bits (reading the file,
// realpath, the plugin root) are injected by apps/hook/src/snapshot.ts and
// apps/hook/src/worlds.ts, so the sandboxed hooks module can reuse the same
// coercion and the same longest-prefix match.
//
// Never import zod or yaml from here, directly or indirectly: the hook must
// not pay for them at runtime.

import { isWithin } from "./layout.ts";
import { lessonsDeliverable } from "./lessons.ts";

export interface HookWorld {
  name: string;
  repos: string[];
  nudges_dir: string;
  rules_file: string;
  rules_inject: boolean;
  /** World config `lessons.delivery`. Optional so a snapshot written before
   * the option existed keeps the old behavior. */
  lessons_delivery?: "inject" | "off";
  /** Accepted skills and agents. Only the DeepSeek Harness adapter reads
   * these: Claude Code finds them through the symlinks review makes. */
  skills_dir?: string;
  agents_dir?: string;
}

export interface WorkerConfig {
  idle_minutes: number;
  curriculum_interval_minutes: number;
  min_tool_uses: number;
  auto_kick: boolean;
}

export interface HookSnapshot {
  version: number;
  worlds: HookWorld[];
  worker: WorkerConfig;
  plugin_root: string;
}

export const DEFAULT_WORKER: WorkerConfig = {
  idle_minutes: 10,
  curriculum_interval_minutes: 60,
  min_tool_uses: 6,
  auto_kick: true,
};

export const SESSION_START_ACTIVE_LINE =
  "self-improvement-loop is active: /reflect queues this session for " +
  "background reflection, /loop shows status, /feedback <type>:<name> " +
  "good|bad rates an artifact.";

// DeepSeek Harness registers the same command files as /sil-* (the adapter
// prefix). Naming /reflect there points at a command that does not exist.
export const SESSION_START_ACTIVE_LINE_DSH =
  "self-improvement-loop is active: /sil-reflect queues this session for " +
  "background reflection, /sil-loop shows status, /sil-feedback <type>:<name> " +
  "good|bad rates an artifact.";

/** The SessionStart line for a session where `sil init` has never run: no
 * hook snapshot on disk, so nothing is queued or reflected yet. `pluginRoot`
 * expands the literal `${CLAUDE_PLUGIN_ROOT}` to a real path when the caller
 * has one, so the printed command can be run as is; null keeps the literal,
 * which a shell still expands on its own. */
export function notInitializedLine(pluginRoot: string | null): string {
  const sil = pluginRoot ? `"${pluginRoot}/scripts/sil"` : '"${CLAUDE_PLUGIN_ROOT}/scripts/sil"';
  return (
    `self-improvement-loop is installed but not set up yet. Run ${sil} init to turn it on. ` +
    "Sessions are not reflected until then."
  );
}

/** The SessionStart status line: the active line once the hook snapshot
 * exists, the not-initialized hint before that. One function so apps/hook and
 * apps/hook-module cannot drift on the wording or the gate; both already
 * decide `snapshotPresent` the way `maybeKickWorker` does (hook-config.json
 * readable), so this just renders the result. */
export function sessionStartStatusLine(
  snapshotPresent: boolean,
  pluginRoot: string | null,
  harness: string | null = null,
): string {
  if (!snapshotPresent) return notInitializedLine(pluginRoot);
  return harness === "dsh" ? SESSION_START_ACTIVE_LINE_DSH : SESSION_START_ACTIVE_LINE;
}

export function defaultWorldFor(defaultTarget: string): HookWorld {
  return {
    name: "default",
    repos: [],
    nudges_dir: `${defaultTarget}/nudges`,
    rules_file: `${defaultTarget}/RULES.md`,
    rules_inject: true,
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

/** One world entry, or null when it carries no usable name. */
function coerceWorld(v: unknown): HookWorld | null {
  if (!isRecord(v)) return null;
  const name = str(v["name"], "");
  if (!name) return null;
  // "" is dropped, not kept: path.resolve("") is the process cwd, so an
  // empty string here would make this world match every cwd in resolveWorld.
  const repos = Array.isArray(v["repos"]) ? v["repos"].filter((r): r is string => typeof r === "string" && r !== "") : [];
  return {
    name,
    repos,
    nudges_dir: str(v["nudges_dir"], ""),
    rules_file: str(v["rules_file"], ""),
    rules_inject: v["rules_inject"] !== false,
    lessons_delivery: lessonsDeliverable(v) ? "inject" : "off",
  };
}

function coerceWorker(v: unknown): WorkerConfig {
  if (!isRecord(v)) return { ...DEFAULT_WORKER };
  return {
    idle_minutes: num(v["idle_minutes"], DEFAULT_WORKER.idle_minutes),
    curriculum_interval_minutes: num(v["curriculum_interval_minutes"], DEFAULT_WORKER.curriculum_interval_minutes),
    min_tool_uses: num(v["min_tool_uses"], DEFAULT_WORKER.min_tool_uses),
    auto_kick: typeof v["auto_kick"] === "boolean" ? v["auto_kick"] : DEFAULT_WORKER.auto_kick,
  };
}

/** Field-by-field coercion rather than a cast. The snapshot is a file on
 * disk: a hand-edited or half-written one with `"worlds": 5` used to reach
 * resolveWorld as a number and cost the whole SessionStart injection. Every
 * field falls back to its default on its own, so one bad key costs one key.
 * A non-object `obj` yields the all-defaults snapshot. */
export function coerceSnapshot(obj: unknown, defaults: { defaultWorld: HookWorld; pluginRoot: string }): HookSnapshot {
  if (!isRecord(obj)) {
    return { version: 1, worlds: [defaults.defaultWorld], worker: { ...DEFAULT_WORKER }, plugin_root: defaults.pluginRoot };
  }
  const rawWorlds = Array.isArray(obj["worlds"]) ? obj["worlds"] : [];
  const worlds = rawWorlds.map(coerceWorld).filter((w): w is HookWorld => w !== null);
  return {
    version: num(obj["version"], 1),
    worlds: worlds.length > 0 ? worlds : [defaults.defaultWorld],
    worker: coerceWorker(obj["worker"]),
    plugin_root: str(obj["plugin_root"], "") || defaults.pluginRoot,
  };
}

/** cwd is the repo itself, or under it. Malformed input is not-under, never
 * an exception: a bad path in an inbox lesson must not break delivery. */
export function cwdUnder(cwd: string, repo: string, realpath: (p: string) => string): boolean {
  try {
    return isWithin(realpath(cwd), realpath(repo));
  } catch {
    return false;
  }
}

/** Longest `repos` prefix match on cwd; the first world with an empty
 * `repos` list is the catch-all; no match at all falls back to
 * `fallbackWorld`. `realpath` must resolve any input to an absolute path
 * and never throw.
 *
 * `fallbackWorld` is what apps/hook's defaultWorld() builds. It is a
 * parameter because that world's paths come from the data dir, which this
 * pure module has no way to find on its own. */
export function resolveWorld(
  snapshot: HookSnapshot,
  cwd: string,
  realpath: (p: string) => string,
  fallbackWorld: HookWorld = defaultWorldFor(""),
): HookWorld {
  const worlds = snapshot.worlds ?? [];
  const target = realpath(cwd);

  let best: { score: number; world: HookWorld } | null = null;
  let fallback: HookWorld | null = null;
  for (const w of worlds) {
    if (!w || typeof w !== "object") continue;
    const repos = w.repos ?? [];
    if (repos.length === 0 && fallback === null) fallback = w;
    for (const repo of repos) {
      const r = realpath(repo);
      if (isWithin(target, r)) {
        const score = r.split("/").length;
        if (!best || score > best.score) best = { score, world: w };
      }
    }
  }
  if (best) return best.world;
  if (fallback) return fallback;
  // The built-in fallback reads the inbox of the configured world with its
  // name, so it must honor that world's opt-out too.
  const named = worlds.find((w) => w && typeof w === "object" && w.name === fallbackWorld.name);
  return named && named.lessons_delivery !== undefined ? { ...fallbackWorld, lessons_delivery: named.lessons_delivery } : fallbackWorld;
}
