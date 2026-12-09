// Deterministic clustering and planning core of the loop.
//
// Reflections are grouped by their alias-resolved `Pattern:` slug. A pattern
// seen `threshold` times past its watermark is promotable; everything else is
// reported rather than silently capped, so a run's output always accounts for
// every pattern.
//
// New in V2: the plan reads artifact scorecards, so a promoted artifact whose
// misfires outnumber its helpful votes comes back as `refine`, and one nobody
// has used comes back as `retire-candidate`. Both are proposals. `run()`
// executes the first and never the second.

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  type Config,
  fsx,
  type Ledger,
  ledgerPath,
  servedType,
  syncOn,
  type PlanAction,
  type PlanActionKind,
  type PlanReport,
  paths,
  type PromotionEntry,
  type Reflection,
  type Scorecard,
  targetRoot,
  ValidationError,
  type World,
} from "@sil/core";
import * as feedback from "@sil/feedback";
import { readRecords } from "@sil/statedb";
import { evidenceDirs, type ExtraDir, listReflectionHeads, listReflectionHeadsStrict, listReflections, listReflectionsStrict, loadAliases, loadAliasesStrict, loadLedger as loadLedgerFile, parseLedger, type ReflectionHead } from "@sil/store";
import * as artifacts from "./artifacts.ts";
import * as git from "./git.ts";

export interface PlanOptions {
  extraDirs?: string[];
  cards?: Scorecard[];
  items?: Reflection[];
  /** When false, no action is rewritten to `over-cap`: actionable patterns keep
   * their true kind. `run()` sets this, because the per-run cap bounds artifacts
   * actually staged, not planned attempts, so a pattern that later gates out must
   * not spend a slot and strand a viable one. Default true, so the plan and
   * dry-run forecast still show over-cap. */
  enforceCap?: boolean;
  /** Injectable clock for `redraftPolicy`'s low-traffic stall check and for the
   * live scorecards this function computes when `cards` is not supplied. Tests
   * only; production leaves it at the real clock. Passing `cards` directly
   * bypasses this for the scorecard computation, since nothing is computed. */
  now?: Date;
}

export interface Cluster {
  pattern: string;
  items: Reflection[];
}

/** This world's reflections with operator-approved aliases already applied.
 *
 * World filtering happened in the store; alias resolution happens here, because
 * the alias map is a property of the world's own knowledge and one hop only.
 * On the world's sync curator every peer's reflections are read too. */
/** As reflections(), for a value shown as complete (review sources, artifact
 * counts): an unreadable reflection or aliases file raises StateReadError.
 * The world filter runs before the alias map, as in reflections(). */
export function reflectionsStrict(world: World, extraDirs: ExtraDir[] = []): Reflection[] {
  const aliases = loadAliasesStrict(world.name);
  return listReflectionsStrict(world.name, evidenceDirs(world, extraDirs)).map((r) => {
    const canonical = Object.hasOwn(aliases, r.pattern) ? aliases[r.pattern]! : r.pattern;
    return canonical === r.pattern ? r : { ...r, pattern: canonical };
  });
}

export function reflections(world: World, extraDirs: ExtraDir[] = []): Reflection[] {
  const aliases = loadAliases(world.name);
  return listReflections(world.name, evidenceDirs(world, extraDirs)).map((r) => {
    const canonical = Object.hasOwn(aliases, r.pattern) ? aliases[r.pattern]! : r.pattern;
    return canonical === r.pattern ? r : { ...r, pattern: canonical };
  });
}

/** As reflectionsStrict(), without bodies and lessons, served from the index. */
export function reflectionHeadsStrict(world: World, extraDirs: ExtraDir[] = []): ReflectionHead[] {
  const aliases = loadAliasesStrict(world.name);
  return listReflectionHeadsStrict(world.name, evidenceDirs(world, extraDirs)).map((r) => {
    const canonical = Object.hasOwn(aliases, r.pattern) ? aliases[r.pattern]! : r.pattern;
    return canonical === r.pattern ? r : { ...r, pattern: canonical };
  });
}

/** As reflections(), without bodies and lessons, served from the index. */
export function reflectionHeads(world: World, extraDirs: ExtraDir[] = []): ReflectionHead[] {
  const aliases = loadAliases(world.name);
  return listReflectionHeads(world.name, evidenceDirs(world, extraDirs)).map((r) => {
    const canonical = Object.hasOwn(aliases, r.pattern) ? aliases[r.pattern]! : r.pattern;
    return canonical === r.pattern ? r : { ...r, pattern: canonical };
  });
}

/** pattern -> its reflections, oldest first, sorted by pattern.
 *
 * Oldest first because the drafter's source window is filled from the newest
 * end; handing it a list in the other order drops the lessons that correct the
 * discipline rather than the ones it started from. */
export function cluster(items: Reflection[]): Cluster[] {
  const groups = new Map<string, Reflection[]>();
  for (const item of items) {
    const bucket = groups.get(item.pattern);
    if (bucket) bucket.push(item);
    else groups.set(item.pattern, [item]);
  }
  const out: Cluster[] = [];
  for (const pattern of [...groups.keys()].sort()) {
    const group = groups.get(pattern)!;
    // `created` (date-only) stays the primary key. Same-day ties break on
    // `created_at` (write time), oldest first; an id starts with the pattern
    // name, so using it as the tiebreak sorted same-day reflections
    // reverse-alphabetically by pattern, not by when they were written, and
    // could drop the genuinely newest lesson from the drafter's window.
    group.sort((a, b) => {
      if (a.created !== b.created) return a.created < b.created ? -1 : 1;
      const aAt = a.created_at;
      const bAt = b.created_at;
      if (aAt !== bAt) {
        if (aAt === null) return -1;
        if (bAt === null) return 1;
        return aAt < bAt ? -1 : 1;
      }
      return a.id < b.id ? -1 : 1;
    });
    out.push({ pattern, items: group });
  }
  return out;
}

/** The reusable lesson of each reflection, or its whole body when it has none.
 * What the judge reads: the conclusions, which is what it checks an artifact
 * against. */
export function lessonTexts(items: Reflection[]): string[] {
  return items.map((r) => (r.lesson || r.body || "").trim());
}

// Sections the drafter does not read. "Not verified" lists the claims the
// critic refused to stand behind, and nothing in it may buy a skill or an agent.
// "What worked" stays in: the router accepts a quote from it, and it is where a
// reflection names the commands of a procedure, so a drafter that cannot see it
// cannot quote the evidence a skill needs.
const DRAFTING_SKIPPED = ["## Not verified"] as const;
const EVIDENCE_SKIPPED = ["## Not verified"] as const;
const WORKED_HEADING = "## What worked";

/** `body` with the named sections cut out, heading to next heading. */
export function withoutSections(body: string, headings: readonly string[]): string {
  let out = body;
  for (const heading of headings) {
    const at = out.startsWith(heading) ? 0 : out.indexOf(`\n${heading}`);
    if (at === -1) continue;
    const next = out.indexOf("\n## ", at + heading.length);
    out = next === -1 ? out.slice(0, at) : out.slice(0, at) + out.slice(next);
  }
  return out.trim();
}

/** What the drafter reads for each reflection: what worked, what failed, the
 * lesson and how it was verified. Everything the router may accept a quote
 * from, so a drafter is never asked for evidence it was not shown.
 *
 * Not the lesson line alone. The critic writes `lesson` as one imperative
 * under 300 characters, which fits one rule bullet at the default cap; handed only that,
 * the drafter never had grounds to propose a skill or an agent. Measured on
 * five real clusters: lesson-only input yielded hook or rule every time, while
 * the body took a 56-reflection pattern to a skill the router accepted. */
export function draftingTexts(items: Reflection[]): string[] {
  return items.map((r) => (r.body ? withoutSections(r.body, DRAFTING_SKIPPED) : r.lesson || "").trim());
}

/** The "What worked" section of each reflection, heading cut off, "" when it
 * has none. Same order as `draftingTexts`, so the prompt can pick the ones it
 * does not quote in full. */
export function workedSections(items: Reflection[]): string[] {
  return items.map((r) => {
    const body = r.body || "";
    const head = body.startsWith(WORKED_HEADING) ? 0 : body.indexOf(`\n${WORKED_HEADING}`);
    if (head === -1) return "";
    const start = body.indexOf("\n", head + 1);
    if (start === -1) return "";
    const next = body.indexOf("\n## ", start);
    return (next === -1 ? body.slice(start) : body.slice(start, next)).trim();
  });
}

/** Every source reflection, for the grounding lint and the router's quote
 * check. Deliberately not the prompt's bounded view: an artifact must be
 * grounded in all of its sources, not only the ones that fitted in the
 * drafting context. "Not verified" is cut so a quote from it is never
 * verbatim in a source. */
export function sourcesText(items: Reflection[]): string {
  return items.map((r) => withoutSections(r.body || "", EVIDENCE_SKIPPED)).join("\n\n");
}

export function loadLedger(world: World): Ledger {
  return loadLedgerFile(ledgerPath(world));
}

/** How many recorded samples the corpus takes, counted from the newest end. */
export const MAX_SAMPLED_PAYLOADS = 2000;

/** Recorded hook payloads the router executes a proposed gate against: the
 * checked-in fixtures, plus the samples the hook recorded for this world.
 *
 * The samples are there because the fixtures are synthetic. A gate on a real
 * command (`--no-verify`, `pkill`, `sed -i`) matches no fixture, so the router
 * reports "matched nothing" and downgrades the hook to a rule; measured today
 * that was 6 of the 8 hooks the drafter proposed. Only what a session actually
 * ran can test the claim that a discipline is mechanically detectable.
 *
 * The plugin's own corpus is always included: payloads are recorded shapes of
 * Claude Code's own events, a property of the agent and not of whichever repo is
 * being written into. Requiring every world to record its own made `hook`
 * unreachable in all but one of them, and every hook-worthy pattern silently
 * downgraded to `rule`.
 *
 * A world's target repo may add to it. A payload that exists but does not parse
 * is loud: throwing out of a bare map named no file and took down a scheduled
 * run that had nothing else wrong with it. The samples are the one exception:
 * a tolerant loop-state read returns the rows it has (a bad line sits in the
 * quarantine, a failed read is logged once), so they never take down a run. */
export function loadPayloadCorpus(world?: World | null): Record<string, unknown>[] {
  const roots = [paths.pluginRoot()];
  if (world) roots.push(targetRoot(world));
  const out: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const root of roots) {
    const dir = join(root, "tests", "fixtures", "hook-payloads");
    if (seen.has(dir)) continue;
    try {
      if (!statSync(dir).isDirectory()) continue;
    } catch {
      continue;
    }
    seen.add(dir);
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
      const path = join(dir, name);
      let parsed: unknown;
      try {
        parsed = JSON.parse(fsx.readText(path));
      } catch (e) {
        throw new ValidationError(`unreadable hook payload ${path}: ${(e as Error).message}`);
      }
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new ValidationError(`unreadable hook payload ${path}: not a JSON object`);
      }
      out.push(parsed as Record<string, unknown>);
    }
  }

  if (world) {
    // Deduped by shape: a thousand `git status` calls say the same thing about
    // a gate, and a corpus of them would make any gate look like a broadcast.
    const shapes = new Set<string>();
    for (const record of readRecords("payload_samples", "tolerant", world.name).records.slice(-MAX_SAMPLED_PAYLOADS)) {
      if (typeof record["tool_name"] !== "string") continue;
      const shape = JSON.stringify({ tool_name: record["tool_name"], tool_input: record["tool_input"] });
      if (shapes.has(shape)) continue;
      shapes.add(shape);
      out.push(record);
    }
  }
  return out;
}

/** Artifact scorecards, computed live every call, or none when the feedback
 * half is not installed. The planner decides from these, so it never acts on
 * a scorecards.json cache that a reflection or promotion made stale.
 *
 * `now` is injectable so a caller pinning the plan's clock (tests) pins the
 * staleness and rate windows underneath it too, not just `redraftPolicy`. */
export function scorecards(world: World, cfg: Config, opts: { now?: Date } = {}): Scorecard[] {
  return liveScorecards(world, cfg, opts).cards;
}

/** As scorecards(), with the reason when there are none because the build
 * failed, so a run can record it rather than read it as no signal. */
export function liveScorecards(world: World, cfg: Config, opts: { now?: Date } = {}): { cards: Scorecard[]; error: string | null } {
  try {
    return { cards: [...feedback.scorecards(world, cfg, opts)], error: null };
  } catch (err) {
    // A missing scorecard is no proposal, not a crash.
    return { cards: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/** One card per pattern. When the ledger records the pattern's artifact type,
 * the card of that type wins: a worldless nudge fire can give any world a
 * `hook:<name>` row, and it must not shadow the promoted skill's card. */
export function scorecardByPattern(cards: Scorecard[], entries: Readonly<Record<string, PromotionEntry>> = {}): Map<string, Scorecard> {
  const out = new Map<string, Scorecard>();
  for (const card of cards) {
    const name = card.name || (card.ref ? card.ref.split(":").slice(-1)[0]! : "");
    // A none: card describes no artifact, so it can never ground a proposal.
    if (!name || card.ref.startsWith("none:")) continue;
    const entry = Object.hasOwn(entries, name) ? entries[name] : undefined;
    const type = entry ? servedType(entry) : "none";
    if (type !== "none" && card.ref === `${type}:${name}`) out.set(name, card);
    else if (!out.has(name)) out.set(name, card);
  }
  return out;
}

/** This pattern's ledger entry as committed on `branch`, or null.
 *
 * null means "cannot tell": no such ref, or a ledger git or json refuses. Every
 * caller treats that as "do the work". Reading an unreadable file as "already
 * done" would strand a pattern behind one corrupt commit forever.
 *
 * Here rather than in run.ts because `plan()` needs it too and run.ts imports
 * this file. A re-home lives only on its branch until accept, so the live ledger
 * cannot answer any question about what is staged. */
export function branchEntry(world: World, repo: string, branch: string, pattern: string): PromotionEntry | null {
  if (!git.refExists(repo, `refs/heads/${branch}`)) return null;
  const { found, text } = git.show(repo, branch, world.layout.ledger.replace(/^\/+|\/+$/g, ""));
  if (!found) return null;
  try {
    return parseLedger(text, branch).entries[pattern] ?? null;
  } catch {
    // A malformed ledger is an unknown ledger.
    return null;
  }
}

/** Patterns whose staged branch still holds only the re-home stub.
 *
 * `rehome` writes a placeholder body, flips `served_by` and sets the row back to
 * `staged`, all on the branch and none of it in the live ledger. It moves no
 * watermark either, so with no new reflections the pattern read as `done`,
 * `run()` never drafted the real artifact, and the artifact the operator
 * re-homed away kept serving behind a stub nobody may accept.
 *
 * One branch listing per plan, the same one the review queue uses. Asking git
 * per pattern would cost two subprocesses for every row in the ledger. */
function placeholderPatterns(world: World): Set<string> {
  const out = new Set<string>();
  const repo = targetRoot(world);
  if (!git.isRepo(repo)) return out;
  const prefix = `${git.branchName(world.name, "")}`;
  // Sync off keeps the legacy reading: an unborn repo or a missing default
  // branch fails the listing, and that is no placeholders. Synced, it throws.
  const listing = git.git(
    repo,
    ["branch", "--list", `${prefix}*`, "--no-merged", git.worldDefaultBranch(world, repo), "--format=%(refname:short)"],
    { check: syncOn(world) },
  );
  for (const line of listing.split("\n")) {
    const branch = line.trim();
    if (!branch.startsWith(prefix)) continue;
    const pattern = branch.slice(prefix.length);
    const staged = branchEntry(world, repo, branch, pattern);
    if (!staged || staged.status !== "staged") continue;
    const ref = staged.served_by;
    if (!ref || !ref.path || ref.type === "none") continue;
    const { found, text } = git.show(repo, branch, ref.path);
    if (!found) continue;
    const body = ref.type === "rule" ? artifacts.stripRuleTag(artifacts.ruleBulletInText(text, pattern), pattern) : text;
    if (artifacts.isPlaceholderBody(ref.type, body)) out.add(pattern);
  }
  return out;
}

/** The evidence level this pattern has to beat to be proposed again.
 *
 * The higher of the two marks. Promotion and rejection cost the same: a refused
 * proposal needs `threshold` new reflections before it comes back, exactly as a
 * promoted one does. Reading only the promotion mark is what made rejecting a
 * treadmill in V1: three artifacts refused at 13:00 were re-staged
 * byte-identical by 15:05. */
export function watermark(ledger: Ledger, pattern: string): number {
  const entry = ledger.entries[pattern];
  if (!entry) return 0;
  return Math.max(entry.promoted_at_count, entry.rejected_at_count);
}

/** Days since an ISO timestamp, against `now`. */
function daysSince(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / 86_400_000;
}

/** For an already-promoted pattern that would otherwise redraft on new
 * evidence: whether its live text has been seen by too few sessions to trust
 * a rate yet (`observing`), or has used up its redraft budget while still
 * recurring nearly as often as before promotion (`escalate`). Null means
 * redraft as today.
 *
 * Observing holds new drafts back. Escalation may stage a candidate for review.
 *
 * `now` is injectable for tests; production leaves it at the real clock. */
export function redraftPolicy(
  entry: PromotionEntry,
  card: Scorecard | undefined,
  cfg: Config,
  now: Date = new Date(),
): { action: "observing" | "escalate"; reason: string } | null {
  const minSessions = cfg.promotion.observe_min_sessions;
  const sinceRevision = card?.rate_since_revision ?? null;
  const sinceRevisionSessions = sinceRevision?.sessions ?? 0;
  if (sinceRevisionSessions < minSessions) {
    // Low-traffic patterns never fill the session window on their own: past
    // observe_max_days since the live text last changed, keep waiting no
    // longer and fall through to a normal redraft instead.
    // No date at all (a V1 row never repaired) gives no age to wait out, so it
    // redrafts as before rather than observing forever.
    const anchor = entry.revised_at ?? entry.promoted_at;
    const stalled = anchor === null || daysSince(anchor, now) > cfg.promotion.observe_max_days;
    if (!stalled) {
      return { action: "observing", reason: `current version seen in ${sinceRevisionSessions}/${minSessions} reflected sessions` };
    }
    return null;
  }
  const sincePromotion = card?.rate_since_promotion ?? null;
  const revisionRate = sinceRevision!.rate;
  const promotionRate = sincePromotion?.rate ?? null;
  const promotionHits = sincePromotion?.hits ?? 0;
  const revisionHits = sinceRevision!.hits;
  // Escalate only on real recurrence in both windows: 0 >= ratio * 0, or
  // 0 >= 0 * rate with escalate_ratio 0, would escalate a pattern that stopped.
  if (
    entry.revisions >= cfg.promotion.max_rewords &&
    revisionRate !== null &&
    promotionRate !== null &&
    promotionRate > 0 &&
    promotionHits > 0 &&
    revisionHits > 0 &&
    revisionRate >= cfg.promotion.escalate_ratio * promotionRate
  ) {
    const pct = (n: number): string => `${Math.round(n * 100)}%`;
    return {
      action: "escalate",
      reason:
        `revised ${entry.revisions} time(s) and still recurring in ${pct(revisionRate)} of reflected sessions, ` +
        `against ${pct(promotionRate)} since the UTC start of the promotion day; change the artifact type or split the pattern`,
    };
  }
  return null;
}

/** Why an inline row plans as `done`. Inline artifacts are edited by hand, so
 * a scorecard proposal is reported here and never executed. */
function inlineReason(entry: PromotionEntry, card: Scorecard | undefined): string {
  const where = entry.external_path ?? entry.served_by?.path ?? "?";
  const proposal =
    card && (card.proposal === "refine" || card.proposal === "retire-candidate")
      ? `; scorecard proposes ${card.proposal} (${card.reason || "no reason"}), edit it by hand`
      : "";
  return `inline artifact at ${where}${proposal}`;
}

/** What this world would do next, deterministic: clustered patterns sorted by
 * pattern, then ledger-only scorecard proposals sorted by pattern.
 *
 * Actions:
 *   promote          new evidence past the watermark, inside the per-run cap
 *   refine           a promoted artifact its scorecard says is misfiring
 *   observing        promoted, new evidence, too few sessions on the live text yet
 *   escalate         promoted, redraft budget spent, still recurring almost as often
 *   over-cap         actionable, but the per-run budget is spent
 *   below-threshold  not enough evidence yet, and never promoted
 *   done             in the ledger, no new evidence since its watermark, or an
 *                    inline artifact, which is edited by hand
 *   retire-candidate promoted and never served, or measured recurring at least
 *                    as often as before past the retire window; surfaced for
 *                    a human, never executed */
export function plan(world: World, cfg: Config, opts: PlanOptions = {}): PlanReport {
  const threshold = cfg.promotion.threshold;
  const cap = cfg.promotion.per_run_cap;
  const ledger = loadLedger(world);
  const groups = cluster(opts.items ?? reflections(world, opts.extraDirs ?? []));
  const byPattern = scorecardByPattern(opts.cards ?? scorecards(world, cfg, { now: opts.now }), ledger.entries);
  const placeholders = placeholderPatterns(world);

  const actions: PlanAction[] = [];
  for (const { pattern, items } of groups) {
    const count = items.length;
    const mark = watermark(ledger, pattern);
    const entry = ledger.entries[pattern];
    const card = byPattern.get(pattern);
    const sources = items.map((r) => r.id);
    if (entry?.status === "retired" && entry.proposal_evaluation?.kind === "split") {
      actions.push({ pattern, count, watermark: mark, action: "done", sources, reason: `replaced by ${entry.proposal_evaluation.children.join(", ")}`, feedback: null });
      continue;
    }
    if (entry && entry.origin === "inline") {
      actions.push({ pattern, count, watermark: mark, action: "done", sources, reason: inlineReason(entry, card), feedback: null });
      continue;
    }
    // A skill-patch is a diff for another repo's pull request; nothing here
    // may redraft or retire it.
    if (entry && entry.artifact_type === "skill-patch") {
      actions.push({ pattern, count, watermark: mark, action: "done", sources, reason: "skill-patch: merged or refused through its own pull request", feedback: null });
      continue;
    }

    let action: PlanActionKind = "below-threshold";
    let reason = "";
    let feedback: string | null = null;
    // A staged re-home stub comes first. It is the human's answer to an
    // escalate or a refine, and only a draft can make it acceptable.
    if (placeholders.has(pattern)) {
      action = "promote";
      reason = "a re-homed placeholder is staged with no real draft yet";
    } else if (count - mark >= threshold) {
      const redraft = entry && entry.status === "promoted" ? redraftPolicy(entry, card, cfg, opts.now) : null;
      if (redraft) {
        action = redraft.action;
        reason = redraft.reason;
        // Observing still hears a scorecard complaint: it is holding new
        // evidence back, not clearing an existing one, so a refine proposal
        // must not go dark while it waits.
        if (redraft.action === "observing" && card && card.proposal === "refine") {
          const refineReason = card.reason || "scorecard proposes a refine";
          reason = `${redraft.reason}; ${refineReason}`;
          feedback = refineReason;
        }
      } else {
        action = "promote";
        reason = `${count - mark} new reflection(s) past the watermark ${mark}`;
        // New evidence wins the action, but the redraft still hears the complaint.
        if (entry && entry.status === "promoted" && card && card.proposal === "refine") {
          feedback = card.reason || "scorecard proposes a refine";
        }
      }
    } else if (entry && entry.status === "promoted" && card) {
      if (card.proposal === "refine") {
        action = "refine";
        reason = card.reason || "scorecard proposes a refine";
        feedback = reason;
      } else if (card.proposal === "retire-candidate") {
        action = "retire-candidate";
        reason = card.reason || "scorecard proposes retirement";
      } else {
        action = "done";
        reason = `watermark ${mark}, ${count} reflection(s)`;
      }
    } else if (entry) {
      action = "done";
      reason = `watermark ${mark}, ${count} reflection(s)`;
    } else {
      reason = `${count} reflection(s); the threshold is ${threshold}`;
    }

    actions.push({ pattern, count, watermark: mark, action, sources, reason, feedback });
  }

  // Promoted rows with no reflections (V1 migrated none) reach refine only here,
  // after the clusters so new evidence takes the cap first.
  const clustered = new Set(groups.map((g) => g.pattern));
  for (const pattern of Object.keys(ledger.entries).sort()) {
    const entry = ledger.entries[pattern]!;
    if (clustered.has(pattern) || entry.status !== "promoted" || entry.artifact_type === "skill-patch") continue;
    const card = byPattern.get(pattern);
    // Always reported, with or without a card, so an inline row never goes dark.
    if (entry.origin === "inline") {
      actions.push({ pattern, count: entry.promoted_at_count, watermark: watermark(ledger, pattern), action: "done", sources: [], reason: inlineReason(entry, card), feedback: null });
      continue;
    }
    if (!card) continue;
    const mark = watermark(ledger, pattern);
    if (card.proposal === "refine") {
      const reason = card.reason || "scorecard proposes a refine";
      actions.push({ pattern, count: entry.promoted_at_count, watermark: mark, action: "refine", sources: [], reason, feedback: reason });
    } else if (card.proposal === "retire-candidate") {
      const reason = card.reason || "scorecard proposes retirement";
      actions.push({ pattern, count: entry.promoted_at_count, watermark: mark, action: "retire-candidate", sources: [], reason, feedback: null });
    }
  }

  // Only actionable work spends the budget, in the order above, so the
  // forecast is reproducible. `retire-candidate` is informational and costs
  // nothing. This is a prediction: `run()` re-enforces the cap on real successes,
  // so it disables this pass (`enforceCap: false`) and never strands a pattern
  // behind another that will gate out.
  if (opts.enforceCap ?? true) {
    let budget = cap;
    for (const item of actions) {
      if (item.action === "promote" || item.action === "refine" || item.action === "escalate") {
        if (budget > 0) budget -= 1;
        else {
          item.action = "over-cap";
          item.reason = `over the per-run cap of ${cap}`;
        }
      }
    }
  }

  return { world: world.name, threshold, actions };
}
