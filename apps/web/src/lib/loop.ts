// Pure helpers for the Loop pane: deciding whether the worker actually
// produced a new run since "run once" was pressed, and the empty-state
// headline.

/** True when `now` is a later instant than `before`. `before` must be
 * captured before the run was triggered: `status.last_run` can already be
 * set from an earlier run, so a plain non-null check stops the poll
 * immediately instead of waiting for the new one to land. */
export function runAdvanced(before: string | null, now: string | null): boolean {
  if (now === null) return false;
  if (before === null) return true;
  const beforeMs = Date.parse(before);
  const nowMs = Date.parse(now);
  if (Number.isNaN(beforeMs) || Number.isNaN(nowMs)) return before !== now;
  return nowMs > beforeMs;
}

/** Headline when the status has no last run. In the gateway the status is
 * this world's, so finished sessions with no run here mean the worker has
 * run, just not for this world yet. */
export function noRunHeadline(gateway: boolean, done: number): string {
  return gateway && done > 0 ? "No run recorded for this world yet." : "The worker has not run yet.";
}

/** The Worlds pane blurb. The gateway holds only its own world, so
 * config.yaml is read only there; aliases.set is scoped to the world and
 * stays editable. */
export function worldsBlurb(gateway: boolean): string {
  return gateway
    ? "config.yaml is read only here. The pattern aliases for this world can still be edited."
    : "Edit config.yaml and the pattern aliases for this world.";
}

/** The Sources line of a plan action. curriculum.plan leaves the ids out when
 * the reply would pass OpenClaw's cap; the count still says how many there are. */
export function sourcesLine(action: { sources?: readonly string[]; source_count: number }): string {
  if (action.sources?.length) return action.sources.join(", ");
  if (action.source_count > 0) return `${action.source_count} reflection(s), ids left out to fit the console reply`;
  return "unavailable";
}
