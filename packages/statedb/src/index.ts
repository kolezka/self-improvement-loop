// The public face of @sil/statedb. Operations come from api.ts, which hands
// each call to the configured StateBackend. The raw SQLite handle is not
// here: tests take it from @sil/statedb/testing.

export {
  appendRecord,
  appendRecordOrSpill,
  checkStateBackend,
  closeState,
  configuredBackendKind,
  countQuarantined,
  deleteRecordIds,
  dropQuarantine,
  ensureImported,
  exportJsonl,
  exportLegacy,
  importAll,
  listQuarantine,
  migrateLegacy,
  nudgeFireTrimCandidates,
  readAliases,
  readDoc,
  readRecords,
  readReflectionIndex,
  readRowsAfter,
  replaceAliases,
  replaceStream,
  saveDoc,
  setStateBackendGuard,
  stateStatus,
  streamWorlds,
  trimStream,
  updateReflectionIndex,
  usageCompactionCandidates,
  withStatePin,
} from "./api.ts";
export type { Capability, StateBackend } from "./backend.ts";
export type { DocMode } from "./docs.ts";
export { type ImportAllResult, type ImportFailure, type ImportIo, type ImportOutcome, reasonOf, setImportIoForTest } from "./import.ts";
export { MIGRATIONS, SCHEMA_VERSION } from "./migrations.ts";
export { TRIM_CHUNK_ROWS } from "./retention.ts";
export type { ReflectionIndexRow, ReflectionIndexUpsert } from "./reflection-index.ts";
export { emptySyncState, type PullRecord, readSyncState, type SyncErrors, type SyncState, type SyncStep, writeSyncState } from "./sync-state.ts";
export { listSpillSegments, openSpillPath, SPILL_MAX_SEGMENTS, SPILL_SEAL_BYTES } from "./spill.ts";
export type {
  BackupCheck,
  ExportLegacyResult,
  GlobalStream,
  QuarantineEntry,
  StateStatus,
  StatusDoc,
  StatusImport,
  StatusStream,
} from "./status.ts";
export { logStateLineOnce, type ReadMode, type ReadResult, type ReplaceResult, type Stream, STREAMS } from "./streams.ts";
export {
  type DocName,
  legacyWorlds,
  legacyWorldsReport,
  type PerWorldStore,
  type StoreKind,
  type StoreName,
  type StoreRef,
  STORES,
  type StoreSpec,
  worldKey,
} from "./stores.ts";
