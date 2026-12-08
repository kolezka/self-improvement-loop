// On a synced world only the curator stages and decides. Accept and reject pull
// origin first, and reject publishes its watermark commit like accept.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths, ReviewError, type World } from "@sil/core";
import { branchName, git, run, type RunOptions } from "@sil/curriculum";
import * as review from "../src/index.ts";
import { executeOperatorRequest } from "../src/requests.ts";
import {
  addReflections,
  cleanupEnv,
  FakeChat,
  fakeGateRunner,
  initTarget,
  installFakeNudge,
  makeCfg,
  makeWorld,
  silEnv,
  skillDraft,
  type TestEnv,
  uninstallFakeNudge,
} from "../../curriculum/test/fixtures.ts";

const P = "verify-callsites";
const Q = "read-failing-step-log";
const QUOTE = "run `rg` over every call site of the changed symbol and read the graphify inventory";

let env: TestEnv;
beforeEach(() => {
  env = silEnv();
  installFakeNudge();
});
afterEach(() => {
  uninstallFakeNudge();
  review.setRemoteOps(null);
  cleanupEnv(env);
});

const g = (repo: string, args: string[]): string => git.git(repo, args);
const cfg = () => makeCfg();

function synced(curator: boolean, machine: string, remote: World["remote"] = "push"): World {
  return makeWorld({ remote, sync: { enabled: true, machine_id: machine, push_interval_minutes: 30, curator } });
}

function claim(world: World, machine: string, body: Record<string, unknown> | string): void {
  const dir = join(paths.syncDir(world.name), "machines", machine);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "MACHINE.json"), typeof body === "string" ? body : JSON.stringify(body), "utf8");
}

const machineJson = (id: string, curator: boolean, updated: string) =>
  ({ id, hostname: `${id}.local`, created: "2026-12-01T00:00:00Z", curator, pending_proposals: [], updated });

interface Fixture {
  world: World;
  repo: string;
  origin: string;
}

/** A curator world whose target publishes to a bare origin. */
function curatorFixture(remote: World["remote"] = "push"): Fixture {
  const world = synced(true, "desk", remote);
  const origin = join(env.tmp, "origin.git");
  mkdirSync(origin, { recursive: true });
  g(origin, ["init", "-q", "--bare", "-b", "main"]);
  const repo = initTarget(world);
  g(repo, ["remote", "add", "origin", origin]);
  g(repo, ["push", "-q", "origin", "main"]);
  return { world, repo, origin };
}

function stage(world: World, pattern = P): Promise<unknown> {
  addReflections(world, pattern, 3);
  const opts: RunOptions = { apply: true, chat: new FakeChat({ draft: skillDraft(pattern, QUOTE) }).fn, gateRunner: fakeGateRunner };
  return run(world, cfg(), opts);
}

/** Another machine publishes a commit to origin's main. */
function peerPush(origin: string, file = "peer.txt"): string {
  const peer = join(env.tmp, `peer-${file}`);
  g(env.tmp, ["clone", "-q", origin, peer]);
  g(peer, ["config", "user.email", "peer@example.invalid"]);
  g(peer, ["config", "user.name", "peer"]);
  writeFileSync(join(peer, file), "from a peer\n", "utf8");
  g(peer, ["add", "--", file]);
  g(peer, ["commit", "-q", "-m", `chore: ${file}`]);
  g(peer, ["push", "-q", "origin", "main"]);
  return g(peer, ["rev-parse", "HEAD"]);
}

const originMain = (origin: string): string => g(origin, ["rev-parse", "refs/heads/main"]);
const branchRef = (pattern = P) => `refs/heads/${branchName("default", pattern)}`;

describe("the curator gate", () => {
  test("each decision entry point refuses on a non-curator with the curator's id and changes nothing", async () => {
    const { world, repo } = curatorFixture();
    await stage(world);
    const follower = synced(false, "laptop");
    claim(follower, "desk", machineJson("desk", true, "2026-12-08T10:00:00Z"));
    claim(follower, "laptop", machineJson("laptop", false, "2026-12-08T11:00:00Z"));
    const head = git.head(repo);
    const staged = g(repo, ["rev-parse", branchRef()]);
    const reviewed = review.detail(world, cfg(), P).reviewed_state;

    const msg = (action: string) => `${action} runs on the sync curator desk; this machine is laptop`;
    expect(() => review.accept(follower, cfg(), P, reviewed)).toThrow(new ReviewError(msg("accept")));
    expect(() => review.reject(follower, cfg(), P)).toThrow(msg("reject"));
    expect(() => review.rehome(follower, cfg(), P, "rule")).toThrow(msg("rehome"));
    expect(() => review.rehome(follower, cfg(), P, "none")).toThrow(msg("rehome"));
    expect(() => review.retire(follower, cfg(), P)).toThrow(msg("retire"));
    expect(() => review.remove(follower, cfg(), P)).toThrow(msg("remove"));
    const request = { id: "r1", world: "default", kind: "retire" as const, pattern: P, live_state: "x", attempts: 1 };
    await expect(executeOperatorRequest(follower, cfg(), request)).rejects.toThrow(msg("retire request"));

    expect(git.head(repo)).toBe(head);
    expect(g(repo, ["rev-parse", branchRef()])).toBe(staged);
  });

  test("the curator id is the newest claim; none reads as unknown; an unreadable claim is named", () => {
    const follower = synced(false, "laptop");
    expect(() => review.requireCurator(follower, "accept")).toThrow("accept runs on the sync curator unknown; this machine is laptop");

    claim(follower, "old", machineJson("old", true, "2026-12-01T00:00:00Z"));
    claim(follower, "new", machineJson("new", true, "2026-12-07T00:00:00Z"));
    claim(follower, "laptop", machineJson("laptop", false, "2026-12-08T00:00:00Z"));
    expect(() => review.requireCurator(follower, "accept")).toThrow("accept runs on the sync curator new; this machine is laptop");

    claim(follower, "broken", "{not json");
    expect(() => review.requireCurator(follower, "accept")).toThrow(
      "accept runs on the sync curator, which cannot be told from the sync tree (machines/broken/MACHINE.json is not JSON); this machine is laptop",
    );
  });

  test("a claim without a curator field is an error, not a non-curator", () => {
    const follower = synced(false, "laptop");
    claim(follower, "desk", { id: "desk", updated: "2026-12-08T00:00:00Z" });
    expect(() => review.requireCurator(follower, "reject")).toThrow("machines/desk/MACHINE.json has no boolean curator");
  });

  test("the curator and a sync-off world pass", () => {
    expect(() => review.requireCurator(synced(true, "desk"), "accept")).not.toThrow();
    expect(() => review.requireCurator(makeWorld({ remote: "push" }), "accept")).not.toThrow();
  });
});

describe("accept and reject pull origin first", () => {
  test("accept pulls before building the snapshot: a base that moved after preview refuses with the digest error", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world);
    const preview = review.detail(world, cfg(), P).reviewed_state;
    const peer = peerPush(origin);

    expect(() => review.accept(world, cfg(), P, preview)).toThrow("reviewed state changed since preview");
    // The pull ran before the snapshot: the live checkout now carries the peer commit.
    expect(git.head(repo)).toBe(peer);
    expect(git.refExists(repo, branchRef())).toBe(true);

    const out = review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state);
    expect(out.merged).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(out.pushed).toBe(true);
    expect(originMain(origin)).toBe(git.head(repo));
    expect(git.isAncestor(repo, peer, "main")).toBe(true);
  });

  test.each(["accept", "reject"] as const)("%s refuses when local main and origin diverged, and changes nothing", async (action) => {
    const { world, repo, origin } = curatorFixture();
    await stage(world);
    writeFileSync(join(repo, "local.txt"), "local only\n", "utf8");
    g(repo, ["add", "--", "local.txt"]);
    g(repo, ["commit", "-q", "-m", "chore: local only"]);
    const reviewed = review.detail(world, cfg(), P).reviewed_state;
    peerPush(origin);
    const head = git.head(repo);
    const staged = g(repo, ["rev-parse", branchRef()]);

    const call = () => (action === "accept" ? review.accept(world, cfg(), P, reviewed) : review.reject(world, cfg(), P));
    expect(call).toThrow(/main and origin's main have diverged/);
    expect(git.head(repo)).toBe(head);
    expect(g(repo, ["rev-parse", branchRef()])).toBe(staged);
  });

  test("an unreachable origin refuses accept with the git error", async () => {
    const { world, repo } = curatorFixture();
    await stage(world);
    const reviewed = review.detail(world, cfg(), P).reviewed_state;
    g(repo, ["remote", "set-url", "origin", join(env.tmp, "gone.git")]);
    const head = git.head(repo);

    expect(() => review.accept(world, cfg(), P, reviewed)).toThrow(/could not pull origin before accept/);
    expect(git.head(repo)).toBe(head);
    expect(git.refExists(repo, branchRef())).toBe(true);
  });

  test("a sync-off world does not pull", async () => {
    const world = makeWorld({ remote: "none" });
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    g(origin, ["init", "-q", "--bare", "-b", "main"]);
    const repo = initTarget(world);
    g(repo, ["remote", "add", "origin", origin]);
    g(repo, ["push", "-q", "origin", "main"]);
    await stage(world);
    const peer = peerPush(origin);

    const out = review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state);
    expect(out.merged).toBe(true);
    expect(git.isAncestor(repo, peer, "main")).toBe(false);
  });
});

describe("reject publishes", () => {
  test("reject on the curator publishes its watermark commit and origin's default branch contains it; an accept after it publishes", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world, P);
    await stage(world, Q);
    expect(git.refExists(repo, branchRef(Q))).toBe(true);

    const out = review.reject(world, cfg(), P);
    expect(out.pushed).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
    expect(g(origin, ["log", "-1", "--format=%s", "main"])).toBe(`chore(curriculum): reject ${P}`);

    const accepted = review.accept(world, cfg(), Q, review.detail(world, cfg(), Q).reviewed_state);
    expect(accepted.merged).toBe(true);
    expect(accepted.remote_error).toBeUndefined();
    expect(accepted.pushed).toBe(true);
    expect(originMain(origin)).toBe(git.head(repo));
  });

  test("reject in pr mode opens a pull request titled as a reject", async () => {
    const { world, repo } = curatorFixture("pr");
    await stage(world);
    const remoteBase = git.head(repo);
    const gh: string[][] = [];
    const pushes: string[][] = [];
    let prepared = "";
    review.setRemoteOps({
      hasGh: () => true,
      lsRemote: () => remoteBase,
      push: (_repo, args) => {
        pushes.push(args);
        prepared = args[args.length - 1]!.split(":")[0]!;
      },
      gh: (_repo, args) => {
        gh.push(args);
        if (args[1] === "list") return JSON.stringify([{ number: 7, url: "https://example.invalid/pr/7" }]);
        if (args[1] === "view") return JSON.stringify({ headRefOid: prepared });
        return "";
      },
    });
    // pr mode pulls through the real origin; keep it reachable and unchanged.
    const out = review.reject(world, cfg(), P);

    expect(out.remote_error).toBeUndefined();
    expect(out.pr).toBe(7);
    expect(prepared).toBe(git.head(repo));
    expect(pushes).toEqual([["-q", "origin", `${prepared}:${branchRef()}`]]);
    const create = gh.find((a) => a[1] === "create")!;
    expect(create[create.indexOf("--title") + 1]).toBe(`chore(curriculum): reject ${P}`);
    expect(gh.some((a) => a[1] === "merge")).toBe(true);
  });
});

describe("fast-forwards ignore the operator's merge options", () => {
  test("accept and reject still fast-forward under a global squash mergeOptions", async () => {
    writeFileSync(join(env.root, "gitconfig"), "[branch \"main\"]\n\tmergeOptions = --squash\n[merge]\n\tautoStash = true\n", "utf8");
    const world = makeWorld();
    const repo = initTarget(world);
    await stage(world, P);
    await stage(world, Q);

    const out = review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state);
    expect(git.head(repo).slice(0, 12)).toBe(out.commit!);
    expect(g(repo, ["status", "--porcelain"])).toBe("");

    const rejected = review.reject(world, cfg(), Q);
    expect(git.head(repo).slice(0, 12)).toBe(rejected.commit);
    expect(g(repo, ["log", "-1", "--format=%s"])).toBe(`chore(curriculum): reject ${Q}`);
    expect(g(repo, ["status", "--porcelain"])).toBe("");
  });
});

describe("every other staging and decision path is gated", () => {
  const follower = () => {
    const w = synced(false, "laptop");
    claim(w, "desk", machineJson("desk", true, "2026-12-08T10:00:00Z"));
    return w;
  };
  const msg = (action: string) => `${action} runs on the sync curator desk; this machine is laptop`;

  test("refine, revise, register, skill-patch stage and repair-promoted-at --apply refuse on a non-curator", async () => {
    const w = follower();
    const repo = initTarget(w);
    const head = git.head(repo);
    await expect(review.refine(w, cfg(), P, "tighten it")).rejects.toThrow(msg("refine"));
    await expect(review.revise(w, cfg(), P, "digest", "tighten it")).rejects.toThrow(msg("revise"));
    expect(() => review.register(w, cfg(), "rule", P, join(env.tmp, "RULES.md"), "a note")).toThrow(msg("register"));
    expect(() => review.stageSkillPatch(w, cfg(), { target: join(env.tmp, "SKILL.md"), revised: "x", rationale: "why" })).toThrow(msg("skill-patch stage"));
    expect(() => review.repairPromotedAt(w, cfg(), { apply: true })).toThrow(msg("repair-promoted-at --apply"));
    expect(git.head(repo)).toBe(head);
  });

  test("read-only forms stay open on a non-curator, and a sync-off world is not gated", () => {
    const w = follower();
    initTarget(w);
    expect(review.repairPromotedAt(w, cfg(), { apply: false }).applied).toBe(false);

    const off = makeWorld();
    initTarget(off);
    expect(review.repairPromotedAt(off, cfg(), { apply: true }).applied).toBe(false);
  });
});

describe("scoped to synced worlds", () => {
  test("a sync-off reject stays local even with remote push", async () => {
    const world = makeWorld({ remote: "push" });
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    g(origin, ["init", "-q", "--bare", "-b", "main"]);
    const repo = initTarget(world);
    g(repo, ["remote", "add", "origin", origin]);
    g(repo, ["push", "-q", "origin", "main"]);
    const before = originMain(origin);
    await stage(world);

    const out = review.reject(world, cfg(), P);
    expect(out.pushed).toBeUndefined();
    expect(out.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(before);
    expect(g(repo, ["log", "-1", "--format=%s"])).toBe(`chore(curriculum): reject ${P}`);
  });

  test("a curator whose main is ahead of origin refuses and names the push that fixes it", async () => {
    const { world, repo } = curatorFixture();
    await stage(world);
    writeFileSync(join(repo, "local.txt"), "local only\n", "utf8");
    g(repo, ["add", "--", "local.txt"]);
    g(repo, ["commit", "-q", "-m", "chore: local only"]);
    const head = git.head(repo);

    expect(() => review.reject(world, cfg(), P)).toThrow(`run \`git -C ${repo} push origin main\` and retry`);
    expect(git.head(repo)).toBe(head);
  });

  function postMergeHook(repo: string): string {
    const marker = join(env.tmp, "post-merge-ran");
    const hook = join(repo, ".git", "hooks", "post-merge");
    mkdirSync(join(repo, ".git", "hooks"), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\necho ran >> '${marker}'\n`, { mode: 0o755 });
    return marker;
  }

  test("a sync-off accept runs the operator's post-merge hook", async () => {
    const world = makeWorld();
    const repo = initTarget(world);
    await stage(world);
    const marker = postMergeHook(repo);

    expect(review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state).merged).toBe(true);
    expect(existsSync(marker)).toBe(true);
  });

  test("a synced curator's accept does not run it", async () => {
    const { world, repo } = curatorFixture();
    await stage(world);
    const marker = postMergeHook(repo);

    expect(review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state).merged).toBe(true);
    expect(existsSync(marker)).toBe(false);
  });
});
