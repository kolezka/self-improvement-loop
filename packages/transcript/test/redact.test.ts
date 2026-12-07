import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evidencePack, loadRedactionPatterns, redactEvidencePack, redactText, RedactionConfigError, type EvidencePack } from "../src/index.ts";
import { sampleRecords, writeTranscript } from "./fixture.ts";
import { FAKE } from "../../core/test/secret-fixtures.ts";
import { redactSecrets } from "@sil/core/redact";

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
      tool_calls: [], bash: [{ call: 1, command: "cmd", is_error: false, exit_code: 1, tail: `tail ${secret}` }],
      test_like: [], skills_used: [], agents_used: [], hooks: {}, errors: [],
      counts: { tool_uses: 1, turns: 2, user_prompts: 1, attachments: 0 },
      git: { head_at_start: null, head_now: "abc", diff_stat: "stat", diff_excerpt: `diff ${secret}`, files_changed: [] },
    };
    const patterns = loadRedactionPatterns(patternFile([["anthropic_key", "sk-ant-[a-z0-9]+", "g"]]));
    const result = redactEvidencePack(pack, patterns);
    expect(result).toEqual({ ...pack, prompts: ["prompt <REDACTED:anthropic_key>"],
      bash: [{ call: 1, command: "cmd", is_error: false, exit_code: 1, tail: "tail <REDACTED:anthropic_key>" }],
      git: { ...pack.git, diff_excerpt: "diff <REDACTED:anthropic_key>" } });
    expect(pack.prompts).toEqual([`prompt ${secret}`]);
    expect(result).not.toBe(pack);
  });

  test("configured patterns plus the provider scrubber never leave a PEM key body", () => {
    const body = "NOTASECRETPEMBODYSENTINEL0123456789abcdef";
    const pem = `key:\n-----BEGIN RSA PRIVATE KEY-----\n${body}\n${body}\n-----END RSA PRIVATE KEY-----\ntail`;
    for (const config of [[], [["anthropic_key", "sk-ant-[a-z0-9]+", "g"]]]) {
      const patterns = loadRedactionPatterns(patternFile(config));
      const pack = { prompts: [pem], truncated: [pem.slice(0, pem.indexOf("-----END"))] } as unknown as EvidencePack;
      const prompt = redactSecrets(JSON.stringify(redactEvidencePack(pack, patterns)));
      expect(prompt).not.toContain(body);
      expect(redactSecrets(redactText(pem, patterns))).not.toContain(body);
    }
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

describe("evidencePack redacts before it truncates", () => {
  // The prompt field keeps 400 chars. A token that straddles the cut leaves a
  // prefix no shape matcher downstream recognises, so it must go first.
  test("a token cut by the prompt cap leaves no fragment of its body", () => {
    const dir = mkdtempSync(join(tmpdir(), "sil-redact-"));
    dirs.push(dir);
    const records = sampleRecords("sess-cut");
    const pad = "x".repeat(390);
    (records[0]!["message"] as { content: unknown }).content = `${pad} ${FAKE.asia} ${FAKE.ghp}`;
    const pack = evidencePack(writeTranscript(join(dir, "t.jsonl"), records), dir);

    const prompt = pack.prompts[0]!;
    expect(prompt.length).toBeLessThanOrEqual(400);
    // Body of the ASIA id after its kept prefix, and of the ghp_ token.
    expect(prompt).not.toContain(FAKE.asia.slice(4, 9));
    expect(prompt).not.toContain(FAKE.ghp.slice(4, 9));
    expect(prompt.startsWith(pad)).toBe(true);
  });

  test("a tool result tail and a Bash command lose their credentials", () => {
    const dir = mkdtempSync(join(tmpdir(), "sil-redact-"));
    dirs.push(dir);
    const records = sampleRecords("sess-tool");
    const a0 = records[1]!["message"] as { content: { input?: Record<string, string> }[] };
    a0.content[1]!.input!["command"] = `GH_TOKEN=${FAKE.ghTokenEnv} gh pr list`;
    const u1 = records[2]!["message"] as { content: { content: { text: string }[] }[] };
    u1.content[0]!.content[0]!.text = `env dump\nOPENAI_API_KEY=${FAKE.openai}\nFAILED`;
    const pack = evidencePack(writeTranscript(join(dir, "t.jsonl"), records), dir);

    const text = JSON.stringify(pack);
    expect(text).not.toContain(FAKE.ghTokenEnv);
    expect(text).not.toContain(FAKE.openai);
    expect(pack.bash[0]!.command).toBe("GH_TOKEN=<redacted> gh pr list");
    expect(pack.bash[0]!.tail).toContain("OPENAI_API_KEY=<redacted>");
  });
});
