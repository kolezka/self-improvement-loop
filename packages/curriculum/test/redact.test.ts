import { afterEach, describe, expect, test } from "bun:test";
import type { Endpoint, LlmConfig, World } from "@sil/core";
import { chat } from "@sil/providers";
import { draftMessages, judgeMessages, summaryMessages } from "../src/prompts.ts";
import { ALL_FAKE_VALUES, FAKE, SECRET_BLOB } from "../../core/test/secret-fixtures.ts";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const world: World = {
  name: "w1", llm: "cloud", repos: [], target: null,
  layout: { skills_dir: "skills", nudges_dir: "nudges", agents_dir: "agents", rules_file: "RULES.md", ledger: "promotions.json" },
  remote: "none", rules_inject: true, outline: null, llm_config: null, claude_config_dir: null, skills_link_dir: null, skill_inventory_dirs: [],
};
const ep: Endpoint = {
  name: "cloud", kind: "openai", base_url: "http://llm.invalid", api_key_env: null, timeout_s: 30,
  models: {}, extra_body: {}, decision_threshold: 0.5, effort: null,
};
const llm: LlmConfig = { endpoints: [ep], active: "cloud", role_endpoints: {}, local_models: [], models: { drafter: "m", judge: "m" } };

function captureBodies(): string[] {
  const bodies: string[] = [];
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    bodies.push(String(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return bodies;
}

// A lesson quoting a pasted .env and a curl line, as a reflection written from
// an unredacted session would.
const lessons = [
  `What failed: the agent pasted the env into the issue.\n${SECRET_BLOB}`,
  "What worked: `rg -n callers` before the rename.",
];

describe("drafter prompts sent through providers.chat carry no credential", () => {
  test("draftMessages", async () => {
    const bodies = captureBodies();
    const messages = draftMessages("leaked-env", lessons, `Existing body\nexport GH_TOKEN="${FAKE.ghTokenEnv}"`, "skill", {
      knowledge: SECRET_BLOB,
      extra: [SECRET_BLOB],
    });
    // The builder itself still sees the raw text; the transport is the guard.
    expect(messages.map((m) => m.content).join("\n")).toContain(ALL_FAKE_VALUES[0]!);

    await chat("drafter", messages, { world, llm, jsonMode: true });

    expect(bodies.length).toBe(1);
    for (const v of ALL_FAKE_VALUES) expect(bodies[0]!).not.toContain(v);
    expect(bodies[0]!).toContain("LITELLM_API_KEY=<redacted>");
  });

  test("summaryMessages and judgeMessages", async () => {
    const bodies = captureBodies();
    await chat("drafter", summaryMessages("leaked-env", lessons, SECRET_BLOB, 0), { world, llm });
    await chat("judge", judgeMessages("leaked-env", "skill", SECRET_BLOB, lessons), { world, llm });

    expect(bodies.length).toBe(2);
    for (const body of bodies) for (const v of ALL_FAKE_VALUES) expect(body).not.toContain(v);
  });
});
