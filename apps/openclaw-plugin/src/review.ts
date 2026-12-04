import { readFileSync } from "node:fs";
import { ACTIONS, type ActionId } from "./contract.ts";
import type { Settings } from "./settings.ts";

const TOKEN = /^[A-Za-z0-9_-]{1,4096}$/;
const READ_TIMEOUT_MS = 30_000;
// Accept can push a branch and open a pull request.
const WRITE_TIMEOUT_MS = 180_000;

export type ActionResult = { ok: true; result: unknown } | { ok: false; error: string };

function readToken(file: string | undefined): string | undefined {
  if (!file) return undefined;
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch (err) {
    // A loopback `sil web` without --token needs none; sil answers 401 if it does.
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error(`sil web token could not be read: ${(err as NodeJS.ErrnoException).code ?? "error"}`);
  }
  const token = raw.trim();
  if (!TOKEN.test(token)) throw new Error("sil web token file is malformed");
  return token;
}

function opPath(op: string): string {
  return `/api/${op.replace(/\./g, "/")}`;
}

/** Calls one sil web op on 127.0.0.1 with the same headers the console uses. */
export async function callSil(settings: Settings, id: ActionId, payload: Record<string, unknown>, fetchImpl: typeof fetch = fetch): Promise<ActionResult> {
  const action = ACTIONS[id];
  if (!settings.world || !settings.webPort) return { ok: false, error: "sil review is not configured: set world and webPort" };
  const args = { ...payload, world: settings.world };
  const url = new URL(opPath(action.op), `http://127.0.0.1:${settings.webPort}`);
  const headers: Record<string, string> = { "x-sil-local": "1" };
  const token = readToken(settings.tokenFile);
  if (token) headers["x-sil-token"] = token;
  let init: RequestInit;
  if (action.write) {
    headers["content-type"] = "application/json";
    init = { method: "POST", headers, body: JSON.stringify(args), signal: AbortSignal.timeout(WRITE_TIMEOUT_MS) };
  } else {
    for (const [key, value] of Object.entries(args)) url.searchParams.set(key, String(value));
    init = { method: "GET", headers, signal: AbortSignal.timeout(READ_TIMEOUT_MS) };
  }
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch (err) {
    return { ok: false, error: `sil web is unreachable on port ${settings.webPort}: ${(err as Error).message}` };
  }
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, error: `sil web answered ${response.status} with a non-JSON body` };
  }
  if (!response.ok) {
    const detail = (body as { detail?: unknown } | null)?.detail;
    return { ok: false, error: `sil ${action.op} failed (${response.status}): ${typeof detail === "string" ? detail : "no detail"}` };
  }
  return { ok: true, result: body };
}
