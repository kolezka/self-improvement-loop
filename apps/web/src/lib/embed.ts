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
  if (method !== "GET" && method !== "HEAD" && (forced || isEmbedded(win))) throw new ReadOnlyError();
}

/** True in an iframe, or when the host says this viewer cannot write (an
 * OpenClaw operator without operator.write). Set before the app mounts. */
export let readOnly = isEmbedded();
let forced = false;

export function setReadOnly(value: boolean): void {
  forced = value;
  readOnly = value || isEmbedded();
}

export function reviewHref(loc: Location): string {
  return loc.origin + loc.pathname + "#/review";
}
