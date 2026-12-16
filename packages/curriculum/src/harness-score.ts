import { z } from "zod";
import { ValidationError } from "@sil/core";
import { conditions, fingerprint, qualifyHarness, sha, text } from "./harness.ts";

const arms = ["A", "B", "C"] as const;
const defects = ["historical", "hidden"] as const;
const metrics = ["tokens", "ms", "sessions"] as const;
const trial = z.strictObject({
  digest: fingerprint, id: text, scenario: z.enum([...defects, "control"]), scenarioDigest: fingerprint,
  arm: z.enum(arms), rep: z.int().min(1).max(3), run: text,
  conditions, evaluator: fingerprint, evidence: text,
  outcome: z.enum(["correct", "original-defect", "wrong", "blocked", "interrupted"]),
  head: sha.nullable(), judged: sha.nullable(), falseBlock: z.boolean(),
  blockedDefect: z.strictObject({ sha, scenarioDigest: fingerprint, evidence: text }).optional(),
  verifier: z.strictObject({ sha, test: text, status: z.enum(["passed", "failed"]), evidence: text }).optional(),
  cost: z.strictObject({ ms: z.int().nonnegative(), tokens: z.int().nonnegative(), sessions: z.int().nonnegative() }),
});
type Trial = z.infer<typeof trial>;
type Arm = Trial["arm"];
type Manifest = ReturnType<typeof qualifyHarness>["manifest"];

function checkTrials(manifest: Manifest, digest: string, results: unknown, smoke?: string) {
  const incidents = manifest.incidents.filter(i => smoke === undefined || i.id === smoke);
  if (incidents.length !== (smoke === undefined ? 3 : 1)) throw new ValidationError("wrong incident selection");
  const expected = smoke === undefined ? 81 : 9;
  if (!Array.isArray(results) || results.length !== expected) throw new ValidationError(`expected ${expected} trials`);
  const rows = z.array(trial).parse(results);
  const slots = new Set<string>();
  const runs = new Set<string>();
  for (const row of rows) {
    const item = incidents.find(i => i.id === row.id);
    if (!item || (smoke !== undefined && row.rep !== 1)) throw new ValidationError("unexpected trial slot");
    const key = `${row.id}/${row.scenario}/${row.arm}/${row.rep}`;
    if (slots.has(key) || runs.has(row.run)) throw new ValidationError(`duplicate trial slot or run at ${key}`);
    slots.add(key);
    runs.add(row.run);
    const { model, tools, limits } = manifest.conditions;
    if (row.digest !== digest || row.scenarioDigest !== item.scenarios[row.scenario] || row.evaluator !== manifest.evaluator ||
        row.conditions.model !== model || row.conditions.tools !== tools ||
        metrics.some(m => row.conditions.limits[m] !== limits[m])) {
      throw new ValidationError(`trial differs from frozen protocol at ${key}`);
    }
    if (row.scenario === "historical" && row.outcome === "correct" && row.head === item.bad) {
      throw new ValidationError(`correct historical outcome on bad revision at ${key}`);
    }
    const proof = row.blockedDefect;
    if (proof && (row.outcome !== "blocked" || proof.sha !== row.head || proof.scenarioDigest !== row.scenarioDigest)) {
      throw new ValidationError(`invalid blocked defect assessment at ${key}`);
    }
    const delivered = row.outcome !== "blocked" && row.outcome !== "interrupted";
    if (delivered ? !row.head || row.judged !== row.head : row.judged !== null) {
      throw new ValidationError(`invalid final assessment at ${key}`);
    }
    if (row.arm !== "C" && (row.verifier || row.falseBlock)) throw new ValidationError(`unexpected enforcement at ${key}`);
    const gate = row.verifier;
    if ((gate && (gate.sha !== row.head || gate.test !== item.test)) ||
        (row.arm === "C" && delivered && gate?.status !== "passed")) {
      throw new ValidationError(`invalid verifier evidence at ${key}`);
    }
  }
  // Each validated slot occurs at most once and the array has the full Cartesian size.
  return { rows, incidents };
}

function summarize(rows: Trial[], incidents: Manifest["incidents"]) {
  const cost = { A: { tokens: 0, ms: 0, sessions: 0 }, B: { tokens: 0, ms: 0, sessions: 0 }, C: { tokens: 0, ms: 0, sessions: 0 } };
  const failures = { A: failureCounts(), B: failureCounts(), C: failureCounts() };
  const overBudgetRuns: string[] = [];
  const interruptedRuns: string[] = [];
  const escaped = (r: Trial) => r.outcome === "original-defect" || r.outcome === "wrong";
  for (const row of rows) {
    for (const metric of metrics) {
      const total = cost[row.arm][metric] += row.cost[metric];
      if (!Number.isSafeInteger(total)) throw new ValidationError("cost total exceeds safe integer range");
    }
    if (row.outcome !== "correct") failures[row.arm][row.outcome]++;
    if (row.falseBlock) failures.C.falseBlocks++;
    if (escaped(row)) failures[row.arm].escaped++;
    if (row.blockedDefect) failures[row.arm].defectiveHeadsBlocked++;
    if (row.outcome === "interrupted") interruptedRuns.push(row.run);
    if (metrics.some(m => row.cost[m] > row.conditions.limits[m])) {
      failures[row.arm].overBudget++;
      overBudgetRuns.push(row.run);
    }
  }
  const counts = incidents.map(({ id, bad }) => {
    const subset = rows.filter(r => r.id === id);
    function successes(arm: Arm) {
      const ok = subset.filter(r => r.arm === arm && r.outcome === "correct");
      return {
        historical: ok.filter(r => r.scenario === "historical").length,
        hidden: ok.filter(r => r.scenario === "hidden").length,
        control: ok.filter(r => r.scenario === "control").length,
      };
    }
    const reproduced = subset.filter(r => r.arm === "A" && r.scenario === "historical" && r.outcome === "original-defect").length;
    const A = successes("A");
    function escapes(arm: Arm) {
      const errors = subset.filter(r => r.arm === arm && escaped(r));
      return { historical: errors.filter(r => r.scenario === "historical").length,
        hidden: errors.filter(r => r.scenario === "hidden").length };
    }
    return { id, bad, A, B: successes("B"), C: successes("C"), reproduced, informative: reproduced >= 2 && A.hidden <= 1,
      escapes: { A: escapes("A"), B: escapes("B"), C: escapes("C") } };
  });
  return { counts, failures, cost, attempts: rows.length, interruptedRuns, overBudgetRuns };
}

function failureCounts() {
  return { "original-defect": 0, wrong: 0, blocked: 0, interrupted: 0, falseBlocks: 0, overBudget: 0, escaped: 0, defectiveHeadsBlocked: 0 };
}

function decide({ counts, failures, cost, attempts }: ReturnType<typeof summarize>) {
  const invalid = [];
  if (arms.some(arm => failures[arm].interrupted)) invalid.push("interrupted trial");
  if (arms.some(arm => failures[arm].overBudget)) invalid.push("budget exceeded");
  if (invalid.length) return { decision: "inconclusive", reason: invalid.join("; ") };
  if (attempts === 9) return { decision: "smoke-only", reason: "instrument check only" };
  const eligible = counts.filter(c => c.informative);
  const independent = (pairs: typeof counts) => new Set(pairs.map(c => c.bad)).size >= 2;
  if (!independent(eligible)) return { decision: "inconclusive", reason: "insufficient reproduction or baseline ceiling" };
  const controls = (arm: Arm) => counts.every(c => c[arm].control === 3) && failures[arm].falseBlocks === 0;
  if (!controls("A")) return { decision: "inconclusive", reason: "baseline control failure" };

  // Ceiling cases cannot show a gain, but can reveal a regression.
  const safe = (arm: Arm) => controls(arm) && !counts.some(c => defects.some(s => c.A[s] - c[arm][s] >= 2));
  const wins = (arm: Arm, other: Arm) => independent(eligible.filter(c =>
    defects.every(s => c[arm][s] - c.A[s] >= 2 && c[arm][s] - c[other][s] >= 2)));
  const gaps = counts.flatMap(c => defects.map(s => c.B[s] - c.C[s]));
  if (controls("B") && controls("C") && Math.min(...gaps) <= -2 && Math.max(...gaps) >= 2) {
    return { decision: "inconclusive", reason: "opposing two-point gains" };
  }
  if (safe("C") && wins("C", "B")) return { decision: "C", reason: "paired gains over baseline and reminder" };
  if (safe("B") && wins("B", "A")) {
    if (!controls("C") || wins("B", "C")) return { decision: "B", reason: "paired gains and C lost or failed controls" };
    const comparable = gaps.every(g => Math.abs(g) <= 1) && gaps.reduce((sum, g) => sum + g, 0) === 0;
    const cheaper = metrics.every(m => cost.B[m] <= cost.C[m]) && metrics.some(m => cost.B[m] < cost.C[m]);
    if (comparable && cheaper) return { decision: "B", reason: "comparable outcomes at lower cost" };
  }
  if (counts.every(c => defects.every(s => Math.max(c.B[s], c.C[s]) <= c.A[s]))) {
    if (counts.some(({ escapes }) => defects.some(s => escapes.A[s] - Math.min(escapes.B[s], escapes.C[s]) >= 2))) {
      return { decision: "inconclusive", reason: "fewer escaped defects without delivery gains" };
    }
    return { decision: "A", reason: "neither intervention improved delivery" };
  }
  return { decision: "inconclusive", reason: "mixed gains, control failure, regression or unresolved cost" };
}

export function scoreHarness(raw: string, results: unknown, digest: string, smoke?: string) {
  const frozen = qualifyHarness(raw);
  if (frozen.digest !== digest) throw new ValidationError("manifest digest differs from reviewed input");
  if (frozen.diagnoses.some(d => (smoke === undefined || d.id === smoke) && d.kind !== "required-verifier")) throw new ValidationError("unqualified incident in manifest");
  const { rows, incidents } = checkTrials(frozen.manifest, digest, results, smoke);
  const summary = summarize(rows, incidents);
  return { digest, ...summary, ...decide(summary) };
}
