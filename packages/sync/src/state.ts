// The sync state reader and writer live in @sil/statedb, shared with the
// retention trim in @sil/feedback.
export { emptySyncState, type PullRecord, readSyncState, type SyncErrors, type SyncState, type SyncStep, writeSyncState } from "@sil/statedb";
