import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRedactionPatterns, redactEvidencePack, redactText, RedactionConfigError, type EvidencePack } from "../src/index.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function patternFile(value: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "sil-redact-"));
  dirs.push(dir);
  const file = join(dir, "patterns.json");
  writeFileSync(file, JSON.stringify(value));
  return file;
}

describe("evidence redaction", () => {
  test("redacts configured secrets in nested strings without changing the source", () => {
    const secret = "sk-ant-example123";
    const pack: EvidencePack = {
      session_id: "s1", cwd: "/tmp", prompts: [`prompt ${secret}`], final_assistant_texts: [],
      tool_calls: [], bash: [{ command: "cmd", is_error: false, tail: `tail ${secret}` }],
      test_like: [], skills_used: [], agents_used: [], hooks: {}, errors: [],
      counts: { tool_uses: 1, turns: 2, user_prompts: 1, attachments: 0 },
      git: { head_at_start: null, head_now: "abc", diff_stat: "stat", diff_excerpt: `diff ${secret}`, files_changed: [] },
    };
    const patterns = loadRedactionPatterns(patternFile([["anthropic_key", "sk-ant-[a-z0-9]+", "g"]]));
    const result = redactEvidencePack(pack, patterns);
    expect(result).toEqual({ ...pack, prompts: ["prompt <REDACTED:anthropic_key>"],
      bash: [{ command: "cmd", is_error: false, tail: "tail <REDACTED:anthropic_key>" }],
      git: { ...pack.git, diff_excerpt: "diff <REDACTED:anthropic_key>" } });
    expect(pack.prompts).toEqual([`prompt ${secret}`]);
    expect(result).not.toBe(pack);
  });

  test("redacts all occurrences of the built-in secret pattern", () => {
    expect(redactText("token=abcdefghijklmnop token=qrstuvwxyzABCDEF", []))
      .toBe("<REDACTED:secret> <REDACTED:secret>");
  });

  test.each([
    [["x", "(", "g"]],
    [["x", "abc", "i"]],
    [["x", "a".repeat(513), "g"]],
    [["x", "abc", "gg"]],
    [["x", 1, "g"]],
  ])("rejects invalid entry %# with its index", (entry) => {
    const file = patternFile([entry]);
    expect(() => loadRedactionPatterns(file)).toThrow(RedactionConfigError);
    expect(() => loadRedactionPatterns(file)).toThrow(/0/);
  });

  test("rejects an unreadable file and a non-array document", () => {
    expect(() => loadRedactionPatterns("/missing/sil-redaction-patterns.json")).toThrow(RedactionConfigError);
    expect(() => loadRedactionPatterns(patternFile({}))).toThrow(RedactionConfigError);
  });
});
