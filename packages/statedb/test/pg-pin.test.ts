// A pinned run (withStatePin, one per sil web op) keeps the postgres
// backend it started with: its schema, its DSN and its connection, across a
// config.yaml switch made by a concurrent run and across a closeState() (the
// op thread's release). The old backend closes once it is no longer current
// and no run has it pinned. Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { paths } from "@sil/core";
import { closeState, readAliases, replaceAliases, withStatePin } from "../src/index.ts";
import type { PostgresBackend } from "../src/pg-backend.ts";
import { stateBackend } from "../src/testing.ts";
import { admin, dropSchema, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn } from "./pg/fixture.ts";

const ALT_DSN_ENV = "SIL_TEST_STATE_PG_DSN_ALT";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", PG_DSN_ENV, ALT_DSN_ENV] as const;

let tmp = "";
let schemas: string[] = [];
const saved: Record<string, string | undefined> = {};

function writeConfig(yaml: string): void {
  mkdirSync(paths.configDir(), { recursive: true });
  const next = `${paths.configFile()}.next`;
  writeFileSync(next, yaml);
  renameSync(next, paths.configFile());
}

const configFor = (schema: string, dsnEnv: string = PG_DSN_ENV): string => `state:\n  backend: postgres\n  dsn_env: ${dsnEnv}\n  schema: ${schema}\n`;

const pidOf = (backend: PostgresBackend): number => Number(backend.runForTest([{ text: "SELECT pg_backend_pid() AS pid" }])[0]!.rows[0]!["pid"]);

async function aliasesIn(schema: string): Promise<string[]> {
  const rows = [...(await admin().unsafe(`SELECT alias FROM "${schema}".aliases ORDER BY alias`))];
  return rows.map((r) => r["alias"] as string);
}

/** A gate the pinned run awaits between its two writes. */
function gate(): { wait: Promise<void>; open: () => void } {
  let open: () => void = () => {};
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
}

describe.skipIf(pgDsn === null)("withStatePin on postgres", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-pin-"));
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    process.env[PG_DSN_ENV] = pgDsn!;
    // The same server under another spelling: a DSN change, nothing else.
    process.env[ALT_DSN_ENV] = pgDsn!.replace(/^postgres:/, "postgresql:");
    schemas = [await freshSchema(), await freshSchema()];
  });

  afterEach(async () => {
    try {
      closeState();
      for (const s of schemas) await dropSchema(s);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("a run that writes, waits while another run switches to schema B, then writes again, writes both to schema A", async () => {
    const [a, b] = schemas as [string, string];
    writeConfig(pgConfigYaml(a));
    const g = gate();
    let pinned: PostgresBackend | null = null;
    const run = withStatePin(async () => {
      replaceAliases("default", { "a-one": "b-one" });
      pinned = stateBackend() as PostgresBackend;
      await g.wait;
      replaceAliases("default", { "a-two": "b-two" });
      return readAliases("default", "strict");
    });
    // A concurrent op after the switch: it must see schema B, empty.
    writeConfig(pgConfigYaml(b));
    const other = await withStatePin(async () => readAliases("default", "strict"));
    g.open();
    const own = await run;
    expect({ own, other }).toEqual({ own: { "a-two": "b-two" }, other: {} });
    expect({ a: await aliasesIn(a), b: await aliasesIn(b) }).toEqual({ a: ["a-two"], b: [] });
    // Schema A's backend is no longer current and no run holds it: closed.
    expect(pinned!.bridgeForTest()).toBeNull();
  });

  test("a DSN change mid-run leaves the run on its own connection", async () => {
    const [a] = schemas as [string, string];
    writeConfig(configFor(a));
    const g = gate();
    const run = withStatePin(async () => {
      replaceAliases("default", { "a-one": "b-one" });
      const backend = stateBackend() as PostgresBackend;
      const before = pidOf(backend);
      await g.wait;
      replaceAliases("default", { "a-two": "b-two" });
      return { backend, before, after: pidOf(stateBackend() as PostgresBackend) };
    });
    writeConfig(configFor(a, ALT_DSN_ENV));
    await withStatePin(async () => readAliases("default", "strict"));
    g.open();
    const { backend, before, after } = await run;
    expect(after).toBe(before);
    expect(backend.bridgeForTest()).toBeNull();
  });

  test("closeState during a pinned run (the op thread's release) closes the connection when the run ends, not under it", async () => {
    const [a] = schemas as [string, string];
    writeConfig(pgConfigYaml(a));
    const g = gate();
    let backend: PostgresBackend | null = null;
    let before = 0;
    const run = withStatePin(async () => {
      replaceAliases("default", { "a-one": "b-one" });
      backend = stateBackend() as PostgresBackend;
      before = pidOf(backend);
      await g.wait;
      replaceAliases("default", { "a-two": "b-two" });
      return pidOf(backend);
    });
    closeState();
    expect(backend!.bridgeForTest()?.running).toBe(true);
    g.open();
    expect(await run).toBe(before);
    expect(backend!.bridgeForTest()).toBeNull();
  });

  // A promise from another realm (node:vm, for one) is not an instance of
  // this realm's Promise, but it is async all the same: the run must stay
  // pinned until it settles.
  test("a run that returns another realm's promise stays pinned until that promise settles", async () => {
    const [a] = schemas as [string, string];
    writeConfig(pgConfigYaml(a));
    let settle: (value: number) => void = () => {};
    const foreign = runInNewContext("new Promise((resolve) => capture(resolve))", { capture: (resolve: (value: number) => void) => (settle = resolve) }) as Promise<number>;
    // Positive control: the promise really is from another realm.
    expect(foreign instanceof Promise).toBe(false);
    let backend: PostgresBackend | null = null;
    const run = withStatePin(() => {
      replaceAliases("default", { "a-one": "b-one" });
      backend = stateBackend() as PostgresBackend;
      return foreign;
    });
    closeState();
    expect(backend!.bridgeForTest()?.running).toBe(true);
    settle(7);
    expect(await run).toBe(7);
    expect(backend!.bridgeForTest()).toBeNull();
  });
});
