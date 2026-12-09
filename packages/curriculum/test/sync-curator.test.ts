// Curriculum apply on a synced world: only the curator stages, and a synced
// curator never auto-merges.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths, ReviewError, type World } from "@sil/core";
import { branchName, git, plan, run, type RunOptions } from "@sil/curriculum";
import { parseLedger } from "@sil/store";
import {
  addReflections,
  cleanupEnv,
  FakeChat,
  fakeGateRunner,
  syncedTarget,
  installFakeNudge,
  makeCfg,
  makeWorld,
  silEnv,
  skillDraft,
  type TestEnv,
  uninstallFakeNudge,
} from "./fixtures.ts";

const P = "verify-callsites";
const QUOTE = "run `rg` over every call site of the changed symbol and read the graphify inventory";

let env: TestEnv;
beforeEach(() => {
  env = silEnv();
  installFakeNudge();
});
afterEach(() => {
  uninstallFakeNudge();
  cleanupEnv(env);
});

const opts = (apply: boolean): RunOptions => ({ apply, chat: new FakeChat({ draft: skillDraft(P, QUOTE) }).fn, gateRunner: fakeGateRunner });
const synced = (curator: boolean, machine: string): World =>
  makeWorld({ remote: "push", sync: { enabled: true, machine_id: machine, push_interval_minutes: 30, curator } });

describe("curriculum apply on a synced world", () => {
  test("a non-curator refuses with the curator's id and stages nothing; a dry run still reports", async () => {
    const world = synced(false, "laptop");
    addReflections(world, P, 3);
    const repo = syncedTarget(world);
    const dir = join(paths.syncDir(world.name), "machines", "desk");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "MACHINE.json"), JSON.stringify({ id: "desk", curator: true, updated: "2026-12-08T00:00:00.000Z" }));
    const head = git.head(repo);

    await expect(run(world, makeCfg(), opts(true))).rejects.toThrow(
      new ReviewError("curriculum apply runs on the sync curator desk; this machine is laptop"),
    );
    expect(git.head(repo)).toBe(head);
    expect(git.refExists(repo, `refs/heads/${branchName(world.name, P)}`)).toBe(false);

    const dry = await run(world, makeCfg(), opts(false));
    expect(dry.staged).toEqual([P]);
  });

  test("a synced curator never auto-merges, even with auto_merge on", async () => {
    const world = synced(true, "desk");
    addReflections(world, P, 3);
    const repo = syncedTarget(world);
    const head = git.head(repo);

    const report = await run(world, makeCfg({ auto_merge: true }), opts(true));

    expect(report.staged).toEqual([P]);
    expect(report.merged).toEqual([]);
    expect(git.head(repo)).toBe(head);
    const branch = branchName(world.name, P);
    expect(parseLedger(git.show(repo, branch, "promotions.json").text).entries[P]!.status).toBe("staged");
  });

  test("auto-merge on a sync-off world fast-forwards under a global squash mergeOptions", async () => {
    writeFileSync(join(env.root, "gitconfig"), "[branch \"main\"]\n\tmergeOptions = --squash\n[merge]\n\tautoStash = true\n", "utf8");
    const world = makeWorld({ llm: "cloud" });
    addReflections(world, P, 3);
    const repo = syncedTarget(world);

    const report = await run(world, makeCfg({ auto_merge: true }), opts(true));

    expect(report.merged).toEqual([P]);
    expect(git.head(repo)).toBe(git.git(repo, ["rev-parse", `refs/heads/${branchName(world.name, P)}`]));
    expect(git.git(repo, ["status", "--porcelain"])).toBe("");
  });
});

describe("the planner on a synced world", () => {
  test("a branch listing that fails is an error, not an empty listing", () => {
    const world = synced(true, "desk");
    addReflections(world, P, 3);
    const repo = syncedTarget(world);
    git.recordOriginHead(repo, "ghost");
    expect(() => plan(world, makeCfg())).toThrow(/ghost/);
  });
});
