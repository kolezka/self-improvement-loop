import { readFileSync } from "node:fs";
import { type ActionId, actionFor, isApiPath, type OpTier, opForPath, type ProxyReply } from "./contract.ts";
import type { Settings } from "./settings.ts";

const TOKEN = /^[A-Za-z0-9_-]{1,4096}$/;
const READ_TIMEOUT_MS = 30_000;
// Accept can push a branch and open a pull request; refine calls the drafter.
const WRITE_TIMEOUT_MS = 180_000;

export type ActionResult = { ok: true; result: ProxyReply } | { ok: false; error: string };

function readToken(file: string): string {
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch (err) {
    throw new Error(`sil web token could not be read: ${(err as NodeJS.ErrnoException).code ?? "error"}`);
  }
  const token = raw.trim();
  if (!TOKEN.test(token)) throw new Error("sil web token file is malformed");
  return token;
}

/** Every `world` key anywhere in the value, so a nested mutation envelope is
 * held to the same world as a flat argument. */
function foreignWorld(value: unknown, world: string, depth = 0): string | null {
  if (depth > 32 || value === null || typeof value !== "object") return null;
  for (const [key, inner] of Object.entries(value)) {
    if (key === "world" && inner !== world) return typeof inner === "string" ? inner : "(not a string)";
    const found = foreignWorld(inner, world, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

export interface SilProxy {
  call(id: ActionId, payload: Record<string, unknown>): Promise<ActionResult>;
}

/** Forwards the console's API calls to sil web on 127.0.0.1, one world only.
 * The op list from `/api/ops` decides which action may carry which op, so a
 * read-scoped operator can never reach a write. */
export function createSilProxy(settings: Settings, fetchImpl: typeof fetch = fetch): SilProxy {
  let tiers: Promise<Map<string, OpTier>> | null = null;

  function headers(): Record<string, string> {
    return { "x-sil-local": "1", "x-sil-token": readToken(settings.tokenFile!) };
  }

  async function send(url: URL, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(url, init);
    } catch (err) {
      throw new Error(`sil web is unreachable on port ${settings.webPort}: ${(err as Error).message}`);
    }
  }

  function loadTiers(): Promise<Map<string, OpTier>> {
    tiers ??= (async () => {
      const res = await send(new URL("/api/ops", base()), { headers: headers(), signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`sil web op list failed (${res.status})`);
      const list = (await res.json()) as { name: string; tier: OpTier }[];
      return new Map(list.map((op) => [op.name, op.tier]));
    })();
    // A failed load must not stick: the next call retries.
    tiers.catch(() => { tiers = null; });
    return tiers;
  }

  function base(): string {
    return `http://127.0.0.1:${settings.webPort}`;
  }

  async function call(id: ActionId, payload: Record<string, unknown>): Promise<ActionResult> {
    const world = settings.world;
    if (!world || !settings.webPort || !settings.tokenFile) {
      return { ok: false, error: "sil console is not configured: set world, webPort, and tokenFile" };
    }
    const path = payload["path"];
    if (!isApiPath(path)) return { ok: false, error: "not a sil web API path" };
    const op = opForPath(path);
    const args = id === "sil.get" ? (payload["query"] ?? {}) : payload["body"];
    if (args === null || typeof args !== "object" || Array.isArray(args)) return { ok: false, error: "arguments must be an object" };
    const other = foreignWorld(args, world);
    if (other !== null) return { ok: false, error: `this gateway serves world "${world}", not "${other}"` };

    if (op !== "ops") {
      const tier = (await loadTiers()).get(op);
      if (tier === undefined) return { ok: false, error: `unknown sil op: ${op}` };
      const allowed = actionFor(op, tier);
      if (allowed !== id) return { ok: false, error: `${op} must go through ${allowed}, not ${id}` };
    } else if (id !== "sil.get") {
      return { ok: false, error: "the op list is read only" };
    }

    const url = new URL(`/${path}`, base());
    let init: RequestInit;
    if (id === "sil.get") {
      for (const [key, value] of Object.entries(args)) url.searchParams.set(key, String(value));
      init = { method: "GET", headers: headers(), signal: AbortSignal.timeout(READ_TIMEOUT_MS) };
    } else {
      init = {
        method: "POST",
        headers: { ...headers(), "content-type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      };
    }
    const res = await send(url, init);
    let body = await res.text();
    if (op === "worlds.list" && res.ok) body = JSON.stringify(onlyWorld(JSON.parse(body), world));
    return { ok: true, result: { status: res.status, body } };
  }

  return { call };
}

function onlyWorld(list: unknown, world: string): unknown {
  if (!Array.isArray(list)) throw new Error("sil web worlds.list did not return a list");
  return list.filter((entry) => (entry as { name?: unknown } | null)?.name === world);
}
