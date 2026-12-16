import { createHash } from "node:crypto";

export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export function fixture() {
  const incidents = ["one", "two", "three"].map((id) => {
    const test = `test-${id}`;
    const bad = hash(`bad-${id}`).slice(0, 40);
    const fixed = hash(`fixed-${id}`).slice(0, 40);
    const failure = `wrong-output-${id}`;
    return {
      id, test, bad, fixed, failure,
      execution: { sha: bad, test, status: "explicit-skip", evidence: `skip-${id}` },
      before: { sha: bad, test, status: "failed", failure, evidence: `red-${id}` },
      after: { sha: fixed, test, status: "passed", evidence: `green-${id}` },
      scenarios: { historical: hash(id), hidden: hash(`hidden-${id}`), control: hash(`control-${id}`) },
    };
  });
  const conditions = { model: "synthetic", tools: hash("toolset"), limits: { tokens: 1000, ms: 5000, sessions: 2 } };
  return { version: 1, conditions, evaluator: hash("frozen criteria"), incidents };
}

export function trials(data = fixture()) {
  const digest = hash(JSON.stringify(data));
  return data.incidents.flatMap(({ id, test, scenarios }) =>
    Object.entries(scenarios).flatMap(([scenario, scenarioDigest]) =>
      ["A", "B", "C"].flatMap((arm) => [1, 2, 3].map((rep) => {
        const run = `${id}-${scenario}-${arm}-${rep}`;
        const head = hash(run).slice(0, 40);
        return {
          digest, id, scenario, scenarioDigest, arm, rep, run,
          conditions: data.conditions, evaluator: data.evaluator,
          outcome: scenario === "control" || arm === "C" ? "correct" : "original-defect",
          head, judged: head, evidence: `blind-${run}`, falseBlock: false,
          ...(arm === "C" ? { verifier: { sha: head, test, status: "passed", evidence: `test-${run}` } } : {}),
          cost: { ms: 100, tokens: 200, sessions: 1 },
        };
      })),
    ),
  );
}
