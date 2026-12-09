// Row bounds of the retention trim, behind a test-only setter so the package
// root never exposes it (tests import it from @sil/feedback/testing).

/** Rows each worker run keeps per hook-written stream (per world for payload
 * samples), oldest dropped first. Today's line bounds, as rows (design D11). */
export const TRIM_BOUNDS = { hook_runs: 40000, nudge_fires: 5000, payload_samples: 2000 } as const;

export type TrimBounds = Record<keyof typeof TRIM_BOUNDS, number>;

let bounds: TrimBounds = TRIM_BOUNDS;

export const trimBounds = (): TrimBounds => bounds;

/** Lower the trim bounds in a test; null restores TRIM_BOUNDS. */
export function setTrimBoundsForTest(next: Partial<TrimBounds> | null): void {
  bounds = next === null ? TRIM_BOUNDS : { ...TRIM_BOUNDS, ...next };
}
