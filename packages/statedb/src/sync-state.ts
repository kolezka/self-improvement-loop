// Per-world sync state in the loop-state database (doc `sync_state`). Export
// progress lives in the sil-data branch; `exported` only mirrors it. Here, not
// in @sil/sync, so the retention trim validates it with the same reader.

import { StateReadError } from "@sil/core";
import { readDoc, saveDoc } from "./docs.ts";

export interface SyncState {
  last_export: string | null;
  last_push: string | null;
  last_fetch: string | null;
  last_pull: string | null;
  /** Highest committed row id per stream, the retention trim floor. */
  exported: Record<string, number>;
  /** Rows without a world per stream; they are never exported. */
  worldless: Record<string, number>;
  /** Highest row id per stream already counted into `worldless`, so a rescan never counts twice. */
  worldless_scanned: Record<string, number>;
  /** Quarantined lines per stream at the last export: they never became rows, so they are not exported. */
  quarantined: Record<string, number>;
  /** The origin sil-data head this machine last fetched or pushed; once set, a missing branch on origin is an error. */
  remote_seen: string | null;
  /** The last failure of each step, cleared only by that step's own success. */
  errors: SyncErrors;
  pull_error: string | null;
}

export type SyncStep = "tree" | "export" | "push" | "fetch";
export type SyncErrors = Record<SyncStep, string | null>;

const STEPS: readonly SyncStep[] = ["tree", "export", "push", "fetch"];
const TEXT_KEYS = ["last_export", "last_push", "last_fetch", "last_pull", "remote_seen", "pull_error"] as const;
const COUNT_KEYS = ["exported", "worldless", "worldless_scanned", "quarantined"] as const;

export function emptySyncState(): SyncState {
  return {
    last_export: null,
    last_push: null,
    last_fetch: null,
    last_pull: null,
    exported: {},
    worldless: {},
    worldless_scanned: {},
    quarantined: {},
    remote_seen: null,
    errors: { tree: null, export: null, push: null, fetch: null },
    pull_error: null,
  };
}

function counts(raw: unknown, label: string): Record<string, number> {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new StateReadError(`${label} is not an object`);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!Number.isSafeInteger(v) || (v as number) < 0) throw new StateReadError(`${label}.${k} is not a row count`);
    out[k] = v as number;
  }
  return out;
}

/** The world's sync state; the empty state when none was written. A stored
 * document with a missing or mistyped field throws StateReadError. */
export function readSyncState(world: string): SyncState {
  const raw = readDoc("sync_state", world, "strict");
  if (raw === null) return emptySyncState();
  const label = `the sync state of world ${JSON.stringify(world)}`;
  const state = emptySyncState();
  for (const key of TEXT_KEYS) {
    if (!Object.hasOwn(raw, key)) throw new StateReadError(`${label} has no ${key}`);
    const v = raw[key];
    if (v !== null && typeof v !== "string") throw new StateReadError(`${label}: ${key} is not a string or null`);
    state[key] = v;
  }
  for (const key of COUNT_KEYS) {
    if (!Object.hasOwn(raw, key)) throw new StateReadError(`${label} has no ${key}`);
    state[key] = counts(raw[key], `${label}: ${key}`);
  }
  const errors = raw["errors"];
  if (errors === null || typeof errors !== "object" || Array.isArray(errors)) throw new StateReadError(`${label}: errors is not an object`);
  for (const step of STEPS) {
    if (!Object.hasOwn(errors, step)) throw new StateReadError(`${label}: errors has no ${step}`);
    const v = (errors as Record<string, unknown>)[step];
    if (v !== null && typeof v !== "string") throw new StateReadError(`${label}: errors.${step} is not a string or null`);
    state.errors[step] = v;
  }
  return state;
}

export function writeSyncState(world: string, s: SyncState): void {
  saveDoc("sync_state", world, { ...s, errors: { ...s.errors } });
}
