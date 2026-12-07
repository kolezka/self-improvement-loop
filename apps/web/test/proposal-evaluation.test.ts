import { describe, expect, test } from "bun:test";
import { proposalEvaluationSummary } from "../src/lib/proposal-evaluation.ts";

describe("proposalEvaluationSummary", () => {
  test("names the exact split replacement and evaluation counts", () => {
    expect(proposalEvaluationSummary({
      kind: "split",
      parent: "shared-tools",
      children: ["shared-tools-search", "shared-tools-graph"],
      examples: [],
      overlaps: ["e1"],
      misses: ["e2", "e3"],
      recurring_sessions: 2,
    })).toEqual({ title: "Split evaluation", replacement: "Replaces shared-tools with shared-tools-search, shared-tools-graph.", matched: 1, misses: 2, recurringSessions: 2 });
  });

  test("does not invent children for a refine evaluation", () => {
    expect(proposalEvaluationSummary({
      kind: "refine",
      parent: "timeout-check",
      children: [],
      examples: [],
      overlaps: ["e1"],
      misses: [],
      recurring_sessions: 1,
    })).toEqual({ title: "Proposal evaluation", replacement: "Revises timeout-check.", matched: 1, misses: 0, recurringSessions: 1 });
  });
});
