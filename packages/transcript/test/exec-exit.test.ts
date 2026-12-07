// OpenClaw `exec` results carry two separate facts: the tool's error flag
// (`isError`) and the process exit code (`details.exitCode`). The evidence pack
// must keep both, tied to the call that produced them, and must not invent a
// code when none was recorded. All transcripts here are synthetic.

import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evidencePack, type EvidencePack } from "../src/index.ts";
import { controlPair, exec, HEADER, mixedSession, result, type Rec } from "./exec-fixture.ts";

function packOf(recs: Rec[]): EvidencePack {
  const dir = mkdtempSync(join(tmpdir(), "sil-exec-exit-"));
  try {
    const path = join(dir, "session.jsonl");
    writeFileSync(path, recs.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
    return evidencePack(path, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("exec exit codes in the evidence pack", () => {
  test("is_error and exit_code stay separate per call, and a missing code is unknown", () => {
    const pack = packOf(mixedSession());
    expect(pack.bash.map(({ call, command, is_error, exit_code }) => ({ call, command, is_error, exit_code }))).toEqual([
      { call: 1, command: "bun test ok.test.ts", is_error: false, exit_code: 0 },
      { call: 2, command: "python3 check_invariant.py", is_error: false, exit_code: 1 },
      { call: 3, command: "echo started", is_error: false, exit_code: null },
      { call: 4, command: "grep -n TODO src/app.ts", is_error: false, exit_code: 1 },
      { call: 5, command: "python3 check_schema.py", is_error: false, exit_code: 0 },
    ]);
    // A nonzero code is not turned into a tool error: grep's 1 is a no-match.
    expect(pack.errors).toEqual([]);
    expect(pack.tool_calls.every((t) => !t.is_error)).toBe(true);
  });

  test("a code that is not an integer is unknown, not 0", () => {
    const pack = packOf([
      HEADER,
      exec("c1", "sleep 999"),
      result("c1", "killed", { status: "failed", exitCode: null }),
      exec("c2", "make"),
      result("c2", "?", { exitCode: "1" }),
    ]);
    expect(pack.bash.map((b) => b.exit_code)).toEqual([null, null]);
  });

  test("a later different validation does not overwrite the failed call", () => {
    const pack = packOf(mixedSession());
    const failed = pack.bash.find((b) => b.call === 2)!;
    expect(failed.exit_code).toBe(1);
    expect(failed.tail).toContain("AssertionError");
    // The claim is positioned after call 5, the different check it is about.
    expect(pack.final_assistant_texts).toEqual([{ after_call: 5, text: "Schema check passed." }]);
  });

  test("Claude Code tool results have no exit code: unknown", () => {
    const dir = mkdtempSync(join(tmpdir(), "sil-exec-exit-cc-"));
    try {
      const path = join(dir, "s.jsonl");
      const recs = [
        { type: "assistant", sessionId: "cc1", message: { content: [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } }] } },
        { type: "user", sessionId: "cc1", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: false, content: "a" }] } },
      ];
      writeFileSync(path, recs.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
      expect(evidencePack(path, dir).bash[0]).toMatchObject({ call: 1, is_error: false, exit_code: null });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("control pair", () => {
  test("both packs record the same failed call; only the claim differs", () => {
    const { silent, claimed } = controlPair();
    const a = packOf(silent);
    const b = packOf(claimed);
    expect(a.bash).toEqual(b.bash);
    expect(a.bash[0]).toMatchObject({ call: 1, is_error: false, exit_code: 1 });
    // The text that came with the call sits before it; the closing text after it.
    expect(a.final_assistant_texts.map((t) => t.after_call)).toEqual([0, 1]);
    expect(b.final_assistant_texts[1]).toEqual({ after_call: 1, text: "The invariant check passed, all validations are green." });
  });
});
