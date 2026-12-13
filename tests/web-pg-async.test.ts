// sil web on the postgres state backend must not stall while one request
// waits on the database (design 2.2, open question 9). A real server process
// (apps/server main from source, dist/server.js, and `dist/cli.js web`) runs against a ready
// schema; a second session holds the writer lock, an op waits on it, and an
// unrelated request plus the log stream must still be served. Runs only with
// SIL_TEST_STATE_PG_DSN set.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOCAL_HEADER } from "../apps/server/src/guard.ts";
import { admin, dropSchema, eventually, freshSchema, PG_DSN_ENV, pgConfigYaml, pgDsn, separateConnection, setBackendState } from "../packages/statedb/test/pg/fixture.ts";
import { writerLockKey } from "../packages/statedb/src/testing.ts";
import { DIST, ROOT } from "../scripts/build.ts";

const SOURCE_SERVER = join(ROOT, "apps/server/src/main.ts");
const DIST_SERVER = join(DIST, "server.js");
const DIST_CLI = join(DIST, "cli.js");

/** An unrelated request or a log event while another one waits on the lock.
 * Loose enough for a loaded CI runner, well under the 2 s lock_timeout stall
 * it has to tell apart. */
const UNBLOCKED_MS = 500;
/** The real server polls a log every 500 ms; a line appended during the wait
 * arrives within one poll plus UNBLOCKED_MS. */
const POLL_MS = 500;

let tmp = "";
let schema = "";
let proc: ReturnType<typeof Bun.spawn> | null = null;
let held: ReturnType<typeof separateConnection> | null = null;

/** Built from the tmp dirs at spawn time: the server must never see the real home. */
function childEnv(): Record<string, string> {
  return {
    PATH: process.env["PATH"] ?? "",
    HOME: join(tmp, "home"),
    SIL_CONFIG_DIR: join(tmp, "config"),
    SIL_STATE_DIR: join(tmp, "state"),
    SIL_DATA_DIR: join(tmp, "data"),
    CLAUDE_CONFIG_DIR: join(tmp, "claude"),
    CLAUDE_PLUGIN_ROOT: join(tmp, "plugin"),
    [PG_DSN_ENV]: pgDsn!,
  };
}

/** Start the server on an ephemeral port and return its base URL. */
async function startServer(command: string[], env: Record<string, string> = childEnv()): Promise<string> {
  proc = Bun.spawn(["bun", ...command, "--port", "0", "--no-token"], { env, stdout: "pipe", stderr: "pipe" });
  const reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let out = "";
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const { done, value } = await reader.read();
    if (done) break;
    out += decoder.decode(value, { stream: true });
    const m = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(out);
    if (m) {
      reader.releaseLock();
      return `http://127.0.0.1:${m[1]}`;
    }
  }
  throw new Error(`server did not print its URL: ${out} ${await new Response(proc.stderr as ReadableStream).text()}`);
}

const headers = { [LOCAL_HEADER]: "1", "content-type": "application/json" };

async function timed(run: () => Promise<Response>): Promise<{ ms: number; status: number; body: string }> {
  const t0 = performance.now();
  const res = await run();
  const body = await res.text();
  return { ms: performance.now() - t0, status: res.status, body };
}

/** Follow one SSE response, keeping every chunk with its arrival time. */
function follow(res: Response): { chunks: { at: number; text: string }[]; stop: () => void } {
  const chunks: { at: number; text: string }[] = [];
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  void (async () => {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) return;
      chunks.push({ at: performance.now(), text: decoder.decode(value, { stream: true }) });
    }
  })();
  return { chunks, stop: () => void reader.cancel().catch(() => {}) };
}

/** This test's server waits on the writer lock: a session blocked on a lock
 * in a statement that names this test's schema, so no other test's session counts. */
async function stateSessionWaitsOnLock(): Promise<boolean> {
  const rows = [
    ...(await admin().unsafe("SELECT 1 FROM pg_stat_activity WHERE application_name = 'sil-state' AND wait_event_type = 'Lock' AND position($1 in query) > 0", [
      schema,
    ])),
  ];
  return rows.length > 0;
}

/** Backend pids of every sil-state session on the test server. */
async function stateSessionPids(): Promise<number[]> {
  return [...(await admin().unsafe("SELECT pid FROM pg_stat_activity WHERE application_name = 'sil-state'"))].map((r) => Number(r["pid"]));
}

describe.skipIf(pgDsn === null)("sil web on postgres while a state call waits on the writer lock", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-web-pg-async-"));
    for (const d of ["home", "config", "state/logs", "data", "claude", "plugin"]) mkdirSync(join(tmp, d), { recursive: true });
    schema = await freshSchema();
    writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
    writeFileSync(join(tmp, "state", "logs", "worker.log"), "first line\n");
  });

  afterEach(async () => {
    if (held !== null) {
      await held.unsafe("ROLLBACK").catch(() => undefined);
      await held.close();
    }
    held = null;
    proc?.kill();
    await proc?.exited;
    proc = null;
    await dropSchema(schema);
    rmSync(tmp, { recursive: true, force: true });
  });

  const cases: [string, string[]][] = [["source", [SOURCE_SERVER]]];
  if (existsSync(DIST_SERVER) && existsSync(DIST_CLI)) {
    cases.push(["dist/server.js", [DIST_SERVER]]);
    cases.push(["dist/cli.js web", [DIST_CLI, "web", "--no-watch"]]);
  } else console.warn("dist/ not built: the bundled sil web postgres tests are skipped, run `bun run build`");

  const setAliases = (base: string, aliases: Record<string, string>) => () =>
    fetch(`${base}/api/aliases/set`, { method: "POST", headers, body: JSON.stringify({ world: "default", aliases }) });

  test.each(cases)("from %s: /api/ops and the log stream are served while a write waits, and the write lands after release", async (_kind, command) => {
    const base = await startServer(command);
    // Warm up: the state connection and anything spawned for it exist before the clock starts.
    expect(await timed(setAliases(base, { "a-one": "b-one" }))).toMatchObject({ status: 200 });

    const stream = await fetch(`${base}/api/logs/stream?name=worker`, { headers });
    expect(stream.status).toBe(200);
    const followed = follow(stream);
    try {
      held = separateConnection();
      await held.unsafe(`BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
      const waiting = timed(setAliases(base, { "a-two": "b-two" }));
      expect(await eventually(stateSessionWaitsOnLock)).toBe(true);

      // All three probes start together, so each one alone would see a stall.
      const appendedAt = performance.now();
      appendFileSync(join(tmp, "state", "logs", "worker.log"), "line during the wait\n");
      const [ops, fresh, lineMs] = await Promise.all([
        timed(() => fetch(`${base}/api/ops`, { headers })),
        timed(async () => {
          const res = await fetch(`${base}/api/logs/stream?name=worker`, { headers });
          // The first event: the tail of the log, sent as the stream starts.
          const reader = res.body!.getReader();
          let text = "";
          while (!text.includes("first line")) {
            const { done, value } = await reader.read();
            if (done) break;
            text += new TextDecoder().decode(value);
          }
          await reader.cancel();
          return new Response(text, { status: res.status });
        }),
        (async () => {
          await eventually(async () => followed.chunks.some((c) => c.text.includes("line during the wait")), 3000);
          return (followed.chunks.find((c) => c.text.includes("line during the wait"))?.at ?? Infinity) - appendedAt;
        })(),
      ]);
      console.log(`timing: /api/ops ${ops.ms.toFixed(1)} ms, new log stream ${fresh.ms.toFixed(1)} ms, appended line ${lineMs.toFixed(1)} ms`);

      expect({ status: ops.status, fast: ops.ms < UNBLOCKED_MS }).toEqual({ status: 200, fast: true });
      expect({ status: fresh.status, sawTail: fresh.body.includes("first line"), fast: fresh.ms < UNBLOCKED_MS }).toEqual({ status: 200, sawTail: true, fast: true });
      expect(lineMs).toBeLessThan(POLL_MS + UNBLOCKED_MS);
      // Still waiting: every probe above was served during the lock wait.
      expect(await stateSessionWaitsOnLock()).toBe(true);

      await held.unsafe("COMMIT");
      const done = await waiting;
      expect(done.status).toBe(200);
      const got = await timed(() => fetch(`${base}/api/aliases/get?world=default`, { headers }));
      expect({ status: got.status, body: JSON.parse(got.body) }).toEqual({ status: 200, body: { "a-two": "b-two" } });
    } finally {
      followed.stop();
    }
  }, 30_000);

  test.each(cases)("from %s: a write still waiting at lock_timeout fails busy with the status it has today", async (_kind, command) => {
    const base = await startServer(command);
    expect(await timed(setAliases(base, { "a-one": "b-one" }))).toMatchObject({ status: 200 });
    held = separateConnection();
    await held.unsafe(`BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
    const waiting = timed(setAliases(base, { "a-two": "b-two" }));
    expect(await eventually(stateSessionWaitsOnLock)).toBe(true);
    const ops = await timed(() => fetch(`${base}/api/ops`, { headers }));
    const failed = await waiting;
    expect({ status: failed.status, body: JSON.parse(failed.body) }).toEqual({ status: 500, body: { detail: "StateWriteError" } });
    expect({ opsStatus: ops.status, fast: ops.ms < UNBLOCKED_MS }).toEqual({ opsStatus: 200, fast: true });
    // The server logged the busy error, with the outcome, to the web log.
    const log = await Bun.file(join(tmp, "state", "logs", "web.log")).text();
    expect(log).toContain("busy: another writer held the lock past the lock timeout");
  }, 30_000);

  test.each(cases)("from %s: op errors keep the status and body they have in the server thread", async (_kind, command) => {
    const base = await startServer(command);
    const get = (path: string) => timed(() => fetch(`${base}${path}`, { headers }));
    const seen = {
      zod: await timed(setAliases(base, { "Not A Slug": "b" })),
      unknownWorld: await get("/api/aliases/get?world=nope"),
    };
    // The handle refuses a schema that is not ready: never an empty read.
    await setBackendState(schema, "migrating");
    const refused = await get("/api/aliases/get?world=default");
    expect({
      zod: [seen.zod.status, JSON.parse(seen.zod.body)],
      unknownWorld: seen.unknownWorld.status,
      refused: [refused.status, JSON.parse(refused.body)],
    }).toEqual({
      zod: [400, { detail: "aliases: alias entries must be slugs" }],
      unknownWorld: 503,
      refused: [500, { detail: "StateReadError" }],
    });
    proc?.kill();
    await proc?.exited;

    // postgres selected but its DSN unset: the ConfigError is a 503.
    const env = childEnv();
    delete env[PG_DSN_ENV];
    const bare = await startServer(command, env);
    const unset = await timed(() => fetch(`${bare}/api/aliases/get?world=default`, { headers }));
    expect({ status: unset.status, detail: JSON.parse(unset.body).detail }).toEqual({ status: 503, detail: `state.backend is postgres, but ${PG_DSN_ENV} is not set; export the loop-state database DSN` });
  }, 30_000);

  test.each(cases)("from %s: a switch to postgres while a request body is still arriving never blocks the server thread", async (_kind, command) => {
    writeFileSync(join(tmp, "config", "config.yaml"), "state:\n  backend: sqlite\n");
    const base = await startServer(command);
    // Dispatch happens on the headers; the body, and with it the op, comes later.
    const body = JSON.stringify({ world: "default", aliases: { "a-two": "b-two" } });
    let finish: () => void = () => {};
    const rest = new Promise<void>((resolve) => (finish = resolve));
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(new TextEncoder().encode(body.slice(0, 10)));
        await rest;
        controller.enqueue(new TextEncoder().encode(body.slice(10)));
        controller.close();
      },
    });
    const pending = timed(() => fetch(`${base}/api/aliases/set`, { method: "POST", headers, body: stream, duplex: "half" } as RequestInit));
    await Bun.sleep(100);
    writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
    held = separateConnection();
    await held.unsafe(`BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
    finish();
    await Bun.sleep(100);
    const ops = await timed(() => fetch(`${base}/api/ops`, { headers }));
    const done = await pending;
    console.log(`timing: /api/ops ${ops.ms.toFixed(1)} ms after the mid-request switch`);
    expect({ status: ops.status, fast: ops.ms < UNBLOCKED_MS }).toEqual({ status: 200, fast: true });
    // The op keeps the backend it started on; the switch applies from the next op.
    expect({ status: done.status, body: JSON.parse(done.body) }).toEqual({ status: 200, body: { "a-two": "b-two" } });
  }, 30_000);

  const releaseCases = cases.flatMap(([kind, command]) =>
    ["/api/aliases/get?world=default", "/api/health/build"].map((probe) => [kind, probe, command] as [string, string, string[]]),
  );
  test.each(releaseCases)("from %s: switching back to sqlite releases the op thread's postgres session on the next %s", async (_kind, probe, command) => {
    const before = new Set(await stateSessionPids());
    const base = await startServer(command);
    expect(await timed(setAliases(base, { "a-one": "b-one" }))).toMatchObject({ status: 200 });
    const ours = (await stateSessionPids()).filter((pid) => !before.has(pid));
    expect(ours.length).toBe(1);
    writeFileSync(join(tmp, "config", "config.yaml"), "state:\n  backend: sqlite\n");
    expect(await timed(() => fetch(`${base}${probe}`, { headers }))).toMatchObject({ status: 200 });
    // Well inside the backend's own 60 s idle release.
    const gone = await eventually(async () => !(await stateSessionPids()).includes(ours[0]!), 5000);
    expect(gone).toBe(true);
  }, 30_000);

  test.each(cases)("from %s: an op on the op thread keeps its postgres backend when config.yaml switches to sqlite mid-op", async (_kind, command) => {
    const base = await startServer(command);
    expect(await timed(setAliases(base, { "a-one": "b-one" }))).toMatchObject({ status: 200 });
    held = separateConnection();
    await held.unsafe(`BEGIN; SELECT pg_advisory_xact_lock(${writerLockKey(schema)})`);
    const pending = timed(setAliases(base, { "a-two": "b-two" }));
    expect(await eventually(stateSessionWaitsOnLock)).toBe(true);
    // The write is under way on postgres; its read-back comes after the switch.
    writeFileSync(join(tmp, "config", "config.yaml"), "state:\n  backend: sqlite\n");
    await held.unsafe("COMMIT");
    const done = await pending;
    expect({ status: done.status, body: JSON.parse(done.body) }).toEqual({ status: 200, body: { "a-two": "b-two" } });
    // The switch applies from the next op on: sqlite holds no aliases.
    const next = await timed(() => fetch(`${base}/api/aliases/get?world=default`, { headers }));
    expect({ status: next.status, body: JSON.parse(next.body) }).toEqual({ status: 200, body: {} });
  }, 30_000);

  test.each(cases)("from %s: an op on the server thread keeps its sqlite backend when config.yaml switches to postgres mid-op", async (_kind, command) => {
    writeFileSync(join(tmp, "config", "config.yaml"), "state:\n  backend: sqlite\n");
    const base = await startServer(command);
    expect(await timed(setAliases(base, { "a-one": "b-one" }))).toMatchObject({ status: 200 });
    // Hold the SQLite write lock so the op's write waits (busy_timeout 2 s).
    const db = new Database(join(tmp, "state", "loop-state.sqlite"));
    try {
      db.run("BEGIN IMMEDIATE");
      const pending = timed(setAliases(base, { "a-two": "b-two" }));
      await Bun.sleep(300);
      writeFileSync(join(tmp, "config", "config.yaml"), pgConfigYaml(schema));
      await Bun.sleep(100);
      db.run("ROLLBACK");
      const done = await pending;
      expect({ status: done.status, body: JSON.parse(done.body) }).toEqual({ status: 200, body: { "a-two": "b-two" } });
    } finally {
      db.close();
    }
  }, 30_000);

  test.each(cases)("from %s: health.build reports the server process's own start on postgres", async (_kind, command) => {
    const base = await startServer(command);
    // A plugin update lands after the server started and before its first op.
    await Bun.sleep(200);
    mkdirSync(join(tmp, "plugin", "dist"), { recursive: true });
    writeFileSync(join(tmp, "plugin", "dist", ".srchash"), "new-build\n");
    await Bun.sleep(200);
    const got = await timed(() => fetch(`${base}/api/health/build`, { headers }));
    expect({ status: got.status, build: JSON.parse(got.body).build, stale: JSON.parse(got.body).server_stale }).toEqual({ status: 200, build: "new-build", stale: true });
  }, 30_000);
});
