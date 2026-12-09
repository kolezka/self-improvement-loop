// The sil-data worktree of a world's target: bootstrap, the machine claim,
// and the fetch, merge and push against origin. Every git call goes through
// run.ts, which keeps the operator's hooks out.

import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fsx, isSyncCurator, paths, syncOn, targetRoot, type World } from "@sil/core";
import { ensureIdentity, g, isAncestor, isRepo, refExists, remoteFailure, run, type RunResult, SyncError } from "./run.ts";
import { currentHostname, MACHINE_KEY_RE, machineKey } from "./machine.ts";
import { readSyncState, type SyncStep, writeSyncState } from "./state.ts";

export { SyncError } from "./run.ts";

export const BRANCH = "sil-data";
const REMOTE_REF = `refs/remotes/origin/${BRANCH}`;
// The root commit this machine started sil-data with, in the target's own
// (--local) config: the only history sync may replay onto origin after a
// lost creation race.
const ROOT_KEY = "sil.syncroot";

/** The world's own machine id; throws SyncError when sync is off or it has none. */
export function selfId(world: World): string {
  if (!syncOn(world)) throw new SyncError(`sync is not enabled for world ${JSON.stringify(world.name)}`);
  const id = world.sync?.machine_id;
  if (!id) throw new SyncError(`world ${JSON.stringify(world.name)} has sync enabled without a machine_id`);
  return id;
}

/** Origin's sil-data head (`git ls-remote`), or null when origin has none. */
function remoteHead(target: string): string | null {
  const args = ["ls-remote", "--exit-code", "--heads", "origin", `refs/heads/${BRANCH}`];
  const res = run(target, args, { network: true });
  if (res.code === 2) return null;
  const sha = res.stdout.toString().split(/\s/)[0] ?? "";
  if (res.code !== 0 || !/^[0-9a-f]{40,64}$/.test(sha)) throw remoteFailure(target, args, res);
  return sha;
}

function fetchBranch(repo: string): string {
  const args = ["fetch", "-q", "origin", `+refs/heads/${BRANCH}:${REMOTE_REF}`];
  const res = run(repo, args, { network: true });
  if (res.code !== 0) throw remoteFailure(repo, args, res);
  return g(repo, ["rev-parse", REMOTE_REF]);
}

/** Push the commit `sha` to origin's sil-data, leased on `expected`: origin
 * must still be at that sha, or have no branch when it is "" (the creating
 * push only). The commit by id, never HEAD, so what was checked is what goes.
 * A rejection is a non-zero code. */
function pushBranch(dir: string, sha: string, expected: string): RunResult {
  return run(dir, ["push", "-q", `--force-with-lease=refs/heads/${BRANCH}:${expected}`, "origin", `${sha}:refs/heads/${BRANCH}`], { network: true });
}

/** The proposal branches of the world in its target, sorted. */
function pendingProposals(target: string, world: string): string[] {
  const prefix = `refs/heads/curriculum/${world.toLowerCase()}/`;
  return g(target, ["for-each-ref", "--format=%(refname)", prefix])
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
  const top = g(dir, ["rev-parse", "--show-toplevel"], { check: false });
  const common = g(dir, ["rev-parse", "--path-format=absolute", "--git-common-dir"], { check: false });
  const targetCommon = g(target, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const branch = g(dir, ["symbolic-ref", "-q", "HEAD"], { check: false });
  if (top === "" || real(top) !== real(dir) || common === "" || real(common) !== real(targetCommon) || branch !== `refs/heads/${BRANCH}`) {
    throw new SyncError(`${dir} exists and is not the ${BRANCH} worktree of ${target}; move it away to let sync create it`);
  }
  return true;
}

const roots = (repo: string, ref: string): string[] => g(repo, ["rev-list", "--max-parents=0", ref]).split("\n").filter(Boolean);

/** Whether `ref`'s history is the one this machine started: a single root,
 * recorded under ROOT_KEY when sync created it. */
function startedHere(repo: string, ref: string): boolean {
  // --local: a value inherited from the global or system config is not this repo's record.
  const recorded = g(repo, ["config", "--local", "--get", ROOT_KEY], { check: false });
  const r = roots(repo, ref);
  return recorded !== "" && r.length === 1 && r[0] === recorded;
}

const notOurs = (what: string): SyncError =>
  new SyncError(`${what} was not started by sync on this machine; move the ${BRANCH} branch away to let sync create it`);

export interface TreeOptions {
  /** Called right after a new orphan branch is created. A throw there is a crash at that point. For tests. */
  interrupt?: (point: "branch") => void;
}

/** Whether `target` still registers a worktree at `dir`, which is missing:
 * a sync dir deleted by hand. `worktree add` refuses that path, and the
 * branch reads as checked out there. */
function staleEntryAt(target: string, dir: string): boolean {
  let parent: string;
  try {
    parent = join(real(dirname(dir)), basename(dir));
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return false;
    throw err;
  }
  for (const line of g(target, ["worktree", "list", "--porcelain", "-z"]).split("\0")) {
    if (!line.startsWith("worktree ")) continue;
    const path = line.slice("worktree ".length);
    if (path === dir || path === parent) return true;
  }
  return false;
}

function createDataTree(world: World, target: string, dir: string, opts: TreeOptions): void {
  // Only the sync dir's own entry: a prune would also drop the operator's
  // worktrees whose directories are merely unmounted or moved.
  if (staleEntryAt(target, dir)) g(target, ["worktree", "remove", "--force", dir]);
  const local = `refs/heads/${BRANCH}`;
  const existing = refExists(target, local);
  const head = existing ? null : remoteHead(target);
  if (existing) {
    // Reused only when sync made it: started here, or tracking origin's branch.
    const seen = readSyncState(world.name).remote_seen;
    const tracksOrigin =
      (refExists(target, REMOTE_REF) && run(target, ["merge-base", local, REMOTE_REF]).code === 0) ||
      (seen !== null && refExists(target, seen) && isAncestor(target, seen, local));
    if (!startedHere(target, local) && !tracksOrigin) throw notOurs(`the local ${BRANCH} branch of ${target}`);
  } else if (head !== null) {
    markSeen(world.name, head);
    markSeen(world.name, fetchBranch(target));
    g(target, ["branch", "--no-track", BRANCH, REMOTE_REF]);
    g(target, ["config", `branch.${BRANCH}.remote`, "origin"]);
    g(target, ["config", `branch.${BRANCH}.merge`, local]);
  } else {
    // An empty root commit: a machine that loses the creation race replays
    // everything after it onto the winner's branch (see integrate).
    const tree = g(target, ["hash-object", "-t", "tree", "-w", "/dev/null"]);
    const sha = g(target, ["commit-tree", tree, "-m", `chore(sync): start sil-data on ${selfId(world)}`]);
    // The record first: a crash after the branch exists must not strand it as foreign.
    g(target, ["config", "--local", ROOT_KEY, sha]);
    g(target, ["branch", "--no-track", BRANCH, sha]);
    opts.interrupt?.("branch");
  }
  mkdirSync(dirname(dir), { recursive: true });
  g(target, ["worktree", "add", "-q", dir, BRANCH]);
}

export interface MachineClaim {
  id: string;
  /** The claiming machine's key (machine.ts). Absent only in a claim written before keys. */
  machine_key?: string;
  /** Informational: refreshed when this machine's hostname changes. */
  hostname: string;
  created: string;
  curator: boolean;
  pending_proposals: string[];
  updated: string;
}

const claimRel = (self: string): string => `machines/${self}/MACHINE.json`;

function parseClaim(text: string, where: string): MachineClaim {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new SyncError(`${where} is not JSON`);
  }
  const c = v as Partial<MachineClaim> | null;
  if (c === null || typeof c !== "object" || typeof c.hostname !== "string" || typeof c.created !== "string") {
    throw new SyncError(`${where} has no hostname or created time`);
  }
  if (c.machine_key !== undefined && (typeof c.machine_key !== "string" || !MACHINE_KEY_RE.test(c.machine_key))) {
    throw new SyncError(`${where} has a machine_key that is not 32 hex digits`);
  }
  return c as MachineClaim;
}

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
  return parseClaim(readFileSync(file, "utf8"), `${claimRel(self)} in the ${BRANCH} tree`);
}

/** The claim for `self` in commit `ref`, or null when it has none. */
function claimAt(dir: string, ref: string, self: string): MachineClaim | null {
  const rel = claimRel(self);
  if (g(dir, ["ls-tree", "--name-only", ref, "--", rel]) === "") return null;
  return parseClaim(g(dir, ["cat-file", "blob", `${ref}:${rel}`]), `${rel} on origin/${BRANCH}`);
}

/** Whether `claim` is this machine's: its key, or for a claim from before keys, this hostname. */
const ownClaim = (claim: MachineClaim, key: string, host: string): boolean =>
  claim.machine_key !== undefined ? claim.machine_key === key : claim.hostname === host;

function claimedElsewhere(world: World, self: string, claim: MachineClaim): SyncError {
  return new SyncError(
    `machine_id ${JSON.stringify(self)} of world ${JSON.stringify(world.name)} is claimed in ${BRANCH} by another machine ` +
      `(host ${JSON.stringify(claim.hostname)}); pick another id with sil sync enable --world ${world.name} --machine-id <slug>`,
  );
}

function writeClaim(world: string, dir: string, self: string, claim: MachineClaim): void {
  atomicPut(world, join(dir, claimRel(self)), `${JSON.stringify(claim, null, 2)}\n`);
}

/** Stage `rels` (paths in the data tree). Returns whether any of them changed. */
export function stagePaths(dir: string, rels: string[]): boolean {
  // -f: the operator's global excludes must not drop a batch or reflection.
  g(dir, ["add", "-f", "-A", "--", ...rels]);
  return g(dir, ["diff", "--cached", "--name-only", "--", ...rels]) !== "";
}

/** Commit only `rels`, whatever else a crashed run left in the index. */
export function commitStaged(world: string, dir: string, rels: string[], message: string): void {
  g(dir, ["commit", "-q", "-m", message, "--only", "--", ...rels]);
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

function claimTree(world: World, opts: TreeOptions): string {
  const self = selfId(world);
  const target = targetRoot(world);
  if (!isRepo(target)) throw new SyncError(`the target of world ${JSON.stringify(world.name)} (${target}) is not a git repo`);
  if (g(target, ["remote", "get-url", "origin"], { check: false }) === "") {
    throw new SyncError(`the target of world ${JSON.stringify(world.name)} (${target}) has no origin remote`);
  }
  ensureIdentity(target);
  const dir = paths.syncDir(world.name);
  if (!isDataTree(target, dir)) createDataTree(world, target, dir, opts);

  const key = machineKey();
  const host = currentHostname();
  const claim = readClaim(dir, self);
  if (claim !== null && !ownClaim(claim, key, host)) throw claimedElsewhere(world, self, claim);
  if (claim === null) {
    const now = new Date().toISOString();
    writeClaim(world.name, dir, self, {
      id: self,
      machine_key: key,
      hostname: host,
      created: now,
      curator: isSyncCurator(world),
      pending_proposals: pendingProposals(target, world.name),
      updated: now,
    });
  } else if (claim.machine_key !== key || claim.hostname !== host) {
    // Adopts a claim from before keys, or follows a renamed host.
    writeClaim(world.name, dir, self, { ...claim, machine_key: key, hostname: host, updated: new Date().toISOString() });
  }
  const rel = claimRel(self);
  if (stagePaths(dir, [rel])) commitStaged(world.name, dir, [rel], `chore(sync): claim machine ${self}`);
  return dir;
}

/** The world's sil-data worktree (`paths.syncDir`), created on first use: it
 * tracks origin's branch when there is one, else starts an orphan branch.
 * Claims `machines/<id>/MACHINE.json` for this machine's key, and throws
 * SyncError when another machine's key holds it. The operator's checkout is never switched.
 * Failures are recorded as the `tree` error, which a success clears. */
export function ensureDataTree(world: World, opts: TreeOptions = {}): string {
  const dir = recorded(world.name, "tree", () => claimTree(world, opts));
  const s = readSyncState(world.name);
  if (s.errors.tree !== null) writeSyncState(world.name, { ...s, errors: { ...s.errors, tree: null } });
  return dir;
}

/** Bring origin's sil-data into the data tree. Disjoint machine dirs make the
 * merge clean. After a lost creation race the histories are unrelated: the own
 * commits past this machine's recorded root are replayed onto origin's
 * branch, and only when they touch nothing outside `machines/<self>/`. */
function integrate(world: World, dir: string, remote: string): void {
  if (isAncestor(dir, remote, "HEAD")) return;
  const base = run(dir, ["merge-base", "HEAD", remote]);
  if (base.code === 0) {
    // The operator's merge options (--no-commit, --squash) or strategy (pull.twohead=ours) would drop the remote's side.
    const res = run(dir, ["-c", `branch.${BRANCH}.mergeOptions=`, "merge", "-q", "-s", "ort", "--no-edit", "--commit", "--ff", remote]);
    if (res.code !== 0) {
      run(dir, ["merge", "--abort"]);
      throw new SyncError(`merging origin/${BRANCH} failed: ${(res.stderr || res.stdout.toString()).trim()}`);
    }
    requireKeeps(world, dir, remote, "HEAD");
    return;
  }
  if (base.code !== 1) throw new SyncError(`git merge-base HEAD ${remote}: ${(base.stderr || base.stdout.toString()).trim()}`);
  if (!startedHere(dir, "HEAD")) throw notOurs(`the local ${BRANCH} history, unrelated to origin/${BRANCH},`);
  const root = roots(dir, "HEAD")[0]!;
  const own = `machines/${selfId(world)}/`;
  const touched = g(dir, ["log", "--format=", "--name-only", "--no-renames", "-m", `${root}..HEAD`]).split("\n").filter(Boolean);
  const outside = [...new Set(touched.filter((p) => !p.startsWith(own)))].sort();
  if (outside.length > 0) {
    throw new SyncError(`the local ${BRANCH} history changes paths outside ${own} (${outside.join(", ")}); not replaying it onto origin/${BRANCH}`);
  }
  const res = run(dir, ["rebase", "-q", "--onto", remote, root]);
  if (res.code !== 0) {
    run(dir, ["rebase", "--abort"]);
    throw new SyncError(`rebasing onto origin/${BRANCH} failed: ${(res.stderr || res.stdout.toString()).trim()}`);
  }
  requireKeeps(world, dir, remote, "HEAD");
}

/** The entries directly under `machines/` of a commit: name to "mode type id". */
function machineEntries(dir: string, commit: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const entry of g(dir, ["ls-tree", "-z", commit, "--", "machines/"]).split("\0").filter(Boolean)) {
    const tab = entry.indexOf("\t");
    out.set(entry.slice(tab + 1), entry.slice(0, tab));
  }
  return out;
}

/** Throw unless `commit` has `remote` in its history and holds every entry of
 * `machines/` that `remote` has, other than this machine's own dir, with the
 * same tree. A leased push of anything else would replace the peers' commits
 * or files on origin. */
function requireKeeps(world: World, dir: string, remote: string, commit: string): void {
  if (!isAncestor(dir, remote, commit)) {
    throw new SyncError(`the local ${BRANCH} head does not contain origin/${BRANCH} at ${remote}; not pushing over it`);
  }
  const own = `machines/${selfId(world)}`;
  const mine = machineEntries(dir, commit);
  for (const [name, entry] of machineEntries(dir, remote)) {
    if (name !== own && mine.get(name) !== entry) {
      throw new SyncError(`the local ${BRANCH} head changes ${name}, which origin/${BRANCH} has at ${remote}; not pushing over it`);
    }
  }
}

/** Record that origin had sil-data at `sha`. Kept in the sync state, not in a
 * ref, so a pruning fetch cannot erase it. */
function markSeen(world: string, sha: string): void {
  const s = readSyncState(world);
  if (s.remote_seen !== sha) writeSyncState(world, { ...s, remote_seen: sha });
}

/** Fetch origin's sil-data and integrate it. The remote head, or null when
 * origin has never had sil-data. A branch fetched or pushed before that is
 * gone from origin now throws SyncError. */
function fetchAndIntegrate(world: World, dir: string, opts: FetchOptions = {}): string | null {
  const head = remoteHead(targetRoot(world));
  if (head === null) {
    const seen = seenEvidence(world, dir);
    if (seen !== null) throw new SyncError(`origin's ${BRANCH} branch vanished: ${seen}, and origin no longer has it; not recreating it`);
    return null;
  }
  markSeen(world.name, head);
  opts.interrupt?.("listed");
  const remote = fetchBranch(dir);
  markSeen(world.name, remote);
  // Before the merge: two machines that claimed one id would otherwise meet as an add/add conflict.
  const self = selfId(world);
  const theirs = claimAt(dir, remote, self);
  if (theirs !== null && !ownClaim(theirs, machineKey(), currentHostname())) throw claimedElsewhere(world, self, theirs);
  integrate(world, dir, remote);
  return remote;
}

/** Why origin's sil-data counts as seen before, or null when nothing says so:
 * the recorded observation, the tracking ref, or another machine's dir in the
 * local history. Any one is enough, so a lost state database alone does not
 * let a deleted branch be recreated. */
function seenEvidence(world: World, dir: string): string | null {
  const seen = readSyncState(world.name).remote_seen;
  if (seen !== null) return `it was seen at ${seen}`;
  if (refExists(dir, REMOTE_REF)) return `${REMOTE_REF} exists`;
  // Every commit's tree, not only HEAD's: a peer dir removed since still proves
  // the branch was shared. Trees, not diffs, so no log or quoting config applies.
  const own = `machines/${selfId(world)}`;
  for (const commit of g(dir, ["rev-list", "HEAD"]).split("\n").filter(Boolean)) {
    for (const name of machineEntries(dir, commit).keys()) {
      if (name !== own) return `the local history has ${name}`;
    }
  }
  return null;
}

export interface FetchOptions {
  /** Called after `ls-remote` answered and before the fetch. Tests use it to move or break origin there. */
  interrupt?: (point: "listed") => void;
}

/** Fetch origin's sil-data into the data tree without pushing. */
export function fetchData(world: World, opts: FetchOptions = {}): void {
  recorded(world.name, "fetch", () => {
    const dir = ensureDataTree(world);
    fetchAndIntegrate(world, dir, opts);
    const s = readSyncState(world.name);
    writeSyncState(world.name, { ...s, last_fetch: new Date().toISOString(), errors: { ...s.errors, fetch: null } });
  });
}

export interface PushOptions {
  /** Runs before each push attempt (1, then 2 after a rejection). Tests use it to move origin. */
  beforePush?: (attempt: number) => void;
  /** Runs after the outgoing commit passed its checks, before it is pushed. Tests use it to move HEAD. */
  afterCheck?: (attempt: number) => void;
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
    if (remote !== null && g(dir, ["rev-parse", "HEAD"]) === remote) {
      const s = readSyncState(world.name);
      writeSyncState(world.name, { ...s, last_fetch: stamp, errors: { ...s.errors, push: null } });
      return "nothing";
    }
    // The commit that passed the checks against `expected`, pushed by id.
    // Only the push that creates the branch, with nothing ever seen, expects it absent.
    const attempt = (n: number, expected: string | null): { sha: string; res: RunResult } => {
      opts.beforePush?.(n);
      const sha = g(dir, ["rev-parse", "HEAD"]);
      if (expected !== null) requireKeeps(world, dir, expected, sha);
      opts.afterCheck?.(n);
      return { sha, res: pushBranch(dir, sha, expected ?? "") };
    };
    let { sha, res } = attempt(1, remote);
    if (res.code !== 0) {
      ({ sha, res } = attempt(2, fetchAndIntegrate(world, dir)));
      if (res.code !== 0) throw remoteFailure(dir, ["push", "origin", `HEAD:refs/heads/${BRANCH}`], res);
    }
    const s = readSyncState(world.name);
    writeSyncState(world.name, {
      ...s,
      last_push: stamp,
      last_fetch: stamp,
      remote_seen: sha,
      errors: { ...s.errors, push: null },
    });
    return "pushed";
  });
}
