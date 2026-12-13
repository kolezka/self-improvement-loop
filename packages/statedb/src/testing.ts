// Test-only entry point: the raw SQLite handle for fixtures and the backend
// registry for the contract harness. Non-test code must not import this
// module; test/handle-closure.test.ts enforces it.

export { openState } from "./open.ts";
export { type RegisteredBackend, registeredBackends, stateBackend } from "./select.ts";
