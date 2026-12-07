// OpenClaw gateway entry. Hooks queue finished sessions, count skill uses and
// deliver rules and lessons; session actions back the native review page.
// Hooks never wait on sil: every call is a detached `sil` process.
import { ACTIONS, type ActionId, PLUGIN_ID } from "./contract.ts";
import { createDeliveryReader } from "./delivery.ts";
import { type ActionResult, createSilProxy } from "./review.ts";
import { loadSettings, type Settings } from "./settings.ts";
import { runSil } from "./spawn.ts";

// The bundle runs from <plugin>/dist/index.js; the installer writes the config at the root.
const CONFIG_FILE = new URL("../sil-config.json", import.meta.url);
// Any <dir>/<name>/SKILL.md: extraDirs such as skills-live are named freely.
const SKILL_PATH = /(?:^|\/)([A-Za-z0-9][A-Za-z0-9._-]*)\/SKILL\.md$/;
// Agents mostly run a skill's scripts through a shell tool, not by reading SKILL.md.
const SKILL_DIR_FILE = /(?:^|\/)(?:skills|skills-live|plugin-skills|workshop-skills|skills-sil)\/([A-Za-z0-9][A-Za-z0-9._-]*)\//g;
const SHELL_TOOL = /(?:^|_)(?:exec|bash|shell)$/;
const MAX_SKILLS_PER_CALL = 5;
const SESSION_ID = /^[A-Za-z0-9._-]{1,128}$/;
const MAX_SEEN = 10000;

type Warn = (message: string) => void;
type HookContext = { agentId?: string; sessionId?: string; sessionKey?: string; endedTranscript?: { available?: boolean; reason?: string } };
type Hook = (event: any, ctx: HookContext) => unknown;

interface SessionAction {
  id: string;
  description: string;
  schema: unknown;
  requiredScopes: string[];
  handler: (request: { payload?: unknown }) => Promise<ActionResult>;
}

export interface PluginApi {
  pluginConfig?: unknown;
  logger?: { warn?: (message: string) => void };
  on: (hook: string, handler: Hook) => void;
  registerSessionAction?: (action: SessionAction) => void;
  session?: { controls?: { registerSessionAction?: (action: SessionAction) => void } };
}

const validSession = (value: unknown): value is string => typeof value === "string" && SESSION_ID.test(value);

/** Skills named by a tool call: a read of a SKILL.md or of any file in a
 * skills dir, or a shell command that touches a skills dir. */
export function skillsUsed(event: { toolName?: unknown; params?: Record<string, unknown> } | null | undefined): string[] {
  const params = event?.params;
  if (!params || typeof event?.toolName !== "string") return [];
  const found = new Set<string>();
  if (event.toolName === "read") {
    const path = params["path"];
    if (typeof path !== "string") return [];
    const skill = SKILL_PATH.exec(path)?.[1];
    if (skill) found.add(skill);
    for (const m of path.matchAll(SKILL_DIR_FILE)) found.add(m[1]!);
  } else if (SHELL_TOOL.test(event.toolName)) {
    const command = typeof params["command"] === "string" ? params["command"] : params["cmd"];
    if (typeof command !== "string") return [];
    for (const token of command.split(/[\s'"`;|&()<>]+/)) {
      if (token.includes("://")) continue;
      for (const m of token.matchAll(SKILL_DIR_FILE)) found.add(m[1]!);
    }
  }
  return [...found].slice(0, MAX_SKILLS_PER_CALL);
}

function registerHooks(api: PluginApi, settings: Settings, warn: Warn): void {
  const { sil, world } = settings;
  if (!sil || !world || settings.agents.size === 0) {
    warn("sil hooks disabled: configure sil, world, and the agents allowlist");
    return;
  }
  if (!settings.cacheFile) warn("sil prompt delivery disabled: configure cacheFile");
  const readDelivery = createDeliveryReader(warn);
  const seen = new Set<string>();
  const protect = (hook: string, handler: Hook): Hook => (event, ctx) => {
    try {
      if (settings.agents.has(ctx?.agentId ?? "")) return handler(event, ctx);
    } catch (err) {
      warn(`sil ${hook} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  api.on("session_end", protect("session_end", (event, ctx) => {
    const session = event?.sessionId;
    if (!validSession(session)) return;
    // The plugin's world, not the cwd's: a gateway session's cwd is the agent
    // workspace, which only the catch-all world owns.
    const args = ["openclaw", "enqueue", "--session", session, "--agent", ctx.agentId!, "--world", world, "--ended"];
    if (ctx.endedTranscript?.available === false) args.push("--unavailable", ctx.endedTranscript.reason || "transcript unavailable");
    runSil(sil, args, warn);
  }));

  const used = new Set<string>();
  api.on("after_tool_call", protect("after_tool_call", (event, ctx) => {
    if (event?.error) return;
    const session = ctx.sessionId ?? ctx.sessionKey;
    if (!validSession(session)) return;
    // One use per session and skill: a session running a skill's script 20 times used it once.
    for (const skill of skillsUsed(event)) {
      const key = `${session}\0${skill}`;
      if (used.has(key)) continue;
      used.add(key);
      while (used.size > MAX_SEEN) used.delete(used.values().next().value!);
      runSil(sil, ["openclaw", "usage", "--world", world, "--session", session, "--skill", skill], warn, () => used.delete(key));
    }
  }));

  api.on("before_prompt_build", protect("before_prompt_build", (event, ctx) => {
    if (!settings.cacheFile) return;
    const { lessonIds, ruleRevisions, ...contribution } = readDelivery(settings.cacheFile, world);
    const session = ctx.sessionId ?? event?.sessionId;
    if (validSession(session)) {
      // Per lesson: a long session sees lessons added to the cache later, and
      // a failed count is released so the next turn tries again.
      const keys = lessonIds.map((lesson) => `${session}\0${lesson}`).filter((key) => !seen.has(key));
      if (keys.length > 0) {
        for (const key of keys) seen.add(key);
        while (seen.size > MAX_SEEN) seen.delete(seen.values().next().value!);
        const fresh = keys.map((key) => key.slice(session.length + 1));
        runSil(sil, ["openclaw", "delivered", "--world", world, "--session", session, "--lessons", fresh.join(",")], warn,
          () => { for (const key of keys) seen.delete(key); });
      }
      const freshRules = [...new Set(ruleRevisions)].filter((revision) => !seen.has(`${session}\0${revision}`));
      if (freshRules.length > 0) {
        for (const revision of freshRules) seen.add(`${session}\0${revision}`);
        while (seen.size > MAX_SEEN) seen.delete(seen.values().next().value!);
        runSil(sil, ["openclaw", "rule-delivered", "--world", world, "--session", session, "--revisions", freshRules.join(","), "--at", new Date().toISOString()], warn,
          () => { for (const revision of freshRules) seen.delete(`${session}\0${revision}`); });
      }
    }
    if (contribution.appendSystemContext || contribution.prependContext) return contribution;
  }));
}

function registerConsole(api: PluginApi, settings: Settings, warn: Warn, fetchImpl: typeof fetch): void {
  const controls = api.session?.controls;
  // 2026.11 moved this under session.controls; 2026.10 has it on the api.
  const register = controls?.registerSessionAction?.bind(controls) ?? api.registerSessionAction?.bind(api);
  if (!register) {
    warn("sil console page disabled: this OpenClaw has no registerSessionAction");
    return;
  }
  if (!settings.world || !settings.webPort || !settings.tokenFile) warn("sil console page disabled: configure world, webPort, and tokenFile");
  const proxy = createSilProxy(settings, fetchImpl);
  for (const id of Object.keys(ACTIONS) as ActionId[]) {
    const action = ACTIONS[id];
    register({
      id,
      description: action.description,
      schema: action.schema,
      requiredScopes: [action.scope],
      handler: async ({ payload }) => {
        try {
          return await proxy.call(id, (payload ?? {}) as Record<string, unknown>);
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      },
    });
  }
}

export function createPlugin(options: { configFile?: URL | string; fetch?: typeof fetch } = {}) {
  return {
    id: PLUGIN_ID,
    name: "Self-improvement loop",
    description: "Queues finished sessions, delivers rules and lessons, and serves the sil console.",
    register(api: PluginApi) {
      const warn: Warn = (message) => api.logger?.warn?.(message);
      const settings = loadSettings(options.configFile ?? CONFIG_FILE, api.pluginConfig, warn);
      registerHooks(api, settings, warn);
      registerConsole(api, settings, warn, options.fetch ?? fetch);
    },
  };
}

export default createPlugin();
