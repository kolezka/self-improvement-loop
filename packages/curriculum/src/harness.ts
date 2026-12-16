import { createHash } from "node:crypto";
import { z } from "zod";
import { ValidationError } from "@sil/core";

export const sha = z.string().regex(/^[0-9a-f]{40}$/);
export const fingerprint = z.string().regex(/^[0-9a-f]{64}$/);
export const text = z.string().min(1).max(512).refine(s => s.trim() === s, "unexpected surrounding whitespace");
export const conditions = z.strictObject({
  model: text,
  tools: fingerprint,
  limits: z.strictObject({ tokens: z.int().positive(), ms: z.int().positive(), sessions: z.int().positive() }),
});

const source = { sha, test: text, evidence: text };
const observation = z.discriminatedUnion("status", [
  z.strictObject({ ...source, status: z.literal("failed"), failure: text }),
  z.strictObject({ ...source, status: z.enum(["passed", "error"]) }),
]);
const incident = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  bad: sha, fixed: sha, test: text, failure: text,
  execution: z.strictObject({
    ...source, status: z.enum(["explicit-skip", "omitted-in-complete-log", "partial", "ran"]),
  }).optional(),
  before: observation.optional(),
  after: observation.optional(),
  scenarios: z.strictObject({ historical: fingerprint, hidden: fingerprint, control: fingerprint }),
});
const manifestSchema = z.strictObject({
  version: z.literal(1), conditions, evaluator: fingerprint, incidents: z.array(incident).min(1).max(3),
});

function diagnose(item: z.infer<typeof incident>) {
  const { bad, fixed, test, before, after, execution } = item;
  if (before?.sha !== bad || before.test !== test || after?.sha !== fixed || after.test !== test || after.status !== "passed") {
    return "unknown";
  }
  if (before.status === "passed") return "regression-case";
  if (before.status !== "failed" || before.failure !== item.failure) return "unknown";
  if (execution?.sha !== bad || execution.test !== test) return "unknown";
  return execution.status === "explicit-skip" || execution.status === "omitted-in-complete-log"
    ? "required-verifier" : "unknown";
}

export function qualifyHarness(raw: string) {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    throw new ValidationError("invalid manifest JSON");
  }
  const manifest = manifestSchema.parse(input);
  const { incidents } = manifest;
  const scenarios = incidents.flatMap((item) => Object.values(item.scenarios));
  if (new Set(incidents.map((i) => i.id)).size !== incidents.length ||
      new Set(incidents.map(i => JSON.stringify([i.bad, i.test, i.failure]))).size !== incidents.length ||
      new Set(scenarios).size !== scenarios.length || incidents.some((i) => i.bad === i.fixed)) {
    throw new ValidationError("expected distinct incident ids, (bad, test, failure) tuples, scenario digests and a different fix");
  }
  const digest = createHash("sha256").update(raw).digest("hex");
  const diagnoses = incidents.map((item) => ({ id: item.id, kind: diagnose(item) }));
  return { manifest, digest, diagnoses };
}
