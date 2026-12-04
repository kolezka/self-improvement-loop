// Shared by the gateway entry and the Control UI page. No Node imports: the
// browser bundle includes this file.

export const PLUGIN_ID = "self-improvement-loop";

const SLUG = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
const REVIEWED_STATE = "^[0-9a-f]{64}$";

const pattern = { type: "string", pattern: SLUG, maxLength: 64 } as const;
const none = { type: "object", additionalProperties: false, properties: {} } as const;
const onePattern = { type: "object", additionalProperties: false, required: ["pattern"], properties: { pattern } } as const;

/** Gateway session actions. Each one forwards to one sil web op for the
 * world the plugin is installed for; the browser never names a world. */
export const ACTIONS = {
  "review.queue": { op: "review.queue", write: false, schema: none, description: "Staged proposals waiting for review." },
  "review.detail": { op: "review.detail", write: false, schema: onePattern, description: "Body, sources and reviewed_state of one proposal." },
  "review.diff": { op: "review.diff", write: false, schema: onePattern, description: "Diff of one staged proposal." },
  "review.accept": {
    op: "skill.accept",
    write: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["pattern", "reviewed_state"],
      properties: { pattern, reviewed_state: { type: "string", pattern: REVIEWED_STATE } },
    },
    description: "Accept a staged proposal; reviewed_state must match what the reviewer saw.",
  },
  "review.reject": { op: "skill.reject", write: true, schema: onePattern, description: "Reject a staged proposal and delete its branch." },
} as const;

export type ActionId = keyof typeof ACTIONS;

export interface ReviewItem {
  world: string;
  pattern: string;
  branch: string;
  artifact_type: string;
  status: string;
  artifact_path: string | null;
  count: number;
  staged_at: string | null;
  commit: string | null;
}

export interface ReviewDetail extends ReviewItem {
  body: string;
  sources: string[];
  reviewed_state: string;
  accept_blocked: string | null;
  live: boolean;
}

export interface ReviewDiff {
  world: string;
  pattern: string;
  diff: string;
  reviewed_state: string;
}
