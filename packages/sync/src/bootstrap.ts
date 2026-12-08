// What `sil sync enable` checks before it turns sync on, and the machine
// claims the sync tree holds, read for status and the curator switch.

import { type Dirent, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fsx, paths, redactRemote, requireSyncRoot, type World } from "@sil/core";
import { failure, g, isRepo, refExists, run, type RunResult, SyncError } from "./run.ts";

const CHECK_REF = "refs/sil/enable-check";
const MAX_CLAIM_BYTES = 64 * 1024;

const clone = (target: string, why: string): SyncError =>
  new SyncError(`${why}; clone origin into ${target} instead (move the current one away first), then enable sync again`);

/** A failed call to origin, with what git or the remote wrote masked: a
 * credential in the URL must not reach the terminal or a log. */
function remoteFailure(args: string[], res: RunResult, url: string): SyncError {
  const detail = redactRemote(res.stderr || res.stdout.toString(), url).trim() || `exited ${res.code}`;
  return new SyncError(`git ${args.join(" ")}: ${detail}`);
}

/** Throws SyncError unless `target` is a repo with an origin whose default
 * branch shares history with the local one. Returns that branch name, read
 * from origin's HEAD, never guessed. */
export function checkOriginHistory(target: string): { branch: string } {
  if (!isRepo(target)) throw clone(target, `${target} is not a git repo`);
  const url = g(target, ["remote", "get-url", "origin"], { check: false });
  if (url === "") {
    throw new SyncError(`${target} has no origin remote; add one with git -C ${target} remote add origin <url>`);
  }
  const lsArgs = ["ls-remote", "--symref", "origin", "HEAD"];
  const ls = run(target, lsArgs, { network: true });
  if (ls.code !== 0) throw remoteFailure(lsArgs, ls, url);
  const m = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(ls.stdout.toString());
  if (!m) {
    throw new SyncError(`origin has no default branch yet; on the first machine push it with git -C ${target} push -u origin <branch>`);
  }
  const branch = m[1]!;
  const fetchArgs = ["fetch", "-q", "--no-tags", "--refmap=", "origin", `+refs/heads/${branch}:${CHECK_REF}`];
  const fetched = run(target, fetchArgs, { network: true });
  if (fetched.code !== 0) throw remoteFailure(fetchArgs, fetched, url);
  try {
    const local = refExists(target, `refs/heads/${branch}`) ? `refs/heads/${branch}` : refExists(target, "HEAD") ? "HEAD" : null;
    if (local === null) throw clone(target, `${target} has no commits`);
    const base = run(target, ["merge-base", local, CHECK_REF]);
    if (base.code === 1) throw clone(target, `the history of ${target} is unrelated to origin's ${branch}`);
    if (base.code !== 0) throw failure(["merge-base", local, CHECK_REF], base);
  } finally {
    g(target, ["update-ref", "-d", CHECK_REF]);
  }
  return { branch };
}

export interface PeerClaim {
  /** The machine dir's name. */
  id: string;
  hostname: string | null;
  updated: string | null;
  curator: boolean | null;
  pending_proposals: string[] | null;
  /** Why the claim could not be read; the other fields are null then. */
  problem: string | null;
}

/** One machine's MACHINE.json. Peers write this tree, so a link is never followed. */
function readPeer(dir: string, id: string): PeerClaim {
  const none = (problem: string): PeerClaim => ({ id, hostname: null, updated: null, curator: null, pending_proposals: null, problem });
  const file = join(dir, id, "MACHINE.json");
  let stat;
  try {
    stat = lstatSync(file);
  } catch (err) {
    return none(`MACHINE.json cannot be read (${fsx.errnoCode(err)})`);
  }
  if (!stat.isFile()) return none("MACHINE.json is not a regular file");
  if (stat.size > MAX_CLAIM_BYTES) return none(`MACHINE.json is larger than ${MAX_CLAIM_BYTES} bytes`);
  let v: unknown;
  try {
    v = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return none("MACHINE.json is not JSON");
  }
  if (v === null || typeof v !== "object" || Array.isArray(v)) return none("MACHINE.json is not an object");
  const c = v as Record<string, unknown>;
  const pending = c["pending_proposals"];
  if (typeof c["curator"] !== "boolean") return none("MACHINE.json has no boolean curator");
  if (!Array.isArray(pending) || !pending.every((p) => typeof p === "string")) return none("MACHINE.json has no pending_proposals list");
  return {
    id,
    hostname: typeof c["hostname"] === "string" ? c["hostname"] : null,
    updated: typeof c["updated"] === "string" ? c["updated"] : null,
    curator: c["curator"],
    pending_proposals: [...pending] as string[],
    problem: null,
  };
}

/** Every machine claim in the world's sync tree as last fetched, by id. A
 * claim that cannot be read is listed with its problem, never dropped. A
 * linked sync dir or `machines` dir throws StateReadError. */
export function readMachineClaims(world: World): PeerClaim[] {
  requireSyncRoot(world.name);
  const dir = join(paths.syncDir(world.name), "machines");
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return [];
    throw new SyncError(`the sync machines dir cannot be listed (${fsx.errnoCode(err)})`);
  }
  const out: PeerClaim[] = [];
  for (const e of entries.filter((x) => !x.name.startsWith(".")).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.isSymbolicLink()) out.push({ id: e.name, hostname: null, updated: null, curator: null, pending_proposals: null, problem: "the machine dir is a symlink" });
    else if (e.isDirectory()) out.push(readPeer(dir, e.name));
  }
  return out;
}
