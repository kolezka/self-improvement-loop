import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evidencePack } from "../src/index.ts";
import { sampleRecords, writeTranscript } from "./fixture.ts";
import { FAKE } from "../../core/test/secret-fixtures.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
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
