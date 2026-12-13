// The backend contract harness. Each suite is written against the public
// operations only (no SQL, no handle), and runs once per backend registered
// in src/select.ts that declares the suite's capability. The backend is
// chosen the way production chooses it: config.yaml `state.backend` in a
// fresh tmp config dir. Registering a backend there is all it takes to run
// it through every suite it claims. A postgres test also gets a fresh schema,
// and the postgres block is skipped when SIL_TEST_STATE_PG_DSN is unset.
// Suites of the import protocol look at rows and inject faults through
// probe.ts, which answers for whichever backend the test runs on.

import { afterEach, beforeEach, describe, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Capability } from "../../src/backend.ts";
import { closeState, setImportIoForTest } from "../../src/index.ts";
import { postgresBackend, type RegisteredBackend, registeredBackends, stateBackend } from "../../src/testing.ts";
import { dropSchema, freshSchema, pgConfigYaml, pgDsn } from "../pg/fixture.ts";
import { clearProbe, setProbe } from "./probe.ts";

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
    const postgres = entry.kind === "postgres";
    describe.skipIf(postgres && pgDsn === null)(`backend ${entry.kind}`, () => {
      let tmp = "";
      let schema: string | null = null;
      const saved: Record<string, string | undefined> = {};

      beforeEach(async () => {
        tmp = mkdtempSync(join(tmpdir(), `sil-statedb-contract-${entry.kind}-`));
        for (const k of ENV_KEYS) {
          saved[k] = process.env[k];
          process.env[k] = join(tmp, k.toLowerCase());
        }
        mkdirSync(join(tmp, "sil_config_dir"), { recursive: true });
        schema = postgres ? await freshSchema() : null;
        const yaml = schema === null ? `state:\n  backend: ${entry.kind}\n` : pgConfigYaml(schema);
        writeFileSync(join(tmp, "sil_config_dir", "config.yaml"), yaml);
        // Every test runs through the backend under test, or fails here.
        // postgres: one instance per configured database, behind entry.backend.
        const selected = stateBackend();
        expect(postgres ? selected === postgresBackend.currentForTest : selected === entry.backend).toBe(true);
        setProbe(entry.kind, schema);
      });

      afterEach(async () => {
        try {
          clearProbe();
          setImportIoForTest(null);
          closeState();
          if (schema !== null) await dropSchema(schema);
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
