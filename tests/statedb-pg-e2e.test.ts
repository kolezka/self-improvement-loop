// The postgres state backend through the real CLI, from source and from the
// built bundle: dist/cli.js must find dist/pg-worker.js next to itself.
// Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { admin, dropSchema, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn } from "../packages/statedb/test/pg/fixture.ts";
import { DIST, ROOT } from "../scripts/build.ts";

const SOURCE_CLI = join(ROOT, "apps/cli/src/main.ts");
const DIST_CLI = join(DIST, "cli.js");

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
});
