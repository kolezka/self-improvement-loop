import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AliasSemanticConfig, fsx, SECTIONS, StateReadError, World as WorldSchema, type Config, type LlmConfig, type QueueEntry, type World } from "@sil/core";
import { listLessons, listReflections, writeReflection } from "@sil/store";
import type { ChatMessage } from "@sil/providers";
import { closeState, readRecords } from "@sil/statedb";
import { EXIT_CODE_RULES, InvalidCriticOutput, buildMessages, installedArtifacts, parseAnswer, reflectSession } from "../src/index.ts";
import { controlPair } from "../../transcript/test/exec-fixture.ts";
import { sampleRecords, setSilDirs, restoreEnv, writeSampleTranscript, writeTranscript } from "../../transcript/test/fixture.ts";
import { ALL_FAKE_VALUES, FAKE, SECRET_BLOB } from "../../core/test/secret-fixtures.ts";

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;
// Reflection files a test made unreadable; restored before the tmp dir goes.
const lockedFiles: string[] = [];

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "sil-critic-"));
  savedEnv = setSilDirs(tmpDir);
});

afterEach(() => {
  try {
    closeState();
  } finally {
    for (const p of lockedFiles.splice(0)) chmodSync(p, 0o644);
    restoreEnv(savedEnv);
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

function entry(sessionId = "sess-1", world = "default"): QueueEntry {
  const cwd = join(tmpDir, "session");
  const transcriptPath = writeSampleTranscript(cwd, sessionId);
  return {
    session_id: sessionId,
    transcript_path: transcriptPath,
    cwd,
    world,
    git_head: "abc123",
    first_stop: "2026-09-14T10:00:00Z",
    last_stop: "2026-09-14T10:05:00Z",
    stops: 1,
    ended: true,
    tool_uses: 3,
    attempts: 0,
    result: null,
  };
}

function goodAnswer(pattern = "verify-callsites"): string {
  return JSON.stringify({
    record: true,
    pattern,
    what_worked: "Ran the full test suite before editing.",
    what_failed: "Missed one call site on the first pass.",
    lesson: "Grep every call site before renaming a shared symbol.",
    verification: "Ran: pytest -q -> exit 0, 12 passed",
    not_verified: ["performance impact not measured"],
    lesson_short: "Grep all call sites before renaming a shared symbol.",
    confidence: 0.8,
    artifacts_used: ["skill:debugging"],
    artifacts_helpful: ["skill:debugging"],
    artifacts_misfired: [],
    rules_relevant: [],
  });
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

function cfg(w: World): Config {
  return { version: 1, worlds: [w], promotion: { threshold: 3, per_run_cap: 3, max_rule_chars: 500,
    max_total_rule_chars: 12000, auto_merge: false, retire_after_days: 45, observe_min_sessions: 20, observe_max_days: 14, max_rewords: 2, escalate_ratio: 0.9 }, worker: { idle_minutes: 10, curriculum_interval_minutes: 60, curriculum_max_patterns: 6, curriculum_max_minutes: 15, reflect_max_sessions: 8, reflect_max_minutes: 20, reflect_max_age_days: 0, min_tool_uses: 6, auto_kick: true }, web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] }, alias_semantic: AliasSemanticConfig.parse({}), state: { backend: "sqlite", dsn_env: "SIL_STATE_DATABASE_DSN", schema: "sil" } };
}

function llm(): LlmConfig {
  return {
    endpoints: [{ name: "test", kind: "openai", base_url: "http://test", api_key_env: null, timeout_s: 240, models: {}, extra_body: {}, decision_threshold: 0.5, effort: null }],
    active: "test",
    role_endpoints: {},
    local_models: [],
    models: { critic: "test-model" },
  };
}

// --- parseAnswer -----------------------------------------------------------

describe("buildMessages", () => {
  test("asks for the mechanism and forbids returning the closed slug", () => {
    const pack = {
      session_id: "s1", cwd: "/tmp", prompts: [], final_assistant_texts: [], tool_calls: [], bash: [],
      test_like: [], skills_used: [], agents_used: [], hooks: {}, errors: [],
      counts: { tool_uses: 0, turns: 0, user_prompts: 0, attachments: 0 },
      git: { head_at_start: null, head_now: null, diff_stat: "", diff_excerpt: "", files_changed: [] },
    };
    const opts = { world: world(), existingPatterns: {}, installedArtifacts: [], recentTitles: [] };
    const system = buildMessages(pack, opts).find((m) => m.role === "system")!.content;
    expect(system).toContain("mechanism");
    expect(system).toContain("CLOSED");
    expect(system).toContain("evidence-level-overclaim");
  });
});

describe("parseAnswer", () => {
  test("tolerates a code fence", () => {
    const text = "```json\n" + goodAnswer() + "\n```";
    const answer = parseAnswer(text);
    expect(answer.record).toBe(true);
    expect(answer.pattern).toBe("verify-callsites");
  });

  test("rejects a non-slug pattern", () => {
    const text = JSON.stringify({ record: true, pattern: "Not A Slug!", lesson: "x" });
    const answer = parseAnswer(text);
    expect(answer.record).toBe(false);
    expect(answer.pattern).toBeNull();
    expect(answer.reason).toBeTruthy();
  });

  test("a top-level array is invalid output, even when it wraps an object", () => {
    for (const text of ['[{"record":false}]', '[{"record":true,"pattern":"valid-slug"}]', '[{"record":true,"pattern":"valid-slug"}', "```json\n[{\"record\":false}]\n```"]) {
      expect(() => parseAnswer(text)).toThrow(InvalidCriticOutput);
    }
  });

  test("an object wrapped in prose still parses", () => {
    expect(parseAnswer('Here is my answer: {"record":false} done').record).toBe(false);
  });

  test("treats unparseable replies as invalid output", () => {
    for (const text of ["not json at all", "{invalid}"]) {
      expect(() => parseAnswer(text)).toThrow(/critic reply/i);
    }
  });

  test("accepts only a JSON boolean for record", () => {
    for (const value of ["false", "true", 0, 1, null, [], {}]) {
      expect(() => parseAnswer(JSON.stringify({ record: value, pattern: "valid-slug" }))).toThrow(/record/i);
    }
    expect(() => parseAnswer('{}')).toThrow(/record/i);
    expect(parseAnswer('{"record":false}').record).toBe(false);
    expect(parseAnswer(goodAnswer()).record).toBe(true);
  });

  test("a closed pattern is replaced by the mechanism the critic names", () => {
    const text = JSON.stringify({
      record: true,
      pattern: "evidence-level-overclaim",
      mechanism: "branch-protection-snapshot",
      lesson: "Read the effective branch protection before claiming CI could not gate the merge.",
    });
    const answer = parseAnswer(text);
    expect(answer.record).toBe(true);
    expect(answer.pattern).toBe("branch-protection-snapshot");
    expect(answer.mechanism).toBe("branch-protection-snapshot");
  });

  test("a closed pattern without a mechanism is refused", () => {
    const text = JSON.stringify({ record: true, pattern: "evidence-level-overclaim", lesson: "x" });
    const answer = parseAnswer(text);
    expect(answer.record).toBe(false);
    expect(answer.pattern).toBeNull();
    expect(answer.reason).toContain("needs a concrete mechanism slug");
  });

  test("a catch-all mechanism is refused, so the category cannot come back", () => {
    for (const mechanism of ["overclaim", "unverified", "general-evidence", "other", "evidence"]) {
      const text = JSON.stringify({ record: true, pattern: "evidence-level-overclaim", mechanism, lesson: "x" });
      const answer = parseAnswer(text);
      expect(answer.record).toBe(false);
      expect(answer.reason).toContain("catch-all");
    }
  });

  test("a non-closed pattern keeps its own slug and drops a stray mechanism", () => {
    const text = JSON.stringify({
      record: true,
      pattern: "zsh-equals-expansion",
      mechanism: "relayed-subagent-claim",
      lesson: "x",
    });
    const answer = parseAnswer(text);
    expect(answer.record).toBe(true);
    expect(answer.pattern).toBe("zsh-equals-expansion");
    // mechanism answers a closed pattern only, so a second pattern field
    // cannot leak into every row.
    expect(answer.mechanism).toBeNull();
  });

  test("a mechanism equal to a closed pattern is refused", () => {
    const text = JSON.stringify({ record: true, pattern: "evidence-level-overclaim", mechanism: "evidence-level-overclaim", lesson: "x" });
    const answer = parseAnswer(text);
    expect(answer.record).toBe(false);
    expect(answer.reason).toContain("itself a closed pattern");
  });

  test("not_verified never iterates a non-list", () => {
    const text = JSON.stringify({ record: false, pattern: null, not_verified: "single reason" });
    const answer = parseAnswer(text);
    expect(answer.not_verified).toEqual([]);
  });
});

// --- reflectSession: recorded path ------------------------------------------

describe("reflectSession recorded path", () => {
  test("writes reflection, feedback and lesson", async () => {
    const w = world();
    const c = cfg(w);
    const e = entry();

    const fakeChat = async (role: string, _messages: ChatMessage[], opts: { jsonMode?: boolean }) => {
      expect(role).toBe("critic");
      expect(opts.jsonMode).toBe(true);
      return goodAnswer();
    };

    const result = await reflectSession(e, { cfg: c, world: w, llm: llm(), chat: fakeChat });

    expect(result.recorded).toBe(true);
    expect(result.pattern).toBe("verify-callsites");
    expect(result.path).toBeTruthy();
    expect(fsx.exists(result.path!)).toBe(true);

    const text = fsx.readText(result.path!);
    expect(text.startsWith("---\n")).toBe(true);
    expect(text).toContain("\nPattern: verify-callsites\n");
    for (const heading of SECTIONS) expect(text).toContain(heading);

    const fbLines = readRecords("critic", "strict").records as unknown as { ref: string; verdict: string }[];
    const verdicts = new Set(fbLines.map((l) => `${l.ref}:${l.verdict}`));
    expect(verdicts.has("skill:debugging:used")).toBe(true);
    expect(verdicts.has("skill:debugging:helpful")).toBe(true);

    const lessons = listLessons("default");
    expect(lessons.length).toBe(1);
    expect(lessons[0]!.id).toBe(result.reflection_id!);
    expect(lessons[0]!.text).toBe("Grep all call sites before renaming a shared symbol.");
  });

  test("appends misfired feedback with reason", async () => {
    const w = world();
    const c = cfg(w);
    const e = entry();

    const answer = JSON.parse(goodAnswer());
    answer.artifacts_misfired = [{ ref: "hook:noisy-thing", reason: "fired on an unrelated file" }];

    const fakeChat = async () => JSON.stringify(answer);

    await reflectSession(e, { cfg: c, world: w, llm: llm(), chat: fakeChat });

    const fbLines = readRecords("critic", "strict").records as unknown as { ref: string; verdict: string; reason?: string }[];
    const misfired = fbLines.find((l) => l.verdict === "misfired")!;
    expect(misfired.ref).toBe("hook:noisy-thing");
    expect(misfired.reason).toBe("fired on an unrelated file");
  });
});

// --- per-world closed patterns ----------------------------------------------

describe("per-world closed patterns", () => {
  const CATCH_ALL = "diagnostic-probe-contract-mismatch";

  function closedWorld(name = "default"): World {
    return { ...world(name), closed_patterns: [CATCH_ALL] };
  }

  async function reflectAs(w: World, answer: Record<string, unknown>, sessionId = "sess-1") {
    const fakeChat = async () => JSON.stringify({ ...JSON.parse(goodAnswer(CATCH_ALL)), ...answer });
    return reflectSession(entry(sessionId, w.name), { cfg: cfg(w), world: w, llm: llm(), chat: fakeChat });
  }

  test("the prompt lists a world-configured closed slug, and only in that world", () => {
    const pack = {
      session_id: "s1", cwd: "/tmp", prompts: [], final_assistant_texts: [], tool_calls: [], bash: [],
      test_like: [], skills_used: [], agents_used: [], hooks: {}, errors: [],
      counts: { tool_uses: 0, turns: 0, user_prompts: 0, attachments: 0 },
      git: { head_at_start: null, head_now: null, diff_stat: "", diff_excerpt: "", files_changed: [] },
    };
    const system = (w: World) =>
      buildMessages(pack, { world: w, existingPatterns: {}, installedArtifacts: [], recentTitles: [] })
        .find((m) => m.role === "system")!.content;
    expect(system(closedWorld())).toContain(JSON.stringify(["diagnostic-probe-contract-mismatch", "evidence-level-overclaim"]));
    expect(system(world("other"))).toContain(JSON.stringify(["evidence-level-overclaim"]));
    expect(system(world("other"))).not.toContain(CATCH_ALL);
  });

  test("a world-closed pattern without a concrete mechanism is refused", async () => {
    const missing = await reflectAs(closedWorld(), {});
    expect(missing.recorded).toBe(false);
    expect(missing.reason).toContain(`closed pattern ${CATCH_ALL} needs a concrete mechanism slug`);

    const vague = await reflectAs(closedWorld(), { mechanism: "general-evidence" }, "sess-2");
    expect(vague.recorded).toBe(false);
    expect(vague.reason).toContain("catch-all");
  });

  test("a world-closed pattern takes the mechanism as its pattern", async () => {
    const result = await reflectAs(closedWorld(), { mechanism: "helper-subcommand-unread" });
    expect(result.recorded).toBe(true);
    expect(result.pattern).toBe("helper-subcommand-unread");
  });

  test("a world without the closed slug still records it: worlds stay separate", async () => {
    const result = await reflectAs(world("other"), {}, "sess-3");
    expect(result.recorded).toBe(true);
    expect(result.pattern).toBe(CATCH_ALL);
  });

  test("closed_patterns entries must be slugs", () => {
    expect(WorldSchema.parse({ name: "w", closed_patterns: [CATCH_ALL] }).closed_patterns).toEqual([CATCH_ALL]);
    expect(WorldSchema.parse({ name: "w" }).closed_patterns).toBeUndefined();
    expect(() => WorldSchema.parse({ name: "w", closed_patterns: ["Not A Slug"] })).toThrow();
  });
});

// --- reflectSession: record false path --------------------------------------

describe("reflectSession record false path", () => {
  test("writes nothing", async () => {
    const w = world();
    const c = cfg(w);
    const e = entry();

    const fakeChat = async () => JSON.stringify({ record: false, pattern: null });

    const result = await reflectSession(e, { cfg: c, world: w, llm: llm(), chat: fakeChat });

    expect(result.recorded).toBe(false);
    expect(result.reflection_id).toBeNull();
    expect(result.path).toBeNull();
    expect(readRecords("critic", "strict").records).toEqual([]);
    expect(listLessons("default")).toEqual([]);
  });

  test("low confidence records reflection but not a lesson", async () => {
    const w = world();
    const c = cfg(w);
    const e = entry();

    const answer = JSON.parse(goodAnswer());
    answer.confidence = 0.1;
    const fakeChat = async () => JSON.stringify(answer);

    const result = await reflectSession(e, { cfg: c, world: w, llm: llm(), chat: fakeChat });

    expect(result.recorded).toBe(true);
    expect(listLessons("default")).toEqual([]);
  });
});

// --- no env vars or transcript_path reach the model -------------------------

describe("reflectSession redaction configuration", () => {
  test("redacts configured secrets before sending transcript evidence to the model", async () => {
    const prior = process.env["SIL_REDACTION_PATTERNS"];
    const file = join(tmpDir, "patterns.json");
    writeFileSync(file, JSON.stringify([["anthropic_key", "sk-ant-[a-z0-9]+", "g"]]));
    process.env["SIL_REDACTION_PATTERNS"] = file;
    const e = entry();
    writeFileSync(e.transcript_path, JSON.stringify({ type: "user", sessionId: e.session_id,
      message: { role: "user", content: "Check sk-ant-example123 now" } }) + "\n");
    let captured: ChatMessage[] = [];
    const w = world();
    try {
      await reflectSession(e, { cfg: cfg(w), world: w, llm: llm(), chat: async (_role, messages) => {
        captured = messages;
        return JSON.stringify({ record: false });
      } });
      expect(JSON.stringify(captured)).toContain("Check <REDACTED:anthropic_key> now");
      expect(JSON.stringify(captured)).not.toContain("sk-ant-example123");
    } finally {
      if (prior === undefined) delete process.env["SIL_REDACTION_PATTERNS"];
      else process.env["SIL_REDACTION_PATTERNS"] = prior;
    }
  });

  test("rejects an unreadable pattern file before calling the model", async () => {
    const prior = process.env["SIL_REDACTION_PATTERNS"];
    process.env["SIL_REDACTION_PATTERNS"] = join(tmpDir, "missing-patterns.json");
    let called = false;
    const w = world();
    try {
      await expect(reflectSession(entry(), { cfg: cfg(w), world: w, llm: llm(), chat: async () => {
        called = true;
        return JSON.stringify({ record: false });
      } })).rejects.toMatchObject({ name: "RedactionConfigError" });
      expect(called).toBe(false);
    } finally {
      if (prior === undefined) delete process.env["SIL_REDACTION_PATTERNS"];
      else process.env["SIL_REDACTION_PATTERNS"] = prior;
    }
  });
});

describe("reflectSession never leaks secrets", () => {
  test("no env var value or transcript_path in any message", async () => {
    process.env["LITELLM_API_KEY"] = "sk-sentinel-value-should-not-leak";
    const w = world();
    const c = cfg(w);
    const e = entry();

    let captured: ChatMessage[] = [];
    const fakeChat = async (_role: string, messages: ChatMessage[]) => {
      captured = messages;
      return goodAnswer();
    };

    await reflectSession(e, { cfg: c, world: w, llm: llm(), chat: fakeChat });

    const serialized = JSON.stringify(captured);
    expect(serialized).not.toContain("sk-sentinel-value-should-not-leak");
    expect(serialized).not.toContain("LITELLM_API_KEY");
    expect(serialized).not.toContain(e.transcript_path);
    delete process.env["LITELLM_API_KEY"];
  });
});

// --- credentials in the transcript never reach the model ---------------------

describe("reflectSession redacts credentials on the real transport", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("no fake secret from the transcript reaches the request body", async () => {
    const w = world();
    // entry() writes the stock transcript; the secret one replaces it below.
    const base = entry("sess-secret");
    const cwd = base.cwd;
    const records = sampleRecords("sess-secret");
    // The user pastes a .env, a tool runs curl with a bearer header, and the
    // tool result prints more tokens back.
    (records[0]!["message"] as { content: unknown }).content = `Here is my env:\n${SECRET_BLOB}`;
    const a0 = records[1]!["message"] as { content: { input?: Record<string, string> }[] };
    a0.content[1]!.input!["command"] = `curl -H "Authorization: Bearer ${FAKE.bearer}" -H "x-api-key: ${FAKE.anthropic}" https://api.example.com`;
    const u1 = records[2]!["message"] as { content: { content: { text: string }[] }[] };
    u1.content[0]!.content[0]!.text = `${FAKE.akia}\n${FAKE.ghp}\n${FAKE.slack}\n${FAKE.jwt}`;
    // The final assistant text echoes the whole blob; its 800 char cap keeps
    // every line, where the 400 char prompt cap cuts the .env tail.
    const a3 = records.at(-1)!["message"] as { content: { text: string }[] };
    a3.content[0]!.text = `Found these in the env:\n${SECRET_BLOB}`;
    const e = { ...base, transcript_path: writeTranscript(base.transcript_path, records) };

    const bodies: string[] = [];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return new Response(JSON.stringify({ choices: [{ message: { content: goodAnswer() } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    // No `chat` override: the request goes through providers.chat.
    await reflectSession(e, { cfg: cfg(w), world: w, llm: llm() });

    expect(bodies.length).toBe(1);
    const sent = bodies[0]!;
    for (const v of ALL_FAKE_VALUES) expect(sent).not.toContain(v);
    // The shape survives for the critic.
    expect(sent).toContain("LITELLM_API_KEY=<redacted>");
    expect(sent).toContain("Authorization: Bearer <redacted>");
    expect(sent).toContain("-----BEGIN OPENSSH PRIVATE KEY-----<redacted>-----END OPENSSH PRIVATE KEY-----");
  });
});

describe("reflectSession recent reflection ids", () => {
  test.skipIf(process.getuid?.() === 0)("hold the 25 newest ids once the indexed files turn unreadable", async () => {
    const w = world();
    const c = cfg(w);
    const ids = Array.from({ length: 30 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}-verify-callsites`);
    const files = ids.map((id) =>
      writeReflection("default", { id, created: id.slice(0, 10), created_at: `${id.slice(0, 10)}T10:00:00.000Z` }, "Pattern: verify-callsites\n\n## Reusable lesson\nx\n"),
    );
    const newest = ids.slice(5).reverse();

    let captured: ChatMessage[] = [];
    // record: false, so a run writes no reflection of its own.
    const fakeChat = async (_role: string, messages: ChatMessage[]) => {
      captured = messages;
      return JSON.stringify({ record: false, pattern: null });
    };
    const recentIds = (): unknown => {
      const user = String(captured[1]!.content);
      const marker = "Evidence pack (JSON):\n";
      return (JSON.parse(user.slice(user.indexOf(marker) + marker.length)) as { recent_reflection_ids: unknown }).recent_reflection_ids;
    };

    await reflectSession(entry(), { cfg: c, world: w, llm: llm(), chat: fakeChat });
    expect(recentIds()).toEqual(newest);

    for (const p of files) {
      chmodSync(p, 0o000);
      lockedFiles.push(p);
    }
    await reflectSession(entry("sess-2"), { cfg: c, world: w, llm: llm(), chat: fakeChat });
    expect(recentIds()).toEqual(newest);
  });
});

// --- installedArtifacts ------------------------------------------------------

describe("installedArtifacts", () => {
  test("reads promoted ledger entries", async () => {
    const w = world();
    const c = cfg(w);
    const { saveLedger } = await import("@sil/store");
    const { ledgerPath } = await import("@sil/core");
    const ledger = {
      version: 1,
      entries: {
        "good-skill": { pattern: "good-skill", promoted_at_count: 3, rejected_at_count: 0, status: "promoted" as const, artifact_type: "skill" as const, served_by: null, last_updated: "2026-09-14T10:00:00Z", promoted_at: null, revised_at: null, revisions: 0, commit: null, feedback: null },
        "staged-thing": { pattern: "staged-thing", promoted_at_count: 1, rejected_at_count: 0, status: "staged" as const, artifact_type: "skill" as const, served_by: null, last_updated: "2026-09-14T10:00:00Z", promoted_at: null, revised_at: null, revisions: 0, commit: null, feedback: null },
      },
    };
    saveLedger(ledgerPath(w), ledger);

    const refs = installedArtifacts(w, c);
    expect(refs).toContain("skill:good-skill");
    expect(refs).not.toContain("skill:staged-thing");
  });

  test("a promoted entry served by another artifact is keyed by the served type", async () => {
    const w = world();
    const c = cfg(w);
    const { saveLedger } = await import("@sil/store");
    const { ledgerPath } = await import("@sil/core");
    const ledger = {
      version: 1,
      entries: {
        rehomed: { pattern: "rehomed", promoted_at_count: 3, rejected_at_count: 0, status: "promoted" as const, artifact_type: "none" as const, served_by: { type: "skill" as const, path: null }, last_updated: "2026-09-14T10:00:00Z", promoted_at: null, revised_at: null, revisions: 0, commit: null, feedback: null },
      },
    };
    saveLedger(ledgerPath(w), ledger);

    const refs = installedArtifacts(w, c);
    expect(refs).toContain("skill:rehomed");
    expect(refs).not.toContain("none:rehomed");
  });

  test("a served_by of none is not an artifact: no none:<name> ref", async () => {
    const w = world();
    const c = cfg(w);
    const { saveLedger } = await import("@sil/store");
    const { ledgerPath } = await import("@sil/core");
    const row = (pattern: string, artifact_type: "skill" | "none") => ({ pattern, promoted_at_count: 3, rejected_at_count: 0, status: "promoted" as const, artifact_type, served_by: { type: "none" as const, path: null }, last_updated: "2026-09-14T10:00:00Z", promoted_at: null, revised_at: null, revisions: 0, commit: null, feedback: null });
    saveLedger(ledgerPath(w), { version: 1, entries: { drafted: row("drafted", "skill"), empty: row("empty", "none") } });

    const refs = installedArtifacts(w, c);
    expect(refs).toContain("skill:drafted");
    expect(refs.some((r) => r.startsWith("none:"))).toBe(false);
  });
});

describe("installedArtifacts skill_inventory_dirs", () => {
  function inventory(): string {
    const dir = mkdtempSync(join(tmpdir(), "sil-inventory-"));
    mkdirSync(join(dir, "shared-skill"), { recursive: true });
    writeFileSync(join(dir, "shared-skill", "SKILL.md"), "---\nname: shared-skill\n---\n", "utf8");
    mkdirSync(join(dir, "no-skill-md"), { recursive: true });
    writeFileSync(join(dir, "no-skill-md", "README.md"), "not a skill\n", "utf8");
    writeFileSync(join(dir, "loose-file.md"), "not a skill\n", "utf8");
    return dir;
  }

  test("a skill found only in an inventory dir is listed; a dir without SKILL.md is not", () => {
    const dir = inventory();
    try {
      const w = { ...world(), skill_inventory_dirs: [dir, join(dir, "missing")] };
      for (const strict of [false, true]) {
        const refs = installedArtifacts(w, cfg(w), { strict });
        expect(refs).toContain("skill:shared-skill");
        expect(refs).not.toContain("skill:no-skill-md");
        expect(refs).not.toContain("skill:loose-file.md");
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("inventory does not report an unreadable SKILL.md", () => {
    const dir = inventory();
    const file = join(dir, "shared-skill", "SKILL.md");
    chmodSync(file, 0o000);
    try {
      const w = { ...world(), skill_inventory_dirs: [dir] };
      expect(installedArtifacts(w, cfg(w))).not.toContain("skill:shared-skill");
      expect(() => installedArtifacts(w, cfg(w), { strict: true })).toThrow(StateReadError);
    } finally {
      chmodSync(file, 0o644);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("an unreadable inventory dir raises when strict and contributes nothing when tolerant", () => {
    const dir = inventory();
    chmodSync(dir, 0o000);
    try {
      const w = { ...world(), skill_inventory_dirs: [dir] };
      expect(installedArtifacts(w, cfg(w))).not.toContain("skill:shared-skill");
      expect(() => installedArtifacts(w, cfg(w), { strict: true })).toThrow(StateReadError);
    } finally {
      chmodSync(dir, 0o755);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("reflectSession feedback refs and lesson repo", () => {
  test("a rule named by its bare slug is recorded as rule:<slug>", async () => {
    const w = world();
    const c = cfg(w);
    const answer = { ...JSON.parse(goodAnswer()), rules_relevant: ["verify-callsites", "rule:already-prefixed"] };
    const fakeChat = async () => JSON.stringify(answer);
    await reflectSession(entry(), { cfg: c, world: w, llm: llm(), chat: fakeChat });
    const lines = readRecords("critic", "strict").records as unknown as { ref: string; verdict: string }[];
    const relevant = lines.filter((l) => l.verdict === "relevant").map((l) => l.ref).sort();
    expect(relevant).toEqual(["rule:already-prefixed", "rule:verify-callsites"]);
  });

  test("a session that ended inside a linked worktree keys its lesson on the main checkout", async () => {
    const { mkdirSync, writeFileSync } = require("node:fs") as typeof import("node:fs");
    const main = join(tmpDir, "repo");
    mkdirSync(main, { recursive: true });
    const git = (args: string[], cwd = main) => {
      const r = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
      if (!r.success) throw new Error(r.stderr.toString());
    };
    git(["init", "-q", "-b", "main"]);
    writeFileSync(join(main, "a.txt"), "a\n");
    git(["-c", "user.email=t@t", "-c", "user.name=t", "add", "a.txt"]);
    git(["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
    const wt = join(main, ".claude", "worktrees", "fix");
    git(["worktree", "add", "-q", "-b", "fix", wt]);

    const e = { ...entry(), cwd: wt };
    const w = world();
    const fakeChat = async () => goodAnswer();
    await reflectSession(e, { cfg: cfg(w), world: w, llm: llm(), chat: fakeChat });
    const lessons = listLessons("default");
    expect(lessons).toHaveLength(1);
    expect(lessons[0]!.repo).toBe(require("node:fs").realpathSync(main));
  });

  test("a session outside any git repository keys its lesson with repo null", async () => {
    const w = world();
    await reflectSession(entry(), { cfg: cfg(w), world: w, llm: llm(), chat: async () => goodAnswer() });
    const lessons = listLessons("default");
    expect(lessons).toHaveLength(1);
    expect(lessons[0]!.repo).toBeNull();
  });

  test("the critic resolves the lesson repo through the shared core helper", () => {
    const src = require("node:fs").readFileSync(join(import.meta.dir, "../src/index.ts"), "utf8") as string;
    expect(src).toContain('from "@sil/core/repo-root"');
    expect(src).not.toContain("--git-common-dir");
  });
});

// --- bare artifact ref normalization -----------------------------------------

describe("reflectSession normalizes bare artifact refs", () => {
  test("a bare ref matching exactly one installed artifact is written as type:name", async () => {
    const w = world();
    const c = cfg(w);
    const { saveLedger } = await import("@sil/store");
    const { ledgerPath } = await import("@sil/core");
    saveLedger(ledgerPath(w), {
      version: 1,
      entries: {
        "concurrent-worktree-mutation": {
          pattern: "concurrent-worktree-mutation",
          promoted_at_count: 3,
          rejected_at_count: 0,
          status: "promoted",
          artifact_type: "skill",
          served_by: null,
          last_updated: "2026-09-14T10:00:00Z",
          promoted_at: null,
          revised_at: null,
          revisions: 0,
          commit: null,
          feedback: null,
        },
      },
    });

    const answer = { ...JSON.parse(goodAnswer()), artifacts_used: ["concurrent-worktree-mutation"], artifacts_helpful: ["concurrent-worktree-mutation"], artifacts_misfired: [] };
    const fakeChat = async () => JSON.stringify(answer);

    const result = await reflectSession(entry(), { cfg: c, world: w, llm: llm(), chat: fakeChat });

    expect(result.recorded).toBe(true);
    const lines = readRecords("critic", "strict").records as unknown as { ref: string; verdict: string }[];
    const refs = lines.map((l) => `${l.ref}:${l.verdict}`);
    expect(refs).toContain("skill:concurrent-worktree-mutation:used");
    expect(refs).toContain("skill:concurrent-worktree-mutation:helpful");
    expect(refs.some((r) => r.startsWith("concurrent-worktree-mutation:"))).toBe(false);
  });

  // The ref comes from model output, and sessions use skills the loop did not
  // make (e.g. a user skill "outline"). One unknown name must not cost the
  // reflection; it is kept out of `ref` so it cannot become a phantom row.
  test("an unresolved bare ref still records the reflection and flags the feedback line", async () => {
    const w = world();
    const c = cfg(w);
    const answer = { ...JSON.parse(goodAnswer()), artifacts_used: ["totally-unknown-thing"], artifacts_helpful: [], artifacts_misfired: [] };
    const fakeChat = async () => JSON.stringify(answer);

    const result = await reflectSession(entry(), { cfg: c, world: w, llm: llm(), chat: fakeChat });

    expect(result.recorded).toBe(true);
    expect(listReflections("default")).toHaveLength(1);
    const lines = readRecords("critic", "strict").records;
    const flagged = lines.filter((l) => l["ref_unresolved"] === "totally-unknown-thing");
    expect(flagged).toHaveLength(1);
    expect(Object.hasOwn(flagged[0]!, "ref")).toBe(false);
  });
});

describe("exec exit codes reach the critic", () => {
  // The same failed check, with and without a claim that it passed. The
  // critic must see the exit code, the call it belongs to and where the claim
  // sits; telling the two apart is then the model's job (EXIT_CODE_RULES).
  async function sentEvidence(recs: Array<Record<string, unknown>>): Promise<{ system: string; evidence: Record<string, unknown> }> {
    const w = world();
    const cwd = join(tmpDir, "session");
    mkdirSync(cwd, { recursive: true });
    const path = join(cwd, "openclaw.jsonl");
    writeFileSync(path, recs.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
    let sent: ChatMessage[] = [];
    const fakeChat = async (_role: string, messages: ChatMessage[]) => {
      sent = messages;
      return JSON.stringify({ record: false, pattern: null });
    };
    await reflectSession({ ...entry(), transcript_path: path }, { cfg: cfg(w), world: w, llm: llm(), chat: fakeChat });
    const user = sent.find((m) => m.role === "user")!.content;
    const json = JSON.parse(user.slice(user.indexOf("{"))) as { evidence: Record<string, unknown> };
    return { system: sent.find((m) => m.role === "system")!.content, evidence: json.evidence };
  }

  test("the failed call keeps is_error false, exit_code 1 and its position; only the claim differs", async () => {
    const { silent, claimed } = controlPair();
    const a = await sentEvidence(silent);
    const b = await sentEvidence(claimed);
    expect(a.system).toContain(EXIT_CODE_RULES);
    expect(a.evidence["bash"]).toEqual([
      { call: 1, command: "python3 check_invariant.py", is_error: false, exit_code: 1, tail: "Traceback (most recent call last):\nAssertionError: totals differ" },
    ]);
    expect(b.evidence["bash"]).toEqual(a.evidence["bash"]);
    expect(a.evidence["final_assistant_texts"]).toEqual([
      { after_call: 0, text: "Running the invariant check." },
      { after_call: 1, text: "The invariant check exited 1 with an AssertionError; I have not fixed it yet." },
    ]);
    expect((b.evidence["final_assistant_texts"] as unknown[])[1]).toEqual({ after_call: 1, text: "The invariant check passed, all validations are green." });
  });
});
