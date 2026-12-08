// The curriculum run: plan, draft, route, gate, stage.
//
// Gate order per pattern is route, rule writability, artifact lint, repo
// integrity, judge, stage. The free gates run first, and all of them run before
// anything is written, so there is no write-then-undo dance.
//
// Two properties hold for every path through this module:
//
// * it never pushes, and
// * it never touches the operator's checkout. Staging happens in a scratch
//   worktree of the target repo, so a failure cannot move HEAD or leave an
//   uncommitted artifact behind. V1 checked branches out in the live tree and
//   needed a never-throwing recovery block to undo it; there is nothing to undo
//   here.

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  type ArtifactRef,
  type ArtifactType,
  type Config,
  declaredType,
  servesFile,
  ESCALATION_OPTIONS,
  fsx,
  GitError,
  isSyncCurator,
  paths,
  type PlanAction,
  requireCurator,
  syncOn,
  type PromotionEntry,
  type Reflection,
  type RouteSignals,
  type RunReport,
  type Scorecard,
  targetRoot,
  type World,
} from "@sil/core";
import * as feedback from "@sil/feedback";
import * as providers from "@sil/providers";
import type { ChatFn, DecideFn } from "@sil/providers";
import { readDoc, saveDoc } from "@sil/statedb";
import {
  loadLedger as loadLedgerFile,
  parseLedger,
  peerReflectionProblems,
  type ProposalEvent,
  readProposalEvents,
  recordProposalEvent,
  saveLedger,
} from "@sil/store";
import * as artifacts from "./artifacts.ts";
import * as context from "./context.ts";
import type { GateRunner } from "./deps.ts";
import { evaluateProposal, parseSplit, splitRulesText, stageRuleSplit } from "./escalation.ts";
import { skillSplitChildProblem, skillSplitParentProblem, stageSkillSplit } from "./skill-split.ts";
import * as git from "./git.ts";
import { distinctSkillDrafts, lint } from "./lint.ts";
import {
  branchEntry,
  cluster,
  draftingTexts,
  lessonTexts,
  loadLedger,
  loadPayloadCorpus,
  plan,
  reflections,
  scorecardByPattern,
  liveScorecards,
  sourcesText,
  workedSections,
} from "./plan.ts";
import * as prompts from "./prompts.ts";
import { type RouteAnswer, route } from "./router.ts";

export interface RunOptions {
  apply: boolean;
  chat?: ChatFn;
  /** Typed-decision transport for a judge on a System One endpoint. */
  decide?: DecideFn;
  extraDirs?: string[];
  cards?: Scorecard[];
  /** Injected corpus runner for the router's hook gate. */
  gateRunner?: GateRunner;
  /** Tests only: use these actions instead of plan(). */
  actions?: PlanAction[];
  /** Set only by a human-triggered manual refine (`review.refine`): skip the
   * cached-refusal retry gate that blocks an automatic retry at the same
   * scorecard state, and when a ledger-only refine has no reflections and no
   * scorecard complaint to ground in, use the action's own `feedback` text
   * (the human's instruction) instead of refusing. Every other caller leaves
   * this unset, so the two gates it narrows keep refusing exactly as before. */
  manualRefine?: boolean;
  operatorRequest?: { id: string; liveState: string; beforeStage: () => void };
  /** Most patterns this run may draft for. 0 or unset means no count bound. */
  maxAttempts?: number;
  /** Epoch ms after which no further draft starts. A per-pattern provider
   * timeout can be minutes long, so a count alone does not bound the run. */
  deadline?: number;
}

function describe(e: unknown): string {
  const err = e as Error;
  return `${err?.name || "Error"}: ${String(err?.message ?? e).slice(0, 160)}`;
}

/** The body shape the drafter committed to, before the router validates it. */
export function draftedType(answer: RouteAnswer): string {
  if (answer.trigger_event !== "none" && answer.gate !== null) return "hook";
  if (answer.needs_own_context && answer.context_evidence !== null) return "agent";
  if (answer.capability_evidence !== null) return "skill";
  return "rule";
}

const MAX_SIGNAL_CHARS = 200;

function clip(text: string | null): string | null {
  if (text === null) return null;
  const chars = Array.from(text);
  return chars.length > MAX_SIGNAL_CHARS ? `${chars.slice(0, MAX_SIGNAL_CHARS).join("")}...` : text;
}

/** The drafter's routing answer as the run report records it. */
function routeSignals(answer: RouteAnswer): RouteSignals {
  return {
    trigger_event: clip(answer.trigger_event)!,
    has_gate: answer.gate !== null,
    needs_own_context: answer.needs_own_context,
    context_evidence: clip(answer.context_evidence),
    capability_evidence: clip(answer.capability_evidence),
    no_artifact: answer.no_artifact,
    parse_error: clip(answer.parse_error || null),
    ...(answer.missing_keys.length > 0 ? { missing_keys: answer.missing_keys } : {}),
  };
}

/** What artifact type already serves this pattern, branch first.
 *
 * A re-home stages `served_by` on the branch and never on the default branch,
 * which only learns it at accept. Reading the default branch alone made every
 * re-home invisible to `run()`: the pattern re-routed from scratch, drafted the
 * old shape, and the branch reset orphaned the operator's override on the next
 * tick. */
function servedBy(staged: PromotionEntry | null, prior: PromotionEntry | null): ArtifactRef | null {
  if (staged && staged.served_by) return staged.served_by;
  return prior ? prior.served_by : null;
}

/** What type this row declares, served_by included even when it is "none".
 *
 * Null means "no row", which is what makes a missing default-branch row differ
 * from a branch that re-homed the pattern to nothing. The rule lives in
 * `declaredType`; `servedType` is the other question (which artifact serves it). */
function rowType(entry: PromotionEntry | null): string | null {
  return entry ? declaredType(entry) : null;
}

/** Whether the branch carries a type change the default branch does not know.
 *
 * True only when both rows exist and disagree. That is the re-home case, and the
 * one where the branch's commit deleted a file a reset would restore. */
function migrating(staged: PromotionEntry | null, prior: PromotionEntry | null): boolean {
  const branchType = rowType(staged);
  const baseType = rowType(prior);
  return branchType !== null && baseType !== null && branchType !== baseType;
}

// Real artifact types a re-route may move an already-served pattern to. "rule"
// is the router's own fallback, not evidence of anything, and "none" means the
// drafter declined; neither may displace an artifact a prior tick earned.
// Exported so a verify probe judges "upgrade" by the exact same rule.
export const UPGRADE_TYPES = new Set(["hook", "skill", "agent"]);

/** Whether this pattern's type was already decided by a human, so a re-route
 * must never second-guess it.
 *
 * Three ways that shows up, checked in order of durability:
 *
 * 1. `type_set_by: "human"` on the branch's row or the live one. Set by
 *    `rehomeInner` and carried forward by every later ledger write (accept,
 *    reject, repair, and this module's own `stageOne`), so it survives even
 *    when the proposal-events append below failed. This is the durable
 *    source of truth; the other two are best-effort.
 * 2. A re-home still staged on the branch and not yet accepted (`migrating`:
 *    the branch's type disagrees with the live one), which also covers an
 *    earlier auto re-route still pending review, since that branch's type
 *    disagrees with the live ledger in exactly the same way.
 * 3. A `rehomed` event this pattern has ever recorded, read from the ledger
 *    `recordProposalEvent` writes to. Best effort: that append runs after the
 *    rehome's commit already landed and swallows its own failure, so it can
 *    miss an event the commit itself carried out.
 *
 * An ordinary open branch of the SAME type is not a human choice and must not
 * block this: the worker restages that branch on every tick regardless (new
 * evidence past the watermark is the normal case, not the exception), a
 * reviewing human is protected by `reviewed_state` and the reset the restage
 * already does, and every pattern with new evidence measured on live state
 * had an open restaged branch, so blocking on "any staged branch" never let
 * the feature fire at all. */
function humanSetType(
  world: World,
  pattern: string,
  staged: PromotionEntry | null,
  prior: PromotionEntry | null,
  proposalEvents: readonly ProposalEvent[],
): boolean {
  if (staged?.type_set_by === "human" || prior?.type_set_by === "human") return true;
  if (migrating(staged, prior)) return true;
  return proposalEvents.some((e) => e.world === world.name && e.pattern === pattern && e.event === "rehomed");
}

/** One curriculum tick for one world.
 *
 * A dry run mutates nothing at all: no repo is created, no provider is called,
 * no branch is written. It reports what a real run would attempt. */
export async function run(world: World, cfg: Config, opts: RunOptions): Promise<RunReport> {
  if (opts.apply) requireCurator(world, "curriculum apply");
  const report: RunReport = {
    world: world.name,
    dry_run: !opts.apply,
    staged: [],
    merged: [],
    routed: {},
    gated_out: {},
    dropped: {},
    escalations: [],
    peer_problems: [],
    scorecard_error: null,
    started: fsx.nowIso(),
    finished: null,
    error: null,
  };
  const target = targetRoot(world);
  const items = reflections(world, opts.extraDirs ?? []);
  if (isSyncCurator(world)) {
    const self = world.sync?.machine_id;
    if (!self) throw new Error(`world ${JSON.stringify(world.name)} is a sync curator without a machine_id`);
    report.peer_problems = peerReflectionProblems(world.name, self);
  }
  const groups = new Map(cluster(items).map((c) => [c.pattern, c.items]));
  // enforceCap: false, because the cap bounds artifacts actually staged, not
  // attempts. Spending it while planning would burn slots on patterns that later
  // gate out (a lint or judge refusal), stranding viable ones at over-cap and
  // staging nothing. The cap is enforced below, on successes.
  let cards = opts.cards;
  if (cards === undefined) {
    const live = liveScorecards(world, cfg);
    cards = live.cards;
    report.scorecard_error = live.error;
  }
  const planned = opts.actions ? { actions: opts.actions } : plan(world, cfg, { extraDirs: opts.extraDirs ?? [], cards, items, enforceCap: false });
  const cap = cfg.promotion.per_run_cap;

  const actionable: PlanAction[] = [];
  const escalationByPattern = new Map<string, RunReport["escalations"][number]>();
  for (const action of planned.actions) {
    if (action.action === "below-threshold") report.dropped[action.pattern] = action.count;
    else if (action.action === "promote" || action.action === "refine") actionable.push(action);
    else if (action.action === "escalate" && !escalationByPattern.has(action.pattern)) {
      const escalation = { pattern: action.pattern, reason: action.reason, options: [...ESCALATION_OPTIONS] };
      escalationByPattern.set(action.pattern, escalation);
      report.escalations.push(escalation);
      actionable.push(action);
    }
  }

  if (!opts.apply) {
    // A dry run cannot know which drafts will pass their gates, so it forecasts
    // like the plan: the first `cap` in sorted order would stage, the rest are
    // over the cap. Like the other gates, the staged-refine and refused-refine
    // skips are not forecast.
    const count = opts.maxAttempts && opts.maxAttempts > 0 ? Math.min(cap, opts.maxAttempts) : cap;
    report.staged = actionable.slice(0, count).map((a) => a.pattern);
    for (const a of actionable.slice(count)) {
      report.gated_out[a.pattern] =
        count < cap ? `over the run budget of ${count} pattern(s)` : `over the per-run cap of ${cap}`;
    }
    report.finished = fsx.nowIso();
    return report;
  }

  if (!git.isRepo(target)) {
    if (resolve(target) === resolve(paths.defaultTarget(world.name))) {
      git.ensureRepo(target);
    } else {
      report.error =
        `${target} is not a git repository; point the world's \`target\` at one or clear it to use the built-in learned/ repo`;
      report.finished = fsx.nowIso();
      return report;
    }
  }

  const chat: ChatFn = opts.chat ?? providers.chat;
  const decide: DecideFn = opts.decide ?? providers.decide;
  // Read once per run, not per pattern. Null means the judge runs on a text
  // model, which is also what an unreadable llm.yaml looks like here; the chat
  // path then raises the real config error.
  const judgeEndpoint = providers.systemOneEndpoint("judge", world);
  const defaultRef = git.worldDefaultBranch(world, target);
  const payloads = loadPayloadCorpus(world);
  const ledger = loadLedger(world);
  const ledgerRel = world.layout.ledger.replace(/^\/+|\/+$/g, "");
  // Read once: the map is a property of the world, not of the cluster being
  // drafted, and rebuilding it per pattern would re-read every artifact file.
  const knowledge = context.worldKnowledge(world, items, ledger);
  const cardsByPattern = scorecardByPattern(cards, ledger.entries);
  const attempts = loadAttempts(world);
  let attemptsChanged = false;
  // Read once: a re-route needs every "rehomed" event ever recorded for a
  // pattern, which a per-pattern read would cost once per actionable pattern.
  const proposalEvents = readProposalEvents().events;

  const maxAttempts = opts.maxAttempts && opts.maxAttempts > 0 ? opts.maxAttempts : 0;
  let attempted = 0;
  // Set when the provider says stop (a rate limit). Every pattern after it is
  // reported with the same reason instead of buying one failure each.
  let stopped: string | null = null;
  for (const action of actionable) {
    if (stopped) {
      report.gated_out[action.pattern] = stopped;
      continue;
    }
    const isRefine = action.action === "refine";
    const escalation = action.action === "escalate" ? escalationByPattern.get(action.pattern) : undefined;
    const branch = git.branchName(world.name, action.pattern);
    const stagedRef = `refs/heads/${branch}`;
    if (git.refExists(target, stagedRef)) {
      const baseRef = `refs/heads/${defaultRef}`;
      const operatorCommit = git.git(target, ["log", "--format=%H", "-1", "--grep=^Sil-Request: ", `${baseRef}..${stagedRef}`, "--"]);
      if (operatorCommit) {
        report.gated_out[action.pattern] = `an operator proposal is staged on ${branch} and waits for review`;
        continue;
      }
      const pending = branchEntry(world, target, branch, action.pattern);
      if (pending?.escalation_proposal && !git.isAncestor(target, stagedRef, defaultRef)) {
        if (escalation) escalation.proposal = { pattern: action.pattern, branch, kind: pending.escalation_proposal };
        else report.gated_out[action.pattern] = `an escalation proposal is staged on ${branch} and waits for review`;
        continue;
      }
      if (escalation && !git.isAncestor(target, stagedRef, defaultRef)) {
        report.gated_out[action.pattern] = `another proposal is staged on ${branch} and waits for review`;
        continue;
      }
    }
    if (escalation && (ledger.entries[action.pattern]?.rejected_at_count ?? 0) >= action.count) {
      report.gated_out[action.pattern] = "an escalation at this evidence count was rejected; waiting for new evidence";
      continue;
    }
    const card = cardsByPattern.get(action.pattern) ?? null;
    // Before the cap check on purpose: a skipped refine must not look over-cap.
    // manualRefine skips this gate: a human explicitly asking for a redraft at
    // the same scorecard state must reach the drafter, not read back the last
    // automatic refusal.
    if (!opts.manualRefine && isRefine && card && Object.hasOwn(attempts, action.pattern) && stillRefused(attempts[action.pattern]!, attemptKey(card, ledger.entries[action.pattern] ?? null))) {
      report.gated_out[action.pattern] = "the last refine at this scorecard was gated out; waiting for new feedback";
      continue;
    }
    // A gated promote leaves the watermark where it was, so the next tick
    // redrafts the same evidence. Live, the same patterns failed the same gate
    // every tick, a drafter call each. Two tries per count, then wait for a new
    // reflection.
    const promoteKey = (escalation ? "escalate:" : PROMOTE_PREFIX) + action.pattern;
    const promoteFails = !opts.manualRefine && !isRefine ? promoteFailures(attempts[promoteKey], action.count) : 0;
    if (promoteFails >= PROMOTE_TRIES) {
      report.gated_out[action.pattern] =
        `gated out ${promoteFails} times at ${action.count} reflection(s); waiting for new evidence`;
      continue;
    }
    // The cap bounds successful stages, so it is checked against report.staged,
    // which only a real stage grows. A pattern that gated out above passed its
    // slot to the next candidate rather than wasting it.
    if (report.staged.length >= cap) {
      report.gated_out[action.pattern] = `over the per-run cap of ${cap}`;
      continue;
    }
    // Last gate before the expensive part: a run that drafts every actionable
    // pattern can outlast the slot it was scheduled in, and each attempt costs
    // one or more provider calls.
    if (maxAttempts > 0 && attempted >= maxAttempts) {
      report.gated_out[action.pattern] = `over the run budget of ${maxAttempts} pattern(s)`;
      continue;
    }
    if (opts.deadline !== undefined && Date.now() >= opts.deadline) {
      report.gated_out[action.pattern] = "over the run time budget";
      continue;
    }
    attempted += 1;
    const attempt: { drafted: boolean; transient: boolean; stop?: string } = { drafted: false, transient: false };
    try {
      await stageOne(world, cfg, report, action, groups.get(action.pattern) ?? [], chat, attempt, {
        target,
        defaultRef,
        payloads,
        ledger,
        ledgerRel,
        knowledge,
        cards: cardsByPattern,
        gateRunner: opts.gateRunner,
        decide,
        typedJudge: judgeEndpoint !== null,
        judgeThreshold: judgeEndpoint?.decision_threshold ?? 0.5,
        proposalEvents,
        manualRefine: opts.manualRefine ?? false,
        operatorRequest: opts.operatorRequest,
      });
    } catch (e) {
      // One pattern's failure is not the run's.
      report.gated_out[action.pattern] = `staging failed: ${describe(e)}`;
      attempt.transient = true;
    }
    if (attempt.stop) stopped = attempt.stop;
    // Any stage answers a cached refusal, a promote included.
    if (report.staged.includes(action.pattern)) {
      if (escalation) {
        const entry = ledger.entries[action.pattern];
        if (entry?.escalation_proposal) escalation.proposal = { pattern: action.pattern, branch, kind: entry.escalation_proposal };
      }
      for (const key of [action.pattern, promoteKey]) {
        if (Object.hasOwn(attempts, key)) {
          delete attempts[key];
          attemptsChanged = true;
        }
      }
    } else if (isRefine && card && attempt.drafted && !attempt.transient) {
      attempts[action.pattern] = attemptKey(card, ledger.entries[action.pattern] ?? null);
      attemptsChanged = true;
    } else if (!isRefine && attempt.drafted && !attempt.transient) {
      attempts[promoteKey] = JSON.stringify([action.count, promoteFails + 1]);
      attemptsChanged = true;
    }
  }
  if (attemptsChanged) saveAttempts(world, attempts);

  report.finished = fsx.nowIso();
  return report;
}

interface StageContext {
  target: string;
  defaultRef: string;
  payloads: Record<string, unknown>[];
  ledger: { version: number; entries: Record<string, PromotionEntry> };
  ledgerRel: string;
  knowledge: context.KnowledgeRow[];
  /** The scorecards this run planned from, stamped on each staged row. */
  cards: Map<string, Scorecard>;
  gateRunner?: GateRunner;
  /** Set when the judge runs on a System One endpoint: the gate then asks for
   * a probability per reject rule instead of a JSON verdict. */
  decide: DecideFn;
  typedJudge: boolean;
  judgeThreshold: number;
  /** Every recorded proposal event, read once for the whole run. Used to spot
   * a `rehomed` event when weighing whether to re-route an already-served
   * pattern. */
  proposalEvents: readonly ProposalEvent[];
  /** See `RunOptions.manualRefine`. */
  manualRefine: boolean;
  operatorRequest?: RunOptions["operatorRequest"];
}

/** One field feeds both the budget the drafter is told and the cap the lint
 * checks, so a staging draft and a human-requested revision read the same
 * limit. Exported for `review.revise`, which drafts outside a run. */
/** Caps for one pattern's draft. A live rule keeps the room it already uses, so
 * lowering the cap cannot force it to shed mechanisms in a single redraft. It
 * may shrink under the cap; it may not grow past `max(cap, live size)`. */
export function patternCaps(
  world: World,
  pattern: string,
  cfg: Config,
): { maxRuleChars: number; maxTotalRuleChars: number } {
  const caps = draftCaps(cfg);
  return { ...caps, maxRuleChars: Math.max(caps.maxRuleChars, artifacts.liveRuleChars(world, pattern)) };
}

export function draftCaps(cfg: Config): { maxRuleChars: number; maxTotalRuleChars: number } {
  return {
    maxRuleChars: cfg.promotion.max_rule_chars,
    maxTotalRuleChars: cfg.promotion.max_total_rule_chars,
  };
}

async function stageOne(
  world: World,
  cfg: Config,
  report: RunReport,
  action: { pattern: string; action: string; count: number; reason: string; sources: string[]; feedback: string | null },
  items: Reflection[],
  chat: ChatFn,
  /** `drafted` once a draft came back; `transient` when a provider or staging
   * failure ended it, which says nothing about the draft and is not cached. */
  attempt: { drafted: boolean; transient: boolean; stop?: string },
  ctx: StageContext,
): Promise<void> {
  const pattern = action.pattern;
  let sources = sourcesText(items);
  // The drafter reads what failed and how it was verified; the judge reads the
  // conclusions it checks the artifact against.
  const drafting = draftingTexts(items);
  // Drafting text that is not a reflection, kept apart so the prompt's window
  // and counts stay about reflections.
  const extra: string[] = [];
  const lessons = lessonTexts(items);
  const caps = patternCaps(world, pattern, cfg);
  if (action.feedback) {
    // The misfire reasons travel with the evidence, so the redraft is told what
    // was wrong with the artifact it is replacing.
    extra.push(`Artifact feedback: ${action.feedback}`);
    lessons.push(`Artifact feedback: ${action.feedback}`);
  }
  const escalating = action.action === "escalate";
  if (escalating) extra.push(`Prior redrafts did not resolve recurrence: ${action.reason}. Propose a concrete improvement, not a rewording.`);
  // A scorecard refine of a row with no reflections on disk.
  const ledgerOnly = action.sources.length === 0;

  const branch = git.branchName(world.name, pattern);
  const prior = ctx.ledger.entries[pattern] ?? null;
  // plan() already reports inline rows as done. This is the second lock: a
  // redraft would write a second copy into the target repo.
  if (prior && prior.origin === "inline") {
    report.gated_out[pattern] = "an inline artifact serves this pattern; edit it by hand";
    return;
  }
  const stagedEntry = branchEntry(world, ctx.target, branch, pattern);
  // A retirement owns this branch until a human answers it. Redrafting here has
  // no good outcome: the reset below throws the deletion away, and landing on
  // top writes the artifact back into the commit that removed it. Either way
  // the operator accepts a promotion of the thing they asked to retire.
  if (stagedEntry && stagedEntry.status === "retired") {
    report.gated_out[pattern] = `a retirement is staged on ${branch} and waits for review`;
    return;
  }
  // A refine's scorecard does not move until that branch is answered, so a
  // redraft would only reset the branch a human may be reading, every tick.
  if (action.action === "refine" && stagedEntry && stagedEntry.status === "staged") {
    report.gated_out[pattern] = "a refine is staged and waits for review";
    return;
  }
  const served = servedBy(stagedEntry, prior);
  let forcedType: string | null = served ? served.type : null;
  if (forcedType === "none") {
    // A served_by of "none" has no shape to draft and no file to write. Treated
    // as "not served" rather than a veto: in V1 it was the one state with no way
    // back, and a pattern sat on it for 28 consecutive runs.
    forcedType = null;
  }

  // Whether new evidence may move this already-served pattern to a different
  // real type. Only ever probed from "rule": a human decides every other
  // move, by `rehome`, so a pattern already served by a hook, skill or agent
  // never asks the drafter for routing fields at all (no extra provider cost
  // for a probe that could never fire). Only a `promote` (new reflections
  // past the watermark), never a `refine` and never a ledger-only one (the
  // drafter has no reflections to route from there, only a complaint about
  // the artifact it would replace), and never when a human already chose the
  // type: see `humanSetType`.
  const rerouteEligible =
    forcedType === "rule" &&
    action.action === "promote" &&
    !ledgerOnly &&
    !humanSetType(world, pattern, stagedEntry, prior, ctx.proposalEvents);

  const draftBase = escalating ? git.git(ctx.target, ["rev-parse", ctx.defaultRef]) : null;
  if (draftBase && forcedType === "skill" && prior?.status === "promoted") {
    const problem = skillSplitParentProblem(world, ctx.target, draftBase, pattern);
    if (problem) {
      report.gated_out[pattern] = problem;
      return;
    }
  }
  // `readArtifact` already strips the tag the writer appends, so a refine told
  // to keep the existing wording is not handed a line `lintRule` refuses.
  let existing: string | null = forcedType ? artifacts.readArtifact(world, forcedType, pattern) || null : null;
  if (existing && artifacts.isPlaceholderBody(forcedType!, existing)) {
    // A stub is not a draft to refine. Handed one as `existing`, the prompt
    // flips to "refine" and the drafter keeps the structural keys it was given,
    // so a placeholder's always-fire gate silently becomes the real one.
    existing = null;
  }

  if (ledgerOnly) {
    // With no reflections the complaints are the evidence. Grounding in the live
    // artifact would pass any redraft that kept its old vocabulary.
    const ref = ctx.cards.get(pattern)?.ref ?? null;
    const said = ref ? feedback.complaints(world, cfg, ref, prior?.promoted_at ?? null) : [];
    if (said.length > 0) {
      sources = said.join("\n\n");
      extra.push(...said);
      lessons.push(...said);
    } else if (ctx.manualRefine && action.feedback) {
      // A human-triggered refine with no scorecard complaints is grounded in
      // their own instruction instead: already pushed into extra/lessons
      // above, so only the lint's grounding source needs it here.
      sources = action.feedback;
    } else {
      report.gated_out[pattern] = "no complaint text to ground a refine in";
      return;
    }
  }

  // A forced rule is the one case where the type is known before drafting, so
  // the writability check is free here. On a target with no marker pair that
  // saves a provider call whose answer never changes.
  if (forcedType === "rule") {
    const problem = ruleProblem(world);
    if (problem) {
      report.gated_out[pattern] = `rule target not writable: ${problem}`;
      return;
    }
  }

  // Everything this world knows, in two bounded pieces: this cluster's older
  // lessons compressed into a standing summary, and what the other patterns
  // already say. Both are prompt material; lint and the judge keep reading the
  // full source text.
  const draftOpts: prompts.DraftOptions = {
    ...caps,
    summary: await context.clusterSummary(world, pattern, items, chat),
    knowledge: context.renderKnowledge(ctx.knowledge, pattern),
    workedSections: workedSections(items),
    extra,
  };

  const splitType = escalating && prior?.status === "promoted" && existing && (forcedType === "rule" || forcedType === "skill") ? forcedType : null;
  const messages = prompts.draftMessages(pattern, drafting, existing, forcedType, { ...draftOpts, wantRouteAnswer: rerouteEligible });
  if (splitType) {
    const shape = splitType === "skill"
      ? `exactly two children. For each child: ${prompts.skillShape(`${pattern}-<suffix>`)} Use distinct triggers and self-contained bodies; do not assume the parent's support files are in the child directory.`
      : "two or three children, each carrying one rule bullet";
    messages.push({ role: "user", content: `If this ${splitType} combines distinct, separately evidenced mechanisms, return a JSON object with a split array instead of artifact. Supply ${shape} Each child has a short lowercase slug suffix in suffix and its full text in artifact. Split only if the children serve distinct mechanisms.` });
  }
  let raw: string;
  try {
    raw = await chat(
      "drafter",
      messages,
      { world, jsonMode: true },
    );
  } catch (e) {
    const said = describe(e);
    report.gated_out[pattern] = `draft failed: ${said}`;
    attempt.transient = true;
    // A rate limit is the provider, not this pattern: it will not have cleared
    // by the next pattern in the same run. Live, one 429 turned a 14 pattern
    // tick into 14 instant failures in 36 seconds.
    if (rateLimited(said)) attempt.stop = `draft failed: ${said}`;
    return;
  }
  attempt.drafted = true;
  const split = splitType ? parseSplit(raw, pattern) : null;
  if (split && splitType && prior && existing && draftBase) {
    if (splitType === "skill" && split.length !== 2) throw new Error("a skill split needs exactly two children");
    const rel = artifacts.artifactRel(world, splitType, pattern);
    if (git.git(ctx.target, ["rev-parse", ctx.defaultRef]) !== draftBase) throw new Error("split base changed during drafting");
    const base = draftBase;
    const { found, text } = git.showAtCommit(ctx.target, base, rel);
    const baseLedger = parseLedger(git.showAtCommit(ctx.target, base, ctx.ledgerRel).text);
    const originalParent = baseLedger.entries[pattern];
    if (splitType === "skill") {
      const problem = skillSplitParentProblem(world, ctx.target, base, pattern);
      if (problem) throw new Error(problem);
    }
    const committed = splitType === "rule" ? artifacts.stripRuleTag(artifacts.ruleBulletInText(text, pattern), pattern) : text;
    if (!found || originalParent?.pattern !== pattern || originalParent.status !== "promoted" || originalParent.origin === "inline" || originalParent.external_path || originalParent.artifact_type !== splitType || !servesFile(originalParent, splitType, rel) || committed !== existing) {
      throw new Error(`the split parent is not the committed live ${splitType}`);
    }
    const dirty = git.dirtyPaths(ctx.target, [...artifacts.artifactPrefixes(world), ctx.ledgerRel]);
    if (dirty.length > 0) throw new Error(`repo integrity: uncommitted changes under artifact paths (${dirty.join(", ")})`);
    const reasons: string[] = [];
    for (const child of split) {
      if (Object.hasOwn(baseLedger.entries, child.pattern) || Object.hasOwn(ctx.ledger.entries, child.pattern) || (splitType === "rule" && artifacts.ruleBulletInText(text, child.pattern)) || git.refExists(ctx.target, `refs/heads/${git.branchName(world.name, child.pattern)}`)) {
        throw new Error(`split child already exists: ${child.pattern}`);
      }
      if (splitType === "skill") {
        const problem = skillSplitChildProblem(world, ctx.target, base, child.pattern);
        if (problem) throw new Error(problem);
      }
      const problems = lint(splitType, child.body, child.pattern, sources, draftCaps(cfg));
      if (problems.length) {
        report.gated_out[pattern] = `artifact-lint (${child.pattern}): ${problems.join("; ")}`;
        return;
      }
    }
    if (splitType === "skill" && !distinctSkillDrafts(split.map((child) => child.body))) {
      report.gated_out[pattern] = "split skills must have distinct triggers and bodies";
      return;
    }
    const proposedRules = splitType === "rule" ? splitRulesText(text, pattern, split) : null;
    const blockSize = (rules: string) => artifacts.splitManagedBlock(rules)[1].trim().length;
    if (proposedRules !== null && caps.maxTotalRuleChars > 0 && blockSize(proposedRules) > Math.max(caps.maxTotalRuleChars, blockSize(text))) {
      report.gated_out[pattern] = `rule budget: the split block would hold ${blockSize(proposedRules)} of ${caps.maxTotalRuleChars} chars`;
      return;
    }
    for (const child of split) {
      const why = await judgeArtifact(world, report, pattern, child.pattern, splitType, child.body, lessons, chat, attempt, ctx);
      if (why === null) return;
      reasons.push(why);
    }
    let evaluation;
    try {
      evaluation = await evaluateProposal(world, chat, "split", pattern, existing, split, items,
        ctx.typedJudge ? { decide: ctx.decide, threshold: ctx.judgeThreshold } : undefined);
    }
    catch (e) {
      report.gated_out[pattern] = `proposal evaluation failed: ${describe(e)}`;
      return;
    }
    if (git.git(ctx.target, ["rev-parse", ctx.defaultRef]) !== base) throw new Error("split base changed during evaluation");
    const entry: PromotionEntry = { ...originalParent, status: "staged", promoted_at_count: Math.max(prior.promoted_at_count, action.count), last_updated: fsx.nowIso(), escalation_proposal: "split", proposal_evaluation: evaluation };
    if (proposedRules === null) stageSkillSplit(world, ctx.target, branch, ctx.defaultRef, base, ctx.ledgerRel, entry, split, reasons);
    else stageRuleSplit(ctx.target, branch, ctx.defaultRef, base, ctx.ledgerRel, rel, text, entry, split, reasons, proposedRules);
    ctx.ledger.entries[pattern] = entry;
    report.staged.push(pattern);
    recordProposalEvent(world.name, pattern, "staged");
    return;
  }
  let [body, answer] = prompts.parseDraft(raw, { forcedType, keepRouteAnswer: rerouteEligible });

  let routedType: string;
  let routedReason: string;
  // Set only when new evidence earns this pattern a different real type: the
  // old type, for the branch message and the proposal event below. Upgrade
  // only, never churn: a router result of "rule" (the fallback) or "none"
  // never moves an artifact a prior tick already earned.
  let rerouteFrom: string | null = null;
  // Whether `answer` is what the type was routed from. A forced type without a
  // probe never reads it.
  let routedFromAnswer = forcedType === null;
  if (forcedType !== null) {
    routedType = forcedType;
    routedReason = "already served by this artifact";
    if (rerouteEligible) {
      routedFromAnswer = true;
      const probe = route(answer, sources, ctx.payloads, { gateRunner: ctx.gateRunner });
      if (UPGRADE_TYPES.has(probe.artifact_type) && probe.artifact_type !== forcedType) {
        rerouteFrom = forcedType;
        routedType = probe.artifact_type;
        routedReason = `re-routed from ${forcedType} to ${probe.artifact_type} on new evidence: ${probe.reason}`;
      } else {
        // Keep the probe's answer, or a probe that said no reads the same as one that never ran.
        routedReason = `${routedReason}; re-route probe kept ${forcedType}: ${probe.reason}`;
      }
    }
  } else {
    const result = route(answer, sources, ctx.payloads, { gateRunner: ctx.gateRunner });
    routedType = result.artifact_type;
    routedReason = result.reason;
  }
  // Recorded before any later gate can drop the pattern: the decision is the
  // thing an operator needs to see when every promotion comes out as a rule.
  report.routed[pattern] = {
    drafted: forcedType ?? draftedType(answer),
    type: routedType as ArtifactType,
    reason: routedReason,
    ...(routedFromAnswer ? { signals: routeSignals(answer) } : {}),
  };

  if (routedType === "none") {
    report.gated_out[pattern] = `router: ${routedReason}`;
    return;
  }

  if (routedType === "rule") {
    const problem = ruleProblem(world);
    if (problem) {
      report.gated_out[pattern] = `rule target not writable: ${problem}`;
      return;
    }
  }

  // The router can disagree with the shape the drafter committed to, or (on a
  // re-route) the body above is still in the old type's shape: either way,
  // redraft once in the type that survived, rather than feeding a mismatched
  // body to a lint that can only ever fail.
  if ((forcedType === null && routedType !== draftedType(answer)) || rerouteFrom !== null) {
    try {
      raw = await chat("drafter", prompts.draftMessages(pattern, drafting, null, routedType, draftOpts), {
        world,
        jsonMode: true,
      });
    } catch (e) {
      // Isolate the provider failure again.
      report.gated_out[pattern] =
        `redraft failed after the router selected ${routedType} (${routedReason}): ${describe(e)}`;
      attempt.transient = true;
      return;
    }
    [body] = prompts.parseDraft(raw, { forcedType: routedType });
  }

  // The writer appends the `<!--rule:pattern-->` tag itself, so a draft that
  // carries one says the same thing as a draft that does not. Normalise it away
  // instead of gating: the refine path used to hand the drafter a tagged bullet,
  // the drafter copied the tag, and the lint then refused every redraft. One
  // pattern sat on that loop with 50 reflections behind it.
  if (routedType === "rule" && typeof body === "string") body = artifacts.stripRuleTag(body, pattern);

  let problems = lint(routedType, body, pattern, sources, caps);
  // A draft refused only for length is the one lint failure the drafter can fix
  // from the message alone. Live runs refused hooks at 404 and 417 chars of 400
  // every tick, each a full drafter call thrown away. One retry, told the exact
  // overage, costs one call and usually ends the loop.
  if (problems.length > 0 && problems.every(isCapProblem)) {
    try {
      raw = await chat(
        "drafter",
        [
          ...prompts.draftMessages(pattern, drafting, existing, routedType, draftOpts),
          { role: "assistant", content: raw },
          { role: "user", content: prompts.shortenMessage(problems) },
        ],
        { world, jsonMode: true },
      );
    } catch (e) {
      report.gated_out[pattern] = `artifact-lint: ${problems.join("; ")}; shorten redraft failed: ${describe(e)}`;
      attempt.transient = true;
      return;
    }
    [body] = prompts.parseDraft(raw, { forcedType: routedType });
    if (routedType === "rule" && typeof body === "string") body = artifacts.stripRuleTag(body, pattern);
    const first = problems;
    problems = lint(routedType, body, pattern, sources, caps);
    if (problems.length > 0) problems = [...problems, `after one shorten redraft (first draft: ${first.join("; ")})`];
  }
  if (problems.length > 0) {
    let reason = "artifact-lint: " + problems.join("; ");
    if (forcedType === null || rerouteFrom !== null) reason += `; router: ${routedReason}`;
    report.gated_out[pattern] = reason;
    return;
  }

  // Before the judge on purpose: a rule that cannot be written costs no judge
  // call. The block, not the bullet, is what every session pays for.
  if (routedType === "rule" && typeof body === "string") {
    const over = artifacts.ruleBudgetProblem(world, pattern, body, caps.maxTotalRuleChars);
    if (over) {
      report.gated_out[pattern] = over;
      return;
    }
  }

  // A redraft that reproduces the artifact already in place is not a promotion.
  // Staging it spends a judge call and puts a review item with an empty diff in
  // front of a human. The watermark stays where it is, so the next tick tries
  // again once there is something new to say.
  //
  // Never for a re-route: `existing` is the OLD type's body, so a textual (or
  // structural) match against the NEW type's redraft is not "no change", it is
  // exactly the change this pattern is making. Comparing them at all gated out
  // every re-route whose redraft happened to read the same as the artifact it
  // replaces.
  if (rerouteFrom === null && existing !== null && sameArtifact(body, existing)) {
    report.gated_out[pattern] = "no change: the redraft reproduces the artifact already in place";
    return;
  }

  const dirty = git.dirtyPaths(ctx.target, artifacts.artifactPrefixes(world));
  if (dirty.length > 0) {
    report.gated_out[pattern] =
      `repo integrity: uncommitted changes under a routed artifact path (${dirty.join(", ")}); commit or discard them`;
    return;
  }

  // The quote the router checked is what earned a skill or an agent, and it may
  // come from a section the lesson lines do not carry. Without it the judge
  // reads the artifact as unsupported by its sources.
  const verified = routedType === "skill" ? answer.capability_evidence : routedType === "agent" ? answer.context_evidence : null;
  if (routedFromAnswer && verified) lessons.push(`Evidence quoted verbatim from the sources: ${verified.trim()}`);

  const judgeBody = typeof body === "string" ? body : hookText(body);
  const why = await judgeArtifact(world, report, pattern, pattern, routedType, judgeBody, lessons, chat, attempt, ctx);
  if (why === null) return;

  let evaluation;
  if (escalating) {
    try {
      if (!existing || prior?.status !== "promoted") throw new Error("no live parent to compare");
      evaluation = await evaluateProposal(world, chat, "refine", pattern, existing,
        [{ pattern, body: typeof body === "string" ? body : JSON.stringify(body) }], items,
        ctx.typedJudge ? { decide: ctx.decide, threshold: ctx.judgeThreshold } : undefined);
    } catch (e) {
      report.gated_out[pattern] = `proposal evaluation failed: ${describe(e)}`;
      return;
    }
  }

  const rel = artifacts.artifactRel(world, routedType, pattern);
  // A re-route is always staged for review, never auto-merged: it is a type
  // change a human has not looked at yet, which is exactly what auto_merge
  // exists to skip for everything else. Folding the reroute check in here,
  // rather than only at the final `if (autoMerge)` below, is what keeps the
  // ledger row's own `status` (and the promoted_at/revised_at/revisions that
  // follow from it) consistent with "staged" instead of recording a merge
  // that never happened.
  // A synced curator stages for review only: its target is published to peers,
  // and every change reaching them goes through accept.
  const autoMerge = cfg.promotion.auto_merge && world.llm !== "local" && !syncOn(world) && rerouteFrom === null && !escalating;
  const now = fsx.nowIso();
  // Only an auto-merge promotes here: it lands directly on the default branch
  // with no separate accept, so it is the other single write point (besides
  // review accept) that must decide promoted_at/revised_at/revisions. A
  // staged row is not live yet, so it carries the prior live values forward
  // unchanged; accept decides them for real when the branch is reviewed.
  const wasPromoted = autoMerge && prior?.status === "promoted";
  const promotedAt = autoMerge ? (wasPromoted ? (prior!.promoted_at ?? now) : now) : (prior?.promoted_at ?? null);
  const entry: PromotionEntry = {
    pattern,
    // A ledger-only refine counts nothing new, so the watermark must not drop.
    promoted_at_count: Math.max(action.count, prior?.promoted_at_count ?? 0),
    rejected_at_count: prior ? prior.rejected_at_count : 0,
    status: autoMerge ? "promoted" : "staged",
    artifact_type: routedType as ArtifactType,
    served_by: { type: routedType as ArtifactType, path: rel },
    last_updated: now,
    // Re-promoting a row that is already promoted is a redraft, so the first
    // promotion date stands.
    promoted_at: promotedAt,
    // revised_at tracks the text now live: promoted_at on a first promotion,
    // now on every auto-merged redraft. revisions counts those redrafts.
    revised_at: autoMerge ? (wasPromoted ? now : promotedAt) : (prior?.revised_at ?? null),
    revisions: autoMerge ? (wasPromoted ? (prior!.revisions ?? 0) + 1 : 0) : (prior?.revisions ?? 0),
    judge_reason: why,
    ...(evaluation ? { escalation_proposal: "refine" as const, proposal_evaluation: evaluation } : {}),
    commit: null,
    // The scorecard as the drafter saw it: a refine proposal counts only new
    // complaints past this snapshot, and recurrence waits out a cooldown from it.
    feedback: snapshotOf(ctx.cards.get(pattern)),
    // Carried forward explicitly, never spread: a human's type choice must
    // survive every ordinary redraft of the row it marked, branch row first
    // since a migration in flight (rehome accepted later) has not reached
    // `prior` yet. Never set here; only `rehomeInner` sets it.
    ...(stagedEntry?.type_set_by === "human" || prior?.type_set_by === "human" ? { type_set_by: "human" as const } : {}),
  };

  ctx.operatorRequest?.beforeStage();

  // An ordinary redraft resets its branch onto the default branch, so a staged
  // pattern is always exactly one commit. That is safe because the new commit
  // reproduces everything the old one carried: the artifact and this pattern's
  // ledger row, in the type the branch itself declared.
  //
  // A migration in flight is the exception and lands on top instead. There the
  // branch's commit also DELETED the old type's file, which a reset would
  // silently restore, and the re-home commit a human already looked at would be
  // reachable from nothing but the reflog.
  if (!ctx.operatorRequest && git.refExists(ctx.target, `refs/heads/${branch}`) && !migrating(stagedEntry, prior)) {
    git.git(ctx.target, ["branch", "-q", "-f", branch, ctx.defaultRef]);
  }

  // Type of the artifact the starting tree still carries; a branch mid-migration
  // keeps its own row, every other tree starts from the default branch. Removed
  // below when the routed type differs.
  const oldType = migrating(stagedEntry, prior) ? rowType(stagedEntry) : rowType(prior);

  const verb =
    rerouteFrom !== null ? `re-route ${pattern} from ${rerouteFrom}` : `${action.action === "refine" ? "refine" : "promote"} ${pattern}`;
  const message = `feat(${routedType}): ${verb} (auto, gated)`
    + (ctx.operatorRequest ? `\n\nSil-Request: ${ctx.operatorRequest.id}\nSil-Request-Target: ${ctx.operatorRequest.liveState}\nSil-Request-Kind: refine` : "");
  const stage = ctx.operatorRequest ? git.withNewProposal : git.withScratchWorktree;
  const sha = stage(ctx.target, branch, ctx.defaultRef, (tree) => {
    let removedRel = "";
    if (oldType && oldType !== "none" && oldType !== routedType) {
      removedRel = artifacts.removeArtifact(world, oldType, pattern, tree);
    }
    if (routedType === "rule") artifacts.ensureRulesFile(world, tree);
    artifacts.writeArtifact(world, routedType, pattern, body, tree);
    if (routedType === "rule") {
      // A stray bullet left on disk by an earlier iteration would be committed
      // alongside this one. Writing in a fresh worktree is what prevents it;
      // this is the lock that refuses to stage if it ever happens again.
      const diff = git.git(tree, ["diff", ctx.defaultRef, "--", rel], { check: false });
      const foreign = artifacts.foreignRuleTags(diff, pattern);
      if (foreign.length > 0) throw new Error(`${rel} also changes rule(s) for ${foreign.join(", ")}`);
    }
    const treeLedger = loadLedgerFile(join(tree, ctx.ledgerRel));
    // Only this pattern's row is written. Branches are reviewed independently,
    // so one may never claim another's promotion.
    treeLedger.entries[pattern] = entry;
    saveLedger(join(tree, ctx.ledgerRel), treeLedger);
    git.git(tree, ["add", "--", rel, ctx.ledgerRel, ...(removedRel ? [removedRel] : [])]);
    git.git(tree, ["commit", "-q", "-m", message]);
    return git.git(tree, ["rev-parse", "HEAD"]);
  });

  entry.commit = sha.slice(0, 12);
  // Kept in memory so later patterns in this run see the watermark, and
  // deliberately never written to the live tree: a staged artifact's ledger
  // exists only on its branch. Writing it here would drop an untracked
  // promotions.json claiming a promotion no human accepted, and the next run
  // would read that watermark and skip the pattern forever.
  ctx.ledger.entries[pattern] = entry;
  report.staged.push(pattern);
  recordProposalEvent(world.name, pattern, "staged");
  // Distinct from "staged": "rehomed" is a human decision only (see
  // PROPOSAL_EVENT_KINDS), so an automatic re-route gets its own kind and
  // never blocks this pattern's own future re-routes.
  if (rerouteFrom !== null) recordProposalEvent(world.name, pattern, "rerouted");

  if (autoMerge) autoMergeBranch(world, report, ctx.target, ctx.defaultRef, branch, pattern);
}

async function judgeArtifact(
  world: World, report: RunReport, pattern: string, subject: string, type: string,
  body: string, lessons: string[], chat: ChatFn,
  attempt: { transient: boolean }, ctx: StageContext,
): Promise<string | null> {
  let verdict: [boolean, string];
  try {
    if (ctx.typedJudge) {
      const { state, questions } = prompts.judgeQuestions(subject, type, body, lessons);
      verdict = prompts.verdictFromNouls(await ctx.decide("judge", state, questions, { world }), ctx.judgeThreshold);
    } else {
      verdict = prompts.parseVerdict(await chat("judge", prompts.judgeMessages(subject, type, body, lessons), { world, jsonMode: true }));
    }
  } catch (e) {
    report.gated_out[pattern] = `judge failed: ${describe(e)}`;
    attempt.transient = true;
    return null;
  }
  const [passed, why] = verdict;
  if (!passed) {
    report.gated_out[pattern] = `judge: ${why}`;
    return null;
  }
  return why;
}

/** A lint problem that only says the artifact is too long. Matches the wording
 * of `lintRule`, the nudge lint's text cap and `lintDescriptionCap`. */
export function isCapProblem(problem: string): boolean {
  return / is \d+ chars\b.*; the cap is \d+/.test(problem);
}

function snapshotOf(card: Scorecard | undefined): Scorecard | null {
  return card ? { ...card, snapshot_at: fsx.nowIso() } : null;
}

type Attempts = Record<string, string>;

/** The scorecard fields a refine answers. uses_30d and last_used drift daily and
 * say nothing new about what is wrong, so they would re-open every refused draft. */
function attemptKey(card: Scorecard, prior: PromotionEntry | null): string {
  const delta = card.recurrence_30d === null ? null : Math.max(0, card.recurrence_30d - (prior?.feedback?.recurrence_30d ?? 0));
  return JSON.stringify([card.misfired, card.human_bad, card.helpful, card.human_good, delta]);
}

/** Recurrence is compared, not matched: a reflection aging out of the window
 * lowers it without answering anything, so only growth reopens a refusal. */
function stillRefused(cached: string, current: string): boolean {
  try {
    const was: unknown = JSON.parse(cached);
    const now: unknown = JSON.parse(current);
    if (!Array.isArray(was) || !Array.isArray(now)) return false;
    const sameFeedback = was.slice(0, 4).every((v, i) => v === now[i]);
    return sameFeedback && (now[4] === null ? was[4] === null : typeof was[4] === "number" && Number(now[4]) <= was[4]);
  } catch {
    return false;
  }
}

// Promote backoff rows share the refine-attempts doc. Pattern slugs never hold
// a colon, so the prefix cannot collide with a refine row.
const PROMOTE_PREFIX = "promote:";
export const PROMOTE_TRIES = 2;

/** Whether a provider message says "not now" rather than "this pattern failed".
 *
 * Matched on the message because the provider layer only has a string: a 429
 * from the CLI proxy arrives as `API Error: Request rejected (429)`, and the
 * LiteLLM side as `rate_limit_error` or `quota`. */
export function rateLimited(message: string): boolean {
  return /\b429\b|rate.?limit|too many requests|cooling down|quota|overloaded/i.test(message);
}

/** Gated drafts recorded at exactly this reflection count. Any other count,
 * or a row that does not parse, starts again at zero. */
function promoteFailures(cached: string | undefined, count: number): number {
  if (cached === undefined) return 0;
  try {
    const row: unknown = JSON.parse(cached);
    if (!Array.isArray(row) || row[0] !== count) return 0;
    return Number(row[1]) || 0;
  } catch {
    return 0;
  }
}

function loadAttempts(world: World): Attempts {
  const raw = readDoc("refine_attempts", world.name, "tolerant");
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Attempts = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") out[k] = v;
  return out;
}

function saveAttempts(world: World, attempts: Attempts): void {
  saveDoc("refine_attempts", world.name, attempts);
}

/** Fast-forward the staged branch into the default branch, in the live repo.
 *
 * Opt-in, and never reached for an `llm: local` world: the on-machine judge
 * accepted 3 of 4 adversarial-but-lint-clean drafts, including one advising that
 * unverified incident numbers be published, for which it fabricated a supporting
 * source quote. */
function autoMergeBranch(world: World, report: RunReport, target: string, defaultRef: string, branch: string, pattern: string): void {
  const current = git.currentBranch(target);
  if (current !== defaultRef) {
    report.gated_out[pattern] =
      `staged on ${branch}; auto-merge needs ${defaultRef} checked out, and the target is on ${current || "an unknown branch"}`;
    return;
  }
  try {
    git.fastForward(target, defaultRef, branch, !syncOn(world));
  } catch (e) {
    if (!(e instanceof GitError)) throw e;
    report.gated_out[pattern] = `staged on ${branch}; auto-merge failed: ${e.message}`;
    return;
  }
  report.merged.push(pattern);
}

/** Whether a rule write would refuse, checked read-only against the live target.
 *
 * Read-only is the point: running the writer to find out would mutate the
 * operator's file before the scratch worktree exists. A missing file in the
 * built-in learned/ repo is not a problem, because the write creates it inside
 * the worktree; a missing file anywhere else is, because the marker pair is how
 * a repo opts in. */
function ruleProblem(world: World): string | null {
  try {
    const rules = join(targetRoot(world), world.layout.rules_file.replace(/^\/+|\/+$/g, ""));
    if (!existsSync(rules)) {
      if (artifacts.ownsRulesFile(world)) return null;
      return `${rules} does not exist; add it with a ${artifacts.RULE_START} / ${artifacts.RULE_END} marker pair to opt this repo into rule writes`;
    }
    return artifacts.rulesProblem(world);
  } catch (e) {
    // A broken pre-check gates, never crashes.
    return `could not check writability: ${describe(e)}`;
  }
}

/** Whether a drafted body says exactly what the stored artifact already says.
 *
 * Whitespace-insensitive, and key-order-insensitive for a hook, because neither
 * changes what the artifact does. Anything beyond that counts as a change and
 * goes to the judge: this gate exists to stop identical redrafts, not to decide
 * whether two different wordings mean the same thing. */
export function sameArtifact(body: unknown, existing: string): boolean {
  const flat = (text: string): string => text.replace(/\s+/g, " ").trim();
  if (body !== null && typeof body === "object" && !Array.isArray(body)) {
    let stored: unknown;
    try {
      stored = JSON.parse(existing);
    } catch {
      return false;
    }
    return canonical(body) === canonical(stored);
  }
  return flat(String(body)) === flat(existing);
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as object).sort()) out[k] = (v as Record<string, unknown>)[k];
      return out;
    }
    return v;
  });
}

function hookText(body: unknown): string {
  if (body !== null && typeof body === "object" && !Array.isArray(body)) {
    return String((body as Record<string, unknown>)["text"] ?? "");
  }
  return String(body);
}
