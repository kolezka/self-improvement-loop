import { expect, test } from "bun:test";
import { ACTIONS } from "../src/contract.ts";
import { canChange, formatRate, sortForReview } from "../src/control-ui.ts";

test("refine and retire show only on live rows a human does not own", () => {
  expect(canChange({ status: "promoted" })).toBe(true);
  expect(canChange({ status: "live", origin: "loop" })).toBe(true);
  expect(canChange({ status: "promoted", origin: "inline" })).toBe(false);
  expect(canChange({ status: "retired" })).toBe(false);
  expect(canChange({ status: "staged" })).toBe(false);
});

test("rates read like the sil console", () => {
  expect(formatRate(null)).toBe("n/a (0 sessions)");
  expect(formatRate({ sessions: 3, hits: 0, rate: null })).toBe("n/a (3 sessions)");
  expect(formatRate({ sessions: 34, hits: 12, rate: 12 / 34 })).toBe("12/34 (35%)");
});

test("the vote schema takes only artifact refs sil accepts", () => {
  const ref = new RegExp(ACTIONS["artifacts.vote"].schema.properties.ref.pattern);
  expect(ref.test("skill:verify-output")).toBe(true);
  expect(ref.test("lesson:verify-output")).toBe(false);
  expect(ref.test("skill:../x")).toBe(false);
});

test("rows the AI verdict flags come first, retire before refine", () => {
  const row = (pattern: string, status: string, proposal: string | null) => ({
    pattern, artifact_type: "skill", served_by: null, status, reflections: 0,
    scorecard: proposal === null ? null : { uses_30d: 0, helpful: 0, misfired: 0, human_good: 0, human_bad: 0, proposal, reason: "" },
  });
  const sorted = sortForReview([
    row("a-retired", "retired", null),
    row("b-keep", "promoted", "keep"),
    row("c-refine", "promoted", "refine"),
    row("d-retire", "promoted", "retire-candidate"),
    row("e-refine", "promoted", "refine"),
  ]);
  expect(sorted.map((r) => r.pattern)).toEqual(["d-retire", "c-refine", "e-refine", "b-keep", "a-retired"]);
});
