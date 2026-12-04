import { describe, expect, test } from "bun:test";
import { redactSecrets, redactSecretsDeep } from "../src/redact.ts";
import { ALL_FAKE_VALUES, FAKE, SAFE_BLOB, SECRET_BLOB } from "./secret-fixtures.ts";

const R = "<redacted>";

describe("redactSecrets shapes", () => {
  const cases: [string, string, string][] = [
    ["anthropic sk-ant key", `key ${FAKE.anthropic} end`, `key sk-ant-${R} end`],
    ["openai sk-proj key", `key ${FAKE.openai}`, `key sk-proj-${R}`],
    ["github ghp_", FAKE.ghp, `ghp_${R}`],
    ["github gho_", FAKE.gho, `gho_${R}`],
    ["github ghs_", FAKE.ghs, `ghs_${R}`],
    ["github_pat_", FAKE.githubPat, `github_pat_${R}`],
    ["aws AKIA", `id ${FAKE.akia}.`, `id AKIA${R}.`],
    ["aws ASIA", `id ${FAKE.asia}`, `id ASIA${R}`],
    ["aws secret line", `aws_secret_access_key = ${FAKE.awsSecret}`, `aws_secret_access_key = ${R}`],
    ["slack xoxb", FAKE.slack, `xoxb-${R}`],
    ["bearer header", `-H "Authorization: Bearer ${FAKE.bearer}"`, `-H "Authorization: Bearer ${R}"`],
    ["basic header", `Authorization: Basic ${FAKE.basic}`, `Authorization: Basic ${R}`],
    ["bare bearer", `Bearer ${FAKE.bearer}`, `Bearer ${R}`],
    ["env assignment", `LITELLM_API_KEY=${FAKE.litellm}`, `LITELLM_API_KEY=${R}`],
    ["export quoted", `export GH_TOKEN="${FAKE.ghTokenEnv}"`, `export GH_TOKEN="${R}"`],
    ["yaml api_key", `api_key: ${FAKE.yamlKey}`, `api_key: ${R}`],
    ["single quoted password", `DB_PASSWORD='${FAKE.dbPassword}'`, `DB_PASSWORD='${R}'`],
    ["json apiKey", `{"apiKey": "${FAKE.yamlKey}"}`, `{"apiKey": "${R}"}`],
    ["jwt", `jwt ${FAKE.jwt}`, `jwt eyJ${R}`],
    ["url credentials", `postgres://admin:${FAKE.urlPassword}@db.example.com/app`, `postgres://admin:${R}@db.example.com/app`],
  ];
  for (const [name, input, want] of cases) {
    test(name, () => {
      expect(redactSecrets(input)).toBe(want);
    });
  }

  test("PEM private key block goes whole, multi-line, markers kept", () => {
    const text = `before\n-----BEGIN OPENSSH PRIVATE KEY-----\n${FAKE.pemBody}\nAAAA==\n-----END OPENSSH PRIVATE KEY-----\nafter`;
    expect(redactSecrets(text)).toBe(`before\n-----BEGIN OPENSSH PRIVATE KEY-----${R}-----END OPENSSH PRIVATE KEY-----\nafter`);
  });

  test("truncated PEM block without an END marker still loses its body", () => {
    const out = redactSecrets(`-----BEGIN RSA PRIVATE KEY-----\n${FAKE.pemBody}`);
    expect(out).toBe(`-----BEGIN RSA PRIVATE KEY-----${R}`);
  });

  test("JSON-escaped text (a stringified prompt) is redacted too", () => {
    const json = JSON.stringify({ evidence: SECRET_BLOB });
    const out = redactSecrets(json);
    for (const v of ALL_FAKE_VALUES) expect(out).not.toContain(v);
    // Still valid JSON with the key names intact.
    const back = JSON.parse(out) as { evidence: string };
    expect(back.evidence).toContain(`LITELLM_API_KEY=${R}`);
    expect(back.evidence).toContain(`export GH_TOKEN="${R}"`);
  });

  test("every fake value in the combined blob is gone, key names stay", () => {
    const out = redactSecrets(SECRET_BLOB);
    for (const v of ALL_FAKE_VALUES) expect(out).not.toContain(v);
    for (const k of ["LITELLM_API_KEY=", "GH_TOKEN=", "api_key:", "DB_PASSWORD=", "aws_secret_access_key", "Authorization: Bearer"]) {
      expect(out).toContain(k);
    }
  });

  test("long adversarial runs stay linear", () => {
    const inputs = [
      `Authorization:${" ".repeat(20_000)}`,
      `bearer ${"a".repeat(20_000)}`,
      `${"x_".repeat(10_000)}token`,
      `api_key${" ".repeat(20_000)}:`,
      `postgres://${"u".repeat(20_000)}`,
      `-----BEGIN RSA PRIVATE KEY-----${"A".repeat(20_000)}`,
      `eyJ${"a".repeat(20_000)}`,
    ];
    const started = performance.now();
    for (const s of inputs) redactSecrets(s);
    expect(performance.now() - started).toBeLessThan(500);
  });

  test("idempotent", () => {
    const once = redactSecrets(SECRET_BLOB);
    expect(redactSecrets(once)).toBe(once);
  });
});

describe("redactSecrets negative controls", () => {
  test("prose, identifiers, a git SHA and a UUID survive unchanged", () => {
    expect(redactSecrets(SAFE_BLOB)).toBe(SAFE_BLOB);
  });

  for (const s of ["tokenizer", "passwordField", "secretSanta", "4a8ba1c0e9f3b2d1c4a5e6f7a8b9c0d1e2f3a4b5", "123e4567-e89b-12d3-a456-426614174000"]) {
    test(`keeps ${s}`, () => {
      expect(redactSecrets(`value ${s} here`)).toBe(`value ${s} here`);
    });
  }

  test("code reading a credential is not a credential", () => {
    const code = "const token = getToken();\npassword = form.value\nconst apiKey = process.env[\"API_KEY\"];\nif (token == null) return;";
    expect(redactSecrets(code)).toBe(code);
  });
});

describe("redactSecretsDeep", () => {
  test("redacts nested strings and returns a copy", () => {
    const input = { state: `GH_TOKEN=${FAKE.ghTokenEnv}`, list: [FAKE.ghp, 3, null], nested: { ok: "fine" } };
    const out = redactSecretsDeep(input);
    expect(out).toEqual({ state: `GH_TOKEN=${R}`, list: [`ghp_${R}`, 3, null], nested: { ok: "fine" } });
    expect(input.state).toBe(`GH_TOKEN=${FAKE.ghTokenEnv}`);
  });
});
