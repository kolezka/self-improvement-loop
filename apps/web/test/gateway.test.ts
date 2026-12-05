import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createGatewayFetch, newLines } from "../src/gateway/transport.ts";
import { scopeCss } from "../src/lib/scope-css.ts";

type Call = { method: string; params: Record<string, unknown> };

function gateway(reply: (call: Call) => unknown) {
  const calls: Call[] = [];
  const request = async (method: string, params: Record<string, unknown>) => {
    const call = { method, params };
    calls.push(call);
    return reply(call);
  };
  return { calls, fetch: createGatewayFetch(request, { logPollMs: 5 }) };
}

const ok = (status: number, body: unknown) => ({ ok: true, result: { status, body: JSON.stringify(body) } });

describe("gateway fetch", () => {
  test("a GET becomes sil.get with the query", async () => {
    const g = gateway(() => ok(200, [{ pattern: "p" }]));
    const res = await g.fetch("api/review/queue?world=demo");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ pattern: "p" }]);
    expect(g.calls).toEqual([{ method: "plugins.sessionAction", params: { pluginId: "self-improvement-loop", actionId: "sil.get", payload: { path: "api/review/queue", query: { world: "demo" } } } }]);
  });

  test("a POST becomes sil.post, an admin op sil.admin", async () => {
    const g = gateway(() => ok(200, {}));
    await g.fetch("api/skill/accept", { method: "POST", body: JSON.stringify({ world: "demo", pattern: "p" }) });
    await g.fetch("api/llm/use", { method: "POST", body: JSON.stringify({ name: "x" }) });
    expect(g.calls.map((c) => [c.params["actionId"], c.params["payload"]])).toEqual([
      ["sil.post", { path: "api/skill/accept", body: { world: "demo", pattern: "p" } }],
      ["sil.admin", { path: "api/llm/use", body: { name: "x" } }],
    ]);
  });

  test("installation-wide ops go through the admin actions", async () => {
    const g = gateway(() => ok(200, {}));
    await g.fetch("api/health/report");
    await g.fetch("api/logs/tail?name=worker");
    await g.fetch("api/queue/clear", { method: "POST", body: JSON.stringify({ bucket: "done" }) });
    await g.fetch("api/queue/list");
    expect(g.calls.map((c) => [c.params["actionId"], (c.params["payload"] as { path: string }).path])).toEqual([
      ["sil.adminGet", "api/health/report"],
      ["sil.adminGet", "api/logs/tail"],
      ["sil.admin", "api/queue/clear"],
      ["sil.get", "api/queue/list"],
    ]);
  });

  test("sil web's own status and detail reach the caller unchanged", async () => {
    const g = gateway(() => ok(409, { detail: "proposal changed" }));
    const res = await g.fetch("api/skill/accept", { method: "POST", body: "{}" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ detail: "proposal changed" });
  });

  test("a plugin refusal or a gateway error becomes a 502 with detail", async () => {
    const refused = gateway(() => ({ ok: false, error: 'this gateway serves world "demo", not "x"' }));
    const r1 = await refused.fetch("api/review/queue?world=x");
    expect(r1.status).toBe(502);
    expect(await r1.json()).toEqual({ detail: 'this gateway serves world "demo", not "x"' });
    const broken = gateway(() => { throw new Error("missing scope: operator.write"); });
    const r2 = await broken.fetch("api/skill/reject", { method: "POST", body: "{}" });
    expect(await r2.json()).toEqual({ detail: "gateway: missing scope: operator.write" });
    const garbage = gateway(() => ({ ok: true, result: { status: "200" } }));
    expect(await (await garbage.fetch("api/review/queue")).json()).toEqual({ detail: "gateway returned an invalid reply" });
  });

  test("a chunked reply is joined back into one body", async () => {
    const value = { failed: Array.from({ length: 3 }, (_, i) => ({ session_id: `s${i}`, note: "\u{1F600}".repeat(5) })) };
    const text = JSON.stringify(value);
    const g = gateway(() => ({ ok: true, result: { status: 200, chunks: [text.slice(0, 17), text.slice(17, 40), text.slice(40)] } }));
    const res = await g.fetch("api/queue/list");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(value);
    const bad = gateway(() => ({ ok: true, result: { status: 200, chunks: ["{", 1] } }));
    expect(await (await bad.fetch("api/queue/list")).json()).toEqual({ detail: "gateway returned an invalid reply" });
  });

  test("paths outside the API and bad bodies never reach the gateway", async () => {
    const g = gateway(() => ok(200, {}));
    expect((await g.fetch("/index.html")).status).toBe(404);
    expect((await g.fetch("api/skill/accept", { method: "POST", body: "{nope" })).status).toBe(400);
    expect((await g.fetch("api/skill/accept", { method: "DELETE" })).status).toBe(405);
    expect(g.calls).toEqual([]);
  });

  test("an aborted request rejects instead of resolving", async () => {
    const g = gateway(() => new Promise(() => {}));
    const controller = new AbortController();
    const pending = g.fetch("api/review/queue", { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow();
  });
});

describe("log stream over tail polls", () => {
  async function read(res: Response, events: number): Promise<string[]> {
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = "";
    while (text.split("\n\n").length - 1 < events) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value);
    }
    await reader.cancel();
    return text.split("\n\n").filter(Boolean);
  }

  test("sends the first tail, then only appended lines, then a reset on truncation", async () => {
    const tails = [
      { exists: true, size: 10, lines: ["a", "b"] },
      { exists: true, size: 15, lines: ["a", "b", "c"] },
      { exists: true, size: 3, lines: ["z"] },
    ];
    let n = 0;
    const g = gateway(() => ok(200, tails[Math.min(n++, tails.length - 1)]));
    const res = await g.fetch("api/logs/stream?name=worker");
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(await read(res, 5)).toEqual([
      'event: line\ndata: {"line":"a"}',
      'event: line\ndata: {"line":"b"}',
      'event: line\ndata: {"line":"c"}',
      "event: reset\ndata: {}",
      'event: line\ndata: {"line":"z"}',
    ]);
    expect(g.calls[0]!.params["actionId"]).toBe("sil.adminGet");
    expect(g.calls[0]!.params["payload"]).toEqual({ path: "api/logs/tail", query: { name: "worker", lines: "2000" } });
    expect(g.calls[1]!.params["payload"]).toEqual({ path: "api/logs/tail", query: { name: "worker", lines: "2000" } });
  });

  test("a 300-line log plus one appended line emits the last 200 lines, then the new one, in order", async () => {
    const file = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`);
    let polls = 0;
    const g = gateway((call) => {
      polls++;
      if (polls === 2) file.push("line 301");
      const want = Number((call.params["payload"] as { query: { lines: string } }).query.lines);
      const lines = file.slice(-want);
      return ok(200, { exists: true, size: file.join("\n").length, lines });
    });
    const reader = (await g.fetch("api/logs/stream?name=worker")).body!.getReader();
    const decoder = new TextDecoder();
    let text = "";
    const deadline = Date.now() + 1000;
    while (polls < 5 && Date.now() < deadline) {
      const next = await Promise.race([reader.read(), new Promise<null>((resolve) => setTimeout(() => resolve(null), 50))]);
      if (next === null) continue;
      if (next.done) break;
      text += decoder.decode(next.value);
    }
    await reader.cancel();
    const lines = text.split("\n\n").filter(Boolean).map((event) => (JSON.parse(event.split("data: ")[1]!) as { line: string }).line);
    expect(polls).toBeGreaterThanOrEqual(5);
    expect(lines.length).toBe(201);
    expect(lines).toEqual(Array.from({ length: 201 }, (_, i) => `line ${i + 101}`));
  });

  test("reports a missing log once and a refusal as an error event", async () => {
    const missing = gateway(() => ok(200, { exists: false, size: 0, lines: [] }));
    expect(await read(await missing.fetch("api/logs/stream?name=worker"), 1)).toEqual(["event: missing\ndata: {}"]);
    const refused = gateway(() => ({ ok: false, error: "missing scope: operator.read" }));
    expect(await read(await refused.fetch("api/logs/stream?name=worker"), 1)).toEqual(['event: error\ndata: {"detail":"missing scope: operator.read"}']);
  });

  test("newLines finds the overlap with the previous tail", () => {
    expect(newLines(["a", "b", "c"], ["b", "c", "d", "e"])).toEqual(["d", "e"]);
    expect(newLines(["a"], ["x", "y"])).toEqual(["x", "y"]);
    expect(newLines([], ["x"])).toEqual(["x"]);
    expect(newLines(["a", "b"], ["a", "b"])).toEqual([]);
  });
});

describe("shadow root styles", () => {
  test("moves document selectors onto the shadow host and wrapper", () => {
    const css = ':root{--a:1}[data-theme="dark"]{--a:2}[data-theme=dark] .x{c:1}body{margin:0}.body{}:root-ish{}';
    expect(scopeCss(css, "w")).toBe(':host{--a:1}:host([data-theme="dark"]){--a:2}:host([data-theme="dark"]) .x{c:1}.w{margin:0}.body{}:root-ish{}');
  });

  test("leaves no document-level selector in the real app.css", () => {
    const scoped = scopeCss(readFileSync(join(import.meta.dir, "../src/app.css"), "utf8"), "sil-gateway");
    expect(scoped).not.toMatch(/:root(?![\w-])/);
    expect(scoped).not.toMatch(/(^|[^(\w-])\[data-theme/);
    expect(scoped).not.toMatch(/(^|[}\s;,])body\s*\{/);
    expect(scoped).toContain(":host {");
    expect(scoped).toContain(':host([data-theme="dark"])');
  });
});
