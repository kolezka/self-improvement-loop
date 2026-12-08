// Multi-machine sync end to end through the real modules: three machines (one
// curator, two followers), each with its own config, state, data and Claude
// config dir and its own clone, share one bare origin. Every machine records one
// reflection of a pattern and one use of its skill; only the three together
// reach the promotion threshold. The curator's worker pass stages it, the human
// accepts, origin gets the commit, and a follower's next pass pulls and links it.
//
// Driven in process, switching machines by env (closeState first), the way
// apps/cli/test/sync.test.ts does: the worker's curriculum takes no chat
// option, so the model is stubbed at the provider's spawn seam, which only
// reaches this process.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, LlmConfig, loadConfig, paths, saveConfig, saveLlm, type World, worldNamed, worldSkillsLinkDir } from "@sil/core";
import { branchName, git, plan } from "@sil/curriculum";
import { appendUsage, scorecards } from "@sil/feedback";
import { spawnSyncImpl, type SpawnSyncFn } from "@sil/providers";
import * as review from "@sil/review";
import { closeState } from "@sil/statedb";
import { loadLedger, writeReflection } from "@sil/store";
import * as worker from "@sil/worker";
import { run } from "../apps/cli/src/main.ts";

const W = "default";
const P = "verify-callsites";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM", "GIT_SSH_COMMAND"];
const MACHINE_DIRS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"] as const;

interface Machine {
  id: string;
  root: string;
  target: string;
}

let tmp: string;
let origin: string;
const saved: Record<string, string | undefined> = {};
const originalSpawn = spawnSyncImpl.run;
/** Model roles the stubbed `claude -p` answered, in order. */
let modelCalls: string[] = [];

const SKILL_TEXT = `---
name: ${P}
description: Use when a symbol changes and the change must be called safe. Enumerate every callsite and consumer before concluding.
---

Before calling a change safe, enumerate every callsite of the changed symbol with
ripgrep and confirm each consumer carries the guard. One consumer without the
guard is the whole bug, so do not generalise from the obvious callsite.
`;

/** The model behind the claude-cli endpoint, told apart by the model name each role is mapped to. */
const fakeClaude: SpawnSyncFn = (cmd) => {
  const ok = (text: string) => ({ success: true, exitCode: 0, stdout: Buffer.from(text), stderr: Buffer.from("") });
  if (!cmd.includes("-p")) return ok("fake claude 1.0.0");
  const model = cmd[cmd.indexOf("--model") + 1];
  modelCalls.push(String(model));
  if (model === "fake-judge") return ok(JSON.stringify({ result: JSON.stringify({ verdict: "yes", reason: "grounded and operational" }) }));
  if (model === "fake-drafter") {
    return ok(JSON.stringify({
      result: JSON.stringify({
        artifact: SKILL_TEXT,
        trigger_event: "none",
        gate: null,
        needs_own_context: false,
        context_evidence: null,
        capability_evidence: "enumerate every callsite of the changed symbol with ripgrep and confirm each consumer carries the guard",
      }),
    }));
  }
  throw new Error(`unexpected model ${String(model)}`);
};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-sync-e2e-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  for (const k of MACHINE_DIRS) process.env[k] = join(tmp, "no-machine", k.toLowerCase());
  delete process.env["CLAUDE_PLUGIN_ROOT"];
  delete process.env["GIT_SSH_COMMAND"];
  const gitconfig = join(tmp, "gitconfig");
  writeFileSync(gitconfig, "[user]\n\tname = sync e2e\n\temail = sync-e2e@sil.invalid\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n");
  process.env["GIT_CONFIG_GLOBAL"] = gitconfig;
  writeFileSync(join(tmp, "gitconfig-system"), "");
  process.env["GIT_CONFIG_SYSTEM"] = join(tmp, "gitconfig-system");
  origin = join(tmp, "origin.git");
  mkdirSync(origin);
  git.git(origin, ["init", "-q", "--bare", "-b", "main"]);
  modelCalls = [];
  spawnSyncImpl.run = fakeClaude;
});

afterEach(() => {
  spawnSyncImpl.run = originalSpawn;
  try {
    closeState();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

function use(m: Machine): void {
  closeState();
  for (const k of MACHINE_DIRS) process.env[k] = join(m.root, k.toLowerCase());
}

/** A machine whose world targets `target`, with the claude-cli endpoint stubbed above. */
function machine(id: string): Machine {
  const root = join(tmp, id);
  mkdirSync(root, { recursive: true });
  const m = { id, root, target: join(root, "target") };
  use(m);
  const cfg = Config.parse({ worlds: [{ name: W, target: m.target, remote: "push", llm: "cloud" }], promotion: { threshold: 3 } });
  // The SessionStart hook would start a detached worker that races this one.
  cfg.worker.auto_kick = false;
  saveConfig(cfg);
  saveLlm(LlmConfig.parse({
    endpoints: [{ name: "cli", kind: "claude-cli", models: { critic: "fake-critic", drafter: "fake-drafter", judge: "fake-judge" } }],
    active: "cli",
  }));
  return m;
}

interface Ran {
  code: number;
  out: string;
  err: string;
}

async function sil(args: string[]): Promise<Ran> {
  const out: string[] = [];
  const err: string[] = [];
  const log = console.log;
  const error = console.error;
  const write = process.stderr.write.bind(process.stderr);
  console.log = (...a: unknown[]) => void out.push(a.join(" "));
  console.error = (...a: unknown[]) => void err.push(a.join(" "));
  process.stderr.write = ((chunk: string | Uint8Array) => {
    err.push(chunk.toString());
    return true;
  }) as typeof process.stderr.write;
  try {
    const code = await run(args);
    return { code, out: out.join("\n"), err: err.join("\n") };
  } finally {
    console.log = log;
    console.error = error;
    process.stderr.write = write;
  }
}

async function enable(m: Machine, curator: boolean): Promise<void> {
  use(m);
  const r = await sil(["sync", "enable", "--world", W, "--machine-id", m.id, ...(curator ? ["--curator"] : [])]);
  expect(r).toMatchObject({ code: 0, err: "" });
}

const world = (): World => worldNamed(loadConfig(), W);

const daysAgo = (n: number): Date => new Date(Date.now() - n * 86_400_000);

/** This machine's own session: one reflection of P and one use of its skill. */
function recordSession(m: Machine, day: number): string {
  use(m);
  const sid = `${m.id}-session-1`;
  const created = daysAgo(day).toISOString().slice(0, 10);
  writeReflection(W, { id: `${created}-${P}-${m.id}`, created, session_id: sid }, reflectionBody(created, m.id));
  appendUsage({ ts: new Date(Date.now() - 3_600_000).toISOString(), session_id: sid, world: W, kind: "skill", ref: `skill:${P}`, detail: {} });
  return sid;
}

const reflectionBody = (day: string, where: string): string =>
  `Last updated: ${day}\n\nPattern: ${P}\n\n` +
  `## What worked\nEnumerating every consumer of the symbol with ripgrep before editing (on ${where}).\n` +
  "## What failed & why\nOne consumer lacked the guard and the obvious callsite hid it.\n" +
  "## Reusable lesson\nBefore calling a change safe, enumerate every callsite of the changed symbol with ripgrep and confirm each consumer carries the guard.\n" +
  "## Verification\nRan: rg -n symbol src/ -> exit 0, 7 callsites listed\n" +
  "## Not verified\nnone, checked scope: src/\n";

/** Lets the next pass run curriculum, as if the interval had passed since the last one. */
function curriculumDueAgain(): void {
  const marker = join(paths.stateDir(), `last-curriculum-${W}`);
  expect(existsSync(marker)).toBe(true);
  const earlier = daysAgo(1);
  utimesSync(marker, earlier, earlier);
}

const originMain = (rel: string): string => git.git(origin, ["show", `main:${rel}`]);

describe("three machines, one loop", () => {
  test("only the combined evidence stages the pattern; accept publishes and a follower pulls and links it", async () => {
    // First machine: the existing target gets origin and pushes its default branch.
    const desk = machine("desk");
    git.ensureRepo(desk.target);
    writeFileSync(join(desk.target, "RULES.md"), "# rules\n");
    git.git(desk.target, ["add", "RULES.md"]);
    git.git(desk.target, ["commit", "-q", "-m", "seed"]);
    git.git(desk.target, ["remote", "add", "origin", origin]);
    git.git(desk.target, ["push", "-q", "-u", "origin", "main"]);
    await enable(desk, true);

    // Later machines clone the target and enable without --curator.
    const followers: Machine[] = [];
    for (const id of ["laptop", "tablet"]) {
      const m = machine(id);
      git.git(m.root, ["clone", "-q", origin, m.target]);
      await enable(m, false);
      followers.push(m);
    }
    const [laptop, tablet] = followers as [Machine, Machine];

    const sessions = [recordSession(desk, 3), recordSession(laptop, 2), recordSession(tablet, 1)];

    // The curator alone: its own evidence is one reflection, below the threshold.
    use(desk);
    const alone = await worker.runOnce(undefined, { reflect: false });
    expect(alone.sync?.[W]?.errors).toEqual({});
    const aloneReport = alone.curriculum[W] as { staged?: string[]; error?: string | null };
    expect(aloneReport.error).toBeNull();
    expect(aloneReport.staged).toEqual([]);
    expect(plan(world(), loadConfig()).actions.find((a) => a.pattern === P)?.count).toBe(1);
    expect(git.refExists(desk.target, `refs/heads/${branchName(W, P)}`)).toBe(false);
    expect(modelCalls).toEqual([]);

    // Each follower's pass exports and pushes its data, and never stages.
    for (const m of followers) {
      use(m);
      const pass = await worker.runOnce(undefined, { reflect: false });
      expect(pass.sync?.[W]?.errors).toEqual({});
      expect(pass.sync?.[W]?.done.push).toBe("pushed");
      expect(pass.curriculum).toEqual({});
    }
    expect(modelCalls).toEqual([]);

    // The curator's next pass fetches the peers and the three together stage P.
    use(desk);
    curriculumDueAgain();
    const combined = await worker.runOnce(undefined, { reflect: false });
    expect(combined.sync?.[W]?.errors).toEqual({});
    expect(combined.sync?.[W]?.done.fetch).toBe("ok");
    const report = combined.curriculum[W] as { staged?: string[]; error?: string | null };
    expect(report.error).toBeNull();
    expect(report.staged).toEqual([P]);
    expect(modelCalls).toContain("fake-drafter");
    expect(modelCalls).toContain("fake-judge");
    expect(git.refExists(desk.target, `refs/heads/${branchName(W, P)}`)).toBe(true);

    // The human accepts what they reviewed; accept merges and pushes to origin.
    const cfg = loadConfig();
    const shown = review.detail(world(), cfg, P);
    expect(shown.accept_blocked).toBeNull();
    const accepted = review.accept(world(), cfg, P, shown.reviewed_state);
    expect(accepted.merged).toBe(true);
    expect(git.git(origin, ["rev-parse", "main"])).toBe(git.head(desk.target));
    expect(originMain(`skills/${P}/SKILL.md`)).toContain(`name: ${P}`);
    expect(JSON.parse(originMain("promotions.json")).entries[P].status).toBe("promoted");

    // A follower's next pass fast-forwards to the accepted commit and links the skill.
    use(laptop);
    const link = join(worldSkillsLinkDir(world()), P);
    expect(existsSync(link)).toBe(false);
    expect(existsSync(join(laptop.target, "skills", P))).toBe(false);
    const pulled = await worker.runOnce(undefined, { reflect: false });
    expect(pulled.sync?.[W]?.errors).toEqual({});
    expect(pulled.sync?.[W]?.pull_outcome).toBe("ok");
    expect(pulled.sync?.[W]?.pull?.pulled).toBe(true);
    expect(git.head(laptop.target)).toBe(git.git(origin, ["rev-parse", "main"]));
    expect(loadLedger(join(laptop.target, "promotions.json")).entries[P]!.status).toBe("promoted");
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(realpathSync(link)).toBe(realpathSync(join(laptop.target, "skills", P)));

    // The curator's scorecard for P counts the uses and the reflected sessions of all three.
    use(desk);
    const card = scorecards(world(), loadConfig()).find((c) => c.ref === `skill:${P}`);
    expect(card?.uses_30d).toBe(sessions.length);
    expect(card?.rate_baseline).toMatchObject({ sessions: 3, hits: 3 });
  });
});
