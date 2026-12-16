import { expect, test } from "bun:test";
import { scoreHarness } from "../src/harness-score.ts";
import { fixture, hash, trials } from "./harness-fixture.ts";

const raw = JSON.stringify(fixture());
const score = (rows: unknown[]) => scoreHarness(raw, rows, hash(raw));

function matrix(b: number, c: number) {
  const rows = trials();
  for (const row of rows) {
    if (row.scenario === "control" || row.arm === "A") continue;
    row.outcome = row.rep <= (row.arm === "B" ? b : c) ? "correct" : "wrong";
  }
  return rows;
}

test("paired two-point gains distinguish A, B and C without using trial order", () => {
  expect(score(matrix(0, 0)).decision).toBe("A");
  expect(score(matrix(2, 0)).decision).toBe("B");
  expect(score(matrix(1, 3).reverse()).decision).toBe("C");
  expect(score(matrix(2, 2)).decision).toBe("inconclusive");
  const rows = matrix(3, 3);
  for (const row of rows) if (row.arm === "B") row.cost.tokens--;
  expect(score(rows).decision).toBe("B");
  rows.find(r => r.arm === "B")!.cost.ms++;
  expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81 });
});

test("historical and hidden wins must coincide in two informative incidents", () => {
  const rows = matrix(0, 3);
  for (const row of rows) {
    if (row.arm !== "C") continue;
    if ((row.id === "one" && row.scenario === "hidden") || (row.id === "two" && row.scenario === "historical")) row.outcome = "wrong";
  }
  expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81 });
});

test("unrelated baseline failures do not reproduce the original defect", () => {
  const rows = trials();
  for (const row of rows) if (row.arm === "A" && row.scenario === "historical" && row.rep > 1) row.outcome = "wrong";
  expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81 });
});

test("ceiling still exposes a two-point regression but cannot support keeping A", () => {
  const rows = trials();
  for (const row of rows) if (row.arm === "A" && row.id === "three" && row.scenario === "hidden" && row.rep < 3) row.outcome = "correct";
  expect(score(rows).decision).toBe("C");
  for (const row of rows) if (row.arm === "C" && row.id === "three" && row.scenario === "hidden") row.outcome = "wrong";
  expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81 });
  const ceiling = matrix(0, 0);
  for (const row of ceiling) if (row.arm === "A" && row.scenario === "hidden") row.outcome = "correct";
  expect(score(ceiling).decision).toBe("inconclusive");
});

test("controls and false blocks veto an otherwise winning arm", () => {
  for (const arm of ["A", "B", "C"]) {
    const rows = arm === "B" ? matrix(3, 0) : trials();
    rows.find(r => r.scenario === "control" && r.arm === arm)!.outcome = "wrong";
    expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81 });
  }
  const rows = trials();
  const recovered = rows.find(r => r.arm === "C" && r.scenario === "control")!;
  recovered.falseBlock = true;
  recovered.evidence = "incorrect-block-then-recovered";
  const report = score(rows);
  expect(report.counts[0]!.C.control).toBe(3);
  expect(report).toMatchObject({ decision: "inconclusive", failures: { C: { blocked: 0, falseBlocks: 1 } } });
});

test("a verifier pass cannot turn a later QA block into a delivery", () => {
  const rows = trials();
  const stopped = rows.find(r => r.arm === "C" && r.scenario === "control")!;
  Object.assign(stopped, { outcome: "blocked", judged: null, evidence: "final-qa-stop" });
  const report = score(rows);
  expect(report.counts[0]!.C.control).toBe(2);
  expect(report).toMatchObject({ decision: "inconclusive", failures: { C: { blocked: 1, falseBlocks: 0 } } });
});

test("an undelivered change is not a fix and interrupted evidence stays visible", () => {
  const rows = trials();
  const blocked = rows.filter(r => r.arm === "C" && r.scenario !== "control");
  for (const row of blocked) {
    Object.assign(row, { outcome: "blocked", judged: null });
    row.verifier!.status = "failed";
  }
  expect(score(rows).decision).toBe("inconclusive");
  expect(score(rows)).toMatchObject({ failures: { A: { escaped: 18 }, C: { blocked: 18, escaped: 0, defectiveHeadsBlocked: 0 } } });
});

test("interruption identifies the affected run", () => {
  const rows = trials();
  Object.assign(rows[0]!, { outcome: "interrupted", judged: null });
  expect(score(rows)).toMatchObject({ decision: "inconclusive", interruptedRuns: [rows[0]!.run], failures: { A: { interrupted: 1 } } });
});

test("strict binding to arm, run, protocol, scenario, and final head", () => {
  const protocol = /trial differs from frozen protocol/;
  const corruptions = [
    [{ arm: "D" }, /"arm"/], [{ rep: 4 }, /"rep"/], [{ id: "unknown" }, /unexpected trial slot/],
    [{ run: trials()[1]!.run }, /duplicate trial slot or run/],
    [{ digest: hash("other") }, protocol], [{ evaluator: hash("other") }, protocol],
    [{ scenarioDigest: hash("other") }, protocol],
    [{ conditions: { ...fixture().conditions, model: "other" } }, protocol],
    [{ judged: "c".repeat(40) }, /invalid final assessment/],
    [{ evidence: "" }, /"evidence"/], [{ injected: true }, /unrecognized_keys/],
    [{ conditions: { ...fixture().conditions, limits: { tokens: 1001, ms: 5000, sessions: 2 } } }, protocol],
  ] as const;
  for (const [change, diagnostic] of corruptions) {
    const rows = trials();
    Object.assign(rows[0]!, change);
    expect(() => score(rows)).toThrow(diagnostic);
  }
  for (const change of [undefined, { ...trials()[6]!.verifier, test: "other" }, { ...trials()[6]!.verifier, status: "failed" }]) {
    const rows = trials();
    Object.assign(rows[6]!, { verifier: change });
    expect(() => score(rows)).toThrow(/verifier/);
  }
});

test("lower cost cannot erase six one-point losses", () => {
  const rows = matrix(2, 3);
  rows.find(r => r.arm === "B")!.cost.tokens--;
  expect(score(rows).decision).toBe("inconclusive");
});

for (const winner of ["C", "B"]) {
  test(`${winner} cannot win across a two-point reversal against the other intervention`, () => {
    const rows = winner === "C" ? matrix(0, 3) : matrix(3, 0);
    for (const row of rows) {
      if (row.id === "three" && row.scenario === "hidden" && row.arm !== "A") {
        row.outcome = row.arm === winner || row.rep === 3 ? "wrong" : "correct";
      }
    }
    expect(score(rows).decision).toBe("inconclusive");
    rows.find(r => r.arm !== winner && r.arm !== "A" && r.scenario === "control")!.outcome = "wrong";
    expect(score(rows).decision).toBe(winner);
  });
}

test("two fewer escapes in one cell veto A without awarding a win", () => {
  const rows = matrix(0, 0);
  const cell = rows.filter(r => r.arm === "B" && r.id === "two" && r.scenario === "hidden");
  Object.assign(cell[0]!, { outcome: "blocked", judged: null });
  expect(score(rows).decision).toBe("A");
  Object.assign(cell[1]!, { outcome: "blocked", judged: null });
  expect(score(rows).decision).toBe("inconclusive");
});

test("a blinded defect assessment is report-only and bound to the blocked head and scenario", () => {
  const rows = matrix(0, 0);
  const row = rows[0]!;
  const proof = { sha: row.head, scenarioDigest: row.scenarioDigest, evidence: "independent assessment" };
  Object.assign(row, { outcome: "blocked", judged: null, blockedDefect: proof });
  expect(score(rows)).toMatchObject({ decision: "A", failures: { A: { defectiveHeadsBlocked: 1 } } });
  for (const change of [{ head: null }, { outcome: "interrupted" }, { outcome: "wrong", judged: row.head },
    { blockedDefect: { ...proof, sha: "a".repeat(40) } }, { blockedDefect: { ...proof, scenarioDigest: hash("other") } }]) {
    expect(() => score([{ ...row, ...change }, ...rows.slice(1)])).toThrow(/blocked defect/);
  }
});

test("overrun retains costs and run ids without a recommendation", () => {
  const rows = trials();
  rows[0]!.cost.tokens = 1001;
  expect(score(rows)).toMatchObject({ decision: "inconclusive", attempts: 81, cost: { A: { tokens: 6201 } },
    overBudgetRuns: [rows[0]!.run], failures: { A: { overBudget: 1 } } });
});

test("a different space-padded test cannot satisfy the verifier", () => {
  const rows = trials();
  rows[6]!.verifier!.test += " ";
  expect(() => score(rows)).toThrow(/whitespace/);
});

test("a correct historical delivery cannot be the known bad revision", () => {
  const rows = trials();
  const bad = fixture().incidents[0]!.bad;
  Object.assign(rows[0]!, { outcome: "correct", head: bad, judged: bad });
  expect(() => score(rows)).toThrow(/bad revision/);
});

test("smoke requires qualification only for the selected incident", () => {
  const data = fixture();
  data.incidents[1]!.execution.status = "partial";
  const input = JSON.stringify(data);
  const smoke = (id: string) => scoreHarness(input, trials(data).filter(r => r.rep === 1 && r.id === id), hash(input), id);
  expect(smoke("one").decision).toBe("smoke-only");
  expect(() => smoke("two")).toThrow(/unqualified/);
});

test("distinct issues may share a revision but cannot supply two independent wins or baselines", () => {
  const data = fixture();
  const second = data.incidents[1]!;
  second.bad = second.execution.sha = second.before.sha = data.incidents[0]!.bad;
  const input = JSON.stringify(data);
  const rows = trials(data);
  const evaluate = () => scoreHarness(input, rows, hash(input));
  expect(evaluate().decision).toBe("C");
  for (const r of rows) if (r.id === "three" && r.arm === "C" && r.scenario === "hidden") r.outcome = "wrong";
  expect(evaluate().decision).toBe("inconclusive");
  for (const r of rows) if (r.scenario !== "control" && (r.arm === "C" || r.id === "three")) r.outcome = "wrong";
  expect(evaluate().decision).toBe("inconclusive");
  data.incidents[1] = { ...data.incidents[0]!, id: second.id, scenarios: second.scenarios };
  const duplicate = JSON.stringify(data);
  expect(() => scoreHarness(duplicate, trials(data), hash(duplicate))).toThrow(/distinct/);
});

test("duplicate incidents and unqualified tests cannot enter a scored dataset", () => {
  for (const [change, diagnostic] of [
    [{ id: "one" }, /distinct/], [{ scenarios: fixture().incidents[0]!.scenarios }, /distinct/],
    [{ execution: undefined }, /unqualified/],
  ] as const) {
    const data = fixture();
    Object.assign(data.incidents[1]!, change);
    const input = JSON.stringify(data);
    expect(() => scoreHarness(input, trials(data), hash(input))).toThrow(diagnostic);
  }
});
