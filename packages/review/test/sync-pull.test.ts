// pullDefault: a synced machine fast-forwards its target's default branch from
// origin and reconciles skill and agent links from the ledger diff.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type World } from "@sil/core";
import { git } from "@sil/curriculum";
import * as review from "../src/index.ts";
import { cleanupEnv, makeCfg, makeWorld, silEnv, skillBody, type TestEnv } from "../../curriculum/test/fixtures.ts";

const P = "verify-callsites";

let env: TestEnv;
beforeEach(() => {
  env = silEnv();
});
afterEach(() => cleanupEnv(env));

const g = (repo: string, args: string[]): string => git.git(repo, args);

function identity(repo: string): void {
  g(repo, ["config", "user.email", "t@example.invalid"]);
  g(repo, ["config", "user.name", "t"]);
  g(repo, ["config", "commit.gpgsign", "false"]);
}

function write(repo: string, rel: string, text: string): void {
  const path = join(repo, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

function commitAll(repo: string, rels: string[], message: string): string {
  g(repo, ["add", "-A", "--", ...rels]);
  g(repo, ["commit", "-q", "-m", message]);
  return g(repo, ["rev-parse", "HEAD"]);
}

function ledger(rows: Record<string, { status: string; artifact_type: string }>): string {
  const entries: Record<string, unknown> = {};
  for (const [pattern, row] of Object.entries(rows)) entries[pattern] = { pattern, ...row };
  return JSON.stringify({ version: 1, entries }, null, 2) + "\n";
}

interface Machines {
  origin: string;
  curator: string;
  follower: string;
  world: World;
}

/** A bare origin, a curator clone that publishes, and the follower under test. */
function machines(): Machines {
  const origin = join(env.tmp, "origin.git");
  const curator = join(env.tmp, "curator");
  const follower = join(env.tmp, "follower");
  mkdirSync(origin, { recursive: true });
  g(origin, ["init", "-q", "--bare", "-b", "main"]);
  mkdirSync(curator, { recursive: true });
  g(curator, ["init", "-q", "-b", "main"]);
  identity(curator);
  write(curator, "promotions.json", ledger({}));
  commitAll(curator, ["promotions.json"], "chore: init");
  g(curator, ["remote", "add", "origin", origin]);
  g(curator, ["push", "-q", "origin", "main"]);
  g(env.tmp, ["clone", "-q", origin, follower]);
  identity(follower);
  return { origin, curator, follower, world: makeWorld({ target: follower }) };
}

function acceptSkill(m: Machines): string {
  write(m.curator, `skills/${P}/SKILL.md`, skillBody(P));
  write(m.curator, "promotions.json", ledger({ [P]: { status: "promoted", artifact_type: "skill" } }));
  const sha = commitAll(m.curator, [`skills/${P}`, "promotions.json"], `feat(skill): ${P}`);
  g(m.curator, ["push", "-q", "origin", "main"]);
  return sha;
}

function retireSkill(m: Machines): string {
  g(m.curator, ["rm", "-q", "-r", `skills/${P}`]);
  write(m.curator, "promotions.json", ledger({ [P]: { status: "retired", artifact_type: "skill" } }));
  const sha = commitAll(m.curator, ["promotions.json"], `feat(skill): retire ${P}`);
  g(m.curator, ["push", "-q", "origin", "main"]);
  return sha;
}

const skillLink = (): string => join(env.root, "claude", "skills", P);
const head = (repo: string): string => g(repo, ["rev-parse", "HEAD"]);

describe("pullDefault", () => {
  test("follower fast-forwards and links a newly accepted skill", () => {
    const m = machines();
    const before = head(m.follower);
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(true);
    expect(out.reason).toBeNull();
    expect(out.from).toBe(before);
    expect(out.to).toBe(sha);
    expect(head(m.follower)).toBe(sha);
    expect(out.links!.items.map((i) => [i.pattern, i.action])).toEqual([[P, "linked"]]);
    expect(realpathSync(skillLink())).toBe(realpathSync(join(m.follower, "skills", P)));
    expect(out.removed).toEqual([]);
  });

  test("retired skill link is removed", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    expect(review.pullDefault(m.world, config).pulled).toBe(true);
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);
    const sha = retireSkill(m);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.to).toBe(sha);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(out.kept).toEqual([]);
  });

  test("a link pointing outside the target is kept and reported", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    // The operator pointed the link at their own copy.
    const own = join(env.tmp, "my-skills", P);
    mkdirSync(own, { recursive: true });
    writeFileSync(join(own, "SKILL.md"), "mine\n", "utf8");
    rmSync(skillLink());
    symlinkSync(own, skillLink(), "dir");
    retireSkill(m);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(out.kept[0]!.reason).toContain("outside");
    expect(readlinkSync(skillLink())).toBe(own);
  });

  test("a dangling link pointing outside the target is kept and reported", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    const gone = join(env.tmp, "unmounted", P);
    rmSync(skillLink());
    symlinkSync(gone, skillLink(), "dir");
    retireSkill(m);

    const out = review.pullDefault(m.world, config);

    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.reason)).toEqual([`points to ${gone}, outside this world's target ${m.follower}`]);
    expect(readlinkSync(skillLink())).toBe(gone);
  });

  test("feature branch checked out: nothing moves, reason names the branch", () => {
    const m = machines();
    g(m.follower, ["checkout", "-q", "-b", "feat/local-work"]);
    const before = head(m.follower);
    acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("feat/local-work");
    expect(out.reason).toContain("main");
    expect(head(m.follower)).toBe(before);
    expect(g(m.follower, ["rev-parse", "refs/heads/main"])).toBe(before);
    expect(out.links).toBeNull();
    expect(existsSync(skillLink())).toBe(false);
  });

  test("dirty tree: nothing moves", () => {
    const m = machines();
    const before = head(m.follower);
    write(m.follower, "promotions.json", ledger({}) + "\n");
    acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("uncommitted");
    expect(out.reason).toContain("promotions.json");
    expect(head(m.follower)).toBe(before);
    expect(out.links).toBeNull();
  });

  test("an untracked file alone is not dirty", () => {
    const m = machines();
    write(m.follower, "notes.txt", "scratch\n");
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(true);
    expect(head(m.follower)).toBe(sha);
  });

  test("diverged: nothing moves, reason says diverged", () => {
    const m = machines();
    write(m.follower, "local.txt", "local\n");
    const local = commitAll(m.follower, ["local.txt"], "chore: local");
    acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("diverged");
    expect(head(m.follower)).toBe(local);
    expect(out.links).toBeNull();
  });

  test("a scratch worktree alone does not block", () => {
    const m = machines();
    const scratch = join(env.tmp, "scratch-wt");
    g(m.follower, ["worktree", "add", "-q", "-b", "curriculum/default/other", scratch]);
    write(scratch, "wip.txt", "half done\n");
    g(scratch, ["add", "wip.txt"]);
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(true);
    expect(head(m.follower)).toBe(sha);
  });

  test("origin without a HEAD symref: nothing moves, no guessed branch", () => {
    const m = machines();
    const before = head(m.follower);
    acceptSkill(m);
    // A bare repo whose HEAD names a branch it does not have reports no symref.
    g(m.origin, ["symbolic-ref", "HEAD", "refs/heads/nowhere"]);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("HEAD");
    expect(head(m.follower)).toBe(before);
  });

  test("the operator's git hooks never fire", () => {
    const m = machines();
    const marker = join(env.tmp, "hook-ran");
    const hook = join(m.follower, ".git", "hooks", "post-merge");
    writeFileSync(hook, `#!/bin/sh\ntouch '${marker}'\n`, { mode: 0o755 });
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.to).toBe(sha);
    expect(head(m.follower)).toBe(sha);
    expect(existsSync(marker)).toBe(false);
  });

  test("already up to date: nothing moves and no reason", () => {
    const m = machines();
    const before = head(m.follower);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out).toMatchObject({ pulled: false, from: before, to: before, reason: null, links: null, removed: [] });
  });
});
