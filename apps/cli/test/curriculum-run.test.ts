import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RunReport } from "@sil/core";
import { cmdCurriculumRun } from "../src/commands/curriculum.ts";
import type { Deps } from "../src/deps.ts";
import { run } from "../src/main.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-curriculum-run-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

async function capture(fn: () => Promise<number>): Promise<{ code: number; out: string }> {
  const out: string[] = [];
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args: unknown[]) => out.push(args.map(String).join(" "));
  console.error = (...args: unknown[]) => out.push(args.map(String).join(" "));
  try {
    return { code: await fn(), out: out.join("\n") };
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
}

function depsReturning(report: RunReport): Deps {
  return {
    worker: {} as Deps["worker"],
    feedback: {} as Deps["feedback"],
    providers: {} as Deps["providers"],
    review: {} as Deps["review"],
    curriculum: { run: async () => report } as unknown as Deps["curriculum"],
  };
}

describe("sil curriculum run", () => {
  test("prints each escalation with its reason and the options a human has", async () => {
    expect((await capture(() => run(["init", "--model", "zai/glm-5.3-flash", "--llm-base-url", "http://127.0.0.1:4000"]))).code).toBe(0);
    const report = RunReport.parse({
      world: "default",
      started: "2026-09-01T00:00:00Z",
      escalations: [{ pattern: "stuck-pattern", reason: "revised 2 time(s), still recurring" }],
    });
    const r = await capture(() => cmdCurriculumRun({}, depsReturning(report)));
    expect(r.code).toBe(0);
    expect(r.out).toContain("escalated (needs a human):\n  stuck-pattern: revised 2 time(s), still recurring; options: split, convert-to-hook, retire");
  });
});
