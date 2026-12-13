// The PostgreSQL backend's worker thread (design 2.2, 2.3). It owns the one
// reserved Bun.SQL connection of this process and answers one request at a
// time; pg-bridge.ts blocks the caller on Atomics.wait until the reply lands.
// Built as its own dist entry (dist/pg-worker.js) and loaded by URL, so no
// bundle that does not spawn it carries Bun.SQL.

import { SQL } from "bun";
import { type MessagePort, parentPort } from "node:worker_threads";
import { scrubDsn } from "@sil/core/pg-url";
import type { BridgeInit, StepResult, WorkerFailure, WorkerReply, WorkerRequest } from "./pg-protocol.ts";
import { PG_SCHEMA_VERSION, READY, readinessSql, ladderSql, writeOpener } from "./pg-schema.ts";

type Reserved = Awaited<ReturnType<SQL["reserve"]>>;

/** A handle that must not be used: the schema is missing, not ready, or newer. */
class NotReady extends Error {}

/** meta.schema_version of a ready schema: a positive integer this build
 * knows. Anything else is a refusal, never a ladder run: a ready schema
 * already has its tables, so a ladder from a bad number only fails. */
function storedVersion(raw: unknown): number {
  if (raw === null || raw === undefined) throw new NotReady("schema_version is missing");
  const version = typeof raw === "string" && /^[1-9][0-9]{0,8}$/.test(raw) ? Number(raw) : null;
  if (version === null) throw new NotReady(`schema_version ${JSON.stringify(raw)} is not a version`);
  if (version > PG_SCHEMA_VERSION) throw new NotReady(`schema_version ${version} is newer than this build (${PG_SCHEMA_VERSION})`);
  return version;
}

const errorFields = (error: unknown): { sqlstate: string | null; code: string | null; message: string } => {
  const e = error as { errno?: unknown; code?: unknown; message?: unknown } | null;
  const code = typeof e?.code === "string" ? e.code : null;
  // Bun.SQL puts the SQLSTATE in errno for a server error.
  const sqlstate = code === "ERR_POSTGRES_SERVER_ERROR" && typeof e?.errno === "string" ? e.errno : null;
  const message = typeof e?.message === "string" ? e.message : String(error);
  return { sqlstate, code, message };
};

/** Server errors outside classes 57P and 08 that also end the session:
 * 25P03, idle_in_transaction_session_timeout, and 25P04,
 * transaction_timeout (PostgreSQL 17). */
const SESSION_ENDING = new Set(["25P03", "25P04"]);

/** Whether the session is gone after `error`: anything without a SQLSTATE
 * (Bun's own connection-closed errors), and the server errors that end the
 * session (57P: operator intervention or shutdown, such as
 * pg_terminate_backend; 08: connection exception; SESSION_ENDING). */
const sessionLost = (sqlstate: string | null): boolean =>
  sqlstate === null || sqlstate.startsWith("57P") || sqlstate.startsWith("08") || SESSION_ENDING.has(sqlstate);

parentPort!.once("message", (init: BridgeInit & { port: MessagePort; sab: SharedArrayBuffer }) => {
  const counter = new Int32Array(init.sab);
  let sql: SQL | null = null;
  let conn: Reserved | null = null;
  /** A token per reserved session, unique across workers, so a transaction
   * can tell its own session from a replacement. */
  let session: string | null = null;
  let idle: ReturnType<typeof setTimeout> | null = null;

  const reply = (message: WorkerReply): void => {
    init.port.postMessage(message);
    Atomics.add(counter, 0, 1);
    Atomics.notify(counter, 0);
  };

  const scrub = (message: string): string => scrubDsn(scrubDsn(message, init.dsn), init.url);

  /** Release the reservation and close the pool, so the server session ends. */
  const drop = async (): Promise<void> => {
    const c = conn;
    const s = sql;
    conn = null;
    sql = null;
    session = null;
    try {
      c?.release();
    } catch {
      // A connection that is already gone has nothing to release.
    }
    await s?.close({ timeout: 1 }).catch(() => undefined);
  };

  /** Refuse a handle unless the schema is ready, and bring an older ladder
   * up to date under the writer lock (design 3.5, 4.1). */
  const verify = async (c: Reserved): Promise<void> => {
    let rows: Record<string, unknown>[];
    try {
      rows = [...(await c.unsafe(readinessSql(init.schema)))];
    } catch (error) {
      const { sqlstate } = errorFields(error);
      if (sqlstate === "42P01" || sqlstate === "3F000") throw new NotReady(`schema ${init.schema} holds no loop state`);
      throw error;
    }
    const state = rows[0]?.["backend_state"];
    const accepted = init.acceptState ?? READY;
    if (state !== accepted) throw new NotReady(`backend_state is ${state === null || state === undefined ? "unset" : JSON.stringify(state)}, not ${accepted}`);
    const version = storedVersion(rows[0]?.["schema_version"]);
    if (version === PG_SCHEMA_VERSION) return;
    await c.unsafe(writeOpener(init.schema));
    try {
      const again = storedVersion([...(await c.unsafe(readinessSql(init.schema)))][0]?.["schema_version"]);
      if (again < PG_SCHEMA_VERSION) await c.unsafe(ladderSql(init.schema, again));
      await c.unsafe("COMMIT");
    } catch (error) {
      await c.unsafe("ROLLBACK").catch(() => undefined);
      throw error;
    }
  };

  const run = async (req: Extract<WorkerRequest, { op: "run" }>): Promise<WorkerReply> => {
    // A statement of an open transaction whose session is gone must never
    // run on a new one: it would run in autocommit, outside the transaction.
    if (req.session !== null && (conn === null || session !== req.session)) {
      const message = "the session of the open transaction is gone";
      return { id: req.id, ok: false, failure: { stage: "statement", sqlstate: null, code: null, message, lost: true, notReady: false, step: 0 } };
    }
    if (conn === null) {
      try {
        sql = new SQL({
          url: init.url,
          // A unix socket, handed over explicitly: Bun 1.4.2 ignores ?host=/dir in the URL.
          ...(init.socketPath === null ? {} : { path: init.socketPath }),
          max: 1,
          tls: init.tls,
          connectionTimeout: init.connectTimeoutS,
          // Session settings travel in the startup message: no round trip.
          connection: {
            application_name: "sil-state",
            lock_timeout: "2s",
            statement_timeout: "30s",
            idle_in_transaction_session_timeout: "15s",
          },
        });
        conn = await sql.reserve();
        session = crypto.randomUUID();
      } catch (error) {
        await drop();
        const f = errorFields(error);
        return { id: req.id, ok: false, failure: { stage: "connect", ...f, message: scrub(f.message), lost: true, notReady: false } };
      }
      try {
        await verify(conn);
      } catch (error) {
        await drop();
        const f = errorFields(error);
        return { id: req.id, ok: false, failure: { stage: "ready", ...f, message: scrub(f.message), lost: !(error instanceof NotReady), notReady: error instanceof NotReady } };
      }
    }
    const c = conn;
    const results: StepResult[] = [];
    let at = 0;
    try {
      for (; at < req.steps.length; at++) {
        const step = req.steps[at]!;
        const rows = await c.unsafe(step.text, step.params ?? []);
        results.push({ rows: [...rows] as Record<string, unknown>[], count: typeof rows.count === "number" ? rows.count : null });
      }
      return { id: req.id, ok: true, results, session };
    } catch (error) {
      const f = errorFields(error);
      const lost = sessionLost(f.sqlstate);
      if (lost) await drop();
      // A failed step of a write transaction leaves it aborted: end it, so
      // the session is idle again, not idle in transaction.
      else if (req.tx) await c.unsafe("ROLLBACK").catch(async () => drop());
      const failure: WorkerFailure = { stage: "statement", ...f, message: scrub(f.message), lost, notReady: false, step: at };
      return { id: req.id, ok: false, failure };
    }
  };

  init.port.on("message", async (req: WorkerRequest) => {
    if (idle !== null) clearTimeout(idle);
    idle = null;
    if (req.op === "close") {
      await drop();
      reply({ id: req.id, ok: true, results: [], session: null });
      return;
    }
    let out: WorkerReply;
    try {
      out = await run(req);
    } catch (error) {
      const f = errorFields(error);
      out = { id: req.id, ok: false, failure: { stage: "statement", ...f, message: scrub(f.message), lost: true, notReady: false } };
    }
    // The reservation goes back after a quiet spell: idleTimeout alone keeps a
    // reserved connection (design 2.3). Never while a transaction is open on
    // it: the caller may be between two of its statements.
    const held = req.hold && out.ok;
    if (conn !== null && !held) idle = setTimeout(() => void drop(), init.idleReleaseMs);
    reply(out);
  });

  Atomics.store(counter, 1, 1);
  Atomics.notify(counter, 1);
});
