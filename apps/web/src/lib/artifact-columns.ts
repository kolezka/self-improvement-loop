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
  { label: "Activity", num: false },
  { label: "Feedback", num: false },
  { label: "Proposal", num: false },
  { label: "Reason", num: false },
  { label: "Actions", num: false },
];
