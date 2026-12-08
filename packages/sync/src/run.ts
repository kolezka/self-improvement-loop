// The one git runner of @sil/sync. It runs in the operator's repo from a
// background worker, so their hooks and signing key are never triggered, and
// the environment is passed explicitly (Bun hands a child the env of process
// start otherwise).

import { statSync } from "node:fs";
import { redactRemote } from "@sil/core";
import { git as curriculumGit } from "@sil/curriculum";

const NO_HOOKS = ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false"];
// The tree holds exact bytes: the operator's line-ending conversion must not
// rewrite a checkout or a staged file.
const EXACT_BYTES = ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "-c", "core.safecrlf=false"];
// A local git command that has not answered in a minute is stuck, not slow.
const LOCAL_TIMEOUT_MS = 60_000;
// A remote that has not answered in two minutes is down, not slow.
const NET_TIMEOUT_MS = 120_000;

export class SyncError extends Error {
  override name = "SyncError";
}

export interface RunResult {
  code: number | null;
  stdout: Buffer;
  stderr: string;
}

interface RunOptions {
  network?: boolean;
  stdin?: string;
}

/** Run git; a non-zero exit is returned, a failure to start or a signal throws SyncError. */
export function run(repo: string, args: string[], opts: RunOptions = {}): RunResult {
  const timeout = opts.network ? NET_TIMEOUT_MS : LOCAL_TIMEOUT_MS;
  const env: Record<string, string | undefined> = { ...process.env };
  if (opts.network) env["GIT_TERMINAL_PROMPT"] = "0";
  const started = Date.now();
  let proc;
  try {
    proc = Bun.spawnSync(["git", ...NO_HOOKS, ...EXACT_BYTES, ...args], {
      cwd: repo,
      env,
      stdin: opts.stdin === undefined ? "ignore" : Buffer.from(opts.stdin),
      stdout: "pipe",
      stderr: "pipe",
      timeout,
    });
  } catch (e) {
    throw new SyncError(`git ${args.join(" ")} could not start: ${(e as Error).message}`);
  }
  const signal = proc.exitCode === null ? (proc.signalCode ?? null) : null;
  if (signal !== null) throw new SyncError(curriculumGit.signalMessage(args, signal, Date.now() - started, timeout));
  return { code: proc.exitCode, stdout: proc.stdout, stderr: proc.stderr.toString() };
}

export const failure = (args: string[], res: RunResult): SyncError =>
  new SyncError(`git ${args.join(" ")}: ${(res.stderr || res.stdout.toString()).trim() || `exited ${res.code}`}`);

/** A failed call to origin, with what git or the remote wrote masked against
 * origin's fetch and push URLs: a credential in either must not reach an
 * error, the sync state or a log. Never throws: a URL lookup that fails is
 * skipped and the text is masked with what was found. */
export function remoteFailure(repo: string, args: string[], res: RunResult, lookup: (repo: string, args: string[]) => RunResult = run): SyncError {
  // Every URL: a remote can have several, and each push URL its own credential.
  // Gathered before any masking, so the secrets of all of them are weighed together.
  const urls: string[] = [];
  for (const which of [["--all"], ["--push", "--all"]]) {
    let listed: RunResult;
    try {
      listed = lookup(repo, ["remote", "get-url", ...which, "origin"]);
    } catch {
      // A lookup that cannot run costs its URLs only: the other still counts,
      // and the diagnostic below is the error worth reporting.
      continue;
    }
    if (listed.code !== 0) continue;
    urls.push(...listed.stdout.toString().split("\n").map((u) => u.trim()).filter(Boolean));
  }
  // With no URL found the userinfo mask still applies.
  const detail = redactRemote(res.stderr || res.stdout.toString(), urls);
  return new SyncError(`git ${args.join(" ")}: ${detail.trim() || `exited ${res.code}`}`);
}

/** Run git and return stdout trimmed; a non-zero exit throws SyncError, or
 * gives "" with `check: false`. */
export function g(repo: string, args: string[], opts: { check?: boolean } = {}): string {
  const res = run(repo, args);
  if (res.code !== 0) {
    if (opts.check === false) return "";
    throw failure(args, res);
  }
  return res.stdout.toString().trim();
}

export const refExists = (repo: string, ref: string): boolean => g(repo, ["rev-parse", "--verify", "--quiet", ref], { check: false }) !== "";

export const isAncestor = (repo: string, ancestor: string, descendant: string): boolean =>
  run(repo, ["merge-base", "--is-ancestor", ancestor, descendant]).code === 0;

export function isRepo(path: string): boolean {
  try {
    if (!statSync(path).isDirectory()) return false;
  } catch {
    return false;
  }
  return g(path, ["rev-parse", "--git-dir"], { check: false }) !== "";
}

/** Give the repo an identity of its own only when git cannot resolve one. */
export function ensureIdentity(repo: string): void {
  if (run(repo, ["var", "GIT_COMMITTER_IDENT"]).code === 0) return;
  g(repo, ["config", "--local", "user.email", "loop@self-improvement-loop.local"]);
  g(repo, ["config", "--local", "user.name", "self-improvement-loop"]);
}

/** The contents of blobs by object id, in order, read with one `git cat-file --batch`. */
export function catBlobs(repo: string, ids: string[]): Buffer[] {
  if (ids.length === 0) return [];
  const args = ["cat-file", "--batch"];
  const res = run(repo, args, { stdin: `${ids.join("\n")}\n` });
  if (res.code !== 0) throw failure(args, res);
  const out = res.stdout;
  const blobs: Buffer[] = [];
  let at = 0;
  for (const id of ids) {
    const nl = out.indexOf(0x0a, at);
    const header = out.subarray(at, nl).toString();
    const m = /^(\S+) blob (\d+)$/.exec(header);
    if (nl === -1 || !m || m[1] !== id) throw new SyncError(`git cat-file --batch: unexpected answer for ${id}: ${JSON.stringify(header)}`);
    const size = Number(m[2]);
    blobs.push(out.subarray(nl + 1, nl + 1 + size));
    at = nl + 1 + size + 1;
  }
  return blobs;
}
