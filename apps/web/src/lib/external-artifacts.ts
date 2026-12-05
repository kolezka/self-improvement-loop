// Rows of artifacts.external: what the host already has that sil did not
// promote. Pure helpers so the pane's filter and vote rules are testable.

export interface ExternalRateWindow {
  sessions: number;
  hits: number;
  rate: number | null;
}

export interface ExternalScorecard {
  uses_30d: number;
  helpful: number;
  misfired: number;
  human_good: number;
  human_bad: number;
  recurrence_30d: number;
  proposal: string;
  reason: string;
  rate_baseline: ExternalRateWindow | null;
  rate_since_promotion: ExternalRateWindow | null;
  rate_since_revision: ExternalRateWindow | null;
}

export interface ExternalRow {
  ref: string;
  artifact_type: "skill" | "agent" | "hook" | "rules";
  name: string;
  source: string;
  path: string;
  uses_30d: number | null;
  // As on a router.inventory row, so both tables render the same columns.
  served_by: string;
  status: "external";
  reflections: number;
  scorecard: ExternalScorecard | null;
}

export interface ExternalList {
  rows: ExternalRow[];
  truncated: boolean;
}

export interface ExternalPreview {
  ref: string;
  path: string;
  body: string;
  truncated: boolean;
}

// The same pattern as ARTIFACT_REF_RE in @sil/core schemas (a test pins the
// two together). The browser bundle cannot import the core root.
const VOTABLE_REF_RE = /^(?=.{1,200}$)(?!.*\.\.)(skill|hook|rule|agent):[A-Za-z0-9][A-Za-z0-9._-]*(?::[A-Za-z0-9][A-Za-z0-9._-]*)*(?:#[1-9][0-9]{0,3})?$/;

/** feedback.add only takes a ref that matches ARTIFACT_REF_RE. A rules file
 * does not, nor does a name with a space or a "/", so the pane hides the vote
 * for those rather than offering one that fails. */
export function canVoteExternal(row: Pick<ExternalRow, "ref">): boolean {
  return VOTABLE_REF_RE.test(row.ref);
}

export function externalSources(rows: readonly ExternalRow[]): string[] {
  return [...new Set(rows.map((r) => r.source))].sort();
}

/** Case-insensitive substring over name, ref and path, then an exact source
 * match when one is chosen. */
export function filterExternal(rows: readonly ExternalRow[], query: string, source: string): ExternalRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (source && r.source !== source) return false;
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || r.ref.toLowerCase().includes(q) || r.path.toLowerCase().includes(q);
  });
}
