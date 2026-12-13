// Which StateBackend serves this process: config.yaml `state.backend`, read
// again whenever the file changes, so a save from sil web's config editor
// takes effect on the next operation; switching away closes the old backend
// and so releases a postgres connection. A backend that is configured but not
// registered in this build fails loud; nothing falls back to SQLite.

import { statSync } from "node:fs";
import { resolve } from "node:path";
import { type Config, ConfigError, loadConfig, paths, type StateBackendKind, stateBackendChoice } from "@sil/core";
import type { Capability, StateBackend } from "./backend.ts";
import { CAPABILITIES } from "./backend.ts";
import { PG_CAPABILITIES, PostgresBackend, postgresBackend } from "./pg-backend.ts";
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
  ["postgres", { kind: "postgres", backend: postgresBackend, capabilities: PG_CAPABILITIES }],
]);

let selected: { configPath: string; stamp: string; kind: StateBackendKind; backend: StateBackend } | null = null;

let guard: ((kind: StateBackendKind) => void) | null = null;

/** Install a check that runs before every state operation with the kind
 * about to serve it, and refuses it by throwing. sil web installs one so its
 * own thread never runs, and so never blocks on, a postgres call. null removes it. */
export function setStateBackendGuard(check: ((kind: StateBackendKind) => void) | null): void {
  guard = check;
}

/** Identity of config.yaml's current content: inode, size and mtime in
 * nanoseconds. saveConfig writes through a rename, so a save changes the inode
 * even within one mtime tick. null when the file cannot be stat'ed: nothing is
 * cached, and loadConfig reports the error as a ConfigError. */
function configStamp(path: string): string | null {
  try {
    const st = statSync(path, { bigint: true });
    return `${st.ino}:${st.size}:${st.mtimeNs}`;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? "absent" : null;
  }
}

/** The registered backend `cfg` selects, pointed at its database. Throws
 * ConfigError when postgres has no DSN or a bad CA file, and when the
 * backend is not part of this build. `configure` false only checks. */
function backendFor(cfg: Config, configure = true): StateBackend {
  const choice = stateBackendChoice(cfg);
  const entry = REGISTERED.get(choice.backend);
  if (entry === undefined) throw new ConfigError(`state.backend is ${choice.backend}, but this build has no ${choice.backend} backend yet`);
  if (choice.backend === "postgres") {
    if (configure) postgresBackend.configure(choice);
    else new PostgresBackend().configure(choice);
  }
  return entry.backend;
}

/** The backend config.yaml selects. Throws ConfigError when config.yaml
 * cannot be read, when postgres has no DSN, and when the selected backend is
 * not part of this build. */
export function stateBackend(): StateBackend {
  const configPath = resolve(paths.configFile());
  const stamp = configStamp(configPath);
  if (stamp !== null && selected !== null && selected.configPath === configPath && selected.stamp === stamp) {
    guard?.(selected.kind);
    return selected.backend;
  }
  const previous = selected;
  selected = null;
  let backend: StateBackend;
  let kind: StateBackendKind;
  try {
    const cfg = loadConfig(configPath);
    kind = cfg.state.backend;
    guard?.(kind);
    backend = backendFor(cfg);
  } catch (error) {
    // Nothing is selected now, so nothing may stay open: a postgres session
    // would otherwise outlive a config.yaml that stopped parsing.
    previous?.backend.close();
    throw error;
  }
  if (previous !== null && previous.backend !== backend) previous.backend.close();
  if (stamp !== null) selected = { configPath, stamp, kind, backend };
  return backend;
}

let named: { configPath: string; stamp: string; kind: StateBackendKind } | null = null;

/** The backend kind config.yaml names, without configuring or opening it:
 * for sil web, which routes state work by it on every request. Throws the
 * ConfigError loadConfig throws. */
export function configuredBackendKind(): StateBackendKind {
  const configPath = resolve(paths.configFile());
  const stamp = configStamp(configPath);
  if (stamp !== null && named !== null && named.configPath === configPath && named.stamp === stamp) return named.kind;
  named = null;
  const kind = loadConfig(configPath).state.backend;
  if (stamp !== null) named = { configPath, stamp, kind };
  return kind;
}

/** Throws the ConfigError stateBackend() would throw once `cfg` is saved.
 * For a caller that writes state before it saves the config it will run
 * under, such as a bundle restore onto a fresh host. */
export function checkStateBackend(cfg: Config): void {
  backendFor(cfg, false);
}

/** Close every registered backend and forget the selection, so the next
 * call reads config.yaml again. */
export function closeState(): void {
  selected = null;
  for (const entry of REGISTERED.values()) entry.backend.close();
}

/** Every backend this build can serve, in registration order. */
export const registeredBackends = (): RegisteredBackend[] => [...REGISTERED.values()];
