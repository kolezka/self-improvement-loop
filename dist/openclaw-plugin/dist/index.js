// apps/openclaw-plugin/src/contract.ts
var PLUGIN_ID = "self-improvement-loop";
var API_PATH = "^api/[A-Za-z]+(?:/[A-Za-z]+)*$";
var API_PATH_RE = new RegExp(API_PATH);
var OP_POLICY = Object.freeze({
  ops: "meta",
  "health.report": "installation",
  "health.build": "installation",
  "worlds.list": "filtered",
  "config.get": "filtered",
  "config.set": "installation",
  "llm.get": "installation",
  "llm.set": "installation",
  "llm.status": "world",
  "llm.use": "installation",
  "queue.list": "filtered",
  "queue.skip": "session",
  "queue.clear": "installation",
  "queue.unclear": "installation",
  "history.series": "world",
  "queue.detail": "session",
  "worker.status": "filtered",
  "loop.run": "world",
  "curriculum.plan": "world",
  "curriculum.run": "world",
  "reflections.list": "world",
  "reflections.get": "world",
  "reflections.count": "world",
  "aliases.get": "world",
  "aliases.set": "world",
  "aliases.suggest": "world",
  "review.queue": "world",
  "review.detail": "world",
  "review.diff": "world",
  "skill.accept": "world",
  "skill.reject": "world",
  "router.rehome": "world",
  "router.retire": "world",
  "router.delete": "world",
  "router.inventory": "world",
  "artifacts.scorecards": "world",
  "artifacts.rebuild": "world",
  "feedback.add": "world",
  "lessons.list": "world",
  "lessons.inbox": "world",
  "logs.tail": "installation",
  "review.revise": "world",
  "artifacts.preview": "world",
  "artifacts.external": "world",
  "artifacts.externalPreview": "world",
  "artifacts.verify": "world",
  "artifacts.refine": "world",
  "requests.list": "world",
  "requests.refine": "world",
  "requests.retire": "world",
  "requests.cancel": "world",
  "lessons.projects": "world",
  "lessons.context": "world",
  "lessons.browse": "world",
  "lessons.get": "lessonKey",
  "lessons.locate": "lessonKey",
  "lessons.history": "lessonKey",
  "lessons.receipt": "lessonKey",
  "lessons.store": "meta",
  "lessons.capture": "mutation",
  "lessons.edit": "mutation",
  "lessons.setImportant": "mutation",
  "lessons.acknowledgeSource": "mutation",
  "lessons.purge": "mutation",
  "console.bootstrap": "installation",
  "console.page": "world",
  "console.proposalPage": "world"
});
function policyFor(op) {
  return Object.hasOwn(OP_POLICY, op) ? OP_POLICY[op] : undefined;
}
var path = { type: "string", pattern: API_PATH, maxLength: 128 };
var query = { type: "object", additionalProperties: { type: "string", maxLength: 65536 }, maxProperties: 32 };
var body = { type: "object" };
var ACTIONS = {
  "sil.get": {
    scope: "operator.read",
    description: "Read one sil web op for this gateway's world.",
    schema: { type: "object", additionalProperties: false, required: ["path"], properties: { path, query } }
  },
  "sil.post": {
    scope: "operator.write",
    description: "Run one sil web write op for this gateway's world.",
    schema: { type: "object", additionalProperties: false, required: ["path", "body"], properties: { path, body } }
  },
  "sil.admin": {
    scope: "operator.admin",
    description: "Run one installation-wide sil web write op, such as config.yaml or model settings.",
    schema: { type: "object", additionalProperties: false, required: ["path", "body"], properties: { path, body } }
  },
  "sil.adminGet": {
    scope: "operator.admin",
    description: "Read one installation-wide sil web op, such as logs or health.",
    schema: { type: "object", additionalProperties: false, required: ["path"], properties: { path, query } }
  }
};
function isApiPath(value) {
  return typeof value === "string" && value.length <= 128 && API_PATH_RE.test(value);
}
function opForPath(apiPath) {
  return apiPath.slice("api/".length).split("/").join(".");
}
function actionFor(op, tier) {
  const admin = policyFor(op) === "installation";
  if (tier === "read")
    return admin ? "sil.adminGet" : "sil.get";
  return admin ? "sil.admin" : "sil.post";
}
function isReadAction(id) {
  return id === "sil.get" || id === "sil.adminGet";
}
var MAX_REPLY_CHUNK = 60000;

// apps/openclaw-plugin/src/delivery.ts
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
var MAX_BYTES = 64 * 1024;
var DELIVERY_MAX_AGE_MS = 24 * 3600000;
var LESSON_ID = /^[A-Za-z0-9._-]{1,128}$/;
var RULE_REVISION = /^[a-z0-9][a-z0-9-]{0,127}:[0-9a-f]{64}$/;
function validLesson(item) {
  const lesson = item;
  return typeof lesson?.id === "string" && LESSON_ID.test(lesson.id) && typeof lesson.text === "string" && lesson.text.trim() !== "";
}
function readSmallFile(file) {
  let fd;
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES)
      throw new Error("expected a regular file of at most 64 KiB");
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (n === 0)
        break;
      size += n;
    }
    if (size !== stat.size)
      throw new Error("size changed while reading");
    return bytes.toString("utf8", 0, size);
  } finally {
    if (fd !== undefined)
      closeSync(fd);
  }
}
function createDeliveryReader(log, now = Date.now) {
  let warnedMissing = false;
  let warnedStale = false;
  return (file, world) => {
    try {
      const cache = JSON.parse(readSmallFile(file));
      if (cache?.version !== 1)
        throw new Error("expected version 1");
      if (cache.world !== world)
        throw new Error("unexpected world");
      if (typeof cache.generated_at !== "string" || !Number.isFinite(Date.parse(cache.generated_at)) || typeof cache.rules !== "string" || !Array.isArray(cache.lessons) || !cache.lessons.every(validLesson) || cache.rule_revisions !== undefined && (!cache.rules || !Array.isArray(cache.rule_revisions) || !cache.rule_revisions.every((item) => typeof item === "string" && RULE_REVISION.test(item)))) {
        throw new Error("invalid cache fields");
      }
      if (now() - Date.parse(cache.generated_at) > DELIVERY_MAX_AGE_MS) {
        if (!warnedStale)
          log(`sil delivery cache is stale (generated ${cache.generated_at}): is the sil deliver timer running?`);
        warnedStale = true;
        return { lessonIds: [], ruleRevisions: [] };
      }
      warnedStale = false;
      const lessons = cache.lessons;
      return {
        ...cache.rules && { appendSystemContext: cache.rules },
        ...lessons.length > 0 && { prependContext: lessons.map(({ text }) => `- ${text}`).join(`
`) },
        lessonIds: lessons.map(({ id }) => id),
        ruleRevisions: cache.rule_revisions ?? []
      };
    } catch (err) {
      const code = err?.code;
      if (code === "ENOENT") {
        if (!warnedMissing)
          log(`sil delivery cache is missing: ${file}`);
        warnedMissing = true;
      } else {
        const reason = err instanceof SyntaxError ? "invalid JSON" : code ?? err.message;
        log(`sil delivery cache could not be read: ${reason}`);
      }
      return { lessonIds: [], ruleRevisions: [] };
    }
  };
}

// apps/openclaw-plugin/src/review.ts
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
var TOKEN = /^[A-Za-z0-9_-]{1,4096}$/;
var READ_TIMEOUT_MS = 30000;
var WRITE_TIMEOUT_MS = 180000;
var MAX_RESULT_BYTES = 262144;
function proxyReply(path, status, body) {
  let result;
  if (body.length <= MAX_REPLY_CHUNK) {
    result = { status, body };
  } else {
    const chunks = [];
    for (let at = 0;at < body.length; ) {
      let end = Math.min(at + MAX_REPLY_CHUNK, body.length);
      const last = body.charCodeAt(end - 1);
      if (end < body.length && last >= 55296 && last <= 56319)
        end -= 1;
      chunks.push(body.slice(at, end));
      at = end;
    }
    result = { status, chunks };
  }
  const reply = { ok: true, result };
  if (Buffer.byteLength(JSON.stringify(reply), "utf8") > MAX_RESULT_BYTES) {
    return { ok: false, error: `sil web's reply to ${path} is ${Buffer.byteLength(body, "utf8")} bytes, over the ${MAX_RESULT_BYTES} bytes OpenClaw passes to the console` };
  }
  return reply;
}
function readToken(file) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (err) {
    throw new Error(`sil web token could not be read: ${err.code ?? "error"}`);
  }
  const token = raw.trim();
  if (!TOKEN.test(token))
    throw new Error("sil web token file is malformed");
  return token;
}
var TOO_DEEP = Symbol("too deep");
var MAX_DEPTH = 32;
function foreignWorld(value, world, depth = 0) {
  if (value === null || typeof value !== "object")
    return null;
  if (depth > MAX_DEPTH)
    return TOO_DEEP;
  for (const [key, inner] of Object.entries(value)) {
    if (key === "world" && inner !== world)
      return typeof inner === "string" ? inner : "(not a string)";
    const found = foreignWorld(inner, world, depth + 1);
    if (found !== null)
      return found;
  }
  return null;
}
function field(value, ...keys) {
  let at = value;
  for (const key of keys) {
    if (at === null || typeof at !== "object" || Array.isArray(at) || !Object.hasOwn(at, key))
      return;
    at = at[key];
  }
  return at;
}
function lessonKeyWorld(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096)
    return null;
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 3 || !parsed.every((part) => typeof part === "string"))
    return null;
  if (Buffer.from(JSON.stringify(parsed)).toString("base64url") !== value)
    return null;
  return parsed[0];
}
function argumentProblem(op, policy, args, world) {
  switch (policy) {
    case "world":
      return field(args, "world") === world ? null : `${op} must name world "${world}"`;
    case "lessonKey": {
      const keyWorld = lessonKeyWorld(field(args, "key"));
      if (keyWorld === null)
        return `${op} needs a valid lesson key`;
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
function parseReply(op, body) {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`sil web ${op} did not return JSON`);
  }
}
function ofWorld(op, list, world, key) {
  if (!Array.isArray(list))
    throw new Error(`sil web ${op} did not return a list`);
  return list.filter((entry) => field(entry, key) === world);
}
function filterReply(op, body, world) {
  const value = parseReply(op, body);
  if (op === "worlds.list")
    return JSON.stringify(ofWorld(op, value, world, "name"));
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error(`sil web ${op} did not return an object`);
  const out = { ...value };
  if (op === "config.get") {
    out["worlds"] = ofWorld(op, out["worlds"], world, "name");
  } else if (op === "queue.list") {
    if (out["world"] !== world)
      throw new Error(`sil web ${op} was not held to world "${world}"`);
    for (const bucket of ["pending", "done", "failed"])
      out[bucket] = ofWorld(op, out[bucket], world, "world");
  } else {
    throw new Error(`no reply filter for ${op}`);
  }
  return JSON.stringify(out);
}
function createSilProxy(settings, fetchImpl = fetch) {
  let tiers = null;
  function headers() {
    return { "x-sil-local": "1", "x-sil-token": readToken(settings.tokenFile) };
  }
  function base() {
    return `http://127.0.0.1:${settings.webPort}`;
  }
  async function send(url, init, write) {
    try {
      const res = await fetchImpl(url, init);
      return { status: res.status, ok: res.ok, body: await res.text() };
    } catch (err) {
      if (err?.name === "TimeoutError") {
        const seconds = (write ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS) / 1000;
        throw new Error(write ? `sil web did not answer within ${seconds}s on port ${settings.webPort}: the write may have been applied, check its state before retrying` : `sil web did not answer within ${seconds}s on port ${settings.webPort}`);
      }
      throw new Error(`sil web is unreachable on port ${settings.webPort}: ${err.message}`);
    }
  }
  function get(path, query) {
    const url = new URL(`/${path}`, base());
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, String(value));
    return send(url, { method: "GET", headers: headers(), signal: AbortSignal.timeout(READ_TIMEOUT_MS) }, false);
  }
  function loadTiers() {
    tiers ??= (async () => {
      const res = await get("api/ops", {});
      if (!res.ok)
        throw new Error(`sil web op list failed (${res.status})`);
      const list = parseReply("ops", res.body);
      return new Map(list.map((op) => [op.name, op.tier]));
    })();
    tiers.catch(() => {
      tiers = null;
    });
    return tiers;
  }
  async function sessionCheck(sessionId, world) {
    const detail = await get("api/queue/detail", { session_id: sessionId });
    if (!detail.ok)
      return proxyReply("api/queue/detail", detail.status, detail.body);
    if (field(parseReply("queue.detail", detail.body), "entry", "world") !== world) {
      return { ok: false, error: `session ${JSON.stringify(sessionId)} belongs to another world` };
    }
    return null;
  }
  async function call(id, payload) {
    const world = settings.world;
    if (!world || !settings.webPort || !settings.tokenFile) {
      return { ok: false, error: "sil console is not configured: set world, webPort, and tokenFile" };
    }
    const path = payload["path"];
    if (!isApiPath(path))
      return { ok: false, error: "not a sil web API path" };
    const op = opForPath(path);
    const read = isReadAction(id);
    const args = read ? payload["query"] ?? {} : payload["body"];
    if (args === null || typeof args !== "object" || Array.isArray(args))
      return { ok: false, error: "arguments must be an object" };
    const other = foreignWorld(args, world);
    if (other === TOO_DEEP)
      return { ok: false, error: "arguments are nested too deeply" };
    if (other !== null)
      return { ok: false, error: `this gateway serves world "${world}", not "${other}"` };
    if (op !== "ops") {
      const tier = (await loadTiers()).get(op);
      if (tier === undefined)
        return { ok: false, error: `unknown sil op: ${op}` };
      if (policyFor(op) === undefined)
        return { ok: false, error: `${op} has no world policy in this gateway` };
      const allowed = actionFor(op, tier);
      if (allowed !== id)
        return { ok: false, error: `${op} must go through ${allowed}, not ${id}` };
    } else if (id !== "sil.get") {
      return { ok: false, error: "the op list is read only" };
    }
    const policy = policyFor(op);
    const problem = argumentProblem(op, policy, args, world);
    if (problem !== null)
      return { ok: false, error: problem };
    if (op === "queue.skip") {
      const refused = await sessionCheck(String(field(args, "session_id")), world);
      if (refused !== null)
        return refused;
    }
    if (op === "config.set")
      return configSet(path, args, world);
    let res;
    if (read) {
      const query = op === "queue.list" || op === "worker.status" ? { ...args, world } : args;
      res = await get(path, query);
    } else {
      res = await send(new URL(`/${path}`, base()), {
        method: "POST",
        headers: { ...headers(), "content-type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(WRITE_TIMEOUT_MS)
      }, true);
    }
    let body = res.body;
    if (res.ok && op === "worker.status")
      body = await workerStatusOf(body, world);
    else if (res.ok && policy === "filtered")
      body = filterReply(op, body, world);
    if (res.ok && op === "queue.detail" && field(parseReply(op, body), "entry", "world") !== world) {
      return { ok: false, error: `session ${JSON.stringify(String(field(args, "session_id")))} belongs to another world` };
    }
    return proxyReply(path, res.status, body);
  }
  async function configSet(path, args, world) {
    const edited = field(args, "config");
    if (edited === null || typeof edited !== "object" || Array.isArray(edited))
      return { ok: false, error: "config.set needs a config object" };
    const worlds = field(edited, "worlds");
    if (!Array.isArray(worlds) || worlds.length !== 1 || field(worlds[0], "name") !== world) {
      return { ok: false, error: `config.set through the gateway must hold exactly one world, "${world}"` };
    }
    const current = await get("api/config/get", {});
    if (!current.ok)
      return proxyReply("api/config/get", current.status, current.body);
    const live = parseReply("config.get", current.body);
    const liveWorlds = field(live, "worlds");
    if (!Array.isArray(liveWorlds))
      throw new Error("sil web config.get did not return a worlds list");
    const at = liveWorlds.findIndex((entry) => field(entry, "name") === world);
    if (at === -1)
      return { ok: false, error: `world "${world}" is not in config.yaml` };
    if (Object.hasOwn(edited, "web") && !isDeepStrictEqual(field(edited, "web"), field(live, "web"))) {
      return { ok: false, error: "the web section cannot change through the gateway: it is how the gateway reaches sil web. Edit it with standalone `sil web` or the sil CLI." };
    }
    const merged = { ...edited, web: field(live, "web"), worlds: liveWorlds.map((entry, i) => i === at ? worlds[0] : entry) };
    const res = await send(new URL(`/${path}`, base()), {
      method: "POST",
      headers: { ...headers(), "content-type": "application/json" },
      body: JSON.stringify({ config: merged }),
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS)
    }, true);
    return proxyReply(path, res.status, res.ok ? filterReply("config.get", res.body, world) : res.body);
  }
  async function workerStatusOf(body, world) {
    const status = parseReply("worker.status", body);
    if (field(status, "world") !== world)
      throw new Error(`sil web worker.status was not held to world "${world}"`);
    const lockHeld = field(status, "lock_held");
    const lockPid = field(status, "lock_pid");
    const lastRun = field(status, "last_run");
    const summary = field(status, "last_summary");
    const curriculum = field(status, "last_curriculum");
    const counts = ["pending", "done", "failed"].map((bucket) => field(status, bucket));
    if (typeof lockHeld !== "boolean" || !(lockPid === null || typeof lockPid === "number") || !(lastRun === null || typeof lastRun === "string") || !counts.every((n) => typeof n === "number") || !(summary === null || typeof summary === "object" && !Array.isArray(summary)) || curriculum === null || typeof curriculum !== "object" || Array.isArray(curriculum)) {
      throw new Error("sil web worker.status did not return the expected fields");
    }
    const own = curriculum[world];
    let ownSummary = null;
    if (summary !== null) {
      const runs = field(summary, "curriculum");
      if (runs === null || typeof runs !== "object" || Array.isArray(runs))
        throw new Error("sil web worker.status did not return the expected fields");
      const ownRun = runs[world];
      ownSummary = { ...summary, curriculum: ownRun === undefined ? {} : { [world]: ownRun } };
    }
    return JSON.stringify({
      lock_held: lockHeld,
      lock_pid: lockPid,
      pending: counts[0],
      done: counts[1],
      failed: counts[2],
      last_run: lastRun,
      last_summary: ownSummary,
      last_curriculum: typeof own === "string" ? { [world]: own } : {}
    });
  }
  return { call };
}

// apps/openclaw-plugin/src/settings.ts
import { readFileSync as readFileSync2 } from "node:fs";
import { isAbsolute } from "node:path";
function loadSettings(configFile, pluginConfig, warn) {
  let installed = {};
  try {
    const parsed = JSON.parse(readFileSync2(configFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error("invalid config shape");
    installed = parsed;
  } catch (err) {
    const code = err?.code;
    if (code !== "ENOENT")
      warn(`sil install config could not be read: ${code ?? "invalid config"}`);
  }
  const override = pluginConfig && typeof pluginConfig === "object" && !Array.isArray(pluginConfig) ? pluginConfig : {};
  const configured = { ...installed, ...override };
  const text = (key) => {
    const value = configured[key];
    return typeof value === "string" && value.trim() ? value : undefined;
  };
  const absolute = (key) => {
    const value = text(key);
    return value && isAbsolute(value) ? value : undefined;
  };
  const port = configured["webPort"];
  const agents = configured["agents"];
  return {
    sil: text("sil"),
    world: text("world"),
    agents: new Set(Array.isArray(agents) ? agents.filter((v) => typeof v === "string" && v.trim() !== "") : []),
    cacheFile: absolute("cacheFile"),
    webPort: typeof port === "number" && Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined,
    tokenFile: absolute("tokenFile")
  };
}

// apps/openclaw-plugin/src/spawn.ts
import childProcess from "node:child_process";
var MAX_STDERR_CHARS = 4096;
var MAX_DETAIL_CHARS = 240;
var URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi;
function stderrDetail(stderr) {
  const line = stderr.split(`
`).map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  return line.replace(URL_CREDENTIALS, "$1<redacted>@").slice(0, MAX_DETAIL_CHARS);
}
function runSil(sil, args, warn, onFail = () => {}) {
  const describe = `sil ${args[0]} ${args[1]}`;
  try {
    const child = childProcess.spawn(sil, args, { detached: true, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk) => {
      if (stderr.length < MAX_STDERR_CHARS)
        stderr += chunk.slice(0, MAX_STDERR_CHARS - stderr.length);
    });
    child.on("error", (err) => {
      warn(`${describe} could not start: ${err.message}`);
      onFail();
    });
    child.on("exit", (code, signal) => {
      if (code !== 0 && code !== null || signal) {
        const detail = stderrDetail(stderr);
        warn(`${describe} failed: ${signal ?? `exit ${code}`}${detail ? `: ${detail}` : ""}`);
        onFail();
      }
    });
    child.unref();
    child.stderr?.unref?.();
  } catch (err) {
    warn(`${describe} could not start: ${err instanceof Error ? err.message : String(err)}`);
    onFail();
  }
}

// apps/openclaw-plugin/src/index.ts
var CONFIG_FILE = new URL("../sil-config.json", import.meta.url);
var SKILL_PATH = /(?:^|\/)([A-Za-z0-9][A-Za-z0-9._-]*)\/SKILL\.md$/;
var SKILL_DIR_FILE = /(?:^|\/)(?:skills|skills-live|plugin-skills|workshop-skills|skills-sil)\/([A-Za-z0-9][A-Za-z0-9._-]*)\//g;
var SHELL_TOOL = /(?:^|_)(?:exec|bash|shell)$/;
var MAX_SKILLS_PER_CALL = 5;
var SESSION_ID = /^[A-Za-z0-9._-]{1,128}$/;
var MAX_SEEN = 1e4;
var validSession = (value) => typeof value === "string" && SESSION_ID.test(value);
function skillsUsed(event) {
  const params = event?.params;
  if (!params || typeof event?.toolName !== "string")
    return [];
  const found = new Set;
  if (event.toolName === "read") {
    const path = params["path"];
    if (typeof path !== "string")
      return [];
    const skill = SKILL_PATH.exec(path)?.[1];
    if (skill)
      found.add(skill);
    for (const m of path.matchAll(SKILL_DIR_FILE))
      found.add(m[1]);
  } else if (SHELL_TOOL.test(event.toolName)) {
    const command = typeof params["command"] === "string" ? params["command"] : params["cmd"];
    if (typeof command !== "string")
      return [];
    for (const token of command.split(/[\s'"`;|&()<>]+/)) {
      if (token.includes("://"))
        continue;
      for (const m of token.matchAll(SKILL_DIR_FILE))
        found.add(m[1]);
    }
  }
  return [...found].slice(0, MAX_SKILLS_PER_CALL);
}
function registerHooks(api, settings, warn) {
  const { sil, world } = settings;
  if (!sil || !world || settings.agents.size === 0) {
    warn("sil hooks disabled: configure sil, world, and the agents allowlist");
    return;
  }
  if (!settings.cacheFile)
    warn("sil prompt delivery disabled: configure cacheFile");
  const readDelivery = createDeliveryReader(warn);
  const seen = new Set;
  const protect = (hook, handler) => (event, ctx) => {
    try {
      if (settings.agents.has(ctx?.agentId ?? ""))
        return handler(event, ctx);
    } catch (err) {
      warn(`sil ${hook} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  api.on("session_end", protect("session_end", (event, ctx) => {
    const session = event?.sessionId;
    if (!validSession(session))
      return;
    const args = ["openclaw", "enqueue", "--session", session, "--agent", ctx.agentId, "--world", world, "--ended"];
    if (ctx.endedTranscript?.available === false)
      args.push("--unavailable", ctx.endedTranscript.reason || "transcript unavailable");
    runSil(sil, args, warn);
  }));
  const used = new Set;
  api.on("after_tool_call", protect("after_tool_call", (event, ctx) => {
    if (event?.error)
      return;
    const session = ctx.sessionId ?? ctx.sessionKey;
    if (!validSession(session))
      return;
    for (const skill of skillsUsed(event)) {
      const key = `${session}\x00${skill}`;
      if (used.has(key))
        continue;
      used.add(key);
      while (used.size > MAX_SEEN)
        used.delete(used.values().next().value);
      runSil(sil, ["openclaw", "usage", "--world", world, "--session", session, "--skill", skill], warn, () => used.delete(key));
    }
  }));
  api.on("before_prompt_build", protect("before_prompt_build", (event, ctx) => {
    if (!settings.cacheFile)
      return;
    const { lessonIds, ruleRevisions, ...contribution } = readDelivery(settings.cacheFile, world);
    const session = ctx.sessionId ?? event?.sessionId;
    if (validSession(session)) {
      const keys = lessonIds.map((lesson) => `${session}\x00${lesson}`).filter((key) => !seen.has(key));
      if (keys.length > 0) {
        for (const key of keys)
          seen.add(key);
        while (seen.size > MAX_SEEN)
          seen.delete(seen.values().next().value);
        const fresh = keys.map((key) => key.slice(session.length + 1));
        runSil(sil, ["openclaw", "delivered", "--world", world, "--session", session, "--lessons", fresh.join(",")], warn, () => {
          for (const key of keys)
            seen.delete(key);
        });
      }
      const freshRules = [...new Set(ruleRevisions)].filter((revision) => !seen.has(`${session}\x00${revision}`));
      if (freshRules.length > 0) {
        for (const revision of freshRules)
          seen.add(`${session}\x00${revision}`);
        while (seen.size > MAX_SEEN)
          seen.delete(seen.values().next().value);
        runSil(sil, ["openclaw", "rule-delivered", "--world", world, "--session", session, "--revisions", freshRules.join(","), "--at", new Date().toISOString()], warn, () => {
          for (const revision of freshRules)
            seen.delete(`${session}\x00${revision}`);
        });
      }
    }
    if (contribution.appendSystemContext || contribution.prependContext)
      return contribution;
  }));
}
function registerConsole(api, settings, warn, fetchImpl) {
  const controls = api.session?.controls;
  const register = controls?.registerSessionAction?.bind(controls) ?? api.registerSessionAction?.bind(api);
  if (!register) {
    warn("sil console page disabled: this OpenClaw has no registerSessionAction");
    return;
  }
  if (!settings.world || !settings.webPort || !settings.tokenFile)
    warn("sil console page disabled: configure world, webPort, and tokenFile");
  const proxy = createSilProxy(settings, fetchImpl);
  for (const id of Object.keys(ACTIONS)) {
    const action = ACTIONS[id];
    register({
      id,
      description: action.description,
      schema: action.schema,
      requiredScopes: [action.scope],
      handler: async ({ payload }) => {
        try {
          return await proxy.call(id, payload ?? {});
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }
    });
  }
}
function createPlugin(options = {}) {
  return {
    id: PLUGIN_ID,
    name: "Self-improvement loop",
    description: "Queues finished sessions, delivers rules and lessons, and serves the sil console.",
    register(api) {
      const warn = (message) => api.logger?.warn?.(message);
      const settings = loadSettings(options.configFile ?? CONFIG_FILE, api.pluginConfig, warn);
      registerHooks(api, settings, warn);
      registerConsole(api, settings, warn, options.fetch ?? fetch);
    }
  };
}
var src_default = createPlugin();
export {
  createPlugin,
  src_default as default,
  skillsUsed
};
