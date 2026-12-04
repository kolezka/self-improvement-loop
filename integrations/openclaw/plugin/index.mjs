import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { readDelivery } from "./prompt.mjs";
import { makeRoute, PREFIX } from "./proxy.mjs";
import { runSil } from "./spawn.mjs";

const id = "self-improvement-loop";
const name = "Self-improvement loop";
const description = "Queues finished sessions, delivers rules and lessons, and serves the loop console.";
const CONFIG_FILE = new URL("./sil-config.json", import.meta.url);
// Any <dir>/<name>/SKILL.md: extraDirs such as skills-live are named freely.
const SKILL_PATH = /(?:^|\/)([A-Za-z0-9][A-Za-z0-9._-]*)\/SKILL\.md$/;
const SESSION_ID = /^[A-Za-z0-9._-]{1,128}$/;
const MAX_SEEN = 10000;
let warnedMissingTab = false;

function loadSettings(api, warn) {
  let installed = {};
  try {
    installed = JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
    if (!installed || typeof installed !== "object" || Array.isArray(installed)) throw new Error("invalid config shape");
  } catch (err) {
    if (err?.code !== "ENOENT") warn(`sil install config could not be read: ${err?.code ?? "invalid config"}`);
    installed = {};
  }
  const configured = { ...installed, ...api.pluginConfig };
  const absolute = (key) => typeof configured[key] === "string" && isAbsolute(configured[key]) ? configured[key] : undefined;
  const origin = configured.gatewayOrigin;
  const gatewayOrigin = typeof origin === "string" && /^https?:\/\/[\w.:[\]-]+$/i.test(origin) ? URL.parse(origin)?.origin : undefined;
  if (origin !== undefined && !gatewayOrigin) warn("sil gatewayOrigin must be scheme://host[:port]; gateway writes disabled");
  return {
    sil: typeof configured.sil === "string" && configured.sil.trim() ? configured.sil : undefined,
    world: typeof configured.world === "string" && configured.world.trim() ? configured.world : undefined,
    agents: new Set(Array.isArray(configured.agents) ? configured.agents.filter((v) => typeof v === "string" && v.trim()) : []),
    cacheFile: absolute("cacheFile"),
    webPort: configured.webPort,
    tokenFile: absolute("tokenFile"),
    gatewayOrigin,
  };
}

function register(api, loadRuntime) {
  const warn = (message) => api.logger?.warn(message);
  const settings = loadSettings(api, warn);
  const seen = new Set();
  if (!settings.sil || !settings.world || settings.agents.size === 0) warn("sil hooks disabled: configure sil, world, and the agents allowlist");
  else if (!settings.cacheFile) warn("sil prompt delivery disabled: configure cacheFile");

  const allowed = (ctx) => settings.sil && settings.world && settings.agents.has(ctx?.agentId);
  const protect = (hook, handler) => (event, ctx) => {
    try {
      if (allowed(ctx)) return handler(event, ctx);
    } catch (err) {
      warn(`sil ${hook} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  const enqueue = "session_end";
  api.on(enqueue, protect(enqueue, (event, ctx) => {
    const session = event?.sessionId;
    if (typeof session !== "string" || !SESSION_ID.test(session)) return;
    const args = ["openclaw", "enqueue", "--session", session, "--agent", ctx.agentId, "--ended"];
    if (ctx.endedTranscript?.available === false) {
      args.push("--unavailable", ctx.endedTranscript.reason || "transcript unavailable");
    }
    runSil(settings.sil, args, warn);
  }));

  const usage = "after_tool_call";
  api.on(usage, protect(usage, (event, ctx) => {
    if (event?.error || event?.toolName !== "read" || typeof event.params?.path !== "string") return;
    const skill = SKILL_PATH.exec(event.params.path)?.[1];
    const session = ctx.sessionId ?? ctx.sessionKey;
    if (!skill || typeof session !== "string" || !session.trim()) return;
    runSil(settings.sil, ["openclaw", "usage", "--world", settings.world, "--session", session, "--skill", skill], warn);
  }));

  const prompt = "before_prompt_build";
  api.on(prompt, protect(prompt, (event, ctx) => {
    if (!settings.cacheFile) return;
    const { lessonIds, ...contribution } = readDelivery(settings.cacheFile, warn, settings.world);
    const session = ctx.sessionId ?? event?.sessionId;
    if (typeof session === "string" && SESSION_ID.test(session)) {
      // Per lesson: a long session sees lessons added to the cache later, and
      // a failed count is released so the next turn tries again.
      const fresh = lessonIds.filter((lesson) => !seen.has(`${session}\0${lesson}`));
      if (fresh.length > 0) {
        const keys = fresh.map((lesson) => `${session}\0${lesson}`);
        for (const key of keys) seen.add(key);
        while (seen.size > MAX_SEEN) seen.delete(seen.values().next().value);
        runSil(settings.sil, ["openclaw", "delivered", "--world", settings.world, "--session", session, "--lessons", fresh.join(",")], warn,
          () => { for (const key of keys) seen.delete(key); });
      }
    }
    if (contribution.appendSystemContext || contribution.prependContext) return contribution;
  }));

  api.registerHttpRoute({ path: PREFIX, match: "prefix", auth: "gateway", handler: makeRoute(settings, warn, loadRuntime) });
  const controls = api.session?.controls;
  if (typeof controls?.registerControlUiDescriptor === "function") {
    controls.registerControlUiDescriptor({ surface: "tab", id: "loop", label: "Self-improvement", slug: "self-improvement", group: "control", requiredScopes: ["operator.read"], path: `${PREFIX}/` });
  } else if (!warnedMissingTab) {
    warnedMissingTab = true;
    warn("sil Control UI tab skipped: registerControlUiDescriptor is unavailable");
  }
}

// Plain definePluginEntry shape; gateway loading still needs a host check.
export function createPlugin(loadRuntime = () => import("openclaw/plugin-sdk/plugin-runtime")) {
  return { id, name, description, register: (api) => register(api, loadRuntime) };
}

export default createPlugin();
