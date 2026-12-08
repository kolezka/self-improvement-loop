// Skill patches: a proposed diff to a skill sil did not write.
//
// The skill lives in another team's git repo (world.patch_repo). sil reads that
// repo and nothing more: rev-parse, ls-tree and cat-file. It writes the
// proposal as a JSON record on its own curriculum branch, in its own target
// repo. A separate tool reads the record through `sil review show --json`,
// applies the diff in its own checkout and opens the pull request. A human
// merging that pull request is the real accept; `sil review accept` only
// records it.
//
// Every rule is checked when the patch is staged and again whenever it is
// shown or accepted, because the record sits in a git branch anyone with
// access to the target repo can rewrite.

import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import {
  type Config,
  fsx,
  isSlug,
  paths,
  PromotionEntry,
  ReviewError,
  type SkillPatch,
  SkillPatchRecord,
  targetRoot,
  type World,
  requireCurator,
} from "@sil/core";
import { artifacts, branchName, git } from "@sil/curriculum";
import { loadLedger as loadLedgerFile, recordProposalEvent, saveLedger } from "@sil/store";
import { withTree, withWorkerLock } from "./index.ts";
import { ledgerRel } from "./snapshot.ts";

export const SKILL_PATCH = "skill-patch" as const;

// Plain path characters only. A quoted or escaped name changes how git spells
// it in a diff header, and the header check below compares it byte for byte.
const SAFE_PATH = /^[A-Za-z0-9._\/-]+$/;

/** Largest diff, in UTF-8 bytes, a skill-patch may carry. A skill file is prose;
 * anything bigger is a rewrite, not a patch, and too big to review. */
export const MAX_SKILL_PATCH_DIFF_BYTES = 65536;

/** The patch repo's checkout path, or a refusal when the world has none. */
export function patchRepoPath(world: World): string {
  if (!world.patch_repo) throw new ReviewError(`world ${JSON.stringify(world.name)} has no patch_repo; skill-patch is off`);
  const repo = paths.expandHome(world.patch_repo.path);
  if (!git.isRepo(repo)) throw new ReviewError(`patch_repo ${repo} is not a readable git repository`);
  return repo;
}

/** The configured root as a tree prefix: "skills/" for "skills", "./skills/". */
function rootPrefix(world: World): string {
  const raw = world.patch_repo?.root ?? "skills/";
  const norm = git.treePath(raw);
  if (norm === null) throw new ReviewError(`patch_repo.root ${JSON.stringify(raw)} is not a path inside the repository`);
  return `${norm}/`;
}

/** Why `target` may not be patched, or null. Rule 1 minus the existence check. */
export function targetPathProblem(world: World, target: string): string | null {
  if (!target) return "target_path is empty";
  if (target.startsWith("/")) return `target_path ${JSON.stringify(target)} is absolute`;
  if (!SAFE_PATH.test(target)) return `target_path ${JSON.stringify(target)} has characters outside [A-Za-z0-9._/-]`;
  if (target.split("/").includes("..")) return `target_path ${JSON.stringify(target)} contains ..`;
  if (posix.normalize(target) !== target || target.endsWith("/") || target.includes("//")) {
    return `target_path ${JSON.stringify(target)} is not normalized`;
  }
  const prefix = rootPrefix(world);
  if (!target.startsWith(prefix) || target.length === prefix.length) {
    return `target_path ${JSON.stringify(target)} is outside the patch root ${prefix}`;
  }
  return null;
}

interface BaseFile {
  blob: string;
  text: string;
}

/** `target` at `commit` in the patch repo: a regular text file, or a refusal. */
function readBase(repo: string, commit: string, target: string): BaseFile {
  const listed = git.gitRaw(repo, ["--literal-pathspecs", "ls-tree", "-z", commit, "--", target]);
  if (listed.code !== 0 || listed.signal !== null) {
    throw new ReviewError(`base_commit ${commit.slice(0, 12)} cannot be read in the patch repo`);
  }
  const entry = listed.stdout.split("\0").find((rec) => rec.endsWith(`\t${target}`));
  if (!entry) throw new ReviewError(`${target} does not exist at base_commit ${commit.slice(0, 12)}; a new file is not a skill-patch`);
  const [mode, type, blob] = entry.slice(0, entry.indexOf("\t")).split(" ");
  if (type !== "blob" || (mode !== "100644" && mode !== "100755")) {
    throw new ReviewError(`${target} at ${commit.slice(0, 12)} is not a regular file (mode ${mode})`);
  }
  const shown = git.gitRaw(repo, ["cat-file", "blob", blob!]);
  if (shown.code !== 0 || shown.signal !== null) throw new ReviewError(`blob ${blob} cannot be read in the patch repo`);
  if (shown.stdout.includes("\0")) throw new ReviewError(`${target} is binary; only text skills can be patched`);
  return { blob: blob!, text: shown.stdout };
}

/** Git's blob id for `bytes`, in the hash the repo uses (by id length). */
export function blobId(bytes: Buffer, like: string): string {
  const algo = like.length === 64 ? "sha256" : "sha1";
  return createHash(algo).update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/** Run `fn` in a throwaway directory that holds `target` with `text`. */
function withScratchFile<T>(target: string, text: string, fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "sil-patch-"));
  try {
    // Its own repo, so `git apply` resolves paths here and never in a repo
    // that happens to contain the temp dir.
    git.git(dir, ["init", "-q"]);
    const full = join(dir, target);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text, "utf8");
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const NEUTRAL = ["-c", "core.autocrlf=false", "-c", "core.quotePath=false", "-c", "diff.noprefix=false", "-c", "diff.mnemonicPrefix=false"];

/** The unified diff from `before` to `after`, both spelled as `target`. */
export function unifiedDiff(target: string, before: string, after: string): string {
  const dir = mkdtempSync(join(tmpdir(), "sil-diff-"));
  try {
    for (const [side, text] of [["a", before], ["b", after]] as const) {
      const full = join(dir, side, target);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, text, "utf8");
    }
    // --no-prefix with literal a/ and b/ trees: the header reads a/<target> b/<target>.
    const res = git.gitRaw(dir, [...NEUTRAL, "diff", "--no-index", "--no-color", "--no-ext-diff", "--no-renames", "--no-prefix", "--", `a/${target}`, `b/${target}`]);
    if (res.signal !== null || (res.code !== 0 && res.code !== 1)) {
      throw new ReviewError(`git diff --no-index failed: ${res.stderr.trim() || `exit ${res.code}`}`);
    }
    return res.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Why `diff` is not a single in-place text edit of `target`, or null. Rule 2
 * by structure; `applyProblem` is the other half. */
export function diffShapeProblem(target: string, diff: string): string | null {
  if (!diff.trim()) return "the diff is empty";
  if (diff.includes("\0")) return "the diff contains a NUL byte";
  const bytes = Buffer.byteLength(diff, "utf8");
  if (bytes > MAX_SKILL_PATCH_DIFF_BYTES) return `the diff is ${bytes} bytes; the cap is ${MAX_SKILL_PATCH_DIFF_BYTES}`;
  // The split below drops one empty last line, so check the newline here.
  if (!diff.endsWith("\n")) return "the diff does not end with a newline";
  const lines = diff.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  if (lines[0] !== `diff --git a/${target} b/${target}`) {
    return `the diff header must be exactly "diff --git a/${target} b/${target}", got ${JSON.stringify(lines[0] ?? "")}`;
  }
  let i = 1;
  const header: string[] = [];
  while (i < lines.length && !lines[i]!.startsWith("@@")) header.push(lines[i++]!);
  for (const line of header) {
    if (/^(old|new) mode /.test(line)) return "the diff changes the file mode";
    if (/^(new|deleted) file mode /.test(line)) return "the diff creates or deletes a file";
    if (/^(rename|copy) (from|to) /.test(line) || line.startsWith("similarity index") || line.startsWith("dissimilarity index")) {
      return "the diff renames or copies a file";
    }
    if (line.startsWith("Binary files") || line === "GIT binary patch") return "the diff is binary";
    if (line === "--- /dev/null" || line === "+++ /dev/null") return "the diff has a /dev/null side";
  }
  const allowed = [`--- a/${target}`, `+++ b/${target}`];
  const rest = header.filter((l) => !/^index [0-9a-f]+\.\.[0-9a-f]+( [0-7]{6})?$/.test(l));
  if (rest.length !== 2 || rest[0] !== allowed[0] || rest[1] !== allowed[1]) {
    return `the diff header must name only ${target} (--- a/${target}, +++ b/${target}); got ${JSON.stringify(rest)}`;
  }
  if (i >= lines.length) return "the diff has no hunks";
  // Walk every hunk by its own line counts, so a second file's --- / +++ pair
  // after the last hunk cannot pass as hunk content.
  while (i < lines.length) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(lines[i]!);
    if (!m) return `unexpected line outside a hunk: ${JSON.stringify(lines[i])}`;
    let oldLeft = m[2] === undefined ? 1 : Number(m[2]);
    let newLeft = m[4] === undefined ? 1 : Number(m[4]);
    i++;
    while (oldLeft > 0 || newLeft > 0) {
      const line = lines[i];
      if (line === undefined) return "the diff ends inside a hunk";
      const tag = line[0];
      if (tag === " ") {
        oldLeft--;
        newLeft--;
      } else if (tag === "-") oldLeft--;
      else if (tag === "+") newLeft--;
      else if (tag !== "\\") return `unexpected line inside a hunk: ${JSON.stringify(line)}`;
      if (oldLeft < 0 || newLeft < 0) return "a hunk is longer than its header says";
      i++;
    }
    while (i < lines.length && lines[i]!.startsWith("\\")) i++;
  }
  return null;
}

/** Why `diff` does not apply cleanly to `base`, or null. With `expected`, the
 * applied result must also equal it byte for byte. */
export function applyProblem(target: string, base: string, diff: string, expected?: string): string | null {
  return withScratchFile(target, base, (dir) => {
    const patch = join(dir, ".sil.patch");
    writeFileSync(patch, diff, "utf8");
    const stat = git.gitRaw(dir, ["apply", "--numstat", patch]);
    if (stat.code !== 0) return `git apply cannot read the diff: ${stat.stderr.trim()}`;
    const files = stat.stdout.split("\n").filter((l) => l.trim());
    if (files.length !== 1) return `the diff touches ${files.length} files; a skill-patch touches exactly one`;
    const [added, removed, path] = files[0]!.split("\t");
    if (added === "-" || removed === "-") return "the diff is binary";
    if (path !== target) return `the diff touches ${path}, not ${target}`;
    const check = git.gitRaw(dir, ["apply", "--check", "--whitespace=nowarn", patch]);
    if (check.code !== 0) return `the diff does not apply cleanly to base_blob: ${check.stderr.trim()}`;
    if (expected === undefined) return null;
    const applied = git.gitRaw(dir, ["apply", "--whitespace=nowarn", patch]);
    if (applied.code !== 0) return `the diff does not apply: ${applied.stderr.trim()}`;
    const got = readFileSync(join(dir, target), "utf8");
    return got === expected ? null : "the diff does not reproduce the revised file";
  });
}

/** Every hard rule against the patch repo, or a ReviewError naming the first
 * one broken. Returns the base file it checked against. */
export function validatePatch(world: World, patch: SkillPatch, expected?: string): BaseFile {
  const repo = patchRepoPath(world);
  const label = world.patch_repo!.label;
  if (patch.repo !== label) throw new ReviewError(`the patch names repo ${JSON.stringify(patch.repo)}, but this world's patch_repo is ${JSON.stringify(label)}`);
  const pathProblem = targetPathProblem(world, patch.target_path);
  if (pathProblem) throw new ReviewError(pathProblem);
  const resolved = git.git(repo, ["rev-parse", "--verify", "--quiet", `${patch.base_commit}^{commit}`], { check: false });
  if (resolved !== patch.base_commit) throw new ReviewError(`base_commit ${patch.base_commit.slice(0, 12)} is not a commit in the patch repo`);
  const base = readBase(repo, patch.base_commit, patch.target_path);
  if (base.blob !== patch.base_blob) {
    throw new ReviewError(
      `stale base_blob: ${patch.target_path} at ${patch.base_commit.slice(0, 12)} is ${base.blob.slice(0, 12)}, the patch says ${patch.base_blob.slice(0, 12)}`,
    );
  }
  const shape = diffShapeProblem(patch.target_path, patch.diff);
  if (shape) throw new ReviewError(shape);
  const apply = applyProblem(patch.target_path, base.text, patch.diff, expected);
  if (apply) throw new ReviewError(apply);
  return base;
}

/** Where the host's live copy of `target` sits, from skill_inventory_dirs:
 * `<root><name>/<rest>` maps to `<dir>/<name>/<rest>`. Every existing copy. */
function mirrorCopies(world: World, target: string): string[] {
  const rel = target.slice(rootPrefix(world).length);
  const out: string[] = [];
  for (const dir of world.skill_inventory_dirs) {
    const full = join(paths.expandHome(dir), rel);
    try {
      if (statSync(full).isFile()) out.push(full);
    } catch {
      // not mirrored here
    }
  }
  return out;
}

// --- the record on the branch -------------------------------------------------

export function recordRel(world: World, pattern: string): string {
  return artifacts.artifactRel(world, SKILL_PATCH, pattern);
}

/** The record committed at `ref`, or null when the branch has none. A record
 * that is there and does not parse is a refusal, never a missing one. */
export function readRecord(world: World, repo: string, ref: string, pattern: string): SkillPatchRecord | null {
  const rel = recordRel(world, pattern);
  const { found, text } = git.show(repo, ref, rel);
  if (!found) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ReviewError(`${rel} at ${ref.slice(0, 12)} is not valid JSON`);
  }
  const parsed = SkillPatchRecord.safeParse(raw);
  if (!parsed.success) throw new ReviewError(`${rel} at ${ref.slice(0, 12)} is not a valid skill-patch record`);
  if (parsed.data.pattern !== pattern) throw new ReviewError(`${rel} names pattern ${JSON.stringify(parsed.data.pattern)}, not ${JSON.stringify(pattern)}`);
  return parsed.data;
}

/** A skill dir name as a pattern slug: `patch-<name>`. */
export function defaultPattern(world: World, target: string): string {
  const name = target.slice(rootPrefix(world).length).split("/")[0] ?? "";
  const pattern = `patch-${name.toLowerCase()}`;
  if (!isSlug(pattern)) throw new ReviewError(`cannot derive a pattern from ${JSON.stringify(target)}; pass --pattern`);
  return pattern;
}

export interface StageSkillPatchOptions {
  target: string;
  /** The full revised file. sil computes the diff, never the caller. */
  revised: string;
  rationale: string;
  evidence?: string[];
  pattern?: string;
}

export interface StageSkillPatchResult {
  pattern: string;
  branch: string;
  record: string;
  patch: SkillPatch;
  /** Host copies compared against base_blob. */
  mirrors: string[];
}

/** Validate a revised skill file and stage it as a skill-patch proposal. */
export function stageSkillPatch(world: World, _cfg: Config, opts: StageSkillPatchOptions): StageSkillPatchResult {
  requireCurator(world, "skill-patch stage");
  if (!opts.rationale.trim()) throw new ReviewError("a rationale is required");
  const repo = patchRepoPath(world);
  const pathProblem = targetPathProblem(world, opts.target);
  if (pathProblem) throw new ReviewError(pathProblem);
  const pattern = opts.pattern ?? defaultPattern(world, opts.target);
  if (!isSlug(pattern)) throw new ReviewError(`unsafe pattern slug ${JSON.stringify(pattern)}`);

  const baseCommit = git.git(repo, ["rev-parse", "--verify", "HEAD^{commit}"], { check: false });
  if (!baseCommit) throw new ReviewError(`patch_repo ${repo} has no HEAD commit`);
  const base = readBase(repo, baseCommit, opts.target);
  if (opts.revised.includes("\0")) throw new ReviewError("the revised file is binary");
  if (opts.revised === base.text) throw new ReviewError(`the revised file is identical to ${opts.target} at ${baseCommit.slice(0, 12)}`);

  // The host serves a mirror of the repo. A mirror that no longer matches HEAD
  // means the skill agents use is not the base this diff is written against.
  const mirrors = mirrorCopies(world, opts.target);
  for (const copy of mirrors) {
    const id = blobId(readFileSync(copy), base.blob);
    if (id !== base.blob) {
      throw new ReviewError(
        `stale mirror: ${copy} (${id.slice(0, 12)}) does not match ${opts.target} at ${world.patch_repo!.label} HEAD (${base.blob.slice(0, 12)}); sync it first`,
      );
    }
  }

  const patch: SkillPatch = {
    repo: world.patch_repo!.label,
    target_path: opts.target,
    base_commit: baseCommit,
    base_blob: base.blob,
    diff: unifiedDiff(opts.target, base.text, opts.revised),
  };
  validatePatch(world, patch, opts.revised);

  const record = SkillPatchRecord.parse({
    version: 1,
    type: SKILL_PATCH,
    pattern,
    patch,
    rationale: opts.rationale.trim(),
    evidence: opts.evidence ?? [],
    staged_at: fsx.nowIso(),
  });

  return withWorkerLock(() => {
    const target = targetRoot(world);
    if (!git.isRepo(target)) throw new ReviewError(`${target} is not a git repository`);
    const branch = branchName(world.name, pattern);
    if (git.refExists(target, `refs/heads/${branch}`)) {
      throw new ReviewError(`${branch} already holds a proposal for ${JSON.stringify(pattern)}; reject it first`);
    }
    const defaultRef = git.worldDefaultBranch(world, target);
    const rel = recordRel(world, pattern);
    const lrel = ledgerRel(world);
    withTree(target, branch, defaultRef, (tree) => {
      const ledger = loadLedgerFile(join(tree, lrel));
      const prior = ledger.entries[pattern];
      if (prior && prior.artifact_type !== SKILL_PATCH) {
        throw new ReviewError(`${JSON.stringify(pattern)} is already a ${prior.artifact_type} pattern; pass another --pattern`);
      }
      const full = join(tree, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, JSON.stringify(record, null, 2) + "\n", "utf8");
      ledger.entries[pattern] = PromotionEntry.parse({
        ...(prior ?? {}),
        pattern,
        status: "staged",
        artifact_type: SKILL_PATCH,
        served_by: { type: SKILL_PATCH, path: rel },
        last_updated: fsx.nowIso(),
      });
      saveLedger(join(tree, lrel), ledger);
      git.git(tree, ["add", "--", rel, lrel]);
      git.git(tree, ["commit", "-q", "-m", `feat(skill-patch): ${pattern} for ${record.patch.target_path}`]);
    });
    recordProposalEvent(world.name, pattern, "staged");
    return { pattern, branch, record: rel, patch: record.patch, mirrors };
  });
}

/** What `sil review show --json` prints for a skill-patch. Field names are the
 * contract with the pull-request tool. */
export interface SkillPatchView {
  pattern: string;
  type: typeof SKILL_PATCH;
  reviewed_state: string;
  patch: SkillPatch;
  rationale: string;
  evidence: string[];
  world: string;
  branch: string;
  status: string;
  staged_at: string;
}
