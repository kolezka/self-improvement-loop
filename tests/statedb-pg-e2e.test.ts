// The postgres state backend through the real CLI, from source and from the
// built bundle: dist/cli.js must find dist/pg-worker.js next to itself.
// Runs only with SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** A child run without blocking this process's event loop, which serves the
 * test's own listeners while the child runs. */
async function spawn(cmd: string[], env: Record<string, string>, stdin = ""): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(cmd, { env, stdin: Buffer.from(stdin), stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  return { exitCode, stdout, stderr };
}

const REVISION = `rule-a:${"ab".repeat(32)}`;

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

  describe("the plugin's appends when postgres fails (design 2.5)", () => {
    const usage = (cli: string, env: Record<string, string>) => spawn(["bun", cli, "openclaw", "usage", "--world", "default", "--session", "s-1", "--skill", "demo"], env);
    const openSpill = (): string => join(tmp, "state", "usage", "events.jsonl.spill", "current.jsonl");
    const trapConfig = (env: string): void => writeFileSync(join(tmp, "config", "config.yaml"), `state:\n  backend: postgres\n  dsn_env: ${env}\n  schema: ${schema}\n`);
    const usageRows = async (): Promise<number> => Number([...(await admin().unsafe(`SELECT count(*) AS n FROM "${schema}".log_records WHERE stream = 'usage_events'`))][0]!["n"]);

    test.each(cases)("from %s: a refused connection spills the record, exits 0, and the next import brings it in", async (_kind, cli) => {
      const closed = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data: () => {} } });
      const port = closed.port;
      closed.stop(true);
      trapConfig("SIL_TEST_REFUSED_DSN");
      const env = { ...childEnv(), SIL_TEST_REFUSED_DSN: `postgres://sil:secret@127.0.0.1:${port}/sil?sslmode=disable` };
      const run = await usage(cli, env);
      expect(run.exitCode).toBe(0);
      expect(run.stderr).toBe("loop state database out of reach: record kept in its spill file for the next import\n");
      const lines = readFileSync(openSpill(), "utf8").trim().split("\n").map((l) => JSON.parse(l));
      expect(lines.map((r) => [r.kind, r.ref, r.session_id])).toEqual([["skill", "skill:demo", "s-1"]]);
      expect(existsSync(join(tmp, "state", "loop-state.sqlite"))).toBe(false);

      const rule = await spawn(["bun", cli, "openclaw", "rule-delivered", "--world", "default", "--session", "s-1", "--revisions", REVISION, "--at", "2026-12-13T00:00:00Z"], env);
      expect({ exitCode: rule.exitCode, stderr: rule.stderr }).toEqual({ exitCode: 0, stderr: "loop state database out of reach: record kept in its spill file for the next import\n" });
      expect(readFileSync(join(tmp, "state", "openclaw", "rule-deliveries.jsonl.spill", "current.jsonl"), "utf8")).toContain(`"revisions":["${REVISION}"]`);

      writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
      const status = await spawn(["bun", cli, "state", "status", "--json"], childEnv());
      expect(status.exitCode).toBe(0);
      expect(await usageRows()).toBe(1);
      expect(Number([...(await admin().unsafe(`SELECT count(*) AS n FROM "${schema}".log_records WHERE stream = 'openclaw_rule_deliveries'`))][0]!["n"])).toBe(1);
      expect(existsSync(openSpill())).toBe(false);
    });

    test.each(cases)("from %s: a connection lost after the insert was sent exits nonzero and spills nothing", async (_kind, cli) => {
      // A proxy to the real server that drops both sides once the client
      // sends the log_records INSERT: the outcome is unknown to the client.
      const upstream = new URL(pgDsn!);
      let cut = 0;
      type Peer = { write(chunk: Uint8Array): number; end(): void };
      const proxy = Bun.listen<{ peer: Peer | null; queued: Uint8Array[] }>({
        hostname: "127.0.0.1",
        port: 0,
        socket: {
          async open(client) {
            client.data = { peer: null, queued: [] };
            const peer = await Bun.connect({
              hostname: upstream.hostname,
              port: Number(upstream.port),
              socket: { data: (_s, chunk: Uint8Array) => void client.write(chunk), close: () => void client.end() },
            });
            client.data.peer = peer;
            for (const chunk of client.data.queued) peer.write(chunk);
          },
          data(client, chunk) {
            const text = Buffer.from(chunk).toString("latin1");
            if (text.includes("INSERT INTO") && text.includes("log_records")) {
              cut += 1;
              client.data.peer?.end();
              client.terminate();
              return;
            }
            if (client.data.peer === null) client.data.queued.push(new Uint8Array(chunk));
            else client.data.peer.write(chunk);
          },
          close(client) {
            client.data.peer?.end();
          },
        },
      });
      try {
        trapConfig("SIL_TEST_PROXY_DSN");
        const proxied = new URL(pgDsn!);
        proxied.hostname = "127.0.0.1";
        proxied.port = String(proxy.port);
        const run = await usage(cli, { ...childEnv(), SIL_TEST_PROXY_DSN: proxied.toString() });
        expect(cut).toBe(1);
        expect(run.exitCode).not.toBe(0);
        expect(run.stderr).toContain("outcome unknown");
        expect(existsSync(openSpill())).toBe(false);
        expect(await usageRows()).toBe(0);
      } finally {
        proxy.stop(true);
      }
    });

    test.each(cases)("from %s: a refused connection with a spill file it cannot write exits nonzero", async (_kind, cli) => {
      const closed = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data: () => {} } });
      const port = closed.port;
      closed.stop(true);
      trapConfig("SIL_TEST_REFUSED_DSN");
      const dir = join(tmp, "state", "usage", "events.jsonl.spill");
      mkdirSync(dir, { recursive: true });
      chmodSync(dir, 0o555);
      try {
        const run = await usage(cli, { ...childEnv(), SIL_TEST_REFUSED_DSN: `postgres://sil:secret@127.0.0.1:${port}/sil?sslmode=disable` });
        expect(run.exitCode).not.toBe(0);
        expect(run.stderr).toContain("the spill file cannot be written");
        expect(readdirSync(dir)).toEqual([]);
      } finally {
        chmodSync(dir, 0o755);
      }
    });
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
        const snap = await spawn(["bun", SOURCE_CLI, "hook-snapshot"], env);
        expect({ exitCode: snap.exitCode, stderr: snap.stderr }).toEqual({ exitCode: 0, stderr: "" });
        const snapshotFile = join(tmp, "state", "hook-config.json");
        expect(JSON.parse(readFileSync(snapshotFile, "utf8")).state_backend).toBe("postgres");
        expect(connections).toBe(0);

        const payload = { hook_event_name: "SubagentStop", session_id: "s-hook", cwd: tmp, agent_type: "explorer" };
        const run = await spawn(["bun", hook], env, JSON.stringify(payload));
        expect({ exitCode: run.exitCode, stderr: run.stderr }).toEqual({ exitCode: 0, stderr: "" });
        // Any connection the hook made has been accepted by now: the child
        // ran while this event loop kept serving the trap.
        await Bun.sleep(50);
        expect(connections).toBe(0);
        // Positive control: the trap does count a connection when one is made.
        const probe = await Bun.connect({ hostname: "127.0.0.1", port: trap.port, socket: { data: () => {} } });
        probe.end();
        expect(await eventually(async () => connections === 1)).toBe(true);
        expect(readdirSync(join(tmp, "state")).filter((name) => name.startsWith("loop-state.sqlite"))).toEqual([]);
        const spilled = readFileSync(join(tmp, "state", "usage", "events.jsonl.spill", "current.jsonl"), "utf8").trim().split("\n");
        expect(spilled.map((line) => JSON.parse(line)).map((r) => [r.kind, r.ref, r.session_id])).toEqual([["agent_stop", "agent:explorer", "s-hook"]]);

        // The next non-hook process on the real database imports the spill.
        writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
        const status = await spawn(["bun", SOURCE_CLI, "state", "status", "--json"], childEnv());
        expect({ exitCode: status.exitCode, stderr: status.stderr }).toEqual({ exitCode: 0, stderr: "" });
        expect(JSON.parse(status.stdout).streams.usage_events).toEqual({ rows: 1, quarantined: 0, pending: false });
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
