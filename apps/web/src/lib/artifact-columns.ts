// The column set both artifact tables render, promoted and already on the
// host, so the two cannot drift apart. A test pins it against the pane.

export interface ArtifactColumn {
  label: string;
  num: boolean;
}

export const ARTIFACT_COLUMNS: readonly ArtifactColumn[] = [
  { label: "Pattern", num: false },
  { label: "Type", num: false },
  { label: "Served by", num: false },
  { label: "Status", num: false },
  { label: "Reflections", num: true },
  { label: "Uses, 30 days", num: true },
  { label: "Helpful", num: true },
  { label: "Misfired", num: true },
  { label: "Human votes", num: false },
  { label: "Recurred, 30 days", num: true },
  { label: "Rate, baseline", num: false },
  { label: "Rate, since promotion day (UTC)", num: false },
  { label: "Rate, since revision", num: false },
  { label: "Proposal", num: false },
  { label: "Reason", num: false },
  { label: "Actions", num: false },
];
