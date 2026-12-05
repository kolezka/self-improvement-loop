// The immutable revisions behind one rendered review, and the digest that binds
// accept to them.

import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { GitError, StateReadError, type ArtifactType, type PromotionEntry, servedType, type World } from "@sil/core";
import { artifacts, branchName, git } from "@sil/curriculum";
import { parseLedger } from "@sil/store";

// A digest of the rendered review. The prefix keeps the hash domain-separated:
// nothing else in this project hashes the same JSON for a different purpose.
export const DIGEST_PREFIX = "sil.accept.review-state\n";

export interface Snapshot {
  world: string;
  repo: string;
  pattern: string;
  branch: string;
  branch_sha: string;
  base_ref: string;
  base_sha: string;
  reviewed_state: string;
}

export function ledgerRel(world: World): string {
  return world.layout.ledger.replace(/^\/+|\/+$/g, "");
}

/** Resolve the moving refs once and bind their commits together.
 *
 * Everything downstream reads through the commit, never the branch name. A
 * caller that hashed the branch and then read the body through the moving ref
 * could describe one revision while rendering another. */
export function snapshot(world: World, repo: string, defaultRef: string, pattern: string): Snapshot {
  const branch = branchName(world.name, pattern);
  const branchSha = git.git(repo, ["rev-parse", "--verify", `${branch}^{commit}`], { check: false });
  const baseSha = git.git(repo, ["rev-parse", "--verify", `${defaultRef}^{commit}`], { check: false });
  let digest = "";
  if (branchSha && baseSha) {
    // Keys inserted in sorted order and no separator whitespace, so the digest
    // matches the canonical form byte for byte across implementations.
    const fields: Record<string, unknown> = {
      base_ref: defaultRef,
      base_sha: baseSha,
      branch,
      branch_sha: branchSha,
    };
    // A skill-patch binds its own content too, so accepting a restaged patch
    // with a different base or diff is refused even if the branch were reused.
    const patch = patchFields(world, repo, branchSha, pattern);
    Object.assign(fields, { pattern, ...(patch ? { patch } : {}), repo: resolve(repo), version: 1, world: world.name });
    const canonical = JSON.stringify(fields);
    digest = createHash("sha256").update(DIGEST_PREFIX + canonical, "utf8").digest("hex");
  }
  return {
    world: world.name,
    repo,
    pattern,
    branch,
    branch_sha: branchSha,
    base_ref: defaultRef,
    base_sha: baseSha,
    reviewed_state: digest,
  };
}

/** The skill-patch fields that feed `reviewed_state`, or null when the branch
 * carries no skill-patch record. Unparseable records hash as their raw text,
 * so show and accept still refuse them on their own. */
function patchFields(world: World, repo: string, sha: string, pattern: string): Record<string, string> | null {
  const { found, text } = git.show(repo, sha, artifacts.artifactRel(world, "skill-patch", pattern));
  if (!found) return null;
  const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");
  try {
    const p = (JSON.parse(text) as { patch?: Record<string, unknown> }).patch ?? {};
    return {
      base_blob: String(p["base_blob"] ?? ""),
      base_commit: String(p["base_commit"] ?? ""),
      diff_sha256: sha256(String(p["diff"] ?? "")),
      repo: String(p["repo"] ?? ""),
      target_path: String(p["target_path"] ?? ""),
    };
  } catch {
    return { raw_sha256: sha256(text) };
  }
}

/** For a strict read: `rel` at commit `sha`, with any git failure raised as
 * StateReadError naming only `what` and the commit. */
export function showStrict(repo: string, sha: string, rel: string, what: string): git.ShowResult {
  try {
    return git.showAtCommit(repo, sha, rel);
  } catch (err) {
    if (err instanceof GitError) throw new StateReadError(`${what} at ${sha.slice(0, 12)} cannot be read: ${err.message}`);
    throw err;
  }
}

/** This pattern's ledger row as committed at `ref`, or null when unreadable.
 *
 * Tolerant by default, for accept, reject, remove and the curriculum, which
 * treat an unknown ledger as "do the work". `strict` is for a review shown as
 * complete: no ledger at that commit is still null, but a ledger that is there
 * and cannot be read or parsed raises StateReadError rather than guessing the
 * artifact type. One parser either way. */
export function branchEntry(world: World, repo: string, ref: string, pattern: string, opts: { strict?: boolean } = {}): PromotionEntry | null {
  const rel = ledgerRel(world);
  if (opts.strict) {
    const shown = showStrict(repo, ref, rel, `the ledger ${rel}`);
    if (!shown.found) return null;
    try {
      return parseLedger(shown.text, rel).entries[pattern] ?? null;
    } catch {
      throw new StateReadError(`the ledger ${rel} at ${ref.slice(0, 12)} is not a valid ledger`);
    }
  }
  const { found, text } = git.show(repo, ref, rel);
  if (!found) return null;
  try {
    return parseLedger(text, ref).entries[pattern] ?? null;
  } catch {
    // A malformed ledger is an unknown ledger.
    return null;
  }
}

/** The type a branch's row actually describes, served_by first.
 *
 * They disagree in exactly the re-home case, where `served_by` is the new type
 * and `artifact_type` may still be the old one. A row that is not there yet is
 * read as a skill, the draft default. The rule itself lives in `servedType`. */
export function entryType(entry: PromotionEntry | null): ArtifactType {
  return entry ? servedType(entry) : "skill";
}

/** (found, body) for this pattern's artifact at `ref`.
 *
 * For "rule" only the pattern's own tagged bullet, never the whole shared file:
 * every pattern's rule lives in it, and returning it whole would render another
 * world's boot contract as this pattern's body. */
export function artifactBody(
  world: World,
  repo: string,
  ref: string,
  artifactType: ArtifactType,
  pattern: string,
  opts: { strict?: boolean } = {},
): { found: boolean; body: string } {
  const rel = artifacts.artifactRel(world, artifactType, pattern);
  if (!rel) return { found: artifactType === "none", body: "" };
  // Strict (a review shown as complete): a body git cannot read raises, it is
  // never an empty one. Tolerant for accept, which recomputes and refuses.
  const { found, text } = opts.strict ? showStrict(repo, ref, rel, `the artifact ${rel}`) : git.show(repo, ref, rel);
  if (artifactType === "rule") {
    return { found, body: text ? artifacts.ruleBulletInText(text, pattern) : "" };
  }
  return { found, body: text };
}

export interface ForeignChanges {
  /** Paths the branch changes that do not belong to `pattern`. */
  paths: string[];
  /** Other patterns whose rule bullets the branch's rules diff rewrites. */
  ruleTags: string[];
}

/** What this branch changes that is not its own.
 *
 * Judged by path, never by commit count. A re-homed pattern legitimately carries
 * several commits (each landing on top so the operator's override is not
 * orphaned), and a count-based guard refused every migration while still letting
 * two unrelated commits ride into a pull request because the shape it saw most
 * often was one commit.
 *
 * The rules file is the one path every pattern's allowed set contains, because
 * every pattern's rule could live there. Allowed on that basis alone, a skill
 * branch could rewrite a sibling's bullet and accept would merge it with nothing
 * reported. So the shared file is earned rather than granted: a branch routed to
 * `rule` keeps it while its diff leaves every other pattern's tag alone, and a
 * branch routed elsewhere only while the diff is its own bullet being dropped,
 * which is what migrating off `rule` does. */
export function foreignChanges(
  world: World,
  repo: string,
  snap: Snapshot,
  pattern: string,
  artifactType: ArtifactType,
): ForeignChanges {
  // A skill-patch branch carries its record and the ledger, nothing else.
  if (artifactType === "skill-patch") {
    const own = new Set([ledgerRel(world), artifacts.artifactRel(world, "skill-patch", pattern)]);
    const touched = git.commitPaths(repo, snap.base_sha, snap.branch_sha);
    return { paths: touched.filter((p) => !own.has(p)).sort(), ruleTags: [] };
  }
  const allowed = new Set(artifacts.allowedPaths(world, pattern));
  const rulesRel = artifacts.artifactRel(world, "rule", pattern);
  const touched = git.commitPaths(repo, snap.base_sha, snap.branch_sha);
  let ruleTags: string[] = [];
  if (touched.includes(rulesRel)) {
    const diff = git.git(repo, ["diff", `${snap.base_sha}...${snap.branch_sha}`, "--", rulesRel], { check: false });
    ruleTags = artifacts.foreignRuleTags(diff, pattern);
    const ownsIt =
      artifactType === "rule" ? ruleTags.length === 0 : artifacts.rulesDiffOwnedBy(diff, pattern);
    if (!ownsIt) allowed.delete(rulesRel);
  }
  return { paths: touched.filter((p) => !allowed.has(p)).sort(), ruleTags };
}
