import childProcess from "node:child_process";

/** Fire and forget: a hook never waits on sil. A failure is logged and
 * reported through `onFail` so the caller can retry later. */
export function runSil(sil: string, args: string[], warn: (message: string) => void, onFail: () => void = () => {}): void {
  const describe = `sil ${args[0]} ${args[1]}`;
  try {
    const child = childProcess.spawn(sil, args, { detached: true, stdio: "ignore" });
    child.on("error", (err) => {
      warn(`${describe} could not start: ${err.message}`);
      onFail();
    });
    child.on("exit", (code, signal) => {
      if ((code !== 0 && code !== null) || signal) {
        warn(`${describe} failed: ${signal ?? `exit ${code}`}`);
        onFail();
      }
    });
    child.unref();
  } catch (err) {
    warn(`${describe} could not start: ${err instanceof Error ? err.message : String(err)}`);
    onFail();
  }
}
