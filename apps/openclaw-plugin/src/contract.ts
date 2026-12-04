// Shared by the gateway entry and the Control UI page. No Node imports: the
// browser bundle includes this file.

export const PLUGIN_ID = "self-improvement-loop";

const SLUG = "^[a-z0-9]+(?:-[a-z0-9]+)*$";
const REVIEWED_STATE = "^[0-9a-f]{64}$";
// ARTIFACT_REF_RE in packages/core/src/schemas.ts.
const ARTIFACT_REF = "^(skill|hook|rule|agent):[a-z0-9]+(?:-[a-z0-9]+)*$";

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
  "artifacts.list": { op: "router.inventory", write: false, schema: none, description: "Live and retired artifacts with their scorecards." },
  "artifacts.preview": { op: "artifacts.preview", write: false, schema: onePattern, description: "Body of one live artifact." },
  "artifacts.refine": {
    op: "artifacts.refine",
    write: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["pattern"],
      properties: { pattern, instruction: { type: "string", minLength: 1, maxLength: 4000 } },
    },
    description: "Draft a refine proposal for a live artifact; it waits in review.",
  },
  "artifacts.retire": {
    op: "router.retire",
    write: true,
    schema: onePattern,
    // The page's own confirm dialog is the confirmation sil asks for.
    fixed: { confirm: true },
    description: "Stage the retirement of a live artifact; it waits in review.",
  },
  "artifacts.vote": {
    op: "feedback.add",
    write: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["ref", "vote"],
      properties: {
        ref: { type: "string", pattern: ARTIFACT_REF, maxLength: 80 },
        vote: { type: "string", enum: ["good", "bad"] },
        note: { type: "string", maxLength: 2000 },
      },
    },
    description: "Record a human good or bad vote on an artifact.",
  },
  "artifacts.rebuild": { op: "artifacts.rebuild", write: true, schema: none, description: "Recompute the scorecards." },
} as const;

export type ActionId = keyof typeof ACTIONS;

/** Arguments the plugin adds to a payload; the browser cannot override them. */
export function fixedArgs(id: ActionId): Record<string, unknown> {
  const action = ACTIONS[id];
  return "fixed" in action ? action.fixed : {};
}

export interface RateWindow {
  sessions: number;
  hits: number;
  rate: number | null;
}

/** Mirrors the Scorecard schema in packages/core/src/schemas.ts. */
export interface Scorecard {
  uses_30d: number;
  helpful: number;
  misfired: number;
  recurrence_30d?: number;
  human_good: number;
  human_bad: number;
  proposal: string;
  reason: string;
  rate_baseline?: RateWindow | null;
  rate_since_promotion?: RateWindow | null;
  rate_since_revision?: RateWindow | null;
}

export interface InventoryRow {
  pattern: string;
  artifact_type: string;
  served_by: string | null;
  status: string;
  reflections: number;
  scorecard: Scorecard | null;
  origin?: string;
}

export interface ArtifactPreview {
  pattern: string;
  artifact_type: string;
  path: string;
  body: string;
  live: boolean;
}

export interface RefineResult {
  created: boolean;
}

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
