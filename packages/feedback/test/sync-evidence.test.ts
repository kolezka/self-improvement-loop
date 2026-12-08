// On a world's sync curator, scorecards count other machines' reflections and
// synced event lines alongside this machine's own.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AliasSemanticConfig, fsx, ledgerPath, paths, type Config, type World } from "@sil/core";
import { closeState } from "@sil/statedb";
import { saveLedger } from "@sil/store";
import { scorecardDiagnostics, scorecards } from "../src/index.ts";
import { restoreEnv, setSilDirs } from "../../transcript/test/fixture.ts";

let tmpDir: string;
let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "sil-feedback-sync-"));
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

const NOW = new Date("2026-09-14T12:00:00.000Z");
const PATTERN = "measured";
const REF = `rule:${PATTERN}`;
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function world(name = "default", curator = true): World {
  return {
    name,
    sync: { enabled: true, machine_id: "desktop", push_interval_minutes: 30, curator },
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

function cfg(worlds: World[]): Config {
  return { version: 1, worlds, promotion: { threshold: 3, per_run_cap: 3, max_rule_chars: 500,
    max_total_rule_chars: 12000, auto_merge: false, retire_after_days: 45, observe_min_sessions: 8, observe_max_days: 14, max_rewords: 2, escalate_ratio: 0.9 }, worker: { idle_minutes: 10, curriculum_interval_minutes: 60, curriculum_max_patterns: 6, curriculum_max_minutes: 15, reflect_max_sessions: 8, reflect_max_minutes: 20, min_tool_uses: 6, auto_kick: true }, web: { port: 8766, host: "127.0.0.1", allowed_hosts: [] }, alias_semantic: AliasSemanticConfig.parse({}) };
}

function promotedRule(w: World): void {
  saveLedger(ledgerPath(w), {
    version: 1,
    entries: {
      [PATTERN]: { pattern: PATTERN, promoted_at_count: 3, rejected_at_count: 0, status: "promoted", artifact_type: "rule", served_by: null, last_updated: daysAgo(10), promoted_at: daysAgo(10), revised_at: null, revisions: 0, commit: null, feedback: null },
    },
  });
}

const machineDir = (w: string, machine: string): string => join(paths.syncDir(w), "machines", machine);

function peerBatch(w: string, machine: string, stream: string, lines: string[]): void {
  const dir = join(machineDir(w, machine), "events", stream);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "00000001.jsonl"), lines.map((l) => `${l}\n`).join(""));
}

const peerLine = (machine: string, row: number, body: Record<string, unknown>): string => JSON.stringify({ ...body, _src: { machine, row } });

function peerReflection(w: string, machine: string, sid: string, day: string): void {
  const dir = join(machineDir(w, machine), "reflections");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `r-${sid}.md`), `---\nid: r-${sid}\nworld: ${w}\ncreated: ${day}\nsession_id: ${sid}\n---\nPattern: ${PATTERN}\n\n## Reusable lesson\nx\n`);
}

const cardOf = (w: World, strict = false) => scorecards(w, cfg([w]), { now: NOW, strict }).find((c) => c.ref === REF)!;

describe("scorecards on the sync curator", () => {
  test("a pattern in 2 of 4 peer sessions and 0 of 4 local sessions recurs at 2/8", () => {
    const w = world();
    promotedRule(w);
    // Local and peer session ids collide on purpose: only machine
    // qualification keeps them eight distinct sessions.
    for (let i = 0; i < 4; i++) {
      fsx.appendJsonl(paths.reflectRunsFile(), { ts: daysAgo(5), world: w.name, session_id: `s-${i}`, recorded: false, pattern: null });
    }
    peerBatch(
      w.name,
      "laptop",
      "reflect_runs",
      [0, 1, 2, 3].map((i) => peerLine("laptop", i + 1, { ts: daysAgo(5), world: w.name, session_id: `s-${i}`, recorded: i < 2, pattern: i < 2 ? PATTERN : null })),
    );
    peerReflection(w.name, "laptop", "s-0", daysAgo(5).slice(0, 10));
    peerReflection(w.name, "laptop", "s-1", daysAgo(5).slice(0, 10));

    expect(cardOf(w).rate_since_promotion).toEqual({ sessions: 8, hits: 2, rate: 0.25 });
  });

  test("a peer's human bad vote counts in that ref's scorecard", () => {
    const w = world();
    promotedRule(w);
    peerBatch(w.name, "laptop", "human", [peerLine("laptop", 1, { ts: daysAgo(1), world: w.name, ref: REF, vote: "bad", note: "noise", session_id: null })]);

    expect(cardOf(w).human_bad).toBe(1);
    expect(cardOf(world("default", false)).human_bad).toBe(0);
  });

  test("strict scorecards with a malformed peer line throw naming the machine; another world still passes", () => {
    const w = world();
    const other = world("other");
    promotedRule(w);
    promotedRule(other);
    peerBatch(w.name, "laptop", "human", ["{not json"]);
    peerBatch(other.name, "laptop", "human", [peerLine("laptop", 1, { ts: daysAgo(1), world: other.name, ref: REF, vote: "bad", note: "", session_id: null })]);

    expect(() => cardOf(w, true)).toThrow(/peer human of world "default" has 1 malformed entry: laptop events\/human\/00000001\.jsonl line 1/);
    expect(cardOf(other, true).human_bad).toBe(1);
  });

  test("diagnostics name peer reflections and event lines a tolerant build skipped", () => {
    const w = world();
    promotedRule(w);
    peerBatch(w.name, "laptop", "human", ["{not json"]);
    mkdirSync(join(machineDir(w.name, "tablet"), "reflections"), { recursive: true });
    writeFileSync(join(machineDir(w.name, "tablet"), "reflections", "broken.md"), `---\nid: broken\nPattern: ${PATTERN}\n`);

    expect(scorecardDiagnostics(w, cfg([w]), { now: NOW }).peer_problems).toEqual(["tablet/broken.md", "laptop events/human/00000001.jsonl line 1"]);
    expect(scorecardDiagnostics(world("default", false), cfg([w]), { now: NOW }).peer_problems).toEqual([]);
  });
});
