import { readFileSync } from "node:fs";
import { type ActionId, actionFor, gatewayRefusal, isApiPath, isReadAction, type OpPolicy, type OpTier, opForPath, policyFor, type ProxyReply } from "./contract.ts";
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

const TOO_DEEP = Symbol("too deep");
const MAX_DEPTH = 32;

/** Every `world` key anywhere in the value, so a nested mutation envelope is
 * held to the same world as a flat argument. A value nested past the limit is
 * refused, never assumed clean. */
function foreignWorld(value: unknown, world: string, depth = 0): string | typeof TOO_DEEP | null {
  if (value === null || typeof value !== "object") return null;
  if (depth > MAX_DEPTH) return TOO_DEEP;
  for (const [key, inner] of Object.entries(value)) {
    if (key === "world" && inner !== world) return typeof inner === "string" ? inner : "(not a string)";
    const found = foreignWorld(inner, world, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

function field(value: unknown, ...keys: string[]): unknown {
  let at = value;
  for (const key of keys) {
    if (at === null || typeof at !== "object" || Array.isArray(at) || !Object.hasOwn(at, key)) return undefined;
    at = (at as Record<string, unknown>)[key];
  }
  return at;
}

/** The world inside an encoded lesson key (base64url of `[world, kind, id]`),
 * or null when the value is not one canonical key. */
function lessonKeyWorld(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 3 || !parsed.every((part) => typeof part === "string")) return null;
  if (Buffer.from(JSON.stringify(parsed)).toString("base64url") !== value) return null;
  return parsed[0] as string;
}

/** Why the arguments cannot go out for this op, or null when they may. */
function argumentProblem(op: string, policy: OpPolicy, args: Record<string, unknown>, world: string): string | null {
  switch (policy) {
    case "world":
      return field(args, "world") === world ? null : `${op} must name world "${world}"`;
    case "lessonKey": {
      const keyWorld = lessonKeyWorld(field(args, "key"));
      if (keyWorld === null) return `${op} needs a valid lesson key`;
      return keyWorld === world ? null : `this gateway serves world "${world}", not the lesson key's world`;
    }
    case "mutation": {
      const mutation = field(args, "mutation", "args", "mutation");
      const own = field(mutation, "key", "world") === world && field(mutation, "scope", "world") === world;
      return own ? null : `${op} must name world "${world}" in its key and scope`;
    }
    case "session":
      return typeof field(args, "session_id") === "string" ? null : `${op} needs a session_id`;
    case "filtered":
    case "installation":
    case "meta":
      return null;
  }
}

function parseReply(op: string, body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`sil web ${op} did not return JSON`);
  }
}

function ofWorld(op: string, list: unknown, world: string, key: "name" | "world"): unknown[] {
  if (!Array.isArray(list)) throw new Error(`sil web ${op} did not return a list`);
  return list.filter((entry) => field(entry, key) === world);
}

/** A host-wide read cut down to one world. A reply in an unexpected shape is
 * an error, never passed through whole. */
function filterReply(op: string, body: string, world: string): string {
  const value = parseReply(op, body);
  if (op === "worlds.list") return JSON.stringify(ofWorld(op, value, world, "name"));
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`sil web ${op} did not return an object`);
  const out = { ...(value as Record<string, unknown>) };
  if (op === "config.get") {
    out["worlds"] = ofWorld(op, out["worlds"], world, "name");
  } else if (op === "queue.list") {
    for (const bucket of ["pending", "done", "failed"]) out[bucket] = ofWorld(op, out[bucket], world, "world");
  } else {
    throw new Error(`no reply filter for ${op}`);
  }
  return JSON.stringify(out);
}

export interface SilProxy {
  call(id: ActionId, payload: Record<string, unknown>): Promise<ActionResult>;
}

interface Reply {
  status: number;
  ok: boolean;
  body: string;
}

/** Forwards the console's API calls to sil web on 127.0.0.1, one world only.
 * The op list from `/api/ops` decides which action may carry which op, so a
 * read-scoped operator can never reach a write, and OP_POLICY decides how each
 * op is held to the gateway's world. */
export function createSilProxy(settings: Settings, fetchImpl: typeof fetch = fetch): SilProxy {
  let tiers: Promise<Map<string, OpTier>> | null = null;

  function headers(): Record<string, string> {
    return { "x-sil-local": "1", "x-sil-token": readToken(settings.tokenFile!) };
  }

  function base(): string {
    return `http://127.0.0.1:${settings.webPort}`;
  }

  /** One request, body included. A timeout on a write cannot tell whether
   * the op ran, so it says so instead of calling sil web unreachable. */
  async function send(url: URL, init: RequestInit, write: boolean): Promise<Reply> {
    try {
      const res = await fetchImpl(url, init);
      return { status: res.status, ok: res.ok, body: await res.text() };
    } catch (err) {
      if ((err as Error | null)?.name === "TimeoutError") {
        const seconds = (write ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS) / 1000;
        throw new Error(write
          ? `sil web did not answer within ${seconds}s on port ${settings.webPort}: the write may have been applied, check its state before retrying`
          : `sil web did not answer within ${seconds}s on port ${settings.webPort}`);
      }
      throw new Error(`sil web is unreachable on port ${settings.webPort}: ${(err as Error).message}`);
    }
  }

  function get(path: string, query: Record<string, unknown>): Promise<Reply> {
    const url = new URL(`/${path}`, base());
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
    return send(url, { method: "GET", headers: headers(), signal: AbortSignal.timeout(READ_TIMEOUT_MS) }, false);
  }

  function loadTiers(): Promise<Map<string, OpTier>> {
    tiers ??= (async () => {
      const res = await get("api/ops", {});
      if (!res.ok) throw new Error(`sil web op list failed (${res.status})`);
      const list = parseReply("ops", res.body) as { name: string; tier: OpTier }[];
      return new Map(list.map((op) => [op.name, op.tier]));
    })();
    // A failed load must not stick: the next call retries.
    tiers.catch(() => { tiers = null; });
    return tiers;
  }

  /** The world of a queue session, from queue.detail. */
  async function sessionCheck(sessionId: string, world: string): Promise<ActionResult | null> {
    const detail = await get("api/queue/detail", { session_id: sessionId });
    if (!detail.ok) return { ok: true, result: { status: detail.status, body: detail.body } };
    if (field(parseReply("queue.detail", detail.body), "entry", "world") !== world) {
      return { ok: false, error: `session ${JSON.stringify(sessionId)} belongs to another world` };
    }
    return null;
  }

  async function call(id: ActionId, payload: Record<string, unknown>): Promise<ActionResult> {
    const world = settings.world;
    if (!world || !settings.webPort || !settings.tokenFile) {
      return { ok: false, error: "sil console is not configured: set world, webPort, and tokenFile" };
    }
    const path = payload["path"];
    if (!isApiPath(path)) return { ok: false, error: "not a sil web API path" };
    const op = opForPath(path);
    const refusal = gatewayRefusal(op);
    if (refusal !== null) return { ok: false, error: refusal };
    const read = isReadAction(id);
    const args = read ? (payload["query"] ?? {}) : payload["body"];
    if (args === null || typeof args !== "object" || Array.isArray(args)) return { ok: false, error: "arguments must be an object" };
    const other = foreignWorld(args, world);
    if (other === TOO_DEEP) return { ok: false, error: "arguments are nested too deeply" };
    if (other !== null) return { ok: false, error: `this gateway serves world "${world}", not "${other}"` };

    if (op !== "ops") {
      const tier = (await loadTiers()).get(op);
      if (tier === undefined) return { ok: false, error: `unknown sil op: ${op}` };
      if (policyFor(op) === undefined) return { ok: false, error: `${op} has no world policy in this gateway` };
      const allowed = actionFor(op, tier);
      if (allowed !== id) return { ok: false, error: `${op} must go through ${allowed}, not ${id}` };
    } else if (id !== "sil.get") {
      return { ok: false, error: "the op list is read only" };
    }
    const policy = policyFor(op)!;
    const problem = argumentProblem(op, policy, args as Record<string, unknown>, world);
    if (problem !== null) return { ok: false, error: problem };

    if (op === "queue.skip") {
      const refused = await sessionCheck(String(field(args, "session_id")), world);
      if (refused !== null) return refused;
    }

    let res: Reply;
    if (read) {
      // queue.list cuts each bucket to its newest rows across every world, so
      // the world goes upstream and is filtered before that cut; hidden then
      // counts this world only. filterReply still checks every row.
      const query = op === "queue.list" ? { ...(args as Record<string, unknown>), world } : args as Record<string, unknown>;
      res = await get(path, query);
    } else {
      res = await send(new URL(`/${path}`, base()), {
        method: "POST",
        headers: { ...headers(), "content-type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
      }, true);
    }
    let body = res.body;
    if (res.ok && op === "worker.status") body = await workerStatusOf(body, world);
    else if (res.ok && policy === "filtered") body = filterReply(op, body, world);
    if (res.ok && op === "queue.detail" && field(parseReply(op, body), "entry", "world") !== world) {
      return { ok: false, error: `session ${JSON.stringify(String(field(args, "session_id")))} belongs to another world` };
    }
    return { ok: true, result: { status: res.status, body } };
  }

  /** worker.status in the shape the console reads, held to this world: queue
   * counts are this world's (rows shown plus rows past the cap), and the last
   * run summary keeps only this world's session ids, curriculum entry and
   * errors. The summary's totals cover every world, so they are dropped and
   * the console falls back to the filtered samples. */
  async function workerStatusOf(body: string, world: string): Promise<string> {
    const status = parseReply("worker.status", body);
    const lockHeld = field(status, "lock_held");
    const lockPid = field(status, "lock_pid");
    const lastRun = field(status, "last_run");
    const curriculum = field(status, "last_curriculum");
    if (typeof lockHeld !== "boolean" || !(lockPid === null || typeof lockPid === "number")
      || !(lastRun === null || typeof lastRun === "string")
      || curriculum === null || typeof curriculum !== "object" || Array.isArray(curriculum)) {
      throw new Error("sil web worker.status did not return the expected fields");
    }
    const queue = await get("api/queue/list", { world });
    if (!queue.ok) throw new Error(`sil web queue.list failed (${queue.status})`);
    const lists = parseReply("queue.list", queue.body);
    const rows = (bucket: string) => ofWorld("queue.list", field(lists, bucket), world, "world");
    const hidden = (bucket: string) => {
      const n = field(lists, "hidden", bucket);
      if (typeof n !== "number") throw new Error("sil web queue.list did not return hidden counts");
      return n;
    };
    const ids = new Set<unknown>(["pending", "done", "failed"].flatMap((b) => rows(b).map((r) => field(r, "session_id"))));
    const own = (curriculum as Record<string, unknown>)[world];
    return JSON.stringify({
      lock_held: lockHeld,
      lock_pid: lockPid,
      pending: rows("pending").length,
      done: rows("done").length + hidden("done"),
      failed: rows("failed").length + hidden("failed"),
      last_run: lastRun,
      last_summary: summaryOf(field(status, "last_summary"), world, ids),
      last_curriculum: typeof own === "string" ? { [world]: own } : {},
    });
  }

  return { call };
}

/** The worker's last run summary cut down to one world's sessions. */
function summaryOf(summary: unknown, world: string, ids: Set<unknown>): unknown {
  if (summary === null || summary === undefined) return null;
  const pick = (key: string): string[] => {
    const list = field(summary, key);
    if (!Array.isArray(list)) throw new Error(`sil web worker.status last_summary.${key} is not a list`);
    return list.filter((id) => ids.has(id));
  };
  const duration = field(summary, "duration_s");
  const curriculum = field(summary, "curriculum");
  if (typeof duration !== "number" || curriculum === null || typeof curriculum !== "object" || Array.isArray(curriculum)) {
    throw new Error("sil web worker.status last_summary did not return the expected fields");
  }
  const out: Record<string, unknown> = {
    reflected: pick("reflected"),
    failed: pick("failed"),
    skipped: pick("skipped"),
    curriculum: Object.hasOwn(curriculum, world) ? { [world]: (curriculum as Record<string, unknown>)[world] } : {},
    duration_s: duration,
  };
  const errors = field(summary, "errors");
  if (errors !== undefined) {
    if (errors === null || typeof errors !== "object" || Array.isArray(errors)) throw new Error("sil web worker.status last_summary.errors is not an object");
    out.errors = Object.fromEntries(Object.entries(errors).filter(([id]) => ids.has(id)));
  }
  return out;
}
