// The console's fetch, when it runs inside the OpenClaw Control UI. Each sil
// web call becomes one `plugins.sessionAction` request to the gateway plugin,
// which forwards it to sil web on the gateway host. The log stream has no
// session-action equivalent, so it is rebuilt from `logs.tail` polls.

import { type ActionId, actionFor, isApiPath, opForPath, PLUGIN_ID } from "../../../openclaw-plugin/src/contract.ts";

/** Resolves the console's relative API paths; never fetched. */
export const GATEWAY_BASE = "http://sil.gateway.invalid/";

export type GatewayRequest = (method: string, params: Record<string, unknown>) => Promise<unknown>;

const LOG_POLL_MS = 2000;
// Every poll asks for the same window, so consecutive tails overlap and
// newLines can find where the last one ended. Only the first shows fewer.
const LOG_LINES = 2000;
const INITIAL_LINES = 200;

function json(status: number, value: unknown): Response {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

function aborted(signal: AbortSignal | null | undefined): Error {
  return signal?.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError");
}

/** One session action; the plugin's refusal or a gateway error becomes a 502
 * carrying `detail`, the shape every console caller already reads. */
async function invoke(request: GatewayRequest, actionId: ActionId, payload: Record<string, unknown>, signal?: AbortSignal | null): Promise<Response> {
  if (signal?.aborted) throw aborted(signal);
  let reply: unknown;
  const call = request("plugins.sessionAction", { pluginId: PLUGIN_ID, actionId, payload });
  try {
    reply = signal
      ? await Promise.race([call, new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(aborted(signal)), { once: true }))])
      : await call;
  } catch (err) {
    if (signal?.aborted) throw aborted(signal);
    return json(502, { detail: `gateway: ${err instanceof Error ? err.message : String(err)}` });
  }
  const r = reply as { ok?: unknown; result?: unknown; error?: unknown } | null;
  if (r?.ok !== true) return json(502, { detail: typeof r?.error === "string" ? r.error : "gateway returned an invalid reply" });
  const result = (r.result ?? {}) as { status?: unknown; body?: unknown; chunks?: unknown };
  // A long body comes in chunks, each under OpenClaw's string limit.
  const body = typeof result.body === "string" ? result.body
    : Array.isArray(result.chunks) && result.chunks.every((c) => typeof c === "string") ? result.chunks.join("")
    : null;
  if (typeof result.status !== "number" || body === null) return json(502, { detail: "gateway returned an invalid reply" });
  return new Response(body, { status: result.status, headers: { "content-type": "application/json" } });
}

function requestParts(input: RequestInfo | URL, init?: RequestInit): { url: URL; method: string; body: unknown; signal?: AbortSignal | null } {
  const raw = input instanceof Request ? input.url : String(input);
  const url = new URL(raw, GATEWAY_BASE);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  return { url, method, body: init?.body, signal: init?.signal ?? (input instanceof Request ? input.signal : undefined) };
}

/** Lines in `next` that come after its overlap with the end of `prev`. */
export function newLines(prev: readonly string[], next: readonly string[]): string[] {
  for (let p = Math.min(prev.length, next.length); p > 0; p--) {
    let same = true;
    for (let i = 0; i < p; i++) {
      if (next[i] !== prev[prev.length - p + i]) {
        same = false;
        break;
      }
    }
    if (same) return next.slice(p);
  }
  return [...next];
}

interface Tail {
  exists: boolean;
  size: number;
  lines: string[];
}

/** An SSE body in the format `/api/logs/stream` sends, fed by tail polls. */
function logStream(request: GatewayRequest, name: string, signal: AbortSignal | null | undefined, pollMs: number): Response {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const stop = () => {
        if (closed) return;
        closed = true;
        if (timer) clearTimeout(timer);
        try {
          controller.close();
        } catch {
          // Already cancelled by the reader.
        }
      };
      signal?.addEventListener("abort", stop, { once: true });
      let prev: string[] | null = null;
      let size = -1;
      let missingSent = false;
      let errorSent = false;
      const poll = async () => {
        const res = await invoke(request, actionFor("logs.tail", "read"), { path: "api/logs/tail", query: { name, lines: String(LOG_LINES) } });
        if (closed) return;
        const text = await res.text();
        if (!res.ok) {
          if (!errorSent) send("error", { detail: (JSON.parse(text) as { detail?: string }).detail ?? `HTTP ${res.status}` });
          errorSent = true;
          return;
        }
        errorSent = false;
        const tail = JSON.parse(text) as Tail;
        if (!tail.exists) {
          if (!missingSent) send("missing", {});
          missingSent = true;
          if (prev !== null) send("reset", {});
          prev = null;
          size = -1;
          return;
        }
        missingSent = false;
        if (prev === null) {
          for (const line of tail.lines.slice(-INITIAL_LINES)) send("line", { line });
        } else if (tail.size < size) {
          send("reset", {});
          for (const line of tail.lines) send("line", { line });
        } else if (tail.size > size) {
          for (const line of newLines(prev, tail.lines)) send("line", { line });
        }
        prev = tail.lines;
        size = tail.size;
      };
      const loop = async () => {
        try {
          await poll();
        } catch (err) {
          if (!errorSent) send("error", { detail: err instanceof Error ? err.message : String(err) });
          errorSent = true;
        }
        if (!closed) timer = setTimeout(() => void loop(), pollMs);
      };
      void loop();
    },
    cancel() {
      closed = true;
      if (timer) clearTimeout(timer);
    },
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

export function createGatewayFetch(request: GatewayRequest, opts: { logPollMs?: number } = {}): typeof fetch {
  const gatewayFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const { url, method, body, signal } = requestParts(input, init);
    const path = url.pathname.replace(/^\//, "");
    if (!isApiPath(path)) return json(404, { detail: `not a sil web API path: /${path}` });
    if (path === "api/logs/stream") {
      if (method !== "GET") return json(405, { detail: "method not allowed" });
      return logStream(request, url.searchParams.get("name") ?? "", signal, opts.logPollMs ?? LOG_POLL_MS);
    }
    const op = opForPath(path);
    if (method === "GET" || method === "HEAD") {
      return invoke(request, actionFor(op, "read"), { path, query: Object.fromEntries(url.searchParams) }, signal);
    }
    if (method !== "POST") return json(405, { detail: "method not allowed" });
    let parsed: unknown;
    try {
      parsed = typeof body === "string" && body !== "" ? JSON.parse(body) : {};
    } catch {
      return json(400, { detail: "request body is not JSON" });
    }
    return invoke(request, actionFor(op, "local"), { path, body: parsed }, signal);
  };
  return gatewayFetch as typeof fetch;
}
