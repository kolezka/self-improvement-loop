import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { type ActionId, actionFor, isApiPath, isReadAction, MAX_REPLY_CHUNK, type OpPolicy, type OpTier, opForPath, policyFor, type ProxyReply } from "./contract.ts";
import type { Settings } from "./settings.ts";

const TOKEN = /^[A-Za-z0-9_-]{1,4096}$/;
const READ_TIMEOUT_MS = 30_000;
// Accept can push a branch and open a pull request; refine calls the drafter.
const WRITE_TIMEOUT_MS = 180_000;

export type ActionResult = { ok: true; result: ProxyReply } | { ok: false; error: string };

// OpenClaw's cap on a serialized action result (maxSerializedBytes in its
// src/plugins/host-hook-json.ts); anything larger is rejected as not JSON-compatible.
const MAX_RESULT_BYTES = 262_144;

/** sil web's reply in a shape OpenClaw passes on: one body, or chunks cut on
 * whole characters. Too large even in chunks, it is refused with its size. */
function proxyReply(path: string, status: number, body: string): ActionResult {
  let result: ProxyReply;
  if (body.length <= MAX_REPLY_CHUNK) {
    result = { status, body };
  } else {
    const chunks: string[] = [];
    for (let at = 0; at < body.length;) {
      let end = Math.min(at + MAX_REPLY_CHUNK, body.length);
      // Never split a surrogate pair: each chunk stays valid text.
      const last = body.charCodeAt(end - 1);
      if (end < body.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
      chunks.push(body.slice(at, end));
      at = end;
    }
    result = { status, chunks };
  }
  const reply: ActionResult = { ok: true, result };
  if (Buffer.byteLength(JSON.stringify(reply), "utf8") > MAX_RESULT_BYTES) {
    return { ok: false, error: `sil web's reply to ${path} is ${Buffer.byteLength(body, "utf8")} bytes, over the ${MAX_RESULT_BYTES} bytes OpenClaw passes to the console` };
  }
  return reply;
}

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
    // hidden counts the rows a queue.clear cut off; only a reply sil web held
    // to this world counts them for this world alone.
    if (out["world"] !== world) throw new Error(`sil web ${op} was not held to world "${world}"`);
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
    if (!detail.ok) return proxyReply("api/queue/detail", detail.status, detail.body);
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

    if (op === "config.set") return configSet(path, args as Record<string, unknown>, world);

    let res: Reply;
    if (read) {
      // queue.list cuts each bucket to its newest rows across every world, so
      // the world goes upstream and is filtered before that cut; hidden then
      // counts this world only. worker.status counts, last run and summary
      // come back for this world. Both replies are checked again below.
      const query = op === "queue.list" || op === "worker.status" ? { ...(args as Record<string, unknown>), world } : args as Record<string, unknown>;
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
    return proxyReply(path, res.status, body);
  }

  /** config.set from a view that holds only this world. The other worlds
   * come from config.yaml as it is now, so saving never drops or rewrites
   * them. The web section stays as it is: it is how this gateway reaches sil
   * web. The reply is cut down to this world like config.get. */
  async function configSet(path: string, args: Record<string, unknown>, world: string): Promise<ActionResult> {
    const edited = field(args, "config");
    if (edited === null || typeof edited !== "object" || Array.isArray(edited)) return { ok: false, error: "config.set needs a config object" };
    const worlds = field(edited, "worlds");
    if (!Array.isArray(worlds) || worlds.length !== 1 || field(worlds[0], "name") !== world) {
      return { ok: false, error: `config.set through the gateway must hold exactly one world, "${world}"` };
    }
    const current = await get("api/config/get", {});
    if (!current.ok) return proxyReply("api/config/get", current.status, current.body);
    const live = parseReply("config.get", current.body);
    const liveWorlds = field(live, "worlds");
    if (!Array.isArray(liveWorlds)) throw new Error("sil web config.get did not return a worlds list");
    const at = liveWorlds.findIndex((entry) => field(entry, "name") === world);
    if (at === -1) return { ok: false, error: `world "${world}" is not in config.yaml` };
    if (Object.hasOwn(edited, "web") && !isDeepStrictEqual(field(edited, "web"), field(live, "web"))) {
      return { ok: false, error: "the web section cannot change through the gateway: it is how the gateway reaches sil web. Edit it with standalone `sil web` or the sil CLI." };
    }
    const merged = { ...(edited as Record<string, unknown>), web: field(live, "web"), worlds: liveWorlds.map((entry, i) => (i === at ? worlds[0] : entry)) };
    const res = await send(new URL(`/${path}`, base()), {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ config: merged }),
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    }, true);
    return proxyReply(path, res.status, res.ok ? filterReply("config.get", res.body, world) : res.body);
  }

  /** worker.status in the shape the console reads, held to this world. sil
   * web computes it for the world sent upstream: counts uncapped and blind to
   * queue.clear, this world's last run and run summary. A reply not held to
   * this world is refused, never passed through. */
  async function workerStatusOf(body: string, world: string): Promise<string> {
    const status = parseReply("worker.status", body);
    if (field(status, "world") !== world) throw new Error(`sil web worker.status was not held to world "${world}"`);
    const lockHeld = field(status, "lock_held");
    const lockPid = field(status, "lock_pid");
    const lastRun = field(status, "last_run");
    const summary = field(status, "last_summary");
    const curriculum = field(status, "last_curriculum");
    const counts = ["pending", "done", "failed"].map((bucket) => field(status, bucket));
    if (typeof lockHeld !== "boolean" || !(lockPid === null || typeof lockPid === "number")
      || !(lastRun === null || typeof lastRun === "string")
      || !counts.every((n) => typeof n === "number")
      || !(summary === null || (typeof summary === "object" && !Array.isArray(summary)))
      || curriculum === null || typeof curriculum !== "object" || Array.isArray(curriculum)) {
      throw new Error("sil web worker.status did not return the expected fields");
    }
    const own = (curriculum as Record<string, unknown>)[world];
    let ownSummary: unknown = null;
    if (summary !== null) {
      const runs = field(summary, "curriculum");
      if (runs === null || typeof runs !== "object" || Array.isArray(runs)) throw new Error("sil web worker.status did not return the expected fields");
      const ownRun = (runs as Record<string, unknown>)[world];
      ownSummary = { ...(summary as Record<string, unknown>), curriculum: ownRun === undefined ? {} : { [world]: ownRun } };
    }
    return JSON.stringify({
      lock_held: lockHeld,
      lock_pid: lockPid,
      pending: counts[0],
      done: counts[1],
      failed: counts[2],
      last_run: lastRun,
      last_summary: ownSummary,
      last_curriculum: typeof own === "string" ? { [world]: own } : {},
    });
  }

  return { call };
}
