export interface ProposalEvaluationInput {
  kind: "refine" | "split";
  parent: string;
  children: string[];
  overlaps: string[];
  misses: string[];
  recurring_sessions: number;
}

export interface ProposalEvaluationSummary {
  title: string;
  replacement: string;
  matched: number;
  misses: number;
  recurringSessions: number;
}

export function proposalEvaluationSummary(evaluation: ProposalEvaluationInput): ProposalEvaluationSummary {
  return {
    title: evaluation.kind === "split" ? "Split evaluation" : "Proposal evaluation",
    replacement: evaluation.kind === "split"
      ? `Replaces ${evaluation.parent} with ${evaluation.children.join(", ")}.`
      : `Revises ${evaluation.parent}.`,
    matched: evaluation.overlaps.length,
    misses: evaluation.misses.length,
    recurringSessions: evaluation.recurring_sessions,
  };
}
