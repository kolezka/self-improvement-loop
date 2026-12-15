// The review and accept path: what a human sees, and what accepting it does.
//
// Everything here works on the world's target repo. Two rules shape the module:
//
// * Accept is bound to a digest of exactly what was rendered. The branch, its
//   commit, the base and its commit all go into `reviewed_state`; if any of them
//   moved since the preview, accept refuses rather than merging something nobody
//   read.
// * A branch may only carry its own artifact and the ledger, and the ledger row
//   it changes is only its own. V1 published two unrelated commits inside a
//   skill's pull request because the guard judged commit counts rather than
//   paths.

import { lstatSync, mkdirSync, readdirSync, readlinkSync, realpathSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import {
  type ArtifactType,
  type Config,
  declaredType,
  fsx,
  GitError,
  isSlug,
  type Ledger,
  LockHeld,
  paths,
  type PromotionEntry,
  requireCurator,
  type ReviewDetail,
  type ReviewDiff,
  type ReviewItem,
  ReviewError,
  redactRemote,
  type RouterRow,
  ruleTag,
  StateReadError,
  syncOn,
  targetRoot,
  type World,
  worldClaudeConfigDir,
  worldSkillsLinkDir,
} from "@sil/core";
import { isWithin } from "@sil/core/layout";
import { artifacts, branchName, git, loadLedger, readLiveBody, reflectionHeads, reflectionHeadsStrict, scorecardByPattern } from "@sil/curriculum";
import { loadLedger as loadLedgerFile, parseLedger, recordProposalEvent, saveLedger } from "@sil/store";
import * as feedback from "@sil/feedback";
import { Lock } from "@sil/core/worker-lock";
import { publish, type PublishResult, type RemoteOps, setRemoteOps } from "./remote.ts";
import { readRecord, SKILL_PATCH, type SkillPatchView, validatePatch } from "./skill-patch.ts";
import {
  artifactBody,
  branchEntry,
  DIGEST_PREFIX,
  entryType,
  foreignChanges,
  ledgerRel,
  type Snapshot,
  snapshot,
} from "./snapshot.ts";

import { publishSplitChildren, reviewedSplit } from "./split.ts";

export { DIGEST_PREFIX, type Snapshot, snapshot };
export { revise, type ReviseOptions, type ReviseResult } from "./revise.ts";
export { refine, type RefineOptions, type RefineResult } from "./refine.ts";
export { executeOperatorRequest, StaleOperatorRequest } from "./requests.ts";
export {
  applyRepair,
  computeRepair,
  ledgerHistory,
  repairPromotedAt,
  type LedgerSnapshot,
  type RepairedRow,
  type RepairOptions,
  type RepairResult,
} from "./repair.ts";
export { type RemoteOps, setRemoteOps };
export {
  applyProblem,
  diffShapeProblem,
  MAX_SKILL_PATCH_DIFF_BYTES,
  stageSkillPatch,
  type StageSkillPatchOptions,
  type StageSkillPatchResult,
  type SkillPatchView,
  targetPathProblem,
  unifiedDiff,
} from "./skill-patch.ts";

/** A loop artifact the default branch serves. Delete refuses it; retire is the way out. */
function isLiveLoop(entry: PromotionEntry | null | undefined): boolean {
  return Boolean(entry && entry.status === "promoted" && entry.origin !== "inline");
}

/** A deleted row is a tombstone. Only new evidence brings the pattern back. */
function refuseDeleted(entry: PromotionEntry | null | undefined, pattern: string, action: string): void {
  if (entry && entry.status === "deleted") throw new ReviewError(`${JSON.stringify(pattern)} is deleted; nothing to ${action}`);
}

/** Inline artifacts are edited by hand; review actions never touch them. */
export function refuseInline(entry: PromotionEntry | null | undefined, pattern: string, action: string, next = ""): void {
  if (entry && entry.origin === "inline") {
    const where = entry.external_path ?? entry.served_by?.path ?? "?";
    throw new ReviewError(`${JSON.stringify(pattern)} is an inline artifact at ${where}; ${action} it by editing that file${next}`);
  }
}

/** A skill-patch only exists as a pull request in another repo; re-homing or
 * retiring it here would change nothing that agents load. */
function refusePatch(entry: PromotionEntry | null | undefined, pattern: string, action: string): void {
  if (entry && entryType(entry) === SKILL_PATCH) {
    throw new ReviewError(`${JSON.stringify(pattern)} is a skill-patch; reject it, or change the skill through its own repo, instead of trying to ${action} it`);
  }
}

// --- injectable seams --------------------------------------------------------

export type ScratchWorktree = typeof git.withScratchWorktree;

let scratchWorktree: ScratchWorktree | null = null;

/** Replace the scratch-worktree helper. Exists so a test can move a branch in
 * the window between the digest check and the checkout that holds it. */
export function setScratchWorktree(fn: ScratchWorktree | null): void {
  scratchWorktree = fn;
}

export function withTree<T>(repo: string, branch: string, base: string, fn: (tree: string) => T): T {
  return (scratchWorktree ?? git.withScratchWorktree)(repo, branch, base, fn);
}

/** Hold the worker's single-instance lock for one write operation.
 *
 * A curriculum tick force-updates a staged branch (`run.ts`'s `branch -f`), so
 * the two halves cannot run at once: a tick landing between accept's digest
 * check and its merge replaces the reviewed commit with one nobody read. The
 * lock is what the worker already takes, so taking it here makes the review path
 * and the run mutually exclusive rather than merely unlikely to overlap. */
export function withWorkerLock<T>(fn: () => T): T {
  const lock = new Lock();
  try {
    lock.acquire();
  } catch (e) {
    if (e instanceof LockHeld) throw new ReviewError("worker is running, retry in a moment");
    throw new ReviewError(`cannot take the worker lock: ${(e as Error).message}`);
  }
  try {
    return fn();
  } finally {
    lock.release();
  }
}

/** Hold the worker's single-instance lock across an async write operation.
 *
 * `withWorkerLock`'s `finally` wraps a synchronous call: handed an async
 * callback instead, that `finally` fires the instant the callback returns its
 * promise, not when the promise settles, so the lock is released while the
 * awaited work (here, a drafter call) is still running. This awaits `fn()`
 * inside the `try`, so the lock covers the whole operation and is always
 * released, success or failure. */
export async function withWorkerLockAsync<T>(fn: () => Promise<T>): Promise<T> {
  const lock = new Lock();
  try {
    lock.acquire();
  } catch (e) {
    if (e instanceof LockHeld) throw new ReviewError("worker is running, retry in a moment");
    throw new ReviewError(`cannot take the worker lock: ${(e as Error).message}`);
  }
  try {
    return await fn();
  } finally {
    lock.release();
  }
}

// --- result shapes -----------------------------------------------------------

export type AcceptResult = {
  merged: boolean;
  /** "retired" when the accepted branch was a retirement, "promoted" otherwise. */
  status: "promoted" | "retired";
  pattern: string;
  branch: string;
  artifact_type: ArtifactType;
  commit: string | null;
  link: string | null;
  link_error?: string;
  /** Why the reconciled-tip ref could not follow this commit. The next pull reconciles from the older tip. */
  ready_tip_error?: string;
  branch_deleted: boolean;
  branch_error?: string;
  pushed?: boolean;
  pr?: number | null;
  pr_url?: string;
  remote_error?: string;
};

export interface ReviewOptions {
  /** Extra read-only reflection roots, the same ones `plan()` and `run()` read.
   *
   * Without them the counts on this side are taken from a smaller corpus than
   * the promotion was made from, so a rejection's watermark lands below the
   * count that staged the pattern and the next run re-stages it at once. */
  extraDirs?: string[];
}

export type RejectResult = PublishResult & {
  /** Why the reconciled-tip ref could not follow this commit. The next pull reconciles from the older tip. */
  ready_tip_error?: string;
  pattern: string;
  deleted: string;
  sha: string;
  rejected_at_count: number;
  commit: string;
};

export type RehomeResult = {
  branch: string;
  pattern: string;
  artifact_type: ArtifactType;
  path: string;
};

export type RetireResult = {
  branch: string;
  pattern: string;
  removed: string;
};

export type RemoveResult = LedgerPublish & {
  pattern: string;
  /** The staged branch this delete discarded, if there was one. */
  branch_deleted: string | null;
  /** Repo-relative file taken out with the row, "" when none. */
  removed: string;
  /** An inline file outside the repo, left in place. */
  kept: string | null;
  commit: string;
};

// --- read side ---------------------------------------------------------------

/** git for a review read shown as complete: stdout, or StateReadError naming
 * only the world and the git subcommand. Never "" for a failure. */
function readGit(world: World, repo: string, args: string[]): string {
  try {
    return git.git(repo, args);
  } catch (err) {
    if (err instanceof GitError) throw new StateReadError(`git ${args[0]} failed in the target of world ${JSON.stringify(world.name)}`);
    throw err;
  }
}

/** The world's target as a git repository to read reviews from, or null when
 * it has not been created yet (the one legitimate absence). A target that is
 * there but cannot be reached, is not a directory, or is not a readable git
 * repository raises StateReadError. */
function reviewRepo(world: World): string | null {
  const repo = targetRoot(world);
  const label = `the target of world ${JSON.stringify(world.name)}`;
  let isDirectory: boolean;
  try {
    isDirectory = statSync(repo).isDirectory();
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw new StateReadError(`${label} cannot be read (${fsx.errnoCode(err)})`);
  }
  if (!isDirectory) throw new StateReadError(`${label} is not a directory`);
  if (git.gitRaw(repo, ["rev-parse", "--git-dir"]).code !== 0) throw new StateReadError(`${label} is not a readable git repository`);
  return repo;
}

/** Every pattern staged for this world and not yet merged, sorted by pattern. */
export function queue(world: World, _cfg: Config): ReviewItem[] {
  const repo = reviewRepo(world);
  if (repo === null) return [];
  const defaultRef = git.worldDefaultBranch(world, repo);
  const prefix = `curriculum/${world.name.toLowerCase()}/`;
  const listing = readGit(world, repo, ["branch", "--list", `${prefix}*`, "--no-merged", defaultRef, "--format=%(refname:short)"]);
  const rows: ReviewItem[] = [];
  for (const line of listing.split("\n")) {
    const branch = line.trim();
    if (!branch.startsWith(prefix)) continue;
    const pattern = branch.slice(prefix.length);
    const sha = readGit(world, repo, ["rev-parse", "--verify", `${branch}^{commit}`]);
    const entry = branchEntry(world, repo, sha, pattern, { strict: true });
    const atype = entryType(entry);
    const record = atype === SKILL_PATCH ? readRecord(world, repo, sha, pattern) : null;
    rows.push({
      world: world.name,
      pattern,
      branch,
      artifact_type: atype,
      status: entry ? entry.status : "staged",
      artifact_path: artifacts.artifactRel(world, atype, pattern) || null,
      count: entry ? entry.promoted_at_count : 0,
      staged_at: entry ? entry.last_updated : null,
      commit: readGit(world, repo, ["rev-parse", "--short", sha]),
      ...(record ? { patch_target: `${record.patch.repo}:${record.patch.target_path}` } : {}),
    });
  }
  rows.sort((a, b) => (a.pattern < b.pattern ? -1 : a.pattern > b.pattern ? 1 : 0));
  return rows;
}

/** Why accepting this branch would publish something nobody reviewed, or null.
 *
 * One function so the preview and the accept agree: a branch that reads as
 * blocked must also be refused, and the operator is told the same thing twice
 * rather than two different things. */
function foreignProblem(
  world: World,
  repo: string,
  snap: Snapshot,
  pattern: string,
  artifactType: ArtifactType,
): string | null {
  const { paths: foreign, ruleTags } = foreignChanges(world, repo, snap, pattern, artifactType);
  if (ruleTags.length > 0) {
    return (
      `${snap.branch} rewrites the rule bullet of ${ruleTags.join(", ")} in ` +
      `${artifacts.artifactRel(world, "rule", pattern)}. Every pattern's rule lives in that file and each one is ` +
      "reviewed on its own branch. Commit the other bullet(s) separately, then accept."
    );
  }
  if (foreign.length > 0) {
    return (
      `${snap.branch} changes ${foreign.length} file(s) that do not belong to ${JSON.stringify(pattern)}: ` +
      `${foreign.join(", ")}. Accepting would publish them inside this artifact's review. ` +
      "Commit them separately, then accept."
    );
  }
  return null;
}

/** Why this branch is already merged into the default branch, or null.
 *
 * An ordinary accept always deletes the branch it merges, so the only way a
 * branch head can be an ancestor of the default branch while the branch ref
 * still exists is an auto-merge: it fast-forwards the default branch onto the
 * branch tip but leaves the ref in place (see `autoMergeBranch` in run.ts).
 * `queue()` already excludes such a branch via `--no-merged`, so this only
 * matters for a direct call by pattern name; accepting it anyway would add a
 * ledger-only commit and bump revisions with no new draft behind it. */
function alreadyMergedProblem(repo: string, snap: Snapshot): string | null {
  if (!snap.branch_sha || !snap.base_sha) return null;
  if (!git.isAncestor(repo, snap.branch_sha, snap.base_sha)) return null;
  return `${snap.branch} is already merged into ${snap.base_ref}; auto-merge already landed it, so there is nothing new to accept.`;
}

/** The body on the branch, its evidence, and whether accept is blocked. */
export function detail(world: World, cfg: Config, pattern: string, opts: ReviewOptions = {}): ReviewDetail {
  const repo = targetRoot(world);
  const defaultRef = git.worldDefaultBranch(world, repo);
  const snap = snapshot(world, repo, defaultRef, pattern);
  if (!snap.branch_sha) throw new ReviewError(`${snap.branch} has no resolvable commit; nothing to review`);

  // Strict: what the review shows is what the person accepts.
  const entry = branchEntry(world, repo, snap.branch_sha, pattern, { strict: true });
  const atype = entryType(entry);
  const { found, body } = artifactBody(world, repo, snap.branch_sha, atype, pattern, { strict: true });

  let blocked: string | null = alreadyMergedProblem(repo, snap);
  let patchTarget: string | undefined;
  let shown = found ? body : "";
  if (atype === SKILL_PATCH) {
    // The body a human reads is the diff itself; the record is for tools.
    const record = readRecord(world, repo, snap.branch_sha, pattern);
    if (!record) {
      blocked = blocked ?? `${snap.branch} carries no skill-patch record`;
    } else {
      patchTarget = `${record.patch.repo}:${record.patch.target_path}`;
      shown = `${record.rationale}\n\n${record.patch.diff}`;
      blocked = blocked ?? patchProblem(world, record.patch);
    }
  }
  if (!blocked && entry?.escalation_proposal === "split") {
    try { shown = reviewedSplit(world, cfg, snap, entry).body; }
    catch (e) { if (!(e instanceof ReviewError)) throw e; blocked = e.message; }
  } else if (!blocked && artifacts.isPlaceholderBody(atype, body)) {
    blocked =
      `${snap.branch} still carries the re-home placeholder for ${JSON.stringify(pattern)} (${atype}); ` +
      "no real draft has been written yet. Wait for the next run to redraft it, or reject and re-route.";
  } else if (!blocked) {
    blocked = foreignProblem(world, repo, snap, pattern, atype);
  }

  const sources = reflectionHeadsStrict(world, opts.extraDirs ?? []).filter((r) => r.pattern === pattern).map((r) => r.id);
  return {
    world: world.name,
    pattern,
    branch: snap.branch,
    artifact_type: atype,
    status: entry ? entry.status : "staged",
    artifact_path: artifacts.artifactRel(world, atype, pattern) || null,
    count: entry ? entry.promoted_at_count : 0,
    staged_at: entry ? entry.last_updated : null,
    commit: snap.branch_sha.slice(0, 12),
    body: shown,
    sources,
    reviewed_state: snap.reviewed_state,
    accept_blocked: blocked,
    live: liveOnDefault(world, pattern),
    ...(patchTarget ? { patch_target: patchTarget } : {}),
    ...(entry?.proposal_evaluation ? { proposal_evaluation: entry.proposal_evaluation } : {}),
  };
}

/** A broken hard rule as text, or null. */
function patchProblem(world: World, patch: Parameters<typeof validatePatch>[1]): string | null {
  try {
    validatePatch(world, patch);
    return null;
  } catch (e) {
    if (e instanceof ReviewError) return e.message;
    throw e;
  }
}

/** The skill-patch contract view for `sil review show --json`. Every hard rule
 * is checked again here: a tool must never apply a patch sil would refuse. */
export function skillPatchView(world: World, _cfg: Config, pattern: string): SkillPatchView {
  const repo = targetRoot(world);
  const defaultRef = git.worldDefaultBranch(world, repo);
  const snap = snapshot(world, repo, defaultRef, pattern);
  if (!snap.branch_sha) throw new ReviewError(`${snap.branch} has no resolvable commit; nothing to show`);
  const entry = branchEntry(world, repo, snap.branch_sha, pattern, { strict: true });
  if (entryType(entry) !== SKILL_PATCH) throw new ReviewError(`${JSON.stringify(pattern)} is not a skill-patch`);
  const record = readRecord(world, repo, snap.branch_sha, pattern);
  if (!record) throw new ReviewError(`${snap.branch} carries no skill-patch record`);
  validatePatch(world, record.patch);
  return {
    pattern,
    type: SKILL_PATCH,
    reviewed_state: snap.reviewed_state,
    patch: record.patch,
    rationale: record.rationale,
    evidence: record.evidence,
    world: world.name,
    branch: snap.branch,
    status: entry?.status ?? "staged",
    staged_at: record.staged_at,
  };
}

/** `detail.live`, read strictly like the rest of the review. No ledger is not
 * live. A ledger that is there but cannot be read or parsed raises
 * StateReadError naming only the file: a false flag would tell the person the
 * artifact is not served when nobody knows. The review cannot be read until
 * the ledger is repaired; accept and delete read the same ledger and refuse
 * on their own. */
function liveOnDefault(world: World, pattern: string): boolean {
  let ledger: Ledger;
  try {
    ledger = loadLedger(world);
  } catch (err) {
    // loadLedger's own read errors are already safe; its parse error quotes
    // the path and the parser, so it is replaced, not passed on.
    if (err instanceof StateReadError) throw err;
    throw new StateReadError(`the ledger ${ledgerRel(world)} is not a valid ledger`);
  }
  return isLiveLoop(ledger.entries[pattern]);
}

/** What accepting this exact commit would change on the default branch. */
export function diff(world: World, _cfg: Config, pattern: string): ReviewDiff {
  const repo = targetRoot(world);
  const defaultRef = git.worldDefaultBranch(world, repo);
  const snap = snapshot(world, repo, defaultRef, pattern);
  if (!snap.branch_sha || !snap.base_sha) throw new ReviewError(`${snap.branch} has no resolvable commit; no diff`);
  // A skill-patch's diff is the proposed change to the other repo, not this
  // branch's record commit. Validated first, so a broken one is never printed.
  if (entryType(branchEntry(world, repo, snap.branch_sha, pattern, { strict: true })) === SKILL_PATCH) {
    const record = readRecord(world, repo, snap.branch_sha, pattern);
    if (!record) throw new ReviewError(`${snap.branch} carries no skill-patch record`);
    validatePatch(world, record.patch);
    return { world: world.name, pattern, diff: record.patch.diff, reviewed_state: snap.reviewed_state };
  }
  const text = readGit(world, repo, ["diff", `${snap.base_sha}...${snap.branch_sha}`]);
  return { world: world.name, pattern, diff: text, reviewed_state: snap.reviewed_state };
}

export function liveArtifactState(world: World, pattern: string, entry = loadLedger(world).entries[pattern]): string | undefined {
  if (!entry || !isLiveLoop(entry)) return undefined;
  const type = entryType(entry);
  if (type === "none" || type === SKILL_PATCH) return undefined;
  const { path, body } = readLiveBody(world, pattern, type, null);
  if (!body) return undefined;
  return createHash("sha256").update(JSON.stringify([world.name, targetRoot(world), pattern, type, path, entry, body])).digest("hex");
}

/** Every pattern the ledger knows, joined with live counts and scorecards. */
export function inventory(world: World, cfg: Config, opts: ReviewOptions = {}): RouterRow[] {
  const ledger = loadLedger(world);
  const counts = new Map<string, number>();
  for (const reflection of reflectionHeadsStrict(world, opts.extraDirs ?? [])) {
    counts.set(reflection.pattern, (counts.get(reflection.pattern) ?? 0) + 1);
  }
  // feedback.scorecards in strict mode, not the planner's catch-all wrapper:
  // a card shown here must not vanish because one of its inputs was unreadable.
  const cards = scorecardByPattern(feedback.scorecards(world, cfg, { strict: true }), ledger.entries);
  const rows: RouterRow[] = [];
  for (const pattern of Object.keys(ledger.entries).sort()) {
    const entry = ledger.entries[pattern]!;
    if (entry.status === "deleted") continue;
    const liveState = liveArtifactState(world, pattern, entry);
    rows.push({
      pattern,
      artifact_type: entry.artifact_type,
      served_by: entry.external_path ?? (entry.served_by ? entry.served_by.path : null),
      status: entry.status,
      reflections: counts.get(pattern) ?? 0,
      scorecard: cards.get(pattern) ?? null,
      ...(entry.origin ? { origin: entry.origin } : {}),
      ...(liveState ? { live_state: liveState } : {}),
    });
  }
  return rows;
}

// --- write side --------------------------------------------------------------

/** The live checkout must be able to take a fast-forward.
 *
 * Refusing rather than working around it: moving someone else's HEAD, or merging
 * under their uncommitted edits, is not this operation's call.
 *
 * Untracked files count. Git refuses a merge that would overwrite one, and an
 * untracked `skills/<pattern>/SKILL.md` is exactly what accepting that pattern
 * writes. Ignored here, the refusal arrived from `merge --ff-only` after the
 * branch had already been rewritten, leaving a reviewed digest describing a
 * commit that was no longer the branch head. */
export function requireLiveReady(world: World, repo: string, defaultRef: string): void {
  const branch = git.currentBranch(repo);
  if (branch !== defaultRef) {
    throw new ReviewError(
      `${repo} is on ${branch || "a detached HEAD"}, not ${defaultRef}. Check ${defaultRef} out and retry; nothing was changed.`,
    );
  }
  const dirty = git.dirtyPaths(repo, artifacts.artifactPrefixes(world), { includeUntracked: true });
  if (dirty.length > 0) {
    throw new ReviewError(
      `${repo} has uncommitted or untracked files under ${dirty.join(", ")}. Commit or discard them and retry; nothing was changed.`,
    );
  }
}

/** Merge the reviewed branch into the default branch and make it active.
 *
 * The digest is recomputed here rather than trusted, so a branch that moved
 * between the preview and the click is refused. Every guard runs before the
 * first write, so a refusal leaves nothing to unwind. */
export function accept(world: World, cfg: Config, pattern: string, reviewedState: string): AcceptResult {
  requireCurator(world, "accept");
  return withWorkerLock(() => {
    pullBeforeDeciding(world, cfg, "accept");
    return acceptInner(world, cfg, pattern, reviewedState);
  });
}

/** On a synced world, bring the default branch up to origin's before a decision
 * is built on it. A base that cannot be brought up to date refuses: publishing
 * onto a stale or diverged base is what the pull exists to prevent. A base that
 * moved fails the digest check after this, and the operator reviews again. */
export function pullBeforeDeciding(world: World, cfg: Config, action: string): void {
  if (!syncOn(world)) return;
  let out: PullResult;
  try {
    out = pullDefault(world, cfg);
  } catch (e) {
    throw new ReviewError(`could not pull origin before ${action}: ${(e as Error).message}. The ${action} was not applied.`);
  }
  if (out.ready_error) {
    throw new ReviewError(`${action} needs the default branch recorded as ready: ${out.ready_error}. Pull again and retry. The ${action} was not applied.`);
  }
  if (out.pulled || out.reason === null) return;
  const repo = targetRoot(world);
  if (out.to !== out.from && git.isAncestor(repo, out.to, out.from)) {
    const branch = git.currentBranch(repo);
    if (world.remote === "pr") {
      // pr mode publishes through a pull request; a direct push is what the operator chose not to do.
      throw new ReviewError(
        `${action} needs the default branch level with origin: ${out.reason}. The unpublished commits ` +
          `(git -C ${repo} log ${out.to.slice(0, 12)}..${branch}): this world publishes through pull requests, so merge the open pull request ` +
          `that carries them on origin, or close it and drop them with \`git -C ${repo} reset --keep ${out.to.slice(0, 12)}\`, then retry. The ${action} was not applied.`,
      );
    }
    throw new ReviewError(
      `${action} needs the default branch level with origin: ${out.reason}. Check the unpublished commits ` +
        `(git -C ${repo} log ${out.to.slice(0, 12)}..${branch}), then run \`git -C ${repo} push origin ${branch}\` and retry. The ${action} was not applied.`,
    );
  }
  throw new ReviewError(`${action} needs the default branch level with origin: ${out.reason}. Reconcile it and retry. The ${action} was not applied.`);
}

function acceptInner(world: World, cfg: Config, pattern: string, reviewedState: string): AcceptResult {
  const repo = targetRoot(world);
  if (!git.isRepo(repo)) throw new ReviewError(`${repo} is not a git repository`);
  const defaultRef = git.worldDefaultBranch(world, repo);
  const snap = snapshot(world, repo, defaultRef, pattern);
  if (!snap.branch_sha) throw new ReviewError(`${snap.branch} has no resolvable commit; nothing to accept`);
  const merged = alreadyMergedProblem(repo, snap);
  if (merged) throw new ReviewError(merged);
  if (!reviewedState || reviewedState !== snap.reviewed_state) {
    throw new ReviewError("reviewed state changed since preview; reload the review and accept again");
  }
  // An older staged branch must not overwrite a row the operator registered.
  // Read at the reviewed base, the same blob the merge below writes over.
  refuseInline(
    ledgerAt(world, repo, snap.base_sha).entries[pattern],
    pattern,
    "change",
    `; run \`sil review reject ${pattern} --world ${world.name}\` to clear the stale proposal`,
  );

  const entry = branchEntry(world, repo, snap.branch_sha, pattern, { strict: true });
  const split = entry?.escalation_proposal === "split" ? reviewedSplit(world, cfg, snap, entry) : null;
  const atype = entryType(entry);
  // A retirement is an accept too: the branch deletes the artifact and the row
  // it carries already says "retired". What the merge records is that decision,
  // not a promotion.
  const retiring = split !== null || entry?.status === "retired";
  const { body } = artifactBody(world, repo, snap.branch_sha, atype, pattern);
  if (artifacts.isPlaceholderBody(atype, body)) {
    throw new ReviewError(
      `${snap.branch} still carries the re-home placeholder for ${JSON.stringify(pattern)} (${atype}); no real draft has been written yet`,
    );
  }
  if (!split) {
    const problem = foreignProblem(world, repo, snap, pattern, atype);
    if (problem) throw new ReviewError(problem);
  }
  const isPatch = atype === SKILL_PATCH;
  if (isPatch) {
    const record = readRecord(world, repo, snap.branch_sha, pattern);
    if (!record) throw new ReviewError(`${snap.branch} carries no skill-patch record`);
    validatePatch(world, record.patch);
  }
  requireLiveReady(world, repo, defaultRef);

  const rel = ledgerRel(world);
  const prepared = withTree(repo, snap.branch, defaultRef, (tree) => {
    // Every check above read the branch by name; this worktree is the first
    // thing that holds it. A curriculum tick force-updating the branch in
    // between would otherwise be invisible, and what merged would be whatever
    // the tick wrote rather than the commit the digest describes.
    const checkedOut = git.git(tree, ["rev-parse", "HEAD"], { check: false });
    if (checkedOut !== snap.branch_sha) {
      throw new ReviewError(
        `${snap.branch} moved from ${snap.branch_sha.slice(0, 12)} to ${checkedOut.slice(0, 12) || "an unreadable commit"} ` +
          "while accept was running; reload the review and accept again. Nothing was merged.",
      );
    }
    if (!git.isAncestor(repo, snap.base_sha, snap.branch_sha)) {
      mergeBaseIntoBranch(world, repo, tree, snap, pattern, rel);
    }
    // The default branch's ledger is the record of what has been accepted; this
    // acceptance adds exactly one row to it. Read from the blob at the base, so
    // a branch written before the one-row rule cannot drag its siblings in and
    // burn patterns a human already refused.
    const merged = ledgerAt(world, repo, snap.base_sha);
    const liveRow = merged.entries[pattern] ?? null;
    const row = entry ?? liveRow;
    if (row) {
      // Whether this pattern was already promoted has to come from the live
      // ledger, not from `row`: `entry`, the branch's own row, reads "staged"
      // for every ordinary redraft (run.ts only ever writes "promoted" there
      // on an auto-merge branch), so checking `row.status === "promoted"` was
      // true only on the very first accept and false on every redraft after
      // it, which reset promoted_at on every accept instead of only the first.
      const wasPromoted = !retiring && liveRow?.status === "promoted";
      const now = fsx.nowIso();
      const promotedAt = retiring ? row.promoted_at : wasPromoted ? (liveRow!.promoted_at ?? now) : now;
      merged.entries[pattern] = {
        ...row,
        status: retiring ? "retired" : "promoted",
        // A retirement deleted the artifact, so nothing serves the pattern any
        // more. Stamping "promoted" here is what kept a retired skill listed as
        // serving and let the next plan refine it back into existence.
        served_by: retiring ? null : row.served_by,
        commit: snap.branch_sha.slice(0, 12),
        last_updated: now,
        // Accepting a row that is already promoted (in the live ledger) is a
        // redraft of the same artifact, so the original promotion date stands.
        // Anything else is this pattern becoming promoted now. A retirement
        // promotes nothing, so it leaves the date exactly as it was, null
        // included.
        promoted_at: promotedAt,
        // revised_at tracks the text now live: promoted_at on a first
        // promotion, now on every accepted redraft. revisions counts accepted
        // redrafts of an already-promoted row. A retirement leaves both as
        // they were on the row it retired.
        revised_at: retiring ? row.revised_at : wasPromoted ? now : promotedAt,
        revisions: retiring ? row.revisions : wasPromoted ? (liveRow!.revisions ?? 0) + 1 : 0,
        ...(split ? { split_accepted_at: now } : {}),
      };
      if (split) publishSplitChildren(merged, split.children, now, snap.branch_sha.slice(0, 12));
    }
    saveLedger(join(tree, rel), merged);
    git.git(tree, ["add", "--", rel]);
    const verb = split ? `split ${pattern}` : retiring ? `retire ${pattern}` : pattern;
    const subject = `feat(${atype}): ${verb} (reviewed)`;
    git.git(tree, ["commit", "-q", "-m", subject]);
    return git.git(tree, ["rev-parse", "HEAD"]);
  });

  // The sha, never the ref. Merging `snap.branch` would resolve the name a
  // second time and publish whatever it points at by then; `prepared` is the one
  // commit this function built out of the reviewed one.
  try {
    git.fastForward(repo, defaultRef, prepared, !syncOn(world));
  } catch (e) {
    throw new ReviewError(
      `${defaultRef} could not fast-forward to ${prepared.slice(0, 12)}: ${(e as Error).message}. ` +
        `${snap.branch} now carries that reviewed commit and nothing was merged into ${defaultRef}; ` +
        "resolve the working tree and accept again.",
    );
  }

  // Past this line the artifact is on the default branch. Nothing below may
  // report a hard failure: an error here would contradict a repo that already
  // carries it. Every remaining step records its own problem instead.
  recordProposalEvent(world.name, pattern, "accepted");
  const out: AcceptResult = {
    merged: true,
    status: retiring ? "retired" : "promoted",
    pattern,
    branch: snap.branch,
    artifact_type: atype,
    commit: prepared.slice(0, 12),
    link: null,
    branch_deleted: false,
  };
  // A skill-patch is only recorded. The skill belongs to another repo and
  // reaches the host through that repo's own pull request, so nothing is
  // linked and nothing is pushed or opened from here.
  if (!isPatch) {
    if (split && atype === "skill") {
      const problems: string[] = [];
      for (const name of [pattern, ...split.children.map((child) => child.pattern)]) {
        try { relink(world, name, "skill"); }
        catch (e) { problems.push(`${name}: ${(e as Error).message}`); }
      }
      if (problems.length) out.link_error = problems.join("; ");
    } else {
      try {
        out.link = relinkAll(world, pattern, atype);
      } catch (e) {
        // Merged already; a link problem is a warning.
        out.link = null;
        out.link_error = (e as Error).message;
      }
    }
  }
  // With a link problem the tip stays, so the next pull reconciles this commit.
  if (!out.link_error) {
    const tipError = advanceReadyTip(world, repo, snap.base_sha, prepared);
    if (tipError) out.ready_tip_error = tipError;
  }
  if (!isPatch) Object.assign(out, publish(world, snap, prepared, atype, retiring));

  git.git(repo, ["branch", "-q", "-D", snap.branch], { check: false });
  out.branch_deleted = !git.refExists(repo, `refs/heads/${snap.branch}`);
  if (!out.branch_deleted) {
    // A merged branch that survives keeps showing in the review queue, so say so
    // rather than let it look accepted and pending at the same time.
    out.branch_error = `${snap.branch} is merged but could not be deleted`;
  }
  return out;
}

/** Bring the default branch into the staged branch, in the scratch worktree.
 *
 * Two files are shared by every pattern, and a conflict in either is the
 * ordinary shape of accepting a second artifact rather than a human's decision:
 *
 * * The ledger. Two branches that both add it have no common ancestor for it, so
 *   git calls the second acceptance an add/add conflict. The ledger rewrite that
 *   follows resolves it.
 * * The rules file. Every rule appends a bullet to one managed block, so a second
 *   rule lands on the same lines as the first. Resolved here, because nothing
 *   later touches that file. Refused, no second rule could ever be accepted
 *   without a human rebasing the branch by hand.
 *
 * Anything else conflicting is a human decision. */
function mergeBaseIntoBranch(
  world: World,
  repo: string,
  tree: string,
  snap: Snapshot,
  pattern: string,
  rel: string,
): void {
  const rulesRel = artifacts.artifactRel(world, "rule", pattern);
  try {
    git.git(tree, ["merge", "--no-ff", "--no-commit", "-q", snap.base_sha]);
  } catch (e) {
    if (!(e instanceof GitError)) throw e;
    const conflicted = git
      .git(tree, ["diff", "--name-only", "--diff-filter=U"], { check: false })
      .split("\n")
      .filter((p) => p.trim());
    if (conflicted.length === 0) {
      // Not a conflict at all: an unreadable index, a bad ref. There is no merge
      // in progress, so `merge --abort` would replace git's real reason with
      // "no merge to abort".
      throw e;
    }
    const shared = new Set([rel, rulesRel].filter((p) => p));
    if (conflicted.some((p) => !shared.has(p))) {
      git.git(tree, ["merge", "--abort"], { check: false });
      throw new ReviewError(`${snap.branch} conflicts outside the ledger: ${conflicted.join(", ")}`);
    }
    if (conflicted.includes(rulesRel)) resolveRulesConflict(world, repo, tree, snap, pattern, rulesRel);
  }
}

/** Rebuild the rules file as a fresh stage would: the default branch's copy of
 * it, carrying this pattern's own bullet.
 *
 * `foreignProblem` already proved the branch changes nothing in that file but
 * its own tagged bullet, so taking the base copy cannot drop a sibling's rule.
 * A branch with no bullet of its own is a pattern migrating off `rule`, and for
 * it the resolution is the removal the branch was making. */
function resolveRulesConflict(
  world: World,
  repo: string,
  tree: string,
  snap: Snapshot,
  pattern: string,
  rulesRel: string,
): void {
  try {
    const base = git.show(repo, snap.base_sha, rulesRel);
    if (base.found) writeFileSync(join(tree, rulesRel), base.text, "utf8");
    else artifacts.ensureRulesFile(world, tree);
    const onBranch = git.show(repo, snap.branch_sha, rulesRel);
    const bullet = artifacts.ruleBulletInText(onBranch.text, pattern).replace(ruleTag(pattern), "").trim();
    if (bullet) artifacts.writeArtifact(world, "rule", pattern, bullet, tree);
    else artifacts.removeArtifact(world, "rule", pattern, tree);
    git.git(tree, ["add", "--", rulesRel]);
  } catch (e) {
    git.git(tree, ["merge", "--abort"], { check: false });
    throw new ReviewError(
      `${snap.branch} conflicts in ${rulesRel} and it could not be rebuilt from ${snap.base_ref}: ` +
        `${(e as Error).message}. Nothing was merged.`,
    );
  }
}

/** The ledger committed at `ref`. No file is an empty ledger; an unreadable one
 * is a refusal.
 *
 * Only `!found` may start empty. Treating a parse failure the same way made
 * accept write back a ledger holding one row, silently erasing every sibling
 * watermark on the default branch and freeing those patterns to be re-staged. */
function ledgerAt(world: World, repo: string, ref: string): Ledger {
  const rel = ledgerRel(world);
  const { found, text } = git.show(repo, ref, rel);
  if (!found) return parseLedger("{}");
  try {
    return parseLedger(text, ref);
  } catch (e) {
    throw new ReviewError(
      `the ledger at ${ref}:${rel} is unreadable; accepting would discard every recorded watermark: ` +
        `${(e as Error).message}. Repair it on the default branch, then accept.`,
    );
  }
}

/** Record the refusal on the default branch, then delete the branch.
 *
 * Ledger first, branch second. Interrupted the other way the branch is gone with
 * nothing recorded, which is exactly the treadmill this fixes: in V1 rejecting
 * changed nothing, so three artifacts refused at 13:00 were re-staged
 * byte-identical by 15:05. This way the worst case is a recorded rejection whose
 * branch survives, which stays in the queue and can be rejected again.
 *
 * The watermark costs the same as a promotion: `threshold` new reflections
 * before the pattern can be proposed again, never a permanent veto. A lesson can
 * genuinely improve on a second attempt. */
export interface RejectOptions extends ReviewOptions {
  /** The digest of the snapshot the human saw. Required on a synced world,
   * where a reject publishes. Optional on a sync-off one, but checked when
   * given: under the worker lock it is the only guard against rejecting a
   * revision the worker re-staged after the caller read the branch. */
  reviewedState?: string;
}

export function reject(world: World, cfg: Config, pattern: string, opts: RejectOptions = {}): RejectResult {
  requireCurator(world, "reject");
  return withWorkerLock(() => {
    pullBeforeDeciding(world, cfg, "reject");
    return rejectInner(world, cfg, pattern, opts);
  });
}

function rejectInner(world: World, cfg: Config, pattern: string, opts: RejectOptions): RejectResult {
  const repo = targetRoot(world);
  const defaultRef = git.worldDefaultBranch(world, repo);
  const snap = snapshot(world, repo, defaultRef, pattern);
  if (!snap.branch_sha) throw new ReviewError(`${snap.branch} has no resolvable commit; nothing to reject`);
  if (syncOn(world) && !opts.reviewedState) {
    throw new ReviewError("a synced reject needs the reviewed_state of the proposal you saw; reload the review and reject again");
  }
  if (opts.reviewedState !== undefined && opts.reviewedState !== snap.reviewed_state) {
    throw new ReviewError("reviewed state changed since preview; reload the review and reject again");
  }
  requireLiveReady(world, repo, defaultRef);

  const branchRow = branchEntry(world, repo, snap.branch_sha, pattern);
  const at = reflectionHeads(world, opts.extraDirs ?? []).filter((r) => r.pattern === pattern).length;
  const rel = ledgerRel(world);
  // The complaints this refusal answered; only new ones may propose a refine
  // again. Computed fresh, since the scorecards file is only as new as the last rebuild.
  const fresh = scorecardByPattern(feedback.scorecards(world, cfg), loadLedger(world).entries).get(pattern);
  const card = fresh ? { ...fresh, snapshot_at: fsx.nowIso() } : null;
  let recorded = at;

  const sha = commitOnDefault(world, repo, defaultRef, `chore(curriculum): reject ${pattern}`, (tree) => {
    const ledger = loadLedgerFile(join(tree, rel));
    const prior = ledger.entries[pattern];
    if (prior) {
      // Only the watermark moves. `prior` describes what is already on the
      // default branch, so its type and served_by still hold after the refusal;
      // overwriting them with the branch's would make the ledger describe a file
      // this rejection just threw away.
      // Never lowered: a scorecard refine can be refused with fewer reflections on
      // disk than the mark already records.
      recorded = Math.max(prior.rejected_at_count, at, branchRow?.escalation_proposal ? branchRow.promoted_at_count : 0);
      ledger.entries[pattern] = { ...prior, rejected_at_count: recorded, last_updated: fsx.nowIso(), feedback: branchRow?.escalation_proposal ? prior.feedback : card };
    } else {
      // Never promoted, so nothing serves this pattern now. `served_by` is
      // deliberately not recovered from the branch: `run()` reads it as a forced
      // route, which would re-impose the very shape a human refused the moment
      // the pattern earned its way back past the watermark.
      ledger.entries[pattern] = {
        pattern,
        promoted_at_count: 0,
        rejected_at_count: at,
        status: "rejected",
        artifact_type: entryType(branchRow),
        served_by: null,
        last_updated: fsx.nowIso(),
        promoted_at: null,
        revised_at: null,
        revisions: 0,
        commit: null,
        feedback: card,
      };
    }
    saveLedger(join(tree, rel), ledger);
    return [rel];
  });

  // Synced worlds only, before the branch goes: pr mode pushes the watermark
  // commit under the branch's name. Unpublished, origin lacks it, and the next
  // accept's publish refuses it as a commit outside the reviewed range.
  // A refusal changes no link, so its commit is as reconciled as the one before it.
  const tipError = snap.base_sha ? advanceReadyTip(world, repo, snap.base_sha, sha) : null;
  const published = syncOn(world) ? publish(world, snap, sha, "curriculum", false, true) : {};
  git.git(repo, ["branch", "-q", "-D", snap.branch], { check: false });
  recordProposalEvent(world.name, pattern, "rejected");
  return {
    pattern,
    deleted: snap.branch,
    sha: snap.branch_sha,
    rejected_at_count: recorded,
    commit: sha.slice(0, 12),
    ...(tipError ? { ready_tip_error: tipError } : {}),
    ...published,
  };
}

/** One commit onto the default branch, written in a throwaway worktree.
 *
 * The live checkout holds the default branch, and git refuses a second worktree
 * on the same branch, so the commit is made on a scratch ref and fast-forwarded
 * in. The operator's tree only ever sees a fast-forward. Exported for
 * `repair.ts`, whose repair-from-history commit is another single-file write
 * onto the default branch with no branch of its own. */
export function commitOnDefault(
  world: World,
  repo: string,
  defaultRef: string,
  message: string,
  mutate: (tree: string) => string[],
): string {
  requireLiveReady(world, repo, defaultRef);
  const scratch = `sil-scratch/${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;
  git.git(repo, ["branch", scratch, defaultRef]);
  try {
    const sha = withTree(repo, scratch, defaultRef, (tree) => {
      const touched = mutate(tree);
      if (touched.length === 0) throw new ReviewError(`nothing to commit for ${JSON.stringify(message)}`);
      git.git(tree, ["add", "--", ...touched]);
      git.git(tree, ["commit", "-q", "-m", message]);
      return git.git(tree, ["rev-parse", "HEAD"]);
    });
    git.fastForward(repo, defaultRef, scratch, !syncOn(world));
    return sha;
  } finally {
    git.git(repo, ["branch", "-q", "-D", scratch], { check: false });
  }
}

/** What a ledger commit outside any proposal reports on a synced world. */
export type LedgerPublish = PublishResult & {
  /** Why the reconciled-tip ref could not follow this commit. The next pull reconciles from the older tip. */
  ready_tip_error?: string;
};

/** commitOnDefault for delete, register and repair, which have no proposal
 * of their own. On a synced world the commit then goes where a reject's does:
 * the ready tip follows it (it changes no link) and it is published, so origin
 * has it and the next decision's pull is not left behind it. The caller pulls
 * first (pullBeforeDeciding) under the same lock. Sync off: commit only. */
export function commitAndPublish(
  world: World,
  repo: string,
  defaultRef: string,
  message: string,
  pr: { slug: string; body: string },
  mutate: (tree: string) => string[],
): { sha: string; published: LedgerPublish } {
  const base = git.git(repo, ["rev-parse", "--verify", `${defaultRef}^{commit}`]);
  const sha = commitOnDefault(world, repo, defaultRef, message, mutate);
  if (!syncOn(world)) return { sha, published: {} };
  const tipError = advanceReadyTip(world, repo, base, sha);
  const title = message.split("\n")[0]!;
  // Its own branch name per commit: an earlier merged pull request's branch may still be on origin.
  const branch = `sil-ledger/${world.name.toLowerCase()}/${pr.slug}-${sha.slice(0, 12)}`;
  const target = { repo, base_ref: defaultRef, base_sha: base, branch, pattern: pr.slug };
  const published = publish(world, target, sha, "ledger", false, false, { title, body: pr.body });
  return { sha, published: { ...(tipError ? { ready_tip_error: tipError } : {}), ...published } };
}

/** One commit onto `curriculum/<world>/<pattern>`, never merged.
 *
 * `mutate(tree)` returns the paths to add and the commit message. The message
 * comes out of the mutation rather than in, because it names the artifact type,
 * and the type is only known once the ledger inside the checkout has been read.
 *
 * An existing branch is landed on top of rather than reset: rehome and retire
 * are one-off operator actions that can hit a pattern with a genuinely pending,
 * part-reviewed draft, and resetting would orphan that commit where nothing but
 * the reflog could find it.
 *
 * The ledger is read inside the checkout, never before it. A pattern that is
 * only staged has no row on the default branch at all, so reading the live tree
 * would report "not in the ledger" for exactly the pending rows these actions
 * exist to serve. */
function stageOnBranch(
  world: World,
  repo: string,
  pattern: string,
  mutate: (tree: string) => [string[], string],
  newProposal = false,
): string {
  const defaultRef = git.worldDefaultBranch(world, repo);
  const branch = branchName(world.name, pattern);
  const stage = newProposal ? git.withNewProposal : withTree;
  stage(repo, branch, defaultRef, (tree) => {
    if (!newProposal && !git.isAncestor(repo, branch, defaultRef) && branchEntry(world, repo, branch, pattern)?.proposal_evaluation) {
      throw new ReviewError("an evaluated proposal is pending; accept or reject it first");
    }
    const [touched, message] = mutate(tree);
    if (touched.length === 0) throw new ReviewError(`${JSON.stringify(pattern)}: nothing to commit on ${branch}`);
    git.git(tree, ["add", "--", ...touched]);
    git.git(tree, ["commit", "-q", "-m", message]);
  });
  return branch;
}

/** Stage this pattern onto a different artifact type, on its own branch.
 *
 * Stages only. The human's override is an input to the next draft, not an
 * approval of a result, and accept is still the only thing that moves anything
 * onto the default branch.
 *
 * No drafter runs here. What lands is a schema-valid stub, and the ledger's
 * `served_by` flip is what makes the next run redraft into the chosen type
 * through the same pipeline every other promotion uses. */
export function rehome(
  world: World,
  cfg: Config,
  pattern: string,
  artifactType: ArtifactType,
  opts: ReviewOptions = {},
): RehomeResult {
  requireCurator(world, "rehome");
  return withWorkerLock(() => {
    // Re-homing to "none" says nothing should serve this pattern any more,
    // which is a retirement with another name. Run as one: "none" writes no
    // file, so the placeholder guard had nothing to refuse and accept stamped a
    // promotion of an artifact that does not exist.
    if (artifactType === SKILL_PATCH) throw new ReviewError("a skill-patch is staged with sil skill-patch stage, never by re-homing");
    if (artifactType === "none") {
      const out = retireInner(world, cfg, pattern, opts);
      return { branch: out.branch, pattern, artifact_type: "none", path: "" };
    }
    return rehomeInner(world, cfg, pattern, artifactType);
  });
}

function rehomeInner(world: World, _cfg: Config, pattern: string, artifactType: ArtifactType): RehomeResult {
  const repo = targetRoot(world);
  const rel = ledgerRel(world);
  let newRel = "";
  // The live row first: an existing branch carries the loop's older row.
  refuseInline(loadLedger(world).entries[pattern], pattern, "re-home");
  refuseDeleted(loadLedger(world).entries[pattern], pattern, "re-home");

  const branch = stageOnBranch(world, repo, pattern, (tree) => {
    const ledger = loadLedgerFile(join(tree, rel));
    const entry = ledger.entries[pattern];
    if (!entry) throw new ReviewError(`${JSON.stringify(pattern)} is not in the ledger; nothing to re-home`);
    refuseInline(entry, pattern, "re-home");
    refusePatch(entry, pattern, "re-home");
    const oldType = entryType(entry);
    if (oldType === artifactType) {
      throw new ReviewError(`${JSON.stringify(pattern)} is already served by ${JSON.stringify(artifactType)}`);
    }
    const touched: string[] = [];
    const removed = artifacts.removeArtifact(world, oldType, pattern, tree);
    if (removed) touched.push(removed);
    if (artifactType === "rule") artifacts.ensureRulesFile(world, tree);
    artifacts.writeArtifact(world, artifactType, pattern, artifacts.placeholderBody(pattern, artifactType, oldType), tree);
    newRel = artifacts.artifactRel(world, artifactType, pattern);
    if (newRel) touched.push(newRel);
    ledger.entries[pattern] = {
      ...entry,
      artifact_type: artifactType,
      served_by: { type: artifactType, path: newRel },
      status: "staged",
      last_updated: fsx.nowIso(),
      // The durable record of this human choice. Set here, on the branch
      // row, so it reaches the live ledger through accept's own spread of
      // this row and survives even if the `rehomed` event below fails to
      // append; `run()`'s `humanSetType` checks this field first.
      type_set_by: "human",
    };
    saveLedger(join(tree, rel), ledger);
    touched.push(rel);
    return [touched, `feat(${artifactType}): re-home ${pattern} (auto, gated)`];
  });

  recordProposalEvent(world.name, pattern, "rehomed");
  return { branch, pattern, artifact_type: artifactType, path: newRel };
}

/** Delete the artifact and mark the ledger row retired, staged on its branch.
 *
 * Deletes rather than flags. An artifact left on disk with only a ledger flag
 * still appears in the available-skills list and still costs attention on every
 * session, which is the entire cost being removed. Git is the trail. */
export function retire(world: World, cfg: Config, pattern: string, opts: ReviewOptions = {}): RetireResult {
  requireCurator(world, "retire");
  return withWorkerLock(() => retireInner(world, cfg, pattern, opts));
}

export function retireInner(world: World, _cfg: Config, pattern: string, opts: ReviewOptions = {}, request?: { id: string; liveState: string }): RetireResult {
  const repo = targetRoot(world);
  const rel = ledgerRel(world);
  // A retirement costs a watermark, exactly as a rejection does. The promotion
  // mark stands where the artifact was first staged, so without this the very
  // next tick reads the reflections already on disk as new evidence and stages
  // the retired artifact again.
  const at = reflectionHeads(world, opts.extraDirs ?? []).filter((r) => r.pattern === pattern).length;
  let removed = "";
  // The live row first: an existing branch carries the loop's older row.
  refuseInline(loadLedger(world).entries[pattern], pattern, "retire");

  const branch = stageOnBranch(world, repo, pattern, (tree) => {
    const ledger = loadLedgerFile(join(tree, rel));
    const entry = ledger.entries[pattern];
    if (!entry) throw new ReviewError(`${JSON.stringify(pattern)} is not in the ledger; nothing to retire`);
    refuseInline(entry, pattern, "retire");
    refuseDeleted(entry, pattern, "retire");
    refusePatch(entry, pattern, "retire");
    if (entry.status === "retired") throw new ReviewError(`${JSON.stringify(pattern)} is already retired`);
    const oldType = entryType(entry);
    removed = artifacts.removeArtifact(world, oldType, pattern, tree);
    ledger.entries[pattern] = {
      ...entry,
      status: "retired",
      served_by: null,
      rejected_at_count: Math.max(entry.rejected_at_count, at),
      last_updated: fsx.nowIso(),
    };
    saveLedger(join(tree, rel), ledger);
    const trailer = request ? `\n\nSil-Request: ${request.id}\nSil-Request-Target: ${request.liveState}\nSil-Request-Kind: retire` : "";
    return [[...(removed ? [removed] : []), rel], `feat(${oldType}): retire ${pattern} (auto, gated)${trailer}`];
  }, request !== undefined);

  recordProposalEvent(world.name, pattern, "retired");
  return { branch, pattern, removed };
}

/** Delete a pattern nothing loop-owned serves any more: a retired or rejected
 * row, an inline row, or a staged proposal that was never accepted.
 *
 * The row stays as a `deleted` tombstone holding the watermark. Removing it
 * outright reads the reflections already on disk as new evidence, and the
 * next tick stages the same artifact again.
 *
 * A live loop artifact is refused: removing it goes through retire, which a
 * human reviews. An inline file outside the repo is left in place; a human
 * wrote it and nothing else holds a copy. */
export function remove(world: World, cfg: Config, pattern: string, opts: ReviewOptions = {}): RemoveResult {
  requireCurator(world, "remove");
  return withWorkerLock(() => {
    pullBeforeDeciding(world, cfg, "delete");
    return removeInner(world, cfg, pattern, opts);
  });
}

function removeInner(world: World, _cfg: Config, pattern: string, opts: ReviewOptions): RemoveResult {
  const repo = targetRoot(world);
  const defaultRef = git.worldDefaultBranch(world, repo);
  requireLiveReady(world, repo, defaultRef);
  const rel = ledgerRel(world);
  const branch = branchName(world.name, pattern);
  const hasBranch = git.refExists(repo, `refs/heads/${branch}`);
  const live = loadLedger(world).entries[pattern];

  if (isLiveLoop(live)) {
    throw new ReviewError(`${JSON.stringify(pattern)} is live; retire it first with sil review retire, or reject its staged branch`);
  }
  if (!hasBranch) {
    if (!live) throw new ReviewError(`${JSON.stringify(pattern)} is not in the ledger and has no staged branch; nothing to delete`);
    refuseDeleted(live, pattern, "delete");
  }
  const branchRow = hasBranch ? branchEntry(world, repo, branch, pattern) : null;
  const at = reflectionHeads(world, opts.extraDirs ?? []).filter((r) => r.pattern === pattern).length;
  let removed = "";
  let row: PromotionEntry | null = null;

  const body = `Records the deletion of \`${pattern}\` in world \`${world.name}\`: the row stays as a tombstone that holds the watermark.`;
  const { sha, published } = commitAndPublish(world, repo, defaultRef, `chore(ledger): delete ${pattern}`, { slug: `delete-${pattern}`, body }, (tree) => {
    const ledger = loadLedgerFile(join(tree, rel));
    const prior = ledger.entries[pattern];
    const touched = [rel];
    // An inline hook was copied into the repo, so git holds it and can take it out.
    if (prior && prior.origin === "inline" && !prior.external_path && prior.served_by?.path) {
      removed = artifacts.removeArtifact(world, entryType(prior), pattern, tree);
      if (removed) touched.push(removed);
    }
    row = {
      pattern,
      promoted_at_count: prior?.promoted_at_count ?? 0,
      rejected_at_count: Math.max(prior?.rejected_at_count ?? 0, branchRow?.promoted_at_count ?? 0, at),
      artifact_type: prior ? prior.artifact_type : entryType(branchRow),
      last_updated: fsx.nowIso(),
      promoted_at: prior?.promoted_at ?? null,
      revised_at: prior?.revised_at ?? null,
      revisions: prior?.revisions ?? 0,
      commit: prior?.commit ?? null,
      feedback: prior?.feedback ?? null,
      ...(prior?.origin ? { origin: prior.origin } : {}),
      ...(prior?.external_path ? { external_path: prior.external_path } : {}),
      status: "deleted",
      served_by: null,
    };
    ledger.entries[pattern] = row;
    saveLedger(join(tree, rel), ledger);
    return touched;
  });

  if (hasBranch) git.git(repo, ["branch", "-q", "-D", branch], { check: false });
  recordProposalEvent(world.name, pattern, "deleted");
  return {
    pattern,
    branch_deleted: hasBranch ? branch : null,
    removed,
    kept: row!.origin === "inline" ? (row!.external_path ?? null) : null,
    commit: sha.slice(0, 12),
    ...published,
  };
}

// --- making an accepted artifact active --------------------------------------

/** Symlink an accepted skill or agent into the Claude config directory.
 *
 * Accepting means "make it active", not "record it in git": in V1 an accepted
 * skill stayed inert until somebody remembered to run install.sh.
 *
 * Hooks need nothing, because the dispatcher reads the world's nudges directory
 * directly, and a rule is injected at SessionStart.
 *
 * A real directory or file at the link path is never replaced. `ln -sfn` over a
 * directory creates the link INSIDE it, leaving `skills/<name>/<name>` that no
 * agent ever reads, and overwriting a hand-written one loses work with no git
 * history to recover it from. */
export function relink(world: World, pattern: string, artifactType: ArtifactType): string | null {
  const info = artifacts.linkInfo(world, artifactType, pattern);
  if (!info) return null;
  const { link, source, full } = info;
  // Liveness is the artifact file, never its directory. Retiring a skill deletes
  // SKILL.md and reaps the directory only when it is empty, so one other
  // committed file next to it kept the link pointing at a skill with no body.
  const live = existsSync(full);

  mkdirSync(dirname(link), { recursive: true });
  let isLink = false;
  try {
    isLink = lstatSync(link).isSymbolicLink();
  } catch {
    isLink = false;
  }
  if (isLink) {
    const current = resolve(dirname(link), readlinkSync(link));
    if (current === resolve(source) && live) return link;
    // Retired: the one guarded unlink pull also uses. A link it cannot prove
    // is this world's stays, as another world's link always has.
    if (!live) {
      const out = reapLink(link, dirname(source));
      if (out.kind === "kept" && out.owned) throw new LinkReapError(`${link}: ${out.reason}`);
      return null;
    }
    // Worlds may share a link dir. A link that resolves to something real
    // outside this world's skill or agent dir belongs to another world: never
    // reap it on retire, never take it over on accept.
    if (existsSync(current) && !isWithin(realOr(current), realOr(dirname(source)))) {
      throw new ReviewError(`${link} points to ${current}, outside this world's ${dirname(source)} (another world's link?); refusing to replace it. Remove it by hand and relink.`);
    }
    // Ours (or dangling): replace it.
    unlinkSync(link);
  } else if (existsSync(link)) {
    throw new ReviewError(refuseReplace(link));
  }
  if (!live) return null;
  symlinkSync(source, link, artifactType === "skill" ? "dir" : "file");
  return link;
}

/** This world's own link could not be removed. Unlike a hand-written file at
 * another type's path, this is never silent. */
class LinkReapError extends ReviewError {}

function refuseReplace(link: string): string {
  return `${link} already exists and is not a symlink; refusing to replace it. Move it aside and relink.`;
}

/** Make the config directory match the repo for every linkable type.
 *
 * `relink` only ever looks at the type being accepted, and a hook or a rule
 * links nowhere, so a skill re-homed to either kept its symlink with nothing
 * behind it and stayed in the skills list. Each of the other types is passed
 * through the same call, which reaps a link whose artifact is gone and leaves a
 * live one alone. */
function relinkAll(world: World, pattern: string, artifactType: ArtifactType): string | null {
  const link = relink(world, pattern, artifactType);
  const failed: string[] = [];
  for (const other of ["skill", "agent"] as const) {
    if (other === artifactType) continue;
    try {
      relink(world, pattern, other);
    } catch (e) {
      // A hand-written directory at the other type's link path is not this
      // pattern's link and is never replaced: nothing to say. Our own link
      // that would not go is.
      if (e instanceof LinkReapError) failed.push(e.message);
    }
  }
  if (failed.length > 0) throw new ReviewError(failed.join("; "));
  return link;
}

// --- repairing a world's links -------------------------------------------------

export interface RelinkItem {
  pattern: string;
  artifact_type: "skill" | "agent";
  link: string;
  /** linked: created (or would be). replaced: a symlink pointing elsewhere was
   * (or would be) swapped. unchanged: already right. refused: a real file or
   * directory sits there and is never replaced. */
  action: "linked" | "replaced" | "unchanged" | "refused";
  detail?: string;
}

export interface StrayLink {
  /** The symlink, inside another world's skill link dir or agents dir. */
  link: string;
  /** Where it resolves, inside this world's target repo. */
  target: string;
  config_dir: string;
}

export interface RelinkWorldResult {
  world: string;
  config_dir: string;
  dry_run: boolean;
  items: RelinkItem[];
  strays: StrayLink[];
}

/** What `relink` would do to a live artifact's link, without writing. */
function plannedLink(link: string, source: string): Pick<RelinkItem, "action" | "detail"> {
  let isLink = false;
  try {
    isLink = lstatSync(link).isSymbolicLink();
  } catch {
    return { action: "linked" };
  }
  if (!isLink) return { action: "refused", detail: refuseReplace(link) };
  const current = resolve(dirname(link), readlinkSync(link));
  if (current === resolve(source)) return { action: "unchanged" };
  return { action: "replaced", detail: `was ${current}` };
}

function realOr(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}

export type ReapOutcome = { kind: "absent" } | { kind: "removed" } | { kind: "kept"; reason: string; owned: boolean; unknown?: boolean };

class OwnershipUnknown extends Error {}

/** `at`, an existing path free of symlinks, as the filesystem spells it:
 * the walk keeps a plain component as the caller wrote it. */
function onDisk(at: string): string {
  try {
    return realpathSync(at);
  } catch (err) {
    throw new OwnershipUnknown(`${at}: ${fsx.errnoCode(err)}`);
  }
}

/** Where absolute path `p` physically leads, walked one component at a time
 * so `..` applies to where the walk has got to, never lexically before it.
 * A missing plain component ends the walk with the rest appended. The part
 * that exists comes back in its on-disk spelling, so two letter cases of one
 * directory on a case-insensitive filesystem compare equal. Any step
 * through an existing non-directory (`file/..`, `file/.`, `file/`), a
 * symlink that dangles or loops, a `.` or `..` past a missing component or
 * out of a directory that cannot be searched, or any other error throws
 * OwnershipUnknown. */
function physicalPath(p: string): string {
  const parts = p.split("/").filter((c) => c !== "");
  const trailingSlash = p.endsWith("/") && parts.length > 0;
  let at = "/";
  let atIsDir = true;
  for (let i = 0; i < parts.length; i++) {
    const c = parts[i]!;
    if (!atIsDir) throw new OwnershipUnknown(`${at} is not a directory`);
    if (c === "." || c === "..") {
      // Asked of the kernel, not computed: a directory without search
      // permission refuses `.` and `..` (EACCES) where dirname() would not.
      const step = `${at === "/" ? "" : at}/${c}`;
      try {
        lstatSync(step);
      } catch (err) {
        throw new OwnershipUnknown(`${step}: ${fsx.errnoCode(err)}`);
      }
      if (c === "..") at = dirname(at);
      continue;
    }
    const next = join(at, c);
    let st;
    try {
      st = lstatSync(next);
    } catch (err) {
      if (fsx.errnoCode(err) !== "ENOENT") throw new OwnershipUnknown(`${next}: ${fsx.errnoCode(err)}`);
      const rest = parts.slice(i + 1);
      if (rest.includes("..") || rest.includes(".")) throw new OwnershipUnknown(`${next} is missing and the path steps through it`);
      return join(onDisk(at), c, ...rest);
    }
    if (!st.isSymbolicLink()) {
      at = next;
      atIsDir = st.isDirectory();
      continue;
    }
    try {
      at = realpathSync(next);
      atIsDir = statSync(at).isDirectory();
    } catch (err) {
      const code = fsx.errnoCode(err);
      throw new OwnershipUnknown(code === "ENOENT" ? `${next} is a dangling symlink` : `${next}: ${code}`);
    }
  }
  if (trailingSlash && !atIsDir) throw new OwnershipUnknown(`${at} is not a directory`);
  return onDisk(at);
}

/** An absolute form of `p` with every `..` left for the physical walk:
 * resolve() and join() would collapse it lexically, across any symlink. */
const unresolved = (p: string): string => (p.startsWith("/") ? p : `${process.cwd()}/${p}`);

/** A world's target as configured, `~` expanded and nothing collapsed. */
function configuredTarget(world: World): string {
  const raw = world.target;
  if (raw === null) return targetRoot(world);
  return raw.startsWith("~/") ? `${paths.expandHome("~")}/${raw.slice(2)}` : paths.expandHome(raw);
}

/** Remove `link` only when it is a symlink whose target physically lies
 * inside `owner` and inside no target of `others` (the other configured
 * worlds' targets) nested there: the longest target holding it owns it.
 * Anything else stays and says why; `owned` marks a link proven ours that
 * still could not be removed, `unknown` one inside `owner` whose owner
 * cannot be told because another target does not resolve. Only a missing
 * link is absent. Never throws. */
export function reapLink(link: string, owner: string, others: string[] = []): ReapOutcome {
  let raw: string;
  try {
    if (!lstatSync(link).isSymbolicLink()) return { kind: "kept", reason: "not a symlink; never removed", owned: false };
    raw = readlinkSync(link);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return { kind: "absent" };
    return { kind: "kept", reason: `cannot read the link: ${fsx.errnoCode(err)}`, owned: false };
  }
  // Joined, not resolved: resolve() would collapse `..` before the walk.
  const target = raw.startsWith("/") ? raw : `${dirname(link)}/${raw}`;
  let where: string;
  let ownerRoot: string;
  try {
    where = physicalPath(target);
    // The owner walks the same way: retiring a world's only skill can remove
    // the skills dir itself.
    ownerRoot = physicalPath(unresolved(owner));
  } catch (err) {
    const why = err instanceof OwnershipUnknown ? err.message : fsx.errnoCode(err);
    return { kind: "kept", reason: `cannot tell where ${raw} leads (${why}); ownership unknown`, owned: false };
  }
  if (!isWithin(where, ownerRoot)) return { kind: "kept", reason: `points to ${raw}, outside ${owner}`, owned: false };
  for (const other of others) {
    let otherRoot: string;
    try {
      otherRoot = physicalPath(unresolved(other));
    } catch (err) {
      // That target could lie anywhere, this link's target included.
      const why = err instanceof OwnershipUnknown ? err.message : fsx.errnoCode(err);
      return { kind: "kept", reason: `cannot tell where the target ${other} leads (${why}); ownership unknown`, owned: false, unknown: true };
    }
    if (otherRoot !== ownerRoot && isWithin(otherRoot, ownerRoot) && isWithin(where, otherRoot)) {
      return { kind: "kept", reason: `points into ${other}, another world's target`, owned: false };
    }
  }
  try {
    unlinkSync(link);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return { kind: "absent" };
    return { kind: "kept", reason: `cannot remove the link: ${fsx.errnoCode(err)}`, owned: true };
  }
  return { kind: "removed" };
}

/** Symlinks in other worlds' skill link dirs and agent dirs that resolve
 * into this world's target repo. Read-only: an operator decides what to
 * remove. */
function strayLinks(world: World, cfg: Config, ownDirs: string[]): StrayLink[] {
  const root = resolve(targetRoot(world));
  const realRoot = realOr(root);
  const dirs = new Map<string, { dir: string; configDir: string }>();
  for (const w of cfg.worlds) {
    if (w.name === world.name) continue;
    const configDir = resolve(worldClaudeConfigDir(w));
    for (const dir of [resolve(worldSkillsLinkDir(w)), join(configDir, "agents")]) {
      const realDir = realOr(dir);
      if (!ownDirs.includes(realDir) && !dirs.has(realDir)) dirs.set(realDir, { dir, configDir });
    }
  }
  const out: StrayLink[] = [];
  for (const { dir, configDir } of [...dirs.values()].sort((a, b) => a.dir.localeCompare(b.dir))) {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      continue;
    }
    for (const name of names) {
      const link = join(dir, name);
      try {
        if (!lstatSync(link).isSymbolicLink()) continue;
        const target = resolve(dirname(link), readlinkSync(link));
        if (isWithin(target, root) || isWithin(realOr(target), realRoot)) out.push({ link, target, config_dir: configDir });
      } catch {
        // gone between readdir and lstat; nothing to report
      }
    }
  }
  return out;
}

/** Repair live skills and agents in their configured link dirs and report
 * links into this world found in other worlds' dirs.
 *
 * Only live artifacts (the file is on disk) are touched: a dead row is left
 * alone here, because reaping a symlink by name could remove one the operator
 * made by hand. Strays are reported, never deleted. A real file or directory at
 * a link path is refused per item, so one hand-written skill does not stop the
 * rest of the repair. */
/** The link type a ledger row is served by: a promoted, loop-owned row whose
 * served type is a skill or an agent. Removal on pull and repair both ask
 * this, so one never recreates what the other removed. */
function servedLinkType(entry: PromotionEntry | undefined): "skill" | "agent" | null {
  if (!entry || entry.status !== "promoted" || entry.external_path) return null;
  // declaredType, not servedType: a re-home to "none" serves no link.
  const atype = declaredType(entry);
  return atype === "skill" || atype === "agent" ? atype : null;
}

export interface RelinkWorldOptions {
  dryRun?: boolean;
  /** "disk" (default): the artifact file is on disk. "head": also committed
   * in HEAD, which pull reconciliation uses so an untracked copy of a dropped
   * artifact is not relinked. */
  liveness?: "disk" | "head";
}

export function relinkWorld(world: World, cfg: Config, opts: RelinkWorldOptions = {}): RelinkWorldResult {
  const ownDir = resolve(worldClaudeConfigDir(world));
  const ownDirs = [resolve(worldSkillsLinkDir(world)), join(ownDir, "agents")].map(realOr);
  const ledger = loadLedger(world);
  const repo = targetRoot(world);
  let headSha: string | null = null;
  const committed = (rel: string): boolean => pullInTree(repo, (headSha ??= pullGitOk(repo, ["rev-parse", "--verify", "HEAD^{commit}"])), rel);
  const items: RelinkItem[] = [];
  for (const pattern of Object.keys(ledger.entries).sort()) {
    const atype = servedLinkType(ledger.entries[pattern]);
    if (!atype) continue;
    const info = artifacts.linkInfo(world, atype, pattern);
    // Live means committed: an untracked copy is not what the ledger serves.
    if (!info || !existsSync(info.full)) continue;
    if (opts.liveness === "head" && !committed(artifacts.artifactRel(world, atype, pattern))) continue;
    const planned = plannedLink(info.link, info.source);
    const item: RelinkItem = { pattern, artifact_type: atype, link: info.link, ...planned };
    if (!opts.dryRun && planned.action !== "unchanged" && planned.action !== "refused") {
      try {
        relink(world, pattern, atype);
      } catch (e) {
        item.action = "refused";
        item.detail = (e as Error).message;
      }
    }
    items.push(item);
  }
  return { world: world.name, config_dir: ownDir, dry_run: Boolean(opts.dryRun), items, strays: strayLinks(world, cfg, ownDirs) };
}

// --- pulling the default branch on a synced machine ---------------------------

export interface KeptLink {
  pattern: string;
  link: string;
  reason: string;
}

export interface PullResult {
  pulled: boolean;
  from: string;
  to: string;
  /** Why nothing moved. Null when it moved or was already up to date. */
  reason: string | null;
  links: RelinkWorldResult | null;
  /** Links of retired, re-homed or missing patterns that were removed. */
  removed: string[];
  /** Links of such patterns left in place, with why. Never deleted. */
  kept: KeptLink[];
  /** Why the branch could not be recorded as ready after links were reconciled, or null. */
  ready_error: string | null;
  /** Something the operator should know that blocked nothing, or null. */
  note: string | null;
  /** Why links were not fully reconciled; neither ready ref was written then. */
  problems: string[];
}

const PULL_LOCAL_TIMEOUT_MS = 60_000;
const PULL_NET_TIMEOUT_MS = 120_000;

/** git in the operator's own checkout: their hooks never fire, no prompt can
 * hang a background worker, and a read never refreshes their index. */
function pullGit(repo: string, args: string[], network = false, url = ""): git.GitResult {
  const timeout = network ? PULL_NET_TIMEOUT_MS : PULL_LOCAL_TIMEOUT_MS;
  const full = ["--no-optional-locks", "-c", "core.hooksPath=/dev/null", ...args];
  const started = Date.now();
  let proc;
  try {
    proc = Bun.spawnSync(["git", ...full], {
      cwd: repo,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      timeout,
    });
  } catch (e) {
    throw new GitError(`git ${shownArgs(args, url).join(" ")} could not start: ${(e as Error).message}`);
  }
  const elapsedMs = Date.now() - started;
  const signal = proc.exitCode === null ? (proc.signalCode ?? null) : null;
  if (signal !== null) throw new GitError(git.signalMessage(shownArgs(args, url), signal, elapsedMs, timeout), redactRemote(proc.stderr.toString(), url));
  return { code: proc.exitCode, stdout: proc.stdout.toString(), stderr: proc.stderr.toString(), signal, elapsedMs, timedOut: false };
}

/** The command as shown in an error: the URL argument, the one after `--`,
 * is named `origin`. The rest is written here and left alone, so a user
 * called `git` cannot mask `git` and a URL spelled `HEAD` cannot rename HEAD. */
function shownArgs(args: string[], url: string): string[] {
  const at = args.indexOf("--") + 1;
  if (!url || at === 0 || args[at] !== url) return args;
  return args.map((a, i) => (i === at ? "origin" : a));
}

function pullFailure(args: string[], res: git.GitResult, url = ""): GitError {
  // Masked before trimming: a secret ending in whitespace no longer matches once trimmed.
  const detail = redactRemote(res.stderr || res.stdout, url).trim() || `exited ${res.code}`;
  return new GitError(`git ${shownArgs(args, url).join(" ")}: ${detail}`, redactRemote(res.stderr, url));
}

function pullGitOk(repo: string, args: string[], network = false): string {
  const res = pullGit(repo, args, network);
  if (res.code !== 0) throw pullFailure(args, res);
  return res.stdout.trim();
}

/** A network call naming the remote by URL. Every failure, including a
 * timeout, is reported with the URL and its credentials redacted. */
function pullRemoteOk(repo: string, url: string, args: string[]): string {
  const res = pullGit(repo, args, true, url);
  if (res.code !== 0) throw pullFailure(args, res, url);
  return res.stdout.trim();
}

/** Exit 1 is "not an ancestor". Any other failure (a missing object, a bad
 * repo) is an error, never read as divergence. */
function pullIsAncestor(repo: string, ancestor: string, descendant: string): boolean {
  const args = ["merge-base", "--is-ancestor", ancestor, descendant];
  const res = pullGit(repo, args);
  if (res.code === 0) return true;
  if (res.code === 1) return false;
  throw pullFailure(args, res);
}

/** Whether `rel` is in the tree of commit `sha`. */
function pullInTree(repo: string, sha: string, rel: string): boolean {
  const path = git.treePath(rel);
  if (path === null) throw new ReviewError(`${JSON.stringify(rel)} is outside the repository`);
  return pullGitOk(repo, ["--literal-pathspecs", "ls-tree", "-z", "--name-only", sha, "--", path]).split("\0").includes(path);
}

/** Move the reconciled tip from `from` to `to` after this machine's own commit
 * on a synced world, once the caller has placed that commit's links. A tip that
 * is not at `from` stays: links there are not known reconciled, and the next
 * pull works from it. Returns why the ref could not be written, or null. */
function advanceReadyTip(world: World, repo: string, from: string, to: string): string | null {
  if (!syncOn(world)) return null;
  try {
    if (git.readReadyTip(repo) === from) git.recordReadyTip(repo, to);
    return null;
  } catch (e) {
    return `${git.READY_TIP_REF} could not be moved to ${to.slice(0, 12)}: ${(e as Error).message}`;
  }
}

class LedgerUnreadable extends ReviewError {
  constructor(readonly what: string, consequence: string, readonly cause_text: string) {
    super(`${what}; ${consequence}: ${cause_text}`);
  }
}

/** The ledger at a commit. Absent is an empty ledger; unreadable throws, so a
 * parse failure never reads as "every row is gone" and reaps every link. */
function pullLedgerAt(world: World, repo: string, sha: string): Ledger {
  const rel = ledgerRel(world);
  if (!pullInTree(repo, sha, rel)) return parseLedger("{}");
  const path = git.treePath(rel)!;
  const text = pullGitOk(repo, ["cat-file", "blob", `${sha}:${path}`]);
  try {
    return parseLedger(text, `${sha}:${path}`);
  } catch (e) {
    throw new LedgerUnreadable(`the ledger at ${sha.slice(0, 12)}:${path} is unreadable`, "not reconciling links", (e as Error).message);
  }
}

/** The branch the remote's HEAD names, or null when it reports no symref. */
function remoteDefault(repo: string, url: string): string | null {
  const out = pullRemoteOk(repo, url, ["ls-remote", "--symref", "--", url, "HEAD"]);
  for (const line of out.split("\n")) {
    const m = /^ref: refs\/heads\/(\S+)\tHEAD$/.exec(line);
    if (m) return m[1]!;
  }
  return null;
}

/** The checked-out branch ref, or null on a detached HEAD. */
function symbolicHead(repo: string): string | null {
  const args = ["symbolic-ref", "-q", "HEAD"];
  const res = pullGit(repo, args);
  if (res.code === 0) return res.stdout.trim();
  if (res.code === 1) return null;
  throw pullFailure(args, res);
}

/** Tracked or staged changes. Untracked files are not counted: a
 * fast-forward that would overwrite one refuses on its own. */
function trackedChanges(repo: string): string[] {
  const args = ["status", "--porcelain", "-z", "--untracked-files=no"];
  const res = pullGit(repo, args);
  if (res.code !== 0) throw pullFailure(args, res);
  const recs = res.stdout.split("\0");
  const out: string[] = [];
  for (let i = 0; i < recs.length; i++) {
    const rec = recs[i]!;
    if (rec.length <= 3) continue;
    out.push(rec.slice(3));
    // With -z a rename or copy is followed by its source path as a record of its own.
    if (rec[0] === "R" || rec[0] === "C" || rec[1] === "R" || rec[1] === "C") i++;
  }
  return out;
}

function dirtyReason(paths: string[]): string {
  return `uncommitted changes in ${paths.slice(0, 5).join(", ")}${paths.length > 5 ? ` and ${paths.length - 5} more` : ""}`;
}

type PullPhase = "fetched" | "reaped";
let pullProbe: ((repo: string, phase: PullPhase) => void) | null = null;

/** Test seam: runs after the fetch and before the ancestry check and the
 * pre-merge recheck, so a test can change the checkout mid-pull. */
export function setPullProbe(fn: ((repo: string, phase: PullPhase) => void) | null): void {
  pullProbe = fn;
}

/** A row that served a linkable artifact at the old commit and does not serve
 * the same one at the new commit, by the ledger and the new commit's tree,
 * never by what is on disk. Returns the old type, or null. */
function droppedLinkType(world: World, repo: string, to: string, before: PromotionEntry, after: PromotionEntry | undefined): "skill" | "agent" | null {
  const oldType = servedLinkType(before);
  if (!oldType) return null;
  return servedAt(world, repo, to, oldType, before.pattern, after) ? null : oldType;
}

/** Whether commit `to` serves `pattern` as `atype`: its ledger row says so and
 * its tree has the artifact. */
function servedAt(world: World, repo: string, to: string, atype: "skill" | "agent", pattern: string, after: PromotionEntry | undefined): boolean {
  return servedLinkType(after) === atype && pullInTree(repo, to, artifacts.artifactRel(world, atype, pattern));
}

interface LinkCandidate {
  pattern: string;
  link: string;
  /** Found by listing the link dirs, not named by a ledger. */
  scanned: boolean;
}

/** Every entry in this world's link dirs that commit `to` does not serve, for
 * a pull with no earlier ledger to diff against. `reapLink` still decides
 * ownership, so an entry that is not ours stays. Never throws: a dir or an
 * entry that cannot be checked is a problem line and the rest still runs. */
function unservedLinks(world: World, repo: string, to: string, after: Ledger): { candidates: LinkCandidate[]; problems: string[] } {
  const out: LinkCandidate[] = [];
  const problems: string[] = [];
  const dirs: { atype: "skill" | "agent"; dir: string; suffix: string }[] = [
    { atype: "skill", dir: worldSkillsLinkDir(world), suffix: "" },
    { atype: "agent", dir: join(worldClaudeConfigDir(world), "agents"), suffix: ".md" },
  ];
  for (const { atype, dir, suffix } of dirs) {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch (err) {
      if (fsx.errnoCode(err) === "ENOENT") continue;
      problems.push(`cannot list ${dir}: ${fsx.errnoCode(err) ?? (err as Error).message}`);
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(suffix)) continue;
      const pattern = name.slice(0, name.length - suffix.length);
      // Not a slug: nothing the loop could have linked.
      if (!isSlug(pattern)) continue;
      const row = Object.hasOwn(after.entries, pattern) ? after.entries[pattern] : undefined;
      try {
        if (!servedAt(world, repo, to, atype, pattern, row)) out.push({ pattern, link: join(dir, name), scanned: true });
      } catch (err) {
        problems.push(`cannot check ${join(dir, name)}: ${(err as Error).message}`);
      }
    }
  }
  return { candidates: out, problems };
}

/** Fast-forward the target's default branch to the remote's and reconcile links.
 *
 * The caller holds the worker lock. The default branch is the one the remote's
 * HEAD names, never a guess. Nothing moves unless that branch is checked out,
 * the tree has no tracked or staged change, and the fetched commit descends
 * from the current one. The fetch writes only a private ref and the only write
 * to the checkout is a fast-forward to the exact fetched commit, with the
 * operator's merge options, autostash and ignored-file overwrite all off. */
export function pullDefault(world: World, cfg: Config): PullResult {
  const repo = targetRoot(world);
  const from = pullGitOk(repo, ["rev-parse", "--verify", "HEAD^{commit}"]);
  const still = (reason: string | null, to = from): PullResult => ({ pulled: false, from, to, reason, links: null, removed: [], kept: [], ready_error: null, note: null, problems: [] });

  // By URL: a fetch from the named remote applies its configured refspecs and
  // pruning to refs/remotes/origin/*, which are the operator's.
  const url = pullGitOk(repo, ["remote", "get-url", "origin"]);
  const branch = remoteDefault(repo, url);
  if (branch === null) return still("origin reports no HEAD branch; not guessing the default branch");
  const want = `refs/heads/${branch}`;
  const symref = symbolicHead(repo);
  // Reads keep the ready branch until a pull reaches the new one; recording it
  // here would point every read at a branch this checkout may not have.
  const ready = git.readOriginHead(repo);
  if (ready !== null && ready !== branch && symref !== want) {
    git.recordPendingOriginHead(repo, branch);
    return still(`origin's default branch changed from ${ready} to ${branch}; check out ${branch} in ${repo}`);
  }
  if (symref !== want) {
    const what = symref === null ? "a detached HEAD is checked out" : `branch ${symref.replace(/^refs\/heads\//, "")} is checked out`;
    return still(`${what}, not the default branch ${branch}`);
  }
  const dirty = trackedChanges(repo);
  if (dirty.length > 0) return still(dirtyReason(dirty));

  /** Mark `branch` ready at `tip`, whose links were fully reconciled: the
   * ready tip and the ready branch, together, only if `branch` is still what
   * is checked out at `tip`. Returns why not, or null once recorded. */
  const markReady = (tip: string): string | null => {
    const symrefNow = symbolicHead(repo);
    if (symrefNow !== want) return `checkout changed while pulling: branch is now ${symrefNow ?? "a detached HEAD"}, not ${branch}`;
    const headNow = pullGitOk(repo, ["rev-parse", "--verify", "HEAD^{commit}"]);
    if (headNow !== tip) return `checkout changed while pulling: HEAD moved from ${tip} to ${headNow}`;
    try {
      git.recordReady(repo, branch, tip);
    } catch (e) {
      return `could not record ${branch} as origin's default branch: ${(e as Error).message}`;
    }
    return null;
  };

  const pullRef = `refs/sil/pull/${branch}`;
  // --refmap= keeps only the explicit destination, even when the URL string
  // also names a configured remote with its own fetch mappings.
  pullRemoteOk(repo, url, ["fetch", "--refmap=", "--no-tags", "--no-prune", "--no-recurse-submodules", "--no-write-fetch-head", "--no-auto-maintenance", "--", url, `+${want}:${pullRef}`]);
  const to = pullGitOk(repo, ["rev-parse", "--verify", `${pullRef}^{commit}`]);
  pullProbe?.(repo, "fetched");
  // Links follow the ready branch, and a checkout alone moves none of them.
  const switching = ready !== null && ready !== branch;
  const level = to === from;
  // Where links were last reconciled. Not HEAD after the operator's own
  // fast-forward, or after an accept whose link step failed.
  const tip = git.readReadyTip(repo);
  // No recorded tip (a fresh clone, or a checkout from before the tip was
  // recorded) is never level with anything: it gets the full pass below.
  if (level && !switching && tip === to) return still(markReady(to));
  if (!level && !pullIsAncestor(repo, from, to)) {
    const ahead = pullIsAncestor(repo, to, from);
    return still(ahead ? `${branch} is ahead of origin's ${branch}; nothing to pull` : `${branch} and origin's ${branch} have diverged`, to);
  }
  const after = pullLedgerAt(world, repo, to);
  // Without a tip there is nothing reconciled to diff from, and a switch
  // moves to a branch whose history may never have served what the links
  // point at: both get the scan below, which checks every link against what
  // HEAD serves. Only a pull on the same ready branch diffs from its tip.
  const base = switching ? null : tip;
  /** Why the recorded tip's ledger could not be diffed from, when it could not. */
  let fallback: string | null = null;
  let before: Ledger | null = null;
  if (base !== null) {
    try {
      before = pullLedgerAt(world, repo, base);
    } catch (e) {
      if (!(e instanceof LedgerUnreadable)) throw e;
      // No rows to diff is not "every row is gone": the pass below asks only what the new HEAD serves.
      fallback = `${e.what}: ${e.cause_text}`;
    }
  }
  const candidates: LinkCandidate[] = [];
  const problems: string[] = [];
  if (before === null) {
    const scan = unservedLinks(world, repo, to, after);
    candidates.push(...scan.candidates);
    problems.push(...scan.problems);
  } else {
    for (const pattern of Object.keys(before.entries).sort()) {
      const atype = droppedLinkType(world, repo, to, before.entries[pattern]!, Object.hasOwn(after.entries, pattern) ? after.entries[pattern] : undefined);
      if (!atype) continue;
      const info = artifacts.linkInfo(world, atype, pattern);
      if (info) candidates.push({ pattern, link: info.link, scanned: false });
    }
  }

  // Bound to what was checked. An operator git command between this recheck
  // and the merge is a residual race, accepted: the worker lock cannot cover it.
  const symrefNow = symbolicHead(repo);
  if (symrefNow !== want) return still(`checkout changed while pulling: branch is now ${symrefNow ?? "a detached HEAD"}, not ${branch}`, to);
  const headNow = pullGitOk(repo, ["rev-parse", "--verify", "HEAD^{commit}"]);
  if (headNow !== from) return still(`checkout changed while pulling: HEAD moved from ${from} to ${headNow}`, to);
  const dirtyNow = trackedChanges(repo);
  if (dirtyNow.length > 0) return still(`checkout changed while pulling: ${dirtyReason(dirtyNow)}`, to);

  if (!level) {
    const merge = pullGit(repo, [
      "-c", `branch.${branch}.mergeOptions=`,
      "-c", "merge.autoStash=false",
      "merge", "--ff-only", "--no-squash", "--no-autostash", "--no-overwrite-ignore", "--no-stat", to,
    ]);
    if (merge.code !== 0) return still(`fast-forward refused: ${(merge.stderr || merge.stdout).trim() || `exited ${merge.code}`}`, to);
    const now = pullGitOk(repo, ["rev-parse", "--verify", "HEAD^{commit}"]);
    if (now !== to) throw new GitError(`after merge --ff-only ${to}, HEAD is ${now}`);
  }

  // A world nested inside this target shares link dirs: reapLink weighs every
  // other configured target, as configured, so no path is collapsed lexically.
  const root = configuredTarget(world);
  const others = cfg.worlds.filter((w) => w.name !== world.name).map(configuredTarget);
  const reaped: { pattern: string; link: string }[] = [];
  const kept: KeptLink[] = [];
  for (const { pattern, link, scanned } of candidates) {
    const out = reapLink(link, root, others);
    if (out.kind === "removed") reaped.push({ pattern, link });
    // A scanned entry that is not ours was never a candidate: not worth a
    // line. One that may be ours, were another target readable, is.
    else if (out.kind === "kept" && (out.owned || out.unknown || !scanned)) kept.push({ pattern, link, reason: out.reason });
    // Unknown too: not reconciled, so readiness waits and the next pull scans again.
    if (out.kind === "kept" && (out.owned || out.unknown)) problems.push(`${link}: ${out.reason}`);
  }
  pullProbe?.(repo, "reaped");
  const links = relinkWorld(world, cfg, { liveness: "head" });
  const gone: string[] = [];
  for (const { pattern, link } of reaped) {
    try {
      lstatSync(link);
      kept.push({ pattern, link, reason: "relinked by the repair pass" });
    } catch (err) {
      if (fsx.errnoCode(err) !== "ENOENT") throw err;
      gone.push(link);
    }
  }
  for (const item of links.items) {
    if (item.action === "refused") problems.push(`${item.link}: ${item.detail ?? "not linked"}`);
  }
  const note = fallback === null ? null : `fallback reconciliation (${fallback}): removed ${gone.length}, kept ${kept.length}`;
  // Readiness is both refs or neither, and only after a full reconciliation:
  // with problems the next pull, level or not, runs it again. After
  // reconciliation, so a bookkeeping failure cannot skip it.
  return { pulled: !level, from, to, reason: null, links, removed: gone, kept, ready_error: problems.length === 0 ? markReady(to) : null, note, problems };
}

export { requireCurator } from "@sil/core";
export { INLINE_TYPES, type InlineType, register, type RegisterOptions, type RegisterResult } from "./register.ts";

// Kept on this module's surface for its existing callers; the code lives in core.
export { redactRemote };
