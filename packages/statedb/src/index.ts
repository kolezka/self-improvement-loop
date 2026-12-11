export { readAliases, replaceAliases } from "./aliases.ts";
export { type DocMode, readDoc, saveDoc } from "./docs.ts";
export {
  ensureImported,
  importAll,
  type ImportAllResult,
  type ImportFailure,
  type ImportIo,
  type ImportOutcome,
  reasonOf,
  setImportIoForTest,
} from "./import.ts";
export { MIGRATIONS, SCHEMA_VERSION } from "./migrations.ts";
export { closeState, openState } from "./open.ts";
export { deleteRecordIds, nudgeFireTrimCandidates, streamWorlds, TRIM_CHUNK_ROWS, trimStream, usageCompactionCandidates } from "./retention.ts";
export { readReflectionIndex, type ReflectionIndexRow, type ReflectionIndexUpsert, updateReflectionIndex } from "./reflection-index.ts";
export { emptySyncState, type PullRecord, readSyncState, type SyncErrors, type SyncState, type SyncStep, writeSyncState } from "./sync-state.ts";
export { listSpillSegments, openSpillPath, SPILL_MAX_SEGMENTS, SPILL_SEAL_BYTES } from "./spill.ts";
export {
  type BackupCheck,
  dropQuarantine,
  exportLegacy,
  type ExportLegacyResult,
  type GlobalStream,
  listQuarantine,
  type QuarantineEntry,
  migrateLegacy,
  stateStatus,
  type StateStatus,
  type StatusDoc,
  type StatusImport,
  type StatusStream,
} from "./status.ts";
export {
  appendRecord,
  countQuarantined,
  exportJsonl,
  logStateLineOnce,
  type ReadMode,
  type ReadResult,
  readRecords,
  readRowsAfter,
  replaceStream,
  type ReplaceResult,
  type Stream,
  STREAMS,
} from "./streams.ts";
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
