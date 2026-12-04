export function isEmbedded(win?: Window): boolean {
  const target = win ?? (typeof window === "undefined" ? undefined : window);
  if (!target) return false;
  try {
    return target.self !== target.top;
  } catch {
    return true;
  }
}

export class ReadOnlyError extends Error {
  constructor() {
    super("The embedded console is read only.");
    this.name = "ReadOnlyError";
  }
}

export function assertWritable(method: string, win?: Window): void {
  if (method !== "GET" && method !== "HEAD" && isEmbedded(win)) throw new ReadOnlyError();
}

export const readOnly = isEmbedded();

export function reviewHref(loc: Location): string {
  return loc.origin + loc.pathname + "#/review";
}
