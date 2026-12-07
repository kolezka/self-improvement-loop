import { fsx, type PromotionEntry, type World } from "@sil/core";
import { loadLedger, saveLedger } from "@sil/store";
import { lstatSync, readlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { artifactRel, linkInfo, removeArtifact, writeArtifact } from "./artifacts.ts";
import type { SplitChild } from "./escalation.ts";
import * as git from "./git.ts";

function pathExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (e) {
    if (fsx.errnoCode(e) === "ENOENT") return false;
    throw e;
  }
}

/** A split creates skills, not revisions of pre-existing skill directories. */
export function skillSplitChildProblem(world: World, repo: string, base: string, pattern: string): string | null {
  const dir = git.treePath(dirname(artifactRel(world, "skill", pattern)));
  if (!dir) return `split child skill directory is outside the repository: ${pattern}`;
  const tracked = git.git(repo, ["--literal-pathspecs", "ls-tree", "-z", base, "--", dir]);
  if (tracked || pathExists(join(repo, dir))) return `split child skill directory already exists: ${dir}`;
  const { link } = linkInfo(world, "skill", pattern)!;
  if (pathExists(link)) return `split child skill link already exists: ${link}`;
  return null;
}

export function skillSplitParentProblem(world: World, repo: string, base: string, pattern: string): string | null {
  const { link, source, full } = linkInfo(world, "skill", pattern)!;
  const rel = artifactRel(world, "skill", pattern);
  if (!isRegularSkillFile(repo, base, rel) || !lstatSync(full, { throwIfNoEntry: false })?.isFile()) {
    return `the split parent is not a regular managed SKILL.md: ${rel}`;
  }
  if (pathExists(link)) {
    if (!lstatSync(link).isSymbolicLink() || resolve(dirname(link), readlinkSync(link)) !== resolve(source)) {
      return `the split parent skill link is not managed by this world: ${link}`;
    }
  }
  // A symlink or submodule may depend on the file or link this split removes.
  const path = git.treePath(rel)!;
  const entries = git.git(repo, ["--literal-pathspecs", "ls-tree", "-r", "-z", base, "--", dirname(path)]);
  for (const entry of entries.split("\0").filter(Boolean)) {
    const support = entry.slice(entry.indexOf("\t") + 1);
    if (support !== path && !/^100(?:644|755) blob /.test(entry)) {
      return `the split cannot safely preserve parent support path: ${support}`;
    }
  }
  return null;
}

export function stageSkillSplit(
  world: World, repo: string, branch: string, baseRef: string, base: string, ledgerRel: string,
  parent: PromotionEntry, children: SplitChild[], reasons: string[],
): void {
  git.withNewProposal(repo, branch, baseRef, (tree) => {
    if (git.git(tree, ["rev-parse", "HEAD"]) !== base) throw new Error("split base changed during drafting");
    const parentProblem = skillSplitParentProblem(world, repo, base, parent.pattern);
    if (parentProblem) throw new Error(parentProblem);
    const ledgerPath = join(tree, ledgerRel);
    const ledger = loadLedger(ledgerPath);
    ledger.entries[parent.pattern] = parent;
    const paths = children.map(({ pattern, body }, i) => {
      const problem = skillSplitChildProblem(world, repo, base, pattern);
      if (problem) throw new Error(problem);
      const path = artifactRel(world, "skill", pattern);
      writeArtifact(world, "skill", pattern, body, tree);
      ledger.entries[pattern] = {
        pattern, status: "staged", artifact_type: "skill", served_by: { type: "skill", path },
        promoted_at_count: 0, rejected_at_count: 0, promoted_at: null, revised_at: null,
        last_updated: parent.last_updated, revisions: 0, commit: null, feedback: null, judge_reason: reasons[i],
      };
      return path;
    });
    const removed = removeArtifact(world, "skill", parent.pattern, tree);
    if (!removed) throw new Error("the split parent is missing from the proposal base");
    saveLedger(ledgerPath, ledger);
    git.git(tree, ["add", "--", removed, ledgerRel, ...paths]);
    git.git(tree, ["commit", "-qm", `feat(skill): split ${parent.pattern} (auto, gated)`]);
  });
}

export function isRegularSkillFile(repo: string, sha: string, rel: string): boolean {
  const path = git.treePath(rel);
  if (!path) return false;
  const entry = git.git(repo, ["--literal-pathspecs", "ls-tree", "-z", sha, "--", path]);
  return /^100(?:644|755) blob /.test(entry);
}

export function preservedSkillFiles(repo: string, sha: string, rel: string): string[] {
  const path = git.treePath(rel);
  if (!path) return [];
  return git.git(repo, ["--literal-pathspecs", "ls-tree", "-r", "--name-only", "-z", sha, "--", dirname(path)])
    .split("\0").filter((file) => file && file !== path);
}
