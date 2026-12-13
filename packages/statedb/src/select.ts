// Which StateBackend serves this process: config.yaml `state.backend`, read
// again whenever the file changes, so a save from sil web's config editor
// takes effect on the next operation; switching away closes the old backend
// and so releases a postgres connection. A backend that is configured but not
// registered in this build fails loud; nothing falls back to SQLite.

import { AsyncLocalStorage } from "node:async_hooks";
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
    if (configure) return postgresBackend.select(choice);
    new PostgresBackend().configure(choice);
  }
  return entry.backend;
}

/** A backend that is no longer selected: a postgres instance closes once no
 * pinned run uses it, anything else closes now. */
function retire(backend: StateBackend): void {
  if (backend instanceof PostgresBackend) backend.closeOrDefer();
  else backend.close();
}

/** The backend config.yaml selects, or inside withStatePin the one pinned
 * for that run. Throws ConfigError when config.yaml cannot be read, when
 * postgres has no DSN, and when the selected backend is not part of this
 * build. */
export function stateBackend(): StateBackend {
  const pin = pins.getStore();
  if (pin?.backend) return pin.backend;
  const backend = resolveBackend();
  if (pin) hold(pin, backend);
  return backend;
}

/** Pin `backend` for a run; a postgres instance counts its pinned runs. */
function hold(pin: { backend: StateBackend | null }, backend: StateBackend): void {
  pin.backend = backend;
  if (backend instanceof PostgresBackend) backend.pin();
}

const pins = new AsyncLocalStorage<{ backend: StateBackend | null }>();

/** Run `fn` with one backend for all of it: the backend config.yaml selects
 * when `fn` starts, kept by every state call inside even if config.yaml
 * changes meanwhile; a switch takes effect from the next pinned run. sil web
 * runs each op in one, so an op never writes to one backend and reads back
 * from another. When no backend can be picked at the start (config.yaml
 * unreadable, or the guard refuses), the first state call inside picks it,
 * and raises that error itself: an op that touches no state still runs. */
export function withStatePin<T>(fn: () => T): T {
  const pin: { backend: StateBackend | null } = { backend: null };
  try {
    hold(pin, resolveBackend());
  } catch {
    pin.backend = null;
  }
  const done = (): void => {
    if (pin.backend instanceof PostgresBackend) pin.backend.unpin();
  };
  let result: T;
  try {
    result = pins.run(pin, fn);
  } catch (error) {
    done();
    throw error;
  }
  // Any thenable is async, not only this realm's Promise: a promise from
  // node:vm fails instanceof and would unpin before it settles.
  let then: unknown;
  try {
    then = (typeof result === "object" && result !== null) || typeof result === "function" ? (result as { then?: unknown }).then : undefined;
  } catch (error) {
    done();
    throw error;
  }
  if (typeof then === "function") return Promise.resolve(result).finally(done) as T;
  done();
  return result;
}

function resolveBackend(): StateBackend {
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
    if (previous !== null) retire(previous.backend);
    throw error;
  }
  if (previous !== null && previous.backend !== backend) retire(previous.backend);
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
 * call reads config.yaml again. A postgres instance a pinned run still uses
 * closes when that run ends, not under it. */
export function closeState(): void {
  selected = null;
  for (const entry of REGISTERED.values()) entry.backend.close();
}

/** Every backend this build can serve, in registration order. */
export const registeredBackends = (): RegisteredBackend[] => [...REGISTERED.values()];
