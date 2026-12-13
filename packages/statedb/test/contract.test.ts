// Runs the backend contract suites once per registered backend. See
// test/contract/harness.ts.

import { describe, expect, test } from "bun:test";
import { CAPABILITIES } from "../src/backend.ts";
import { registeredBackends } from "../src/testing.ts";
import { type ContractSuite, contractPlan, runContract } from "./contract/harness.ts";
import { SUITES } from "./contract/suites.ts";

describe("contract harness", () => {
  test("every capability has a suite, and SQLite is registered with all of them", () => {
    expect([...new Set(SUITES.map((s) => s.capability))].sort()).toEqual([...CAPABILITIES].sort());
    const sqlite = registeredBackends().find((b) => b.kind === "sqlite");
    expect(sqlite?.capabilities).toEqual(CAPABILITIES);
  });

  test("postgres is registered for every capability, import and status included (design Phase 4)", () => {
    const postgres = registeredBackends().find((b) => b.kind === "postgres");
    expect(postgres?.capabilities).toEqual(CAPABILITIES);
  });

  test("every registered backend gets every suite for the capabilities it declares", () => {
    expect(registered).toEqual(registeredBackends().map((b) => ({ kind: b.kind, suites: SUITES.filter((s) => b.capabilities.includes(s.capability)).length })));
    expect(registered.every((r) => r.suites > 0)).toBe(true);
  });

  test("a plan that would run no suite for a backend is refused", () => {
    const sqlite = registeredBackends().filter((b) => b.kind === "sqlite");
    const suite = (capability: ContractSuite["capability"]): ContractSuite => ({ capability, name: "x", define: () => {} });
    expect(() => contractPlan([], sqlite)).toThrow("backend sqlite would run no contract suite");
    expect(() => contractPlan(SUITES, [])).toThrow("no backend is registered");
    const none = { ...sqlite[0]!, capabilities: [] };
    expect(() => contractPlan([suite(CAPABILITIES[0]!)], [none])).toThrow("backend sqlite would run no contract suite");
    expect(contractPlan([suite(CAPABILITIES[0]!)], sqlite)).toEqual([{ kind: "sqlite", suites: 1 }]);
  });
});

const registered = runContract(SUITES);
