// sil review: list, show, accept, reject, rehome, retire, delete staged artifacts.
// sil skill-patch stage: propose a diff to a skill in the world's patch_repo.

import { readFileSync } from "node:fs";
import type { ArtifactType } from "@sil/core";
import { loadConfig, worldNamed } from "@sil/core";
import { resolveWorld } from "../common.ts";
import { defaultDeps, type Deps } from "../deps.ts";

export interface ReviewListOptions {
  world?: string;
}

export function cmdReviewList(opts: ReviewListOptions, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const world = resolveWorld(cfg, opts.world);
  const items = deps.review.queue(world, cfg);
  if (items.length === 0) {
    console.log(`no staged reviews for world ${world.name}`);
    return 0;
  }
  for (const it of items) {
    // A skill-patch names the file it would change in the other repo instead
    // of a count: it is merged by a pull request there, not by evidence here.
    const tail = it.patch_target ? `patch=${it.patch_target}` : `count=${String(it.count).padEnd(3)}`;
    console.log(`${it.pattern.padEnd(30)} ${it.artifact_type.padEnd(6)} ${tail} branch=${it.branch}`);
  }
  return 0;
}

export interface ReviewShowOptions {
  world?: string;
  diff?: boolean;
  json?: boolean;
}

export function cmdReviewShow(pattern: string, opts: ReviewShowOptions, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const world = resolveWorld(cfg, opts.world);
  const detail = deps.review.detail(world, cfg, pattern);
  const isPatch = detail.artifact_type === "skill-patch";
  if (opts.json) {
    const out = isPatch ? deps.review.skillPatchView(world, cfg, pattern) : detail;
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    return 0;
  }
  if (opts.diff) {
    const d = deps.review.diff(world, cfg, pattern);
    if (isPatch) {
      // Exactly the unified diff, so `git apply` can read the output as is.
      process.stdout.write(d.diff);
      return 0;
    }
    console.log(d.diff);
    console.log(`\nreviewed_state: ${d.reviewed_state}`);
    return 0;
  }
  console.log(`pattern: ${detail.pattern}`);
  console.log(`type: ${detail.artifact_type}  path: ${detail.artifact_path}`);
  if (detail.patch_target) console.log(`patch: ${detail.patch_target}`);
  console.log(`branch: ${detail.branch}  count: ${detail.count}`);
  console.log(`reviewed_state: ${detail.reviewed_state}`);
  if (detail.accept_blocked) console.log(`accept blocked: ${detail.accept_blocked}`);
  console.log();
  console.log(detail.body);
  return 0;
}

export interface ReviewAcceptOptions {
  world: string;
  reviewedState: string;
}

export function cmdReviewAccept(pattern: string, opts: ReviewAcceptOptions, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  const out = deps.review.accept(world, cfg, pattern, opts.reviewedState);
  const what = out.status === "retired" ? "retired" : out.artifact_type === "skill-patch" ? "recorded the accepted skill-patch" : "accepted";
  console.log(`${what} ${pattern} in world ${world.name}`);
  // The local merge stands; the remote half did not, and the human must see why.
  if (out.remote_error) process.stderr.write(`warning: ${out.remote_error}\n`);
  if (out.link_error) process.stderr.write(`warning: link: ${out.link_error}\n`);
  if (out.ready_tip_error) process.stderr.write(`warning: ${out.ready_tip_error}\n`);
  return 0;
}

export interface ReviewRejectOptions {
  world: string;
  reviewedState?: string;
}

export function cmdReviewReject(pattern: string, opts: ReviewRejectOptions, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  const out = deps.review.reject(world, cfg, pattern, { reviewedState: opts.reviewedState });
  // Exit 0 either way, as accept does: the rejection stands locally. Only
  // origin lacks it, and that is the line the human must read.
  if (out.ready_tip_error) process.stderr.write(`warning: ${out.ready_tip_error}\n`);
  if (out.remote_error) {
    process.stderr.write(`rejected ${pattern} locally in world ${world.name}; publish failed: ${out.remote_error}\n`);
    return 0;
  }
  console.log(`rejected ${pattern} in world ${world.name}`);
  return 0;
}

export interface ReviewRehomeOptions {
  world: string;
  type: ArtifactType;
  yes?: boolean;
}

export function cmdReviewRehome(pattern: string, opts: ReviewRehomeOptions, deps: Deps = defaultDeps): number {
  // `--type none` is a retirement wearing another name: it takes the artifact
  // out of service. Same confirmation as `sil review retire`.
  if (opts.type === "none" && !opts.yes) {
    console.error("error: sil review rehome --type none removes the artifact: pass --yes to confirm");
    return 2;
  }
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  // Re-home stages a branch too. "rehomed" read as done, so the old artifact
  // stayed live and the branch sat in the queue with nobody expecting it.
  const out = deps.review.rehome(world, cfg, pattern, opts.type);
  console.log(`staged the re-home of ${pattern} to ${opts.type} on ${out.branch} in world ${world.name}`);
  console.log(`accept it to apply the move: sil review show ${pattern} --world ${world.name}`);
  return 0;
}

export interface ReviewRetireOptions {
  world: string;
  yes?: boolean;
}

export function cmdReviewRetire(pattern: string, opts: ReviewRetireOptions, deps: Deps = defaultDeps): number {
  if (!opts.yes) {
    console.error("error: sil review retire needs --yes to confirm");
    return 2;
  }
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  // Retire only stages a branch. Saying "retired" here read as done, so the
  // artifact stayed live until somebody accepted the branch as well.
  const out = deps.review.retire(world, cfg, pattern);
  console.log(`staged the retirement of ${pattern} on ${out.branch} in world ${world.name}`);
  console.log(`accept it to remove the artifact: sil review show ${pattern} --world ${world.name}`);
  return 0;
}

export interface ReviewDeleteOptions {
  world: string;
  yes?: boolean;
}

export function cmdReviewDelete(pattern: string, opts: ReviewDeleteOptions, deps: Deps = defaultDeps): number {
  if (!opts.yes) {
    console.error("error: sil review delete needs --yes to confirm");
    return 2;
  }
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  const out = deps.review.remove(world, cfg, pattern);
  console.log(`deleted ${pattern} in world ${world.name} (${out.commit})`);
  if (out.branch_deleted) console.log(`discarded the staged branch ${out.branch_deleted}`);
  if (out.removed) console.log(`removed ${out.removed}`);
  if (out.kept) console.log(`left the inline file in place: ${out.kept}`);
  if (out.ready_tip_error) process.stderr.write(`warning: ${out.ready_tip_error}\n`);
  if (out.remote_error) process.stderr.write(`warning: deleted locally; publish failed: ${out.remote_error}\n`);
  return 0;
}

export interface SkillPatchStageOptions {
  world: string;
  target: string;
  file: string;
  rationale: string;
  pattern?: string;
  evidence?: string[];
  json?: boolean;
}

export function cmdSkillPatchStage(opts: SkillPatchStageOptions, deps: Deps = defaultDeps): number {
  const cfg = loadConfig();
  const world = worldNamed(cfg, opts.world);
  const revised = readFileSync(opts.file, "utf8");
  const out = deps.review.stageSkillPatch(world, cfg, {
    target: opts.target,
    revised,
    rationale: opts.rationale,
    evidence: opts.evidence ?? [],
    ...(opts.pattern ? { pattern: opts.pattern } : {}),
  });
  if (opts.json) {
    process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    return 0;
  }
  console.log(`staged skill-patch ${out.pattern} for ${out.patch.repo}:${out.patch.target_path} on ${out.branch} in world ${world.name}`);
  console.log(`review it: sil review show ${out.pattern} --world ${world.name} --json`);
  return 0;
}
