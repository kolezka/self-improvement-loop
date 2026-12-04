import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPlugin, type PluginApi } from "../src/index.ts";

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

function register(webPort: number, version: "nested" | "top-level" = "nested", file: string | null = tokenFile) {
  const actions = new Map<string, SessionAction>();
  const registerSessionAction = (action: SessionAction) => { actions.set(action.id, action); };
  createPlugin({ configFile: join(dir, "sil-config.json") }).register({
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
  { name: "llm.use", tier: "local" },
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
  return actions.get(id)!.handler({ payload }) as Promise<{ ok: boolean; result?: { status: number; body: string }; error?: string }>;
}

test("registers three proxy actions with read, write and admin scopes", () => {
  const actions = register(8768);
  expect([...actions.keys()].sort()).toEqual(["sil.admin", "sil.get", "sil.post"]);
  expect(actions.get("sil.get")!.requiredScopes).toEqual(["operator.read"]);
  expect(actions.get("sil.post")!.requiredScopes).toEqual(["operator.write"]);
  expect(actions.get("sil.admin")!.requiredScopes).toEqual(["operator.admin"]);
});

test("registers the same actions on the older top-level API", () => {
  expect([...register(8768, "top-level").keys()].sort()).toEqual(["sil.admin", "sil.get", "sil.post"]);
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
    const result = await call(register(server.port!, "nested", file()), "sil.get", { path: "api/review/queue", query: {} });
    expect(requests).toBe(0);
    expect(result).toEqual({ ok: false, error });
  } finally {
    await server.stop(true);
  }
});
