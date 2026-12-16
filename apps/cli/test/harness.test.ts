import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture, hash, trials } from "../../../packages/curriculum/test/harness-fixture.ts";

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), "sil-harness-")); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(...args: string[]) {
  const cli = join(import.meta.dir, "../src/main.ts");
  const p = Bun.spawnSync([process.execPath, cli, "harness", ...args], {
    cwd: root, env: { HOME: root, XDG_CONFIG_HOME: root, XDG_DATA_HOME: root }, stdout: "pipe", stderr: "pipe",
  });
  return { code: p.exitCode, out: p.stdout.toString(), error: p.stderr.toString() };
}

function qualify(data: unknown) {
  writeFileSync(join(root, "manifest.json"), JSON.stringify(data));
  const result = run("qualify", "manifest.json");
  expect(result.error).toBe("");
  expect(result.code).toBe(0);
  return JSON.parse(result.out);
}

test("qualify distinguishes an omitted effective test from weak and missing evidence", () => {
  const data = fixture();
  Object.assign(data.incidents[1]!, { before: { ...data.incidents[1]!.after, sha: data.incidents[1]!.bad } });
  Reflect.deleteProperty(data.incidents[2]!, "execution");
  const report = qualify(data);
  expect(report.digest).toBe(hash(JSON.stringify(data)));
  expect(report.diagnoses.map((d: { kind: string }) => d.kind)).toEqual(["required-verifier", "regression-case", "unknown"]);
  expect(JSON.stringify(report)).not.toContain(data.incidents[0]!.scenarios.hidden);
});

test("a partial log, wrong test or a stale execution record cannot prove omission", () => {
  const data = fixture();
  data.incidents[0]!.execution.status = "partial";
  data.incidents[1]!.execution.test = "other";
  data.incidents[2]!.execution.sha = data.incidents[2]!.fixed;
  expect(qualify(data).diagnoses.map((d: {kind: string}) => d.kind)).toEqual(["unknown", "unknown", "unknown"]);
});

test("only a matching failure and fixed pass qualify", () => {
  const data = fixture();
  data.incidents[0]!.execution.status = "omitted-in-complete-log";
  data.incidents[1]!.before.failure = "setup error";
  data.incidents[2]!.after.sha = data.incidents[2]!.bad;
  expect(qualify(data).diagnoses.map((d: {kind: string}) => d.kind)).toEqual(["required-verifier", "unknown", "unknown"]);
});

test("missing, broken JSON and corrupted evidence fail explicitly, not as empty results", () => {
  expect(qualify(fixture()).diagnoses).toHaveLength(3);
  const data = fixture();
  data.incidents[0]!.before.evidence = " ";
  for (const [body, marker] of [["", "read manifest"], ["{", "invalid manifest JSON"], [JSON.stringify(data), "before.evidence"]] as const) {
    if (body) writeFileSync(join(root, "bad.json"), body);
    const result = run("qualify", "bad.json");
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.error).toContain(marker);
    expect(result.error).not.toContain(root);
  }
});

test("score verifies all trial identities, the reviewed bytes and the smoke boundary", () => {
  const data = fixture();
  const { digest } = qualify(data);
  const rows = trials(data);
  const score = (...args: string[]) => run("score", "manifest.json", "rows.json", "--digest", digest, ...args);
  const save = (items: unknown[]) => writeFileSync(join(root, "rows.json"), JSON.stringify(items));
  save(rows);
  const full = score();
  expect(full.error).toBe("");
  expect(full.code).toBe(0);
  expect(JSON.parse(full.out)).toMatchObject({ decision: "C", attempts: 81, cost: { C: { sessions: 27, tokens: 5400, ms: 2700 } } });
  save(rows.filter(r => r.id === "one" && r.rep === 1));
  const smoke = score("--smoke", "one");
  expect(smoke.code).toBe(0);
  expect(JSON.parse(smoke.out)).toMatchObject({ decision: "smoke-only", attempts: 9 });
  expect(score().error).toContain("expected 81");
  save([...rows.slice(1), rows[1]]);
  expect(score().error).toContain("duplicate");
  save(rows);
  writeFileSync(join(root, "manifest.json"), JSON.stringify(data) + "\n");
  expect(score().error).toContain("digest");
});

test("score refuses missing, malformed and stale results rather than issuing advice", () => {
  const data = fixture();
  const { digest } = qualify(data);
  const rows = trials(data);
  rows.find(r => r.arm === "C")!.verifier!.sha = rows[0]!.head;
  for (const [body, marker] of [["", "read results"], ["[", "invalid results JSON"], [JSON.stringify(rows), "verifier"]] as const) {
    if (body) writeFileSync(join(root, "rows.json"), body);
    const result = run("score", "manifest.json", "rows.json", "--digest", digest);
    expect(result.code).toBe(1);
    expect(result.error).toContain(marker);
    expect(result.out).toBe("");
  }
});
