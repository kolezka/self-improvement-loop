// Test-only entry point: the raw SQLite handle and log_records insert for fixtures, the backend
// registry for the contract harness, and the postgres backend's test hooks.
// Non-test code must not import this module; test/handle-closure.test.ts
// enforces it.

export { insertLogRow, StoredRecord, withDeletePermit } from "./log-row.ts";
export { openState } from "./open.ts";
export { postgresBackend } from "./pg-backend.ts";
export { ladderSql, PG_SCHEMA_VERSION, writerLockKey } from "./pg-schema.ts";
export { type RegisteredBackend, registeredBackends, stateBackend } from "./select.ts";
