export function formatOptionalCount(value: number | null | undefined): string {
  return value === null || value === undefined ? "unavailable" : String(value);
}
