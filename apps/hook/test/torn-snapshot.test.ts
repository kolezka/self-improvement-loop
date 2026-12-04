// A torn or hand-damaged hook-config.json must not deliver lessons through the
// command hook. Missing (before `sil init`) is a separate case with its own
// semantics, so it is tested on its own.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import * as paths from "@sil/core/paths";
import { closeState } from "@sil/statedb";
import { cleanupHookEnv, createLoopState, makeHookEnv, runHook } from "./helpers.ts";
import type { HookEnv } from "./helpers.ts";

const MAIN_TS = new URL("../src/main.ts", import.meta.url).pathname;

let hookEnv: HookEnv;

beforeEach(() => {
  hookEnv = makeHookEnv();
  for (const key of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
    process.env[key] = hookEnv.env[key];
  }
  createLoopState();
  const dir = paths.inboxDir("default");
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/lesson-x.json`, JSON.stringify({ id: "lesson-x", pattern: "p", text: "a useful lesson", created: "2026-01-01T00:00:00.000Z" }));
});

afterEach(() => {
  closeState();
  cleanupHookEnv(hookEnv);
});

function goodSnapshot(world: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    worlds: [{ name: "default", repos: [], nudges_dir: "", rules_file: "", rules_inject: false, ...world }],
    worker: { idle_minutes: 10, curriculum_interval_minutes: 60, min_tool_uses: 6, auto_kick: false },
    plugin_root: hookEnv.pluginRoot,
  });
}

function writeSnapshotText(text: string): void {
  mkdirSync(paths.stateDir(), { recursive: true });
  writeFileSync(paths.hookSnapshotFile(), text);
}

/** UserPromptSubmit delivers only lessons that arrived after session start,
 * measured from start.json. Seed one dated before the lesson was written. */
function seedSessionStart(sessionId: string): void {
  const dir = paths.sessionDir(sessionId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/start.json`, "{}\n");
  const past = new Date("2020-01-01T00:00:00Z");
  utimesSync(`${dir}/start.json`, past, past);
  utimesSync(dir, past, past);
}

function injected(event: "SessionStart" | "UserPromptSubmit", sessionId: string): string {
  if (event === "UserPromptSubmit") seedSessionStart(sessionId);
  const payload = { session_id: sessionId, hook_event_name: event, source: "startup", prompt: "hi", cwd: hookEnv.root };
  const result = runHook(MAIN_TS, hookEnv, payload);
  expect(result.exitCode).toBe(0);
  const out = result.stdout.trim();
  return out ? String(JSON.parse(out).hookSpecificOutput?.additionalContext ?? "") : "";
}

function deliveries(): unknown {
  return JSON.parse(readFileSync(`${paths.inboxDir("default")}/lesson-x.json`, "utf8")).deliveries;
}

const DAMAGED: Array<[string, () => string]> = [
  ["truncated JSON", () => goodSnapshot().slice(0, 60)],
  ["empty file", () => ""],
  ["wrong-typed lessons_delivery", () => goodSnapshot({ lessons_delivery: 5 })],
  ["wrong-typed world name", () => goodSnapshot({ name: 7 })],
  ["wrong-typed repos", () => goodSnapshot({ repos: "x" })],
  ["worlds not a list", () => JSON.stringify({ version: 1, worlds: { name: "default" } })],
  ["valid JSON, not an object", () => "[]"],
];

describe("command hook with a damaged snapshot", () => {
  test("positive control: a valid snapshot delivers the lesson", () => {
    writeSnapshotText(goodSnapshot());
    expect(injected("SessionStart", "s-ok")).toContain("a useful lesson");
  });

  test("positive control: a valid snapshot delivers the lesson on UserPromptSubmit", () => {
    writeSnapshotText(goodSnapshot());
    expect(injected("UserPromptSubmit", "s-ok-ups")).toContain("a useful lesson");
  });

  for (const [name, text] of DAMAGED) {
    for (const event of ["SessionStart", "UserPromptSubmit"] as const) {
      test(`${name}: ${event} delivers no lesson and counts none delivered`, () => {
        writeSnapshotText(text());
        expect(injected(event, `s-${event}`)).not.toContain("a useful lesson");
        expect(deliveries()).toBeUndefined();
      });
    }
  }

  test("missing file is pre-init, not malformed: the default world still delivers", () => {
    expect(injected("SessionStart", "s-missing")).toContain("a useful lesson");
  });
});
