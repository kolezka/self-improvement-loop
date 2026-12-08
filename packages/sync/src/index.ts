// @sil/sync: the sil-data branch of a synced world's target. Each machine
// exports its own evidence there and reads its peers' through @sil/store.

export { type ExportOptions, type ExportResult, exportNew } from "./export.ts";
export { emptySyncState, readSyncState, type SyncState, writeSyncState } from "./state.ts";
export { BRANCH, ensureDataTree, fetchData, type MachineClaim, pushIfDue, SyncError } from "./tree.ts";
