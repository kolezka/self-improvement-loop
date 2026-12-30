// The worker re-checks world ownership before a queue entry reaches a model.
// A hook that resolved ownership differently (an older build that fell back
// to "default", a stale or torn snapshot) could queue a session under a world
// that does not own its cwd; the critic then sent that transcript to the wrong
// world's provider. Such an entry must fail terminally with no chat call.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AliasSemanticConfig, LlmConfig, saveLlm, type Config, type QueueEntry, type World } from "@sil/core";
import { closeState } from "@sil/statedb";
import { loadEntry, writeEntry } from "@sil/store";
import { runOnce } from "../src/index.ts";
import { enqueueSession } from "../../openclaw/src/queue.ts";
import { restoreEnv, setSilDirs, writeSampleTranscript } from "../../transcript/test/fixture.ts";

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "sil-worker-owner-"));
  savedEnv = setSilDirs(tmpDir);
  saveLlm(LlmConfig.parse({ endpoints: [{ name: "test", base_url: "http://test" }], active: "test", models: { critic: "test-model" } }));
});

afterEach(() => {
  try {
    closeState();
  } finally {
    restoreEnv(savedEnv);
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

function world(name: string, repos: string[]): World {
  return {
    name,
    llm: "cloud",
    repos,
    target: null,
    layout: { skills_dir: "skills", nudges_dir: "nudges", agents_dir: "agents", rules_file: "RULES.md", ledger: "promotions.json" },
    remote: "none",
    rules_inject: true,
    outline: null,
    llm_config: null,
    claude_config_dir: null, skills_link_dir: null, skill_inventory_dirs: [],
  };
}

function cfg(worlds: World[]): Config {
  return {
    version: 1,
    worlds,
    promotion: {
      threshold: 3,
      per_run_cap: 3,
      max_rule_chars: 500,
      max_total_rule_chars: 12000,
      auto_merge: false,
      retire_after_days: 45,
      observe_min_sessions: 20,
      observe_max_days: 14,
      max_rewords: 2,
      escalate_ratio: 0.9,
    },
    worker: {
      idle_minutes: 10,
      curriculum_interval_minutes: 60,
      curriculum_max_patterns: 6,
      curriculum_max_minutes: 15,
      reflect_max_sessions: 8,
      reflect_max_minutes: 20, reflect_max_age_days: 0,
      min_tool_uses: 1,
      auto_kick: true,
    },
    web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] },
    alias_semantic: AliasSemanticConfig.parse({}), state: { backend: "sqlite", dsn_env: "SIL_STATE_DATABASE_DSN", schema: "sil" },
  };
}

function queue(sessionId: string, cwd: string, worldName: string): void {
  mkdirSync(cwd, { recursive: true });
  const entry: QueueEntry = {
    session_id: sessionId,
    transcript_path: writeSampleTranscript(cwd, sessionId),
    cwd,
    world: worldName,
    git_head: "abc123",
    first_stop: "2026-09-14T10:00:00Z",
    last_stop: "2026-09-14T10:05:00Z",
    stops: 1,
    ended: true,
    tool_uses: 5,
    attempts: 0,
    result: null,
  };
  writeEntry("pending", entry);
}

const ANSWER = JSON.stringify({
  record: true,
  pattern: "some-lesson",
  what_worked: "ok",
  what_failed: "n/a",
  lesson: "do the thing",
  verification: "ran it",
  not_verified: [],
  lesson_short: null,
  confidence: 0.9,
  artifacts_used: [],
  artifacts_helpful: [],
  artifacts_misfired: [],
  rules_relevant: [],
});

describe("worker re-checks world ownership before the critic", () => {
  test("an entry whose cwd the queued world does not own fails with no model call", async () => {
    const work = join(tmpDir, "repos", "work");
    const other = join(tmpDir, "repos", "other");
    const config = cfg([world("work", [work]), world("other", [other])]);

    // Queued under "work", though no world owns the cwd.
    queue("sess-unowned", join(tmpDir, "repos", "nobody"), "work");
    // Queued under "work", but "other" owns this cwd.
    queue("sess-wrong", join(other, "sub"), "work");
    // Positive control: owned by the world it was queued under.
    queue("sess-right", join(work, "sub"), "work");

    const calls: string[] = [];
    const chat = async (...args: unknown[]): Promise<string> => {
      calls.push(JSON.stringify(args).slice(0, 2000));
      return ANSWER;
    };
    const summary = await runOnce(config, { reflect: true, curriculum: false, chat });

    expect(summary.failed.sort()).toEqual(["sess-unowned", "sess-wrong"]);
    expect(summary.reflected).toEqual(["sess-right"]);
    // Only the owned session reached the provider.
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) {
      expect(c).not.toContain("sess-unowned");
      expect(c).not.toContain("sess-wrong");
    }

    const unowned = loadEntry("failed", "sess-unowned");
    expect(unowned?.result).toContain('no world owns cwd');
    expect(unowned?.result).toContain('queued under world "work"');
    const wrong = loadEntry("failed", "sess-wrong");
    expect(wrong?.result).toContain('belongs to world "other", queued under world "work"');
    expect(loadEntry("pending", "sess-unowned")).toBeNull();
  });

  test("a mismatched entry alone never calls the model", async () => {
    const config = cfg([world("work", [join(tmpDir, "repos", "work")])]);
    queue("sess-only", join(tmpDir, "repos", "nobody"), "work");
    let called = 0;
    const chat = async (): Promise<string> => {
      called++;
      return ANSWER;
    };
    const summary = await runOnce(config, { reflect: true, curriculum: false, chat });
    expect(called).toBe(0);
    expect(summary.failed).toEqual(["sess-only"]);
    expect(summary.reflected).toEqual([]);
  });

  // `sil openclaw enqueue --world` and `scan --world` force a world on
  // purpose (docs/OPENCLAW.md). The worker used to re-check ownership from
  // the cwd and fail every such entry terminally, so rescan skipped it too.
  test("an OpenClaw session queued with an explicit world is reflected under that world", async () => {
    const work = join(tmpDir, "repos", "work");
    const other = join(tmpDir, "repos", "other");
    const config = cfg([world("work", [work]), world("other", [other])]);
    const cwd = join(other, "sub");
    mkdirSync(cwd, { recursive: true });
    const file = writeSampleTranscript(cwd, "sess-forced");
    const queued = enqueueSession(config, { agent_id: "a", session_id: "sess-forced", file, cwd, mtime_ms: 0 }, { ended: true, world: "work" });
    expect(queued.world).toBe("work");
    // Positive control: the same mismatch without the explicit choice fails.
    queue("sess-unforced", cwd, "work");

    const summary = await runOnce(config, { reflect: true, curriculum: false, chat: async () => ANSWER });
    expect(summary.reflected).toEqual(["sess-forced"]);
    expect(summary.failed).toEqual(["sess-unforced"]);
    expect(loadEntry("failed", "sess-forced")).toBeNull();
    expect(loadEntry("done", "sess-forced")?.world_forced).toBe(true);
  });

  test("an explicit world that is not configured is refused at enqueue", () => {
    const config = cfg([world("work", [join(tmpDir, "repos", "work")])]);
    const cwd = join(tmpDir, "repos", "work");
    mkdirSync(cwd, { recursive: true });
    const file = writeSampleTranscript(cwd, "sess-typo");
    expect(() => enqueueSession(config, { agent_id: "a", session_id: "sess-typo", file, cwd, mtime_ms: 0 }, { world: "wrok" })).toThrow(
      'unknown world: "wrok"',
    );
    expect(loadEntry("pending", "sess-typo")).toBeNull();
  });
});
