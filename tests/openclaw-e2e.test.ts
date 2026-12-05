// End to end for the OpenClaw gateway host, through the real modules with a
// fake model transport: an agent's SQLite session store -> scan -> worker ->
// lesson -> delivery cache -> the plugin's before_prompt_build contribution,
// and staged skill -> accept -> link in the gateway skill dir.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { loadConfig, saveConfig, worldNamed } from "@sil/core";
import * as curriculum from "@sil/curriculum";
import { DirLockTimeout } from "@sil/nudges";
import { agentStoreFile, scanStore, withSessionLock, writeDeliveryCache } from "@sil/openclaw";
import type { ChatFn } from "@sil/providers";
import * as review from "@sil/review";
import { closeState, openState } from "@sil/statedb";
import * as store from "@sil/store";
import * as worker from "@sil/worker";
import { createDeliveryReader } from "../apps/openclaw-plugin/src/delivery.ts";
import { buildStore } from "../packages/openclaw/test/fixtures/store.ts";

const REPO = join(import.meta.dir, "..");
const CLI = join(REPO, "apps/cli/src/main.ts");
const AGENT = "software-factory";
const PATTERN = "verify-callsites";
const LESSON = "Enumerate every callsite of a changed symbol before calling it safe.";

let tmp: string;
const saved: Record<string, string | undefined> = {};
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT", "LITELLM_API_KEY", "HOME", "OPENCLAW_CONFIG_DIR", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM", "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL"];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-oc-e2e-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
  process.env["SIL_STATE_DIR"] = join(tmp, "state");
  process.env["SIL_DATA_DIR"] = join(tmp, "data");
  process.env["CLAUDE_CONFIG_DIR"] = join(tmp, "claude");
  process.env["CLAUDE_PLUGIN_ROOT"] = REPO;
  process.env["LITELLM_API_KEY"] = "sentinel-key-never-sent";
  process.env["HOME"] = join(tmp, "home");
  process.env["OPENCLAW_CONFIG_DIR"] = join(tmp, "openclaw");
  mkdirSync(process.env["HOME"]);
  const emptyGitConfig = join(tmp, "gitconfig");
  Bun.write(emptyGitConfig, "");
  process.env["GIT_CONFIG_GLOBAL"] = emptyGitConfig;
  process.env["GIT_CONFIG_SYSTEM"] = emptyGitConfig;
  process.env["GIT_AUTHOR_NAME"] = process.env["GIT_COMMITTER_NAME"] = "sil e2e";
  process.env["GIT_AUTHOR_EMAIL"] = process.env["GIT_COMMITTER_EMAIL"] = "e2e@sil.invalid";
  const init = Bun.spawnSync(["bun", CLI, "init", "--model", "fake/model"], { env: process.env });
  expect(init.exitCode).toBe(0);
  const cfg = loadConfig();
  cfg.worker.auto_kick = false;
  saveConfig(cfg);
  openState();
  closeState();
});

afterEach(() => {
  closeState();
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  rmSync(tmp, { recursive: true, force: true });
});

/** A session that did real work: enough tool calls to clear min_tool_uses. */
function workedSession(id: string, cwd: string): Array<Record<string, unknown>> {
  const events: Array<Record<string, unknown>> = [
    { type: "session", id, cwd },
    { type: "message", message: { role: "user", content: "the build broke after the rename, fix it" } },
  ];
  const commands = ["rg -n renamedSymbol src/", "bun run typecheck", "rg -n oldSymbol src/", "bun test", "git diff --stat", "bun test src/a.test.ts", "bun run lint"];
  commands.forEach((command, i) => {
    events.push({ type: "message", message: { role: "assistant", content: [{ type: "toolCall", id: `c${i}`, name: "exec", arguments: { command } }] } });
    events.push({ type: "message", message: { role: "toolResult", toolCallId: `c${i}`, toolName: "exec", isError: false, content: `ok ${i}` } });
  });
  events.push({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "Fixed: one consumer lacked the guard." }] } });
  return events;
}

const SKILL_TEXT = `---
name: ${PATTERN}
description: Use when a symbol changes and the change must be called safe. Enumerate every callsite and consumer before concluding.
---

Before calling a change safe, enumerate every callsite of the changed symbol with
ripgrep and confirm each consumer carries the guard.
`;

const fakeChat: ChatFn = async (role) => {
  if (role === "critic") {
    return JSON.stringify({
      record: true,
      pattern: PATTERN,
      what_worked: "Enumerated every consumer of the symbol with ripgrep.",
      what_failed: "One consumer lacked the guard.",
      lesson: "Before calling a change safe, enumerate every callsite of the changed symbol.",
      verification: "bun test -> exit 0",
      not_verified: ["nothing else"],
      lesson_short: LESSON,
      confidence: 0.8,
      artifacts_used: [],
      artifacts_helpful: [],
      artifacts_misfired: [],
      rules_relevant: [],
    });
  }
  if (role === "drafter") {
    return JSON.stringify({
      artifact: SKILL_TEXT,
      trigger_event: "none",
      gate: null,
      needs_own_context: false,
      context_evidence: null,
      capability_evidence: "enumerate every callsite of the changed symbol with ripgrep and confirm each consumer carries the guard",
    });
  }
  if (role === "judge") return JSON.stringify({ verdict: "yes", reason: "grounded and operational" });
  throw new Error(`unexpected role ${role}`);
};

describe("OpenClaw gateway: session to lesson to the next turn", () => {
  test("a store session is reflected and its lesson reaches before_prompt_build", async () => {
    const workspace = join(tmp, "openclaw", "workspace");
    mkdirSync(workspace, { recursive: true });
    const file = agentStoreFile(AGENT, process.env);
    mkdirSync(dirname(file), { recursive: true });
    buildStore(file, [{ id: "oc-1", key: `agent:${AGENT}:oc-1`, events: workedSession("oc-1", workspace), updatedAt: Date.now() }]);

    const cfg = loadConfig();
    const queued = await scanStore(cfg, { agents: [AGENT], maxAgeHours: 24 });
    expect(queued.map((r) => [r.session_id, r.status])).toEqual([["oc-1", "queued"]]);
    // An open window has no ended flag; mark it the way session_end would.
    const entry = store.loadEntry("pending", "oc-1")!;
    store.writeEntry("pending", { ...entry, ended: true });

    const summary = await worker.runOnce(cfg, { curriculum: false, chat: fakeChat });
    expect(summary.failed).toEqual([]);
    expect(summary.reflected).toEqual(["oc-1"]);
    const world = worldNamed(loadConfig(), queued[0]!.world);
    expect(store.listLessons(world.name).map((l) => l.text)).toEqual([expect.stringContaining("Enumerate every callsite")]);

    const cache = writeDeliveryCache(world);
    const logs: string[] = [];
    const turn = createDeliveryReader((message) => logs.push(message))(cache, world.name);
    expect(logs).toEqual([]);
    expect(turn.prependContext).toContain("Enumerate every callsite");
    expect(turn.lessonIds).toHaveLength(1);
  });
});

describe("OpenClaw gateway: a periodic scan during reflection", () => {
  test("an unchanged session scanned while the critic runs is reflected once", async () => {
    const workspace = join(tmp, "openclaw", "workspace");
    mkdirSync(workspace, { recursive: true });
    const file = agentStoreFile(AGENT, process.env);
    mkdirSync(dirname(file), { recursive: true });
    buildStore(file, [{ id: "oc-2", key: `agent:${AGENT}:oc-2`, events: workedSession("oc-2", workspace), updatedAt: Date.now() - 60_000, endedAt: Date.now() - 30_000 }]);

    const cfg = loadConfig();
    expect((await scanStore(cfg, { agents: [AGENT], maxAgeHours: 24 })).map((r) => r.status)).toEqual(["queued"]);
    let criticCalls = 0;
    const scanningChat: ChatFn = async (role, ...rest) => {
      if (role === "critic") {
        criticCalls++;
        await scanStore(cfg, { agents: [AGENT], maxAgeHours: 24 });
      }
      return fakeChat(role, ...rest);
    };
    expect((await worker.runOnce(cfg, { curriculum: false, chat: scanningChat })).reflected).toEqual(["oc-2"]);
    expect((await worker.runOnce(cfg, { curriculum: false, chat: scanningChat })).reflected).toEqual([]);
    expect(criticCalls).toBe(1);
    expect(store.loadEntry("pending", "oc-2")).toBeNull();
  });
});

describe("OpenClaw gateway: enqueue and the worker share the session lock", () => {
  test("the worker cannot finalize a session while an OpenClaw enqueue holds its lock", async () => {
    const workspace = join(tmp, "openclaw", "workspace");
    mkdirSync(workspace, { recursive: true });
    const file = agentStoreFile(AGENT, process.env);
    mkdirSync(dirname(file), { recursive: true });
    buildStore(file, [{ id: "oc-3", key: `agent:${AGENT}:oc-3`, events: workedSession("oc-3", workspace), updatedAt: Date.now() - 60_000 }]);
    expect((await scanStore(loadConfig(), { agents: [AGENT], maxAgeHours: 24 })).map((r) => r.status)).toEqual(["queued"]);
    const entry = store.loadEntry("pending", "oc-3")!;
    withSessionLock("oc-3", () => {
      expect(() => worker.moveToTerminal(entry, "done", "reflected")).toThrow(DirLockTimeout);
    });
    expect(store.loadEntry("pending", "oc-3")).toEqual(entry);
    expect(store.loadEntry("done", "oc-3")).toBeNull();
  });
});

describe("OpenClaw gateway: accepted skill lands in the gateway skill dir", () => {
  test("a staged skill accepted with its reviewed_state is linked into skills_link_dir only", async () => {
    const linkDir = join(tmp, "openclaw", "skills-live");
    mkdirSync(linkDir, { recursive: true });
    const cfg = loadConfig();
    cfg.worlds = cfg.worlds.map((w) => (w.name === "default" ? { ...w, skills_link_dir: linkDir } : w));
    saveConfig(cfg);
    const reflection = (n: number): string =>
      `Last updated: 2026-12-04\n\nPattern: ${PATTERN}\n\n## What worked\nEnumerated every consumer (occurrence ${n}).\n` +
      `## What failed & why\nOne consumer lacked the guard.\n## Reusable lesson\nBefore calling a change safe, enumerate every callsite of the changed symbol with ripgrep and confirm each consumer carries the guard.\n` +
      `## Verification\nRan: rg -n symbol src/ -> exit 0\n## Not verified\nnone\n`;
    for (let n = 0; n < 3; n++) store.writeReflection("default", { id: `2026-12-0${n + 1}-${PATTERN}-000${n}`, session_id: `oc-${n}` }, reflection(n));

    const fresh = loadConfig();
    const world = worldNamed(fresh, "default");
    const report = await curriculum.run(world, fresh, { apply: true, chat: fakeChat });
    expect(report.staged).toEqual([PATTERN]);

    const detail = review.detail(world, fresh, PATTERN);
    expect(detail.accept_blocked).toBeNull();
    expect(review.accept(world, fresh, PATTERN, detail.reviewed_state).merged).toBe(true);

    const link = join(linkDir, PATTERN);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(existsSync(join(link, "SKILL.md"))).toBe(true);
    expect(resolve(linkDir, readlinkSync(link))).not.toContain(join(tmp, "claude"));
    expect(existsSync(join(tmp, "claude", "skills", PATTERN))).toBe(false);
  });
});
