// The sil-data worktree of a world's target: bootstrap, the machine claim,
// and the fetch, merge and push against origin.

import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { fsx, isSyncCurator, paths, syncOn, targetRoot, type World } from "@sil/core";
import { git } from "@sil/curriculum";
import { readSyncState, writeSyncState } from "./state.ts";

export class SyncError extends Error {
  override name = "SyncError";
}

export const BRANCH = "sil-data";
const REMOTE_REF = `refs/remotes/origin/${BRANCH}`;
// A remote that has not answered in two minutes is down, not slow.
const NET_TIMEOUT_MS = 120_000;

/** The world's own machine id; throws SyncError when sync is off or it has none. */
export function selfId(world: World): string {
  if (!syncOn(world)) throw new SyncError(`sync is not enabled for world ${JSON.stringify(world.name)}`);
  const id = world.sync?.machine_id;
  if (!id) throw new SyncError(`world ${JSON.stringify(world.name)} has sync enabled without a machine_id`);
  return id;
}

/** `-c` args for every git call that runs in the operator's repo: their hooks
 * and signing key are not ours to trigger from a background worker. */
export function quiet(world: string): string[] {
  const empty = join(dirname(paths.syncDir(world)), "sync-hooks-off");
  mkdirSync(empty, { recursive: true });
  return ["-c", `core.hooksPath=${empty}`, "-c", "commit.gpgsign=false"];
}

/** Run a git command that reaches origin: bounded, and never prompting. */
function net(repo: string, args: string[]): git.GitResult {
  const started = Date.now();
  let proc;
  try {
    proc = Bun.spawnSync(["git", ...args], {
      cwd: repo,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdout: "pipe",
      stderr: "pipe",
      timeout: NET_TIMEOUT_MS,
    });
  } catch (e) {
    throw new SyncError(`git ${args.join(" ")} could not start: ${(e as Error).message}`);
  }
  const elapsedMs = Date.now() - started;
  const signal = proc.exitCode === null ? (proc.signalCode ?? null) : null;
  if (signal !== null) throw new SyncError(git.signalMessage(args, signal, elapsedMs, NET_TIMEOUT_MS));
  return {
    code: proc.exitCode,
    stdout: proc.stdout.toString(),
    stderr: proc.stderr.toString(),
    signal,
    elapsedMs,
    timedOut: false,
  };
}

const failed = (args: string[], res: git.GitResult): SyncError =>
  new SyncError(`git ${args.join(" ")}: ${(res.stderr || res.stdout).trim() || `exited ${res.code}`}`);

/** Whether origin has the sil-data branch (`git ls-remote`). */
function remoteHasBranch(target: string): boolean {
  const args = ["ls-remote", "--exit-code", "--heads", "origin", `refs/heads/${BRANCH}`];
  const res = net(target, args);
  if (res.code === 0) return true;
  if (res.code === 2) return false;
  throw failed(args, res);
}

function fetchBranch(repo: string): string {
  const args = ["fetch", "-q", "origin", `+refs/heads/${BRANCH}:${REMOTE_REF}`];
  const res = net(repo, args);
  if (res.code !== 0) throw failed(args, res);
  return git.git(repo, ["rev-parse", REMOTE_REF]);
}

/** Push HEAD of the data tree to origin's sil-data; a rejection is a non-zero code. */
function pushBranch(world: string, dir: string): git.GitResult {
  return net(dir, [...quiet(world), "push", "-q", "origin", `HEAD:refs/heads/${BRANCH}`]);
}

/** The proposal branches of the world in its target, sorted. */
function pendingProposals(target: string, world: string): string[] {
  const prefix = `refs/heads/curriculum/${world.toLowerCase()}/`;
  return git
    .git(target, ["for-each-ref", "--format=%(refname)", prefix])
    .split("\n")
    .filter(Boolean)
    .map((ref) => ref.slice("refs/heads/".length))
    .sort();
}

const real = (p: string): string => realpathSync(p);

/** Whether `dir` is already the sil-data worktree of `target`. A missing or
 * empty dir is not (it gets created); anything else there throws. */
function isDataTree(target: string, dir: string): boolean {
  let stat;
  try {
    stat = lstatSync(dir);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return false;
    throw err;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new SyncError(`${dir} is not a directory; the sync tree is not read through links`);
  if (readdirSync(dir).length === 0) return false;
  const top = git.git(dir, ["rev-parse", "--show-toplevel"], { check: false });
  const common = git.git(dir, ["rev-parse", "--path-format=absolute", "--git-common-dir"], { check: false });
  const targetCommon = git.git(target, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const branch = git.git(dir, ["symbolic-ref", "-q", "HEAD"], { check: false });
  if (top === "" || real(top) !== real(dir) || common === "" || real(common) !== real(targetCommon) || branch !== `refs/heads/${BRANCH}`) {
    throw new SyncError(`${dir} exists and is not the ${BRANCH} worktree of ${target}; move it away to let sync create it`);
  }
  return true;
}

function createDataTree(world: World, target: string, dir: string): void {
  git.git(target, ["worktree", "prune"]);
  if (!git.refExists(target, `refs/heads/${BRANCH}`)) {
    if (remoteHasBranch(target)) {
      fetchBranch(target);
      git.git(target, ["branch", "--no-track", BRANCH, REMOTE_REF]);
      git.git(target, ["config", `branch.${BRANCH}.remote`, "origin"]);
      git.git(target, ["config", `branch.${BRANCH}.merge`, `refs/heads/${BRANCH}`]);
    } else {
      // An empty root commit: a machine that loses the creation race replays
      // everything after it onto the winner's branch (see integrate).
      const tree = git.git(target, ["hash-object", "-t", "tree", "-w", "/dev/null"]);
      const sha = git.git(target, [...quiet(world.name), "commit-tree", tree, "-m", `chore(sync): start sil-data on ${selfId(world)}`]);
      git.git(target, ["branch", "--no-track", BRANCH, sha]);
    }
  }
  mkdirSync(dirname(dir), { recursive: true });
  git.git(target, [...quiet(world.name), "worktree", "add", "-q", dir, BRANCH]);
}

export interface MachineClaim {
  id: string;
  hostname: string;
  created: string;
  curator: boolean;
  pending_proposals: string[];
  updated: string;
}

const claimRel = (self: string): string => `machines/${self}/MACHINE.json`;

function readClaim(dir: string, self: string): MachineClaim | null {
  const file = join(dir, claimRel(self));
  let stat;
  try {
    stat = lstatSync(file);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw err;
  }
  if (!stat.isFile()) throw new SyncError(`${claimRel(self)} in the ${BRANCH} tree is not a regular file`);
  let v: unknown;
  try {
    v = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new SyncError(`${claimRel(self)} in the ${BRANCH} tree is not JSON`);
  }
  const c = v as Partial<MachineClaim> | null;
  if (c === null || typeof c !== "object" || typeof c.hostname !== "string" || typeof c.created !== "string") {
    throw new SyncError(`${claimRel(self)} in the ${BRANCH} tree has no hostname or created time`);
  }
  return c as MachineClaim;
}

function writeClaim(dir: string, self: string, claim: MachineClaim): void {
  const file = join(dir, claimRel(self));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(claim, null, 2)}\n`);
}

/** Stage `rel` (a path in the data tree) and commit when anything is staged.
 * Returns whether a commit was made. */
export function commitPath(world: string, dir: string, rel: string, message: string): boolean {
  // -f: the operator's global excludes must not drop a batch or reflection.
  git.git(dir, ["add", "-f", "-A", "--", rel]);
  if (git.git(dir, ["diff", "--cached", "--name-only"]) === "") return false;
  git.git(dir, [...quiet(world), "commit", "-q", "-m", message]);
  return true;
}

/** Update the claim's curator flag and pending proposals; true when they changed. */
export function refreshClaim(world: World, dir: string, self: string): boolean {
  const claim = readClaim(dir, self);
  if (claim === null) throw new SyncError(`${claimRel(self)} is missing from the ${BRANCH} tree`);
  const curator = isSyncCurator(world);
  const pending = pendingProposals(targetRoot(world), world.name);
  if (claim.curator === curator && JSON.stringify(claim.pending_proposals) === JSON.stringify(pending)) return false;
  writeClaim(dir, self, { ...claim, curator, pending_proposals: pending, updated: new Date().toISOString() });
  return true;
}

/** The world's sil-data worktree (`paths.syncDir`), created on first use: it
 * tracks origin's branch when there is one, else starts an orphan branch.
 * Claims `machines/<id>/MACHINE.json` for this host, and throws SyncError when
 * another hostname holds it. The operator's checkout is never switched. */
export function ensureDataTree(world: World): string {
  const self = selfId(world);
  const target = targetRoot(world);
  if (!git.isRepo(target)) throw new SyncError(`the target of world ${JSON.stringify(world.name)} (${target}) is not a git repo`);
  if (git.git(target, ["remote", "get-url", "origin"], { check: false }) === "") {
    throw new SyncError(`the target of world ${JSON.stringify(world.name)} (${target}) has no origin remote`);
  }
  git.ensureIdentity(target);
  const dir = paths.syncDir(world.name);
  if (!isDataTree(target, dir)) createDataTree(world, target, dir);

  const host = hostname();
  const claim = readClaim(dir, self);
  if (claim !== null && claim.hostname !== host) {
    throw new SyncError(
      `machine_id ${JSON.stringify(self)} of world ${JSON.stringify(world.name)} is claimed by host ${JSON.stringify(claim.hostname)} in ${BRANCH}; set another machine_id`,
    );
  }
  if (claim === null) {
    const now = new Date().toISOString();
    writeClaim(dir, self, {
      id: self,
      hostname: host,
      created: now,
      curator: isSyncCurator(world),
      pending_proposals: pendingProposals(target, world.name),
      updated: now,
    });
  }
  // Only the claim: a batch left by a crashed export must not be committed beside it.
  commitPath(world.name, dir, claimRel(self), `chore(sync): claim machine ${self}`);
  return dir;
}

/** Bring origin's sil-data into the data tree. Disjoint machine dirs make the
 * merge clean; after a lost creation race the histories are unrelated, and the
 * own commits past the empty root are replayed onto origin's branch. */
function integrate(world: string, dir: string, remote: string): void {
  if (git.isAncestor(dir, remote, "HEAD")) return;
  const base = git.gitRaw(dir, ["merge-base", "HEAD", remote]);
  if (base.code === 0) {
    const res = git.gitRaw(dir, [...quiet(world), "merge", "-q", "--no-edit", remote]);
    if (res.code !== 0) {
      git.gitRaw(dir, ["merge", "--abort"]);
      throw new SyncError(`merging origin/${BRANCH} failed: ${(res.stderr || res.stdout).trim()}`);
    }
    return;
  }
  if (base.code !== 1) throw new SyncError(`git merge-base HEAD ${remote}: ${(base.stderr || base.stdout).trim()}`);
  const roots = git.git(dir, ["rev-list", "--max-parents=0", "HEAD"]).split("\n").filter(Boolean);
  const emptyTree = git.git(dir, ["hash-object", "-t", "tree", "/dev/null"]);
  if (roots.length !== 1 || git.git(dir, ["rev-parse", `${roots[0]}^{tree}`]) !== emptyTree) {
    throw new SyncError(`the local ${BRANCH} history is unrelated to origin/${BRANCH} and was not started by sync; not rebasing it`);
  }
  const res = git.gitRaw(dir, [...quiet(world), "rebase", "-q", "--onto", remote, roots[0]!]);
  if (res.code !== 0) {
    git.gitRaw(dir, ["rebase", "--abort"]);
    throw new SyncError(`rebasing onto origin/${BRANCH} failed: ${(res.stderr || res.stdout).trim()}`);
  }
}

/** Fetch origin's sil-data and integrate it. The remote head, or null when
 * origin has no sil-data yet. */
export function fetchAndIntegrate(world: World, dir: string): string | null {
  if (!remoteHasBranch(targetRoot(world))) return null;
  const remote = fetchBranch(dir);
  integrate(world.name, dir, remote);
  return remote;
}

/** Run `fn`; on any failure record its message as the world's sync error and rethrow. */
export function recorded<T>(world: string, fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      writeSyncState(world, { ...readSyncState(world), error: message });
    } catch (recordErr) {
      throw new SyncError(`${message}; the failure could not be recorded (${(recordErr as Error).message})`);
    }
    throw err;
  }
}

/** Fetch origin's sil-data into the data tree without pushing. */
export function fetchData(world: World): void {
  recorded(world.name, () => {
    const dir = ensureDataTree(world);
    fetchAndIntegrate(world, dir);
    writeSyncState(world.name, { ...readSyncState(world.name), last_fetch: new Date().toISOString() });
  });
}

/** Fetch, integrate and push when `push_interval_minutes` has passed since the
 * last push, or when `force`. A rejected push refetches and retries once. */
export function pushIfDue(world: World, now: Date, force = false): "pushed" | "not-due" | "nothing" {
  return recorded(world.name, () => {
    selfId(world);
    const interval = (world.sync?.push_interval_minutes ?? 0) * 60_000;
    const last = readSyncState(world.name).last_push;
    if (!force && last !== null && now.getTime() - Date.parse(last) < interval) return "not-due";
    const dir = ensureDataTree(world);
    const remote = fetchAndIntegrate(world, dir);
    const stamp = now.toISOString();
    if (remote !== null && git.git(dir, ["rev-parse", "HEAD"]) === remote) {
      writeSyncState(world.name, { ...readSyncState(world.name), last_fetch: stamp });
      return "nothing";
    }
    let res = pushBranch(world.name, dir);
    if (res.code !== 0) {
      fetchAndIntegrate(world, dir);
      res = pushBranch(world.name, dir);
      if (res.code !== 0) throw new SyncError(`git push origin HEAD:refs/heads/${BRANCH}: ${(res.stderr || res.stdout).trim() || `exited ${res.code}`}`);
    }
    writeSyncState(world.name, { ...readSyncState(world.name), last_push: stamp, last_fetch: stamp, error: null });
    return "pushed";
  });
}
