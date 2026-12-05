// artifacts.external and artifacts.externalPreview through invoke(), against
// tmp-dir fixtures for both host kinds. HOME, CLAUDE_CONFIG_DIR and
// OPENCLAW_CONFIG_DIR all point into the tmp root, and each host kind gets a
// decoy of the other kind's dir so a read across the boundary shows up.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { paths } from "@sil/core";
import { appendRecord, closeState } from "@sil/statedb";
import { invoke } from "../src/index.ts";
import { EXTERNAL_ROW_CAP } from "../src/handlers/external.ts";

const ENV = ["HOME", "SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "OPENCLAW_CONFIG_DIR", "OPENCLAW_HOME", "OPENCLAW_WORKSPACE_DIR", "OPENCLAW_WORKSPACE"];
let root: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "sil-ops-external-")));
  for (const k of ENV) saved[k] = process.env[k];
  for (const k of ["OPENCLAW_HOME", "OPENCLAW_WORKSPACE_DIR", "OPENCLAW_WORKSPACE"]) delete process.env[k];
  process.env.HOME = join(root, "home");
  process.env.SIL_CONFIG_DIR = join(root, "config");
  process.env.SIL_STATE_DIR = join(root, "state");
  process.env.SIL_DATA_DIR = join(root, "data");
  process.env.CLAUDE_CONFIG_DIR = join(root, "claude");
  process.env.OPENCLAW_CONFIG_DIR = join(root, "openclaw");
  mkdirSync(join(root, "home"), { recursive: true });
});

afterEach(() => {
  closeState();
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  chmodSync(root, 0o700);
  rmSync(root, { recursive: true, force: true });
});

function write(rel: string, text: string): string {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text);
  return p;
}

function config(world: string[]): void {
  write("config/config.yaml", `worlds:\n${world.map((l) => `    ${l}`).join("\n").replace(/^    /, "  - ")}\n`);
}

function ledger(entries: Record<string, { artifact_type: string; status: string }>): void {
  const full = Object.fromEntries(Object.entries(entries).map(([pattern, e]) => [pattern, { pattern, ...e }]));
  write("target/promotions.json", JSON.stringify({ version: 1, entries: full }));
}

type Card = { uses_30d: number; helpful: number; misfired: number; human_good: number; human_bad: number; proposal: string; [k: string]: unknown };
type Row = {
  ref: string;
  artifact_type: string;
  name: string;
  source: string;
  path: string;
  uses_30d: number | null;
  served_by: string;
  status: string;
  reflections: number;
  scorecard: Card | null;
};
type List = { rows: Row[]; truncated: boolean };

const list = async (world: string) => (await invoke("artifacts.external", { world })) as List;

function claudeWorld(extra: string[] = []): void {
  config(["name: cc", `target: ${root}/target`, `claude_config_dir: ${root}/claude`, ...extra]);
}

function gatewayWorld(): void {
  config(["name: gw", `target: ${root}/target`, `skills_link_dir: ${root}/openclaw/sil-skills`, `skill_inventory_dirs: ["${root}/shared"]`]);
}

describe("artifacts.external on a Claude Code host", () => {
  function claudeFixture(): void {
    claudeWorld();
    write("claude/skills/mine/SKILL.md", "# mine");
    write("claude/skills/promoted-one/SKILL.md", "# sil owns this");
    write("claude/skills/no-skill-file/README.md", "not a skill");
    write("claude/agents/helper.md", "agent");
    write("claude/agents/notes.txt", "not an agent");
    write("claude/CLAUDE.md", "# global rules");
    write(
      "claude/settings.json",
      JSON.stringify({
        enabledPlugins: { "kit@market": true, "off@market": false },
        hooks: {
          Stop: [{ hooks: [{ type: "command", command: "echo done" }] }],
          PreToolUse: [
            { matcher: "Bash", hooks: [{ type: "command", command: "guard.sh" }] },
            { matcher: "*", hooks: [{ type: "command", command: "node /x/self-improvement-loop/dist/hook.js" }] },
          ],
        },
      }),
    );
    write(
      "claude/plugins/installed_plugins.json",
      JSON.stringify({
        version: 2,
        plugins: {
          "kit@market": [
            { installPath: `${root}/plugins/kit/1.0.0`, lastUpdated: "2026-01-01T00:00:00Z" },
            { installPath: `${root}/plugins/kit/2.0.0`, lastUpdated: "2026-06-01T00:00:00Z" },
          ],
          "off@market": [{ installPath: `${root}/plugins/off/1.0.0`, lastUpdated: "2026-06-01T00:00:00Z" }],
        },
      }),
    );
    write("plugins/kit/1.0.0/skills/old/SKILL.md", "old");
    write("plugins/kit/2.0.0/skills/fresh/SKILL.md", "fresh");
    write("plugins/kit/2.0.0/agents/reviewer.md", "reviewer");
    write("plugins/off/1.0.0/skills/disabled/SKILL.md", "disabled");
    // Decoy: a Claude Code world never reads OpenClaw's dirs.
    write("openclaw/workspace/skills/oc-only/SKILL.md", "gateway");
    write("openclaw/workspace/AGENTS.md", "gateway rules");
    ledger({ "promoted-one": { artifact_type: "skill", status: "promoted" } });
  }

  test("lists skills, agents, plugin artifacts, hooks and CLAUDE.md minus the ledger", async () => {
    claudeFixture();
    const { rows, truncated } = await list("cc");
    expect(truncated).toBe(false);
    const byRef = Object.fromEntries(rows.map((r) => [r.ref, r]));
    expect(Object.keys(byRef).sort()).toEqual(
      ["agent:helper", "agent:kit:reviewer", "hook:PreToolUse:Bash", "hook:Stop", "rules:CLAUDE.md", "skill:kit:fresh", "skill:mine"].sort(),
    );
    expect(byRef["skill:kit:fresh"]!.source).toBe("plugin:kit");
    expect(byRef["skill:mine"]!.source).toBe("claude:skills");
    expect(byRef["skill:mine"]!.path).toBe(join(root, "claude/skills/mine/SKILL.md"));
    expect(byRef["hook:Stop"]!.uses_30d).toBeNull();
    expect(byRef["rules:CLAUDE.md"]!.uses_30d).toBeNull();
    expect(byRef["skill:mine"]!.uses_30d).toBe(0);
    for (const r of rows) expect(r.path.startsWith(join(root, "openclaw"))).toBe(false);
  });

  test("counts skill uses from the usage log for the last 30 days, this world only", async () => {
    claudeFixture();
    const now = Date.now();
    const ts = (days: number) => new Date(now - days * 86400000).toISOString();
    appendRecord("usage_events", { ts: ts(1), session_id: "s1", world: "cc", kind: "skill", ref: "skill:mine" });
    appendRecord("usage_events", { ts: ts(2), session_id: "s2", world: "cc", kind: "skill", ref: "skill:mine" });
    appendRecord("usage_events", { ts: ts(40), session_id: "s3", world: "cc", kind: "skill", ref: "skill:mine" });
    appendRecord("usage_events", { ts: ts(1), session_id: "s4", world: "other", kind: "skill", ref: "skill:mine" });
    appendRecord("usage_events", { ts: ts(1), session_id: "s5", world: "cc", kind: "agent", ref: "agent:kit:reviewer" });
    const byRef = Object.fromEntries((await list("cc")).rows.map((r) => [r.ref, r]));
    expect(byRef["skill:mine"]!.uses_30d).toBe(2);
    expect(byRef["agent:kit:reviewer"]!.uses_30d).toBe(1);
  });

  test("carries the same scorecard, reflection count, served_by and status fields as an inventory row", async () => {
    claudeFixture();
    const now = Date.now();
    const ts = (days: number) => new Date(now - days * 86400000).toISOString();
    appendRecord("usage_events", { ts: ts(1), session_id: "s1", world: "cc", kind: "skill", ref: "skill:mine" });
    appendRecord("critic", { ref: "skill:mine", verdict: "helpful", reflection_id: "r1", ts: ts(1), world: "cc" });
    appendRecord("human", { ref: "skill:mine", vote: "bad", ts: ts(1), world: "cc", note: "n" });
    const reflection = (id: string, front: string) =>
      write(`${paths.reflectionsDir("cc").slice(root.length + 1)}/${id}.md`, `---\nid: ${id}\nworld: cc\ncreated: "2026-12-01"\n${front}---\nPattern: some-lesson\n`);
    // Cites the ref in two lists: one reflection, counted once.
    reflection("r1", "artifacts_used: [skill:mine]\nartifacts_helpful: [skill:mine]\n");
    reflection("r2", "artifacts_misfired: [skill:mine]\n");
    reflection("r3", "artifacts_used: [agent:helper]\n");
    reflection("r4", "");

    const byRef = Object.fromEntries((await list("cc")).rows.map((r) => [r.ref, r]));
    const mine = byRef["skill:mine"]!;
    expect(mine.reflections).toBe(2);
    expect(mine.status).toBe("external");
    expect(mine.served_by).toBe(mine.path);
    expect(mine.scorecard).not.toBeNull();
    expect(mine.scorecard!.uses_30d).toBe(1);
    expect(mine.scorecard!.helpful).toBe(1);
    expect(mine.scorecard!.human_bad).toBe(1);
    expect(mine.uses_30d).toBe(mine.scorecard!.uses_30d);
    // Compact: only what the table shows, no ref, name or last_used.
    expect(Object.keys(mine.scorecard!).sort()).toEqual(
      ["helpful", "human_bad", "human_good", "misfired", "proposal", "rate_baseline", "rate_since_promotion", "rate_since_revision", "reason", "recurrence_30d", "uses_30d"],
    );
    expect(byRef["agent:helper"]!.reflections).toBe(1);
    // No signal at all: no card, and a hook has no use record either.
    expect(byRef["hook:Stop"]!.scorecard).toBeNull();
    expect(byRef["hook:Stop"]!.reflections).toBe(0);
    expect(byRef["hook:Stop"]!.uses_30d).toBeNull();
  });

  test("a missing Claude config dir contributes nothing", async () => {
    claudeWorld();
    expect(await list("cc")).toEqual({ rows: [], truncated: false });
  });

  test("an unreadable skills dir raises instead of answering short", async () => {
    claudeFixture();
    chmodSync(join(root, "claude/skills"), 0o000);
    try {
      await expect(list("cc")).rejects.toThrow(/cannot be listed \(EACCES\)/);
    } finally {
      chmodSync(join(root, "claude/skills"), 0o755);
    }
  });

  test("a corrupt settings.json raises", async () => {
    claudeFixture();
    write("claude/settings.json", "{ not json");
    await expect(list("cc")).rejects.toThrow(/settings.json is not valid JSON/);
  });

  test("caps the list and reports truncated", async () => {
    claudeWorld();
    for (let i = 0; i < EXTERNAL_ROW_CAP + 5; i++) write(`claude/skills/s${String(i).padStart(5, "0")}/SKILL.md`, "x");
    const { rows, truncated } = await list("cc");
    expect(rows).toHaveLength(EXTERNAL_ROW_CAP);
    expect(truncated).toBe(true);
  });
});

describe("artifacts.external on an OpenClaw gateway", () => {
  function gatewayFixture(): void {
    gatewayWorld();
    write(
      "openclaw/openclaw.json",
      JSON.stringify({ skills: { load: { extraDirs: [`${root}/extra`, `${root}/openclaw/sil-skills`] } }, agents: { defaults: { workspace: `${root}/ws` } } }),
    );
    write("shared/team/SKILL.md", "team");
    write("extra/extra-one/SKILL.md", "extra");
    write("openclaw/sil-skills/sil-made/SKILL.md", "sil's own");
    write("ws/skills/ws-one/SKILL.md", "workspace");
    write("ws/skills/promoted-one/SKILL.md", "promoted");
    write("ws/AGENTS.md", "bootstrap");
    write("openclaw/plugin-skills/plug/SKILL.md", "plugin skill");
    // Decoy: a gateway world never reads the Claude config dir.
    write("claude/skills/claude-only/SKILL.md", "claude");
    write("claude/CLAUDE.md", "claude rules");
    write("claude/settings.json", JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "x" }] }] } }));
    ledger({ "promoted-one": { artifact_type: "skill", status: "promoted" } });
  }

  test("lists inventory, extraDirs, workspace, plugin-skills and AGENTS.md; never sil's own or Claude's", async () => {
    gatewayFixture();
    const { rows } = await list("gw");
    const bySource = rows.map((r) => `${r.source} ${r.ref}`).sort();
    expect(bySource).toEqual(
      [
        "inventory skill:team",
        "openclaw:extraDirs skill:extra-one",
        "openclaw:plugin-skills skill:plug",
        "openclaw:workspace rules:AGENTS.md",
        "openclaw:workspace skill:ws-one",
      ].sort(),
    );
    for (const r of rows) expect(r.path.startsWith(join(root, "claude"))).toBe(false);
  });

  test("no openclaw.json still lists the default workspace", async () => {
    gatewayWorld();
    write("openclaw/workspace/skills/default-ws/SKILL.md", "x");
    expect((await list("gw")).rows.map((r) => r.ref)).toEqual(["skill:default-ws"]);
  });

  test("a corrupt openclaw.json raises", async () => {
    gatewayFixture();
    write("openclaw/openclaw.json", "[1,2");
    await expect(list("gw")).rejects.toThrow(/openclaw.json is not valid JSON/);
  });
});

describe("artifacts.externalPreview", () => {
  beforeEach(() => {
    claudeWorld();
    write("claude/skills/mine/SKILL.md", "# mine body");
    write("claude/settings.json", JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: "echo done" }] }] } }));
    write("claude/secret.txt", "do not serve");
    ledger({});
  });

  test("returns the body of a listed ref", async () => {
    const res = (await invoke("artifacts.externalPreview", { world: "cc", ref: "skill:mine" })) as { body: string; path: string };
    expect(res.body).toBe("# mine body");
    expect(res.path).toBe(join(root, "claude/skills/mine/SKILL.md"));
  });

  test("a hook row previews its settings fragment", async () => {
    const res = (await invoke("artifacts.externalPreview", { world: "cc", ref: "hook:Stop" })) as { body: string };
    expect(res.body).toContain("echo done");
  });

  test.each([
    ["an unknown ref", "skill:nope"],
    ["a traversal ref", "skill:../secret.txt"],
    ["a traversal into the skill dir", "skill:mine/../../secret.txt"],
    ["a raw path", `${root}/claude/secret.txt`],
  ])("refuses %s", async (_label, ref) => {
    await expect(invoke("artifacts.externalPreview", { world: "cc", ref })).rejects.toThrow(/is not an artifact on this host/);
  });
});

describe("feedback.add on an external row", () => {
  test("accepts a votable ref that has no ledger entry", async () => {
    claudeWorld();
    write("claude/skills/mine/SKILL.md", "x");
    ledger({});
    const res = (await invoke("feedback.add", { world: "cc", ref: "skill:mine", vote: "good" })) as { feedback: { ref: string } };
    expect(res.feedback.ref).toBe("skill:mine");
  });

  test("a vote on a plugin or hook ref lands under that exact ref", async () => {
    claudeWorld();
    ledger({});
    for (const ref of ["skill:kit:fresh", "hook:PreToolUse:Bash", "hook:Stop#2"]) {
      const res = (await invoke("feedback.add", { world: "cc", ref, vote: "good" })) as { feedback: { ref: string } };
      expect(res.feedback.ref).toBe(ref);
    }
    const cards = (await invoke("artifacts.scorecards", { world: "cc" })) as Array<{ ref: string; type: string; name: string; human_good: number }>;
    const fresh = cards.find((c) => c.ref === "skill:kit:fresh");
    expect(fresh).toMatchObject({ type: "skill", name: "kit:fresh", human_good: 1 });
    expect(cards.find((c) => c.ref === "hook:PreToolUse:Bash")).toMatchObject({ type: "hook", name: "PreToolUse:Bash", human_good: 1 });
  });

  test("an old single-segment ref keeps its scorecard key, type and name", async () => {
    claudeWorld();
    ledger({});
    appendRecord("usage_events", { ts: new Date().toISOString(), session_id: "s1", world: "cc", kind: "skill", ref: "skill:verify-callsites" });
    await invoke("feedback.add", { world: "cc", ref: "skill:verify-callsites", vote: "good" });
    const cards = (await invoke("artifacts.scorecards", { world: "cc" })) as Array<{ ref: string; type: string; name: string; human_good: number; uses_30d: number }>;
    expect(cards.filter((c) => c.name === "verify-callsites")).toEqual([
      expect.objectContaining({ ref: "skill:verify-callsites", type: "skill", name: "verify-callsites", human_good: 1, uses_30d: 1 }),
    ]);
  });

  test("every skill, agent and hook row artifacts.external lists is votable", async () => {
    claudeWorld();
    write("claude/agents/helper.md", "agent");
    write("claude/settings.json", JSON.stringify({ hooks: { Stop: [{ hooks: [] }, { hooks: [{ type: "command", command: "b" }] }], PreToolUse: [{ matcher: "Bash", hooks: [] }] } }));
    ledger({});
    const { rows } = await list("cc");
    const votable = rows.filter((r) => r.artifact_type !== "rules");
    expect(votable.map((r) => r.ref).sort()).toEqual(["agent:helper", "hook:PreToolUse:Bash", "hook:Stop", "hook:Stop#2"]);
    for (const r of votable) await invoke("feedback.add", { world: "cc", ref: r.ref, vote: "bad" });
  });

  test.each([
    ["a rules file", "rules:CLAUDE.md"],
    ["a parent segment", "skill:../x"],
    ["a slash", "skill:a/b"],
    ["an empty name", "skill:"],
    ["whitespace", "skill:a b"],
    ["an over-long ref", `skill:${"a".repeat(200)}`],
  ])("refuses %s", async (_label, ref) => {
    claudeWorld();
    await expect(invoke("feedback.add", { world: "cc", ref, vote: "good" })).rejects.toThrow();
  });
});
