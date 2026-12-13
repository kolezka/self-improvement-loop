// The backend contract harness. Each suite is written against the public
// operations only (no SQL, no handle), and runs once per backend registered
// in src/select.ts that declares the suite's capability. The backend is
// chosen the way production chooses it: config.yaml `state.backend` in a
// fresh tmp config dir. Registering a backend there is all it takes to run
// it through every suite it claims.

import { afterEach, beforeEach, describe, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Capability } from "../../src/backend.ts";
import { closeState } from "../../src/index.ts";
import { type RegisteredBackend, registeredBackends, stateBackend } from "../../src/testing.ts";

export interface ContractSuite {
  capability: Capability;
  name: string;
  /** Registers the suite's tests. Called inside the backend's describe block. */
  define(): void;
}

const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"] as const;

/** How many suites each backend runs. Refuses a plan in which a backend
 * would run none, so a backend cannot look covered without one test. */
export function contractPlan(suites: readonly ContractSuite[], backends: readonly RegisteredBackend[]): { kind: string; suites: number }[] {
  if (backends.length === 0) throw new Error("no backend is registered");
  return backends.map((entry) => {
    const n = suites.filter((suite) => entry.capabilities.includes(suite.capability)).length;
    if (n === 0) throw new Error(`backend ${entry.kind} would run no contract suite`);
    return { kind: entry.kind, suites: n };
  });
}

/** One describe block per registered backend, with each suite whose
 * capability the backend declares. Returns the suites it actually
 * registered per backend, counted inside each describe callback. */
export function runContract(suites: readonly ContractSuite[], backends: readonly RegisteredBackend[] = registeredBackends()): { kind: string; suites: number }[] {
  contractPlan(suites, backends);
  const registered = backends.map((entry) => ({ kind: entry.kind, suites: 0 }));
  for (const [i, entry] of backends.entries()) {
    describe(`backend ${entry.kind}`, () => {
      let tmp = "";
      const saved: Record<string, string | undefined> = {};

      beforeEach(() => {
        tmp = mkdtempSync(join(tmpdir(), `sil-statedb-contract-${entry.kind}-`));
        for (const k of ENV_KEYS) {
          saved[k] = process.env[k];
          process.env[k] = join(tmp, k.toLowerCase());
        }
        mkdirSync(join(tmp, "sil_config_dir"), { recursive: true });
        writeFileSync(join(tmp, "sil_config_dir", "config.yaml"), `state:\n  backend: ${entry.kind}\n`);
        // Every test runs through the backend under test, or fails here.
        expect(stateBackend()).toBe(entry.backend);
      });

      afterEach(() => {
        try {
          closeState();
        } finally {
          for (const [k, v] of Object.entries(saved)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
          }
          rmSync(tmp, { recursive: true, force: true });
        }
      });

      for (const suite of suites) {
        if (!entry.capabilities.includes(suite.capability)) continue;
        describe(suite.name, () => {
          registered[i]!.suites++;
          suite.define();
        });
      }
    });
  }
  return registered;
}

export const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};
