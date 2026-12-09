// skill-patch: a proposed diff to a skill sil did not write. Staged as a JSON
// record on a curriculum branch, shown to the pull-request tool as JSON or a
// plain diff, and accepted as a record only. Every hard rule is checked at
// stage time and again on show and accept.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseLedger, readProposalEvents } from "@sil/store";
import { git } from "@sil/curriculum";
import { ReviewError, targetRoot, type World } from "@sil/core";
import * as review from "../src/index.ts";
import { applyProblem, diffShapeProblem, MAX_SKILL_PATCH_DIFF_BYTES, targetPathProblem, unifiedDiff } from "../src/skill-patch.ts";
import { ledgerRel } from "../src/snapshot.ts";
import { cleanupEnv, commitFile, initTarget, makeCfg, makeWorld, silEnv, type TestEnv } from "../../curriculum/test/fixtures.ts";

const TARGET = "skills/qa-bounce/SKILL.md";
const BASE = "---\nname: qa-bounce\n---\n\n# QA bounce\n\nStep one.\nStep two.\nStep three.\n";
const REVISED = "---\nname: qa-bounce\n---\n\n# QA bounce\n\nStep one.\nStep two, after checking the ticket.\nStep three.\n";

let env: TestEnv;
let brain: string;
let mirror: string;
let links: string;
let world: World;

beforeEach(() => {
  env = silEnv();
  brain = join(env.tmp, "synergy-brain");
  mirror = join(env.tmp, "skills-live");
  links = join(env.tmp, "links");
  mkdirSync(links, { recursive: true });
  git.ensureRepo(brain);
  commitFile(brain, TARGET, BASE);
  commitFile(brain, "skills/other/SKILL.md", "# other\n");
  commitFile(brain, "README.md", "outside the root\n");
  mkdirSync(join(mirror, "qa-bounce"), { recursive: true });
  writeFileSync(join(mirror, "qa-bounce", "SKILL.md"), BASE);
  world = makeWorld({
    patch_repo: { path: brain, label: "synergy-brain", root: "skills/" },
    skills_link_dir: links,
    skill_inventory_dirs: [mirror],
  } as Partial<World>);
  initTarget(world);
});
afterEach(() => cleanupEnv(env));

const cfg = () => makeCfg({ worlds: [world] });
const stage = (revised = REVISED, extra: Partial<review.StageSkillPatchOptions> = {}) =>
  review.stageSkillPatch(world, cfg(), { target: TARGET, revised, rationale: "two bad votes: step two skips the ticket", ...extra });
const head = (repo: string) => git.git(repo, ["rev-parse", "HEAD"]);

/** Rewrite the staged record on its branch, as anyone with push access could. */
function tamper(pattern: string, edit: (rec: Record<string, any>) => void): void {
  const repo = targetRoot(world);
  const branch = `curriculum/default/${pattern}`;
  const rel = `skill-patches/${pattern}.json`;
  const rec = JSON.parse(git.show(repo, branch, rel).text);
  edit(rec);
  const wt = join(env.tmp, "tamper");
  git.git(repo, ["worktree", "add", "-q", wt, branch]);
  try {
    writeFileSync(join(wt, rel), JSON.stringify(rec, null, 2) + "\n");
    git.git(wt, ["commit", "-q", "-am", "tamper"]);
  } finally {
    git.git(repo, ["worktree", "remove", "--force", wt]);
  }
}

describe("skill-patch round trip", () => {
  test("stage, show JSON, show diff, accept records without touching the link dir or the patch repo", () => {
    const brainHead = head(brain);
    const staged = stage();
    expect(staged.pattern).toBe("patch-qa-bounce");
    expect(staged.mirrors).toEqual([join(mirror, "qa-bounce", "SKILL.md")]);

    const view = review.skillPatchView(world, cfg(), staged.pattern);
    expect(view.type).toBe("skill-patch");
    expect(view.pattern).toBe("patch-qa-bounce");
    expect(view.reviewed_state).toMatch(/^[0-9a-f]{64}$/);
    expect(view.patch.repo).toBe("synergy-brain");
    expect(view.patch.target_path).toBe(TARGET);
    expect(view.patch.base_commit).toBe(brainHead);
    expect(view.patch.base_blob).toBe(git.git(brain, ["rev-parse", `HEAD:${TARGET}`]));
    expect(view.rationale).toContain("two bad votes");
    expect(Array.isArray(view.evidence)).toBe(true);
    expect(view.patch.diff.startsWith(`diff --git a/${TARGET} b/${TARGET}\n`)).toBe(true);
    expect(view.patch.diff).toContain("+Step two, after checking the ticket.");

    // The reviewed_state is the one accept checks, the same as detail's.
    expect(review.detail(world, cfg(), staged.pattern).reviewed_state).toBe(view.reviewed_state);
    expect(review.diff(world, cfg(), staged.pattern).diff).toBe(view.patch.diff);

    // The diff applies to the base and gives the revised file.
    expect(applyProblem(TARGET, BASE, view.patch.diff, REVISED)).toBeNull();

    const listed = review.queue(world, cfg()).find((r) => r.pattern === staged.pattern);
    expect(listed?.patch_target).toBe(`synergy-brain:${TARGET}`);

    const res = review.accept(world, cfg(), staged.pattern, view.reviewed_state);
    expect(res.status).toBe("promoted");

    const repo = targetRoot(world);
    const ledger = parseLedger(git.show(repo, git.defaultBranch(repo), ledgerRel(world)).text);
    expect(ledger.entries[staged.pattern]?.status).toBe("promoted");
    expect(ledger.entries[staged.pattern]?.artifact_type).toBe("skill-patch");
    expect(readdirSync(links)).toEqual([]);
    expect(head(brain)).toBe(brainHead);
    expect(git.git(brain, ["status", "--porcelain"])).toBe("");
    expect(readProposalEvents().events.filter((e) => e.pattern === staged.pattern).map((e) => e.event)).toEqual(["staged", "accepted"]);
  });

  test("accept in pr mode neither links nor calls gh or push", () => {
    world = { ...world, remote: "pr" };
    const staged = stage();
    const calls: string[] = [];
    review.setRemoteOps({
      hasGh: () => true,
      gh: (_r, args) => (calls.push(`gh ${args.join(" ")}`), ""),
      push: (_r, args) => void calls.push(`push ${args.join(" ")}`),
      lsRemote: () => (calls.push("ls-remote"), ""),
      fetch: () => void calls.push("fetch"),
    });
    try {
      const res = review.accept(world, cfg(), staged.pattern, review.skillPatchView(world, cfg(), staged.pattern).reviewed_state);
      expect(res.status).toBe("promoted");
      expect(res.link).toBeNull();
      expect(res.link_error).toBeUndefined();
      expect(res.remote_error).toBeUndefined();
      expect(calls).toEqual([]);
    } finally {
      review.setRemoteOps(null);
    }
  });

  test("rehome and retire refuse a skill-patch", () => {
    const staged = stage();
    review.accept(world, cfg(), staged.pattern, review.skillPatchView(world, cfg(), staged.pattern).reviewed_state);
    expect(() => review.retire(world, cfg(), staged.pattern)).toThrow("is a skill-patch");
    expect(() => review.rehome(world, cfg(), staged.pattern, "skill")).toThrow("is a skill-patch");
    expect(() => review.rehome(world, cfg(), staged.pattern, "skill-patch")).toThrow("never by re-homing");
  });

  test("reject works as for other types", () => {
    const staged = stage();
    review.reject(world, cfg(), staged.pattern);
    expect(review.queue(world, cfg()).some((r) => r.pattern === staged.pattern)).toBe(false);
  });
});

describe("rule 1: target path", () => {
  test.each([
    ["skills/../README.md", "contains .."],
    ["/etc/passwd", "is absolute"],
    ["README.md", "outside the patch root"],
    ["skills/./qa-bounce/SKILL.md", "not normalized"],
    ["skills//qa-bounce/SKILL.md", "not normalized"],
    ["skills/qa bounce/SKILL.md", "characters outside"],
  ])("refuses %s", (target, why) => {
    expect(targetPathProblem(world, target)).toContain(why);
    expect(() => stage(REVISED, { target, pattern: "patch-x" })).toThrow(why);
  });

  test("refuses a file that does not exist at base", () => {
    expect(() => stage(REVISED, { target: "skills/qa-bounce/NEW.md" })).toThrow("a new file is not a skill-patch");
  });

  test("refuses when the world has no patch_repo", () => {
    world = makeWorld({ skills_link_dir: links } as Partial<World>);
    expect(() => stage()).toThrow("skill-patch is off");
  });
});

describe("rule 2: one in-place text edit", () => {
  const good = () => unifiedDiff(TARGET, BASE, REVISED);

  test("the computed diff passes", () => {
    expect(diffShapeProblem(TARGET, good())).toBeNull();
    expect(applyProblem(TARGET, BASE, good())).toBeNull();
  });

  test("refuses a multi-file diff", () => {
    const second = unifiedDiff("skills/other/SKILL.md", "# other\n", "# other two\n");
    expect(diffShapeProblem(TARGET, good() + second)).toContain("outside a hunk");
    expect(applyProblem(TARGET, BASE, good() + second)).toContain("touches 2 files");
  });

  test("refuses a rename", () => {
    const d = `diff --git a/${TARGET} b/${TARGET}\nsimilarity index 90%\nrename from ${TARGET}\nrename to skills/qa-bounce/RENAMED.md\n`;
    expect(diffShapeProblem(TARGET, d)).toContain("renames");
    const other = good().replaceAll(`b/${TARGET}`, "b/skills/qa-bounce/RENAMED.md");
    expect(diffShapeProblem(TARGET, other)).toContain("header must be exactly");
  });

  test("refuses a mode change", () => {
    const d = good().replace(/^index ([0-9a-f]+)\.\.([0-9a-f]+) 100644$/m, "old mode 100644\nnew mode 100755\nindex $1..$2");
    expect(d).toContain("new mode 100755");
    expect(diffShapeProblem(TARGET, d)).toContain("file mode");
  });

  test("refuses a binary hunk and a /dev/null side", () => {
    expect(diffShapeProblem(TARGET, `diff --git a/${TARGET} b/${TARGET}\nindex 1..2 100644\nBinary files a/${TARGET} and b/${TARGET} differ\n`)).toContain("binary");
    expect(diffShapeProblem(TARGET, good().replace(`--- a/${TARGET}`, "--- /dev/null"))).toContain("/dev/null");
  });

  test("refuses a diff that does not apply to the base", () => {
    expect(applyProblem(TARGET, BASE.replace("Step two.", "Step 2."), good())).toContain("does not apply cleanly");
  });

  test("show and accept refuse a tampered multi-file, rename or mode-change record", () => {
    const staged = stage();
    const second = unifiedDiff("skills/other/SKILL.md", "# other\n", "# other two\n");
    tamper(staged.pattern, (rec) => {
      rec.patch.diff += second;
    });
    expect(() => review.skillPatchView(world, cfg(), staged.pattern)).toThrow(ReviewError);
    expect(() => review.diff(world, cfg(), staged.pattern)).toThrow(ReviewError);
    const state = review.detail(world, cfg(), staged.pattern).reviewed_state;
    expect(review.detail(world, cfg(), staged.pattern).accept_blocked).toBeTruthy();
    expect(() => review.accept(world, cfg(), staged.pattern, state)).toThrow(ReviewError);
  });
});

describe("rule 3: stale base and reviewed_state", () => {
  test("refuses a record whose base_blob no longer matches base_commit", () => {
    const staged = stage();
    tamper(staged.pattern, (rec) => {
      rec.patch.base_blob = "0".repeat(40);
    });
    expect(() => review.skillPatchView(world, cfg(), staged.pattern)).toThrow("stale base_blob");
  });

  test("reviewed_state changes with the diff and with base_blob, so a restaged patch is not accepted on the old state", () => {
    const first = stage();
    const before = review.skillPatchView(world, cfg(), first.pattern).reviewed_state;

    tamper(first.pattern, (rec) => {
      rec.patch.base_blob = "1".repeat(40);
    });
    const afterBlob = review.detail(world, cfg(), first.pattern).reviewed_state;
    expect(afterBlob).not.toBe(before);

    tamper(first.pattern, (rec) => {
      rec.patch.diff = rec.patch.diff.replace("after checking the ticket", "after reading the ticket");
    });
    const afterDiff = review.detail(world, cfg(), first.pattern).reviewed_state;
    expect(afterDiff).not.toBe(afterBlob);
    expect(afterDiff).not.toBe(before);

    review.reject(world, cfg(), first.pattern);
    // Restage against a moved base with a different revision.
    commitFile(brain, TARGET, BASE + "Step four.\n");
    writeFileSync(join(mirror, "qa-bounce", "SKILL.md"), BASE + "Step four.\n");
    const second = stage(REVISED + "Step four, checked.\n");
    expect(second.pattern).toBe(first.pattern);
    const after = review.skillPatchView(world, cfg(), second.pattern).reviewed_state;
    expect(after).not.toBe(before);
    expect(() => review.accept(world, cfg(), second.pattern, before)).toThrow(ReviewError);
    expect(review.accept(world, cfg(), second.pattern, after).status).toBe("promoted");
  });

  test("refuses to stage over a stale host mirror", () => {
    writeFileSync(join(mirror, "qa-bounce", "SKILL.md"), BASE + "local drift\n");
    expect(() => stage()).toThrow("stale mirror");
  });

  test("refuses an unchanged file and a missing rationale", () => {
    expect(() => stage(BASE)).toThrow("identical");
    expect(() => stage(REVISED, { rationale: "  " })).toThrow("rationale");
  });
});

describe("diff size cap and final newline", () => {
  // Enough added lines to push the diff just over the cap.
  const big = (): string => {
    const line = (n: number): string => `Extra line ${String(n).padStart(5, "0")} padded to make the diff large enough to cross the cap.\n`;
    // Start a few lines short of the cap, then add one at a time, so only a
    // handful of git diff calls run.
    let n = Math.floor(MAX_SKILL_PATCH_DIFF_BYTES / (line(0).length + 1)) - 8;
    let extra = Array.from({ length: n }, (_, i) => line(i)).join("");
    for (; Buffer.byteLength(unifiedDiff(TARGET, BASE, BASE + extra), "utf8") <= MAX_SKILL_PATCH_DIFF_BYTES; n++) {
      extra += line(n);
    }
    return BASE + extra;
  };

  test("refuses a diff over the cap at stage, naming the size and the cap", () => {
    const revised = big();
    const bytes = Buffer.byteLength(unifiedDiff(TARGET, BASE, revised), "utf8");
    expect(bytes).toBeGreaterThan(MAX_SKILL_PATCH_DIFF_BYTES);
    expect(bytes).toBeLessThan(MAX_SKILL_PATCH_DIFF_BYTES + 200);
    expect(() => stage(revised)).toThrow(`the diff is ${bytes} bytes; the cap is ${MAX_SKILL_PATCH_DIFF_BYTES}`);
  });

  test("show, diff and accept refuse a record tampered to an oversized but otherwise valid diff", () => {
    const staged = stage();
    const oversized = unifiedDiff(TARGET, BASE, big());
    tamper(staged.pattern, (rec) => {
      rec.patch.diff = oversized;
    });
    expect(() => review.skillPatchView(world, cfg(), staged.pattern)).toThrow("the cap is");
    expect(() => review.diff(world, cfg(), staged.pattern)).toThrow("the cap is");
    const d = review.detail(world, cfg(), staged.pattern);
    expect(d.accept_blocked).toContain("the cap is");
    expect(() => review.accept(world, cfg(), staged.pattern, d.reviewed_state)).toThrow("the cap is");
  });

  test("refuses a diff without its final newline", () => {
    const good = unifiedDiff(TARGET, BASE, REVISED);
    expect(good.endsWith("\n")).toBe(true);
    expect(diffShapeProblem(TARGET, good.slice(0, -1))).toBe("the diff does not end with a newline");
  });

  test("show, diff and accept refuse a record tampered to drop the final newline", () => {
    const staged = stage();
    tamper(staged.pattern, (rec) => {
      rec.patch.diff = rec.patch.diff.slice(0, -1);
    });
    expect(() => review.skillPatchView(world, cfg(), staged.pattern)).toThrow("does not end with a newline");
    expect(() => review.diff(world, cfg(), staged.pattern)).toThrow("does not end with a newline");
    const d = review.detail(world, cfg(), staged.pattern);
    expect(d.accept_blocked).toContain("does not end with a newline");
    expect(() => review.accept(world, cfg(), staged.pattern, d.reviewed_state)).toThrow("does not end with a newline");
  });
});

describe("the base branch a proposal is cut from", () => {
  /** main, a ready-candidate trunk one commit ahead, and the operator on a feature branch. */
  function branches(): { repo: string; trunk: string; feature: string } {
    const repo = targetRoot(world);
    git.git(repo, ["checkout", "-q", "-b", "trunk"]);
    git.git(repo, ["commit", "-q", "--allow-empty", "-m", "chore: trunk only"]);
    const trunk = head(repo);
    git.git(repo, ["checkout", "-q", "-b", "feature", "main"]);
    git.git(repo, ["commit", "-q", "--allow-empty", "-m", "chore: operator work"]);
    return { repo, trunk, feature: head(repo) };
  }
  const synced = () => {
    world = { ...world, remote: "push", sync: { enabled: true, machine_id: "desk", push_interval_minutes: 30, curator: true } } as World;
  };

  test("a synced curator stages from the ready default branch, not main or the checked-out branch", () => {
    synced();
    const { repo, trunk, feature } = branches();
    git.recordOriginHead(repo, "trunk");
    const staged = stage();
    expect(git.isAncestor(repo, trunk, `refs/heads/${staged.branch}`)).toBe(true);
    expect(git.isAncestor(repo, feature, `refs/heads/${staged.branch}`)).toBe(false);
  });

  test("a synced curator with no ready branch recorded refuses and stages nothing", () => {
    synced();
    const { repo } = branches();
    expect(() => stage()).toThrow(`origin's default branch is not recorded for world "default" yet`);
    expect(git.refExists(repo, "refs/heads/curriculum/default/patch-qa-bounce")).toBe(false);
  });

  test("a sync-off world stages from main while a feature branch is checked out", () => {
    const { repo, trunk, feature } = branches();
    const main = git.git(repo, ["rev-parse", "main"]);
    const staged = stage();
    expect(git.git(repo, ["rev-parse", `refs/heads/${staged.branch}~1`])).toBe(main);
    expect(git.isAncestor(repo, trunk, `refs/heads/${staged.branch}`)).toBe(false);
    expect(git.isAncestor(repo, feature, `refs/heads/${staged.branch}`)).toBe(false);
  });
});
