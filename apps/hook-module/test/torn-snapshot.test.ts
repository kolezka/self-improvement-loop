// A torn or hand-damaged hook-config.json must not deliver lessons through the
// hooks module. Missing (before `sil init`) is a separate case: the default
// world stands in, so it still delivers.

import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { register, resetForTests } from "../src/register.ts";
import { FakeEngine } from "./fake-engine.ts";

const SESSION = "sess-torn";
type RegisterFn = (on: unknown, options: Record<string, never>) => unknown;

interface Fixture { root: string; state: string; cwd: string; pluginRoot: string; engine: FakeEngine; lesson: string }

let roots: string[] = [];

function fixture(): Fixture {
  const root = mkdtempSync(join(tmpdir(), "sil-torn-"));
  roots.push(root);
  const state = join(root, "state");
  const data = join(root, "data");
  const config = join(root, "config");
  const pluginRoot = join(root, "plugin");
  const cwd = join(root, "repo");
  for (const dir of [state, data, config, join(pluginRoot, "nudges"), cwd, join(state, "inbox", "default")]) mkdirSync(dir, { recursive: true });
  const lesson = join(state, "inbox", "default", "x.json");
  writeFileSync(lesson, `${JSON.stringify({ id: "x", pattern: "x", text: "remember x", created: "2026-01-01" })}\n`, "utf8");
  const engine = new FakeEngine({
    sessionId: SESSION,
    cwd,
    pluginRoot,
    env: { HOME: root, SIL_STATE_DIR: state, SIL_DATA_DIR: data, SIL_CONFIG_DIR: config },
  });
  resetForTests();
  (register as unknown as RegisterFn)(engine.on, {});
  return { root, state, cwd, pluginRoot, engine, lesson };
}

afterEach(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
  roots = [];
});

function goodSnapshot(f: Fixture, world: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: 1,
    worlds: [{ name: "default", repos: [], nudges_dir: "", rules_file: "", rules_inject: false, ...world }],
    worker: {},
    plugin_root: f.pluginRoot,
  });
}

async function injected(f: Fixture, event: "SessionStart" | "UserPromptSubmit"): Promise<string> {
  if (event === "UserPromptSubmit") {
    // UserPromptSubmit delivers only lessons that arrived after session start,
    // measured from the session dir. Seed one dated before the lesson.
    const dir = join(f.state, "sessions", SESSION);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "start.json"), "{}\n");
    const past = new Date("2020-01-01T00:00:00Z");
    utimesSync(join(dir, "start.json"), past, past);
    utimesSync(dir, past, past);
  }
  const payload =
    event === "SessionStart"
      ? { session_id: SESSION, cwd: f.cwd, hook_event_name: event, source: "startup" }
      : { session_id: SESSION, cwd: f.cwd, hook_event_name: event, prompt: "do the thing" };
  const result = (await f.engine.fire(`classic.${event}`, payload, {})) as { additionalContext?: string[] };
  return (result.additionalContext ?? []).join("\n");
}

const DAMAGED: Array<[string, (f: Fixture) => string]> = [
  ["truncated JSON", (f) => goodSnapshot(f).slice(0, 60)],
  ["empty file", () => ""],
  ["wrong-typed lessons_delivery", (f) => goodSnapshot(f, { lessons_delivery: 5 })],
  ["wrong-typed world name", (f) => goodSnapshot(f, { name: 7 })],
  ["wrong-typed repos", (f) => goodSnapshot(f, { repos: "x" })],
  ["worlds not a list", () => JSON.stringify({ version: 1, worlds: { name: "default" } })],
  ["valid JSON, not an object", () => "[]"],
];

describe("hooks module with a damaged snapshot", () => {
  test("positive control: a valid snapshot delivers the lesson", async () => {
    const f = fixture();
    writeFileSync(join(f.state, "hook-config.json"), goodSnapshot(f), "utf8");
    expect(await injected(f, "SessionStart")).toContain("remember x");
  });

  test("positive control: a valid snapshot delivers the lesson on UserPromptSubmit", async () => {
    const f = fixture();
    writeFileSync(join(f.state, "hook-config.json"), goodSnapshot(f), "utf8");
    expect(await injected(f, "UserPromptSubmit")).toContain("remember x");
  });

  for (const [name, text] of DAMAGED) {
    for (const event of ["SessionStart", "UserPromptSubmit"] as const) {
      test(`${name}: ${event} delivers no lesson and leaves the inbox file untouched`, async () => {
        const f = fixture();
        writeFileSync(join(f.state, "hook-config.json"), text(f), "utf8");
        const before = readFileSync(f.lesson, "utf8");
        expect(await injected(f, event)).not.toContain("remember x");
        expect(readFileSync(f.lesson, "utf8")).toBe(before);
      });
    }
  }

  test("missing file is pre-init, not malformed: the default world still delivers", async () => {
    const f = fixture();
    expect(await injected(f, "SessionStart")).toContain("remember x");
  });
});
