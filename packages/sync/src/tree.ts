// The sil-data worktree of a world's target: bootstrap, the machine claim,
// and the fetch, merge and push against origin.

import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { fsx, isSyncCurator, paths, syncOn, targetRoot, type World } from "@sil/core";
import { git } from "@sil/curriculum";
import { readSyncState, type SyncStep, writeSyncState } from "./state.ts";

export class SyncError extends Error {
  override name = "SyncError";
}

export const BRANCH = "sil-data";
const REMOTE_REF = `refs/remotes/origin/${BRANCH}`;
// The root commit this machine started sil-data with, in the target's config:
// the only history sync may replay onto origin after a lost creation race.
const ROOT_KEY = "sil.syncroot";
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

let tmpSeq = 0;

/** `bytes` in a fresh temp file outside the data tree, on its filesystem. */
export function tempFile(world: string, bytes: string | Uint8Array): string {
  const dir = join(dirname(paths.syncDir(world)), "sync-tmp");
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `${process.pid}-${Date.now()}-${tmpSeq++}`);
  writeFileSync(tmp, bytes);
  return tmp;
}

/** Write `bytes` to `dest` by rename from a temp file outside the data tree,
 * so a crash never leaves a partial file there for a later commit to take. */
export function atomicPut(world: string, dest: string, bytes: string | Uint8Array): void {
  const tmp = tempFile(world, bytes);
  mkdirSync(dirname(dest), { recursive: true });
  renameSync(tmp, dest);
}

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

const roots = (repo: string, ref: string): string[] => git.git(repo, ["rev-list", "--max-parents=0", ref]).split("\n").filter(Boolean);

/** Whether `ref`'s history is the one this machine started: a single root,
 * recorded under ROOT_KEY when sync created it. */
function startedHere(repo: string, ref: string): boolean {
  const recorded = git.git(repo, ["config", "--get", ROOT_KEY], { check: false });
  const r = roots(repo, ref);
  return recorded !== "" && r.length === 1 && r[0] === recorded;
}

const notOurs = (what: string): SyncError =>
  new SyncError(`${what} was not started by sync on this machine; move the ${BRANCH} branch away to let sync create it`);

function createDataTree(world: World, target: string, dir: string): void {
  git.git(target, ["worktree", "prune"]);
  const local = `refs/heads/${BRANCH}`;
  if (git.refExists(target, local)) {
    // Reused only when sync made it: started here, or tracking origin's branch.
    const tracksOrigin = git.refExists(target, REMOTE_REF) && git.gitRaw(target, ["merge-base", local, REMOTE_REF]).code === 0;
    if (!startedHere(target, local) && !tracksOrigin) throw notOurs(`the local ${BRANCH} branch of ${target}`);
  } else if (remoteHasBranch(target)) {
    fetchBranch(target);
    git.git(target, ["branch", "--no-track", BRANCH, REMOTE_REF]);
    git.git(target, ["config", `branch.${BRANCH}.remote`, "origin"]);
    git.git(target, ["config", `branch.${BRANCH}.merge`, local]);
  } else {
    // An empty root commit: a machine that loses the creation race replays
    // everything after it onto the winner's branch (see integrate).
    const tree = git.git(target, ["hash-object", "-t", "tree", "-w", "/dev/null"]);
    const sha = git.git(target, [...quiet(world.name), "commit-tree", tree, "-m", `chore(sync): start sil-data on ${selfId(world)}`]);
    git.git(target, ["branch", "--no-track", BRANCH, sha]);
    git.git(target, ["config", ROOT_KEY, sha]);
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

function writeClaim(world: string, dir: string, self: string, claim: MachineClaim): void {
  atomicPut(world, join(dir, claimRel(self)), `${JSON.stringify(claim, null, 2)}\n`);
}

/** Stage `rels` (paths in the data tree). Returns whether any of them changed. */
export function stagePaths(dir: string, rels: string[]): boolean {
  // -f: the operator's global excludes must not drop a batch or reflection.
  git.git(dir, ["add", "-f", "-A", "--", ...rels]);
  return git.git(dir, ["diff", "--cached", "--name-only", "--", ...rels]) !== "";
}

/** Commit only `rels`, whatever else a crashed run left in the index. */
export function commitStaged(world: string, dir: string, rels: string[], message: string): void {
  git.git(dir, [...quiet(world), "commit", "-q", "-m", message, "--only", "--", ...rels]);
}

/** Update the claim's curator flag and pending proposals; true when they changed. */
export function refreshClaim(world: World, dir: string, self: string): boolean {
  const claim = readClaim(dir, self);
  if (claim === null) throw new SyncError(`${claimRel(self)} is missing from the ${BRANCH} tree`);
  const curator = isSyncCurator(world);
  const pending = pendingProposals(targetRoot(world), world.name);
  if (claim.curator === curator && JSON.stringify(claim.pending_proposals) === JSON.stringify(pending)) return false;
  writeClaim(world.name, dir, self, { ...claim, curator, pending_proposals: pending, updated: new Date().toISOString() });
  return true;
}

/** Run one step; a failure is recorded as that step's error and rethrown. */
export function recorded<T>(world: string, step: SyncStep, fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      const s = readSyncState(world);
      writeSyncState(world, { ...s, errors: { ...s.errors, [step]: message } });
    } catch (recordErr) {
      throw new SyncError(`${message}; the failure could not be recorded (${(recordErr as Error).message})`);
    }
    throw err;
  }
}

function claimTree(world: World): string {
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
    writeClaim(world.name, dir, self, {
      id: self,
      hostname: host,
      created: now,
      curator: isSyncCurator(world),
      pending_proposals: pendingProposals(target, world.name),
      updated: now,
    });
  }
  const rel = claimRel(self);
  if (stagePaths(dir, [rel])) commitStaged(world.name, dir, [rel], `chore(sync): claim machine ${self}`);
  return dir;
}

/** The world's sil-data worktree (`paths.syncDir`), created on first use: it
 * tracks origin's branch when there is one, else starts an orphan branch.
 * Claims `machines/<id>/MACHINE.json` for this host, and throws SyncError when
 * another hostname holds it. The operator's checkout is never switched.
 * Failures are recorded as the `tree` error, which a success clears. */
export function ensureDataTree(world: World): string {
  const dir = recorded(world.name, "tree", () => claimTree(world));
  const s = readSyncState(world.name);
  if (s.errors.tree !== null) writeSyncState(world.name, { ...s, errors: { ...s.errors, tree: null } });
  return dir;
}

/** Bring origin's sil-data into the data tree. Disjoint machine dirs make the
 * merge clean. After a lost creation race the histories are unrelated: the own
 * commits past this machine's recorded root are replayed onto origin's
 * branch, and only when they touch nothing outside `machines/<self>/`. */
function integrate(world: World, dir: string, remote: string): void {
  if (git.isAncestor(dir, remote, "HEAD")) return;
  const base = git.gitRaw(dir, ["merge-base", "HEAD", remote]);
  if (base.code === 0) {
    const res = git.gitRaw(dir, [...quiet(world.name), "merge", "-q", "--no-edit", remote]);
    if (res.code !== 0) {
      git.gitRaw(dir, ["merge", "--abort"]);
      throw new SyncError(`merging origin/${BRANCH} failed: ${(res.stderr || res.stdout).trim()}`);
    }
    return;
  }
  if (base.code !== 1) throw new SyncError(`git merge-base HEAD ${remote}: ${(base.stderr || base.stdout).trim()}`);
  if (!startedHere(dir, "HEAD")) throw notOurs(`the local ${BRANCH} history, unrelated to origin/${BRANCH},`);
  const root = roots(dir, "HEAD")[0]!;
  const own = `machines/${selfId(world)}/`;
  const touched = git.git(dir, ["log", "--format=", "--name-only", "--no-renames", "-m", `${root}..HEAD`]).split("\n").filter(Boolean);
  const outside = [...new Set(touched.filter((p) => !p.startsWith(own)))].sort();
  if (outside.length > 0) {
    throw new SyncError(`the local ${BRANCH} history changes paths outside ${own} (${outside.join(", ")}); not replaying it onto origin/${BRANCH}`);
  }
  const res = git.gitRaw(dir, [...quiet(world.name), "rebase", "-q", "--onto", remote, root]);
  if (res.code !== 0) {
    git.gitRaw(dir, ["rebase", "--abort"]);
    throw new SyncError(`rebasing onto origin/${BRANCH} failed: ${(res.stderr || res.stdout).trim()}`);
  }
}

/** Fetch origin's sil-data and integrate it. The remote head, or null when
 * origin has never had sil-data. A branch fetched or pushed before that is
 * gone from origin now throws SyncError. */
function fetchAndIntegrate(world: World, dir: string): string | null {
  if (!remoteHasBranch(targetRoot(world))) {
    if (git.refExists(dir, REMOTE_REF)) {
      throw new SyncError(`origin's ${BRANCH} branch vanished: it was fetched or pushed before, and origin no longer has it`);
    }
    return null;
  }
  const remote = fetchBranch(dir);
  integrate(world, dir, remote);
  return remote;
}

/** Fetch origin's sil-data into the data tree without pushing. */
export function fetchData(world: World): void {
  recorded(world.name, "fetch", () => {
    const dir = ensureDataTree(world);
    fetchAndIntegrate(world, dir);
    const s = readSyncState(world.name);
    writeSyncState(world.name, { ...s, last_fetch: new Date().toISOString(), errors: { ...s.errors, fetch: null } });
  });
}

export interface PushOptions {
  /** Runs before each push attempt (1, then 2 after a rejection). Tests use it to move origin. */
  beforePush?: (attempt: number) => void;
}

/** Fetch, integrate and push when `push_interval_minutes` has passed since the
 * last push, or when `force`. A rejected push refetches and retries once. */
export function pushIfDue(world: World, now: Date, force = false, opts: PushOptions = {}): "pushed" | "not-due" | "nothing" {
  return recorded(world.name, "push", () => {
    selfId(world);
    const interval = (world.sync?.push_interval_minutes ?? 0) * 60_000;
    const last = readSyncState(world.name).last_push;
    if (!force && last !== null && now.getTime() - Date.parse(last) < interval) return "not-due";
    const dir = ensureDataTree(world);
    const remote = fetchAndIntegrate(world, dir);
    const stamp = now.toISOString();
    if (remote !== null && git.git(dir, ["rev-parse", "HEAD"]) === remote) {
      const s = readSyncState(world.name);
      writeSyncState(world.name, { ...s, last_fetch: stamp, errors: { ...s.errors, push: null } });
      return "nothing";
    }
    opts.beforePush?.(1);
    let res = pushBranch(world.name, dir);
    if (res.code !== 0) {
      fetchAndIntegrate(world, dir);
      opts.beforePush?.(2);
      res = pushBranch(world.name, dir);
      if (res.code !== 0) throw new SyncError(`git push origin HEAD:refs/heads/${BRANCH}: ${(res.stderr || res.stdout).trim() || `exited ${res.code}`}`);
    }
    // Marks the branch as seen on origin, so a later disappearance is an error.
    git.git(dir, ["update-ref", REMOTE_REF, "HEAD"]);
    const s = readSyncState(world.name);
    writeSyncState(world.name, { ...s, last_push: stamp, last_fetch: stamp, errors: { ...s.errors, push: null } });
    return "pushed";
  });
}
