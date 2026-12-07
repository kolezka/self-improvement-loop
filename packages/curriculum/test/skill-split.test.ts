import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, readFileSync, readlinkSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type PlanAction, type PromotionEntry } from "@sil/core";
import { artifacts, branchName, git, run } from "@sil/curriculum";
import type { ChatFn } from "@sil/providers";
import { parseLedger, saveLedger, writeReflection } from "@sil/store";
import { accept, detail, reject, relink } from "../../review/src/index.ts";
import { cleanupEnv, commitFile, fakeGateRunner, initTarget, installFakeNudge, makeCfg, makeWorld, reflectionBody, silEnv, skillBody, type TestEnv, uninstallFakeNudge } from "./fixtures.ts";

const parent = "verify-callsites";
const search = "verify-callsites-search";
const graph = "verify-callsites-graph";
const parentBody = skillBody(parent);
const candidate = (name: string, description: string, body: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`;
const searchBody = candidate(search, "Use when tracing direct consumers of a changed symbol.", "Run `rg` over every call site of the changed symbol. Read each matched consumer and record whether the assertion reaches the caller before you say the change is safe.");
const graphBody = candidate(graph, "Use when checking omissions in a generated call graph.", "Read the graphify inventory against its extraction coverage. Before using the inventory, inspect entry points and configuration for an unguarded consumer the graph would omit.");
const ids = ["2026-09-01-split-1", "2026-09-02-split-2", "2026-09-03-split-3"];
let env: TestEnv;

beforeEach(() => { env = silEnv(); installFakeNudge(); });
afterEach(() => { uninstallFakeNudge(); cleanupEnv(env); });

function fixture() {
  const world = makeWorld({ llm: "cloud" });
  const repo = initTarget(world);
  const branch = branchName(world.name, parent);
  const path = `${world.layout.skills_dir}/${parent}/SKILL.md`;
  const support = `${world.layout.skills_dir}/${parent}/reference.md`;
  const searchPath = `${world.layout.skills_dir}/${search}/SKILL.md`;
  const graphPath = `${world.layout.skills_dir}/${graph}/SKILL.md`;
  commitFile(repo, path, parentBody);
  commitFile(repo, support, "Keep these reference notes.\n");
  const prior: PromotionEntry = {
    pattern: parent, status: "promoted", artifact_type: "skill", served_by: { type: "skill", path },
    promoted_at_count: 1, rejected_at_count: 0, promoted_at: "2026-09-01T00:00:00Z", revised_at: "2026-09-02T00:00:00Z", revisions: 2,
    last_updated: "2026-09-02T00:00:00Z", commit: git.git(repo, ["rev-parse", "--short", "HEAD"]), feedback: null,
  };
  saveLedger(join(repo, world.layout.ledger), { version: 1, entries: { [parent]: prior } });
  git.git(repo, ["add", "--", world.layout.ledger]);
  git.git(repo, ["commit", "-qm", "seed promoted skill"]);
  expect(relink(world, parent, "skill")).not.toBeNull();
  for (const [index, id] of ids.entries()) {
    const day = id.slice(0, 10);
    writeReflection(world.name, { id, created: day, session_id: `session-${index}` }, reflectionBody(parent, day));
  }
  const actions: PlanAction[] = [{ pattern: parent, count: 3, watermark: 1, action: "escalate", sources: ids, reason: "still recurring after two revisions", feedback: null }];
  const cfg = makeCfg({ auto_merge: true });
  const chat: ChatFn = async (role, messages) => {
    if (role === "drafter") return JSON.stringify({ split: [{ suffix: "search", artifact: searchBody }, { suffix: "graph", artifact: graphBody }] });
    if (!messages.at(-1)!.content.includes("Retrospective coverage")) return JSON.stringify({ verdict: "yes", reason: "grounded" });
    return JSON.stringify({ coverage: [{ parent: true, children: [search, graph] }, { parent: true, children: [] }, { parent: false, children: [graph] }] });
  };
  const stage = (provider = chat) => run(world, cfg, { apply: true, actions, chat: provider, gateRunner: fakeGateRunner });
  return { world, repo, branch, path, support, searchPath, graphPath, prior, base: git.git(repo, ["rev-parse", "main"]), cfg, stage };
}

test("stages a promoted skill split with frozen evidence without changing live skills", async () => {
  const f = fixture();
  const report = await f.stage();
  expect(report.staged).toEqual([parent]);
  expect(report.gated_out).toEqual({});
  expect(report.merged).toEqual([]);
  expect(report.escalations[0]?.proposal).toEqual({ pattern: parent, branch: f.branch, kind: "split" });
  expect(git.git(f.repo, ["rev-parse", "main"])).toBe(f.base);
  expect(git.show(f.repo, f.branch, f.path).found).toBe(false);
  expect(git.show(f.repo, f.branch, f.searchPath).text).toContain("tracing direct consumers");
  expect(git.show(f.repo, f.branch, f.graphPath).text).toContain("omissions in a generated call graph");
  expect(git.show(f.repo, f.branch, f.support).text).toBe("Keep these reference notes.\n");
  expect(artifacts.isLinked(f.world, "skill", parent)).toBe(true);
  expect(artifacts.isLinked(f.world, "skill", search)).toBe(false);
  const preview = detail(f.world, f.cfg, parent);
  expect(preview.accept_blocked).toBeNull();
  expect(preview.body).toContain(f.support);
  expect(preview.body).toContain(searchBody.trim());
  expect(preview.body).toContain(graphBody.trim());
  expect(preview.proposal_evaluation).toMatchObject({ kind: "split", parent, children: [search, graph], overlaps: [ids[0]], misses: [ids[1]], recurring_sessions: 2 });
  expect(preview.proposal_evaluation?.examples.map(({ id }) => id)).toEqual(ids);
});

test("accepting one reviewed skill split promotes and links both children while preserving parent history and support files", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  const preview = detail(f.world, f.cfg, parent);
  const result = accept(f.world, f.cfg, parent, preview.reviewed_state);
  expect(result).toMatchObject({ merged: true, status: "retired", branch_deleted: true });
  expect(result.link_error).toBeUndefined();
  const live = parseLedger(git.show(f.repo, "main", f.world.layout.ledger).text).entries;
  expect(live[parent]).toMatchObject({ status: "retired", served_by: null, promoted_at: f.prior.promoted_at, revised_at: f.prior.revised_at, revisions: 2 });
  expect(live[search]).toMatchObject({ status: "promoted", served_by: { type: "skill", path: f.searchPath } });
  expect(live[graph]).toMatchObject({ status: "promoted", served_by: { type: "skill", path: f.graphPath } });
  expect(live[parent]?.split_accepted_at).toEqual(expect.any(String));
  expect(live[search]?.promoted_at).toBe(live[parent]?.split_accepted_at);
  expect(live[graph]?.promoted_at).toBe(live[parent]?.split_accepted_at);
  expect(live[parent]?.proposal_evaluation?.children).toEqual([search, graph]);
  expect(artifacts.isLinked(f.world, "skill", search)).toBe(true);
  expect(artifacts.isLinked(f.world, "skill", graph)).toBe(true);
  expect(artifacts.isLinked(f.world, "skill", parent)).toBe(false);
  expect(readFileSync(join(f.repo, f.support), "utf8")).toBe("Keep these reference notes.\n");
});

test("rejecting one skill split discards both children without relinking or redrafting the same evidence", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  reject(f.world, f.cfg, parent);
  expect(git.refExists(f.repo, `refs/heads/${f.branch}`)).toBe(false);
  const live = parseLedger(git.show(f.repo, "main", f.world.layout.ledger).text).entries;
  expect(Object.keys(live)).toEqual([parent]);
  expect(live[parent]).toMatchObject({ status: "promoted", revised_at: f.prior.revised_at, revisions: 2 });
  expect(artifacts.isLinked(f.world, "skill", parent)).toBe(true);
  expect((await f.stage(async () => { throw new Error("unexpected duplicate draft"); })).gated_out[parent]).not.toContain("unexpected duplicate draft");
  expect(git.refExists(f.repo, `refs/heads/${f.branch}`)).toBe(false);
});

test("stale skill review cannot publish either child", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  const preview = detail(f.world, f.cfg, parent);
  commitFile(f.repo, "unrelated.txt", "new base\n");
  expect(() => accept(f.world, f.cfg, parent, preview.reviewed_state)).toThrow("reviewed state changed");
  expect(git.show(f.repo, "main", f.searchPath).found).toBe(false);
  expect(git.show(f.repo, "main", f.graphPath).found).toBe(false);
  expect(artifacts.isLinked(f.world, "skill", parent)).toBe(true);
});

test("a skill link claimed after preview blocks publishing either child and preserves the user's skill", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  const preview = detail(f.world, f.cfg, parent);
  expect(preview.accept_blocked).toBeNull();
  const userPath = join(artifacts.linkInfo(f.world, "skill", graph)!.link, "SKILL.md");
  mkdirSync(dirname(userPath), { recursive: true });
  writeFileSync(userPath, "unrelated skill\n");
  expect(() => accept(f.world, f.cfg, parent, preview.reviewed_state)).toThrow("split child skill link already exists");
  expect(git.git(f.repo, ["rev-parse", "main"])).toBe(f.base);
  expect(readFileSync(userPath, "utf8")).toBe("unrelated skill\n");
  expect(artifacts.isLinked(f.world, "skill", parent)).toBe(true);
  expect(artifacts.isLinked(f.world, "skill", search)).toBe(false);
});

test("an existing child skill directory with only support files blocks staging", async () => {
  const f = fixture();
  const reserved = `${dirname(f.graphPath)}/support.md`;
  commitFile(f.repo, reserved, "unrelated reference\n");
  const report = await f.stage();
  expect(report.staged).toEqual([]);
  expect(report.gated_out[parent]).toContain("split child skill directory already exists");
  expect(git.refExists(f.repo, `refs/heads/${f.branch}`)).toBe(false);
  expect(git.show(f.repo, "main", reserved).text).toBe("unrelated reference\n");
});

test("a foreign parent skill symlink blocks staging without replacing it", async () => {
  const f = fixture();
  const { link } = artifacts.linkInfo(f.world, "skill", parent)!;
  const other = join(env.root, "another-skill");
  mkdirSync(other);
  writeFileSync(join(other, "SKILL.md"), "another skill\n");
  unlinkSync(link);
  symlinkSync(other, link);
  const report = await f.stage();
  expect(report.gated_out[parent]).toContain("split parent skill link is not managed by this world");
  expect(report.staged).toEqual([]);
  expect(readlinkSync(link)).toBe(other);
  expect(readFileSync(join(link, "SKILL.md"), "utf8")).toBe("another skill\n");
});

test("a symlinked parent SKILL.md is not treated as a managed regular skill", async () => {
  const f = fixture();
  unlinkSync(join(f.repo, f.path));
  symlinkSync("reference.md", join(f.repo, f.path));
  git.git(f.repo, ["add", "--", f.path]);
  git.git(f.repo, ["commit", "-qm", "replace parent with symlink"]);
  let modelCalls = 0;
  const report = await f.stage(async () => {
    modelCalls++;
    throw new Error("must not send a symlink target to the model");
  });
  expect(report.staged).toEqual([]);
  expect(report.gated_out[parent]).toContain("split parent is not a regular managed SKILL.md");
  expect(modelCalls).toBe(0);
  expect(readlinkSync(join(f.repo, f.path))).toBe("reference.md");
});

test("a split branch that deletes parent support files is blocked even with a fresh review digest", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  git.withScratchWorktree(f.repo, f.branch, "main", (tree) => {
    git.git(tree, ["rm", "--", f.support]);
    git.git(tree, ["commit", "-qm", "remove parent support file"]);
  });
  const preview = detail(f.world, f.cfg, parent);
  expect(preview.accept_blocked).toContain("support files must remain untouched");
  expect(() => accept(f.world, f.cfg, parent, preview.reviewed_state)).toThrow("support files must remain untouched");
  expect(git.git(f.repo, ["rev-parse", "main"])).toBe(f.base);
  expect(readFileSync(join(f.repo, f.support), "utf8")).toBe("Keep these reference notes.\n");
});

test("a support symlink that would be stranded by removing SKILL.md blocks staging", async () => {
  const f = fixture();
  const alias = `${dirname(f.path)}/body-reference.md`;
  symlinkSync("SKILL.md", join(f.repo, alias));
  git.git(f.repo, ["add", "--", alias]);
  git.git(f.repo, ["commit", "-qm", "add reference symlink"]);
  const report = await f.stage();
  expect(report.gated_out[parent]).toContain("split cannot safely preserve parent support path");
  expect(report.staged).toEqual([]);
  expect(readFileSync(join(f.repo, alias), "utf8")).toBe(parentBody);
});

test("another proposal reserving a child name after staging blocks the entire split", async () => {
  const f = fixture();
  expect((await f.stage()).staged).toEqual([parent]);
  const preview = detail(f.world, f.cfg, parent);
  expect(preview.accept_blocked).toBeNull();
  git.git(f.repo, ["branch", branchName(f.world.name, graph), "main"]);
  expect(() => accept(f.world, f.cfg, parent, preview.reviewed_state)).toThrow("split child already has a proposal");
  expect(git.git(f.repo, ["rev-parse", "main"])).toBe(f.base);
});

test("renaming the same skill twice does not qualify as a split", async () => {
  const f = fixture();
  const provider: ChatFn = async (role) => {
    if (role === "drafter") return JSON.stringify({ split: [
      { suffix: "search", artifact: searchBody },
      { suffix: "graph", artifact: searchBody.replace(`name: ${search}`, `name: ${graph}`) },
    ] });
    return JSON.stringify({ verdict: "yes", reason: "grounded", coverage: ids.map(() => ({ parent: true, children: [search, graph] })) });
  };
  const report = await f.stage(provider);
  expect(report.staged).toEqual([]);
  expect(report.gated_out[parent]).toContain("split skills must have distinct triggers and bodies");
});
