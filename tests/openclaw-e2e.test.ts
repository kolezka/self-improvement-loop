// End to end for the OpenClaw gateway host, through the real modules with a
// fake model transport: an agent's SQLite session store -> scan -> worker ->
// lesson -> delivery cache -> the plugin's before_prompt_build contribution,
// and staged skill -> accept -> link in the gateway skill dir.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ledgerPath, loadConfig, PromotionEntry, saveConfig, worldNamed, type Scorecard } from "@sil/core";
import * as curriculum from "@sil/curriculum";
import { appendUsage, load as loadScorecards, rebuild, recordReflectRun } from "@sil/feedback";
import { DirLockTimeout } from "@sil/nudges";
import { invoke } from "@sil/ops";
import { agentStoreFile, scanStore, withSessionLock, writeDeliveryCache } from "@sil/openclaw";
import type { ChatFn } from "@sil/providers";
import * as review from "@sil/review";
import { closeState, readRecords } from "@sil/statedb";
import { openState } from "@sil/statedb/testing";
import * as store from "@sil/store";
import * as worker from "@sil/worker";
import { createDeliveryReader } from "../apps/openclaw-plugin/src/delivery.ts";
import { buildStore, deleteSession } from "../packages/openclaw/test/fixtures/store.ts";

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

test("OpenClaw reflections reach inventory with distinct hits, measured no-hit sessions and independent Proposal", async () => {
  const workspace = join(tmp, "openclaw", "workspace");
  mkdirSync(workspace, { recursive: true });
  const file = agentStoreFile(AGENT, process.env);
  mkdirSync(dirname(file), { recursive: true });
  const now = Date.now();
  const day = 86_400_000;
  const ago = (days: number) => new Date(now - days * day).toISOString();
  const revisionDay = ago(1).slice(0, 10);
  const revisedAt = `${revisionDay}T12:00:00.000Z`;
  const beforeRevision = `${revisionDay}T08:00:00.000Z`;
  const cfg = loadConfig();
  cfg.promotion.observe_min_sessions = 2;
  cfg.promotion.threshold = 3;
  saveConfig(cfg);
  const world = worldNamed(cfg, "default");
  store.saveLedger(ledgerPath(world), { version: 1, entries: {
    [PATTERN]: PromotionEntry.parse({ pattern: PATTERN, status: "promoted", artifact_type: "rule", promoted_at: ago(10), revised_at: revisedAt }),
    "observed-zero": PromotionEntry.parse({ pattern: "observed-zero", status: "promoted", artifact_type: "rule", promoted_at: ago(10), revised_at: revisedAt }),
  } });
  const reflect = (id: string, session: string, at: string, pattern = PATTERN) => store.writeReflection(world.name, {
    id, session_id: session, created: at.slice(0, 10), created_at: at,
  }, `Pattern: ${pattern}\n\n## Reusable lesson\n${LESSON}\n`);
  reflect("baseline-hit", "baseline-hit", ago(15));
  recordReflectRun({ world: world.name, session_id: "baseline-no-hit", ts: ago(15), recorded: false, pattern: null });
  reflect("pre-revision-hit", "pre-revision-hit", beforeRevision);
  recordReflectRun({ world: world.name, session_id: "pre-revision-no-hit", ts: beforeRevision, recorded: false, pattern: null });
  appendUsage({ world: world.name, session_id: "served", ts: ago(1), kind: "rule", ref: `rule:${PATTERN}`, detail: {} });

  const sessions = ["oc-hit", "oc-no-hit"];
  buildStore(file, sessions.map((id, index) => ({
    id, key: `agent:${AGENT}:${id}`, events: [...workedSession(id, workspace), { type: "message", message: { role: "user", content: id } }],
    updatedAt: now - 60_000 + index, endedAt: now - 59_000 + index,
  })));
  const queued = await scanStore(cfg, { agents: [AGENT], maxAgeHours: 24 });
  expect(queued.map((row) => [row.session_id, row.status, row.world]).sort()).toEqual(sessions.map((id) => [id, "queued", world.name]));
  const chat: ChatFn = (role, messages, options) => JSON.stringify(messages).includes("oc-no-hit")
    ? Promise.resolve(JSON.stringify({ record: false })) : fakeChat(role, messages, options);
  const summary = await worker.runOnce(cfg, { curriculum: false, chat });
  expect(summary.failed).toEqual([]);
  expect(summary.reflected.sort()).toEqual(sessions);
  const completed = readRecords("reflect_runs", "strict").records.filter((row) => sessions.includes(String(row["session_id"])));
  expect(completed.map((row) => [row["session_id"], row["recorded"]]).sort()).toEqual([["oc-hit", true], ["oc-no-hit", false]]);
  store.saveAliases(world.name, { "alias-for-test": PATTERN });
  reflect("duplicate-oc-hit", "oc-hit", new Date().toISOString(), "alias-for-test");

  const inventory = await invoke("router.inventory", { world: world.name }) as { pattern: string; scorecard: Scorecard }[];
  expect(inventory.find((row) => row.pattern === PATTERN)?.scorecard).toMatchObject({
    recurrence_30d: 2,
    rate_baseline: { hits: 1, sessions: 2, rate: 0.5 },
    rate_since_promotion: { hits: 2, sessions: 4, rate: 0.5 },
    rate_since_revision: { hits: 1, sessions: 2, rate: 0.5 },
    confirmed_delivery_since_revision: null,
    proposal: "keep",
    reason: "no signal strong enough to change",
  });
  expect(inventory.find((row) => row.pattern === "observed-zero")?.scorecard).toMatchObject({
    recurrence_30d: 0,
    rate_since_revision: { hits: 0, sessions: 2, rate: 0 },
    confirmed_delivery_since_revision: null,
  });
});

test("accepted split inventory counts the union of child sessions without replacing parent history", async () => {
  const cfg = loadConfig();
  cfg.promotion.observe_min_sessions = 2;
  saveConfig(cfg);
  const world = worldNamed(cfg, "default");
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const priorDay = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  const before = `${yesterday}T08:00:00.000Z`;
  const accepted = `${yesterday}T12:00:00.000Z`;
  const after = `${yesterday}T13:00:00.000Z`;
  const children = [`${PATTERN}-first`, `${PATTERN}-second`];
  const rows = Object.fromEntries(children.map((pattern) => [pattern, PromotionEntry.parse({
    pattern, status: "promoted", artifact_type: "rule", promoted_at: accepted, revised_at: accepted,
  })]));
  const parent = PromotionEntry.parse({
    pattern: PATTERN, status: "retired", artifact_type: "rule", promoted_at: `${priorDay}T08:00:00.000Z`,
    last_updated: new Date().toISOString(),
    proposal_evaluation: { kind: "split", parent: PATTERN, children, examples: [], overlaps: [], misses: [], recurring_sessions: 0 },
  });
  const saveParent = (extra: object) => store.saveLedger(ledgerPath(world), { version: 1, entries: {
    ...rows, [PATTERN]: { ...parent, ...extra },
  } });
  const reflect = (id: string, session: string, at: string, pattern: string, inWorld = world.name) => store.writeReflection(inWorld, {
    id, session_id: session, created: at.slice(0, 10), created_at: at,
  }, `Pattern: ${pattern}\n\n## Reusable lesson\n${LESSON}\n`);
  reflect("parent-history", "parent-history", before, PATTERN);
  appendUsage({ world: world.name, session_id: "parent-history", ts: before, kind: "rule", ref: `rule:${PATTERN}`, detail: {} });
  reflect("old-child", "old-child", before, children[0]!);
  reflect("child-one", "hit-both", after, children[0]!);
  reflect("child-two", "hit-both", after, children[1]!);
  reflect("outside-world-hit", "outside-world-hit", after, children[0]!, "outside-world");
  recordReflectRun({ world: world.name, session_id: "no-hit", ts: after, recorded: false, pattern: null });
  recordReflectRun({ world: "outside-world", session_id: "outside-world-no-hit", ts: after, recorded: false, pattern: null });

  saveParent({ split_accepted_at: accepted });
  const inventory = () => invoke("router.inventory", { world: world.name }) as Promise<{ pattern: string; scorecard: Scorecard | null }[]>;
  const card = (await inventory()).find((row) => row.pattern === PATTERN)?.scorecard;
  expect(card).toMatchObject({ recurrence_30d: 1, split_recurrence: { sessions: 2, hits: 1, rate: 0.5 } });
  const allRows = await inventory();
  const group = { parent: PATTERN, sessions: 2, hits: 1, rate: 0.5 };
  for (const child of children) {
    const childRows = allRows.filter((row) => row.pattern === child);
    expect(childRows).toHaveLength(1);
    expect(childRows[0]?.scorecard).toMatchObject({
      split_recurrence: group,
      rate_since_promotion: child === children[0] ? { sessions: 4, hits: 2, rate: 0.5 } : { sessions: 4, hits: 1, rate: 0.25 },
    });
  }
  expect(card?.split_recurrence).toEqual(group);
  rebuild(world, cfg);
  expect(loadScorecards(world, cfg).find((row) => row.name === PATTERN)?.split_recurrence).toEqual(group);
  saveParent({ status: "promoted" });
  const unaccepted = (await inventory()).find((row) => row.pattern === PATTERN)?.scorecard;
  expect(unaccepted?.recurrence_30d).toBe(1);
  expect(unaccepted).not.toHaveProperty("split_recurrence");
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

describe("OpenClaw gateway: the worker reads OpenClaw's own transcript", () => {
  const HOUR = 3_600_000;

  /** Queue ended sessions of one agent and return its store file. */
  async function queued(ids: string[], agent = AGENT): Promise<string> {
    const workspace = join(tmp, "openclaw", "workspace");
    mkdirSync(workspace, { recursive: true });
    const file = agentStoreFile(agent, process.env);
    mkdirSync(dirname(file), { recursive: true });
    const at = Date.now() - 2 * HOUR;
    buildStore(file, ids.map((id) => ({ id, key: `agent:${agent}:${id}`, events: workedSession(id, workspace), updatedAt: at, endedAt: at })));
    const results = await scanStore(loadConfig(), { agents: [agent], maxAgeHours: 24 });
    expect(results.map((r) => r.status)).toEqual(ids.map(() => "queued"));
    return file;
  }
  let criticSaw = "";
  const run = () => {
    criticSaw = "";
    const chat: ChatFn = async (role, ...rest) => {
      if (role === "critic") criticSaw += JSON.stringify(rest);
      return fakeChat(role, ...rest);
    };
    return worker.runOnce(loadConfig(), { curriculum: false, chat });
  };

  test("a session OpenClaw deleted after the scan is still reflected, and sil keeps no copy", async () => {
    const file = await queued(["oc-del"]);
    deleteSession(file, "oc-del");
    expect((await run()).reflected).toEqual(["oc-del"]);
    expect(criticSaw).toContain("the build broke after the rename");
    expect(existsSync(join(tmp, "state", "openclaw", "transcripts"))).toBe(false);
  });

  test("an entry queued by an older sil is reflected from the store, not from its copy", async () => {
    await queued(["oc-old"]);
    const { transcript_updated_at: _, ...entry } = store.loadEntry("pending", "oc-old")!;
    store.writeEntry("pending", { ...entry, transcript_path: join(tmp, "state", "openclaw", "transcripts", AGENT, "oc-old.jsonl") });
    expect((await run()).reflected).toEqual(["oc-old"]);
    expect(criticSaw).toContain("the build broke after the rename");
  });

  test("a session whose archive expired is retired with the reason", async () => {
    const file = await queued(["oc-exp"]);
    rmSync(file);
    buildStore(file, []);
    expect((await run()).reflected).toEqual([]);
    expect(store.loadEntry("done", "oc-exp")?.result).toContain("no longer in the OpenClaw store or its archive");
  });

  // An unreachable database says nothing about a session. Failing the entries
  // would drop the whole backlog after three passes.
  test("an unreadable store leaves its sessions pending; other agents go on", async () => {
    const file = await queued(["a-1", "a-2"]);
    await queued(["b-1"], "sre");
    rmSync(file);
    for (let pass = 0; pass < worker.MAX_ATTEMPTS + 1; pass++) {
      const summary = await run();
      expect(summary.failed).toEqual([]);
      expect(summary.reflected).toEqual(pass === 0 ? ["b-1"] : []);
    }
    for (const id of ["a-1", "a-2"]) expect(store.loadEntry("pending", id)?.attempts).toBe(0);
  });

  test("an outage does not bring back a row another writer retired", async () => {
    await queued(["oc-gone"]);
    const entry = store.loadEntry("pending", "oc-gone")!;
    store.moveEntry(entry, "pending", "failed", "failed: broken");
    worker.rewritePending(entry, { ...entry, result: "store unavailable" });
    expect(store.loadEntry("pending", "oc-gone")).toBeNull();
  });

  test("a session that went on after it was queued waits until it is idle", async () => {
    const workspace = join(tmp, "openclaw", "workspace");
    mkdirSync(workspace, { recursive: true });
    const file = agentStoreFile(AGENT, process.env);
    mkdirSync(dirname(file), { recursive: true });
    buildStore(file, [{ id: "oc-live", key: `agent:${AGENT}:oc-live`, events: workedSession("oc-live", workspace), updatedAt: Date.now() }]);
    await scanStore(loadConfig(), { agents: [AGENT], maxAgeHours: 24 });
    store.writeEntry("pending", { ...store.loadEntry("pending", "oc-live")!, transcript_updated_at: Date.now() - 24 * HOUR });
    expect((await run()).reflected).toEqual([]);
    expect(store.loadEntry("pending", "oc-live")).not.toBeNull();
  });

  test("queue.detail shows the messages from the store, or why there are none", async () => {
    const file = await queued(["oc-view"]);
    const detail = () => invoke("queue.detail", { session_id: "oc-view" }) as Promise<Record<string, unknown>>;
    expect(JSON.stringify(await detail())).toContain("the build broke after the rename");
    rmSync(file);
    expect(JSON.stringify(await detail())).toContain("the OpenClaw store is unavailable");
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
