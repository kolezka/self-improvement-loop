import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, loadConfig, saveConfig } from "@sil/core";
import { listOps } from "@sil/ops";
import { closeState, saveDoc } from "@sil/statedb";
import { setQueueCleared, writeEntry } from "@sil/store";
import { createServer } from "../../server/src/main.ts";
import * as contract from "../src/contract.ts";
import { createPlugin, type PluginApi } from "../src/index.ts";
import { isPluginJsonValue, PLUGIN_JSON_VALUE_LIMITS } from "./plugin-json-limits.ts";

type SessionAction = Parameters<NonNullable<PluginApi["registerSessionAction"]>>[0];

let dir: string;
let tokenFile: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sil-openclaw-console-"));
  tokenFile = join(dir, "token");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function register(webPort: number, version: "nested" | "top-level" = "nested", file: string | null = tokenFile, fetchImpl?: typeof fetch) {
  const actions = new Map<string, SessionAction>();
  const registerSessionAction = (action: SessionAction) => { actions.set(action.id, action); };
  createPlugin({ configFile: join(dir, "sil-config.json"), ...(fetchImpl ? { fetch: fetchImpl } : {}) }).register({
    pluginConfig: { world: "demo", webPort, ...(file === null ? {} : { tokenFile: file }) },
    on() {},
    ...(version === "nested" ? { session: { controls: { registerSessionAction } } } : { registerSessionAction }),
  });
  return actions;
}

const OPS = [
  { name: "review.queue", tier: "read" },
  { name: "worlds.list", tier: "read" },
  { name: "skill.accept", tier: "remote" },
  { name: "router.retire", tier: "local" },
  { name: "requests.list", tier: "read" },
  { name: "requests.refine", tier: "local" },
  { name: "requests.retire", tier: "local" },
  { name: "requests.cancel", tier: "local" },
  { name: "llm.use", tier: "local" },
  { name: "queue.list", tier: "read" },
  { name: "queue.detail", tier: "read" },
  { name: "queue.skip", tier: "local" },
  { name: "queue.clear", tier: "local" },
  { name: "logs.tail", tier: "read" },
  { name: "health.report", tier: "read" },
  { name: "config.get", tier: "read" },
  { name: "config.set", tier: "local" },
  { name: "lessons.get", tier: "read" },
  { name: "lessons.capture", tier: "local" },
  { name: "mystery.op", tier: "read" },
  { name: "worker.status", tier: "read" },
  { name: "lessons.store", tier: "read" },
];

interface Seen { method: string; path: string; query: Record<string, string>; local: string | null; token: string | null; contentType: string | null; body: unknown }

/** A sil web stand-in: serves /api/ops, echoes every other request, and
 * records each one so a test can prove a refused call never left the plugin. */
function upstream(reply?: (seen: Seen) => Response) {
  const seen: Seen[] = [];
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => {
    const url = new URL(request.url);
    if (url.pathname === "/api/ops") return Response.json(OPS);
    const text = await request.text();
    const entry: Seen = {
      method: request.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      local: request.headers.get("x-sil-local"),
      token: request.headers.get("x-sil-token"),
      contentType: request.headers.get("content-type"),
      body: text ? JSON.parse(text) : null,
    };
    seen.push(entry);
    return reply ? reply(entry) : Response.json(entry);
  } });
  return { server, seen, port: server.port! };
}

async function call(actions: Map<string, SessionAction>, id: string, payload: unknown) {
  expect(actions.has(id)).toBe(true);
  return actions.get(id)!.handler({ payload }) as Promise<{ ok: boolean; result?: { status: number; body: string }; error?: string }>;
}

test("registers four proxy actions with read, write and admin scopes", () => {
  const actions = register(8768);
  expect([...actions.keys()].sort()).toEqual(["sil.admin", "sil.adminGet", "sil.get", "sil.post"]);
  expect(actions.get("sil.adminGet")!.requiredScopes).toEqual(["operator.admin"]);
  expect(actions.get("sil.get")!.requiredScopes).toEqual(["operator.read"]);
  expect(actions.get("sil.post")!.requiredScopes).toEqual(["operator.write"]);
  expect(actions.get("sil.admin")!.requiredScopes).toEqual(["operator.admin"]);
});

test("registers the same actions on the older top-level API", () => {
  expect([...register(8768, "top-level").keys()].sort()).toEqual(["sil.admin", "sil.adminGet", "sil.get", "sil.post"]);
});

test("sil.get forwards a read op as GET with the query and the local token", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream();
  try {
    const result = await call(register(up.port), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
    expect(result.ok).toBe(true);
    expect(result.result!.status).toBe(200);
    expect(JSON.parse(result.result!.body)).toEqual({
      method: "GET", path: "/api/review/queue", query: { world: "demo" }, local: "1", token: "fixture-token", contentType: null, body: null,
    });
  } finally {
    await up.server.stop(true);
  }
});

test.each(["list", "refine", "retire", "cancel"])("requests.%s is forwarded only for the gateway world", async (op) => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream();
  try {
    const read = op === "list";
    const action = read ? "sil.get" : "sil.post";
    const path = `api/requests/${op}`;
    const payload = (world: string) => ({ path, [read ? "query" : "body"]: { world } });
    const actions = register(up.port);
    expect(await call(actions, action, payload("other"))).toEqual({ ok: false, error: 'this gateway serves world "demo", not "other"' });
    expect(up.seen).toEqual([]);
    expect((await call(actions, action, payload("demo"))).ok).toBe(true);
    expect(up.seen).toMatchObject([{ path: `/${path}`, method: read ? "GET" : "POST" }]);
  } finally {
    await up.server.stop(true);
  }
});

test("sil.post forwards a write op as JSON and passes the status through", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json({ detail: "proposal changed" }, { status: 409 }));
  try {
    const body = { world: "demo", pattern: "verify-output", reviewed_state: "a".repeat(64) };
    const result = await call(register(up.port), "sil.post", { path: "api/skill/accept", body });
    expect(result).toEqual({ ok: true, result: { status: 409, body: JSON.stringify({ detail: "proposal changed" }) } });
    expect(up.seen).toEqual([{ method: "POST", path: "/api/skill/accept", query: {}, local: "1", token: "fixture-token", contentType: "application/json", body }]);
  } finally {
    await up.server.stop(true);
  }
});

test.each([
  ["a write op through sil.get", "sil.get", { path: "api/skill/accept", query: { world: "demo" } }, "skill.accept must go through sil.post, not sil.get"],
  ["a read op through sil.post", "sil.post", { path: "api/review/queue", body: { world: "demo" } }, "review.queue must go through sil.get, not sil.post"],
  ["an admin op through sil.post", "sil.post", { path: "api/llm/use", body: { name: "x" } }, "llm.use must go through sil.admin, not sil.post"],
  ["a local write through sil.admin", "sil.admin", { path: "api/router/retire", body: { world: "demo" } }, "router.retire must go through sil.post, not sil.admin"],
  ["another world", "sil.post", { path: "api/router/retire", body: { world: "other", pattern: "p" } }, 'this gateway serves world "demo", not "other"'],
  ["another world nested in an envelope", "sil.post", { path: "api/router/retire", body: { change: { world: "other" } } }, 'this gateway serves world "demo", not "other"'],
  ["an unknown op", "sil.get", { path: "api/nope/op", query: {} }, "unknown sil op: nope.op"],
  ["a path outside the API", "sil.get", { path: "../etc/passwd", query: {} }, "not a sil web API path"],
  ["a write to the op list", "sil.post", { path: "api/ops", body: {} }, "the op list is read only"],
])("refuses %s without forwarding it", async (_scenario, id, payload, error) => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream();
  try {
    expect(await call(register(up.port), id, payload)).toEqual({ ok: false, error });
    expect(up.seen).toEqual([]);
  } finally {
    await up.server.stop(true);
  }
});

test("worlds.list shows only the world this gateway serves", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json([{ name: "default" }, { name: "demo" }]));
  try {
    const result = await call(register(up.port), "sil.get", { path: "api/worlds/list", query: {} });
    expect(JSON.parse(result.result!.body)).toEqual([{ name: "demo" }]);
  } finally {
    await up.server.stop(true);
  }
});

test.each([
  ["missing token setting", () => null, "sil console is not configured: set world, webPort, and tokenFile"],
  ["missing token file", () => tokenFile, "sil web token could not be read: ENOENT"],
  ["unreadable token file", () => dir, "sil web token could not be read: EISDIR"],
])("does not call sil web with a %s", async (_scenario, file, error) => {
  let requests = 0;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => {
    requests++;
    return Response.json(OPS);
  } });
  try {
    const result = await call(register(server.port!, "nested", file()), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
    expect(requests).toBe(0);
    expect(result).toEqual({ ok: false, error });
  } finally {
    await server.stop(true);
  }
});

// World boundary: every op is held to the gateway's one world, or to operator.admin.

const lessonKey = (world: string) => Buffer.from(JSON.stringify([world, "capture", "lesson-1"])).toString("base64url");

function deep(levels: number, leaf: Record<string, unknown>): Record<string, unknown> {
  let value = leaf;
  for (let i = 0; i < levels; i++) value = { inner: value };
  return value;
}

function envelope(keyWorld: string | null, scopeWorld: string | null) {
  const mutation: Record<string, unknown> = { requestId: "r1", change: { kind: "capture" } };
  if (keyWorld !== null) mutation["key"] = { world: keyWorld, kind: "capture", id: "lesson-1" };
  if (scopeWorld !== null) mutation["scope"] = { world: scopeWorld, project: { kind: "world" } };
  return { version: 1, requestId: "r1", mutation: { op: "lessons.capture", args: { v: 1, mutation, precondition: {}, projectRoot: null }, confirmed: false } };
}

test("every op in the real registry has a world policy", () => {
  const policy = ((contract as Record<string, unknown>)["OP_POLICY"] ?? {}) as Record<string, unknown>;
  const missing = [...listOps().map((op) => op.name), "ops"].filter((name) => !Object.hasOwn(policy, name));
  expect(missing).toEqual([]);
});

test.each([
  ["a world op without a world", "sil.get", { path: "api/review/queue", query: {} }, 'review.queue must name world "demo"'],
  ["a world write without a world", "sil.post", { path: "api/router/retire", body: { pattern: "p" } }, 'router.retire must name world "demo"'],
  ["an op the policy table does not list", "sil.get", { path: "api/mystery/op", query: {} }, "mystery.op has no world policy in this gateway"],
  ["a world key nested past the depth limit", "sil.post", { path: "api/router/retire", body: { world: "demo", pattern: "p", deep: deep(40, { world: "other" }) } }, "arguments are nested too deeply"],
  ["logs.tail through sil.get", "sil.get", { path: "api/logs/tail", query: { name: "worker" } }, "logs.tail must go through sil.adminGet, not sil.get"],
  ["health.report through sil.get", "sil.get", { path: "api/health/report", query: {} }, "health.report must go through sil.adminGet, not sil.get"],
  ["queue.clear through sil.post", "sil.post", { path: "api/queue/clear", body: { bucket: "done" } }, "queue.clear must go through sil.admin, not sil.post"],
  ["a lesson key from another world", "sil.get", { path: "api/lessons/get", query: { key: lessonKey("other"), project: "world", binding: "x" } }, 'this gateway serves world "demo", not the lesson key\'s world'],
  ["a malformed lesson key", "sil.get", { path: "api/lessons/get", query: { key: "not-a-key", project: "world", binding: "x" } }, "lessons.get needs a valid lesson key"],
  ["a curation mutation without its world", "sil.post", { path: "api/lessons/capture", body: envelope(null, null) }, 'lessons.capture must name world "demo" in its key and scope'],
])("refuses %s without forwarding it", async (_scenario, id, payload, error) => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream();
  try {
    expect(await call(register(up.port), id, payload)).toEqual({ ok: false, error });
    expect(up.seen).toEqual([]);
  } finally {
    await up.server.stop(true);
  }
});

test("installation reads go through sil.adminGet as GET", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json({ exists: true, size: 1, lines: ["x"] }));
  try {
    const actions = register(up.port);
    expect(actions.get("sil.adminGet")?.requiredScopes).toEqual(["operator.admin"]);
    const result = await call(actions, "sil.adminGet", { path: "api/logs/tail", query: { name: "worker", lines: "200" } });
    expect(result.ok).toBe(true);
    expect(up.seen.map((s) => [s.method, s.path, s.query])).toEqual([["GET", "/api/logs/tail", { name: "worker", lines: "200" }]]);
  } finally {
    await up.server.stop(true);
  }
});

test("own-world lesson keys and curation mutations are forwarded", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json({}));
  try {
    const actions = register(up.port);
    expect((await call(actions, "sil.get", { path: "api/lessons/get", query: { key: lessonKey("demo"), project: "world", binding: "x" } })).ok).toBe(true);
    expect((await call(actions, "sil.post", { path: "api/lessons/capture", body: envelope("demo", "demo") })).ok).toBe(true);
    expect(up.seen.map((s) => s.path)).toEqual(["/api/lessons/get", "/api/lessons/capture"]);
  } finally {
    await up.server.stop(true);
  }
});

test("worker.status is readable with operator.read and asks sil web for this gateway's world", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream((seen) => Response.json({
    world: seen.query["world"], lock_held: true, lock_pid: 42, pending: 1, done: 1, failed: 0, last_run: "t",
    // A stray world in a reply is dropped, never shown.
    last_summary: { reflected: ["a"], failed: [], skipped: [], curriculum: { other: {}, demo: { staged: [] } }, duration_s: 2 },
    last_curriculum: { other: "t1", demo: "t2" },
  }));
  try {
    const actions = register(up.port);
    const result = await call(actions, "sil.get", { path: "api/worker/status", query: {} });
    expect(result.ok).toBe(true);
    expect(JSON.parse(result.result!.body)).toEqual({
      lock_held: true, lock_pid: 42, pending: 1, done: 1, failed: 0, last_run: "t",
      last_summary: { reflected: ["a"], failed: [], skipped: [], curriculum: { demo: { staged: [] } }, duration_s: 2 },
      last_curriculum: { demo: "t2" },
    });
    expect(up.seen.map((s) => [s.path, s.query["world"]])).toEqual([["/api/worker/status", "demo"]]);
  } finally {
    await up.server.stop(true);
  }
});

test("lessons.store is readable with operator.read", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json({ state: "uninitialized", binding: { kind: "location", id: "x" } }));
  try {
    const result = await call(register(up.port), "sil.get", { path: "api/lessons/store", query: {} });
    expect(result.ok).toBe(true);
    expect(up.seen.map((s) => s.path)).toEqual(["/api/lessons/store"]);
  } finally {
    await up.server.stop(true);
  }
});

test("queue.list and config.get show only this gateway's world", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream((seen) => seen.path === "/api/queue/list"
    ? Response.json({
        // The row of another world checks the proxy's own filter.
        pending: [{ session_id: "a", world: "demo" }, { session_id: "b", world: "other" }],
        done: [{ session_id: "c", world: "other" }],
        failed: [{ session_id: "d", world: "demo" }],
        hidden: { done: 0, failed: 0 },
        cleared: { done: null, failed: null },
        world: seen.query["world"],
      })
    : Response.json({ hook: {}, worlds: [{ name: "other" }, { name: "demo" }] }));
  try {
    const actions = register(up.port);
    const queue = JSON.parse((await call(actions, "sil.get", { path: "api/queue/list", query: {} })).result!.body);
    expect(queue.pending).toEqual([{ session_id: "a", world: "demo" }]);
    expect(queue.done).toEqual([]);
    expect(queue.failed).toEqual([{ session_id: "d", world: "demo" }]);
    const config = JSON.parse((await call(actions, "sil.get", { path: "api/config/get", query: {} })).result!.body);
    expect(config).toEqual({ hook: {}, worlds: [{ name: "demo" }] });
  } finally {
    await up.server.stop(true);
  }
});

test("queue.detail refuses a session from another world", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream((seen) => Response.json({ bucket: "pending", entry: { session_id: seen.query["session_id"], world: seen.query["session_id"] === "mine" ? "demo" : "other" } }));
  try {
    const actions = register(up.port);
    expect(await call(actions, "sil.get", { path: "api/queue/detail", query: { session_id: "theirs" } })).toEqual({ ok: false, error: 'session "theirs" belongs to another world' });
    const own = await call(actions, "sil.get", { path: "api/queue/detail", query: { session_id: "mine" } });
    expect(JSON.parse(own.result!.body).entry.world).toBe("demo");
  } finally {
    await up.server.stop(true);
  }
});

test("queue.skip checks the session's world before skipping it", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream((seen) => seen.path === "/api/queue/detail"
    ? Response.json({ bucket: "pending", entry: { session_id: seen.query["session_id"], world: seen.query["session_id"] === "mine" ? "demo" : "other" } })
    : Response.json({ skipped: true }));
  try {
    const actions = register(up.port);
    expect(await call(actions, "sil.post", { path: "api/queue/skip", body: { session_id: "theirs" } })).toEqual({ ok: false, error: 'session "theirs" belongs to another world' });
    expect(up.seen.map((s) => [s.method, s.path])).toEqual([["GET", "/api/queue/detail"]]);
    expect((await call(actions, "sil.post", { path: "api/queue/skip", body: { session_id: "mine" } })).ok).toBe(true);
    expect(up.seen.map((s) => [s.method, s.path])).toEqual([["GET", "/api/queue/detail"], ["GET", "/api/queue/detail"], ["POST", "/api/queue/skip"]]);
  } finally {
    await up.server.stop(true);
  }
});

test("a write that times out reports an unknown outcome, not an unreachable server", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const fetchImpl = (async (input: URL | RequestInfo) => {
    if (new URL(String(input)).pathname === "/api/ops") return Response.json(OPS);
    throw new DOMException("The operation timed out.", "TimeoutError");
  }) as typeof fetch;
  const result = await call(register(8768, "nested", tokenFile, fetchImpl), "sil.post", { path: "api/router/retire", body: { world: "demo", pattern: "p", confirm: true } });
  expect(result.ok).toBe(false);
  expect(result.error).toContain("did not answer");
  expect(result.error).toContain("may have been applied");
  expect(result.error).not.toContain("unreachable");
});

test("config.set goes only through sil.admin", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream();
  try {
    const result = await call(register(up.port), "sil.post", { path: "api/config/set", body: { config: { worlds: [{ name: "demo" }] } } });
    expect(result).toEqual({ ok: false, error: "config.set must go through sil.admin, not sil.post" });
    expect(up.seen).toEqual([]);
  } finally {
    await up.server.stop(true);
  }
});

describe("config.set through the gateway", () => {
  const LIVE = { version: 1, web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] }, worlds: [{ name: "other", repos: ["/o"] }, { name: "demo", repos: [] }] };

  function configUpstream() {
    return upstream((seen) => seen.path === "/api/config/get" ? Response.json(LIVE) : Response.json((seen.body as { config: unknown }).config));
  }

  test.each([
    ["two worlds", { worlds: [{ name: "demo" }, { name: "other" }] }, "must hold exactly one world"],
    ["another world", { worlds: [{ name: "other" }] }, "must hold exactly one world"],
    ["no worlds", { promotion: {} }, "must hold exactly one world"],
    ["a changed web section", { web: { port: 9999, host: "0.0.0.0", allowed_hosts: [] }, worlds: [{ name: "demo" }] }, "web section cannot change"],
  ])("refuses %s without writing", async (_name, config, message) => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const up = configUpstream();
    try {
      const result = await call(register(up.port), "sil.admin", { path: "api/config/set", body: { config } });
      expect(result.ok).toBe(false);
      expect(result.error).toContain(message);
      expect(up.seen.filter((s) => s.method === "POST")).toEqual([]);
    } finally {
      await up.server.stop(true);
    }
  });

  test("keeps every other world and the web section, and replies with this world only", async () => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const up = configUpstream();
    try {
      const edited = { version: 1, promotion: { threshold: 2 }, web: LIVE.web, worlds: [{ name: "demo", repos: ["/d"] }] };
      const result = await call(register(up.port), "sil.admin", { path: "api/config/set", body: { config: edited } });
      expect(result.ok).toBe(true);
      const post = up.seen.find((s) => s.method === "POST")!;
      expect(post.path).toBe("/api/config/set");
      expect(post.body).toEqual({ config: { ...edited, worlds: [LIVE.worlds[0], { name: "demo", repos: ["/d"] }] } });
      expect(JSON.parse(result.result!.body).worlds).toEqual([{ name: "demo", repos: ["/d"] }]);
    } finally {
      await up.server.stop(true);
    }
  });
});

test("queue.list and worker.status ask sil web for this world before its row cap", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  // sil web's queue.list: filter by the world argument when given, then keep
  // the newest 200 rows per bucket.
  const rows = [
    ...Array.from({ length: 250 }, (_, i) => ({ session_id: `o${i}`, world: "other", last_stop: `2026-01-02T00:00:${String(i % 60).padStart(2, "0")}Z` })),
    { session_id: "mine", world: "demo", last_stop: "2026-01-01T00:00:00Z" },
  ];
  const up = upstream((seen) => {
    if (seen.path === "/api/queue/list") {
      const world = seen.query["world"];
      const pending = rows.filter((r) => world === undefined || r.world === world).slice(0, 200);
      return Response.json({ pending, done: [], failed: [], hidden: { done: world === undefined ? 7 : 0, failed: 0 }, cleared: { done: null, failed: null }, ...(world === undefined ? {} : { world }) });
    }
    const world = seen.query["world"];
    const pending = rows.filter((r) => world === undefined || r.world === world).length;
    return Response.json({ lock_held: false, lock_pid: null, pending, done: 0, failed: 0, last_run: null, last_summary: null, last_curriculum: {}, ...(world === undefined ? {} : { world }) });
  });
  try {
    const actions = register(up.port);
    const queue = JSON.parse((await call(actions, "sil.get", { path: "api/queue/list", query: {} })).result!.body);
    expect(queue.pending.map((r: { session_id: string }) => r.session_id)).toEqual(["mine"]);
    expect(queue.hidden).toEqual({ done: 0, failed: 0 });
    const status = JSON.parse((await call(actions, "sil.get", { path: "api/worker/status", query: {} })).result!.body);
    expect(status.pending).toBe(1);
    expect(up.seen.map((s) => [s.path, s.query["world"]])).toEqual([["/api/queue/list", "demo"], ["/api/worker/status", "demo"]]);
  } finally {
    await up.server.stop(true);
  }
});

test.each([
  ["queue.list", "api/queue/list", { pending: [], done: [], failed: [], hidden: { done: 9, failed: 0 }, cleared: { done: null, failed: null } }],
  ["worker.status", "api/worker/status", { lock_held: false, lock_pid: null, pending: 0, done: 9, failed: 0, last_run: null, last_summary: null, last_curriculum: {} }],
])("refuses a %s reply that sil web did not hold to this world", async (_op, path, reply) => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const up = upstream(() => Response.json(reply));
  try {
    const result = await call(register(up.port), "sil.get", { path, query: {} });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("was not held to world \"demo\"");
  } finally {
    await up.server.stop(true);
  }
});

describe("against a real sil web", () => {
  const SIL_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"];
  let saved: Record<string, string | undefined>;
  let server: { port?: number; stop(force?: boolean): unknown } | null = null;

  beforeEach(() => {
    saved = Object.fromEntries(SIL_KEYS.map((k) => [k, process.env[k]]));
    for (const k of SIL_KEYS) process.env[k] = join(dir, k.toLowerCase());
  });

  afterEach(async () => {
    await server?.stop(true);
    server = null;
    closeState();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  function row(sessionId: string, world: string, lastStop: string) {
    return {
      session_id: sessionId, transcript_path: "/tmp/t.jsonl", cwd: "/tmp", world, git_head: null,
      first_stop: lastStop, last_stop: lastStop, stops: 1, ended: true, tool_uses: 1, attempts: 0, result: "recorded",
    };
  }

  test("worker.status counts this world's rows uncapped after a queue.clear, and shows its own last run", async () => {
    // 230 done rows of demo, 300 newer ones of other, then a clear that hides them all.
    for (let i = 0; i < 230; i++) writeEntry("done", row(`d${i}`, "demo", "2026-01-01T00:00:00.000Z"));
    for (let i = 0; i < 300; i++) writeEntry("done", row(`o${i}`, "other", "2026-02-01T00:00:00.000Z"));
    setQueueCleared("done", "2026-03-01T00:00:00.000Z");
    saveDoc("worker_status", null, {
      last_run: "2026-03-02T00:00:00.000Z",
      last_summary: { reflected: ["d1", "o1"], failed: [], skipped: [], curriculum: { other: {}, demo: {} }, duration_s: 1 },
      by_world: {
        demo: { last_run: "2026-03-01T12:00:00.000Z", last_summary: { reflected: ["d1"], failed: [], skipped: [], curriculum: {}, duration_s: 1 } },
        other: { last_run: "2026-03-02T00:00:00.000Z", last_summary: { reflected: ["o1"], failed: [], skipped: [], curriculum: {}, duration_s: 1 } },
      },
    });
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    server = createServer({ port: 0, host: "127.0.0.1", token: "fixture-token" });
    const actions = register(server.port!);

    const result = await call(actions, "sil.get", { path: "api/worker/status", query: {} });
    expect(result.ok).toBe(true);
    const status = JSON.parse(result.result!.body);
    expect([status.pending, status.done, status.failed]).toEqual([0, 230, 0]);
    expect(status.last_run).toBe("2026-03-01T12:00:00.000Z");
    expect(status.last_summary.reflected).toEqual(["d1"]);

    const queue = JSON.parse((await call(actions, "sil.get", { path: "api/queue/list", query: {} })).result!.body);
    expect(queue.done).toEqual([]);
    expect(queue.hidden).toEqual({ done: 230, failed: 0 });
  });

  test("an admin edits this world's config.yaml entry and leaves the other world alone", async () => {
    saveConfig(Config.parse({ worlds: [{ name: "other", repos: ["/o"] }, { name: "demo" }] }));
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    server = createServer({ port: 0, host: "127.0.0.1", token: "fixture-token" });
    const actions = register(server.port!);

    const view = JSON.parse((await call(actions, "sil.get", { path: "api/config/get", query: {} })).result!.body);
    expect(view.worlds.map((w: { name: string }) => w.name)).toEqual(["demo"]);
    view.worlds[0].repos = ["/d"];
    view.promotion.threshold = 2;
    const saved = await call(actions, "sil.admin", { path: "api/config/set", body: { config: view } });
    expect(saved.ok).toBe(true);
    expect(saved.result!.status).toBe(200);
    expect(JSON.parse(saved.result!.body).worlds.map((w: { name: string }) => w.name)).toEqual(["demo"]);

    const onDisk = loadConfig();
    expect(onDisk.worlds.map((w) => [w.name, w.repos])).toEqual([["other", ["/o"]], ["demo", ["/d"]]]);
    expect(onDisk.promotion.threshold).toBe(2);
  });
});


describe("replies OpenClaw accepts", () => {
  // OpenClaw rejects a session action result over its JSON limits, so a large
  // reply must reach the console in pieces it can join, or as a clear refusal.
  function bodyOf(result: { status: number; body?: string; chunks?: string[] }): string {
    return result.body ?? result.chunks!.join("");
  }

  test.each([
    ["a reply under one string limit", 1_000],
    ["a reply just over one string limit", PLUGIN_JSON_VALUE_LIMITS.maxStringLength + 1],
    ["a queue.list sized reply", 115_571],
    ["a reply near the total limit", 250_000],
  ])("%s passes OpenClaw's result check and joins back unchanged", async (_name, size) => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const text = JSON.stringify({ pad: "x".repeat(size - 10) });
    const up = upstream(() => new Response(text, { status: 200, headers: { "content-type": "application/json" } }));
    try {
      const result = await call(register(up.port), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
      expect(result.ok).toBe(true);
      expect(isPluginJsonValue(result.result)).toBe(true);
      expect(isPluginJsonValue(result)).toBe(true);
      expect(bodyOf(result.result as { status: number; body?: string; chunks?: string[] })).toBe(text);
    } finally {
      await up.server.stop(true);
    }
  });

  test("a small reply keeps the single body string older consoles read", async () => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const up = upstream(() => Response.json({ ok: 1 }));
    try {
      const result = await call(register(up.port), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
      expect(result.result).toEqual({ status: 200, body: "{\"ok\":1}" } as never);
    } finally {
      await up.server.stop(true);
    }
  });

  test("multi-byte text is cut on whole characters", async () => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const text = JSON.stringify({ pad: "\u{1F600}".repeat(40_000) });
    const up = upstream(() => new Response(text, { status: 200 }));
    try {
      const result = await call(register(up.port), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
      expect(result.ok).toBe(true);
      const chunks = (result.result as { chunks?: string[] }).chunks!;
      expect(chunks.length).toBeGreaterThan(1);
      for (const chunk of chunks) expect(chunk.isWellFormed()).toBe(true);
      expect(chunks.join("")).toBe(text);
      expect(isPluginJsonValue(result)).toBe(true);
    } finally {
      await up.server.stop(true);
    }
  });

  test("a reply too large for OpenClaw is refused with its size", async () => {
    writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
    const text = JSON.stringify({ pad: "x".repeat(300_000) });
    const up = upstream(() => new Response(text, { status: 200 }));
    try {
      const result = await call(register(up.port), "sil.get", { path: "api/review/queue", query: { world: "demo" } });
      expect(result.ok).toBe(false);
      expect(result.error).toContain(`${text.length} bytes`);
      expect(result.error).toContain("api/review/queue");
      expect(isPluginJsonValue(result)).toBe(true);
    } finally {
      await up.server.stop(true);
    }
  });
});
