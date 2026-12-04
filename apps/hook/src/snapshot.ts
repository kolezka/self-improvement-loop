// Hook config snapshot: the plain-JSON view of config.yaml the engine writes
// and the hook reads. Ported from sil/hook.py's _default_world, _load_snapshot.
// The coercion itself lives in @sil/core/hook-snapshot, which is pure; this
// file supplies the file read, the data dir and the plugin root.
// Only paths.ts/hook-snapshot.ts are imported here, never schemas.ts/config.ts:
// the hook must not depend on zod or yaml at runtime (see main.ts).

import { readFileSync } from "node:fs";
import * as paths from "@sil/core/paths";
import { DEFAULT_WORKER, coerceSnapshot, defaultWorldFor, snapshotFromText } from "@sil/core/hook-snapshot";
import type { HookSnapshot, HookWorld, WorkerConfig } from "@sil/core/hook-snapshot";

export type { HookSnapshot, HookWorld, WorkerConfig };
export { DEFAULT_WORKER };

export function defaultWorld(): HookWorld {
  return defaultWorldFor(paths.defaultTarget("default"));
}

function defaultPluginRoot(): string {
  return process.env["CLAUDE_PLUGIN_ROOT"] ?? paths.pluginRoot();
}

/** The snapshot file, or the single-default-world snapshot when there is no
 * file (before `sil init`). A file that exists but cannot be read, parsed or
 * coerced comes back with `malformed` set, so resolveWorld refuses every cwd
 * instead of routing sessions to the default world. Never throws. */
export function loadSnapshot(): HookSnapshot {
  const defaults = { defaultWorld: defaultWorld(), pluginRoot: defaultPluginRoot() };
  let text: string | null;
  try {
    text = readFileSync(paths.hookSnapshotFile(), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
      return { ...coerceSnapshot(undefined, defaults), malformed: "hook snapshot is unreadable" };
    }
    text = null;
  }
  return snapshotFromText(text, defaults);
}

/** Whether `sil init` has run: the snapshot file was actually read and
 * parsed, not merely present. An existing file this process cannot read
 * (permissions, a half-written disk) must read the same as "never
 * init'ed", the definition apps/hook-module's `state.snapshotPresent`
 * already uses (`readTextIfPresent` succeeding), so the SessionStart status
 * line cannot say "active" in one hook path while the other says nothing or
 * hints at init. `existsSync` alone is not this signal: it is true for a
 * file that then fails to read. */
export function snapshotPresent(): boolean {
  try {
    readFileSync(paths.hookSnapshotFile(), "utf8");
    return true;
  } catch {
    return false;
  }
}
