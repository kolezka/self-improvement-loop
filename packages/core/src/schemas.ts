// Domain schemas. zod is the single source of truth; types are inferred.

import { resolve } from "node:path";
import { z } from "zod";
import { targetRoot } from "./config.ts";
import { duplicateWorldRepo, duplicateWorldRepoProblem } from "./hook-snapshot.ts";
import { DEFAULT_MAX_RULE_CHARS, DEFAULT_MAX_TOTAL_RULE_CHARS, ROLES, SLUG_RE, WORLD_NAME_RE } from "./consts.ts";

export const slug = z.string().regex(SLUG_RE).max(64);
export const isoTs = z.string();

// --- config -------------------------------------------------------------

/** Paths inside a world's target repo. Defaults match the built-in `learned/`
 * repo; the V1 dotfiles layout is `claude/skills`, `claude/hooks/nudges`,
 * `claude/agents`, `global.CLAUDE.md`, `claude/skills/promotions.json`. */
export const Layout = z.object({
  skills_dir: z.string().default("skills"),
  nudges_dir: z.string().default("nudges"),
  agents_dir: z.string().default("agents"),
  rules_file: z.string().default("RULES.md"),
  ledger: z.string().default("promotions.json"),
});
export type Layout = z.infer<typeof Layout>;

export const V1_LAYOUT: Layout = {
  skills_dir: "claude/skills",
  nudges_dir: "claude/hooks/nudges",
  agents_dir: "claude/agents",
  rules_file: "global.CLAUDE.md",
  ledger: "claude/skills/promotions.json",
};

export const OutlineExport = z.object({
  base_url: z.string(),
  api_key_env: z.string().default("OUTLINE_API_KEY"),
  collection_id: z.string(),
  parent_document_id: z.string().nullable().default(null),
});
export type OutlineExport = z.infer<typeof OutlineExport>;

// A relative path would resolve against whichever cwd reads the config.
const homeOrAbsolute = (p: string): boolean => p.startsWith("/") || p === "~" || p.startsWith("~/");

export const PatchRepo = z.object({
  path: z.string().refine(homeOrAbsolute, "must be absolute or start with ~/"),
  // Repo label shown in the proposal, e.g. "synergy-brain".
  label: z.string().min(1),
  // Only files under this repo-relative dir may be patched.
  root: z.string().default("skills/"),
});
export type PatchRepo = z.infer<typeof PatchRepo>;

export const Sync = z.object({
  enabled: z.boolean().default(false),
  machine_id: z.string().nullable().default(null),
  push_interval_minutes: z.number().int().positive().default(30),
  curator: z.boolean().default(false),
});
export type Sync = z.infer<typeof Sync>;

export const World = z.object({
  sync: Sync.optional(),
  name: z.string().regex(WORLD_NAME_RE),
  llm: z.enum(["local", "cloud"]).default("cloud"),
  repos: z.array(z.string()).default([]),
  target: z.string().nullable().default(null),
  layout: Layout.default(() => Layout.parse({})),
  remote: z.enum(["none", "push", "pr"]).default("none"),
  rules_inject: z.boolean().default(true),
  // inject: hooks serve the critic's unreviewed inbox lessons at SessionStart
  // and UserPromptSubmit. off: lessons stay in the inbox only. Absent means
  // inject; optional so World literals built without it stay valid.
  lessons: z.object({ delivery: z.enum(["inject", "off"]).default("inject") }).optional(),
  // Pattern slugs the critic may not return in this world, on top of the
  // built-in CLOSED_PATTERNS in @sil/critic. Absent means none; optional so
  // World literals built without it stay valid.
  closed_patterns: z.array(slug).optional(),
  outline: OutlineExport.nullable().default(null),
  llm_config: z.string().nullable().default(null),
  // Claude config dir for this world's agents and default skills. Null keeps the
  // env (CLAUDE_CONFIG_DIR, else ~/.claude) of whichever process links them.
  // Absolute or ~ only: a relative path would resolve against cwd.
  claude_config_dir: z
    .string()
    .refine(homeOrAbsolute, "must be absolute or start with ~/")
    .nullable()
    .default(null),
  // Where accepted skills link instead of <claude config dir>/skills, e.g. an
  // OpenClaw gateway's shared skill dir. Absent or null keeps the Claude dir.
  skills_link_dir: z.string().refine(homeOrAbsolute, "must be absolute or start with ~/").nullable().default(null),
  // Skill dirs the critic reads so it refines instead of drafting a duplicate.
  // Read only: never a link or write target.
  skill_inventory_dirs: z.array(z.string().refine(homeOrAbsolute, "must be absolute or start with ~/")).default([]),
  // Git checkout of externally owned skills sil may propose diffs to. Absent
  // means no skill-patch. Read only: sil runs rev-parse, ls-tree and cat-file
  // there, never fetch, checkout or any write.
  patch_repo: PatchRepo.optional(),
});
export type World = z.infer<typeof World>;

export const Promotion = z.object({
  threshold: z.number().int().min(1).default(3),
  per_run_cap: z.number().int().min(1).default(3),
  // Longest rule bullet the lint accepts, its <!--rule:...--> tag included.
  max_rule_chars: z.number().int().min(100).default(DEFAULT_MAX_RULE_CHARS),
  // Every bullet in the world's managed block, tags included: the whole block is
  // injected at each session start, so this bounds what the rules cost in
  // context. 0 disables the budget.
  max_total_rule_chars: z.number().int().min(0).default(DEFAULT_MAX_TOTAL_RULE_CHARS),
  auto_merge: z.boolean().default(false),
  retire_after_days: z.number().int().min(1).default(45),
  // Minimum reflected sessions since the live text (revised_at, or
  // promoted_at with no revision yet) before its recurrence rate is trusted
  // enough to plan from. Below this the planner reports `observing`.
  observe_min_sessions: z.number().int().min(1).default(20),
  // A pattern stuck below observe_min_sessions this many days after its live
  // text last changed stops reporting `observing`: low traffic will never
  // fill the window, so the planner falls through to a normal redraft
  // instead of holding new evidence back forever.
  observe_max_days: z.number().int().min(1).default(14),
  // Accepted redrafts of an already-promoted row allowed before a still-high
  // rate escalates instead of redrafting again.
  max_rewords: z.number().int().min(0).default(2),
  // How close the post-revision rate must stay to the pre-revision rate,
  // as a fraction, before a pattern that has used up max_rewords escalates.
  escalate_ratio: z.number().min(0).max(1).default(0.9),
});

export const WorkerConfig = z.object({
  idle_minutes: z.number().int().min(0).default(10),
  curriculum_interval_minutes: z.number().int().min(1).default(60),
  // Upper bounds on one curriculum tick, so a tick cannot outlast the slot the
  // worker scheduled it in. 0 leaves that axis unbounded. A pattern's provider
  // calls can each take minutes, so the time budget is the one that matters:
  // the count only stops the queue early.
  curriculum_max_patterns: z.number().int().min(0).default(6),
  curriculum_max_minutes: z.number().int().min(0).default(15),
  // The same bound for one reflection pass. A pass walks every pending entry,
  // and a backlog of parked sessions put back in line (see `sil queue
  // requeue`) would otherwise hold the worker lock for hours while each entry
  // costs a provider session. Entries past the budget stay pending, untouched.
  reflect_max_sessions: z.number().int().min(0).default(8),
  reflect_max_minutes: z.number().int().min(0).default(20),
  // A pending session with no activity for longer than this is closed without a
  // reflection. A pass takes the newest sessions first, so when more arrive than
  // the budget covers, the oldest would otherwise wait for ever. 0 turns it off.
  reflect_max_age_days: z.number().int().min(0).default(0),
  min_tool_uses: z.number().int().min(0).default(6),
  auto_kick: z.boolean().default(true),
});
export type WorkerConfig = z.infer<typeof WorkerConfig>;

/** Opt-in second opinion on the deterministic alias suggestions. Off by
 * default: it sends bounded reflection excerpts to the System One endpoint
 * that serves the judge role. It never writes an alias, never changes a count
 * and never touches promotion. */
export const AliasSemanticConfig = z.object({
  enabled: z.boolean().default(false),
  // Candidates are assessed in the order suggestAliases returns them. The rest
  // stay listed and unassessed, so the deterministic list never shrinks.
  max_candidates: z.number().int().min(1).max(100).default(10),
  max_reflections_per_pattern: z.number().int().min(1).max(10).default(2),
  max_excerpt_chars: z.number().int().min(80).max(4000).default(600),
  timeout_s: z.number().int().min(1).max(120).default(20),
  concurrency: z.number().int().min(1).max(8).default(2),
  // Below this bar the verdict is `unsure`, whatever the model picked.
  min_confidence: z.number().min(0).max(1).default(0.6),
});
export type AliasSemanticConfig = z.infer<typeof AliasSemanticConfig>;

export const WebConfig = z.object({
  port: z.number().int().default(8766),
  // Loopback by default. Set a LAN or tailscale address, or 0.0.0.0 for every
  // interface, to reach the UI from another machine; the URL token still
  // guards every op, and a tokenless non-loopback bind is refused.
  host: z.string().default("127.0.0.1"),
  // Extra Host header values, for names the private address check cannot
  // cover: a tailscale MagicDNS name, a reverse proxy. Format host:port.
  allowed_hosts: z.array(z.string()).default([]),
});

/** Where loop state lives. The DSN of a postgres backend is never in this
 * file: the console rewrites it and operators keep it in version control. It
 * comes from the environment variable named by `dsn_env`. */
export const STATE_BACKENDS = ["sqlite", "postgres"] as const;
export type StateBackendKind = (typeof STATE_BACKENDS)[number];
export const DEFAULT_STATE_DSN_ENV = "SIL_STATE_DATABASE_DSN";
export const DEFAULT_STATE_SCHEMA = "sil";

export const StateConfig = z.object({
  backend: z.enum(STATE_BACKENDS).default("sqlite"),
  dsn_env: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "must be an environment variable name")
    .default(DEFAULT_STATE_DSN_ENV),
  // The postgres schema that holds loop state. Spliced into SQL, so only a
  // plain lower case identifier passes.
  schema: z
    .string()
    .regex(/^[a-z_][a-z0-9_]{0,62}$/, "must be a plain lower case SQL identifier")
    .default(DEFAULT_STATE_SCHEMA),
});
export type StateConfig = z.infer<typeof StateConfig>;

export const Config = z.object({
  version: z.number().int().default(1),
  worlds: z.array(World).default(() => [World.parse({ name: "default" })]),
  promotion: Promotion.default(() => Promotion.parse({})),
  worker: WorkerConfig.default(() => WorkerConfig.parse({})),
  web: WebConfig.default(() => WebConfig.parse({})),
  alias_semantic: AliasSemanticConfig.default(() => AliasSemanticConfig.parse({})),
  state: StateConfig.default(() => StateConfig.parse({})),
}).superRefine((cfg, ctx) => {
  // Queue entries, the worker and the hook snapshot key worlds by name, so a
  // repeated name makes ownership ambiguous. Refuse it instead of guessing.
  const seen = new Set<string>();
  for (const w of cfg.worlds) {
    if (seen.has(w.name)) {
      ctx.addIssue({ code: "custom", path: ["worlds"], message: `world name ${JSON.stringify(w.name)} appears more than once` });
      return;
    }
    seen.add(w.name);
  }
  const targets = new Set<string>();
  for (const [index, world] of cfg.worlds.entries()) {
    if (!world.sync?.enabled) continue;
    if (!slug.safeParse(world.sync.machine_id).success) {
      ctx.addIssue({ code: "custom", path: ["worlds", index, "sync", "machine_id"], message: "enabled sync requires a slug machine_id" });
    }
    if (world.sync.curator && world.remote === "none") {
      ctx.addIssue({ code: "custom", path: ["worlds", index, "sync", "curator"], message: "sync curator requires remote push or pr" });
    }
    const target = resolve(targetRoot(world));
    if (targets.has(target)) {
      ctx.addIssue({ code: "custom", path: ["worlds", index, "target"], message: "synced worlds may not share a target" });
    }
    targets.add(target);
  }
  // One repo in two worlds would go to whichever is listed first.
  const dupRepo = duplicateWorldRepo(cfg.worlds);
  if (dupRepo !== null) ctx.addIssue({ code: "custom", path: ["worlds"], message: duplicateWorldRepoProblem(dupRepo) });
});
export type Config = z.infer<typeof Config>;

// --- llm ----------------------------------------------------------------

export const Endpoint = z.object({
  name: z.string().min(1),
  // `system-one` is the typed-decision API that TypeSafe Jev and the open Laya
  // servers both speak (`POST /v1/systemone`). It answers probabilities, not
  // text, so it can only serve the judge.
  kind: z.enum(["openai", "claude-cli", "system-one"]).default("openai"),
  base_url: z.string().nullable().default(null),
  api_key_env: z.string().nullable().default(null),
  timeout_s: z.number().int().min(1).default(240),
  // Model names are per endpoint: LiteLLM wants zai/glm-5.3-flash where
  // claude-cli wants sonnet, so switching provider must not rewrite them.
  models: z.partialRecord(z.enum(ROLES), z.string()).default({}),
  // Merged into every chat request body last, so it can override max_tokens or
  // add provider knobs such as reasoning_effort or thinking.
  extra_body: z.record(z.string(), z.unknown()).default({}),
  // `system-one` only. A noul answer is a probability, so the judge needs a bar
  // at which it reads as yes. Raise it to make the gate harder to trip.
  decision_threshold: z.number().min(0).max(1).default(0.5),
  // `claude-cli` only. Passed through as `--effort <level>`. Null means the
  // flag is omitted and the CLI's own default effort applies.
  effort: z.enum(["low", "medium", "high", "xhigh", "max"]).nullable().default(null),
});
export type Endpoint = z.infer<typeof Endpoint>;

export const LlmConfig = z.object({
  endpoints: z.array(Endpoint).default([]),
  active: z.string().nullable().default(null),
  // Per role override of `active`, so the critic can run on one endpoint while
  // the drafter and judge run on another.
  role_endpoints: z.partialRecord(z.enum(ROLES), z.string()).default({}),
  local_models: z.array(z.string()).default([]),
  // Fallback for a role an endpoint does not name. Pre-switching llm.yaml
  // files carry their models only here.
  models: z.partialRecord(z.enum(ROLES), z.string()).default({}),
});
export type LlmConfig = z.infer<typeof LlmConfig>;

// --- queue --------------------------------------------------------------

export const QueueEntry = z.object({
  session_id: z.string().min(1),
  // A file, or `openclaw://<agent>/<session>` for a session read from the
  // OpenClaw store (packages/openclaw/src/transcripts.ts).
  transcript_path: z.string(),
  // The store's update time (ms) the entry was written for. Store sessions only.
  transcript_updated_at: z.number().optional(),
  cwd: z.string(),
  world: z.string(),
  // Set when an operator chose `world` explicitly (`sil openclaw --world`).
  // The worker then honors it instead of re-deriving the owner from cwd.
  // Optional, not defaulted: hook-written entries never carry it.
  world_forced: z.boolean().optional(),
  git_head: z.string().nullable().default(null),
  first_stop: isoTs,
  last_stop: isoTs,
  stops: z.number().int().default(1),
  ended: z.boolean().default(false),
  tool_uses: z.number().int().default(0),
  attempts: z.number().int().default(0),
  result: z.string().nullable().default(null),
});
export type QueueEntry = z.infer<typeof QueueEntry>;

// --- usage / feedback ---------------------------------------------------

/** One line of usage/events.jsonl. kind: skill | agent | rule | agent_stop | hook_run.
 * ref: `<type>:<name>`, e.g. skill:verify-callsites, agent:explorer, hook:PreToolUse:Bash.
 * skill, agent and rule count as uses; agent_stop and hook_run are diagnostics. */
export const UsageEvent = z.object({
  ts: isoTs,
  session_id: z.string(),
  world: z.string(),
  kind: z.string(),
  ref: z.string(),
  detail: z.record(z.string(), z.unknown()).default({}),
});
export type UsageEvent = z.infer<typeof UsageEvent>;

/** One line of usage/reflect-runs.jsonl: one critic run that finished, never
 * a session skipped before the critic ran. The scorecard rate denominator
 * reads distinct session_ids from this, unioned with reflection session_ids,
 * per world. */
export const ReflectRunEvent = z.object({
  ts: isoTs,
  world: z.string(),
  session_id: z.string(),
  recorded: z.boolean(),
  pattern: z.string().nullable().default(null),
});
export type ReflectRunEvent = z.infer<typeof ReflectRunEvent>;

/** `<type>:<name>`. The name is one or more segments joined by ":" (a plugin
 * artifact is `kit:fresh`, a hook is named by event and matcher), with an
 * optional `#<n>` for a duplicate hook group. Bounded, no "/", no "..", no
 * whitespace: the ref is a stream key, never a path. */
export const ARTIFACT_REF_MAX = 200;
export const ARTIFACT_REF_RE = /^(?=.{1,200}$)(?!.*\.\.)(skill|hook|rule|agent):[A-Za-z0-9][A-Za-z0-9._-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)*(?:#[1-9][0-9]{0,3})?$/;

export const HumanFeedback = z.object({
  ts: isoTs,
  world: z.string(),
  ref: z.string().regex(ARTIFACT_REF_RE),
  vote: z.enum(["good", "bad"]),
  note: z.string().default(""),
  session_id: z.string().nullable().default(null),
});
export type HumanFeedback = z.infer<typeof HumanFeedback>;

export const Proposal = z.enum(["keep", "refine", "retire-candidate", "new"]);
export type Proposal = z.infer<typeof Proposal>;

/** Hits over reflected sessions in one span of a pattern's life. `rate` is
 * null below `promotion.observe_min_sessions`: too few sessions to trust a
 * ratio, which is what tells the planner to hold off rather than redraft on
 * noise. */
export const RateWindow = z.object({
  sessions: z.number().int().default(0),
  hits: z.number().int().default(0),
  rate: z.number().nullable().default(null),
});
export type RateWindow = z.infer<typeof RateWindow>;

export const OpenClawRuleDelivery = z.object({
  world: World.shape.name,
  session_id: z.string().regex(/^[A-Za-z0-9._-]{1,128}$/).refine((id) => id !== "." && id !== ".."),
  ts: z.string().datetime(),
  revisions: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,127}:[0-9a-f]{64}$/)).min(1).max(128),
});

export const Scorecard = z.object({
  ref: z.string(),
  type: z.string(),
  name: z.string(),
  uses_30d: z.number().int().default(0),
  // Sessions that carried a rule in their injected context. Served, not used:
  // kept apart from uses_30d so injection alone never reads as evidence of use.
  injected_30d: z.number().int().default(0),
  fires_30d: z.number().int().default(0),
  helpful: z.number().int().default(0),
  misfired: z.number().int().default(0),
  human_good: z.number().int().default(0),
  human_bad: z.number().int().default(0),
  // Distinct recurring sessions since promotion. Legacy session-less
  // reflections contribute individually. Null means the count was not saved.
  recurrence_30d: z.number().int().nonnegative().nullable().default(null),
  // Only proof supplied by the OpenClaw prompt hook, never inferred use.
  confirmed_delivery_since_revision: z.object({ sessions: z.number().int().positive() }).nullable().optional(),
  last_used: isoTs.nullable().default(null),
  proposal: Proposal.default("keep"),
  reason: z.string().default(""),
  // Set only on the copy a ledger row keeps: when a stage or reject took it.
  snapshot_at: isoTs.nullable().default(null),
  // The recurrence rate, no 30 day cap: these describe the artifact's whole
  // life, not a rolling window. Null (the whole window, not just its rate)
  // when the pattern has never been promoted, or is not this card's pattern.
  rate_baseline: RateWindow.nullable().default(null),
  rate_since_promotion: RateWindow.nullable().default(null),
  rate_since_revision: RateWindow.nullable().default(null),
  // Distinct sessions across the accepted split's children, not parent history.
  split_recurrence: RateWindow.extend({ parent: slug }).optional(),
});
export type Scorecard = z.infer<typeof Scorecard>;

// --- reflections --------------------------------------------------------

export const Reflection = z.object({
  id: z.string(),
  world: z.string(),
  pattern: slug,
  path: z.string(),
  created: z.string(),
  // Full ISO timestamp, additive to `created` (date-only). Breaks same-day
  // ties in write order. Optional: old files predate this field and fall
  // back to file mtime in parseReflection, never to null.
  created_at: isoTs.nullable().default(null),
  session_id: z.string().nullable().default(null),
  cwd: z.string().nullable().default(null),
  revision: z.string().nullable().default(null),
  model: z.string().nullable().default(null),
  artifacts_used: z.array(z.string()).default([]),
  artifacts_helpful: z.array(z.string()).default([]),
  artifacts_misfired: z.array(z.string()).default([]),
  lesson: z.string().default(""),
  body: z.string().default(""),
});
export type Reflection = z.infer<typeof Reflection>;

/** Inbox item delivered to a later session as additionalContext. */
export const Lesson = z.object({
  id: z.string(),
  world: z.string(),
  pattern: slug,
  text: z.string().min(1),
  created: isoTs,
  reflection_id: z.string().nullable().default(null),
  repo: z.string().nullable().default(null),
  deliveries: z.number().int().default(0),
});
export type Lesson = z.infer<typeof Lesson>;

// --- ledger -------------------------------------------------------------

// "skill-patch" is a proposed diff to a skill sil did not write, kept in a
// separate git repo (world.patch_repo). Another tool opens the pull request;
// accepting one only records it and never links or writes the skill.
export const ArtifactType = z.enum(["skill", "hook", "rule", "agent", "none", "skill-patch"]);
export type ArtifactType = z.infer<typeof ArtifactType>;

export const ArtifactRef = z.object({ type: ArtifactType, path: z.string().nullable().default(null) });
export type ArtifactRef = z.infer<typeof ArtifactRef>;

// "deleted" is a tombstone: hidden from every listing, kept so its watermark
// stops the loop from staging the same pattern again on the evidence it has.
export const PromotionStatus = z.enum(["staged", "promoted", "rejected", "retired", "deleted"]);
export type PromotionStatus = z.infer<typeof PromotionStatus>;

export const ProposalEvaluation = z.object({
  kind: z.enum(["refine", "split"]),
  parent: slug,
  children: z.array(slug),
  examples: z.array(z.object({ id: z.string(), session_id: z.string().nullable(), parent: z.boolean(), children: z.array(slug) })),
  overlaps: z.array(z.string()),
  misses: z.array(z.string()),
  recurring_sessions: z.number().int().nonnegative(),
});
export type ProposalEvaluation = z.infer<typeof ProposalEvaluation>;

export const PromotionEntry = z.object({
  pattern: slug,
  promoted_at_count: z.number().int().default(0),
  rejected_at_count: z.number().int().default(0),
  status: PromotionStatus.default("staged"),
  artifact_type: ArtifactType.default("none"),
  served_by: ArtifactRef.nullable().default(null),
  // V1 rows predate this field. Dated now rather than rejected: one old row
  // without it used to make the whole ledger unreadable.
  last_updated: isoTs.default(() => new Date().toISOString()),
  // When this row last became promoted. `last_updated` is not that: reject,
  // re-home and retire all bump it, so judging staleness from it restarts the
  // retire clock every time a human refuses a redraft. Null on rows written
  // before this field existed, and on rows that were never promoted.
  promoted_at: isoTs.nullable().default(null),
  // When the artifact text now live was accepted. promoted_at stays the first
  // promotion; this moves on every accepted redraft. Null on rows written
  // before this field existed and on rows that were never promoted.
  revised_at: isoTs.nullable().default(null),
  // Accepted redrafts of an already promoted row since promoted_at.
  revisions: z.number().int().default(0),
  commit: z.string().nullable().default(null),
  feedback: Scorecard.nullable().default(null),
  // Absent means "loop". Optional, not defaulted: a default would be written
  // into every row on the next save and churn the whole ledger file.
  origin: z.enum(["loop", "inline"]).optional(),
  // Absolute path of an inline artifact outside the target repo. Never in
  // served_by.path, which repair.ts reads as a repo-relative blob path.
  external_path: z.string().optional(),
  // One-line lesson of an inline row, used as its gist in the knowledge map.
  note: z.string().optional(),
  // Set by `rehomeInner` when a human re-homes this pattern, so the choice
  // survives on the ledger row itself (accept, reject and repair all carry it
  // forward) rather than depending only on the best-effort proposal-events
  // log. Absent means "not a human choice yet". Optional, not defaulted: a
  // default would be written into every row on the next save and churn the
  // whole ledger file.
  type_set_by: z.literal("human").optional(),
  // The judge's reason for the draft on this row, so the reviewer sees what was
  // checked. Optional for the same reason as origin.
  judge_reason: z.string().optional(),
  escalation_proposal: z.enum(["refine", "split"]).optional(),
  proposal_evaluation: ProposalEvaluation.optional(),
  split_accepted_at: z.string().datetime().optional(),
});
export type PromotionEntry = z.infer<typeof PromotionEntry>;

/** The type a ledger row declares it is served by: `served_by` whenever that is
 * set, including to "none" (a re-home to nothing), else `artifact_type`.
 *
 * This answers "does this row say something different from that one", so a
 * branch that re-homes a pattern to nothing still reads as a change. Ask
 * `servedType` instead to learn which artifact actually serves the row. */
export function declaredType(entry: Pick<PromotionEntry, "artifact_type" | "served_by">): ArtifactType {
  return entry.served_by ? entry.served_by.type : entry.artifact_type;
}

/** The type of the artifact that actually serves a ledger row: a re-home's
 * `served_by` wins over the drafted `artifact_type`, except `served_by` of
 * "none", which means "not served". The result is "none" when nothing serves
 * the row.
 *
 * This is the one rule for reading a row's type. Every reader goes through it
 * (`review` entryType, curriculum rowType and worldKnowledge); copies that
 * disagreed cost five review rounds on PR #54. */
export function servedType(entry: Pick<PromotionEntry, "artifact_type" | "served_by">): ArtifactType {
  if (entry.served_by && entry.served_by.type !== "none") return entry.served_by.type;
  return entry.artifact_type;
}

/** Match an explicit managed file, without the legacy declared-type fallback. */
export function servesFile(entry: Pick<PromotionEntry, "served_by">, type: ArtifactType, path: string): boolean {
  return entry.served_by?.type === type && entry.served_by.path === path;
}

export const Ledger = z.object({
  version: z.number().int().default(1),
  entries: z.record(z.string(), PromotionEntry).default({}),
});
export type Ledger = z.infer<typeof Ledger>;

// --- curriculum reports -------------------------------------------------

export const PlanActionKind = z.enum([
  "promote",
  "refine",
  "over-cap",
  "below-threshold",
  "done",
  "retire-candidate",
  // A promoted pattern with new evidence, but too few reflected sessions
  // since its live text to trust the recurrence rate yet. Surfaced, not
  // executed: no redraft, no cap spent.
  "observing",
  // A promoted pattern that has used up its redraft budget and is still
  // recurring nearly as often as before. May stage a candidate for review.
  "escalate",
]);
export type PlanActionKind = z.infer<typeof PlanActionKind>;

export const PlanAction = z.object({
  pattern: slug,
  count: z.number().int(),
  watermark: z.number().int(),
  action: PlanActionKind,
  sources: z.array(z.string()).default([]),
  reason: z.string().default(""),
  // The scorecard's complaint about the live artifact, handed to the drafter.
  feedback: z.string().nullable().default(null),
});
export type PlanAction = z.infer<typeof PlanAction>;

export const PlanReport = z.object({ world: z.string(), threshold: z.number().int(), actions: z.array(PlanAction).default([]) });
export type PlanReport = z.infer<typeof PlanReport>;

// The type decision for one pattern: what the drafter committed to, what the
// router (or the served_by row) settled on, and why. Recorded for every
// pattern that reached the router, staged or not. Without it a downgrade from
// hook to rule is invisible: the log shows a staged rule and nothing else.
// What the drafter answered, so a log shows whether a rule came from a "no"
// or from a reply nobody could read. Strings are cut to a few hundred chars.
export const RouteSignals = z.object({
  trigger_event: z.string(),
  has_gate: z.boolean(),
  needs_own_context: z.boolean(),
  context_evidence: z.string().nullable(),
  capability_evidence: z.string().nullable(),
  no_artifact: z.boolean(),
  parse_error: z.string().nullable(),
  // Routing keys the reply left out. Optional for reports written before it.
  missing_keys: z.array(z.string()).optional(),
});
export type RouteSignals = z.infer<typeof RouteSignals>;

export const RouteRecord = z.object({
  drafted: z.string(),
  type: ArtifactType,
  reason: z.string(),
  // Absent when nothing routed from a drafter answer (a forced type with no
  // probe), and in reports written before it existed.
  signals: RouteSignals.optional(),
});
export type RouteRecord = z.infer<typeof RouteRecord>;

/** Options for an escalated pattern; a staged candidate still needs review. */
export const ESCALATION_OPTIONS = ["split", "convert-to-hook", "retire"] as const;

export const Escalation = z.object({
  pattern: slug,
  reason: z.string(),
  options: z.array(z.enum(ESCALATION_OPTIONS)).default([...ESCALATION_OPTIONS]),
  proposal: z.object({ pattern: slug, branch: z.string(), kind: z.enum(["refine", "split"]) }).optional(),
});
export type Escalation = z.infer<typeof Escalation>;

export const RunReport = z.object({
  world: z.string(),
  dry_run: z.boolean().default(true),
  staged: z.array(z.string()).default([]),
  merged: z.array(z.string()).default([]),
  routed: z.record(z.string(), RouteRecord).default({}),
  gated_out: z.record(z.string(), z.string()).default({}),
  dropped: z.record(z.string(), z.number().int()).default({}),
  // Patterns the planner escalated, with a review link if a proposal exists.
  escalations: z.array(Escalation).default([]),
  // On a sync curator: peer reflections this run could not read and so did not count.
  peer_problems: z.array(z.string()).default([]),
  // Why the run planned with no scorecards, when building them failed.
  scorecard_error: z.string().nullable().default(null),
  started: isoTs,
  finished: isoTs.nullable().default(null),
  error: z.string().nullable().default(null),
});
export type RunReport = z.infer<typeof RunReport>;

// --- review -------------------------------------------------------------

export const ReviewItem = z.object({
  world: z.string(),
  pattern: slug,
  branch: z.string(),
  artifact_type: ArtifactType,
  // What the branch proposes, read off the row the branch itself carries.
  // "retired" means accepting it deletes the artifact; without this a
  // retirement renders exactly like a promotion with an empty body.
  status: PromotionStatus.default("staged"),
  artifact_path: z.string().nullable().default(null),
  count: z.number().int().default(0),
  staged_at: z.string().nullable().default(null),
  commit: z.string().nullable().default(null),
  // "<repo label>:<target_path>" for a skill-patch row, absent otherwise.
  patch_target: z.string().optional(),
});
export type ReviewItem = z.infer<typeof ReviewItem>;

export const ReviewDetail = ReviewItem.extend({
  body: z.string().default(""),
  sources: z.array(z.string()).default([]),
  reviewed_state: z.string().regex(/^[0-9a-f]{64}$/),
  accept_blocked: z.string().nullable().default(null),
  // The default branch serves this pattern from the loop, so delete refuses it
  // and only reject or retire can answer the branch.
  live: z.boolean().default(false),
  proposal_evaluation: ProposalEvaluation.optional(),
});
export type ReviewDetail = z.infer<typeof ReviewDetail>;

/** The record a skill-patch branch carries. Field names are a contract with
 * the tool that opens the pull request; do not rename them. */
export const SkillPatch = z.object({
  repo: z.string(),
  target_path: z.string(),
  base_commit: z.string().regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/),
  base_blob: z.string().regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/),
  diff: z.string(),
});
export type SkillPatch = z.infer<typeof SkillPatch>;

export const SkillPatchRecord = z.object({
  version: z.literal(1),
  type: z.literal("skill-patch"),
  pattern: slug,
  patch: SkillPatch,
  rationale: z.string(),
  evidence: z.array(z.string()).default([]),
  staged_at: isoTs,
});
export type SkillPatchRecord = z.infer<typeof SkillPatchRecord>;

export const ReviewDiff = z.object({
  world: z.string(),
  pattern: slug,
  diff: z.string(),
  reviewed_state: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ReviewDiff = z.infer<typeof ReviewDiff>;

export const RouterRow = z.object({
  pattern: slug,
  artifact_type: ArtifactType,
  served_by: z.string().nullable().default(null),
  status: z.string(),
  reflections: z.number().int().default(0),
  scorecard: Scorecard.nullable().default(null),
  origin: z.enum(["loop", "inline"]).optional(),
  live_state: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
export type RouterRow = z.infer<typeof RouterRow>;

// --- hook snapshot ------------------------------------------------------

export const HookWorld = z.object({
  name: z.string(),
  repos: z.array(z.string()),
  nudges_dir: z.string(),
  rules_file: z.string(),
  rules_inject: z.boolean(),
  lessons_delivery: z.enum(["inject", "off"]).optional(),
});
export const HookSnapshot = z.object({
  version: z.number().int(),
  worlds: z.array(HookWorld),
  worker: WorkerConfig,
  plugin_root: z.string(),
  state_backend: z.enum(STATE_BACKENDS),
});
export type HookSnapshot = z.infer<typeof HookSnapshot>;
