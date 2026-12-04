import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import childProcess, { type ChildProcess } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import plugin, * as entry from "../plugin/index.mjs";
import manifest from "../plugin/openclaw.plugin.json";

const PREFIX = "/plugins/self-improvement-loop";
const ORIGIN = "https://gateway.example.test";
const RULES = "- Read the relevant callers.\n  Keep indentation.";
let dir: string;
let cacheFile: string;
let tokenFile: string;
let calls: Array<{ cmd: string; args: string[]; opts: unknown }>;
let spawnSpy: ReturnType<typeof spyOn>;
let children: EventEmitter[];

type Hook = (event: unknown, ctx: unknown) => unknown;
type Route = { path: string; auth: string; match: string; handler: (req: IncomingMessage, res: ServerResponse) => Promise<boolean> };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sil-openclaw-plugin-"));
  cacheFile = join(dir, "cache.json");
  tokenFile = join(dir, "token");
  calls = [];
  children = [];
  spawnSpy = spyOn(childProcess, "spawn").mockImplementation((cmd: string, args: string[], opts: unknown) => {
    calls.push({ cmd, args, opts });
    const child = Object.assign(new EventEmitter(), { unref() {} });
    children.push(child);
    return child as ChildProcess;
  });
});

afterEach(() => {
  spawnSpy.mockRestore();
  rmSync(dir, { recursive: true, force: true });
});

const moduleWithScopes = (...scopes: string[]) => async () => ({
  getPluginRuntimeGatewayRequestScope: () => ({ client: { connect: { scopes } } }),
});

function fixture(opts: Record<string, unknown> = {}, tab = true, loadRuntime?: () => Promise<unknown>) {
  const hooks = new Map<string, Hook>();
  const routes: Route[] = [];
  const tabs: unknown[] = [];
  const warnings: string[] = [];
  const api = {
    pluginConfig: { sil: "/test/sil", world: "demo", agents: ["side"], cacheFile, webPort: 8768, tokenFile, gatewayOrigin: ORIGIN, ...opts },
    logger: { warn: (message: string) => warnings.push(message) },
    on: (name: string, handler: Hook) => hooks.set(name, handler),
    registerHttpRoute: (route: Route) => routes.push(route),
    ...(tab && { session: { controls: { registerControlUiDescriptor: (descriptor: unknown) => tabs.push(descriptor) } } }),
  };
  const register = typeof plugin === "function" ? plugin : plugin.register;
  if (loadRuntime && typeof entry.createPlugin === "function") entry.createPlugin(loadRuntime).register(api);
  else register(api);
  return { hooks, routes, tabs, warnings };
}

function writeCache(overrides = {}) {
  writeFileSync(cacheFile, JSON.stringify({
    version: 1,
    world: "demo",
    generated_at: "2026-12-04T01:10:00.000Z",
    rules: RULES,
    lessons: [{ id: "l1", text: "Check the first call." }, { id: "l2", text: "Check the second call." }],
    ...overrides,
  }));
}

async function throughGateway(route: Route, run: (url: string) => Promise<void>): Promise<void> {
  const gateway = createServer((req, res) => {
    void route.handler(req, res);
  });
  gateway.listen(0, "127.0.0.1");
  await once(gateway, "listening");
  const addr = gateway.address();
  if (!addr || typeof addr === "string") throw new Error("no loopback listener");
  try {
    await run(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => gateway.close((err) => err ? reject(err) : resolve()));
  }
}

const side = Object.freeze({ agentId: "side", sessionId: "s1" });

test("registers three hooks, one authenticated prefix route and one read-only tab descriptor", () => {
  const { hooks, routes, tabs } = fixture();
  expect([...hooks.keys()].sort()).toEqual(["after_tool_call", "before_prompt_build", "session_end"]);
  expect(routes).toEqual([{ path: PREFIX, auth: "gateway", match: "prefix", handler: expect.any(Function) }]);
  expect(tabs).toEqual([{ surface: "tab", id: "loop", label: "Self-improvement", slug: "self-improvement", group: "control", requiredScopes: ["operator.read"], path: `${PREFIX}/` }]);
  expect(manifest.version).toBe("0.3.0");
  expect(manifest.uiCapabilities).toEqual(["page", "navigation"]);
});

test("a host without the tab API still gets hooks and the route, with one warning", () => {
  const { hooks, routes, tabs, warnings } = fixture({}, false);
  expect(hooks.size).toBe(3);
  expect(routes).toHaveLength(1);
  expect(tabs).toEqual([]);
  expect(warnings).toEqual([expect.stringContaining("registerControlUiDescriptor")]);
});

test("reads rules verbatim and lessons in their own channel, counting only one delivery across two turns", () => {
  const { hooks } = fixture();
  writeCache();
  const messages = Object.freeze([Object.freeze({ role: "user", content: "one" })]);
  const event = Object.freeze({ messages });
  const first = hooks.get("before_prompt_build")?.(event, side);
  const second = hooks.get("before_prompt_build")?.(event, side);
  expect(first).toEqual({ appendSystemContext: RULES, prependContext: "- Check the first call.\n- Check the second call." });
  expect(second).toEqual(first);
  expect(calls).toEqual([{ cmd: "/test/sil", args: ["openclaw", "delivered", "--world", "demo", "--session", "s1", "--lessons", "l1,l2"], opts: { detached: true, stdio: "ignore" } }]);
});

test("a lesson added to the cache mid-session is counted for that session, and only it", () => {
  const { hooks } = fixture();
  writeCache();
  hooks.get("before_prompt_build")?.({}, side);
  writeCache({ lessons: [{ id: "l1", text: "Check the first call." }, { id: "l3", text: "Check the third call." }] });
  hooks.get("before_prompt_build")?.({}, side);
  expect(calls.map(({ args }) => args.at(-1))).toEqual(["l1,l2", "l3"]);
});

test("a failed count is released so the next turn tries again", () => {
  const { hooks, warnings } = fixture();
  writeCache();
  hooks.get("before_prompt_build")?.({}, side);
  children[0]!.emit("exit", 1, null);
  hooks.get("before_prompt_build")?.({}, side);
  hooks.get("before_prompt_build")?.({}, side);
  expect(calls.map(({ args }) => args.at(-1))).toEqual(["l1,l2", "l1,l2"]);
  expect(warnings).toEqual([expect.stringContaining("exit 1")]);
});

test("a missing delivery cache provides no context and logs only once", () => {
  const { hooks, warnings } = fixture();
  const prompt = hooks.get("before_prompt_build");
  expect(prompt?.({}, side)).toBeUndefined();
  expect(prompt?.({}, side)).toBeUndefined();
  expect(warnings).toEqual([expect.stringContaining("missing")]);
  expect(calls).toEqual([]);
});

test.each([
  ["malformed JSON", "{"],
  ["wrong version", '{"version":2}'],
  ["oversized bytes", " ".repeat(64 * 1024 + 1)],
])("a %s cache provides no context and logs every read", (_case, content) => {
  const { hooks, warnings } = fixture();
  writeFileSync(cacheFile, content);
  for (let i = 0; i < 2; i++) expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(warnings).toHaveLength(2);
  expect(warnings.every((line) => /delivery cache/i.test(line))).toBe(true);
  expect(calls).toEqual([]);
});

test("a cache for another world is never injected", () => {
  const { hooks, warnings } = fixture();
  writeCache({ world: "other" });
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(warnings).toEqual([expect.stringContaining("world")]);
  expect(calls).toEqual([]);
});

test("an agent outside the allowlist gets no context and spawns no CLI calls", () => {
  const { hooks } = fixture();
  writeCache();
  const other = { agentId: "other", sessionId: "s1" };
  expect(hooks.get("before_prompt_build")?.({}, other)).toBeUndefined();
  hooks.get("session_end")?.({ sessionId: "s1" }, other);
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "skills/check-output/SKILL.md" } }, other);
  expect(calls).toEqual([]);
});

test("an empty allowlist disables delivery, enqueue and skill usage", () => {
  const { hooks } = fixture({ agents: [] });
  writeCache();
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  hooks.get("session_end")?.({ sessionId: "s1" }, side);
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "skills/check-output/SKILL.md" } }, side);
  expect(calls).toEqual([]);
});

test("session_end queues the session and passes the host's unavailable reason", () => {
  const { hooks } = fixture();
  hooks.get("session_end")?.({ sessionId: "s1" }, side);
  hooks.get("session_end")?.({ sessionId: "s2" }, { ...side, endedTranscript: { available: false, reason: "incognito" } });
  expect(calls.map(({ args }) => args)).toEqual([
    ["openclaw", "enqueue", "--session", "s1", "--agent", "side", "--ended"],
    ["openclaw", "enqueue", "--session", "s2", "--agent", "side", "--ended", "--unavailable", "incognito"],
  ]);
});

test("only a successful skill read records usage and sends no free-form params", () => {
  const { hooks } = fixture();
  const after = hooks.get("after_tool_call");
  const event = { toolName: "read", params: { path: "/workspace/skills/check-output/SKILL.md", ignored: "not usage data" } };
  after?.({ ...event, error: "failed" }, side);
  after?.({ ...event, toolName: "write" }, side);
  after?.({ ...event, params: { path: "/workspace/notes.md" } }, side);
  after?.(event, side);
  expect(calls.map(({ args }) => args)).toEqual([
    ["openclaw", "usage", "--world", "demo", "--session", "s1", "--skill", "check-output"],
  ]);
});

test("a skill read from the gateway skill dir records usage", () => {
  const { hooks } = fixture();
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "/home/u/.openclaw/skills-live/check-output/SKILL.md" } }, side);
  expect(calls.map(({ args }) => args)).toEqual([["openclaw", "usage", "--world", "demo", "--session", "s1", "--skill", "check-output"]]);
});

// Lookup stays optional during RED so the assertions check observable behavior.
const proxyUrl = new URL("../plugin/proxy.mjs", import.meta.url);
const proxy = await Bun.file(proxyUrl).exists() ? await import(proxyUrl.href) : {};

const json = { origin: ORIGIN, "content-type": "application/json; charset=utf-8" };

test.each([
  ["GET", {}, "/api/health?test=1", { ok: true, path: "/api/health?test=1" }],
  ["POST", { ...json, "sec-fetch-dest": "iframe" }, "/api/check", { ok: false, status: 403 }],
  ["POST", { ...json, origin: "https://other.example.test" }, "/api/check", { ok: false, status: 403 }],
  ["POST", { origin: ORIGIN, "content-type": "text/plain" }, "/api/check", { ok: false, status: 415 }],
  ["POST", json, "/api/check", { ok: true, path: "/api/check" }],
  ["GET", {}, "/../outside", { ok: false, status: 400 }],
  ["GET", {}, "/%2e%2e/outside", { ok: false, status: 400 }],
])("validates %s %j %s before forwarding", (method, headers, path, expected) => {
  expect(proxy.checkRequest?.({ method, headers, url: `${PREFIX}${path}` }, ORIGIN, () => true)).toMatchObject(expected);
});

test("POST does not infer gatewayOrigin from forwarded headers", () => {
  const headers = { ...json, host: "gateway.example.test", "x-forwarded-host": "gateway.example.test", "x-forwarded-proto": "https" };
  expect(proxy.checkRequest?.({ method: "POST", headers, url: `${PREFIX}/api/check` }, undefined, () => true)).toEqual({
    ok: false, status: 403, reason: "gatewayOrigin not configured",
  });
});

test.each(["GET", "HEAD"])("%s does not require a configured origin or an SDK scope reader", (method) => {
  expect(proxy.checkRequest?.({ method, headers: {}, url: `${PREFIX}/api/check` })).toEqual({ ok: true, path: "/api/check" });
});

test("HEAD is forwarded without an SDK scope accessor", async () => {
  writeFileSync(tokenFile, "test-token\n", { mode: 0o600 });
  let method: string | undefined;
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: (request) => {
    method = request.method;
    return new Response(null, { status: 204 });
  } });
  try {
    const { routes } = fixture({ webPort: upstream.port }, true, async () => ({}));
    await throughGateway(routes[0]!, async (base) => {
      expect((await fetch(`${base}${PREFIX}/api/check`, { method: "HEAD" })).status).toBe(204);
      expect(method).toBe("HEAD");
    });
  } finally {
    await upstream.stop(true);
  }
});

test.each([
  ["module not found", async () => { throw new Error("fixture resolution failed"); }, "fixture resolution failed"],
  ["accessor missing", async () => ({}), "getPluginRuntimeGatewayRequestScope is unavailable"],
  ["request scope missing", async () => ({ getPluginRuntimeGatewayRequestScope: () => undefined }), "request scope is unavailable"],
  ["accessor throws", async () => ({ getPluginRuntimeGatewayRequestScope: () => { throw new Error("fixture scope failed"); } }), "fixture scope failed"],
])("fails closed and logs once when %s", async (_scenario, loadRuntime, detail) => {
  let loads = 0;
  const { routes, warnings } = fixture({}, true, () => { loads++; return loadRuntime(); });
  await throughGateway(routes[0]!, async (base) => {
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${base}${PREFIX}/api/check`, { method: "POST", headers: { ...json, "x-openclaw-scopes": "operator.write" }, body: "{}" });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ detail: "write scope cannot be verified on this gateway" });
    }
    expect(loads).toBe(1);
    expect(warnings).toEqual([expect.stringContaining(detail)]);
  });
});

test("a trusted read-only scope rejects mutations and logs once", async () => {
  const { routes, warnings } = fixture({}, true, moduleWithScopes("operator.read"));
  await throughGateway(routes[0]!, async (base) => {
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${base}${PREFIX}/api/check`, { method: "POST", headers: { ...json, "x-openclaw-scopes": "operator.write" }, body: "{}" });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ detail: "operator.write scope required" });
    }
    expect(warnings).toEqual([expect.stringContaining("operator.write scope required")]);
  });
});

test("missing token returns 503 without opening a loopback connection", async () => {
  let requests = 0;
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => { requests++; return new Response("unexpected"); } });
  try {
    const { routes } = fixture({ webPort: upstream.port });
    expect(routes).toHaveLength(1);
    await throughGateway(routes[0]!, async (base) => {
      const res = await fetch(`${base}${PREFIX}/api/health`);
      expect(res.status).toBe(503);
      expect(await res.text()).toContain("token");
      expect(requests).toBe(0);
    });
  } finally {
    await upstream.stop(true);
  }
});

test("forwards body and query to loopback with trusted headers and no gateway credentials", async () => {
  writeFileSync(tokenFile, "test-token\n", { mode: 0o600 });
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => Response.json({
    path: new URL(request.url).pathname + new URL(request.url).search,
    host: request.headers.get("host"),
    local: request.headers.get("x-sil-local"),
    token: request.headers.get("x-sil-token"),
    cookie: request.headers.get("cookie"),
    authorization: request.headers.get("authorization"),
    body: await request.json(),
  }) });
  try {
    const { routes } = fixture({ webPort: upstream.port }, true, moduleWithScopes("operator.write"));
    expect(routes).toHaveLength(1);
    await throughGateway(routes[0]!, async (base) => {
      const res = await fetch(`${base}${PREFIX}/api/check?test=1`, {
        method: "POST",
        headers: { ...json, cookie: "fixture=gateway-cookie", authorization: "Bearer fixture-gateway-token", "x-sil-token": "untrusted", "x-sil-local": "untrusted" },
        body: JSON.stringify({ value: "ok" }),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ path: "/api/check?test=1", host: `127.0.0.1:${upstream.port}`, local: "1", token: "test-token", cookie: null, authorization: null, body: { value: "ok" } });
    });
  } finally {
    await upstream.stop(true);
  }
});
