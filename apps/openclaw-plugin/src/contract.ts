// Shared by the gateway plugin and the console page it serves. Pure data, no
// Node or DOM APIs, so both sides import the same file.

export const PLUGIN_ID = "self-improvement-loop";

/** A sil web API path without the leading slash, e.g. `api/review/queue`. */
export const API_PATH = "^api/[A-Za-z]+(?:/[A-Za-z]+)*$";
const API_PATH_RE = new RegExp(API_PATH);

/** Ops that rewrite installation-wide settings (config.yaml, llm.yaml). */
export const ADMIN_OPS: ReadonlySet<string> = new Set(["config.set", "llm.set", "llm.use"]);

export type OpTier = "read" | "local" | "remote";
export type ActionId = "sil.get" | "sil.post" | "sil.admin";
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
    description: "Change sil's config.yaml or model settings.",
    schema: { type: "object", additionalProperties: false, required: ["path", "body"], properties: { path, body } },
  },
};

export function isApiPath(value: unknown): value is string {
  return typeof value === "string" && value.length <= 128 && API_PATH_RE.test(value);
}

/** `api/review/queue` -> `review.queue`. `api/ops` is the op list itself. */
export function opForPath(apiPath: string): string {
  return apiPath.slice("api/".length).split("/").join(".");
}

/** The one action allowed to carry an op of this tier. */
export function actionFor(op: string, tier: OpTier): ActionId {
  if (tier === "read") return "sil.get";
  return ADMIN_OPS.has(op) ? "sil.admin" : "sil.post";
}

/** What a proxied call returns: sil web's own status and raw body. */
export interface ProxyReply {
  status: number;
  body: string;
}
