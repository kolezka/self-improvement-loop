// Shared by the gateway plugin and the console page it serves. Pure data, no
// Node or DOM APIs, so both sides import the same file.

export const PLUGIN_ID = "self-improvement-loop";

/** A sil web API path without the leading slash, e.g. `api/review/queue`. */
export const API_PATH = "^api/[A-Za-z]+(?:/[A-Za-z]+)*$";
const API_PATH_RE = new RegExp(API_PATH);

/**
 * How the gateway holds each op to its one world:
 * - world: the arguments name `world`, and it must be the gateway's world.
 * - filtered: a host-wide read whose reply is cut down to the gateway's world.
 * - session: names a queue session, whose entry must belong to the gateway's world.
 * - lessonKey: names a curated lesson by encoded key; the key's world must match.
 * - mutation: a curation mutation envelope; its key and scope world must match.
 * - installation: host-wide state or settings, operator.admin only.
 * - meta: carries no world data: the op list, or the curation store state.
 */
export type OpPolicy = "world" | "filtered" | "session" | "lessonKey" | "mutation" | "installation" | "meta";

// Every op registered in packages/ops/src/index.ts. An op missing here is refused.
export const OP_POLICY: Readonly<Record<string, OpPolicy>> = Object.freeze({
  "ops": "meta",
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
  "console.proposalPage": "world",
});

/** Ops the gateway never forwards, whatever the scope. config.get reaches the
 * console cut down to one world, so a config.set built from it would drop
 * every other world from config.yaml. */
export const GATEWAY_REFUSED: Readonly<Record<string, string>> = Object.freeze({
  "config.set": "config.set is not available through the gateway: it would write config.yaml from a view that holds only this world. Edit config.yaml with standalone `sil web` or the sil CLI.",
});

export function gatewayRefusal(op: string): string | null {
  return Object.hasOwn(GATEWAY_REFUSED, op) ? GATEWAY_REFUSED[op]! : null;
}

export function policyFor(op: string): OpPolicy | undefined {
  return Object.hasOwn(OP_POLICY, op) ? OP_POLICY[op] : undefined;
}

export type OpTier = "read" | "local" | "remote";
export type ActionId = "sil.get" | "sil.post" | "sil.admin" | "sil.adminGet";
export type Scope = "operator.read" | "operator.write" | "operator.admin";

const path = { type: "string", pattern: API_PATH, maxLength: 128 };
const query = { type: "object", additionalProperties: { type: "string", maxLength: 65536 }, maxProperties: 32 };
const body = { type: "object" };

export const ACTIONS: Record<ActionId, { scope: Scope; description: string; schema: Record<string, unknown> }> = {
  "sil.get": {
    scope: "operator.read",
    description: "Read one sil web op for this gateway's world.",
    schema: { type: "object", additionalProperties: false, required: ["path"], properties: { path, query } },
  },
  "sil.post": {
    scope: "operator.write",
    description: "Run one sil web write op for this gateway's world.",
    schema: { type: "object", additionalProperties: false, required: ["path", "body"], properties: { path, body } },
  },
  "sil.admin": {
    scope: "operator.admin",
    description: "Run one installation-wide sil web write op, such as config.yaml or model settings.",
    schema: { type: "object", additionalProperties: false, required: ["path", "body"], properties: { path, body } },
  },
  "sil.adminGet": {
    scope: "operator.admin",
    description: "Read one installation-wide sil web op, such as logs or health.",
    schema: { type: "object", additionalProperties: false, required: ["path"], properties: { path, query } },
  },
};

export function isApiPath(value: unknown): value is string {
  return typeof value === "string" && value.length <= 128 && API_PATH_RE.test(value);
}

/** `api/review/queue` -> `review.queue`. `api/ops` is the op list itself. */
export function opForPath(apiPath: string): string {
  return apiPath.slice("api/".length).split("/").join(".");
}

/** The one action allowed to carry an op of this tier. Installation-wide ops
 * need operator.admin for reads and writes alike. */
export function actionFor(op: string, tier: OpTier): ActionId {
  const admin = policyFor(op) === "installation";
  if (tier === "read") return admin ? "sil.adminGet" : "sil.get";
  return admin ? "sil.admin" : "sil.post";
}

/** Whether an action sends its arguments as a GET query rather than a POST body. */
export function isReadAction(id: ActionId): boolean {
  return id === "sil.get" || id === "sil.adminGet";
}

/** What a proxied call returns: sil web's own status and raw body. OpenClaw
 * refuses any string in an action result over 65536 characters, so a longer
 * body comes as `chunks` to join in order; a short one stays one `body`, the
 * shape older consoles read. */
export type ProxyReply = { status: number; body: string } | { status: number; chunks: string[] };

/** The longest string the plugin puts in one reply field. */
export const MAX_REPLY_CHUNK = 60_000;
