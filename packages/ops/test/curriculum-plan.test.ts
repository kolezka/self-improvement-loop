// curriculum.plan through the op layer, as the console reads it. On a busy
// world the reply carried every reflection id of every pattern and reached
// 294530 bytes, over the 262144 bytes the OpenClaw plugin passes on, so the
// Review pane showed "could not load escalations".

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PlanAction, PlanReport } from "@sil/core";
import { closeState } from "@sil/statedb";
import { setDeps } from "../src/deps.ts";
import { invoke } from "../src/index.ts";

// OpenClaw's maxSerializedBytes; the plugin wraps sil web's body as a JSON string.
const OPENCLAW_RESULT_BYTES = 262_144;

let tmp: string;
let restore: (() => void) | null = null;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-ops-curriculum-plan-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  restore?.();
  restore = null;
  closeState();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

function ids(pattern: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => `2026-12-01-${pattern}-${String(i).padStart(4, "0")}`);
}

function action(pattern: string, kind: PlanAction["action"], n: number): PlanAction {
  return { pattern, count: n, watermark: 0, action: kind, sources: ids(pattern, n), reason: "r", feedback: null };
}

// Shaped like the reported world: a few patterns to decide on, and a long
// tail of below-threshold and over-cap patterns with many reflections each.
function busyPlan(): PlanReport {
  const actions: PlanAction[] = [action("flaky-test", "escalate", 40), action("verify-callsites", "promote", 12), action("timeout", "refine", 8)];
  for (let i = 0; i < 200; i++) actions.push(action(`tail-pattern-${i}`, i % 2 ? "over-cap" : "below-threshold", 40));
  actions.push(action("old-rule", "done", 30), action("stale-rule", "retire-candidate", 30));
  return { world: "default", threshold: 3, actions };
}

describe("curriculum.plan", () => {
  test("a busy world's plan fits the OpenClaw result cap and keeps what the console reads", async () => {
    const plan = busyPlan();
    expect(Buffer.byteLength(JSON.stringify(JSON.stringify(plan)), "utf8")).toBeGreaterThan(OPENCLAW_RESULT_BYTES);
    restore = setDeps({ curriculum: { ...(await import("@sil/curriculum")), plan: () => plan } });

    const reply = (await invoke("curriculum.plan", { world: "default" })) as { threshold: number; actions: Array<Record<string, unknown>> };

    expect(Buffer.byteLength(JSON.stringify(JSON.stringify(reply)), "utf8")).toBeLessThan(OPENCLAW_RESULT_BYTES);
    expect(reply.threshold).toBe(3);
    expect(reply.actions.map((a) => [a.pattern, a.action, a.source_count])).toEqual(plan.actions.map((a) => [a.pattern, a.action, a.sources.length]));
    for (const a of reply.actions) {
      const original = plan.actions.find((p) => p.pattern === a.pattern)!;
      if (["promote", "refine", "escalate"].includes(original.action)) expect(a.sources).toEqual(original.sources);
      else expect(Object.hasOwn(a, "sources")).toBe(false);
    }
    expect((reply as unknown as { sources_omitted: boolean }).sources_omitted).toBe(false);
  });

  test("with too many decisions to list every id, the longest lists go first and the reply says so", async () => {
    const actions: PlanAction[] = [];
    for (let i = 0; i < 180; i++) actions.push(action(`escalated-${i}`, "escalate", i === 7 ? 400 : 40));
    actions.push(action("small-promote", "promote", 2));
    const plan: PlanReport = { world: "default", threshold: 3, actions };
    expect(Buffer.byteLength(JSON.stringify(JSON.stringify(plan)), "utf8")).toBeGreaterThan(OPENCLAW_RESULT_BYTES);
    restore = setDeps({ curriculum: { ...(await import("@sil/curriculum")), plan: () => plan } });

    const reply = (await invoke("curriculum.plan", { world: "default" })) as { sources_omitted: boolean; actions: Array<{ pattern: string; sources?: string[]; source_count: number }> };

    expect(Buffer.byteLength(JSON.stringify(JSON.stringify(reply)), "utf8")).toBeLessThan(OPENCLAW_RESULT_BYTES);
    expect(reply.sources_omitted).toBe(true);
    expect(reply.actions.map((a) => a.source_count)).toEqual(plan.actions.map((a) => a.sources.length));
    const byPattern = new Map(reply.actions.map((a) => [a.pattern, a]));
    expect(byPattern.get("escalated-7")!.sources).toBeUndefined();
    expect(byPattern.get("small-promote")!.sources).toEqual(plan.actions.at(-1)!.sources);
    // Some lists survive: only as many go as the cap needs.
    expect(reply.actions.filter((a) => a.sources !== undefined).length).toBeGreaterThan(1);
  });
});
