import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { AliasSemanticConfig, Config as ConfigSchema, fsx, LlmConfig, LockHeld, paths, ProviderError, saveLlm, type Config, type QueueEntry, type World } from "@sil/core";
import { appendRecord, closeState, readRecords } from "@sil/statedb";
import { insertLogRow, openState, StoredRecord, withDeletePermit } from "@sil/statedb/testing";
import { setTrimBoundsForTest } from "@sil/feedback/testing";
import { entryPath, listQueue, loadEntry, setQueueCleared, writeEntry } from "@sil/store";
import { countToolUses } from "@sil/transcript";
import {
  ABANDONED_AFTER_DAYS,
  curriculumBudget,
  eligible,
  Lock,
  listOperatorRequests,
  MAX_ATTEMPTS,
  moveToTerminal,
  pruneQueueBucket,
  reapStaleSessionDirs,
  runOnce,
  status as workerStatus,
  STATUS_SUMMARY_IDS,
  submitOperatorRequest,
} from "../src/index.ts";
import { setSilDirs, restoreEnv, writeSampleTranscript } from "../../transcript/test/fixture.ts";
import { sessionLock, upsertStopQueue } from "../../../apps/hook/src/queue.ts";
import { cmdQueueRequeue } from "../../../apps/cli/src/commands/queue.ts";
import { enqueueStoreSession } from "../../openclaw/src/queue.ts";
import { agentStoreFile } from "../../openclaw/src/store.ts";
import { buildStore } from "../../openclaw/test/fixtures/store.ts";
import { initTarget } from "../../curriculum/test/fixtures.ts";

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "sil-worker-"));
  savedEnv = setSilDirs(tmpDir);
});

afterEach(() => {
  try {
    closeState();
  } finally {
    restoreEnv(savedEnv);
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

function prepareEnv(): void {
  saveLlm(LlmConfig.parse({ endpoints: [{ name: "test", base_url: "http://test" }], active: "test", models: { critic: "test-model" } }));
}

function writePending(
  sessionId: string,
  opts: { ended: boolean; transcriptOk?: boolean; toolUses?: number; world?: string },
): QueueEntry {
  const cwd = join(tmpDir, sessionId);
  const transcriptOk = opts.transcriptOk ?? true;
  const transcriptPath = transcriptOk ? writeSampleTranscript(cwd, sessionId) : join(cwd, "missing.jsonl");
  const entry: QueueEntry = {
    session_id: sessionId,
    transcript_path: transcriptPath,
    cwd,
    world: opts.world ?? "default",
    git_head: "abc123",
    first_stop: "2026-09-14T10:00:00Z",
    last_stop: "2026-09-14T10:05:00Z",
    stops: 1,
    ended: opts.ended,
    tool_uses: opts.toolUses ?? 5,
    attempts: 0,
    result: null,
  };
  writeEntry("pending", entry);
  return entry;
}

function goodAnswer(): string {
  return JSON.stringify({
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
}

async function goodChat(): Promise<string> {
  return goodAnswer();
}

function world(name = "default"): World {
  return {
    name,
    llm: "cloud",
    repos: [],
    target: null,
    layout: { skills_dir: "skills", nudges_dir: "nudges", agents_dir: "agents", rules_file: "RULES.md", ledger: "promotions.json" },
    remote: "none",
    rules_inject: true,
    outline: null,
    llm_config: null, claude_config_dir: null, skills_link_dir: null, skill_inventory_dirs: [],
  };
}

function cfg(opts: { idleMinutes?: number; minToolUses?: number; maxPatterns?: number; maxMinutes?: number; maxSessions?: number; maxAgeDays?: number } = {}): Config {
  return {
    version: 1,
    worlds: [world()],
    promotion: { threshold: 3, per_run_cap: 3, max_rule_chars: 500,
    max_total_rule_chars: 12000, auto_merge: false, retire_after_days: 45, observe_min_sessions: 20, observe_max_days: 14, max_rewords: 2, escalate_ratio: 0.9 },
    worker: { idle_minutes: opts.idleMinutes ?? 10, curriculum_interval_minutes: 60, curriculum_max_patterns: opts.maxPatterns ?? 6, curriculum_max_minutes: opts.maxMinutes ?? 15, reflect_max_sessions: opts.maxSessions ?? 8, reflect_max_minutes: 20, reflect_max_age_days: opts.maxAgeDays ?? 0, min_tool_uses: opts.minToolUses ?? 1, auto_kick: true },
    web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] },
    alias_semantic: AliasSemanticConfig.parse({}), state: { backend: "sqlite", dsn_env: "SIL_STATE_DATABASE_DSN", schema: "sil" },
  };
}

describe("curriculum budget", () => {
  test("the worker maps its config onto the tick's count and deadline", () => {
    expect(curriculumBudget(cfg(), 1_000)).toEqual({ maxAttempts: 6, deadline: 1_000 + 15 * 60_000 });
    expect(curriculumBudget(cfg({ maxPatterns: 2, maxMinutes: 0 }), 1_000)).toEqual({ maxAttempts: 2, deadline: undefined });
  });
});

// --- run_once: eligible entry ------------------------------------------------

test("operator requests do not take every turn before reflection work", async () => {
  prepareEnv();
  initTarget(world());
  // Newest first: the one written last is reflected first.
  writePending("sess-second", { ended: true });
  writePending("sess-first", { ended: true });
  utimesSync(loadEntry("pending", "sess-second")!.transcript_path, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  for (let i = 0; i < 6; i++) {
    submitOperatorRequest({ id: `11111111-2222-4333-8444-55555555555${i}`, world: "default", pattern: "absent", kind: "retire", live_state: "a".repeat(64) });
  }
  const queuedDuringReflection: number[] = [];
  const summary = await runOnce(cfg(), { curriculum: false, chat: async () => {
    queuedDuringReflection.push(listOperatorRequests("default").filter((row) => row.state === "queued").length);
    return goodAnswer();
  } });
  expect(summary.reflected).toEqual(["sess-first", "sess-second"]);
  expect(queuedDuringReflection).toEqual([4, 2]);
  expect(listOperatorRequests("default").map((row) => row.state)).toEqual(Array(6).fill("stale"));
});

describe("runOnce eligible entry", () => {
  test("moves an eligible entry to done", async () => {
    prepareEnv();
    writePending("sess-good", { ended: true });

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toEqual(["sess-good"]);
    expect(summary.failed).toEqual([]);
    expect(loadEntry("pending", "sess-good")).toBeNull();
    const done = loadEntry("done", "sess-good");
    expect(done).not.toBeNull();
    expect(done!.result?.startsWith("recorded:")).toBe(true);
  });

  test("a broken reflect-run log does not fail a critic run that already succeeded", async () => {
    if (process.getuid?.() === 0) return; // root ignores file permissions
    prepareEnv();
    writePending("sess-good", { ended: true });
    const usageDir = join(paths.stateDir(), "usage");
    mkdirSync(usageDir, { recursive: true });
    chmodSync(usageDir, 0o000);
    try {
      const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

      expect(summary.reflected).toEqual(["sess-good"]);
      expect(summary.failed).toEqual([]);
      const done = loadEntry("done", "sess-good");
      expect(done).not.toBeNull();
      expect(done!.result?.startsWith("recorded:")).toBe(true);

      chmodSync(usageDir, 0o755);
      const workerLog = readFileSync(paths.logFile("worker"), "utf8");
      expect(workerLog).toContain("reflect-run-log-failed");
    } finally {
      chmodSync(usageDir, 0o755);
    }
  });
});

describe("runOnce non-idle non-ended entry", () => {
  test("leaves the entry pending and its session dir intact", async () => {
    prepareEnv();
    writePending("sess-fresh", { ended: false });
    const sessionDir = paths.sessionDir("sess-fresh");
    mkdirSync(sessionDir, { recursive: true });
    writeFileSync(join(sessionDir, "start.json"), "{}", "utf8");

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.skipped).toEqual(["sess-fresh"]);
    expect(summary.reflected).toEqual([]);
    expect(loadEntry("pending", "sess-fresh")).not.toBeNull();
    expect(existsSync(sessionDir)).toBe(true);
  });
});

describe("runOnce missing transcript", () => {
  // A session whose transcript is not on disk carries nothing to reflect on,
  // and that is not an error of the loop: `claude --print
  // --no-session-persistence` (what tools like jean use for their helper runs)
  // never writes one. Such an entry leaves the queue as skipped, so `failed`
  // keeps meaning "reflection was attempted and broke".
  test("retires the entry as skipped, not failed", async () => {
    prepareEnv();
    writePending("sess-no-transcript", { ended: true, transcriptOk: false });

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.failed).toEqual([]);
    expect(summary.skipped).toEqual(["sess-no-transcript"]);
    expect(loadEntry("pending", "sess-no-transcript")).toBeNull();
    expect(loadEntry("failed", "sess-no-transcript")).toBeNull();
    const done = loadEntry("done", "sess-no-transcript");
    expect(done).not.toBeNull();
    expect(done!.result).toContain("not persisted");
  });
});

describe("runOnce reflection budget", () => {
  // One pass walks every pending entry and each costs a provider session. A
  // backlog put back in line by `sil queue requeue` (50 sessions in one go)
  // would hold the worker lock for hours, and the next hourly run would find
  // the lock held and do nothing.
  test("stops after its session budget and leaves the rest pending", async () => {
    prepareEnv();
    for (const id of ["sess-a", "sess-b", "sess-c"]) writePending(id, { ended: true });

    const summary = await runOnce(cfg({ maxSessions: 2 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toHaveLength(2);
    // Not skipped: nothing was decided about them, they wait for the next pass.
    expect(summary.skipped).toEqual([]);
    expect(listQueue("pending")).toHaveLength(1);
    expect(readFileSync(paths.logFile("worker"), "utf8")).toContain("over the reflection budget of 2 session(s)");
  });

  test("a zero budget leaves the pass unbounded", async () => {
    prepareEnv();
    for (const id of ["sess-a", "sess-b", "sess-c"]) writePending(id, { ended: true });

    const summary = await runOnce(cfg({ maxSessions: 0 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toHaveLength(3);
    expect(listQueue("pending")).toHaveLength(0);
  });
});

describe("runOnce order and age limit", () => {
  const daysAgo = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString();
  function queued(id: string, days: number): QueueEntry {
    const at = daysAgo(days);
    const entry = { ...writePending(id, { ended: true }), first_stop: at, last_stop: at };
    writeEntry("pending", entry);
    utimesSync(entry.transcript_path, new Date(at), new Date(at));
    return entry;
  }

  test("reflects the newest sessions first, whatever their ids", async () => {
    prepareEnv();
    queued("a-oldest", 5);
    queued("b-newest", 1);
    queued("c-middle", 3);

    const summary = await runOnce(cfg({ maxSessions: 2 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toEqual(["b-newest", "c-middle"]);
    expect(listQueue("pending").map((e) => e.session_id)).toEqual(["a-oldest"]);
  });

  test("orders an OpenClaw session by the store's time, not by when it was queued", async () => {
    prepareEnv();
    writeEntry("pending", { ...queued("a-stale", 1), transcript_path: "openclaw://main/a-stale", transcript_updated_at: Date.now() - 6 * 86_400_000 });
    queued("b-newer", 2);

    const summary = await runOnce(cfg({ maxSessions: 1 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toEqual(["b-newer"]);
  });

  test("closes sessions past the age limit even when the budget is spent", async () => {
    prepareEnv();
    queued("a-new", 1);
    queued("b-waits", 13);
    queued("c-old", 15);
    let calls = 0;
    const summary = await runOnce(cfg({ maxSessions: 1, maxAgeDays: 14 }), {
      reflect: true, curriculum: false, chat: async () => { calls += 1; return goodAnswer(); },
    });

    expect(summary.reflected).toEqual(["a-new"]);
    expect(calls).toBe(1);
    expect(summary.expired).toBe(1);
    expect(listQueue("pending").map((e) => e.session_id)).toEqual(["b-waits"]);
    expect(loadEntry("done", "c-old")!.result).toBe("skipped: older than reflect_max_age_days");
  });

  test("takes the age of a Claude Code session from its transcript, not from the queue", async () => {
    prepareEnv();
    // Resumed: written to since, no Stop yet.
    const resumed = queued("a-resumed", 15);
    utimesSync(resumed.transcript_path, new Date(), new Date());
    // Closed without another turn: SessionEnd queued the old transcript as of now.
    const closed = queued("b-closed", 15);
    writeEntry("pending", { ...closed, last_stop: new Date().toISOString() });

    const summary = await runOnce(cfg({ maxAgeDays: 14 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toEqual(["a-resumed"]);
    expect(loadEntry("done", "b-closed")!.result).toBe("skipped: older than reflect_max_age_days");
  });

  test("closes an entry whose date cannot be read", async () => {
    prepareEnv();
    writeEntry("pending", { ...queued("a-undated", 1), transcript_path: "openclaw://main/a-undated", last_stop: "not a date" });
    const summary = await runOnce(cfg({ maxAgeDays: 14 }), { reflect: true, curriculum: false, chat: goodChat });
    expect(summary.expired).toBe(1);
    expect(listQueue("pending")).toEqual([]);
  });

  test("completes a reflection cut off by a crash instead of closing the session for its age", async () => {
    prepareEnv();
    const old = queued("a-cut", 15);
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    closeState();
    const db = openState();
    db.transaction(() => withDeletePermit(db, () => db.run("DELETE FROM log_records WHERE stream = 'reflect_runs'")))();
    closeState();
    rmSync(entryPath("done", "a-cut"), { force: true });
    writeEntry("pending", old);
    queued("b-new", 1);
    queued("c-second", 2);

    await runOnce(cfg({ maxSessions: 1, maxAgeDays: 14 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(loadEntry("done", "a-cut")!.result).toContain("recorded its reflect run");
    expect(loadEntry("pending", "c-second")).not.toBeNull();
  });

  test("closes nothing for age by default", async () => {
    prepareEnv();
    queued("a-old", 400);
    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    expect(summary.reflected).toEqual(["a-old"]);
    expect(summary.expired).toBeUndefined();
  });

  test("applies a deferred result behind the budget instead of closing the session for its age", async () => {
    prepareEnv();
    queued("a-new", 1);
    const old = queued("b-deferred", 15);
    fsx.writeJson(join(paths.sessionDir("b-deferred"), "finalize-deferred.json"), { entry: old, to: "done", result: "recorded:some-lesson" });
    // Spends the budget before the deferred session is reached.
    queued("a-second", 2);

    await runOnce(cfg({ maxSessions: 1, maxAgeDays: 14 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(loadEntry("done", "b-deferred")!.result).toBe("recorded:some-lesson");
    expect(loadEntry("pending", "a-second")).not.toBeNull();
  });
});

describe("runOnce entry below min_tool_uses", () => {
  // The entry used to stay pending for ever: `eligible` returned a soft
  // "below min_tool_uses", so every run re-read the transcript and the queue
  // never drained (482 of 487 pending entries were in this state).
  test("retires an ended entry to done and reaps its session dir", async () => {
    prepareEnv();
    writePending("sess-tiny", { ended: true, toolUses: 0 });
    const sessionDir = paths.sessionDir("sess-tiny");
    mkdirSync(sessionDir, { recursive: true });
    writeFileSync(join(sessionDir, "start.json"), "{}", "utf8");

    const summary = await runOnce(cfg({ minToolUses: 99 }), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.skipped).toEqual(["sess-tiny"]);
    expect(loadEntry("pending", "sess-tiny")).toBeNull();
    const done = loadEntry("done", "sess-tiny");
    expect(done).not.toBeNull();
    expect(done!.result).toBe("skipped: below min_tool_uses");
    expect(existsSync(join(sessionDir, "start.json"))).toBe(false);
  });
});

describe("runOnce entry whose session already has a reflection", () => {
  // The reflection is written first and the queue entry moves after it. A
  // crash between the two leaves the entry pending, and a second reflection
  // for one session counts twice against the promotion threshold.
  test("moves the entry on without writing a second reflection", async () => {
    prepareEnv();
    const entry = writePending("sess-twice", { ended: true });
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    const files = () => readdirSync(paths.reflectionsDir("default")).filter((n) => n.endsWith(".md"));
    expect(files()).toHaveLength(1);

    writeEntry("pending", entry);
    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(files()).toHaveLength(1);
    expect(summary.reflected).toEqual([]);
    expect(summary.skipped).toEqual(["sess-twice"]);
    expect(loadEntry("pending", "sess-twice")).toBeNull();
    expect(loadEntry("done", "sess-twice")!.result).toContain("already");
  });

  // Regression: the reflection file is written before its feedback lines, its
  // inbox lesson and the reflect run. A crash in between used to end as "done"
  // on the next pass with all three lost for good.
  test("completes an interrupted reflection once, and a finished duplicate adds nothing", async () => {
    prepareEnv();
    const richChat = async (): Promise<string> =>
      JSON.stringify({
        ...JSON.parse(goodAnswer()),
        lesson_short: "check the thing first",
        artifacts_used: ["skill:foo", "skill:bar"],
        artifacts_helpful: ["skill:foo"],
        artifacts_misfired: [{ ref: "skill:bar", reason: "fired on the wrong file" }],
        rules_relevant: ["verify-first"],
      });
    const entry = writePending("sess-cut", { ended: true });
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: richChat });

    const strip = (rows: Record<string, unknown>[]) => rows.map(({ ts: _ts, ...rest }) => rest);
    const snapshot = () => ({
      critic: strip(readRecords("critic", "tolerant").records),
      runs: strip(readRecords("reflect_runs", "tolerant").records),
      inbox: readdirSync(paths.inboxDir("default")).filter((n) => n.endsWith(".json")),
      reflections: readdirSync(paths.reflectionsDir("default")).filter((n) => n.endsWith(".md")),
    });
    const normal = snapshot();
    expect(normal.critic).toHaveLength(5);
    expect(normal.runs).toHaveLength(1);
    expect(normal.inbox).toHaveLength(1);
    expect(normal.reflections).toHaveLength(1);

    // The crash: the reflection is on disk, nothing written after it is.
    closeState();
    const db = openState();
    db.transaction(() => withDeletePermit(db, () => db.run("DELETE FROM log_records WHERE stream IN ('critic', 'reflect_runs')")))();
    closeState();
    rmSync(join(paths.inboxDir("default"), normal.inbox[0]!));
    rmSync(entryPath("done", "sess-cut"), { force: true });
    writeEntry("pending", entry);

    let chatCalls = 0;
    const countingChat = async (): Promise<string> => {
      chatCalls += 1;
      return richChat();
    };
    const completed = await runOnce(cfg(), { reflect: true, curriculum: false, chat: countingChat });
    expect(chatCalls).toBe(0);
    expect(completed.skipped).toEqual(["sess-cut"]);
    expect(snapshot()).toEqual(normal);
    expect(loadEntry("done", "sess-cut")!.result).toContain("replayed 5 feedback line(s)");

    // A finished duplicate: everything is on record, nothing is written again.
    writeEntry("pending", entry);
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: countingChat });
    expect(chatCalls).toBe(0);
    expect(snapshot()).toEqual(normal);
    expect(loadEntry("done", "sess-cut")!.result).toBe("done: a reflection for this session already exists");
  });

  // Recovery reads this machine's own evidence only. On a sync curator, a
  // peer's reflect run for a session of the same name must not stand in for
  // the local record the crash lost.
  test("a peer's reflect run does not satisfy interrupted-reflection recovery on the curator", async () => {
    prepareEnv();
    const curator: Config = { ...cfg(), worlds: [{ ...world(), remote: "push", sync: { enabled: true, machine_id: "desktop", push_interval_minutes: 30, curator: true } }] };
    const entry = writePending("sess-cut", { ended: true });
    await runOnce(curator, { reflect: true, curriculum: false, chat: goodChat });
    expect(readRecords("reflect_runs", "tolerant").records).toHaveLength(1);

    closeState();
    const db = openState();
    db.transaction(() => withDeletePermit(db, () => db.run("DELETE FROM log_records WHERE stream IN ('critic', 'reflect_runs')")))();
    closeState();
    rmSync(entryPath("done", "sess-cut"), { force: true });
    const peerRuns = join(paths.syncDir("default"), "machines", "laptop", "events", "reflect_runs");
    mkdirSync(peerRuns, { recursive: true });
    const run = { ts: new Date(Date.now() + 60_000).toISOString(), world: "default", session_id: "sess-cut", recorded: true, pattern: "some-lesson", _src: { machine: "laptop", row: 1 } };
    writeFileSync(join(peerRuns, "00000001.jsonl"), `${JSON.stringify(run)}\n`);
    writeEntry("pending", entry);

    await runOnce(curator, { reflect: true, curriculum: false, chat: goodChat });

    expect(loadEntry("done", "sess-cut")!.result).toContain("recorded its reflect run");
    expect(readRecords("reflect_runs", "tolerant").records.map((r) => r["session_id"])).toEqual(["sess-cut"]);
  });

  // `claude --resume` keeps the session id and appends to the same transcript,
  // so the queue entry for the resumed work is new while the id is old. Skipping
  // on the id alone would drop every lesson a resumed session ever produces.
  test("reflects again when the entry is newer than the reflection", async () => {
    prepareEnv();
    const entry = writePending("sess-resumed", { ended: true });
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    const files = () => readdirSync(paths.reflectionsDir("default")).filter((n) => n.endsWith(".md"));
    expect(files()).toHaveLength(1);

    const later = new Date(Date.now() + 60_000).toISOString();
    writeEntry("pending", { ...entry, first_stop: later, last_stop: later });
    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toEqual(["sess-resumed"]);
    expect(files()).toHaveLength(2);
  });
});

describe("runOnce status file", () => {
  // worker.status is polled every 5 s by the web UI. A backlog pass wrote one
  // session id per entry, which grew the file to 19 KB.
  test("keeps a sample of session ids plus the full counts", async () => {
    prepareEnv();
    const total = STATUS_SUMMARY_IDS + 5;
    for (let i = 0; i < total; i++) writePending(`sess-many-${i}`, { ended: true, toolUses: 0 });

    const summary = await runOnce(cfg({ minToolUses: 99 }), { reflect: true, curriculum: false, chat: goodChat });
    expect(summary.skipped).toHaveLength(total);

    const raw = workerStatus() as unknown as {
      last_summary: { skipped: string[]; counts: { skipped: number } };
    };
    expect(raw.last_summary.skipped).toHaveLength(STATUS_SUMMARY_IDS);
    expect(raw.last_summary.counts.skipped).toBe(total);
  });
});

describe("runOnce run marker", () => {
  // worker_runs (history.series) reads this line to chart worker activity over
  // time; the worker status only ever holds the latest pass.
  test("logs exactly one action=run line per pass, counts matching the worker status", async () => {
    prepareEnv();
    writePending("sess-good", { ended: true });
    writePending("sess-no-transcript", { ended: true, transcriptOk: false });

    await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    const lines = readFileSync(paths.logFile("worker"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as Record<string, unknown>);
    const runLines = lines.filter((l) => l["action"] === "run");
    expect(runLines).toHaveLength(1);

    const status = workerStatus() as unknown as {
      last_summary: { counts: { reflected: number; failed: number; skipped: number } };
    };
    expect(runLines[0]).toMatchObject({
      action: "run",
      reflected: status.last_summary.counts.reflected,
      failed: status.last_summary.counts.failed,
      skipped: status.last_summary.counts.skipped,
    });
    expect(status.last_summary.counts.reflected).toBe(1);
    expect(status.last_summary.counts.skipped).toBe(1);
  });
});

describe("runOnce usage events", () => {
  const workerLines = (): Record<string, unknown>[] =>
    readFileSync(paths.logFile("worker"), "utf8")
      .split("\n")
      .filter((l) => l.length > 0)
      .map((l) => JSON.parse(l) as Record<string, unknown>);

  // The legacy file here held 15.4 MB, 89% of it hook_run lines that no
  // scorecard reads, and every rebuild parsed all of it.
  test("imports a legacy event log and compacts its rows", async () => {
    prepareEnv();
    const events = paths.usageEventsFile();
    for (let i = 0; i < 600; i++) {
      fsx.appendJsonl(events, { ts: fsx.nowIso(), session_id: `s${i}`, world: "default", kind: "hook_run", ref: "hook:PreToolUse" });
    }
    fsx.appendJsonl(events, { ts: fsx.nowIso(), session_id: "s-keep", world: "default", kind: "skill", ref: "skill:kept-thing" });

    await runOnce(cfg(), { reflect: false, curriculum: false, chat: goodChat });

    expect(existsSync(events)).toBe(false);
    const kept = readRecords("usage_events", "strict").records;
    expect(kept.map((r) => r["ref"])).toEqual(["skill:kept-thing"]);
    expect(workerLines()).toContainEqual(expect.objectContaining({ action: "compact_usage_events", result: "dropped 600" }));
    // Nothing past a bound: no trim line.
    expect(workerLines().some((l) => l["action"] === "trim_streams")).toBe(false);
  });

  test("trims hook runs past their bound and logs the counts", async () => {
    prepareEnv();
    const db = openState();
    db.run("BEGIN IMMEDIATE");
    for (let i = 0; i < 40002; i++) insertLogRow(db, "hook_runs", StoredRecord.fromRecord({ i }), "r", null, null);
    db.run("COMMIT");

    await runOnce(cfg(), { reflect: false, curriculum: false, chat: goodChat });

    expect((openState().query("SELECT count(*) AS n FROM log_records WHERE stream = 'hook_runs'").get() as { n: number }).n).toBe(40000);
    const trim = workerLines().find((l) => l["action"] === "trim_streams");
    expect(trim?.["result"]).toEqual({ hook_runs: 2, nudge_fires: 0, payload_samples: {}, sync_state_errors: {} });
  });

  test("keeps nudge fires of a synced world that are not exported yet", async () => {
    prepareEnv();
    setTrimBoundsForTest({ nudge_fires: 5 });
    try {
      for (let i = 0; i < 10; i++) appendRecord("nudge_fires", { ts: new Date().toISOString(), world: "default", pattern: `p${i}` });
      const config = cfg();
      config.worlds = [{ ...world(), sync: { enabled: true, machine_id: "desktop", push_interval_minutes: 30, curator: false } }];
      await runOnce(config, { reflect: false, curriculum: false, chat: goodChat });
      expect((openState().query("SELECT count(*) AS n FROM log_records WHERE stream = 'nudge_fires'").get() as { n: number }).n).toBe(10);
    } finally {
      setTrimBoundsForTest(null);
    }
  });

  test("a compaction that fails is logged and the run goes on", async () => {
    prepareEnv();
    const events = paths.usageEventsFile();
    fsx.appendJsonl(events, { ts: fsx.nowIso(), session_id: "s1", world: "default", kind: "skill", ref: "skill:x" });
    chmodSync(events, 0o000);
    try {
      await runOnce(cfg(), { reflect: false, curriculum: false, chat: goodChat });
    } finally {
      for (const p of [events, `${events}.importing`]) if (existsSync(p)) chmodSync(p, 0o600);
    }
    const lines = workerLines();
    const compact = lines.find((l) => l["action"] === "compact_usage_events");
    expect(String(compact?.["result"])).toStartWith("failed: the usage log cannot be compacted (");
    expect(lines.some((l) => l["action"] === "run")).toBe(true);
  });
});

describe("runOnce lock held", () => {
  test("returns a locked summary and leaves the entry untouched", async () => {
    prepareEnv();
    writePending("sess-locked", { ended: true });

    const lock = new Lock();
    lock.acquire();
    try {
      const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
      expect(summary.locked).toBe(true);
      expect(summary.reflected).toEqual([]);
      expect(summary.failed).toEqual([]);
    } finally {
      lock.release();
    }
    expect(loadEntry("pending", "sess-locked")).not.toBeNull();
  });
});

describe("runOnce survives a chat exception", () => {
  test("fails the bad session and reflects the good one", async () => {
    prepareEnv();
    writePending("sess-bad", { ended: true });
    writePending("sess-good", { ended: true });

    const flakyChat = async (_role: string, messages: unknown): Promise<string> => {
      const content = JSON.stringify(messages);
      if (content.includes("sess-bad")) throw new Error("boom");
      return goodAnswer();
    };

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: flakyChat });

    expect(summary.failed).toContain("sess-bad");
    expect(summary.reflected).toContain("sess-good");
    const failed = loadEntry("failed", "sess-bad");
    expect(failed).not.toBeNull();
    expect(failed!.result).toContain("boom");
    expect(loadEntry("done", "sess-good")).not.toBeNull();
  });
});

// --- eligible() ----------------------------------------------------------------

describe("eligible", () => {
  test("true for an ended entry with enough tool uses", () => {
    prepareEnv();
    const entry = writePending("sess-e", { ended: true, toolUses: 3 });
    const [ok, reason] = eligible(entry, cfg(), new Date());
    expect(ok).toBe(true);
    expect(reason).toBe("eligible");
  });

  // An ended session cannot gain tool uses, so the verdict is terminal
  // ("skipped:"). Before this, such an entry stayed pending and every worker
  // run re-read its transcript.
  test("terminal skip below min_tool_uses for an ended entry", () => {
    prepareEnv();
    const entry = writePending("sess-e2", { ended: true, toolUses: 0 });
    const [ok, reason] = eligible(entry, cfg({ minToolUses: 99 }), new Date());
    expect(ok).toBe(false);
    expect(reason).toBe("skipped: below min_tool_uses");
  });

  test("soft skip below min_tool_uses while the session can still come back", () => {
    prepareEnv();
    const entry = writePending("sess-e2b", { ended: false, toolUses: 0 });
    // Idle past idle_minutes but young enough to resume and pass the bar.
    const later = new Date(Date.now() + 20 * 60_000);
    const [ok, reason] = eligible(entry, cfg({ idleMinutes: 10, minToolUses: 99 }), later);
    expect(ok).toBe(false);
    expect(reason).toBe("below min_tool_uses");
  });

  test("terminal skip below min_tool_uses once the transcript is abandoned", () => {
    prepareEnv();
    const entry = writePending("sess-e2c", { ended: false, toolUses: 0 });
    const muchLater = new Date(Date.now() + (ABANDONED_AFTER_DAYS * 86_400_000 + 3_600_000));
    const [ok, reason] = eligible(entry, cfg({ idleMinutes: 10, minToolUses: 99 }), muchLater);
    expect(ok).toBe(false);
    expect(reason).toBe("skipped: below min_tool_uses");
  });

  // The hook count lags the transcript: SessionEnd marks a session ended
  // without scanning it. Retiring is final, so the file decides, not the
  // stored number.
  test("counts the transcript before retiring an entry whose stored count is stale", () => {
    prepareEnv();
    const entry = writePending("sess-e2d", { ended: true, toolUses: 1 });
    const real = countToolUses(entry.transcript_path);
    expect(real).toBeGreaterThan(1);
    const [ok, reason] = eligible(entry, cfg({ minToolUses: real }), new Date());
    expect(ok).toBe(true);
    expect(reason).toBe("eligible");
  });

  test("true when the transcript has been idle long enough", () => {
    prepareEnv();
    const entry = writePending("sess-e3", { ended: false, toolUses: 3 });
    const future = new Date(Date.now() + 20 * 60_000);
    const [ok] = eligible(entry, cfg({ idleMinutes: 10, minToolUses: 1 }), future);
    expect(ok).toBe(true);
  });
});

// --- Lock ------------------------------------------------------------------------

describe("Lock", () => {
  test("reclaims a lock whose recorded pid is dead", () => {
    prepareEnv();
    const lockPath = paths.workerLockFile();
    fsx.ensureDir(join(lockPath, ".."));
    writeFileSync(lockPath, "999999999", "utf8"); // a pid that cannot exist

    const lock = new Lock();
    expect(() => lock.acquire()).not.toThrow();
    lock.release();
  });

  test("a second acquire without a release is refused", () => {
    prepareEnv();
    const first = new Lock();
    first.acquire();
    try {
      expect(() => new Lock().acquire()).toThrow(LockHeld);
    } finally {
      first.release();
    }
    expect(() => new Lock().acquire()).not.toThrow();
    new Lock().release();
  });

  /** Write a crashed worker's lock file and return its path. */
  function writeCrashedLock(): string {
    const lockPath = paths.workerLockFile();
    fsx.ensureDir(join(lockPath, ".."));
    writeFileSync(lockPath, "999999999", "utf8"); // a pid that cannot exist
    return lockPath;
  }

  // The invariant the reclaim path rests on: removing a crashed lock is done by
  // one process at a time. Deciding the winner by timing let two of them hold.
  test("a reclaimer that loses the reclaim mutex does not take the lock", () => {
    prepareEnv();
    const lockPath = writeCrashedLock();
    writeFileSync(`${lockPath}.reclaim`, "4194303", "utf8"); // another process is mid-reclaim

    expect(() => new Lock().acquire()).toThrow(LockHeld);
    expect(readFileSync(lockPath, "utf8")).toBe("999999999");
    expect(existsSync(`${lockPath}.reclaim`)).toBe(true); // the loser does not clear it
  });

  test("an abandoned reclaim mutex does not block the reclaim forever", () => {
    prepareEnv();
    const lockPath = writeCrashedLock();
    const mutex = `${lockPath}.reclaim`;
    writeFileSync(mutex, "4194303", "utf8");
    const longAgo = (Date.now() - 600_000) / 1000;
    utimesSync(mutex, longAgo, longAgo);

    const lock = new Lock();
    expect(() => lock.acquire()).not.toThrow();
    expect(Lock.held()).toBe(true);
    expect(existsSync(mutex)).toBe(false);
    lock.release();
  });

  test("a live lock is never unlinked by a reclaimer", () => {
    prepareEnv();
    const first = new Lock();
    first.acquire();
    try {
      expect(() => new Lock().acquire()).toThrow(LockHeld);
      expect(readFileSync(paths.workerLockFile(), "utf8")).toBe(String(process.pid));
    } finally {
      first.release();
    }
  });

  test("a successful reclaim leaves no mutex behind", () => {
    prepareEnv();
    const lockPath = writeCrashedLock();

    const lock = new Lock();
    lock.acquire();
    expect(existsSync(`${lockPath}.reclaim`)).toBe(false);
    lock.release();
  });

  test("release leaves nothing that reads as held", () => {
    prepareEnv();
    const lock = new Lock();
    lock.acquire();
    lock.release();
    expect(Lock.held()).toBe(false);
    expect(existsSync(paths.workerLockFile())).toBe(false);
  });

  const RACERS = 8;

  /** `RACERS` processes calling acquire() at once. Each holds past the others'
   * attempts, so a second "ok" means two of them owned the lock at the same
   * time. */
  async function race(): Promise<string[]> {
    const src = join(import.meta.dir, "..", "src", "index.ts");
    // They all spin to the same wall-clock instant before calling acquire().
    // Left to their own start times, bun's startup spread is wider than the
    // window being tested and the processes never actually overlap: measured,
    // the unlink-then-create reclaim failed 2 runs in 6 unsynchronised and 6 in
    // 6 once they start together.
    const startAt = Date.now() + 2000;
    const program =
      `import { Lock } from ${JSON.stringify(src)};\nimport { paths } from "@sil/core";\n` +
      `if (!paths.workerLockFile().startsWith(${JSON.stringify(tmpDir)})) throw new Error("child escaped the test dir");\n` +
      `while (Date.now() < ${startAt}) {}\n` +
      'try { new Lock().acquire(); console.log("ok"); } catch { console.log("held"); }\n' +
      "await Bun.sleep(900);\n";

    // The env is passed explicitly. Measured: a child does NOT inherit
    // `process.env` mutations made after start, so without this the children
    // race on the operator's real worker lock instead of the test's.
    const env = { ...process.env, SIL_STATE_DIR: process.env["SIL_STATE_DIR"]! };
    const kids = Array.from({ length: RACERS }, () =>
      Bun.spawn(["bun", "-e", program], { env, stdout: "pipe", stderr: "pipe" }),
    );
    const outputs = await Promise.all(kids.map(async (kid) => (await new Response(kid.stdout).text()).trim()));
    await Promise.all(kids.map((kid) => kid.exited));
    return outputs;
  }

  test(
    "processes racing for a free lock produce exactly one holder",
    async () => {
      prepareEnv();

      const outputs = await race();

      expect(outputs.filter((o) => o === "ok")).toHaveLength(1);
      expect(outputs.filter((o) => o === "held")).toHaveLength(RACERS - 1);
    },
    20_000,
  );

  test(
    "processes racing to reclaim a crashed lock produce exactly one holder",
    async () => {
      // The sharp case, and the one measured failing: every process sees a dead
      // pid, so every one of them takes the reclaim path at once. Reclaiming by
      // unlink-then-create, each removed the file another had just written and
      // two came away believing they held the lock.
      prepareEnv();
      const lockPath = paths.workerLockFile();
      fsx.ensureDir(join(lockPath, ".."));
      writeFileSync(lockPath, "999999999", "utf8"); // a crashed worker's pid

      const outputs = await race();

      expect(outputs.filter((o) => o === "ok")).toHaveLength(1);
      expect(outputs.filter((o) => o === "held")).toHaveLength(RACERS - 1);
    },
    20_000,
  );
});

// --- session dir reaping -----------------------------------------------------

describe("moveToTerminal", () => {
  test("empties the session dir on move to done", () => {
    prepareEnv();
    const entry = writePending("sess-close", { ended: true });
    const sessionDir = paths.sessionDir(entry.session_id);
    mkdirSync(sessionDir, { recursive: true });
    writeFileSync(join(sessionDir, "start.json"), "{}", "utf8");

    expect(moveToTerminal(entry, "done", "done")).toBe(true);

    expect(existsSync(join(sessionDir, "start.json"))).toBe(false);
    expect(loadEntry("done", entry.session_id)).not.toBeNull();
  });

  test("keeps the session dir on move to failed, so a requeue can retry it", () => {
    prepareEnv();
    const entry = writePending("sess-fail", { ended: true });
    const sessionDir = paths.sessionDir(entry.session_id);
    mkdirSync(sessionDir, { recursive: true });
    writeFileSync(join(sessionDir, "transcript.jsonl"), "{}\n", "utf8");

    expect(moveToTerminal(entry, "failed", "failed: boom")).toBe(true);

    expect(existsSync(join(sessionDir, "transcript.jsonl"))).toBe(true);
    expect(loadEntry("failed", entry.session_id)).not.toBeNull();
  });
});

// --- a Stop that lands while the critic runs ------------------------------------

describe("pending row rewritten during the model call", () => {
  // The real hook write, under the real hook lock, fired from inside the
  // critic's model call: what a Stop does while the worker waits on a model.
  function concurrentStop(entry: QueueEntry): void {
    sessionLock(entry.session_id, () =>
      upsertStopQueue({ cwd: entry.cwd, transcript_path: entry.transcript_path }, entry.world, entry.session_id),
    );
  }

  test("a Stop during a held model response survives the finalize", async () => {
    prepareEnv();
    const entry = writePending("sess-race", { ended: true });
    const chat = async (): Promise<string> => {
      concurrentStop(entry);
      return goodAnswer();
    };

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat });

    expect(summary.failed).toEqual([]);
    const pending = loadEntry("pending", "sess-race");
    expect(pending).not.toBeNull();
    expect(pending!.stops).toBe(2);
    expect(loadEntry("done", "sess-race")).toBeNull();

    // The work that Stop brought is not covered by the reflection just
    // written, so the next pass reflects it instead of retiring it as a
    // duplicate.
    const next = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    expect(next.reflected).toEqual(["sess-race"]);
    expect(loadEntry("done", "sess-race")!.result?.startsWith("recorded:")).toBe(true);
  });

  test("a Stop during a transient failure keeps its count and the retry's attempt", async () => {
    prepareEnv();
    const entry = writePending("sess-race-retry", { ended: true });
    const down = async (): Promise<string> => {
      concurrentStop(entry);
      throw new ProviderError("provider unreachable");
    };

    await runOnce(cfg(), { reflect: true, curriculum: false, chat: down });

    const pending = loadEntry("pending", "sess-race-retry");
    expect(pending).not.toBeNull();
    expect(pending!.stops).toBe(2);
    expect(pending!.attempts).toBe(1);
  });
});

// --- a session lock the worker cannot take ---------------------------------------

describe("session lock busy at finalize", () => {
  function lockDir(sessionId: string): string {
    return join(paths.sessionDir(sessionId), "lock.lockdir");
  }

  // Hold the session lock under a live pid, so withDirLock cannot reclaim it.
  function holdLock(sessionId: string, pid: number): void {
    mkdirSync(lockDir(sessionId), { recursive: true });
    writeFileSync(join(lockDir(sessionId), "pid"), `${pid}\n`, "utf8");
  }

  function alive(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  // A holder that lets go after `seconds`: an orphaned sleep, reaped by init,
  // so its pid really dies while the worker sits in a blocking lock wait.
  function transientHolder(seconds: number): number {
    const out = Bun.spawnSync(["/bin/sh", "-c", `/bin/sleep ${seconds} >/dev/null 2>&1 & echo $!`], {
      env: { PATH: "/bin:/usr/bin", HOME: tmpDir },
    });
    return Number.parseInt(out.stdout.toString().trim(), 10);
  }

  test("a lock timeout after the model call keeps the newer Stop for the next pass", async () => {
    prepareEnv();
    const entry = writePending("sess-busy", { ended: true });
    let holder = 0;
    const chat = async (): Promise<string> => {
      sessionLock(entry.session_id, () =>
        upsertStopQueue({ cwd: entry.cwd, transcript_path: entry.transcript_path }, entry.world, entry.session_id),
      );
      // Held past the 2 s lock wait, released before a second wait ends.
      holder = transientHolder(2.6);
      holdLock(entry.session_id, holder);
      return goodAnswer();
    };

    const first = await runOnce(cfg(), { reflect: true, curriculum: false, chat });
    expect(first.failed).toEqual([]);
    expect(loadEntry("failed", "sess-busy")).toBeNull();
    expect(loadEntry("pending", "sess-busy")!.stops).toBe(2);

    for (let i = 0; i < 100 && alive(holder); i++) await Bun.sleep(50);
    expect(alive(holder)).toBe(false);
    const next = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });
    expect(next.reflected).toEqual(["sess-busy"]);
    expect(loadEntry("done", "sess-busy")!.result?.startsWith("recorded:")).toBe(true);
  }, 20_000);

  test("a lock held on one entry does not abort the pass for the others", async () => {
    prepareEnv();
    writePending("sess-locked", { ended: true });
    writePending("sess-free", { ended: true });
    holdLock("sess-locked", process.pid);

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.reflected).toContain("sess-free");
    expect(loadEntry("done", "sess-free")).not.toBeNull();
    expect(summary.failed).toEqual([]);
    expect(loadEntry("pending", "sess-locked")).not.toBeNull();
    expect(loadEntry("failed", "sess-locked")).toBeNull();

    // Once the lock is free, the deferred finalize lands: the reflection
    // already written covers the unchanged row, so it is not run again.
    rmSync(lockDir("sess-locked"), { recursive: true, force: true });
    let calls = 0;
    const counting = async (): Promise<string> => {
      calls += 1;
      return goodAnswer();
    };
    await runOnce(cfg(), { reflect: true, curriculum: false, chat: counting });
    expect(calls).toBe(0);
    expect(loadEntry("pending", "sess-locked")).toBeNull();
    expect(loadEntry("done", "sess-locked")!.result?.startsWith("recorded:")).toBe(true);
  }, 30_000);
});

// --- unreadable finalize-deferred.json ------------------------------------------

describe("finalize-deferred.json", () => {
  test("a malformed file fails the session loudly and is kept as evidence", async () => {
    prepareEnv();
    writePending("sess-badfile", { ended: true });
    const file = join(paths.sessionDir("sess-badfile"), "finalize-deferred.json");
    mkdirSync(paths.sessionDir("sess-badfile"), { recursive: true });
    writeFileSync(file, "{not json", "utf8");
    let calls = 0;
    const counting = async (): Promise<string> => {
      calls += 1;
      return goodAnswer();
    };

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: counting });

    expect(summary.failed).toEqual(["sess-badfile"]);
    expect(summary.skipped).toEqual([]);
    expect(calls).toBe(0);
    expect(summary.errors?.["sess-badfile"]).toContain("finalize-deferred.json cannot be read");
    expect(loadEntry("pending", "sess-badfile")).toBeNull();
    const failed = loadEntry("failed", "sess-badfile")!;
    expect(failed.result).toContain("finalize-deferred.json cannot be read: JSON Parse error");
    expect(readFileSync(paths.logFile("worker"), "utf8")).toContain("finalize-deferred.json cannot be read");
    expect(readFileSync(file, "utf8")).toBe("{not json");
  });

  test("a valid file still applies the deferred finalize (positive control)", async () => {
    prepareEnv();
    const entry = writePending("sess-goodfile", { ended: true });
    mkdirSync(paths.sessionDir("sess-goodfile"), { recursive: true });
    writeFileSync(
      join(paths.sessionDir("sess-goodfile"), "finalize-deferred.json"),
      JSON.stringify({ entry, to: "failed", result: "failed: deferred earlier" }),
      "utf8",
    );

    const summary = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(summary.failed).toEqual(["sess-goodfile"]);
    expect(summary.errors).toBeUndefined();
    expect(loadEntry("failed", "sess-goodfile")!.result).toBe("failed: deferred earlier");
    expect(existsSync(join(paths.sessionDir("sess-goodfile"), "finalize-deferred.json"))).toBe(false);
  });
});

// --- failed DSH session: transcript kept in the session dir ----------------------

describe("failed session with a kept transcript", () => {
  test("is reflected after sil queue requeue instead of skipped", async () => {
    prepareEnv();
    const base = writePending("sess-dsh", { ended: true });
    // keepHarnessTranscript points the entry at a copy in the session dir.
    const kept = join(paths.sessionDir("sess-dsh"), "transcript.jsonl");
    mkdirSync(paths.sessionDir("sess-dsh"), { recursive: true });
    writeFileSync(kept, readFileSync(base.transcript_path, "utf8"), "utf8");
    rmSync(base.transcript_path);
    writeEntry("pending", { ...base, transcript_path: kept });

    const broken = async (): Promise<string> => {
      throw new Error("boom");
    };
    const first = await runOnce(cfg(), { reflect: true, curriculum: false, chat: broken });
    expect(first.failed).toEqual(["sess-dsh"]);

    expect(await cmdQueueRequeue({ failed: true })).toBe(0);
    const second = await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(second.reflected).toEqual(["sess-dsh"]);
    expect(loadEntry("done", "sess-dsh")!.result?.startsWith("recorded:")).toBe(true);
  });
});

describe("reapStaleSessionDirs", () => {
  test("keeps a failed session's old dir: the retry window starts at the failure", () => {
    prepareEnv();
    const entry = writePending("sess-old-fail", { ended: true });
    const dir = paths.sessionDir(entry.session_id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "transcript.jsonl"), "{}\n", "utf8");
    const oldTime = (Date.now() - 8 * 86_400_000) / 1000;
    utimesSync(dir, oldTime, oldTime);

    expect(moveToTerminal(entry, "failed", "failed: boom")).toBe(true);
    expect(reapStaleSessionDirs(new Date())).toBe(0);
    expect(existsSync(join(dir, "transcript.jsonl"))).toBe(true);
  });

  test("never removes the dir of a pending session", () => {
    prepareEnv();
    writePending("sess-pending-old", { ended: true });
    const dir = paths.sessionDir("sess-pending-old");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "transcript.jsonl"), "{}\n", "utf8");
    const oldTime = (Date.now() - 8 * 86_400_000) / 1000;
    utimesSync(dir, oldTime, oldTime);

    expect(reapStaleSessionDirs(new Date())).toBe(0);
    expect(existsSync(join(dir, "transcript.jsonl"))).toBe(true);
  });

  test("removes only dirs older than the cutoff", () => {
    prepareEnv();
    const oldDir = paths.sessionDir("sess-old");
    const freshDir = paths.sessionDir("sess-fresh");
    mkdirSync(oldDir, { recursive: true });
    mkdirSync(freshDir, { recursive: true });

    const oldTime = (Date.now() - 8 * 86_400_000) / 1000;
    utimesSync(oldDir, oldTime, oldTime);

    const removed = reapStaleSessionDirs(new Date());

    expect(removed).toBe(1);
    expect(existsSync(oldDir)).toBe(false);
    expect(existsSync(freshDir)).toBe(true);
  });
});

// --- lock file left empty and free --------------------------------------------

describe("runOnce lock file", () => {
  test("leaves the lock free", async () => {
    prepareEnv();
    writePending("sess-good", { ended: true });

    await runOnce(cfg(), { reflect: true, curriculum: false, chat: goodChat });

    expect(existsSync(paths.workerLockFile())).toBe(false);
    expect(Lock.held()).toBe(false);
  });
});

// --- prune queue bucket --------------------------------------------------------

describe("pruneQueueBucket", () => {
  test("keeps the newest entries", () => {
    prepareEnv();
    const base = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 5; i++) {
      const ts = new Date(base + i * 1000).toISOString().replace(/\.\d+Z$/, "Z");
      const entry: QueueEntry = {
        session_id: `sess-${i}`,
        transcript_path: join(tmpDir, `sess-${i}`, "transcript.jsonl"),
        cwd: join(tmpDir, `sess-${i}`),
        world: "default",
        git_head: null,
        first_stop: ts,
        last_stop: ts,
        stops: 1,
        ended: false,
        tool_uses: 0,
        attempts: 0,
        result: null,
      };
      writeEntry("done", entry);
    }

    const removed = pruneQueueBucket("done", 3);

    expect(removed).toBe(2);
    const remaining = new Set(listQueue("done").map((e) => e.session_id));
    expect(remaining).toEqual(new Set(["sess-2", "sess-3", "sess-4"]));
  });

  // The scan tells a finished session only by its row. Pruned inside the
  // scan's window, it was queued again with a new first_stop and reflected twice.
  test("keeps every entry an OpenClaw scan could still queue again", () => {
    prepareEnv();
    const base = writePending("sess-x", { ended: true });
    const put = (id: string, hours: number) =>
      writeEntry("done", { ...base, session_id: id, last_stop: new Date(Date.now() - hours * 3_600_000).toISOString() });
    put("h1", 1);
    put("h20", 20);
    put("h47", 47);
    put("h49", 49);

    expect(pruneQueueBucket("done", 1)).toBe(1);
    expect(listQueue("done").map((e) => e.session_id)).toEqual(["h1", "h20", "h47"]);
  });
});

describe("invalid critic output", () => {
  test.each(["not json at all", '{"record":"false","pattern":"valid-slug"}'])("retries %s and eventually fails", async (reply) => {
    prepareEnv();
    const entryCfg = cfg({ minToolUses: 0 });
    writePending("s-invalid", { ended: true });
    const chat = async () => reply;

    for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
      const summary = await runOnce(entryCfg, { curriculum: false, chat });
      expect(summary.reflected).toEqual([]);
      expect(summary.skipped).toEqual(["s-invalid"]);
      expect(loadEntry("pending", "s-invalid")?.attempts).toBe(attempt);
      expect(loadEntry("done", "s-invalid")).toBeNull();
    }
    const summary = await runOnce(entryCfg, { curriculum: false, chat });
    expect(summary.failed).toEqual(["s-invalid"]);
    expect(loadEntry("pending", "s-invalid")).toBeNull();
    expect(loadEntry("done", "s-invalid")).toBeNull();
    expect(loadEntry("failed", "s-invalid")?.result).toContain("InvalidCriticOutput");
  });
});

// --- transient provider failure keeps the session queued ----------------------

describe("transient provider failure", () => {
  test("keeps the session queued up to MAX_ATTEMPTS then fails it", async () => {
    // A real, resolvable llm.yaml: the failure must come from the chat call
    // itself (a down provider), not from model resolution, which is the
    // separate ModelNotConfigured case covered below.
    prepareEnv();
    const entryCfg = cfg({ minToolUses: 0 });
    const transcript = writeSampleTranscript(tmpDir);
    const entry: QueueEntry = {
      session_id: "s-retry",
      transcript_path: transcript,
      cwd: tmpDir,
      world: "default",
      git_head: null,
      first_stop: "2026-09-14T00:00:00Z",
      last_stop: "2026-09-14T00:00:00Z",
      stops: 1,
      ended: true,
      tool_uses: 9,
      attempts: 0,
      result: null,
    };
    writeEntry("pending", entry);

    const down = async (): Promise<string> => {
      throw new ProviderError("provider unreachable");
    };

    for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
      const summary = await runOnce(entryCfg, { curriculum: false, chat: down });
      expect(summary.skipped).toEqual(["s-retry"]);
      expect(summary.failed).toEqual([]);
      const again = loadEntry("pending", "s-retry");
      expect(again).not.toBeNull();
      expect(again!.attempts).toBe(attempt);
      expect((again!.result ?? "").startsWith("failed:")).toBe(true);
    }

    const summary = await runOnce(entryCfg, { curriculum: false, chat: down });
    expect(summary.failed).toEqual(["s-retry"]);
    expect(loadEntry("pending", "s-retry")).toBeNull();
    expect(loadEntry("failed", "s-retry")).not.toBeNull();
  });
});

// --- ModelNotConfigured keeps the session queued forever, never burns attempts ----

describe("ModelNotConfigured does not burn attempts", () => {
  function pendingEntry(sessionId: string): QueueEntry {
    const cwd = join(tmpDir, sessionId);
    return {
      session_id: sessionId,
      transcript_path: writeSampleTranscript(cwd, sessionId),
      cwd,
      world: "default",
      git_head: null,
      first_stop: "2026-09-14T00:00:00Z",
      last_stop: "2026-09-14T00:00:00Z",
      stops: 1,
      ended: true,
      tool_uses: 9,
      attempts: 0,
      result: null,
    };
  }

  // Regression: ModelNotConfigured used to be treated as transient, the same
  // as a down provider, so it burned one of MAX_ATTEMPTS every run and the
  // entry (and every session recorded before the operator noticed) was
  // permanently lost to queue/failed after three worker passes, even though
  // nothing about the session was ever at fault.
  test("stays pending with attempts unchanged across many runs, never reaches failed", async () => {
    // No saveLlm: llm.yaml does not exist, so resolving the critic's model
    // role raises ModelNotConfigured before chat is ever called.
    const entryCfg = cfg({ minToolUses: 0 });
    writeEntry("pending", pendingEntry("s-no-model"));

    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) {
      const summary = await runOnce(entryCfg, { curriculum: false });
      expect(summary.failed).toEqual([]);
      expect(summary.skipped).toEqual(["s-no-model"]);
      const again = loadEntry("pending", "s-no-model");
      expect(again).not.toBeNull();
      expect(again!.attempts).toBe(0);
      expect(again!.result).toContain("config error");
      expect(again!.result).toContain("ModelNotConfigured");
    }
    expect(loadEntry("failed", "s-no-model")).toBeNull();
  });

  test("skips the rest of the world's entries in the same pass without touching them", async () => {
    const entryCfg = cfg({ minToolUses: 0 });
    writeEntry("pending", pendingEntry("s-config-a"));
    writeEntry("pending", pendingEntry("s-config-b"));
    const older = new Date(Date.now() - 3_600_000);
    utimesSync(loadEntry("pending", "s-config-b")!.transcript_path, older, older);

    const summary = await runOnce(entryCfg, { curriculum: false });
    expect(summary.failed).toEqual([]);
    expect(new Set(summary.skipped)).toEqual(new Set(["s-config-a", "s-config-b"]));

    const first = loadEntry("pending", "s-config-a")!;
    expect(first.result).toContain("config error");

    // Never attempted this pass: skipped on sight once the world was marked
    // broken, so its entry is untouched rather than carrying a second,
    // redundant config error of its own.
    const second = loadEntry("pending", "s-config-b")!;
    expect(second.attempts).toBe(0);
    expect(second.result).toBeNull();
  });
});

// --- the OpenClaw scan retires the row while the critic runs ---------------------

describe("pending row retired to failed during the model call", () => {
  test("the worker neither writes done nor reaps the session dir", async () => {
    prepareEnv();
    const entry = writePending("sess-retired", { ended: true });
    const sessionDir = paths.sessionDir(entry.session_id);
    mkdirSync(sessionDir, { recursive: true });
    writeFileSync(join(sessionDir, "transcript.jsonl"), "{}\n", "utf8");
    // A store whose schema lost a column: enqueueStoreSession takes the
    // retireLocked "failed" path under the real session lock.
    const ocDir = join(tmpDir, "openclaw");
    const storeFile = agentStoreFile("main", { OPENCLAW_CONFIG_DIR: ocDir });
    mkdirSync(dirname(storeFile), { recursive: true });
    buildStore(storeFile, [], { omitEventColumns: ["event_zstd"] });
    let retired: { status: string } | null = null;
    const chat = async (): Promise<string> => {
      retired = await enqueueStoreSession(ConfigSchema.parse({}), "main", entry.session_id, { env: { OPENCLAW_CONFIG_DIR: ocDir } });
      return goodAnswer();
    };

    await runOnce(cfg(), { reflect: true, curriculum: false, chat });

    expect(retired!.status).toBe("failed");
    const buckets = (["pending", "done", "failed"] as const).filter((b) => loadEntry(b, entry.session_id) !== null);
    expect(buckets).toEqual(["failed"]);
    expect(existsSync(join(sessionDir, "transcript.jsonl"))).toBe(true);
  });
});

// --- worker status held to one world ---------------------------------------------

describe("status for one world", () => {
  function twoWorlds(): Config {
    return { ...cfg(), worlds: [world("alpha"), world("beta")] };
  }

  test("counts that world's rows uncapped and ignores queue.clear hiding", () => {
    for (let i = 0; i < 230; i++) {
      writeEntry("done", { ...doneRow(`a${i}`), world: "alpha" });
    }
    for (let i = 0; i < 300; i++) writeEntry("done", { ...doneRow(`b${i}`), world: "beta" });
    writeEntry("failed", { ...doneRow("af"), world: "alpha" });
    saveQueueCleared();
    const own = workerStatus("alpha");
    expect([own.pending, own.done, own.failed]).toEqual([0, 230, 1]);
    expect(own.world).toBe("alpha");
    expect(workerStatus().done).toBe(530);
  });

  test("returns that world's last run and a summary limited to its sessions", async () => {
    prepareEnv();
    const cfgTwo = twoWorlds();
    writeEntry("pending", { ...writePending("sess-a", { ended: true, world: "alpha" }), world_forced: true });
    writeEntry("pending", { ...writePending("sess-b", { ended: true, world: "beta" }), world_forced: true });
    await runOnce(cfgTwo, { reflect: true, curriculum: false, chat: goodChat });

    const alpha = workerStatus("alpha");
    expect(alpha.last_run).not.toBeNull();
    expect(alpha.last_summary!.reflected).toEqual(["sess-a"]);
    expect(alpha.last_summary!.counts).toEqual({ reflected: 1, failed: 0, skipped: 0 });
    const beta = workerStatus("beta");
    expect(beta.last_summary!.reflected).toEqual(["sess-b"]);

    // A later run of beta alone keeps alpha's record.
    writeEntry("pending", { ...writePending("sess-b2", { ended: true, world: "beta" }), world_forced: true });
    await runOnce(cfgTwo, { reflect: true, curriculum: false, chat: goodChat, worldName: "beta" });
    expect(workerStatus("alpha").last_summary!.reflected).toEqual(["sess-a"]);
    expect(workerStatus("beta").last_summary!.reflected).toEqual(["sess-b2"]);
  });

  test("a world with no run on record has no last run", () => {
    const none = workerStatus("alpha");
    expect([none.last_run, none.last_summary]).toEqual([null, null]);
  });
});

function doneRow(sessionId: string): QueueEntry {
  return {
    session_id: sessionId, transcript_path: "/tmp/t.jsonl", cwd: "/tmp", world: "default", git_head: null,
    first_stop: "2026-01-01T00:00:00.000Z", last_stop: "2026-01-01T00:00:00.000Z", stops: 1, ended: true, tool_uses: 1, attempts: 0, result: "recorded",
  };
}

function saveQueueCleared(): void {
  setQueueCleared("done", "2027-01-01T00:00:00.000Z");
  setQueueCleared("failed", "2027-01-01T00:00:00.000Z");
}
