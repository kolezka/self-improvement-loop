// The postgres state backend through the real CLI, from source and from the
// built bundle: dist/cli.js must find dist/pg-worker.js next to itself.
// Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { admin, dropSchema, eventually, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn } from "../packages/statedb/test/pg/fixture.ts";
import { DIST, ROOT } from "../scripts/build.ts";

const SOURCE_CLI = join(ROOT, "apps/cli/src/main.ts");
const DIST_CLI = join(DIST, "cli.js");
const SOURCE_HOOK = join(ROOT, "apps/hook/src/main.ts");
const DIST_HOOK = join(DIST, "hook.js");

let tmp = "";
let schema = "";

/** Built from the tmp dirs at spawn time: a spawned child must never see the real home. */
function childEnv(): Record<string, string> {
  return {
    PATH: process.env["PATH"] ?? "",
    HOME: join(tmp, "home"),
    SIL_CONFIG_DIR: join(tmp, "config"),
    SIL_STATE_DIR: join(tmp, "state"),
    SIL_DATA_DIR: join(tmp, "data"),
    CLAUDE_CONFIG_DIR: join(tmp, "claude"),
    [PG_DSN_ENV]: pgDsn!,
  };
}

describe.skipIf(pgDsn === null)("postgres state through the CLI", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-e2e-"));
    mkdirSync(join(tmp, "home"));
    mkdirSync(join(tmp, "config"));
    schema = await freshSchema();
    writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
  });

  afterEach(async () => {
    await dropSchema(schema);
    rmSync(tmp, { recursive: true, force: true });
  });

  const cases: [string, string][] = [["source", SOURCE_CLI]];
  if (existsSync(DIST_CLI)) cases.push(["bundle", DIST_CLI]);
  else console.warn("dist/ not built: the bundled postgres CLI test is skipped, run `bun run build`");

  test.each(cases)("sil openclaw usage from %s appends one row in postgres and creates no SQLite file", async (_kind, cli) => {
    const proc = Bun.spawnSync(["bun", cli, "openclaw", "usage", "--world", "default", "--session", "s-1", "--skill", "demo"], { env: childEnv() });
    expect({ exitCode: proc.exitCode, stderr: proc.stderr.toString() }).toEqual({ exitCode: 0, stderr: "" });
    const rows = [...(await admin().unsafe(`SELECT stream, world, ref, kind, body FROM "${schema}".log_records`))];
    expect(rows.map((r) => [r["stream"], r["world"], r["ref"], r["kind"]])).toEqual([["usage_events", "default", "skill:demo", "skill"]]);
    expect(JSON.parse(rows[0]!["body"] as string)).toMatchObject({ session_id: "s-1", ref: "skill:demo" });
    expect(existsSync(join(tmp, "state", "loop-state.sqlite"))).toBe(false);
  });

  const hookCases: [string, string][] = [["source", SOURCE_HOOK]];
  if (existsSync(DIST_HOOK)) hookCases.push(["bundle", DIST_HOOK]);

  test.each(hookCases)(
    "a hook from %s on postgres opens no socket and no database file, and its record arrives after the next import",
    async (_kind, hook) => {
      // A listener stands in for the database the hook must never dial: it
      // counts every connection made to the DSN config.yaml names.
      let connections = 0;
      const trap = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { open: () => void connections++, data: () => {} } });
      const trapEnv = "SIL_TEST_TRAP_DSN";
      try {
        writeFileSync(join(tmp, "config", "config.yaml"), `state:\n  backend: postgres\n  dsn_env: ${trapEnv}\n  schema: ${schema}\n`);
        const env = { ...childEnv(), [trapEnv]: `postgres://sil:secret@127.0.0.1:${trap.port}/sil?sslmode=disable` };
        // The snapshot as the engine writes it.
        const snap = Bun.spawnSync(["bun", SOURCE_CLI, "hook-snapshot"], { env });
        expect({ exitCode: snap.exitCode, stderr: snap.stderr.toString() }).toEqual({ exitCode: 0, stderr: "" });
        const snapshotFile = join(tmp, "state", "hook-config.json");
        expect(JSON.parse(readFileSync(snapshotFile, "utf8")).state_backend).toBe("postgres");
        expect(connections).toBe(0);

        const payload = { hook_event_name: "SubagentStop", session_id: "s-hook", cwd: tmp, agent_type: "explorer" };
        const run = Bun.spawnSync(["bun", hook], { env, stdin: Buffer.from(JSON.stringify(payload)), stdout: "pipe", stderr: "pipe" });
        expect({ exitCode: run.exitCode, stderr: run.stderr.toString() }).toEqual({ exitCode: 0, stderr: "" });
        // Positive control: the trap does count a connection when one is made.
        expect(connections).toBe(0);
        const probe = await Bun.connect({ hostname: "127.0.0.1", port: trap.port, socket: { data: () => {} } });
        probe.end();
        expect(await eventually(async () => connections === 1)).toBe(true);
        expect(readdirSync(join(tmp, "state")).filter((name) => name.startsWith("loop-state.sqlite"))).toEqual([]);
        const spilled = readFileSync(join(tmp, "state", "usage", "events.jsonl.spill", "current.jsonl"), "utf8").trim().split("\n");
        expect(spilled.map((line) => JSON.parse(line)).map((r) => [r.kind, r.ref, r.session_id])).toEqual([["agent_stop", "agent:explorer", "s-hook"]]);

        // The next non-hook process on the real database imports the spill.
        writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
        const status = Bun.spawnSync(["bun", SOURCE_CLI, "state", "status", "--json"], { env: childEnv() });
        expect({ exitCode: status.exitCode, stderr: status.stderr.toString() }).toEqual({ exitCode: 0, stderr: "" });
        expect(JSON.parse(status.stdout.toString()).streams.usage_events).toEqual({ rows: 1, quarantined: 0, pending: false });
        const rows = [...(await admin().unsafe(`SELECT kind, ref, import_id FROM "${schema}".log_records WHERE stream = 'usage_events'`))];
        expect(rows.map((r) => [r["kind"], r["ref"], r["import_id"] === null])).toEqual([["agent_stop", "agent:explorer", false]]);
        expect(existsSync(join(tmp, "state", "usage", "events.jsonl.spill", "current.jsonl"))).toBe(false);
        expect(readdirSync(join(tmp, "state")).filter((name) => name.startsWith("loop-state.sqlite"))).toEqual([]);
      } finally {
        trap.stop(true);
      }
    },
    30_000,
  );
});
