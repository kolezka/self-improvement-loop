// The plain-JSON view of config.yaml the engine writes and the hook reads,
// plus world resolution over it. Pure: the Node bits (reading the file,
// realpath, the plugin root) are injected by apps/hook/src/snapshot.ts and
// apps/hook/src/worlds.ts, so the sandboxed hooks module can reuse the same
// coercion and the same longest-prefix match.
//
// Never import zod or yaml from here, directly or indirectly: the hook must
// not pay for them at runtime.

import { isWithin, posixJoin } from "./layout.ts";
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

/** Config `state.backend`. Declared here, not imported from schemas.ts, which pulls in zod. */
export type HookStateBackend = "sqlite" | "postgres";

export interface HookSnapshot {
  version: number;
  worlds: HookWorld[];
  worker: WorkerConfig;
  plugin_root: string;
  /** A snapshot written before the field existed means SQLite. */
  state_backend: HookStateBackend;
  /** Set when the file was present but its worlds could not be read as
   * written. Ownership is then unknown, so resolveWorld refuses every cwd. */
  malformed?: string;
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

/** One world entry, or null when it carries no usable name. `problem` names
 * anything dropped that could change which world owns a cwd. */
function coerceWorld(v: unknown): { world: HookWorld | null; problem: string | null } {
  if (!isRecord(v)) return { world: null, problem: "a world entry is not an object" };
  const name = str(v["name"], "");
  if (!name) return { world: null, problem: "a world entry has no name" };
  const rawRepos = v["repos"];
  // A world whose repos were lost would read as the catch-all and claim
  // every cwd, so a missing or non-list `repos` is a problem, not [].
  let problem: string | null = Array.isArray(rawRepos) ? null : `world ${JSON.stringify(name)} has no repos list`;
  if (Array.isArray(rawRepos) && rawRepos.some((r) => typeof r !== "string")) {
    problem = `world ${JSON.stringify(name)} has a non-string repo`;
  }
  // "" is kept, not dropped: dropping it would turn `repos: [""]` into `[]`,
  // the catch-all. ownerWorld never matches an empty repo path.
  const repos = Array.isArray(rawRepos) ? rawRepos.filter((r): r is string => typeof r === "string") : [];
  return {
    world: {
      name,
      repos,
      nudges_dir: str(v["nudges_dir"], ""),
      rules_file: str(v["rules_file"], ""),
      rules_inject: v["rules_inject"] !== false,
      lessons_delivery: lessonsDeliverable(v) ? "inject" : "off",
    },
    problem,
  };
}

/** Missing means SQLite, the only backend older snapshots knew. Any value
 * other than "sqlite" counts as not SQLite: a newer writer may name a backend
 * this build does not know. On anything but SQLite the hook opens no
 * database and spills every write (@sil/statedb/hook, design 2.4). */
export function coerceStateBackend(v: unknown): HookStateBackend {
  return v === undefined || v === "sqlite" ? "sqlite" : "postgres";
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

/** The first world name listed twice, or null. Two worlds with one name make
 * ownership ambiguous: queue entries and the worker key worlds by name. */
export function duplicateWorldName(worlds: readonly { name: string }[]): string | null {
  const seen = new Set<string>();
  for (const w of worlds) {
    if (seen.has(w.name)) return w.name;
    seen.add(w.name);
  }
  return null;
}

export function duplicateWorldProblem(name: string): string {
  return `world name ${JSON.stringify(name)} appears more than once`;
}

/** A repo path in a comparable form: `.`, `..`, doubled and trailing slashes
 * folded. Lexical only: `~` is not expanded and links are not followed. */
function normalizedRepo(repo: string): string {
  const joined = posixJoin(repo);
  return joined.length > 1 ? joined.replace(/\/+$/, "") : joined;
}

/** The first repo path listed by two different worlds, or null. ownerWorld
 * would give such a cwd to whichever world is listed first, a silent guess.
 * Nested paths in different worlds stay legal: the more specific one wins.
 * The same path twice in one world is harmless. "" never matches, so it is
 * skipped. */
export function duplicateWorldRepo(
  worlds: readonly { name: string; repos: readonly string[] }[],
): { repo: string; worlds: [string, string] } | null {
  const owner = new Map<string, string>();
  for (const w of worlds) {
    for (const repo of w.repos ?? []) {
      if (typeof repo !== "string" || repo === "") continue;
      const key = normalizedRepo(repo);
      const first = owner.get(key);
      if (first === undefined) owner.set(key, w.name);
      else if (first !== w.name) return { repo: key, worlds: [first, w.name] };
    }
  }
  return null;
}

export function duplicateWorldRepoProblem(dup: { repo: string; worlds: [string, string] }): string {
  return `repo ${JSON.stringify(dup.repo)} is listed by both world ${JSON.stringify(dup.worlds[0])} and world ${JSON.stringify(dup.worlds[1])}`;
}

/** Field-by-field coercion rather than a cast. The snapshot is a file on
 * disk: a hand-edited or half-written one with `"worlds": 5` used to reach
 * resolveWorld as a number and cost the whole SessionStart injection. Every
 * field falls back to its default on its own, so one bad key costs one key.
 *
 * `undefined` means no file: the all-defaults snapshot, whose catch-all
 * default world stands in until `sil init`. Anything else that cannot be read
 * as written worlds gets `malformed` set: the worlds are then a guess, and
 * resolveWorld must not route a session by a guess. */
export function coerceSnapshot(obj: unknown, defaults: { defaultWorld: HookWorld; pluginRoot: string }): HookSnapshot {
  if (!isRecord(obj)) {
    const snap: HookSnapshot = {
      version: 1,
      worlds: [defaults.defaultWorld],
      worker: { ...DEFAULT_WORKER },
      plugin_root: defaults.pluginRoot,
      state_backend: "sqlite",
    };
    if (obj !== undefined) snap.malformed = "hook snapshot is not a JSON object";
    return snap;
  }
  const rawWorlds = obj["worlds"];
  const coerced = Array.isArray(rawWorlds) ? rawWorlds.map(coerceWorld) : [];
  const worlds = coerced.map((c) => c.world).filter((w): w is HookWorld => w !== null);
  const dup = duplicateWorldName(worlds);
  const dupRepo = duplicateWorldRepo(worlds);
  const problem = !Array.isArray(rawWorlds)
    ? "hook snapshot has no worlds list"
    : (coerced.find((c) => c.problem !== null)?.problem ??
      (worlds.length === 0
        ? "hook snapshot lists no world"
        : dup !== null
          ? duplicateWorldProblem(dup)
          : dupRepo !== null
            ? duplicateWorldRepoProblem(dupRepo)
            : null));
  const snap: HookSnapshot = {
    version: num(obj["version"], 1),
    worlds: worlds.length > 0 ? worlds : [defaults.defaultWorld],
    worker: coerceWorker(obj["worker"]),
    plugin_root: str(obj["plugin_root"], "") || defaults.pluginRoot,
    state_backend: coerceStateBackend(obj["state_backend"]),
  };
  if (problem !== null) snap.malformed = problem;
  return snap;
}

/** The snapshot from the file's text: null is no file, text that does not
 * parse is malformed. Both hook paths read through here. */
export function snapshotFromText(text: string | null, defaults: { defaultWorld: HookWorld; pluginRoot: string }): HookSnapshot {
  if (text === null) return coerceSnapshot(undefined, defaults);
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ...coerceSnapshot(undefined, defaults), malformed: "hook snapshot is not valid JSON" };
  }
  return coerceSnapshot(obj, defaults);
}

/** cwd is the repo itself, or under it. Malformed input is not-under, never
 * an exception: a bad path in an inbox lesson must not break delivery. An
 * empty repo resolves to cwd itself, so it is never a match (same rule as
 * ownerWorld). */
export function cwdUnder(cwd: string, repo: string, realpath: (p: string) => string): boolean {
  if (repo === "") return false;
  try {
    return isWithin(realpath(cwd), realpath(repo));
  } catch {
    return false;
  }
}

/** The world that owns `cwd`: the longest `repos` prefix match, else the
 * first world with an empty `repos` list (the catch-all), else null. The one
 * ownership rule: config.ts's worldForCwd and the hooks both call it, so the
 * hook never queues a session under a world the engine would not pick.
 * `realpath` must resolve any input to an absolute path and never throw. */
export function ownerWorld<W extends { repos: readonly string[] }>(
  worlds: readonly W[],
  cwd: string,
  realpath: (p: string) => string,
): W | null {
  const target = realpath(cwd);
  let best: { score: number; world: W } | null = null;
  let fallback: W | null = null;
  for (const w of worlds) {
    if (!w || typeof w !== "object") continue;
    const repos = w.repos ?? [];
    if (repos.length === 0 && fallback === null) fallback = w;
    for (const repo of repos) {
      // An empty path means "the process cwd" to any resolver, which is no
      // repo at all: it must never match.
      if (repo === "") continue;
      const r = realpath(repo);
      if (isWithin(target, r)) {
        // Count real segments: "/" is 0 and "/Users" is 1. split("/").length
        // gave both 2, so the first listed won a tie it should have lost.
        const score = r.split("/").filter((seg) => seg !== "").length;
        if (!best || score > best.score) best = { score, world: w };
      }
    }
  }
  return best ? best.world : fallback;
}

/** The world a hook session belongs to, or null when the hook must leave the
 * session alone: no world owns cwd and there is no catch-all, or the snapshot
 * is malformed and so cannot say who owns it. Fail closed: a guessed world
 * would queue an unowned repo's transcript for that world's model. */
export function resolveWorld(snapshot: HookSnapshot, cwd: string, realpath: (p: string) => string): HookWorld | null {
  if (snapshot.malformed !== undefined) return null;
  return ownerWorld(snapshot.worlds ?? [], cwd, realpath);
}

/** Why resolveWorld returned null, for the hook's skip log line. */
export function unownedReason(snapshot: HookSnapshot): string {
  return snapshot.malformed ?? "no world owns cwd and no catch-all world exists";
}
