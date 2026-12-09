// @sil/sync: the sil-data branch of a synced world's target. Each machine
// exports its own evidence there and reads its peers' through @sil/store.

export { type ExportOptions, type ExportPoint, type ExportResult, exportNew } from "./export.ts";
export { emptySyncState, type PullRecord, readSyncState, type SyncErrors, type SyncState, type SyncStep, writeSyncState } from "./state.ts";
export { BRANCH, ensureDataTree, fetchData, type MachineClaim, type PushOptions, pushIfDue, SyncError } from "./tree.ts";
export { checkOriginHistory, type PeerClaim, readMachineClaims } from "./bootstrap.ts";
export { requireSyncGit, setGitVersionProbe } from "./git-version.ts";
export { currentHostname, machineKey, setHostnameProbe } from "./machine.ts";
