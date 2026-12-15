// On a synced world only the curator stages and decides. Accept and reject pull
// origin first, and reject publishes its watermark commit like accept.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths, ReviewError, type World } from "@sil/core";
import { artifacts, branchName, git, run, type RunOptions } from "@sil/curriculum";
import { parseLedger } from "@sil/store";
import * as review from "../src/index.ts";
import { executeOperatorRequest } from "../src/requests.ts";
import {
  addReflections,
  cleanupEnv,
  FakeChat,
  fakeGateRunner,
  initTarget,
  syncedTarget,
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
  ({ id, hostname: `${id}.local`, created: "2026-12-01T00:00:00.000Z", curator, pending_proposals: [], updated });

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
  // The worker's pass pulls before anything stages; that pull records origin's HEAD branch.
  review.pullDefault(world, cfg());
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

const seen = (world: World, pattern: string) => ({ reviewedState: review.detail(world, cfg(), pattern).reviewed_state });
const originMain = (origin: string): string => g(origin, ["rev-parse", "refs/heads/main"]);
const branchRef = (pattern = P) => `refs/heads/${branchName("default", pattern)}`;

describe("the curator gate", () => {
  test("each decision entry point refuses on a non-curator with the curator's id and changes nothing", async () => {
    const { world, repo } = curatorFixture();
    await stage(world);
    const follower = synced(false, "laptop");
    claim(follower, "desk", machineJson("desk", true, "2026-12-08T10:00:00.000Z"));
    claim(follower, "laptop", machineJson("laptop", false, "2026-12-08T11:00:00.000Z"));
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

    claim(follower, "old", machineJson("old", true, "2026-12-01T00:00:00.000Z"));
    claim(follower, "new", machineJson("new", true, "2026-12-07T00:00:00.000Z"));
    claim(follower, "laptop", machineJson("laptop", false, "2026-12-08T00:00:00.000Z"));
    expect(() => review.requireCurator(follower, "accept")).toThrow("accept runs on the sync curator new; this machine is laptop");

    claim(follower, "broken", "{not json");
    expect(() => review.requireCurator(follower, "accept")).toThrow(
      "accept runs on the sync curator, which cannot be told from the sync tree (machines/broken/MACHINE.json is not JSON); this machine is laptop",
    );
  });

  test("a claim without a curator field is an error, not a non-curator", () => {
    const follower = synced(false, "laptop");
    claim(follower, "desk", { id: "desk", updated: "2026-12-08T00:00:00.000Z" });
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

    const call = () => (action === "accept" ? review.accept(world, cfg(), P, reviewed) : review.reject(world, cfg(), P, { reviewedState: reviewed }));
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

    const out = review.reject(world, cfg(), P, seen(world, P));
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
    const out = review.reject(world, cfg(), P, seen(world, P));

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
    claim(w, "desk", machineJson("desk", true, "2026-12-08T10:00:00.000Z"));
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
    syncedTarget(w);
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

  test("in pr mode the ahead-of-origin refusal points at the open pull request, not a push", async () => {
    const { world, repo } = curatorFixture("pr");
    await stage(world);
    writeFileSync(join(repo, "local.txt"), "local only\n", "utf8");
    g(repo, ["add", "--", "local.txt"]);
    g(repo, ["commit", "-q", "-m", "chore: local only"]);
    const head = git.head(repo);
    const err = (() => {
      try {
        review.reject(world, cfg(), P, seen(world, P));
      } catch (e) {
        return (e as Error).message;
      }
      return "";
    })();
    expect(err).toContain("merge the open pull request that carries them on origin");
    expect(err).toContain(`git -C ${repo} reset --keep`);
    expect(err).not.toContain("push origin");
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

describe("a synced reject is bound to the reviewed digest", () => {
  test("without a digest it refuses and changes nothing", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world);
    const head = git.head(repo);
    expect(() => review.reject(world, cfg(), P)).toThrow("a synced reject needs the reviewed_state of the proposal you saw");
    expect(git.head(repo)).toBe(head);
    expect(originMain(origin)).toBe(head);
    expect(git.refExists(repo, branchRef())).toBe(true);
  });

  test("with a stale digest it refuses", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world);
    const stale = seen(world, P);
    peerPush(origin);
    expect(() => review.reject(world, cfg(), P, stale)).toThrow("reviewed state changed since preview; reload the review and reject again");
    expect(git.refExists(repo, branchRef())).toBe(true);
  });

  test("a sync-off reject needs no digest but refuses a wrong one", async () => {
    // A caller that names the revision it decided on (the synergy maintainer
    // gate) gets that check under the worker lock; one that names none keeps
    // the old behaviour.
    const world = makeWorld();
    const repo = initTarget(world);
    await stage(world, P);
    await stage(world, Q);
    expect(review.reject(world, cfg(), P).commit).toBe(git.head(repo).slice(0, 12));
    expect(() => review.reject(world, cfg(), Q, { reviewedState: "0".repeat(64) })).toThrow("reviewed state changed since preview");
    expect(review.reject(world, cfg(), Q, seen(world, Q)).commit).toBe(git.head(repo).slice(0, 12));
  });
});

describe("a failed reject publish is reported, not hidden", () => {
  test("push fails after a good pull: remote_error set, watermark committed locally, origin unchanged, next accept names the push", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world, P);
    await stage(world, Q);
    const before = originMain(origin);
    review.setRemoteOps({ push: () => { throw new Error("network down"); } });

    const out = review.reject(world, cfg(), P, seen(world, P));
    expect(out.pushed).toBeUndefined();
    expect(out.remote_error).toContain("network down");
    expect(g(repo, ["log", "-1", "--format=%s"])).toBe(`chore(curriculum): reject ${P}`);
    const row = parseLedger(git.show(repo, "HEAD", "promotions.json").text).entries[P]!;
    expect(row.rejected_at_count).toBe(3);
    expect(out.rejected_at_count).toBe(3);
    expect(originMain(origin)).toBe(before);

    review.setRemoteOps(null);
    const reviewed = review.detail(world, cfg(), Q).reviewed_state;
    expect(() => review.accept(world, cfg(), Q, reviewed)).toThrow(`git -C ${repo} log ${before.slice(0, 12)}..main`);
    expect(() => review.accept(world, cfg(), Q, reviewed)).toThrow(`run \`git -C ${repo} push origin main\` and retry`);
  });
});

describe("one default branch on a synced world", () => {
  test("origin's HEAD branch trunk is used for staging, preview, decision and publish, not the local main", async () => {
    const world = synced(true, "desk");
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    g(origin, ["init", "-q", "--bare", "-b", "trunk"]);
    const repo = initTarget(world);
    g(repo, ["checkout", "-q", "-b", "trunk"]);
    g(repo, ["commit", "-q", "--allow-empty", "-m", "chore: trunk only"]);
    g(repo, ["remote", "add", "origin", origin]);
    g(repo, ["push", "-q", "origin", "trunk", "main"]);
    review.pullDefault(world, cfg());
    const main = g(repo, ["rev-parse", "main"]);
    const trunk = g(repo, ["rev-parse", "trunk"]);
    await stage(world);
    expect(git.isAncestor(repo, trunk, branchRef())).toBe(true);

    const out = review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state);
    expect(out.merged).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(g(origin, ["rev-parse", "refs/heads/trunk"])).toBe(git.head(repo));
    expect(g(repo, ["rev-parse", "main"])).toBe(main);
    expect(g(origin, ["rev-parse", "refs/heads/main"])).toBe(main);
  });

  test("a sync-off world keeps the main-first heuristic", () => {
    const world = makeWorld();
    const repo = initTarget(world);
    g(repo, ["checkout", "-q", "-b", "trunk"]);
    expect(git.worldDefaultBranch(world, repo)).toBe("main");
  });
});

describe("curator claims are read like peer evidence", () => {
  test("a symlinked machine dir, a symlinked MACHINE.json and a non-ISO updated are ignored and reported", () => {
    const follower = synced(false, "laptop");
    const machines = join(paths.syncDir(follower.name), "machines");
    claim(follower, "desk", machineJson("desk", true, "2026-12-01T00:00:00.000Z"));
    const elsewhere = join(env.tmp, "elsewhere");
    mkdirSync(join(elsewhere, "linked"), { recursive: true });
    writeFileSync(join(elsewhere, "linked", "MACHINE.json"), JSON.stringify(machineJson("linked", true, "2026-12-09T00:00:00.000Z")));
    symlinkSync(join(elsewhere, "linked"), join(machines, "linked"));
    mkdirSync(join(machines, "filelink"), { recursive: true });
    symlinkSync(join(elsewhere, "linked", "MACHINE.json"), join(machines, "filelink", "MACHINE.json"));
    claim(follower, "badtime", machineJson("badtime", true, "yesterday"));

    expect(() => review.requireCurator(follower, "accept")).toThrow(
      "accept runs on the sync curator desk; this machine is laptop " +
        "(ignored: machines/badtime/MACHINE.json has no ISO updated time; machines/filelink/MACHINE.json is a symlink; machines/linked is a symlink)",
    );
  });

  test.each(["sync", "machines"] as const)("a symlinked %s dir means the curator cannot be told", (which) => {
    const follower = synced(false, "laptop");
    const real = join(env.tmp, "real-sync");
    mkdirSync(join(real, "machines", "desk"), { recursive: true });
    writeFileSync(join(real, "machines", "desk", "MACHINE.json"), JSON.stringify(machineJson("desk", true, "2026-12-01T00:00:00.000Z")));
    const sync = paths.syncDir(follower.name);
    if (which === "sync") {
      mkdirSync(join(sync, ".."), { recursive: true });
      symlinkSync(real, sync);
    } else {
      mkdirSync(sync, { recursive: true });
      symlinkSync(join(real, "machines"), join(sync, "machines"));
    }
    expect(() => review.requireCurator(follower, "accept")).toThrow(
      `accept runs on the sync curator, which cannot be told from the sync tree (the sync ${which === "sync" ? "dir" : "machines dir"} is a symlink); this machine is laptop`,
    );
  });
});

describe("claim timestamps round-trip", () => {
  test("an impossible calendar date does not normalize into the newest claim", () => {
    const follower = synced(false, "laptop");
    claim(follower, "desk", machineJson("desk", true, "2026-01-01T00:00:00.000Z"));
    claim(follower, "ghost", machineJson("ghost", true, "2026-02-30T00:00:00.000Z"));
    expect(() => review.requireCurator(follower, "accept")).toThrow(
      "accept runs on the sync curator desk; this machine is laptop (ignored: machines/ghost/MACHINE.json has no ISO updated time)",
    );
    // Only the exporter's own form is accepted, so a second-precision time is skipped too.
    claim(follower, "short", machineJson("short", true, "2026-12-01T00:00:00Z"));
    expect(() => review.requireCurator(follower, "accept")).toThrow(
      "accept runs on the sync curator desk; this machine is laptop " +
        "(ignored: machines/ghost/MACHINE.json has no ISO updated time; machines/short/MACHINE.json has no ISO updated time)",
    );
  });
});

describe("origin renames its default branch", () => {
  const readyRef = (repo: string) => g(repo, ["symbolic-ref", "-q", "refs/sil/origin-head"]);

  test("pull refuses and keeps the ready branch, the operator checks out the new one, the next pull switches it and re-review works", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world);
    g(repo, ["push", "-q", "origin", "main:trunk"]);
    g(origin, ["symbolic-ref", "HEAD", "refs/heads/trunk"]);
    const stale = review.detail(world, cfg(), P).reviewed_state;

    const refused = review.pullDefault(world, cfg());
    expect(refused.pulled).toBe(false);
    expect(refused.reason).toBe(`origin's default branch changed from main to trunk; check out trunk in ${repo}`);
    expect(readyRef(repo)).toBe("refs/heads/main");
    expect(g(repo, ["symbolic-ref", "-q", "refs/sil/origin-head-pending"])).toBe("refs/heads/trunk");
    expect(() => review.accept(world, cfg(), P, stale)).toThrow(`origin's default branch changed from main to trunk; check out trunk in ${repo}`);
    // Reads keep the ready branch.
    expect(review.detail(world, cfg(), P).reviewed_state).toBe(stale);

    g(repo, ["checkout", "-q", "-b", "trunk"]);
    const switched = review.pullDefault(world, cfg());
    expect(switched.reason).toBeNull();
    expect(readyRef(repo)).toBe("refs/heads/trunk");
    expect(git.git(repo, ["symbolic-ref", "-q", "refs/sil/origin-head-pending"], { check: false })).toBe("");

    const out = review.accept(world, cfg(), P, review.detail(world, cfg(), P).reviewed_state);
    expect(out.merged).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(g(origin, ["rev-parse", "refs/heads/trunk"])).toBe(git.head(repo));
  });

  function renamed(): Fixture {
    const fx = curatorFixture();
    g(fx.repo, ["push", "-q", "origin", "main:trunk"]);
    g(fx.origin, ["symbolic-ref", "HEAD", "refs/heads/trunk"]);
    return fx;
  }

  test("reject during a rename refuses with the rename reason", async () => {
    const { world, repo } = renamed();
    await stage(world);
    const head = git.head(repo);
    expect(() => review.reject(world, cfg(), P, seen(world, P))).toThrow(`origin's default branch changed from main to trunk; check out trunk in ${repo}`);
    expect(git.head(repo)).toBe(head);
    expect(git.refExists(repo, branchRef())).toBe(true);
  });

  test("a checkout switched away after the fetch is not marked ready, even at equal tips", () => {
    const { world, repo } = renamed();
    expect(review.pullDefault(world, cfg()).pulled).toBe(false);
    g(repo, ["checkout", "-q", "-b", "trunk"]);
    review.setPullProbe((r, phase) => {
      if (phase === "fetched") g(r, ["checkout", "-q", "main"]);
    });
    let out: review.PullResult;
    try {
      out = review.pullDefault(world, cfg());
    } finally {
      review.setPullProbe(null);
    }
    expect(out.pulled).toBe(false);
    expect(out.reason).toBe("checkout changed while pulling: branch is now refs/heads/main, not trunk");
    expect(readyRef(repo)).toBe("refs/heads/main");
    expect(g(repo, ["symbolic-ref", "-q", "refs/sil/origin-head-pending"])).toBe("refs/heads/trunk");
  });

  test("a first pull that cannot reach the branch records nothing", () => {
    const world = synced(true, "desk");
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    g(origin, ["init", "-q", "--bare", "-b", "main"]);
    const repo = initTarget(world);
    g(repo, ["remote", "add", "origin", origin]);
    g(repo, ["push", "-q", "origin", "main"]);
    g(repo, ["checkout", "-q", "-b", "side"]);

    expect(review.pullDefault(world, cfg()).pulled).toBe(false);
    expect(git.git(repo, ["symbolic-ref", "-q", "refs/sil/origin-head"], { check: false })).toBe("");
  });
});

describe("the curator's own decisions move the ready tip only with their links", () => {
  const accepted = async (fx: Fixture): Promise<review.AcceptResult> => {
    await stage(fx.world);
    return review.accept(fx.world, cfg(), P, review.detail(fx.world, cfg(), P).reviewed_state);
  };

  test("accept then an immediate rename keeps the newly accepted skill linked", async () => {
    const fx = curatorFixture();
    const out = await accepted(fx);
    expect(out.link_error).toBeUndefined();
    expect(git.readReadyTip(fx.repo)).toBe(git.head(fx.repo));

    g(fx.repo, ["push", "-q", "origin", "main:trunk"]);
    g(fx.origin, ["symbolic-ref", "HEAD", "refs/heads/trunk"]);
    expect(review.pullDefault(fx.world, cfg()).pulled).toBe(false);
    g(fx.repo, ["checkout", "-q", "-b", "trunk"]);
    const switched = review.pullDefault(fx.world, cfg());

    expect(switched.reason).toBeNull();
    expect(switched.removed).toEqual([]);
    expect(lstatSync(out.link!).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(fx.repo)).toBe("trunk");
  });

  test("accept then a rename to a branch that retires the skill removes its link", async () => {
    const fx = curatorFixture();
    const out = await accepted(fx);
    const link = out.link!;
    expect(lstatSync(link).isSymbolicLink()).toBe(true);

    const peer = join(env.tmp, "peer-trunk");
    g(env.tmp, ["clone", "-q", fx.origin, peer]);
    g(peer, ["config", "user.email", "peer@example.invalid"]);
    g(peer, ["config", "user.name", "peer"]);
    g(peer, ["checkout", "-q", "-b", "trunk"]);
    const skillRel = artifacts.artifactRel(fx.world, "skill", P);
    const ledgerRel = fx.world.layout.ledger.replace(/^\/+|\/+$/g, "");
    g(peer, ["rm", "-q", "--", skillRel]);
    const ledger = JSON.parse(readFileSync(join(peer, ledgerRel), "utf8"));
    ledger.entries[P] = { ...ledger.entries[P], status: "retired", served_by: null };
    writeFileSync(join(peer, ledgerRel), JSON.stringify(ledger, null, 2) + "\n", "utf8");
    g(peer, ["add", "--", ledgerRel]);
    g(peer, ["commit", "-q", "-m", `feat(skill): retire ${P}`]);
    g(peer, ["push", "-q", "origin", "trunk"]);
    g(fx.origin, ["symbolic-ref", "HEAD", "refs/heads/trunk"]);

    expect(review.pullDefault(fx.world, cfg()).pulled).toBe(false);
    g(fx.repo, ["fetch", "-q", "origin"]);
    g(fx.repo, ["checkout", "-q", "-b", "trunk", "origin/trunk"]);
    const switched = review.pullDefault(fx.world, cfg());

    expect(switched.reason).toBeNull();
    expect(switched.removed).toEqual([link]);
    expect(() => lstatSync(link)).toThrow();
    expect(git.readOriginHead(fx.repo)).toBe("trunk");
  });

  test("an accept whose link step failed leaves the ready tip at the last reconciled commit", async () => {
    const fx = curatorFixture();
    const before = git.head(fx.repo);
    // Something that is not a link already sits where the skill would link.
    mkdirSync(artifacts.linkInfo(fx.world, "skill", P)!.link, { recursive: true });

    const out = await accepted(fx);

    expect(out.merged).toBe(true);
    expect(out.link_error).toBeDefined();
    expect(git.head(fx.repo)).not.toBe(before);
    expect(git.readReadyTip(fx.repo)).toBe(before);
  });

  test("reject moves the ready tip to its watermark commit", async () => {
    const fx = curatorFixture();
    await stage(fx.world);
    review.reject(fx.world, cfg(), P, seen(fx.world, P));
    expect(git.readReadyTip(fx.repo)).toBe(git.head(fx.repo));
  });
});

describe("delete, register and repair on a synced curator go through the reject path", () => {
  test("a synced delete pulls first, publishes, moves the ready tip, and the next accept is not blocked", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world, P);
    await stage(world, Q);
    const peer = peerPush(origin);

    const out = review.remove(world, cfg(), P);
    // The pull ran first: the delete sits on top of the peer commit.
    expect(git.isAncestor(repo, peer, "main")).toBe(true);
    expect(out.pushed).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(out.ready_tip_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
    expect(g(origin, ["log", "-1", "--format=%s", "main"])).toBe(`chore(ledger): delete ${P}`);
    expect(git.readReadyTip(repo)).toBe(git.head(repo));

    const accepted = review.accept(world, cfg(), Q, review.detail(world, cfg(), Q).reviewed_state);
    expect(accepted.merged).toBe(true);
    expect(accepted.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
  });

  test("a synced register publishes and the next accept is not blocked", async () => {
    const { world, repo, origin } = curatorFixture();
    await stage(world, Q);
    const file = join(env.tmp, "inline-rule.md");
    writeFileSync(file, "- an inline rule\n", "utf8");

    const out = review.register(world, cfg(), "rule", "inline-rule", file, "a note");
    expect(out.pushed).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
    expect(git.readReadyTip(repo)).toBe(git.head(repo));

    const accepted = review.accept(world, cfg(), Q, review.detail(world, cfg(), Q).reviewed_state);
    expect(accepted.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
  });

  test("a synced repair --apply publishes", () => {
    const { world, repo, origin } = curatorFixture();
    const rowOf = (commit: string, at: string) => ({
      pattern: "p",
      promoted_at_count: 3,
      rejected_at_count: 0,
      status: "promoted",
      artifact_type: "rule",
      served_by: { type: "rule", path: null },
      last_updated: at,
      promoted_at: at,
      revised_at: at,
      revisions: 0,
      commit,
      feedback: null,
    });
    const write = (commit: string, at: string, message: string): void => {
      writeFileSync(join(repo, "promotions.json"), JSON.stringify({ version: 1, entries: { p: rowOf(commit, at) } }, null, 2), "utf8");
      g(repo, ["add", "--", "promotions.json"]);
      g(repo, ["commit", "-q", "-m", message]);
    };
    write("aaa", "2026-01-01T00:00:00.000Z", "feat(rule): promote p (reviewed)");
    write("bbb", "2026-01-10T00:00:00.000Z", "feat(rule): p (reviewed)");
    g(repo, ["push", "-q", "origin", "main"]);
    review.pullDefault(world, cfg());

    const out = review.repairPromotedAt(world, cfg(), { apply: true });
    expect(out.applied).toBe(true);
    expect(out.pushed).toBe(true);
    expect(out.remote_error).toBeUndefined();
    expect(originMain(origin)).toBe(git.head(repo));
    expect(git.readReadyTip(repo)).toBe(git.head(repo));
  });

  test("sync off: delete and register stay local even with remote push", async () => {
    const world = makeWorld({ remote: "push" });
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    g(origin, ["init", "-q", "--bare", "-b", "main"]);
    const repo = initTarget(world);
    g(repo, ["remote", "add", "origin", origin]);
    g(repo, ["push", "-q", "origin", "main"]);
    const before = originMain(origin);
    await stage(world);
    const file = join(env.tmp, "inline-rule.md");
    writeFileSync(file, "- an inline rule\n", "utf8");

    const removed = review.remove(world, cfg(), P);
    expect(removed.pushed).toBeUndefined();
    expect(removed.remote_error).toBeUndefined();
    const registered = review.register(world, cfg(), "rule", "inline-rule", file, "a note");
    expect(registered.pushed).toBeUndefined();
    expect(originMain(origin)).toBe(before);
    expect(g(repo, ["log", "-1", "--format=%s"])).toContain("register inline rule inline-rule");
  });
});
