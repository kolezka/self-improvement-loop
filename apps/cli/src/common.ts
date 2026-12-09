// Shared helpers: world resolution and the top level error mapper.

import { ZodError } from "zod";
import {
  ConfigError,
  GitError,
  LockHeld,
  ProviderError,
  ReviewError,
  StateReadError,
  StateWriteError,
  type Config,
  type World,
  ValidationError,
  worldForCwd,
  worldNamed,
} from "@sil/core";
import { SyncError } from "@sil/sync";

/** `--world <name>` when given, else the world that owns the current cwd. */
export function resolveWorld(cfg: Config, name: string | undefined): World {
  if (name) return worldNamed(cfg, name);
  return worldForCwd(cfg, process.cwd());
}

/** `["worlds", 0, "name"]` as `worlds[0].name`. */
function zodField(path: readonly PropertyKey[]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else out += out === "" ? String(seg) : `.${String(seg)}`;
  }
  return out || "(root)";
}

function zodDetail(err: ZodError): string {
  return err.issues.map((i) => `${zodField(i.path)}: ${i.message}`).join("; ");
}

/** Maps a thrown error to (stderr line, exit code). Returns null when the
 * error is not one of the mapped domain errors: the caller should rethrow so
 * an unexpected bug still shows a stack trace instead of being swallowed. */
export function mapKnownError(err: unknown): number | null {
  // A ZodError's stack is just the class name, so the default branch in run()
  // used to print the bare word "ZodError".
  if (err instanceof ZodError) {
    console.error(`config error: ${zodDetail(err)}`);
    return 1;
  }
  if (err instanceof LockHeld) {
    console.error(`error: ${err.message}`);
    return 2;
  }
  if (err instanceof ConfigError) {
    console.error(`error: ${err.message}`);
    return 2;
  }
  if (err instanceof ValidationError && /^world name .* is not a valid world name$/.test(err.message)) {
    console.error(`error: ${err.message}`);
    return 2;
  }
  if (
    err instanceof ReviewError ||
    err instanceof GitError ||
    err instanceof ProviderError ||
    err instanceof ValidationError ||
    err instanceof StateReadError ||
    err instanceof StateWriteError ||
    err instanceof SyncError
  ) {
    console.error(`error: ${err.message}`);
    return 1;
  }
  return null;
}
