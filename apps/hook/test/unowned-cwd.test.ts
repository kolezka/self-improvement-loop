// Fail closed on world ownership. When every world lists repos and none is a
// catch-all, the engine's worldForCwd refuses an unowned cwd; the hook used to
// queue that session under the built-in "default" world instead, and the
// worker then sent the transcript to default's model. A malformed snapshot did
// the same. The hook must leave such a session alone: exit 0, no queue entry,
// no start.json, and a log line saying why.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as paths from "@sil/core/paths";
import { closeState } from "@sil/statedb";
import { cleanupHookEnv, makeHookEnv, runHook } from "./helpers.ts";
import type { HookEnv, RunResult } from "./helpers.ts";

const MAIN_TS = new URL("../src/main.ts", import.meta.url).pathname;

let hookEnv: HookEnv;

beforeEach(() => {
  hookEnv = makeHookEnv();
  for (const key of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
    process.env[key] = hookEnv.env[key];
  }
});

afterEach(() => {
  closeState();
  cleanupHookEnv(hookEnv);
});

function writeSnapshotText(text: string): void {
  mkdirSync(paths.stateDir(), { recursive: true });
  writeFileSync(paths.hookSnapshotFile(), text);
}

function repoBoundSnapshot(owned: string): string {
  return JSON.stringify({
    version: 1,
    worlds: [{ name: "work", repos: [owned], nudges_dir: "", rules_file: "", rules_inject: false }],
    worker: { idle_minutes: 10, curriculum_interval_minutes: 60, min_tool_uses: 6, auto_kick: false },
    plugin_root: hookEnv.pluginRoot,
  });
}

function transcriptIn(dir: string): string {
  mkdirSync(dir, { recursive: true });
  const t = `${dir}/transcript.jsonl`;
  writeFileSync(t, `${JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "hi" }] } })}\n`);
  return t;
}

function stop(sessionId: string, cwd: string): RunResult {
  return runHook(MAIN_TS, hookEnv, {
    session_id: sessionId,
    hook_event_name: "Stop",
    stop_hook_active: false,
    transcript_path: transcriptIn(cwd),
    cwd,
  });
}

function queued(sessionId: string): boolean {
  return existsSync(`${paths.queueDir("pending")}/${sessionId}.json`);
}

function hookLog(): string {
  try {
    return readFileSync(paths.logFile("hook"), "utf8");
  } catch {
    return "";
  }
}

describe("hook fails closed on world ownership", () => {
  test("a cwd no world owns, with no catch-all, is not queued", () => {
    const owned = `${hookEnv.root}/owned`;
    const elsewhere = `${hookEnv.root}/elsewhere`;
    mkdirSync(owned, { recursive: true });
    writeSnapshotText(repoBoundSnapshot(owned));

    expect(stop("sess-unowned", elsewhere).exitCode).toBe(0);
    expect(queued("sess-unowned")).toBe(false);
    expect(hookLog()).toContain("Stop skipped: no world owns cwd and no catch-all world exists");

    // Positive control: the same snapshot still queues an owned cwd.
    expect(stop("sess-owned", `${owned}/sub`).exitCode).toBe(0);
    expect(queued("sess-owned")).toBe(true);
    const entry = JSON.parse(readFileSync(`${paths.queueDir("pending")}/sess-owned.json`, "utf8"));
    expect(entry["world"]).toBe("work");
  });

  test("an unowned SessionStart writes no start.json and injects nothing", () => {
    const owned = `${hookEnv.root}/owned`;
    mkdirSync(owned, { recursive: true });
    writeSnapshotText(repoBoundSnapshot(owned));
    const result = runHook(MAIN_TS, hookEnv, { session_id: "sess-start", hook_event_name: "SessionStart", cwd: `${hookEnv.root}/elsewhere` });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("");
    expect(existsSync(`${paths.sessionDir("sess-start")}/start.json`)).toBe(false);
  });

  test("a snapshot that does not parse queues nothing", () => {
    writeSnapshotText("{ torn");
    expect(stop("sess-torn", `${hookEnv.root}/anywhere`).exitCode).toBe(0);
    expect(queued("sess-torn")).toBe(false);
    expect(hookLog()).toContain("Stop skipped: hook snapshot is not valid JSON");
  });

  test("a snapshot whose worlds are not a list queues nothing", () => {
    writeSnapshotText(JSON.stringify({ version: 1, worlds: 5 }));
    expect(stop("sess-bad-worlds", `${hookEnv.root}/anywhere`).exitCode).toBe(0);
    expect(queued("sess-bad-worlds")).toBe(false);
  });

  test("no snapshot at all (before sil init) still uses the default world", () => {
    expect(stop("sess-preinit", `${hookEnv.root}/anywhere`).exitCode).toBe(0);
    expect(queued("sess-preinit")).toBe(true);
  });
});
