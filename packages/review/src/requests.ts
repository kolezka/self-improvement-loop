import { requireCurator, ReviewError, targetRoot, type Config, type World } from "@sil/core";
import { branchName, git } from "@sil/curriculum";
type OperatorRequest = { id: string; world: string; kind: "retire" | "refine"; pattern: string; live_state: string; attempts: number; instruction?: string; reason?: string };
import { liveArtifactState, requireLiveReady, retireInner } from "./index.ts";
import { refineInner, type RefineOptions } from "./refine.ts";

export class StaleOperatorRequest extends ReviewError {}

/** Runs inside the worker lock. A commit and its request trailer become visible together. */
export async function executeOperatorRequest(world: World, cfg: Config, request: OperatorRequest, opts: RefineOptions = {}) {
  const { id, kind, pattern } = request;
  if (request.world !== world.name) throw new StaleOperatorRequest("request belongs to a different world");
  requireCurator(world, `${kind} request`);
  const repo = targetRoot(world);
  const branch = branchName(world.name, pattern);
  const base = git.worldDefaultBranch(world, repo);
  const ref = `refs/heads/${branch}`;
  const baseRef = `refs/heads/${base}`;
  const exists = git.refExists(repo, ref);
  const pending = exists && !git.isAncestor(repo, ref, baseRef);
  // live_state already binds the world, repo, pattern and revision.
  const marker = ["--all-match", `--grep=^Sil-Request: ${id}$`,
    `--grep=^Sil-Request-Target: ${request.live_state}$`, `--grep=^Sil-Request-Kind: ${kind}$`];
  const find = (revision: string) => git.git(repo, ["log", "--format=%H", "-1", ...marker, revision, "--"]);
  const staged = () => {
    if (!git.refExists(repo, ref)) return undefined;
    const commit = find(`${baseRef}..${ref}`);
    return commit ? { pattern, branch, commit, disposition: "staged" as const } : undefined;
  };
  if (request.attempts > 1) {
    const existing = staged();
    if (existing) return existing;
    const commit = find(baseRef);
    if (commit) return { pattern, branch, commit, disposition: "merged" as const };
  }
  const verify = () => {
    if (liveArtifactState(world, pattern) !== request.live_state) {
      throw new StaleOperatorRequest(`live artifact ${pattern} changed; review its current version and submit again`);
    }
    requireLiveReady(world, repo, base);
  };
  verify();
  if (pending) throw new ReviewError(`a proposal for ${pattern} is already staged; review it before submitting another request`);

  const identity = { id, liveState: request.live_state };
  try {
    if (kind === "retire") {
      retireInner(world, cfg, pattern, {}, identity);
    } else {
      await refineInner(world, cfg, pattern, request.instruction, { ...opts, reason: request.reason }, {
        ...identity,
        beforeStage: verify,
      });
    }
  } catch (err) {
    // A trailing side effect can fail after Git committed the proposal.
    const existing = staged();
    if (existing) return existing;
    throw err;
  }
  const result = staged();
  if (!result) throw new ReviewError(`no staged commit recorded for request ${id}`);
  return result;
}
