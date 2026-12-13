// The loop-state storage contract. Each method is one operation statedb
// exports, not a SQL driver: a backend on a network database must be free to
// do an append or a trim in one round trip, which a query-level shim forbids.
// The public functions in api.ts keep their synchronous signatures and
// delegate here.

import type { DocMode } from "./docs.ts";
import type { ImportAllResult, ImportOutcome } from "./import.ts";
import type { ReflectionIndexRow, ReflectionIndexUpsert } from "./reflection-index.ts";
import type { ExportLegacyResult, QuarantineEntry, StateStatus } from "./status.ts";
import type { DocName, StoreName, StoreRef } from "./stores.ts";
import type { ReadMode, ReadResult, ReplaceResult } from "./streams.ts";
import type { Stream } from "./stream-table.ts";

/** Groups of operations a backend can serve. The contract harness runs a
 * suite only on the backends that declare its capability, so a backend can
 * join one group at a time. */
export const CAPABILITIES = ["streams", "docs", "aliases", "reflection_index", "retention", "import", "status"] as const;
export type Capability = (typeof CAPABILITIES)[number];

export interface StateBackend {
  // streams
  appendRecord(stream: Stream, record: Record<string, unknown>, world?: string): void;
  readRecords(stream: Stream, mode: ReadMode, world?: string): ReadResult;
  readRowsAfter(stream: Stream, afterId: number, limit: number): { id: number; body: string }[];
  countQuarantined(stream: Stream): number;
  exportJsonl(stream: Stream, world?: string): string | null;
  replaceStream(stream: Stream, jsonl: string, source: string, force: boolean, world?: string): ReplaceResult;
  // documents and aliases
  readDoc(name: DocName, world: string | null, mode: DocMode): Record<string, unknown> | null;
  saveDoc(name: DocName, world: string | null, value: Record<string, unknown>): void;
  readAliases(world: string, mode: DocMode): Record<string, string>;
  replaceAliases(world: string, aliases: Record<string, string>): void;
  // reflections index
  readReflectionIndex(dirWorld: string): ReflectionIndexRow[];
  updateReflectionIndex(dirWorld: string, upserts: ReflectionIndexUpsert[], deletes: { path: string; indexedAt: string }[]): void;
  // retention
  usageCompactionCandidates(cutoff: string, floors: ReadonlyMap<string, number>): number[];
  nudgeFireTrimCandidates(keep: number, floors: ReadonlyMap<string, number>): number[];
  deleteRecordIds(stream: Stream, ids: readonly number[]): number;
  trimStream(stream: Stream, world: string | null, keep: number): number;
  streamWorlds(stream: Stream): string[];
  // legacy and spill import
  ensureImported(ref: StoreRef): ImportOutcome[];
  importAll(): ImportAllResult;
  // status, quarantine, export
  stateStatus(): StateStatus;
  listQuarantine(store?: StoreName): QuarantineEntry[];
  dropQuarantine(store: StoreName, world?: string): number;
  exportLegacy(force: boolean): ExportLegacyResult;
  migrateLegacy(): ImportAllResult & { resumed: string | null };
  /** Release every handle or connection this process holds. Safe to call
   * when nothing is open. */
  close(): void;
}
