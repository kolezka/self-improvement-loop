// Which StateBackend serves this process: config.yaml `state.backend`, read
// once per config path. A backend that is configured but not registered in
// this build fails loud; nothing falls back to SQLite.

import { resolve } from "node:path";
import { ConfigError, loadConfig, paths, type StateBackendKind, stateBackendChoice } from "@sil/core";
import type { Capability, StateBackend } from "./backend.ts";
import { CAPABILITIES } from "./backend.ts";
import { sqliteBackend } from "./sqlite-backend.ts";

export interface RegisteredBackend {
  kind: StateBackendKind;
  backend: StateBackend;
  capabilities: readonly Capability[];
}

// A new backend is one more entry here. The contract harness runs every suite
// once per entry, for the capabilities it declares.
const REGISTERED: ReadonlyMap<StateBackendKind, RegisteredBackend> = new Map([
  ["sqlite", { kind: "sqlite", backend: sqliteBackend, capabilities: CAPABILITIES }],
]);

let selected: { configPath: string; backend: StateBackend } | null = null;

/** The backend config.yaml selects. Throws ConfigError when config.yaml
 * cannot be read, when postgres has no DSN, and when the selected backend is
 * not part of this build. */
export function stateBackend(): StateBackend {
  const configPath = resolve(paths.configFile());
  if (selected !== null && selected.configPath === configPath) return selected.backend;
  const choice = stateBackendChoice(loadConfig(configPath));
  const entry = REGISTERED.get(choice.backend);
  if (entry === undefined) throw new ConfigError(`state.backend is ${choice.backend}, but this build has no ${choice.backend} backend yet`);
  selected = { configPath, backend: entry.backend };
  return entry.backend;
}

/** Close every registered backend and forget the selection, so the next
 * call reads config.yaml again. */
export function closeState(): void {
  selected = null;
  for (const entry of REGISTERED.values()) entry.backend.close();
}

/** Every backend this build can serve, in registration order. */
export const registeredBackends = (): RegisteredBackend[] => [...REGISTERED.values()];
