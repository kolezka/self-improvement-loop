import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPlugin, type PluginApi } from "../src/index.ts";
import { invoke } from "../src/control-ui.ts";

type SessionAction = Parameters<NonNullable<PluginApi["registerSessionAction"]>>[0];

let dir: string;
let tokenFile: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sil-openclaw-review-"));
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

const pattern = "verify-output";
const reviewed_state = "a".repeat(64);
const cases = [
  { id: "review.queue", path: "/api/review/queue", payload: {}, method: "GET", scope: "operator.read" },
  { id: "review.detail", path: "/api/review/detail", payload: { pattern }, method: "GET", scope: "operator.read" },
  { id: "review.diff", path: "/api/review/diff", payload: { pattern }, method: "GET", scope: "operator.read" },
  { id: "review.accept", path: "/api/skill/accept", payload: { pattern, reviewed_state }, method: "POST", scope: "operator.write" },
  { id: "review.reject", path: "/api/skill/reject", payload: { pattern }, method: "POST", scope: "operator.write" },
  { id: "artifacts.list", path: "/api/router/inventory", payload: {}, method: "GET", scope: "operator.read" },
  { id: "artifacts.preview", path: "/api/artifacts/preview", payload: { pattern }, method: "GET", scope: "operator.read" },
  { id: "artifacts.refine", path: "/api/artifacts/refine", payload: { pattern, instruction: "shorter" }, method: "POST", scope: "operator.write" },
  { id: "artifacts.retire", path: "/api/router/retire", payload: { pattern }, method: "POST", scope: "operator.write", fixed: { confirm: true } },
  { id: "artifacts.vote", path: "/api/feedback/add", payload: { ref: "skill:verify-output", vote: "bad", note: "fired late" }, method: "POST", scope: "operator.write" },
  { id: "artifacts.rebuild", path: "/api/artifacts/rebuild", payload: {}, method: "POST", scope: "operator.write" },
] as const;

test.each([...cases])("$id forwards the $method request and requires $scope", async (entry) => {
  const { id, path, payload, method, scope } = entry;
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => {
    const url = new URL(request.url);
    return Response.json({
      method: request.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      local: request.headers.get("x-sil-local"),
      token: request.headers.get("x-sil-token"),
      contentType: request.headers.get("content-type"),
      body: request.body ? await request.json() : null,
    });
  } });
  try {
    const actions = register(upstream.port!);
    const action = actions.get(id)!;
    expect([...actions.keys()]).toEqual(cases.map((entry) => entry.id));
    expect(action.requiredScopes).toEqual([scope]);
    const args = { ...payload, ...("fixed" in entry ? entry.fixed : {}), world: "demo" };
    expect(await action.handler({ payload })).toEqual({ ok: true, result: {
      method, path,
      query: method === "GET" ? args : {},
      local: "1", token: "fixture-token",
      contentType: method === "POST" ? "application/json" : null,
      body: method === "POST" ? args : null,
    } });
  } finally {
    await upstream.stop(true);
  }
});

test("registers the same review actions on the older top-level API", () => {
  expect([...register(8768, "top-level").keys()]).toEqual(cases.map((entry) => entry.id));
});

test("surfaces the sil web error detail to the Control UI caller", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json({ detail: "proposal changed" }, { status: 409 }) });
  try {
    const actions = register(upstream.port!);
    const request = async <T>(method: string, params?: Record<string, unknown>): Promise<T> => {
      expect(method).toBe("plugins.sessionAction");
      expect(params).toEqual({ pluginId: "self-improvement-loop", actionId: "review.accept", payload: { pattern, reviewed_state } });
      return actions.get("review.accept")!.handler({ payload: params?.["payload"] }) as Promise<T>;
    };
    await expect(invoke({ request }, "review.accept", { pattern, reviewed_state })).rejects.toThrow("sil skill.accept failed (409): proposal changed");
  } finally {
    await upstream.stop(true);
  }
});

test.each([
  ["missing token setting", () => null, "sil review is not configured: set world, webPort, and tokenFile"],
  ["missing token file", () => tokenFile, "sil web token could not be read: ENOENT"],
  ["unreadable token file", () => dir, "sil web token could not be read: EISDIR"],
])("does not call sil web with a %s", async (_scenario, file, error) => {
  let requests = 0;
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => {
    requests++;
    return Response.json([]);
  } });
  try {
    const actions = register(upstream.port!, "nested", file());
    const result = await actions.get("review.queue")!.handler({});
    expect(requests).toBe(0);
    expect(result).toEqual({ ok: false, error });
  } finally {
    await upstream.stop(true);
  }
});

test("retire always sends confirm: true and the payload cannot turn it off", async () => {
  writeFileSync(tokenFile, "fixture-token\n", { mode: 0o600 });
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async (request) => Response.json(await request.json()) });
  try {
    const action = register(upstream.port!).get("artifacts.retire")!;
    expect(await action.handler({ payload: { pattern, confirm: false } })).toEqual({ ok: true, result: { pattern, confirm: true, world: "demo" } });
  } finally {
    await upstream.stop(true);
  }
});
