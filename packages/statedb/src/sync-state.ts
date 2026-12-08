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
  /** What the last pull that returned reported; null before the first one. */
  last_pull_result: PullRecord | null;
}

/** The part of a default-branch pull result the operator reads later. */
export interface PullRecord {
  pulled: boolean;
  from: string;
  to: string;
  reason: string | null;
  note: string | null;
  ready_error: string | null;
  removed: string[];
  kept: { pattern: string; link: string; reason: string }[];
  /** Why links were not fully reconciled; empty when they were. */
  problems: string[];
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
    last_pull_result: null,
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

const isText = (v: unknown): v is string => typeof v === "string";
const isTextOrNull = (v: unknown): boolean => v === null || typeof v === "string";

function pullRecord(raw: unknown, label: string): PullRecord {
  const bad = (): StateReadError => new StateReadError(`${label}: last_pull_result is not a pull record`);
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw bad();
  const r = raw as Record<string, unknown>;
  if (typeof r["pulled"] !== "boolean" || !isText(r["from"]) || !isText(r["to"])) throw bad();
  if (!isTextOrNull(r["reason"]) || !isTextOrNull(r["note"]) || !isTextOrNull(r["ready_error"])) throw bad();
  const removed = r["removed"];
  const kept = r["kept"];
  if (!Array.isArray(removed) || !removed.every(isText) || !Array.isArray(kept)) throw bad();
  // Absent in a record written before problems were split from the note,
  // when the note also carried failures: it counts as one until the next pull.
  const legacyNote = typeof r["note"] === "string" && r["note"] !== "" ? [r["note"]] : [];
  const problems = Object.hasOwn(r, "problems") ? r["problems"] : legacyNote;
  if (!Array.isArray(problems) || !problems.every(isText)) throw bad();
  for (const k of kept) {
    if (k === null || typeof k !== "object" || Array.isArray(k)) throw bad();
    const e = k as Record<string, unknown>;
    if (!isText(e["pattern"]) || !isText(e["link"]) || !isText(e["reason"])) throw bad();
  }
  return {
    pulled: r["pulled"],
    from: r["from"],
    to: r["to"],
    reason: r["reason"] as string | null,
    note: r["note"] as string | null,
    ready_error: r["ready_error"] as string | null,
    removed: [...removed],
    problems: [...problems],
    kept: kept.map((k) => {
      const e = k as Record<string, string>;
      return { pattern: e["pattern"]!, link: e["link"]!, reason: e["reason"]! };
    }),
  };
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
  // Absent in a state written before pulls were recorded: that is "none yet".
  if (Object.hasOwn(raw, "last_pull_result") && raw["last_pull_result"] !== null) {
    state.last_pull_result = pullRecord(raw["last_pull_result"], label);
  }
  return state;
}

export function writeSyncState(world: string, s: SyncState): void {
  saveDoc("sync_state", world, { ...s, errors: { ...s.errors } });
}
