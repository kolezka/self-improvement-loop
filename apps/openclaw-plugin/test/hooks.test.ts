import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import childProcess, { type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DELIVERY_MAX_AGE_MS } from "../src/delivery.ts";
import { createPlugin, type PluginApi } from "../src/index.ts";


const RULES = "- Read the relevant callers.\n  Keep indentation.";
let dir: string;
let cacheFile: string;
let calls: Array<{ cmd: string; args: string[]; opts: unknown }>;
let spawnSpy: ReturnType<typeof spyOn>;
let children: EventEmitter[];

type Hook = Parameters<PluginApi["on"]>[1];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sil-openclaw-plugin-"));
  cacheFile = join(dir, "cache.json");
  calls = [];
  children = [];
  spawnSpy = spyOn(childProcess, "spawn").mockImplementation(((cmd: string, args: string[], opts: unknown) => {
    calls.push({ cmd, args, opts });
    const child = Object.assign(new EventEmitter(), { unref() {}, stderr: Object.assign(new EventEmitter(), { setEncoding() {} }) });
    children.push(child);
    return child as unknown as ChildProcess;
  }) as typeof childProcess.spawn);
});

afterEach(() => {
  spawnSpy.mockRestore();
  rmSync(dir, { recursive: true, force: true });
});

function fixture(opts: Record<string, unknown> = {}) {
  const hooks = new Map<string, Hook>();
  const warnings: string[] = [];
  createPlugin({ configFile: join(dir, "sil-config.json") }).register({
    pluginConfig: { sil: "/test/sil", world: "demo", agents: ["side"], cacheFile, webPort: 8768, tokenFile: join(dir, "token"), ...opts },
    logger: { warn: (message) => warnings.push(message) },
    on: (name, handler) => hooks.set(name, handler),
    registerSessionAction() {},
  });
  expect([...hooks.keys()].sort()).toEqual(opts["agents"] instanceof Array && opts["agents"].length === 0
    ? [] : ["after_tool_call", "before_prompt_build", "session_end"]);
  return { hooks, warnings };
}

function writeCache(overrides = {}) {
  writeFileSync(cacheFile, JSON.stringify({
    version: 1,
    world: "demo",
    generated_at: new Date().toISOString(),
    rules: RULES,
    lessons: [{ id: "l1", text: "Check the first call." }, { id: "l2", text: "Check the second call." }],
    ...overrides,
  }));
}

const side = Object.freeze({ agentId: "side", sessionId: "s1" });

test("reads rules verbatim and lessons in their own channel, counting only one delivery across two turns", () => {
  const { hooks } = fixture();
  writeCache();
  const messages = Object.freeze([Object.freeze({ role: "user", content: "one" })]);
  const event = Object.freeze({ messages });
  const first = hooks.get("before_prompt_build")?.(event, side);
  const second = hooks.get("before_prompt_build")?.(event, side);
  expect(first).toEqual({ appendSystemContext: RULES, prependContext: "- Check the first call.\n- Check the second call." });
  expect(second).toEqual(first);
  expect(calls).toEqual([{ cmd: "/test/sil", args: ["openclaw", "delivered", "--world", "demo", "--session", "s1", "--lessons", "l1,l2"], opts: { detached: true, stdio: ["ignore", "ignore", "pipe"] } }]);
});

test("reports each prompt-supplied rule revision once per session, separately from lesson delivery", () => {
  const { hooks } = fixture();
  const prompt = hooks.get("before_prompt_build")!;
  const initial = `check-callers:${"a".repeat(64)}`;
  const revised = `check-callers:${"b".repeat(64)}`;
  writeCache({ lessons: [], rule_revisions: [initial] });
  expect(prompt({}, side)).toEqual({ appendSystemContext: RULES });
  prompt({}, side);
  writeCache({ lessons: [], rule_revisions: [revised] });
  prompt({}, side);
  prompt({}, { ...side, sessionId: "s2" });
  expect(calls.map(({ args }) => args.slice(0, 8))).toEqual([
    ["openclaw", "rule-delivered", "--world", "demo", "--session", "s1", "--revisions", initial],
    ["openclaw", "rule-delivered", "--world", "demo", "--session", "s1", "--revisions", revised],
    ["openclaw", "rule-delivered", "--world", "demo", "--session", "s2", "--revisions", revised],
  ]);
});

test("counts a new lesson mid-session and counts the same lesson for another session", () => {
  const { hooks } = fixture();
  writeCache();
  hooks.get("before_prompt_build")?.({}, side);
  writeCache({ lessons: [{ id: "l1", text: "Check the first call." }, { id: "l3", text: "Check the third call." }] });
  hooks.get("before_prompt_build")?.({}, side);
  hooks.get("before_prompt_build")?.({}, { ...side, sessionId: "s2" });
  expect(calls.map(({ args }) => [args[5], args[7]])).toEqual([["s1", "l1,l2"], ["s1", "l3"], ["s2", "l1,l3"]]);
});

test("a failed count is released so the next turn tries again", () => {
  const { hooks, warnings } = fixture();
  writeCache();
  hooks.get("before_prompt_build")?.({}, side);
  children[0]!.emit("exit", 1, null);
  hooks.get("before_prompt_build")?.({}, side);
  hooks.get("before_prompt_build")?.({}, side);
  expect(calls.map(({ args }) => args.at(-1))).toEqual(["l1,l2", "l1,l2"]);
  expect(warnings).toEqual([expect.stringContaining("exit 1")]);
});

test("a failed sil call logs the first line of its stderr, without URL credentials", () => {
  const { hooks, warnings } = fixture();
  hooks.get("session_end")?.({ sessionId: "s1" }, side);
  const child = children[0] as EventEmitter & { stderr: EventEmitter };
  child.stderr.emit("data", "\nError: no store at postgres://sil:hunter2@db.internal:5432/oc\n    at enqueue (cli.js:1:1)\n");
  child.emit("exit", 1, null);
  expect(warnings).toEqual(["sil openclaw enqueue failed: exit 1: Error: no store at postgres://<redacted>@db.internal:5432/oc"]);
});

test("a missing delivery cache provides no context and logs only once", () => {
  const { hooks, warnings } = fixture();
  const prompt = hooks.get("before_prompt_build");
  expect(prompt?.({}, side)).toBeUndefined();
  expect(prompt?.({}, side)).toBeUndefined();
  expect(warnings).toEqual([expect.stringContaining("missing")]);
  expect(calls).toEqual([]);
});

test.each([
  ["malformed JSON", "{"],
  ["wrong version", '{"version":2}'],
  ["oversized bytes", " ".repeat(64 * 1024 + 1)],
])("a %s cache provides no context and logs every read", (_case, content) => {
  const { hooks, warnings } = fixture();
  writeFileSync(cacheFile, content);
  for (let i = 0; i < 2; i++) expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(warnings).toHaveLength(2);
  expect(warnings.every((line) => /delivery cache/i.test(line))).toBe(true);
  expect(calls).toEqual([]);
});

test("a cache for another world is never injected", () => {
  const { hooks, warnings } = fixture();
  writeCache({ world: "other" });
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(warnings).toEqual([expect.stringContaining("world")]);
  expect(calls).toEqual([]);
});

test("an agent outside the allowlist gets no context and spawns no CLI calls", () => {
  const { hooks } = fixture();
  writeCache();
  const other = { agentId: "other", sessionId: "s1" };
  expect(hooks.get("before_prompt_build")?.({}, other)).toBeUndefined();
  hooks.get("session_end")?.({ sessionId: "s1" }, other);
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "skills/check-output/SKILL.md" } }, other);
  expect(calls).toEqual([]);
});

test("an empty allowlist disables delivery, enqueue and skill usage", () => {
  const { hooks } = fixture({ agents: [] });
  writeCache();
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  hooks.get("session_end")?.({ sessionId: "s1" }, side);
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "skills/check-output/SKILL.md" } }, side);
  expect(calls).toEqual([]);
});

test("session_end queues the session and passes the host's unavailable reason", () => {
  const { hooks } = fixture();
  hooks.get("session_end")?.({ sessionId: "s1" }, side);
  hooks.get("session_end")?.({ sessionId: "s2" }, { ...side, endedTranscript: { available: false, reason: "incognito" } });
  expect(calls.map(({ args }) => args)).toEqual([
    ["openclaw", "enqueue", "--session", "s1", "--agent", "side", "--world", "demo", "--ended"],
    ["openclaw", "enqueue", "--session", "s2", "--agent", "side", "--world", "demo", "--ended", "--unavailable", "incognito"],
  ]);
});

test("only a successful skill read records usage and sends no free-form params", () => {
  const { hooks } = fixture();
  const after = hooks.get("after_tool_call");
  const event = { toolName: "read", params: { path: "/workspace/skills/check-output/SKILL.md", ignored: "not usage data" } };
  after?.({ ...event, error: "failed" }, side);
  after?.({ ...event, toolName: "write" }, side);
  after?.({ ...event, params: { path: "/workspace/notes.md" } }, side);
  after?.(event, side);
  expect(calls.map(({ args }) => args)).toEqual([
    ["openclaw", "usage", "--world", "demo", "--session", "s1", "--skill", "check-output"],
  ]);
});

test("a skill read from the gateway skill dir records usage", () => {
  const { hooks } = fixture();
  hooks.get("after_tool_call")?.({ toolName: "read", params: { path: "/home/u/.openclaw/skills-live/check-output/SKILL.md" } }, side);
  expect(calls.map(({ args }) => args)).toEqual([["openclaw", "usage", "--world", "demo", "--session", "s1", "--skill", "check-output"]]);
});

const usage = (...skills: string[]) => skills.map((skill) => ["openclaw", "usage", "--world", "demo", "--session", "s1", "--skill", skill]);

test.each([
  ["exec", { command: "~/.bun/bin/bun ~/synergy-brain/skills/pr-review/mutation/cli.ts --pr 12" }, "pr-review"],
  ["bash", { command: `/bin/bash -lc "sed -n '1,240p' /home/openclaw/.openclaw/plugin-skills/slack/SKILL.md"` }, "slack"],
  ["exec", { command: "cd ~/synergy-brain/skills/company-brain-maintenance/scripts && python3 chat_audit.py resume" }, "company-brain-maintenance"],
  ["exec", { command: "python3 ~/.openclaw/skills-live/pr-review/scripts/run.py" }, "pr-review"],
  ["exec", { command: "G=~/synergy-brain/skills/pr-on-behalf/scripts/gh-app; $G api /repos" }, "pr-on-behalf"],
  ["gateway_exec", { cmd: "ls ~/.openclaw/skills-sil/check-output/" }, "check-output"],
  ["read", { path: "/home/openclaw/.openclaw/agents/pr-reviewer/agent/workshop-skills/review-library-source/SKILL.md" }, "review-library-source"],
  ["read", { path: "/home/u/.openclaw/skills-live/pr-review/scripts/run.py" }, "pr-review"],
])("a %s call that uses a skill records it", (toolName, params, skill) => {
  const { hooks } = fixture();
  hooks.get("after_tool_call")?.({ toolName, params }, side);
  expect(calls.map(({ args }) => args)).toEqual(usage(skill));
});

test("a command naming several skills records each once, up to the cap", () => {
  const { hooks } = fixture();
  const command = ["a", "b", "a", "c", "d", "e", "f"].map((n) => `~/skills/${n}/run.sh`).join(" && ");
  hooks.get("after_tool_call")?.({ toolName: "exec", params: { command } }, side);
  expect(calls.map(({ args }) => args)).toEqual(usage("a", "b", "c", "d", "e"));
});

test("skill usage is recorded once per session and skill, and retried after a failed record", () => {
  const { hooks } = fixture();
  const after = hooks.get("after_tool_call");
  const event = { toolName: "exec", params: { command: "python3 ~/.openclaw/skills-live/pr-review/scripts/run.py" } };
  after?.(event, side);
  after?.(event, side);
  expect(calls).toHaveLength(1);
  after?.(event, { agentId: "side", sessionId: "s2" });
  expect(calls).toHaveLength(2);
  children[0]!.emit("exit", 1, null);
  after?.(event, side);
  expect(calls).toHaveLength(3);
});

test("calls that do not use a skill record nothing", () => {
  const { hooks } = fixture();
  const after = hooks.get("after_tool_call");
  after?.({ toolName: "exec", params: { command: "curl -s https://github.com/org/repo/tree/main/skills/x/README.md" } }, side);
  after?.({ toolName: "exec", params: { command: "git status && ls src/" } }, side);
  after?.({ toolName: "exec", params: { command: "ls ~/myskills/x/ ~/skills/.hidden/" } }, side);
  after?.({ toolName: "exec", params: { command: "python3 ~/.openclaw/skills-live/pr-review/scripts/run.py" }, error: "exit 1" }, side);
  after?.({ toolName: "write", params: { path: "/workspace/skills/x/SKILL.md" } }, side);
  after?.({ toolName: "exec", params: { command: 42 } }, side);
  expect(calls).toEqual([]);
});

test("a cache older than the max age injects nothing and warns once", () => {
  const { hooks, warnings } = fixture();
  writeCache({ generated_at: new Date(Date.now() - DELIVERY_MAX_AGE_MS - 60_000).toISOString() });
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(hooks.get("before_prompt_build")?.({}, side)).toBeUndefined();
  expect(warnings).toEqual([expect.stringContaining("stale")]);
  expect(calls).toEqual([]);
});

test("a fresh cache within the max age is injected", () => {
  const { hooks } = fixture();
  writeCache({ generated_at: new Date(Date.now() - DELIVERY_MAX_AGE_MS + 60_000).toISOString() });
  expect(hooks.get("before_prompt_build")?.({}, side)).toEqual({ appendSystemContext: RULES, prependContext: "- Check the first call.\n- Check the second call." });
});
