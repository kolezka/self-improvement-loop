export type OperatorRequestState = "queued" | "running" | "done" | "stale" | "failed" | "cancelled";
export type RequestTone = "accent" | "ok" | "warn" | "err" | "muted";

export function requestStateLabel(state: OperatorRequestState): string {
  return { queued: "Queued", running: "In progress", done: "Completed", stale: "Stale", failed: "Failed", cancelled: "Cancelled" }[state];
}

export function requestStateTone(state: OperatorRequestState): RequestTone {
  const tones: Record<OperatorRequestState, RequestTone> = {
    queued: "accent",
    running: "accent",
    done: "ok",
    stale: "warn",
    failed: "err",
    cancelled: "muted",
  };
  return tones[state];
}
