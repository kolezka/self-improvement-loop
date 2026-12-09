// pullDefault: a synced machine fast-forwards its target's default branch from
// origin and reconciles skill and agent links from the ledger diff.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { GitError, type World } from "@sil/core";
import { git } from "@sil/curriculum";
import * as review from "../src/index.ts";
import { cleanupEnv, makeCfg, makeWorld, silEnv, skillBody, type TestEnv } from "../../curriculum/test/fixtures.ts";

const P = "verify-callsites";

let env: TestEnv;
beforeEach(() => {
  env = silEnv();
});
afterEach(() => {
  review.setPullProbe(null);
  cleanupEnv(env);
});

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
    expect(out.kept.map((k) => k.reason)).toEqual([`points to ${gone}, outside ${m.follower}`]);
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

  test("a staged rename is named once by its new path, and its original path record is not misread as a change", () => {
    const m = machines();
    const before = head(m.follower);
    g(m.follower, ["mv", "promotions.json", "ledger-renamed.json"]);
    acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("uncommitted changes in ledger-renamed.json");
    // The record after an R entry is its source path, not a status line.
    expect(out.reason).not.toContain("motions.json");
    expect(head(m.follower)).toBe(before);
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

  test("already up to date: nothing moves and no reason; links are reconciled once, when no tip is recorded", () => {
    const m = machines();
    const before = head(m.follower);
    const cfg = makeCfg({ worlds: [m.world] });

    // A fresh checkout has no ready tip, so its first pull reconciles links in full.
    const first = review.pullDefault(m.world, cfg);
    expect(first).toMatchObject({ pulled: false, from: before, to: before, reason: null, removed: [], note: null, ready_error: null });
    expect(first.links).not.toBeNull();
    expect(git.readReadyTip(m.follower)).toBe(before);

    const out = review.pullDefault(m.world, cfg);
    expect(out).toMatchObject({ pulled: false, from: before, to: before, reason: null, links: null, removed: [] });
  });
});

// --- fix round 1 -------------------------------------------------------------

function globalConfig(lines: string): void {
  writeFileSync(join(env.root, "gitconfig"), lines, "utf8");
}

const refs = (repo: string): string => g(repo, ["for-each-ref", "--format=%(refname) %(objectname)"]);
const indexBytes = (repo: string): Buffer => readFileSync(join(repo, ".git", "index"));

describe("pullDefault leaves the operator's git state alone", () => {
  test("fetch never touches refs/remotes/origin, configured mappings or pruning", () => {
    const m = machines();
    g(m.follower, ["config", "--add", "remote.origin.fetch", "+refs/heads/*:refs/remotes/mirror/*"]);
    g(m.follower, ["config", "fetch.prune", "true"]);
    g(m.follower, ["update-ref", "refs/remotes/origin/gone", head(m.follower)]);
    const before = refs(m.follower).split("\n").filter((l) => l.startsWith("refs/remotes/"));
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.to).toBe(sha);
    expect(refs(m.follower).split("\n").filter((l) => l.startsWith("refs/remotes/"))).toEqual(before);
  });

  test("a refused pull leaves the index file byte-identical", () => {
    const m = machines();
    // A stat-stale entry: an opportunistic status refresh would rewrite the index.
    const future = new Date(Date.now() + 60_000);
    utimesSync(join(m.follower, "promotions.json"), future, future);
    write(m.follower, "local.txt", "local\n");
    commitAll(m.follower, ["local.txt"], "chore: local");
    utimesSync(join(m.follower, "promotions.json"), future, new Date(Date.now() + 120_000));
    acceptSkill(m);
    const index = indexBytes(m.follower);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.reason).toContain("diverged");
    expect(indexBytes(m.follower).equals(index)).toBe(true);
  });

  test("global squash mergeOptions and autoStash: the fast-forward still moves HEAD and leaves a clean index", () => {
    globalConfig("[branch \"main\"]\n\tmergeOptions = --squash\n[merge]\n\tautoStash = true\n");
    const m = machines();
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(true);
    expect(head(m.follower)).toBe(sha);
    expect(g(m.follower, ["status", "--porcelain"])).toBe("");
  });

  test("global squash and autoStash: a refused fast-forward changes no HEAD, index or file", () => {
    globalConfig("[branch \"main\"]\n\tmergeOptions = --squash\n[merge]\n\tautoStash = true\n");
    const m = machines();
    const before = head(m.follower);
    write(m.follower, `skills/${P}/SKILL.md`, "operator draft\n");
    acceptSkill(m);
    const index = indexBytes(m.follower);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("fast-forward refused");
    expect(head(m.follower)).toBe(before);
    expect(indexBytes(m.follower).equals(index)).toBe(true);
    expect(readFileSync(join(m.follower, "skills", P, "SKILL.md"), "utf8")).toBe("operator draft\n");
    expect(g(m.follower, ["stash", "list"])).toBe("");
  });

  test("an ignored file in the way is not overwritten", () => {
    const m = machines();
    const before = head(m.follower);
    writeFileSync(join(m.follower, ".git", "info", "exclude"), "skills/\n", "utf8");
    write(m.follower, `skills/${P}/SKILL.md`, "ignored local copy\n");
    acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.pulled).toBe(false);
    expect(out.reason).toContain("fast-forward refused");
    expect(head(m.follower)).toBe(before);
    expect(readFileSync(join(m.follower, "skills", P, "SKILL.md"), "utf8")).toBe("ignored local copy\n");
  });
});

describe("pullDefault merges only what it checked", () => {
  for (const [name, change, expected] of [
    ["another branch checked out", (repo: string) => g(repo, ["checkout", "-q", "-b", "feat/raced"]), "branch"],
    ["HEAD moved", (repo: string) => commitAll(repo, (write(repo, "raced.txt", "x\n"), ["raced.txt"]), "chore: raced"), "HEAD"],
    ["tree dirtied", (repo: string) => write(repo, "promotions.json", "{}\n"), "uncommitted"],
  ] as const) {
    test(`${name} after the checks: nothing merges`, () => {
      const m = machines();
      acceptSkill(m);
      let after = "";
      review.setPullProbe((repo, phase) => {
        if (phase !== "fetched") return;
        change(repo);
        after = head(repo);
      });

      const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

      expect(out.pulled).toBe(false);
      expect(out.reason).toContain("changed while pulling");
      expect(out.reason).toContain(expected);
      expect(head(m.follower)).toBe(after);
      expect(g(m.follower, ["rev-parse", "refs/heads/main"])).not.toBe(out.to);
    });
  }

  test("an ancestry probe that errors is a GitError, not divergence", () => {
    const m = machines();
    write(m.curator, "a.txt", "a\n");
    const middle = commitAll(m.curator, ["a.txt"], "chore: a");
    acceptSkill(m);
    review.setPullProbe((repo, phase) => {
      if (phase !== "fetched") return;
      rmSync(join(repo, ".git", "objects", middle.slice(0, 2), middle.slice(2)));
    });

    expect(() => review.pullDefault(m.world, makeCfg({ worlds: [m.world] }))).toThrow(GitError);
  });
});

describe("pullDefault lets the ledger decide which links go", () => {
  test("a retirement that leaves the artifact file on disk removes the link, and relinkWorld does not bring it back", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    write(m.curator, "promotions.json", ledger({ [P]: { status: "retired", artifact_type: "skill" } }));
    commitAll(m.curator, ["promotions.json"], `feat(skill): retire ${P}, file kept`);
    g(m.curator, ["push", "-q", "origin", "main"]);

    const out = review.pullDefault(m.world, config);

    expect(existsSync(join(m.follower, "skills", P, "SKILL.md"))).toBe(true);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(out.links!.items).toEqual([]);
    review.relinkWorld(m.world, config);
    expect(() => lstatSync(skillLink())).toThrow();
  });

  test("a dangling link that leaves the world through an intermediate symlink is kept", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    // Inside the target lexically, but `escape` leads somewhere else.
    const elsewhere = join(env.tmp, "elsewhere");
    mkdirSync(elsewhere, { recursive: true });
    symlinkSync(elsewhere, join(m.follower, "escape"), "dir");
    writeFileSync(join(m.follower, ".git", "info", "exclude"), "escape\n", "utf8");
    const through = join(m.follower, "escape", "gone", P);
    rmSync(skillLink());
    symlinkSync(through, skillLink(), "dir");
    retireSkill(m);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(readlinkSync(skillLink())).toBe(through);
  });

  test("a per-item error other than absence is kept with its reason and the pass goes on", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    // A link through a loop cannot be resolved (ELOOP), which is not absence.
    const loop = join(env.tmp, "loop");
    symlinkSync(loop, loop);
    rmSync(skillLink());
    symlinkSync(join(loop, P), skillLink(), "dir");
    retireSkill(m);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(out.kept[0]!.reason).toContain("ELOOP");
    expect(out.links).not.toBeNull();
    expect(readlinkSync(skillLink())).toBe(join(loop, P));
  });
});

test("a re-home that leaves the old skill file on disk removes the skill link", () => {
  const m = machines();
  acceptSkill(m);
  const config = makeCfg({ worlds: [m.world] });
  review.pullDefault(m.world, config);
  write(m.curator, `agents/${P}.md`, skillBody(P));
  write(m.curator, "promotions.json", ledger({ [P]: { status: "promoted", artifact_type: "agent" } }));
  commitAll(m.curator, [`agents/${P}.md`, "promotions.json"], `feat(agent): re-home ${P}, skill file kept`);
  g(m.curator, ["push", "-q", "origin", "main"]);

  const out = review.pullDefault(m.world, config);

  expect(existsSync(join(m.follower, "skills", P, "SKILL.md"))).toBe(true);
  expect(out.removed).toEqual([skillLink()]);
  expect(() => lstatSync(skillLink())).toThrow();
  expect(out.links!.items.map((i) => [i.artifact_type, i.action])).toEqual([["agent", "linked"]]);
});

// --- fix round 2 -------------------------------------------------------------

function promotedRow(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ version: 1, entries: { [P]: { pattern: P, status: "promoted", artifact_type: "skill", ...extra } } }, null, 2) + "\n";
}

const agentLink = (): string => join(env.root, "claude", "agents", `${P}.md`);
const remoteRefs = (repo: string): string[] => refs(repo).split("\n").filter((l) => l.startsWith("refs/remotes/"));

describe("round 2: the fetch writes only its private ref", () => {
  test("a configured remote whose name equals origin's URL string adds no refs/remotes", () => {
    const m = machines();
    g(m.follower, ["remote", "set-url", "origin", "mirror"]);
    g(m.follower, ["config", "remote.mirror.url", m.origin]);
    g(m.follower, ["config", "remote.mirror.fetch", "+refs/heads/*:refs/remotes/origin/hijack/*"]);
    const before = remoteRefs(m.follower);
    const sha = acceptSkill(m);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.to).toBe(sha);
    expect(remoteRefs(m.follower)).toEqual(before);
  });
});

describe("round 2: removal and repair agree on what is served", () => {
  test("a served_by re-home to an agent: skill link gone, agent link present", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    write(m.curator, `agents/${P}.md`, skillBody(P));
    write(m.curator, "promotions.json", promotedRow({ served_by: { type: "agent", path: `agents/${P}.md` } }));
    commitAll(m.curator, [`agents/${P}.md`, "promotions.json"], `feat(agent): re-home ${P} via served_by`);
    g(m.curator, ["push", "-q", "origin", "main"]);

    const out = review.pullDefault(m.world, config);

    expect(existsSync(join(m.follower, "skills", P, "SKILL.md"))).toBe(true);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(out.links!.items.map((i) => [i.artifact_type, i.action])).toEqual([["agent", "linked"]]);
    expect(realpathSync(agentLink())).toBe(realpathSync(join(m.follower, "agents", `${P}.md`)));
  });

  test("an artifact missing from the commit but present untracked: link gone and stays gone", () => {
    const m = machines();
    write(m.curator, "promotions.json", promotedRow());
    commitAll(m.curator, ["promotions.json"], "chore: row without its file");
    g(m.curator, ["push", "-q", "origin", "main"]);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    write(m.follower, `skills/${P}/SKILL.md`, skillBody(P));
    mkdirSync(dirname(skillLink()), { recursive: true });
    symlinkSync(join(m.follower, "skills", P), skillLink(), "dir");
    write(m.curator, "other.txt", "x\n");
    commitAll(m.curator, ["other.txt"], "chore: move");
    g(m.curator, ["push", "-q", "origin", "main"]);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(out.links!.items).toEqual([]);
    // Pull's own repair pass keeps it gone. A plain `sil artifacts relink`
    // reads the disk and would link the operator's untracked copy (round 3).
    review.relinkWorld(m.world, config, { liveness: "head" });
    expect(() => lstatSync(skillLink())).toThrow();
  });
});

describe("round 2: ownership is resolved strictly", () => {
  function linkedThenRetired(target: string): { m: Machines; config: ReturnType<typeof makeCfg> } {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    rmSync(skillLink());
    symlinkSync(target, skillLink(), "dir");
    retireSkill(m);
    return { m, config };
  }

  test("a dangling intermediate symlink makes ownership unknown", () => {
    const m0 = join(env.tmp, "follower");
    // `dead` sits inside the target but leads nowhere.
    const through = join(m0, "dead", P);
    const { m, config } = linkedThenRetired(through);
    symlinkSync(join(env.tmp, "nowhere", "at-all"), join(m.follower, "dead"), "dir");
    writeFileSync(join(m.follower, ".git", "info", "exclude"), "dead\n", "utf8");

    const out = review.pullDefault(m.world, config);

    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(out.kept[0]!.reason).toContain("dangling");
    expect(readlinkSync(skillLink())).toBe(through);
  });

  test("`..` is applied after symlink traversal, not before", () => {
    const m0 = join(env.tmp, "follower");
    // Lexically this is <target>/skills/P; physically `escape/..` is env.tmp.
    const through = `${m0}/escape/../skills/${P}`;
    const { m, config } = linkedThenRetired(through);
    mkdirSync(join(env.tmp, "elsewhere", "inner"), { recursive: true });
    symlinkSync(join(env.tmp, "elsewhere", "inner"), join(m.follower, "escape"), "dir");
    writeFileSync(join(m.follower, ".git", "info", "exclude"), "escape\n", "utf8");

    const out = review.pullDefault(m.world, config);

    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(readlinkSync(skillLink())).toBe(through);
  });
});

describe("round 2: remote URLs never reach an error", () => {
  test("a failing fetch from a URL with credentials names no credential", () => {
    const m = machines();
    acceptSkill(m);
    const shim = join(env.tmp, "ssh-shim.sh");
    writeFileSync(shim, '#!/bin/sh\nfor a; do last=$a; done\nexec sh -c "$last"\n', { mode: 0o755 });
    g(m.follower, ["remote", "set-url", "origin", `ssh://alice:s3cret@example.invalid${realpathSync(m.origin)}`]);
    // A file where the private ref's directory must go: ls-remote works, the fetch cannot write.
    mkdirSync(join(m.follower, ".git", "refs", "sil"), { recursive: true });
    writeFileSync(join(m.follower, ".git", "refs", "sil", "pull"), "", "utf8");
    const saved = process.env["GIT_SSH_COMMAND"];
    process.env["GIT_SSH_COMMAND"] = shim;
    let caught: unknown;
    try {
      review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    } catch (e) {
      caught = e;
    } finally {
      if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
      else process.env["GIT_SSH_COMMAND"] = saved;
    }

    expect(caught).toBeInstanceOf(GitError);
    const err = caught as GitError;
    expect(err.message).toContain("fetch");
    expect(err.message).not.toContain("s3cret");
    expect(err.message).not.toContain("alice");
    expect(err.stderr).not.toContain("s3cret");
  });
});

describe("round 2: accept surfaces an owned link it could not remove", () => {
  test("retire accepted with a read-only link dir reports link_error", () => {
    const m = machines();
    acceptSkill(m);
    review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    const dir = dirname(skillLink());
    chmodSync(dir, 0o555);
    try {
      expect(() => review.relink(m.world, P, "skill")).not.toThrow();
      rmSync(join(m.follower, "skills", P), { recursive: true });
      expect(() => review.relink(m.world, P, "skill")).toThrow(/EACCES/);
    } finally {
      chmodSync(dir, 0o755);
    }
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);
  });
});

// --- fix round 3 -------------------------------------------------------------

describe("round 3: a path through a non-directory has unknown ownership", () => {
  for (const suffix of ["/..", "/.", "/"]) {
    test(`a link to <file>${suffix} inside the target is kept`, () => {
      const m = machines();
      acceptSkill(m);
      const config = makeCfg({ worlds: [m.world] });
      review.pullDefault(m.world, config);
      // A regular file inside the target: `file/..` would be the target root
      // lexically, but the kernel refuses to traverse a file (ENOTDIR).
      const file = join(m.follower, "promotions.json");
      const through = `${file}${suffix}`;
      rmSync(skillLink());
      symlinkSync(through, skillLink());
      retireSkill(m);

      const out = review.pullDefault(m.world, config);

      expect(out.removed).toEqual([]);
      expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
      expect(out.kept[0]!.reason).toContain("ownership unknown");
      expect(readlinkSync(skillLink())).toBe(through);
    });
  }
});

describe("round 3: credentials are redacted by value", () => {
  test("a bare secret in git's own stderr never reaches the error", () => {
    const m = machines();
    acceptSkill(m);
    const shim = join(env.tmp, "ssh-leak.sh");
    // Prints the userinfo the way an ssh trace would: no scheme, then fails.
    writeFileSync(shim, "#!/bin/sh\necho 'debug1: Authenticating as alice with s3cr%t' >&2\necho 'alice:s3cr%t rejected' >&2\nexit 255\n", { mode: 0o755 });
    g(m.follower, ["remote", "set-url", "origin", "ssh://alice:s3cr%25t@example.invalid/repo.git"]);
    const saved = process.env["GIT_SSH_COMMAND"];
    process.env["GIT_SSH_COMMAND"] = shim;
    let caught: unknown;
    try {
      review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    } catch (e) {
      caught = e;
    } finally {
      if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
      else process.env["GIT_SSH_COMMAND"] = saved;
    }

    expect(caught).toBeInstanceOf(GitError);
    const err = caught as GitError;
    // The ssh user name is not a secret (R14): only the password is masked by value.
    expect(err.stderr).toContain("Authenticating as alice with ***");
    expect(err.stderr).toContain("alice:*** rejected");
    for (const secret of ["s3cr%t", "s3cr%25t"]) {
      expect(err.message).not.toContain(secret);
      expect(err.stderr).not.toContain(secret);
    }
  });
});

describe("round 3: removed lists only links still gone at the end", () => {
  test("a reaped link that reappears is not reported as removed", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    review.pullDefault(m.world, config);
    retireSkill(m);
    review.setPullProbe((_repo, phase) => {
      if (phase === "reaped") symlinkSync(join(m.follower, "skills", P), skillLink(), "dir");
    });

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(out.removed).toEqual([]);
    expect(out.kept.map((k) => [k.link, k.reason])).toEqual([[skillLink(), "relinked by the repair pass"]]);
  });
});

test("a re-home to none removes the link even with the skill file still committed", () => {
  const m = machines();
  acceptSkill(m);
  const config = makeCfg({ worlds: [m.world] });
  review.pullDefault(m.world, config);
  write(m.curator, "promotions.json", promotedRow({ served_by: { type: "none", path: "" } }));
  commitAll(m.curator, ["promotions.json"], `feat: re-home ${P} to none`);
  g(m.curator, ["push", "-q", "origin", "main"]);

  const out = review.pullDefault(m.world, config);

  expect(existsSync(join(m.follower, "skills", P, "SKILL.md"))).toBe(true);
  expect(out.removed).toEqual([skillLink()]);
  expect(out.links!.items).toEqual([]);
  expect(() => lstatSync(skillLink())).toThrow();
});

// --- fix round 4 -------------------------------------------------------------

describe("round 4: a directory that cannot be traversed has unknown ownership", () => {
  for (const suffix of ["/.", "/.."]) {
    // Root traverses a mode 000 directory, so the kernel refusal cannot be staged.
    test.skipIf(process.getuid?.() === 0)(`a link to <mode 000 dir>${suffix} inside the target is kept`, () => {
      const m = machines();
      acceptSkill(m);
      const config = makeCfg({ worlds: [m.world] });
      review.pullDefault(m.world, config);
      // Lexically `locked/..` is the target root; the kernel answers EACCES.
      const locked = join(m.follower, "locked");
      const through = `${locked}${suffix}`;
      mkdirSync(locked);
      writeFileSync(join(m.follower, ".git", "info", "exclude"), "locked\n", "utf8");
      rmSync(skillLink());
      symlinkSync(through, skillLink());
      retireSkill(m);
      chmodSync(locked, 0o000);

      let out: ReturnType<typeof review.pullDefault>;
      try {
        expect(() => lstatSync(through)).toThrow(/EACCES/);
        out = review.pullDefault(m.world, config);
      } finally {
        chmodSync(locked, 0o755);
      }

      expect(out.pulled).toBe(true);
      expect(out.removed).toEqual([]);
      expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
      expect(out.kept[0]!.reason).toContain("ownership unknown");
      expect(out.kept[0]!.reason).toContain("EACCES");
      expect(readlinkSync(skillLink())).toBe(through);
    });
  }
});

/** pullDefault against `url`, with ssh replaced by a script made of `lines`. */
function pullError(url: string, lines: string[]): GitError {
  const m = machines();
  acceptSkill(m);
  const shim = join(env.tmp, "ssh-round4.sh");
  writeFileSync(shim, ["#!/bin/sh", ...lines, ""].join("\n"), { mode: 0o755 });
  g(m.follower, ["remote", "set-url", "origin", url]);
  const saved = process.env["GIT_SSH_COMMAND"];
  process.env["GIT_SSH_COMMAND"] = shim;
  let caught: unknown;
  try {
    review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
  } catch (e) {
    caught = e;
  } finally {
    if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
    else process.env["GIT_SSH_COMMAND"] = saved;
  }
  expect(caught).toBeInstanceOf(GitError);
  return caught as GitError;
}

// git first probes the ssh variant with `-G` and discards that run's stderr:
// let the probe pass so the kill lands on the real connection.
const realCall = '[ "$1" = "-G" ] && exit 0';
// git may run the ssh command through a shell: signal git itself, not that shell.
const killGit = [
  "p=$PPID",
  'case "$(ps -o comm= -p "$p")" in *git*) ;; *) p=$(ps -o ppid= -p "$p" | tr -d " ") ;; esac',
  'kill -TERM "$p"',
  "exit 0",
];

describe("round 4: credentials are redacted without damaging the diagnostic", () => {
  const MALFORMED = "ssh://alice:variant%25pass%ZZ@example.invalid/repo.git";
  const SCP = "git@example.invalid:repo.git";

  test("a password with a malformed escape is masked in its decoded form on a failed exit", () => {
    const err = pullError(MALFORMED, ["echo 'auth failed for variant%pass%ZZ' >&2", "exit 255"]);

    expect(err.message).toMatch(/^git ls-remote /);
    expect(err.stderr).toContain("auth failed for ***");
    for (const secret of ["variant%pass%ZZ", "variant%25pass%ZZ"]) {
      expect(err.message).not.toContain(secret);
      expect(err.stderr).not.toContain(secret);
    }
  });

  test("a password with a malformed escape is masked in its decoded form when git is killed", () => {
    const err = pullError(MALFORMED, [realCall, "echo 'auth failed for variant%pass%ZZ' >&2", ...killGit]);

    expect(err.message).toMatch(/^git ls-remote .* was killed by SIGTERM/);
    expect(err.stderr).toContain("auth failed for ***");
    for (const secret of ["variant%pass%ZZ", "variant%25pass%ZZ"]) {
      expect(err.message).not.toContain(secret);
      expect(err.stderr).not.toContain(secret);
    }
  });

  test("an scp-like remote keeps git-upload-pack and .git readable on a failed exit", () => {
    const err = pullError(SCP, ["echo \"fatal: git-upload-pack 'repo.git' refused\" >&2", "exit 255"]);

    expect(err.message).toMatch(/^git ls-remote /);
    expect(err.message).toContain("git-upload-pack 'repo.git' refused");
    expect(err.stderr).toContain("git-upload-pack 'repo.git' refused");
    expect(err.message).not.toContain("***");
  });

  test("an scp-like remote keeps the git prefix, git-upload-pack and .git when git is killed", () => {
    const err = pullError(SCP, [realCall, "echo \"fatal: git-upload-pack 'repo.git' refused\" >&2", ...killGit]);

    expect(err.message).toMatch(/^git ls-remote --symref -- origin HEAD was killed by SIGTERM/);
    expect(err.stderr).toContain("git-upload-pack 'repo.git' refused");
    expect(err.stderr).not.toContain("***");
  });

  test("a password of `:` does not stop a second URL in the same text being masked", () => {
    const out = review.redactRemote("fatal: unable to access ssh://bob:hunter2secret@other.invalid/x.git: denied", "ssh://alice::@example.invalid/repo.git");

    expect(out).toBe("fatal: unable to access ssh://***@other.invalid/x.git: denied");
  });

  test("an https token used as the user name is masked by value", () => {
    const url = "https://tok3n-as-user@example.invalid/repo.git";

    expect(review.redactRemote("remote: tok3n-as-user is not authorized to fetch", url)).toBe("remote: *** is not authorized to fetch");
  });

  test("an ssh user name is never masked by value", () => {
    const text = "git@example.invalid: Permission denied (publickey) for git-upload-pack";

    expect(review.redactRemote(text, "ssh://git:longpassword@example.invalid/repo.git")).toBe(text);
    expect(review.redactRemote(text, "git@example.invalid:repo.git")).toBe(text);
  });
});

// --- fix round 5 -------------------------------------------------------------

describe("round 5: the password is decoded the way git decodes it", () => {
  const cases = [
    { name: "%00 stays literal beside a decoded neighbour", raw: "prefix%25%00tail", decoded: "prefix%%00tail" },
    { name: "a leading BOM is part of the value", raw: "%EF%BB%BFxy", decoded: "﻿xy" },
  ];
  for (const c of cases) {
    const url = `ssh://alice:${c.raw}@example.invalid/repo.git`;
    const say = `echo 'auth failed for ${c.decoded} today' >&2`;

    test(`${c.name}: masked on a failed exit`, () => {
      const err = pullError(url, [say, "exit 255"]);

      expect(err.message).toMatch(/^git ls-remote /);
      expect(err.message).toContain("auth failed for *** today");
      expect(err.stderr).toContain("auth failed for *** today");
      expect(err.message).not.toContain(c.decoded);
      expect(err.stderr).not.toContain(c.decoded);
    });

    test(`${c.name}: masked when git is killed`, () => {
      const err = pullError(url, [realCall, say, ...killGit]);

      expect(err.message).toMatch(/^git ls-remote .* was killed by SIGTERM/);
      expect(err.stderr).toContain("auth failed for *** today");
      expect(err.stderr).not.toContain(c.decoded);
    });
  }
});

describe("round 5: masking runs before trimming", () => {
  test("a decoded password ending in a space, printed last, is in neither message nor stderr", () => {
    // The writer outlives git, so its line lands after git's own and ends the
    // stderr: trimming first would cut the space and unmask the password.
    const err = pullError("ssh://alice:trailpass%20@example.invalid/repo.git", [
      realCall,
      "p=$PPID",
      'case "$(ps -o comm= -p "$p")" in *git*) ;; *) p=$(ps -o ppid= -p "$p" | tr -d " ") ;; esac',
      "(while kill -0 \"$p\" 2>/dev/null; do sleep 0.05; done; printf 'rejected trailpass ' >&2) </dev/null >/dev/null &",
      "exit 255",
    ]);

    expect(err.message).toMatch(/^git ls-remote /);
    expect(err.message).toMatch(/rejected \*\*\*$/);
    expect(err.stderr).toMatch(/rejected \*\*\*$/);
    expect(err.message).not.toContain("trailpass");
    expect(err.stderr).not.toContain("trailpass");
  });
});

describe("round 5: only the URL argument is renamed", () => {
  test("a remote whose URL is `HEAD` keeps the fixed HEAD literal", () => {
    const m = machines();
    g(m.follower, ["remote", "set-url", "origin", "HEAD"]);

    let caught: unknown;
    try {
      review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeInstanceOf(GitError);
    expect((caught as GitError).message).toMatch(/^git ls-remote --symref -- origin HEAD: /);
  });
});

describe("ready-branch bookkeeping comes after link reconciliation", () => {
  test("a one-shot failure recording the ready branch is reported, links are still reconciled, and the retry records it", () => {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    expect(review.pullDefault(m.world, config).pulled).toBe(true);
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);
    const sha = retireSkill(m);
    git.recordPendingOriginHead(m.follower, "trunk");
    const sil = join(m.follower, ".git", "refs", "sil");
    chmodSync(sil, 0o555);
    let out: review.PullResult;
    try {
      out = review.pullDefault(m.world, config);
    } finally {
      chmodSync(sil, 0o755);
    }

    expect(out.pulled).toBe(true);
    expect(head(m.follower)).toBe(sha);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(out.ready_error).toContain("could not record main as origin's default branch");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBe("trunk");

    const retry = review.pullDefault(m.world, config);
    expect(retry.reason).toBeNull();
    expect(retry.ready_error).toBeNull();
    expect(git.readOriginHead(m.follower)).toBe("main");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBeNull();
  });
});

describe("a ready-branch switch reconciles links", () => {
  const Q = "read-failing-step-log";
  const otherLink = (): string => join(env.root, "claude", "skills", Q);

  /** main serves P and is ready on the follower; origin's new default trunk
   * retires P and promotes Q, and the follower has been told to switch. */
  function renamedWithLedgerChange(): { m: Machines; config: ReturnType<typeof makeCfg>; tip: string } {
    const m = machines();
    acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    expect(review.pullDefault(m.world, config).pulled).toBe(true);
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);

    g(m.curator, ["checkout", "-q", "-b", "trunk"]);
    g(m.curator, ["rm", "-q", "-r", `skills/${P}`]);
    write(m.curator, `skills/${Q}/SKILL.md`, skillBody(Q));
    write(m.curator, "promotions.json", ledger({ [P]: { status: "retired", artifact_type: "skill" }, [Q]: { status: "promoted", artifact_type: "skill" } }));
    const tip = commitAll(m.curator, [`skills/${Q}`, "promotions.json"], `feat(skill): retire ${P}, promote ${Q}`);
    g(m.curator, ["push", "-q", "origin", "trunk"]);
    g(m.origin, ["symbolic-ref", "HEAD", "refs/heads/trunk"]);

    const refused = review.pullDefault(m.world, config);
    expect(refused.reason).toBe(`origin's default branch changed from main to trunk; check out trunk in ${m.follower}`);
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBe("trunk");
    g(m.follower, ["fetch", "-q", "origin"]);
    return { m, config, tip };
  }

  test("following a rename at equal tips removes the old branch's retired link and links the new skill", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);

    const out = review.pullDefault(m.world, config);

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    expect(out.pulled).toBe(false);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBeNull();
    expect(out.note).toBeNull();
  });

  test("a fast-forward on the new branch still reconciles against the old ready branch", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    write(m.curator, "note.txt", "later\n");
    const later = commitAll(m.curator, ["note.txt"], "chore: later");
    g(m.curator, ["push", "-q", "origin", "trunk"]);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(true);
    expect(head(m.follower)).toBe(later);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
  });

  test("a deleted old branch does not block the pull: links are reconciled from the remembered tip", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    const mainTip = g(m.follower, ["rev-parse", "refs/heads/main"]);
    expect(git.readReadyTip(m.follower)).toBe(mainTip);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);
    g(m.follower, ["branch", "-q", "-D", "main"]);

    const out = review.pullDefault(m.world, config);

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    expect(out.note).toBeNull();
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBeNull();
    expect(git.readReadyTip(m.follower)).toBe(tip);
  });

  test("with a remembered tip a switch still scans every link before it is ready", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    expect(git.readReadyTip(m.follower)).not.toBeNull();
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);
    // Owned, but in no ledger the remembered tip had: only a full scan finds it.
    mkdirSync(join(m.follower, "skills", "tip-stray"), { recursive: true });
    const stray = join(dirname(skillLink()), "tip-stray");
    symlinkSync(join(m.follower, "skills", "tip-stray"), stray);

    const out = review.pullDefault(m.world, config);

    expect(out.problems).toEqual([]);
    expect(out.removed.sort()).toEqual([stray, skillLink()].sort());
    expect(git.readReadyTip(m.follower)).toBe(tip);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
  });

  test("without a remembered tip a switch scans every link, even with the old branch present", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    g(m.follower, ["update-ref", "-d", git.READY_TIP_REF]);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);
    // Owned, but in no ledger of the old branch: only a full scan finds it.
    mkdirSync(join(m.follower, "skills", "old-stray"), { recursive: true });
    const stray = join(dirname(skillLink()), "old-stray");
    symlinkSync(join(m.follower, "skills", "old-stray"), stray);

    const out = review.pullDefault(m.world, config);

    expect(out.reason).toBeNull();
    expect(out.note).toBeNull();
    expect(out.problems).toEqual([]);
    expect(out.removed.sort()).toEqual([stray, skillLink()].sort());
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(git.readReadyTip(m.follower)).toBe(tip);
  });

  test("with neither a remembered tip nor the old branch, only owned links the new branch does not serve go, and it is noted", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    g(m.follower, ["update-ref", "-d", git.READY_TIP_REF]);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);
    g(m.follower, ["branch", "-q", "-D", "main"]);
    const elsewhere = join(env.tmp, "elsewhere");
    mkdirSync(elsewhere, { recursive: true });
    const foreign = join(dirname(skillLink()), "someone-elses");
    symlinkSync(elsewhere, foreign);
    const plain = join(dirname(skillLink()), "hand-made");
    mkdirSync(plain);

    const out = review.pullDefault(m.world, config);

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    expect(out.note).toBeNull();
    expect(out.problems).toEqual([]);
    expect(out.removed).toEqual([skillLink()]);
    expect(out.kept).toEqual([]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(readlinkSync(foreign)).toBe(elsewhere);
    expect(lstatSync(plain).isDirectory()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
    expect(git.readReadyTip(m.follower)).toBe(tip);
  });

  test("an unparseable ledger at the remembered tip does not matter to a switch: it scans in full", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    g(m.follower, ["checkout", "-q", "main"]);
    write(m.follower, "promotions.json", "{ not json");
    const broken = commitAll(m.follower, ["promotions.json"], "chore: break the ledger");
    g(m.follower, ["update-ref", git.READY_TIP_REF, broken]);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);

    const out = review.pullDefault(m.world, config);

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    // A switch never diffs from the remembered tip, so its ledger is never read.
    void broken;
    expect(out.note).toBeNull();
    expect(out.problems).toEqual([]);
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("trunk");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBeNull();
    expect(git.readReadyTip(m.follower)).toBe(tip);
  });

  test("an agents dir that cannot be listed: the skills dir is processed, but neither ready ref is written", () => {
    const { m, config, tip } = renamedWithLedgerChange();
    g(m.follower, ["update-ref", "-d", git.READY_TIP_REF]);
    g(m.follower, ["checkout", "-q", "-b", "trunk", tip]);
    g(m.follower, ["branch", "-q", "-D", "main"]);
    const agents = join(env.root, "claude", "agents");
    mkdirSync(agents, { recursive: true });
    chmodSync(agents, 0o000);
    let out: review.PullResult;
    try {
      out = review.pullDefault(m.world, config);
    } finally {
      chmodSync(agents, 0o755);
    }

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(lstatSync(otherLink()).isSymbolicLink()).toBe(true);
    expect(out.problems.join("\n")).toContain(agents);
    expect(out.problems.join("\n")).toContain("EACCES");
    // Not every dir was checked: readiness is both refs or neither.
    expect(git.readReadyTip(m.follower)).toBeNull();
    expect(git.readOriginHead(m.follower)).toBe("main");
    expect(git.readOriginHead(m.follower, git.ORIGIN_HEAD_PENDING_REF)).toBe("trunk");
  });
});

describe("the ready tip names only a commit whose links were reconciled", () => {
  /** The follower serves A at the remembered tip, then the operator
   * fast-forwards by hand to the commit that retires it. */
  function manualFastForward(): { m: Machines; config: ReturnType<typeof makeCfg>; served: string; retired: string } {
    const m = machines();
    const served = acceptSkill(m);
    const config = makeCfg({ worlds: [m.world] });
    expect(review.pullDefault(m.world, config).pulled).toBe(true);
    expect(git.readReadyTip(m.follower)).toBe(served);
    const retired = retireSkill(m);
    g(m.follower, ["fetch", "-q", "origin"]);
    g(m.follower, ["merge", "-q", "--ff-only", "origin/main"]);
    expect(head(m.follower)).toBe(retired);
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);
    return { m, config, served, retired };
  }

  test("after a manual fast-forward, a pull at equal tips reaps the retired link before moving the ready tip", () => {
    const { m, config, retired } = manualFastForward();

    const out = review.pullDefault(m.world, config);

    expect(out.pulled).toBe(false);
    expect(out.reason).toBeNull();
    expect(out.removed).toEqual([skillLink()]);
    expect(() => lstatSync(skillLink())).toThrow();
    expect(git.readReadyTip(m.follower)).toBe(retired);
    expect(out.note).toBeNull();
  });

  test("a link that could not be removed leaves the ready tip where it was, and the next pull retries", () => {
    const { m, config, served, retired } = manualFastForward();
    const dir = dirname(skillLink());
    chmodSync(dir, 0o555);
    let out: review.PullResult;
    try {
      out = review.pullDefault(m.world, config);
    } finally {
      chmodSync(dir, 0o755);
    }

    expect(out.reason).toBeNull();
    expect(out.ready_error).toBeNull();
    expect(out.kept.map((k) => k.link)).toEqual([skillLink()]);
    expect(lstatSync(skillLink()).isSymbolicLink()).toBe(true);
    expect(git.readOriginHead(m.follower)).toBe("main");
    expect(git.readReadyTip(m.follower)).toBe(served);
    expect(out.problems.join("\n")).toContain(skillLink());
    expect(out.note).toBeNull();

    const retry = review.pullDefault(m.world, config);
    expect(retry.removed).toEqual([skillLink()]);
    expect(git.readReadyTip(m.follower)).toBe(retired);
    expect(retry.note).toBeNull();
  });
});

describe("a first pull reconciles in full before anything is ready", () => {
  test("a link dir that cannot be listed records neither ready ref", () => {
    const m = machines();
    acceptSkill(m);
    g(m.follower, ["pull", "-q", "--ff-only"]);
    const dir = dirname(skillLink());
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o000);
    let out: review.PullResult;
    try {
      out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    } finally {
      chmodSync(dir, 0o755);
    }
    expect(out.problems.join("\n")).toContain("EACCES");
    expect(git.readOriginHead(m.follower)).toBeNull();
    expect(git.readReadyTip(m.follower)).toBeNull();
  });

  test("a nested world's link in a shared link dir survives the parent's first pull", () => {
    const m = machines();
    const childTarget = join(m.follower, "nested-target");
    mkdirSync(join(childTarget, "skills", "child-skill"), { recursive: true });
    writeFileSync(join(childTarget, "skills", "child-skill", "SKILL.md"), skillBody("child-skill"));
    const child = makeWorld({ name: "child", target: childTarget, repos: [join(env.tmp, "child-repo")] });
    const childLink = join(dirname(skillLink()), "child-skill");
    mkdirSync(dirname(childLink), { recursive: true });
    symlinkSync(join(childTarget, "skills", "child-skill"), childLink);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world, child] }));

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(join(childTarget, "skills", "child-skill"));
    expect(out.problems).toEqual([]);
  });
});

describe("fix round 3", () => {
  test("the two ready refs are written in one transaction: a failure on one leaves both unchanged", () => {
    const m = machines();
    acceptSkill(m);
    g(m.follower, ["pull", "-q", "--ff-only"]);
    const sil = join(m.follower, ".git", "refs", "sil");
    mkdirSync(sil, { recursive: true });
    // Held by someone else: the origin-head update cannot take its lock.
    writeFileSync(join(sil, "origin-head.lock"), "");
    let out: review.PullResult;
    try {
      out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    } finally {
      rmSync(join(sil, "origin-head.lock"));
    }
    expect(out.ready_error).toContain("could not record main");
    expect(git.readReadyTip(m.follower)).toBeNull();
    expect(git.readOriginHead(m.follower)).toBeNull();

    const retry = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));
    expect(retry.ready_error).toBeNull();
    expect(git.readReadyTip(m.follower)).toBe(head(m.follower));
    expect(git.readOriginHead(m.follower)).toBe("main");
  });

  test("a nested world configured through an alias outside the parent keeps its link", () => {
    const m = machines();
    const real = join(m.follower, "nested-target");
    mkdirSync(join(real, "skills", "child-skill"), { recursive: true });
    writeFileSync(join(real, "skills", "child-skill", "SKILL.md"), skillBody("child-skill"));
    const alias = join(env.tmp, "child-alias");
    symlinkSync(real, alias);
    const child = makeWorld({ name: "child", target: alias, repos: [join(env.tmp, "child-repo")] });
    const childLink = join(dirname(skillLink()), "child-skill");
    mkdirSync(dirname(childLink), { recursive: true });
    symlinkSync(join(alias, "skills", "child-skill"), childLink);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world, child] }));

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(join(alias, "skills", "child-skill"));
  });
});

describe("fix round 4", () => {
  /** The follower with a child world whose link sits in the shared link dir. */
  function withChildLink(m: Machines, childTarget: string, linkTarget: string): { cfg: ReturnType<typeof makeCfg>; childLink: string } {
    const child = makeWorld({ name: "child", target: childTarget, repos: [join(env.tmp, "child-repo")] });
    const childLink = join(dirname(skillLink()), "child-skill");
    mkdirSync(dirname(childLink), { recursive: true });
    symlinkSync(linkTarget, childLink);
    return { cfg: makeCfg({ worlds: [m.world, child] }), childLink };
  }

  test("a nested world configured through a symlinked ancestor, its own dir missing, keeps its link", () => {
    const m = machines();
    mkdirSync(join(m.follower, "holder"));
    const alias = join(env.tmp, "holder-alias");
    symlinkSync(join(m.follower, "holder"), alias);
    // Physically <follower>/holder/nested-target, which does not exist yet.
    const childTarget = join(alias, "nested-target");
    const linkTarget = join(m.follower, "holder", "nested-target", "skills", "child-skill");
    const { cfg, childLink } = withChildLink(m, childTarget, linkTarget);

    const out = review.pullDefault(m.world, cfg);

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(linkTarget);
  });

  test("a nested world configured with `..` across a symlink keeps its link", () => {
    const m = machines();
    const real = join(m.follower, "nested-target");
    mkdirSync(join(real, "skills", "child-skill"), { recursive: true });
    writeFileSync(join(real, "skills", "child-skill", "SKILL.md"), skillBody("child-skill"));
    mkdirSync(join(m.follower, "sub"));
    symlinkSync(join(m.follower, "sub"), join(env.tmp, "hop"));
    // Physically hop/.. is the follower; lexically it is env.tmp.
    const childTarget = `${env.tmp}/hop/../nested-target`;
    const linkTarget = join(real, "skills", "child-skill");
    const { cfg, childLink } = withChildLink(m, childTarget, linkTarget);

    const out = review.pullDefault(m.world, cfg);

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(linkTarget);
  });

  test("a world whose target root cannot be resolved leaves every link under this target in place, with the reason", () => {
    const m = machines();
    const real = join(m.follower, "nested-target");
    mkdirSync(join(real, "skills", "child-skill"), { recursive: true });
    writeFileSync(join(real, "skills", "child-skill", "SKILL.md"), skillBody("child-skill"));
    symlinkSync(join(env.tmp, "nowhere"), join(env.tmp, "dangling"));
    const linkTarget = join(real, "skills", "child-skill");
    const { cfg, childLink } = withChildLink(m, join(env.tmp, "dangling", "nested-target"), linkTarget);

    const out = review.pullDefault(m.world, cfg);

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(linkTarget);
    expect(out.kept.map((k) => [k.link, k.reason])).toEqual([
      [childLink, `cannot tell where the target ${join(env.tmp, "dangling", "nested-target")} leads (${join(realpathSync(env.tmp), "dangling")} is a dangling symlink); ownership unknown`],
    ]);
  });

  test("a world whose target holds this one, or is this one, does not claim this world's links", () => {
    const m = machines();
    mkdirSync(join(m.follower, "skills", "stray"), { recursive: true });
    const stray = join(dirname(skillLink()), "stray");
    mkdirSync(dirname(stray), { recursive: true });
    symlinkSync(join(m.follower, "skills", "stray"), stray);
    const outer = makeWorld({ name: "outer", target: env.tmp, repos: [join(env.tmp, "outer-repo")] });
    const twin = makeWorld({ name: "twin", target: `${m.follower}/`, repos: [join(env.tmp, "twin-repo")] });

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world, outer, twin] }));

    expect(out.removed).toEqual([stray]);
    expect(out.kept).toEqual([]);
  });

  test("without the child world configured, the same link is this world's stray and is removed", () => {
    const m = machines();
    const real = join(m.follower, "nested-target");
    mkdirSync(join(real, "skills", "child-skill"), { recursive: true });
    const childLink = join(dirname(skillLink()), "child-skill");
    mkdirSync(dirname(childLink), { recursive: true });
    symlinkSync(join(real, "skills", "child-skill"), childLink);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world] }));

    expect(out.removed).toEqual([childLink]);
  });
});

describe("fix round 5", () => {
  /** A stale link of the follower's own in the shared link dir. */
  function strayLink(m: Machines): string {
    mkdirSync(join(m.follower, "skills", "stray"), { recursive: true });
    const stray = join(dirname(skillLink()), "stray");
    mkdirSync(dirname(stray), { recursive: true });
    symlinkSync(join(m.follower, "skills", "stray"), stray);
    return stray;
  }

  test("a nested world configured in another letter case of its directory keeps its link", () => {
    const m = machines();
    const real = join(m.follower, "nested-target");
    mkdirSync(join(real, "skills", "child-skill"), { recursive: true });
    const variant = join(m.follower, "NESTED-TARGET");
    // Only a case-insensitive filesystem has two spellings of one directory.
    if (!existsSync(variant)) return;
    const child = makeWorld({ name: "child", target: variant, repos: [join(env.tmp, "child-repo")] });
    const childLink = join(dirname(skillLink()), "child-skill");
    mkdirSync(dirname(childLink), { recursive: true });
    const linkTarget = join(real, "skills", "child-skill");
    symlinkSync(linkTarget, childLink);

    const out = review.pullDefault(m.world, makeCfg({ worlds: [m.world, child] }));

    expect(out.removed).toEqual([]);
    expect(readlinkSync(childLink)).toBe(linkTarget);
    expect(out.problems).toEqual([]);
  });

  test("an owner configured in another letter case still owns its links", () => {
    const m = machines();
    const variant = join(dirname(m.follower), "FOLLOWER");
    if (!existsSync(variant)) return;
    const stray = strayLink(m);
    const world = makeWorld({ target: variant });

    const out = review.pullDefault(world, makeCfg({ worlds: [world] }));

    expect(out.removed).toEqual([stray]);
  });

  test("an unresolvable other target blocks readiness; once repaired the next pull removes the stale link and records it", () => {
    const m = machines();
    const stray = strayLink(m);
    symlinkSync(join(env.tmp, "nowhere"), join(env.tmp, "dangling"));
    const childTarget = join(env.tmp, "dangling", "nested-target");
    const child = makeWorld({ name: "child", target: childTarget, repos: [join(env.tmp, "child-repo")] });
    const cfg = makeCfg({ worlds: [m.world, child] });
    const reason = `cannot tell where the target ${childTarget} leads (${join(realpathSync(env.tmp), "dangling")} is a dangling symlink); ownership unknown`;

    const first = review.pullDefault(m.world, cfg);

    expect(first.removed).toEqual([]);
    expect(lstatSync(stray).isSymbolicLink()).toBe(true);
    expect(first.kept.map((k) => [k.link, k.reason])).toEqual([[stray, reason]]);
    expect(first.problems).toEqual([`${stray}: ${reason}`]);
    expect(first.ready_error).toBeNull();
    expect(git.readReadyTip(m.follower)).toBeNull();
    expect(git.readOriginHead(m.follower)).toBeNull();

    // The child's target now leads somewhere, outside the follower.
    mkdirSync(join(env.tmp, "nowhere"));
    const second = review.pullDefault(m.world, cfg);

    expect(second.removed).toEqual([stray]);
    expect(second.problems).toEqual([]);
    expect(git.readReadyTip(m.follower)).toBe(head(m.follower));
    expect(git.readOriginHead(m.follower)).toBe("main");
  });
});
