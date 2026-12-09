// Thin git helpers. Every subprocess call in the curriculum and review paths
// goes through here, so timeouts and error shape are decided once.
//
// No call here reaches the network. The review package owns the two that do
// (push, gh) and marks them as such.

import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { GitError, syncOn, type World } from "@sil/core";

// A local git command that has not answered in a minute is stuck, not slow.
export const DEFAULT_TIMEOUT_MS = 60_000;

export interface GitOptions {
  check?: boolean;
  timeout?: number;
}

export interface GitResult {
  code: number | null;
  stdout: string;
  stderr: string;
  /** The signal that ended the run, or null when it exited normally. */
  signal: string | null;
  elapsedMs: number;
  timedOut: boolean;
}

/** Whether a signal death was this run's own deadline expiring.
 *
 * `Bun.spawnSync`'s timeout kills with SIGTERM, so SIGTERM at or past the
 * deadline is a timeout. Nothing else is. Reported as one, an operator's Ctrl-C
 * and an OOM kill both read as "git is slow", which sends the next person
 * looking at the wrong thing. */
export function isTimeoutSignal(signal: string | null, elapsedMs: number, timeoutMs: number): boolean {
  return signal === "SIGTERM" && elapsedMs >= timeoutMs;
}

/** How a run that ended on a signal is reported. */
export function signalMessage(args: string[], signal: string | null, elapsedMs: number, timeoutMs: number): string {
  const what = `git ${args.join(" ")}`;
  if (isTimeoutSignal(signal, elapsedMs, timeoutMs)) return `${what} timed out after ${timeoutMs}ms`;
  return `${what} was killed by ${signal ?? "an unknown signal"} after ${elapsedMs}ms`;
}

/** Run git and hand back the raw result. Never throws for a non-zero exit. */
export function gitRaw(repo: string, args: string[], timeout = DEFAULT_TIMEOUT_MS): GitResult {
  let proc;
  const started = Date.now();
  try {
    // Explicit env: Bun hands a child the environment of process start, not the current one.
    proc = Bun.spawnSync(["git", ...args], { cwd: repo, env: { ...process.env }, stdout: "pipe", stderr: "pipe", timeout });
  } catch (e) {
    // A missing cwd or a missing git binary. Shaped like a failed run so every
    // caller keeps one error path.
    return { code: 127, stdout: "", stderr: (e as Error).message, signal: null, elapsedMs: 0, timedOut: false };
  }
  const elapsedMs = Date.now() - started;
  const signal = proc.exitCode === null ? (proc.signalCode ?? null) : null;
  return {
    code: proc.exitCode,
    stdout: proc.stdout.toString(),
    stderr: proc.stderr.toString(),
    signal,
    elapsedMs,
    timedOut: isTimeoutSignal(signal, elapsedMs, timeout),
  };
}

/** Run git in `repo` and return stdout, trimmed.
 *
 * `check: false` returns "" instead of throwing. Use it only where a failure is
 * the thing being tested for (does this ref exist) or where throwing would undo
 * work that already succeeded. */
export function git(repo: string, args: string[], opts: GitOptions = {}): string {
  const check = opts.check ?? true;
  const timeout = opts.timeout ?? DEFAULT_TIMEOUT_MS;
  const res = gitRaw(repo, args, timeout);
  if (res.signal !== null) {
    if (!check) return "";
    throw new GitError(signalMessage(args, res.signal, res.elapsedMs, timeout), res.stderr);
  }
  if (res.code !== 0) {
    if (!check) return "";
    const detail = (res.stderr || res.stdout).trim() || `exited ${res.code}`;
    throw new GitError(`git ${args.join(" ")}: ${detail}`, res.stderr);
  }
  return res.stdout.trim();
}

export function isRepo(path: string): boolean {
  try {
    if (!statSync(path).isDirectory()) return false;
  } catch {
    return false;
  }
  return git(path, ["rev-parse", "--git-dir"], { check: false }) !== "";
}

export function head(repo: string): string {
  return git(repo, ["rev-parse", "HEAD"], { check: false });
}

export function currentBranch(repo: string): string {
  return git(repo, ["rev-parse", "--abbrev-ref", "HEAD"], { check: false });
}

export function refExists(repo: string, ref: string): boolean {
  return git(repo, ["rev-parse", "--verify", "--quiet", ref], { check: false }) !== "";
}

/** `curriculum/<world>/<pattern>`, world segment casefolded.
 *
 * Git cannot hold `curriculum/x` and `curriculum/x/y` at once, so the world
 * segment is never optional. Casefolded at this one construction site: refs are
 * case-sensitive, a world is spelled both ways by different config files, and
 * the day this was missing V1 staged `curriculum/Acme/<p>` while the review
 * pane globbed `curriculum/acme/*` and reported nothing pending. */
export function branchName(world: string, pattern: string): string {
  return `curriculum/${world.toLowerCase()}/${pattern}`;
}

/** `main`, else `master`, else whatever is checked out.
 *
 * Asked of the repo rather than configured, because a world's target can be any
 * repo the operator already has. */
export function defaultBranch(repo: string): string {
  for (const name of ["main", "master"]) {
    if (refExists(repo, `refs/heads/${name}`)) return name;
  }
  return currentBranch(repo) || "main";
}

/** The branch origin's HEAD names, recorded only once a pull has reached it
 * (fetched and fast-forwarded or already level, with it checked out). */
export const ORIGIN_HEAD_REF = "refs/sil/origin-head";
/** A different branch origin's HEAD started naming, not yet reached. */
export const ORIGIN_HEAD_PENDING_REF = "refs/sil/origin-head-pending";

/** The branch `ref` (a sil symref) names, or null when it is not there. */
export function readOriginHead(repo: string, ref: string = ORIGIN_HEAD_REF): string | null {
  const res = gitRaw(repo, ["symbolic-ref", "-q", ref]);
  const target = res.stdout.trim();
  if (res.code === 1) return null;
  if (res.code === 0 && target.startsWith("refs/heads/") && target.length > "refs/heads/".length) return target.slice("refs/heads/".length);
  throw new GitError(`cannot read ${ref}: ${(res.stderr || target).trim() || `exited ${res.code}`}`, res.stderr);
}

/** Mark `branch` ready, dropping any pending one. */
export function recordOriginHead(repo: string, branch: string): void {
  git(repo, ["symbolic-ref", ORIGIN_HEAD_REF, `refs/heads/${branch}`]);
  if (readOriginHead(repo, ORIGIN_HEAD_PENDING_REF) !== null) git(repo, ["symbolic-ref", "--delete", ORIGIN_HEAD_PENDING_REF]);
}

/** The commit links were last reconciled at. A sha, not a branch: the branch
 * that was ready then may since have been deleted or moved. */
export const READY_TIP_REF = "refs/sil/ready-tip";

/** The commit READY_TIP_REF names, or null when it is not there. */
export function readReadyTip(repo: string): string | null {
  const res = gitRaw(repo, ["rev-parse", "--verify", "-q", `${READY_TIP_REF}^{commit}`]);
  if (res.code === 0) return res.stdout.trim();
  if (refExists(repo, READY_TIP_REF)) throw new GitError(`cannot read ${READY_TIP_REF}: ${res.stderr.trim() || `exited ${res.code}`}`, res.stderr);
  return null;
}

export function recordReadyTip(repo: string, sha: string): void {
  git(repo, ["update-ref", READY_TIP_REF, sha]);
}

/** Record `branch` as ready at `tip`: the ready tip, the ready branch and
 * the removal of a pending branch in one `update-ref --stdin` transaction,
 * so a failure leaves every one of them as it was. The ready branch stays a
 * symref (`symref-update`, git 2.46 or later); an older git fails loud. */
export function recordReady(repo: string, branch: string, tip: string): void {
  const lines = ["start", `update ${READY_TIP_REF} ${tip}`, `symref-update ${ORIGIN_HEAD_REF} refs/heads/${branch}`];
  if (readOriginHead(repo, ORIGIN_HEAD_PENDING_REF) !== null) lines.push(`symref-delete ${ORIGIN_HEAD_PENDING_REF}`);
  lines.push("prepare", "commit");
  // --no-deref: symref-delete refuses to run in deref mode.
  const args = ["update-ref", "--no-deref", "--stdin"];
  let proc;
  try {
    proc = Bun.spawnSync(["git", ...args], { cwd: repo, env: { ...process.env }, stdin: Buffer.from(`${lines.join("\n")}\n`), stdout: "pipe", stderr: "pipe", timeout: DEFAULT_TIMEOUT_MS });
  } catch (e) {
    throw new GitError(`git ${args.join(" ")} could not start: ${(e as Error).message}`);
  }
  if (proc.exitCode !== 0) {
    const err = proc.stderr.toString();
    throw new GitError(`git update-ref --stdin (ready refs): ${err.trim() || `exited ${proc.exitCode ?? proc.signalCode}`}`, err);
  }
}

export function recordPendingOriginHead(repo: string, branch: string): void {
  git(repo, ["symbolic-ref", ORIGIN_HEAD_PENDING_REF, `refs/heads/${branch}`]);
}

/** The branch a world stages on, previews, decides and publishes against.
 *
 * Sync-off: `defaultBranch`. Synced: the ready branch a pull recorded, so every
 * step of one decision agrees with the pull and no read reaches the network.
 * Not yet recorded is a refusal, not a guess. */
export function worldDefaultBranch(world: World, repo: string): string {
  if (!syncOn(world)) return defaultBranch(repo);
  const ready = readOriginHead(repo);
  if (ready !== null) return ready;
  throw new GitError(`origin's default branch is not recorded for world ${JSON.stringify(world.name)} yet; a pull of the default branch records it`);
}

const LOOP_EMAIL = "loop@self-improvement-loop.local";
const LOOP_NAME = "self-improvement-loop";

/** Give a repo the loop owns an identity of its own when git cannot resolve one.
 *
 * `git var` reads the environment, the local config and the global config, so
 * an operator who set their own name keeps it. Without this, a machine with no
 * global `user.email` (CI, a fresh container, a per-repo identity setup) fails
 * every commit with "Author identity unknown", and a curriculum run reports
 * that as one pattern gated out rather than as a broken install.
 *
 * The signing switch goes with the identity: once we supply the author, we must
 * not ask the operator's key to sign for it. */
export function ensureIdentity(repo: string): void {
  if (gitRaw(repo, ["var", "GIT_COMMITTER_IDENT"]).code === 0) return;
  git(repo, ["config", "user.email", LOOP_EMAIL]);
  git(repo, ["config", "user.name", LOOP_NAME]);
  git(repo, ["config", "commit.gpgsign", "false"]);
}

/** Make `path` a git repo with one empty commit on `main`.
 *
 * Only for the built-in `learned/` target. A world pointing at a repo the
 * operator maintains is never initialised here: creating a repo under someone
 * else's path is not this code's call.
 *
 * A repo that is already there keeps its history and its author: only a missing
 * identity is filled in, which is what an install from before this check left
 * behind. */
export function ensureRepo(path: string): string {
  mkdirSync(path, { recursive: true });
  if (isRepo(path)) {
    ensureIdentity(path);
    return path;
  }
  git(path, ["init", "-q", "-b", "main"]);
  git(path, ["config", "user.email", LOOP_EMAIL]);
  git(path, ["config", "user.name", LOOP_NAME]);
  git(path, ["config", "commit.gpgsign", "false"]);
  git(path, ["commit", "-q", "--allow-empty", "-m", "chore: initialise learned repo"]);
  return path;
}

/** Fast-forward the checked-out `branch` to `to` and nothing else. A global
 * `branch.<b>.mergeOptions=--squash` otherwise stages the change without moving
 * HEAD, and autostash would touch the operator's tree. `hooks: false` also
 * skips the operator's hooks, as a synced world's pull does. */
export function fastForward(repo: string, branch: string, to: string, hooks: boolean): void {
  git(repo, [
    ...(hooks ? [] : ["-c", "core.hooksPath=/dev/null"]),
    "-c", `branch.${branch}.mergeOptions=`,
    "-c", "merge.autoStash=false",
    "merge", "-q", "--ff-only", "--no-squash", "--no-autostash", "--no-overwrite-ignore", to,
  ]);
}

/** `git -c` args pointing core.hooksPath at an empty directory.
 *
 * A post-checkout hook fires in every linked worktree, and a throwaway tree is
 * the wrong place to trigger someone's build. */
function hooksOff(parent: string): string[] {
  const empty = join(parent, "nohooks");
  mkdirSync(empty, { recursive: true });
  return ["-c", `core.hooksPath=${empty}`];
}

/** Check `branch` out in a throwaway worktree, never in the live checkout.
 *
 * An existing branch is checked out as is, so a commit lands on top of whatever
 * a human already reviewed there. A missing one is created from `base`.
 *
 * The removal runs in `finally` on every path, including a throw from `fn`: a
 * leaked registration makes every later `worktree add` fail on the same branch.
 * `prune` runs after the temp dir is gone, which is the only state in which it
 * can clean up a `remove --force` that itself failed.
 *
 * A branch this call created is deleted when `fn` throws. Kept, it is a branch
 * nobody wrote and nobody reviewed, and the next run checks it out and lands its
 * commit on top of the failure. A branch that was already there is left alone:
 * it may hold a part-reviewed draft. */
export function withScratchWorktree<T>(repo: string, branch: string, base: string, fn: (tree: string) => T): T {
  const tmp = mkdtempSync(join(tmpdir(), "sil-wt-"));
  const workDir = join(tmp, "wt");
  const created = !refExists(repo, `refs/heads/${branch}`);
  let threw = true;
  try {
    const hooks = hooksOff(tmp);
    if (created) {
      git(repo, [...hooks, "worktree", "add", "-q", "-b", branch, workDir, base]);
    } else {
      git(repo, [...hooks, "worktree", "add", "-q", workDir, branch]);
    }
    const out = fn(workDir);
    threw = false;
    return out;
  } finally {
    // --force: the body may have left a dirty or conflicted tree.
    git(repo, ["worktree", "remove", "--force", workDir], { check: false });
    rmSync(tmp, { recursive: true, force: true });
    git(repo, ["worktree", "prune"], { check: false });
    // After the prune: git refuses to delete a branch still checked out.
    if (created && threw) git(repo, ["branch", "-q", "-D", branch], { check: false });
  }
}

// A queued request can die anywhere, including while Git writes its commit.
// Detach the scratch checkout so an interrupted attempt never pins the proposal
// branch. Publish the commit and its trailer in one compare-and-swap ref update.
export function withNewProposal<T>(repo: string, branch: string, base: string, fn: (tree: string) => T): T {
  const ref = `refs/heads/${branch}`;
  const baseSha = git(repo, ["rev-parse", "--verify", `refs/heads/${base}^{commit}`]);
  const existing = git(repo, ["rev-parse", "--verify", ref], { check: false });
  if (existing && !isAncestor(repo, existing, baseSha)) throw new GitError(`another proposal is staged on ${branch}`);
  const tmp = mkdtempSync(join(tmpdir(), "sil-request-wt-"));
  const tree = join(tmp, "wt");
  try {
    git(repo, [...hooksOff(tmp), "worktree", "add", "-q", "--detach", tree, baseSha]);
    const result = fn(tree);
    const sha = git(tree, ["rev-parse", "HEAD"]);
    git(repo, ["update-ref", ref, sha, existing || "0".repeat(sha.length)]);
    return result;
  } finally {
    git(repo, ["worktree", "remove", "--force", tree], { check: false });
    rmSync(tmp, { recursive: true, force: true });
  }
}

export interface DirtyOptions {
  includeUntracked?: boolean;
}

/** Repo-relative paths with uncommitted changes under `prefix`.
 *
 * Tracked changes only by default. An untracked file is a human's work in
 * progress that no write of ours would clobber unless it sits exactly at the
 * artifact path, and that case is guarded separately at the write. */
export function dirtyPaths(repo: string, prefix: string | string[], opts: DirtyOptions = {}): string[] {
  const prefixes = (typeof prefix === "string" ? [prefix] : prefix).filter((p) => p.length > 0);
  if (prefixes.length === 0) return [];
  const mode = opts.includeUntracked ? "--untracked-files=all" : "--untracked-files=no";
  // Raw stdout: git() trims, which ate the leading space of a " M <path>"
  // record and cut or dropped the first path. Failure still reads as clean.
  const res = gitRaw(repo, ["status", "--porcelain", "-z", mode, "--", ...prefixes]);
  if (res.code !== 0 || res.signal !== null) return [];
  return res.stdout
    .split("\0")
    .filter((rec) => rec.length > 3)
    .map((rec) => rec.slice(3))
    .sort();
}

/** Files `ref` changes relative to the merge base with `base`. */
export function commitPaths(repo: string, base: string, ref: string): string[] {
  const out = git(repo, ["diff", "--name-only", `${base}...${ref}`], { check: false });
  return out
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .sort();
}

export interface ShowResult {
  found: boolean;
  text: string;
}

/** One blob at `ref`. A failed read is not an empty file: a caller that
 * conflated the two reported every unreadable artifact as a stale branch. */
export function show(repo: string, ref: string, rel: string): ShowResult {
  const res = gitRaw(repo, ["show", `${ref}:${rel}`]);
  if (res.code !== 0) return { found: false, text: "" };
  return { found: true, text: res.stdout };
}

/** A layout path as the commit's tree spells it: `./skills/x` and
 * `skills/x` are one path. Null when it leaves the repository (`..`, an
 * absolute path) or names the root itself. */
export function treePath(rel: string): string | null {
  if (rel.startsWith("/")) return null;
  const norm = posix.normalize(rel).replace(/\/+$/, "");
  if (norm === "" || norm === "." || norm === ".." || norm.startsWith("../")) return null;
  return norm;
}

/** `rel` at commit `sha`, for a read shown as complete. The commit's tree says
 * whether the path is there (found false); any git failure raises GitError
 * with a fixed message and no stderr in it, so "not there" and "could not
 * read" are never confused. Both git calls take the same normalized path,
 * literally (no pathspec magic), on one immutable commit: not a race. The
 * blob's bytes come back as git wrote them. */
export function showAtCommit(repo: string, sha: string, rel: string): ShowResult {
  const fail = (what: string, res: GitResult): never => {
    const how = res.signal !== null ? `signal ${res.signal}` : `exit ${res.code}`;
    throw new GitError(`git ${what} failed (${how})`, res.stderr);
  };
  const path = treePath(rel);
  if (path === null) throw new GitError("the path is outside the repository");
  const listed = gitRaw(repo, ["--literal-pathspecs", "ls-tree", "-z", "--name-only", sha, "--", path]);
  if (listed.signal !== null || listed.code !== 0) return fail("ls-tree", listed);
  if (!listed.stdout.split("\0").includes(path)) return { found: false, text: "" };
  const shown = gitRaw(repo, ["cat-file", "blob", `${sha}:${path}`]);
  if (shown.signal !== null || shown.code !== 0) return fail("cat-file", shown);
  return { found: true, text: shown.stdout };
}

export function isAncestor(repo: string, ancestor: string, descendant: string): boolean {
  return gitRaw(repo, ["merge-base", "--is-ancestor", ancestor, descendant]).code === 0;
}

export function hasGh(): boolean {
  return Bun.which("gh") !== null;
}
