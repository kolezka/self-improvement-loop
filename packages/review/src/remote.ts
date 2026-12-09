// The two operations in this package that reach the network: push, and `gh`.
//
// Everything here runs past the merge boundary, so nothing throws out of
// `publish`: the artifact is already on the default branch and an exception here
// would contradict that. Failures are recorded in the result the caller returns.

import { ReviewError, type World } from "@sil/core";
import { git } from "@sil/curriculum";
import type { Snapshot } from "./snapshot.ts";

export const GH_TIMEOUT_MS = 60_000;
export const NET_TIMEOUT_MS = 120_000;

export interface RemoteOps {
  hasGh(): boolean;
  gh(repo: string, args: string[]): string;
  push(repo: string, args: string[]): void;
  lsRemote(repo: string, ref: string): string;
  fetch(repo: string, ref: string): void;
}

const realOps: RemoteOps = {
  hasGh: () => git.hasGh(),
  gh(repo, args) {
    const exe = Bun.which("gh");
    if (exe === null) throw new ReviewError("gh not found on PATH");
    const proc = Bun.spawnSync([exe, ...args], {
      cwd: repo,
      stdout: "pipe",
      stderr: "pipe",
      timeout: GH_TIMEOUT_MS,
      env: { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", GIT_TERMINAL_PROMPT: "0" },
    });
    if (proc.exitCode !== 0) {
      throw new ReviewError(`gh ${args.join(" ")}: ${proc.stderr.toString().trim() || "failed"}`);
    }
    return proc.stdout.toString().trim();
  },
  push(repo, args) {
    git.git(repo, ["push", ...args], { timeout: NET_TIMEOUT_MS });
  },
  /** What `origin/<ref>` points at on the server right now.
   *
   * `ls-remote` rather than a remote-tracking ref: the tracking ref reports the
   * last fetch, which is the staleness this check exists to catch. */
  lsRemote(repo, ref) {
    const line = git.git(repo, ["ls-remote", "origin", `refs/heads/${ref}`], { timeout: NET_TIMEOUT_MS });
    return line ? line.split("\t")[0]!.trim() : "";
  },
  fetch(repo, ref) {
    git.git(repo, ["fetch", "-q", "origin", `refs/heads/${ref}`], { timeout: NET_TIMEOUT_MS });
  },
};

let override: Partial<RemoteOps> | null = null;

/** Install a stand-in for the network half. Pass null to restore the real one. */
export function setRemoteOps(ops: Partial<RemoteOps> | null): void {
  override = ops;
}

function ops(): RemoteOps {
  return override ? { ...realOps, ...override } : realOps;
}

export interface PublishResult {
  pushed?: boolean;
  pr?: number | null;
  pr_url?: string;
  remote_error?: string;
}

/** What publish reads of a snapshot: a ledger commit outside any proposal
 * names its own branch and pattern. */
export type PublishTarget = Pick<Snapshot, "repo" | "base_ref" | "base_sha" | "branch" | "pattern">;

/** Push or open a pull request, per the world's `remote` setting. `prepared`
 * is an accept's merge commit, or with `rejecting` a reject's watermark commit.
 * `text` replaces the pull request's title and body. */
export function publish(
  world: World,
  snap: PublishTarget,
  prepared: string,
  artifactType: string,
  retiring = false,
  rejecting = false,
  text?: { title: string; body: string },
): PublishResult {
  const out: PublishResult = {};
  if (world.remote === "none") return out;
  const io = ops();
  const { repo, base_ref: defaultRef, branch, pattern } = snap;

  let remoteBase: string;
  try {
    if (world.remote === "pr" && !io.hasGh()) {
      out.remote_error = "gh not found on PATH; the artifact is merged locally but no pull request was opened";
      return out;
    }
    remoteBase = checkedRemoteBase(io, snap, prepared, world.remote === "pr");
  } catch (e) {
    out.remote_error = `merged locally, not published: ${(e as Error).message}\n` +
      `Check origin/${defaultRef} and reconcile or review the commits before publishing manually.`;
    return out;
  }

  if (world.remote === "push") {
    const ref = `refs/heads/${defaultRef}`;
    try {
      io.push(repo, ["-q", `--force-with-lease=${ref}:${remoteBase}`, "origin", `${prepared}:${ref}`]);
      out.pushed = true;
    } catch (e) {
      out.remote_error = `merged locally, not pushed: ${(e as Error).message}`;
    }
    return out;
  }

  try {
    io.push(repo, ["-q", "origin", `${prepared}:refs/heads/${branch}`]);
    // A retirement deletes the artifact. Read by a team, a pull request that
    // announces a promotion for it is the same wrong record the ledger kept.
    const title = text ? text.title : rejecting
      ? `chore(curriculum): reject ${pattern}`
      : retiring ? `feat(${artifactType}): retire ${pattern} (reviewed)` : `feat(${artifactType}): ${pattern} (reviewed)`;
    const body = text ? text.body : rejecting
      ? `Records the rejection of \`${pattern}\` in world \`${world.name}\`: the proposal is discarded and the ledger ` +
        "watermark moves, so the pattern needs new evidence before it is proposed again."
      : retiring
      ? `Retires \`${pattern}\` in world \`${world.name}\`: the artifact is deleted and nothing serves the pattern. ` +
        "Reviewed in the loop UI: the artifact being removed, its source reflections and the full diff."
      : `Promotes \`${pattern}\` from the curriculum loop in world \`${world.name}\`. ` +
        "Reviewed in the loop UI: the artifact body, its source reflections and the full diff.";
    io.gh(repo, ["pr", "create", "--base", defaultRef, "--head", branch, "--title", title, "--body", body]);
    const listed: unknown = JSON.parse(
      io.gh(repo, ["pr", "list", "--head", branch, "--base", defaultRef, "--state", "open", "--json", "number,url", "--limit", "1"]) || "[]",
    );
    const first = Array.isArray(listed) && listed.length > 0 ? (listed[0] as Record<string, unknown>) : null;
    if (!first) {
      out.remote_error = `opened a pull request for ${branch} but could not read it back`;
      return out;
    }
    out.pr = Number(first["number"]);
    out.pr_url = String(first["url"] ?? "");
    const moved = prMoved(io, repo, defaultRef, out.pr, prepared, remoteBase);
    if (moved) {
      out.remote_error = moved;
      return out;
    }
    io.gh(repo, ["pr", "merge", String(out.pr), "--merge", "--match-head-commit", prepared]);
  } catch (e) {
    // Already merged locally; this is a warning.
    out.remote_error = `merged locally, but the pull request step failed: ${(e as Error).message}`;
  }
  return out;
}

function hasCommit(repo: string, sha: string): boolean {
  try {
    git.git(repo, ["cat-file", "-e", `${sha}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

/** True when every commit origin has and `prepared` lacks is a merge whose tree
 * equals the tree of a parent that already contains every other parent:
 * GitHub's `--merge` of an up-to-date branch, which adds and drops nothing. */
function onlyEmptyMerges(repo: string, remoteBase: string, prepared: string): boolean {
  const extra = git.git(repo, ["rev-list", "--parents", `${prepared}..${remoteBase}`]);
  if (!extra) return true;
  for (const line of extra.split("\n")) {
    const [sha, ...parents] = line.trim().split(" ");
    if (parents.length < 2) return false;
    const tree = git.git(repo, ["rev-parse", `${sha}^{tree}`]);
    const tip = parents.find((p) => parents.every((o) => o === p || git.isAncestor(repo, o, p)));
    if (!tip || git.git(repo, ["rev-parse", `${tip}^{tree}`]) !== tree) return false;
  }
  return true;
}

function checkedRemoteBase(io: RemoteOps, snap: PublishTarget, prepared: string, prMode: boolean): string {
  const { repo, base_ref: defaultRef, base_sha: reviewedBase } = snap;
  const remoteBase = io.lsRemote(repo, defaultRef);
  if (!remoteBase) throw new ReviewError(`cannot read origin/${defaultRef}`);
  // A merge GitHub made is on origin only; the range checks below need it here.
  if (!hasCommit(repo, remoteBase)) io.fetch(repo, defaultRef);
  if (!hasCommit(repo, remoteBase)) throw new ReviewError(`cannot fetch origin/${defaultRef} at ${remoteBase}`);

  // Accept builds prepared from the staged head and the reviewed base. The
  // staged-only range was reviewed; any newly published base commits were not.
  const outsideReview = git.git(repo, ["log", "--format=%H %s", `${remoteBase}..${reviewedBase}`, "--"]);
  if (outsideReview) {
    throw new ReviewError(`these commits are not in the reviewed range and are absent from origin/${defaultRef}:\n${outsideReview}`);
  }
  // An exact lease checks ref identity, not fast-forward ancestry.
  // A pull request merges into origin, so origin may sit on content-free merge
  // commits of earlier accepts. A direct push replaces the ref and stays strict.
  if (!git.isAncestor(repo, remoteBase, prepared) && !(prMode && onlyEmptyMerges(repo, remoteBase, prepared))) {
    throw new ReviewError(`origin/${defaultRef} at ${remoteBase} is not an ancestor of accepted commit ${prepared}`);
  }
  return remoteBase;
}

/** Why this pull request must not be merged now, or null when nothing moved.
 *
 * GitHub enforces the expected head at merge time. This precheck reports both a
 * moved head and a base that changed after preflight; GitHub does not lease the base. */
function prMoved(
  io: RemoteOps,
  repo: string,
  defaultRef: string,
  number: number,
  headAtCreate: string,
  baseAtCreate: string,
): string | null {
  let headNow: string;
  try {
    const raw: unknown = JSON.parse(io.gh(repo, ["pr", "view", String(number), "--json", "headRefOid"]) || "{}");
    headNow = String((raw as Record<string, unknown>)?.["headRefOid"] ?? "");
  } catch (e) {
    return (
      `could not re-read pull request #${number} before merging it (${(e as Error).message}); ` +
      "merged locally, the pull request is left open"
    );
  }
  if (headNow !== headAtCreate) {
    return (
      `pull request #${number} is at ${headNow.slice(0, 12) || "an unreadable head"}, not the ` +
      `${headAtCreate.slice(0, 12) || "unknown"} commit that was reviewed and pushed; ` +
      "merged locally, the pull request is left open"
    );
  }
  const baseNow = io.lsRemote(repo, defaultRef);
  if (baseNow !== baseAtCreate) {
    return (
      `origin/${defaultRef} moved from ${baseAtCreate.slice(0, 12) || "nothing"} to ` +
      `${baseNow.slice(0, 12) || "nothing"} after the pull request was opened; ` +
      "merged locally, the pull request is left open"
    );
  }
  return null;
}
