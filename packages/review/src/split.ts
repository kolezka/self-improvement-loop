import { type Config, type Ledger, type PromotionEntry, ReviewError, servesFile, type World } from "@sil/core";
import { artifacts, distinctSkillDrafts, git, isRegularSkillFile, lintSkill, preservedSkillFiles, skillSplitChildProblem, skillSplitParentProblem, splitChildBodies, splitRulesText } from "@sil/curriculum";
import { parseLedger } from "@sil/store";
import { isDeepStrictEqual } from "node:util";
import { ledgerRel, type Snapshot, showStrict } from "./snapshot.ts";

export function reviewedSplit(world: World, cfg: Config, snap: Snapshot, entry: PromotionEntry): { children: PromotionEntry[]; body: string } {
  const evaluation = entry.proposal_evaluation;
  const { pattern, repo, base_sha: base, branch_sha: head } = snap;
  const type = entry.artifact_type;
  if (entry.status !== "staged" || (type !== "rule" && type !== "skill") || entry.split_accepted_at || evaluation?.kind !== "split" || evaluation.parent !== pattern || evaluation.children.length < 2 || evaluation.children.length > (type === "skill" ? 2 : 3) || new Set(evaluation.children).size !== evaluation.children.length || evaluation.children.some((child) => !child.startsWith(`${pattern}-`))) {
    throw new ReviewError("the split does not identify a complete set of children");
  }
  if (!git.isAncestor(repo, base, head)) throw new ReviewError("the split base changed; reject and regenerate the split");
  const ledgerPath = ledgerRel(world);
  const parentPath = artifacts.artifactRel(world, type, pattern);
  const expected = new Set([ledgerPath, parentPath, ...evaluation.children.map((name) => artifacts.artifactRel(world, type, name))].map(git.treePath));
  const changed = git.git(repo, ["diff", "--no-renames", "--name-only", "-z", base, head]).split("\0").filter(Boolean);
  if (expected.has(null) || changed.length !== expected.size || changed.some((path) => !expected.has(path))) {
    throw new ReviewError("the split must change only the parent, every child and the ledger; support files must remain untouched");
  }

  const live = parseLedger(showStrict(repo, base, ledgerPath, "the live ledger").text);
  const proposed = parseLedger(showStrict(repo, head, ledgerPath, "the proposed ledger").text);
  const parent = live.entries[pattern];
  if (parent?.pattern !== pattern || parent.status !== "promoted" || parent.origin === "inline" || parent.external_path || parent.artifact_type !== type || !servesFile(parent, type, parentPath)) throw new ReviewError(`the split parent is no longer a live managed ${type}`);
  const expectedParent = { ...parent, status: "staged", promoted_at_count: entry.promoted_at_count, last_updated: entry.last_updated, escalation_proposal: "split", proposal_evaluation: evaluation };
  if (!isDeepStrictEqual(entry, expectedParent) || entry.promoted_at_count < parent.promoted_at_count) {
    throw new ReviewError("the split changes the live parent's history or ownership");
  }
  const children = evaluation.children.map((name) => {
    if (Object.hasOwn(live.entries, name)) throw new ReviewError(`split child already exists: ${name}`);
    if (git.refExists(repo, `refs/heads/${git.branchName(world.name, name)}`)) throw new ReviewError(`split child already has a proposal: ${name}`);
    const child = proposed.entries[name];
    if (child?.pattern !== name || child.status !== "staged" || child.origin === "inline" || child.external_path || child.artifact_type !== type || !servesFile(child, type, artifacts.artifactRel(world, type, name)) || child.escalation_proposal || child.split_accepted_at) throw new ReviewError(`split child is not a staged ${type}: ${name}`);
    return child;
  });
  const owns = new Set([pattern, ...evaluation.children]);
  for (const name of new Set([...Object.keys(live.entries), ...Object.keys(proposed.entries)])) {
    if (!owns.has(name) && JSON.stringify(live.entries[name]) !== JSON.stringify(proposed.entries[name])) throw new ReviewError(`split changes unrelated ledger row: ${name}`);
  }
  if (type === "skill") {
    const parentProblem = skillSplitParentProblem(world, repo, base, pattern);
    if (parentProblem) throw new ReviewError(parentProblem);
    const old = showStrict(repo, base, parentPath, "the live skill").text;
    if (showStrict(repo, head, parentPath, "the split parent skill").found) throw new ReviewError("the split keeps the parent SKILL.md");
    const bodies = children.map((child) => {
      const problem = skillSplitChildProblem(world, repo, base, child.pattern);
      if (problem) throw new ReviewError(problem);
      const path = artifacts.artifactRel(world, type, child.pattern);
      if (!isRegularSkillFile(repo, head, path)) throw new ReviewError(`split child is not a regular SKILL.md: ${path}`);
      const { text } = showStrict(repo, head, path, "the proposed child skill");
      const problems = lintSkill(text, child.pattern);
      if (problems.length) throw new ReviewError(`invalid split child ${child.pattern}: ${problems.join("; ")}`);
      return { path, text };
    });
    if (!distinctSkillDrafts(bodies.map(({ text }) => text))) throw new ReviewError("split skills must have distinct triggers and bodies");
    const preserved = preservedSkillFiles(repo, base, parentPath);
    const support = preserved.length ? `\n\nParent support files stay in place:\n${preserved.join("\n")}` : "";
    return { children, body: `Replace ${parentPath}:\n${old}\n\nWith:\n${bodies.map(({ path, text }) => `${path}:\n${text}`).join("\n\n")}${support}` };
  }
  const before = showStrict(repo, base, parentPath, "the live rules").text;
  const after = showStrict(repo, head, parentPath, "the proposed rules").text;
  const old = artifacts.ruleBulletInText(artifacts.splitManagedBlock(before)[1], pattern);
  const bodies = splitChildBodies(after, evaluation.children);
  if (!old || bodies.some(({ pattern: child, body }) => !body || artifacts.ruleBulletInText(before, child)) || splitRulesText(before, pattern, bodies) !== after) {
    throw new ReviewError("the split does not replace only the parent with every reviewed child");
  }
  const size = (text: string) => artifacts.splitManagedBlock(text)[1].trim().length;
  const cap = cfg.promotion.max_total_rule_chars;
  if (cap > 0 && size(after) > Math.max(cap, size(before))) throw new ReviewError(`the split exceeds the ${cap}-character rule budget`);
  return { children, body: `Replace ${pattern}:\n${old}\n\nWith:\n${bodies.map(({ pattern: name, body }) => `${name}: ${body}`).join("\n")}` };
}

export function publishSplitChildren(ledger: Ledger, children: PromotionEntry[], now: string, commit: string): void {
  for (const child of children) {
    ledger.entries[child.pattern] = { ...child, status: "promoted", promoted_at: now, revised_at: now, commit, last_updated: now };
  }
}
