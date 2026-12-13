// Runs the backend contract suites once per registered backend. See
// test/contract/harness.ts.

import { describe, expect, test } from "bun:test";
import { CAPABILITIES } from "../src/backend.ts";
import { registeredBackends } from "../src/testing.ts";
import { runContract } from "./contract/harness.ts";
import { SUITES } from "./contract/suites.ts";

describe("contract harness", () => {
  test("every capability has a suite, and SQLite is registered with all of them", () => {
    expect([...new Set(SUITES.map((s) => s.capability))].sort()).toEqual([...CAPABILITIES].sort());
    const sqlite = registeredBackends().find((b) => b.kind === "sqlite");
    expect(sqlite?.capabilities).toEqual(CAPABILITIES);
  });
});

runContract(SUITES);
