import childProcess from "node:child_process";

const MAX_STDERR_CHARS = 4096;
const MAX_DETAIL_CHARS = 240;
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi;

/** First non-empty stderr line, capped, with `scheme://user:pass@` reduced to
 * `scheme://<redacted>@`, so a warning can name the error without leaking a DSN. */
export function stderrDetail(stderr: string): string {
  const line = stderr.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  return line.replace(URL_CREDENTIALS, "$1<redacted>@").slice(0, MAX_DETAIL_CHARS);
}

/** Fire and forget: a hook never waits on sil. A failure is logged with the
 * first stderr line and reported through `onFail` so the caller can retry later. */
export function runSil(sil: string, args: string[], warn: (message: string) => void, onFail: () => void = () => {}): void {
  const describe = `sil ${args[0]} ${args[1]}`;
  try {
    const child = childProcess.spawn(sil, args, { detached: true, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr?.setEncoding("utf8");
    child.stderr?.on("data", (chunk: string) => {
      if (stderr.length < MAX_STDERR_CHARS) stderr += chunk.slice(0, MAX_STDERR_CHARS - stderr.length);
    });
    child.on("error", (err) => {
      warn(`${describe} could not start: ${err.message}`);
      onFail();
    });
    child.on("exit", (code, signal) => {
      if ((code !== 0 && code !== null) || signal) {
        const detail = stderrDetail(stderr);
        warn(`${describe} failed: ${signal ?? `exit ${code}`}${detail ? `: ${detail}` : ""}`);
        onFail();
      }
    });
    child.unref();
    // The stderr pipe is a socket: unref it too, or it keeps the gateway's event loop alive.
    (child.stderr as { unref?: () => void } | null)?.unref?.();
  } catch (err) {
    warn(`${describe} could not start: ${err instanceof Error ? err.message : String(err)}`);
    onFail();
  }
}
