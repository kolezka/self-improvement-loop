// The public loop-state operations. Each one keeps the synchronous signature
// it had before backends existed and delegates to the backend config.yaml
// selects (select.ts). Documentation of each contract lives on the SQLite
// implementation it was written for.

import type { DocMode } from "./docs.ts";
import type { ImportAllResult, ImportOutcome } from "./import.ts";
import type { ReflectionIndexRow, ReflectionIndexUpsert } from "./reflection-index.ts";
import { stateBackend } from "./select.ts";
import type { ExportLegacyResult, QuarantineEntry, StateStatus } from "./status.ts";
import type { DocName, StoreName, StoreRef } from "./stores.ts";
import type { ReadMode, ReadResult, ReplaceResult } from "./streams.ts";
import type { Stream } from "./stream-table.ts";

export function appendRecord(stream: Stream, record: Record<string, unknown>, world?: string): void {
  stateBackend().appendRecord(stream, record, world);
}

export function readRecords(stream: Stream, mode: ReadMode, world?: string): ReadResult {
  return stateBackend().readRecords(stream, mode, world);
}

export function readRowsAfter(stream: Stream, afterId: number, limit: number): { id: number; body: string }[] {
  return stateBackend().readRowsAfter(stream, afterId, limit);
}

export function countQuarantined(stream: Stream): number {
  return stateBackend().countQuarantined(stream);
}

export function exportJsonl(stream: Stream, world?: string): string | null {
  return stateBackend().exportJsonl(stream, world);
}

export function replaceStream(stream: Stream, jsonl: string, source: string, force: boolean, world?: string): ReplaceResult {
  return stateBackend().replaceStream(stream, jsonl, source, force, world);
}

export function readDoc(name: DocName, world: string | null, mode: DocMode): Record<string, unknown> | null {
  return stateBackend().readDoc(name, world, mode);
}

export function saveDoc(name: DocName, world: string | null, value: Record<string, unknown>): void {
  stateBackend().saveDoc(name, world, value);
}

export function readAliases(world: string, mode: DocMode): Record<string, string> {
  return stateBackend().readAliases(world, mode);
}

export function replaceAliases(world: string, aliases: Record<string, string>): void {
  stateBackend().replaceAliases(world, aliases);
}

export function readReflectionIndex(dirWorld: string): ReflectionIndexRow[] {
  return stateBackend().readReflectionIndex(dirWorld);
}

export function updateReflectionIndex(dirWorld: string, upserts: ReflectionIndexUpsert[], deletes: { path: string; indexedAt: string }[]): void {
  stateBackend().updateReflectionIndex(dirWorld, upserts, deletes);
}

export function usageCompactionCandidates(cutoff: string, floors: ReadonlyMap<string, number>): number[] {
  return stateBackend().usageCompactionCandidates(cutoff, floors);
}

export function nudgeFireTrimCandidates(keep: number, floors: ReadonlyMap<string, number>): number[] {
  return stateBackend().nudgeFireTrimCandidates(keep, floors);
}

export function deleteRecordIds(stream: Stream, ids: readonly number[]): number {
  return stateBackend().deleteRecordIds(stream, ids);
}

export function trimStream(stream: Stream, world: string | null, keep: number): number {
  return stateBackend().trimStream(stream, world, keep);
}

export function streamWorlds(stream: Stream): string[] {
  return stateBackend().streamWorlds(stream);
}

export function ensureImported(ref: StoreRef): ImportOutcome[] {
  return stateBackend().ensureImported(ref);
}

export function importAll(): ImportAllResult {
  return stateBackend().importAll();
}

export function stateStatus(): StateStatus {
  return stateBackend().stateStatus();
}

export function listQuarantine(store?: StoreName): QuarantineEntry[] {
  return stateBackend().listQuarantine(store);
}

export function dropQuarantine(store: StoreName, world?: string): number {
  return stateBackend().dropQuarantine(store, world);
}

export function exportLegacy(force: boolean): ExportLegacyResult {
  return stateBackend().exportLegacy(force);
}

export function migrateLegacy(): ImportAllResult & { resumed: string | null } {
  return stateBackend().migrateLegacy();
}

export { checkStateBackend, closeState, configuredBackendKind, setStateBackendGuard, withStatePin } from "./select.ts";
