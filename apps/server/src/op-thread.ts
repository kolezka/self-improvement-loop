// The op thread (design 2.2, open question 9). With the postgres state
// backend every state call blocks its caller on Atomics.wait until the
// database answers, and a lock wait lasts up to lock_timeout. sil web runs
// its ops on this one worker thread then, so a wait stalls the ops queued
// behind it, never /api/ops, the log stream or static files. SQLite runs ops
// in the server's own thread, as before.
//
// Which thread runs an op is decided when its headers arrive, and config.yaml
// can change before the op reaches state. Each op runs in withStatePin: its
// first state call picks the backend and the rest of the op keeps it, so a
// switch applies from the next op. The server thread also refuses postgres
// outright (setStateBackendGuard), as a backstop: a state call there fails
// with a ConfigError instead of blocking. A dispatch that finds config.yaml
// off postgres tells the thread to close its postgres session.
//
// The thread runs the same handleOp as the server thread: the error mapping,
// status codes and web.log traces cannot differ between the two paths.

import { AsyncLocalStorage } from "node:async_hooks";
import { ConfigError, fsx, paths } from "@sil/core";
import { configuredBackendKind, setStateBackendGuard, withStatePin } from "@sil/statedb";
import { handleOp, mapError, type RouteEntry } from "./routes.ts";

export type OpRequest =
  | { kind: "op"; id: number; url: string; method: string; headers: [string, string][]; body: ArrayBuffer | null }
  /** Close every state backend the thread holds. No reply. */
  | { kind: "release" };

export type OpReply =
  | { id: number; ok: true; status: number; headers: [string, string][]; body: ArrayBuffer }
  | { id: number; ok: false; message: string };

/** The op thread died, missed a deadline, or failed outside handleOp: mapped
 * to a 500 and logged. */
export class OpThreadError extends Error {
  override name = "OpThreadError";
}

/** Ops that read the server process itself (process.uptime() for
 * server_stale) and never touch state: always in the server thread. */
export const SERVER_THREAD_OPS: ReadonlySet<string> = new Set(["health.build"]);

/** How long a request waits for its reply. Above the backend's own worst
 * case (45 s per state call) and above a model call (an endpoint's timeout_s
 * defaults to 240 s): review.revise and artifacts.verify run here too. Only
 * that request fails; the thread and the ops it is running are left alone,
 * since one of them may hold the review lock across an await. */
export const OP_DEADLINE_MS = 10 * 60_000;

export const REFUSED_ON_SERVER_THREAD =
  "state.backend changed to postgres while this request ran in the web server thread; it may have been partly applied, so refresh before retrying";

const onServerThread = new AsyncLocalStorage<true>();

setStateBackendGuard((kind) => {
  if (kind === "postgres" && onServerThread.getStore() === true) throw new ConfigError(REFUSED_ON_SERVER_THREAD);
});

/** Source runs load op-worker.ts; a bundle loads op-worker.js next to itself. */
export function opWorkerUrl(base: string = import.meta.url): URL {
  return new URL(`./op-worker.${base.endsWith(".ts") ? "ts" : "js"}`, base);
}

interface Pending {
  resolve: (reply: OpReply) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface OpThreadOptions {
  deadlineMs?: number;
  /** Tests only: a stand-in for the Worker. */
  createWorker?: (url: URL) => Worker;
}

// A worker thread starts from the environment the process was launched
// with, not from process.env as it is now; pass it explicitly.
const spawnWorker = (url: URL): Worker => new Worker(url.href, { env: { ...process.env } } as WorkerOptions);

/** Exported for tests, which point it at a worker that fails. */
export class OpThread {
  private worker: Worker | null = null;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private readonly deadlineMs: number;
  private readonly createWorker: (url: URL) => Worker;
  /** An op was sent to the thread since its state was last released. */
  private mayHoldState = false;
  /** Tests only: release messages tried. */
  releaseAttempts = 0;

  constructor(
    private readonly url: URL = opWorkerUrl(),
    opts: OpThreadOptions = {},
  ) {
    this.deadlineMs = opts.deadlineMs ?? OP_DEADLINE_MS;
    this.createWorker = opts.createWorker ?? spawnWorker;
  }

  private spawn(): Worker {
    const worker = this.createWorker(this.url);
    worker.addEventListener("message", (event: MessageEvent<OpReply>) => {
      const reply = event.data;
      const waiting = this.pending.get(reply.id);
      if (waiting === undefined) {
        logWeb(`WARN the op thread replied to request ${reply.id} after its deadline; reply dropped`);
        return;
      }
      this.pending.delete(reply.id);
      clearTimeout(waiting.timer);
      waiting.resolve(reply);
    });
    worker.addEventListener("error", (event: ErrorEvent) => this.fail(worker, `the op thread failed: ${event.message}`));
    worker.addEventListener("close", () => this.fail(worker, "the op thread exited"));
    // The HTTP server keeps the process alive, never this thread on its own.
    (worker as unknown as { unref(): void }).unref();
    return worker;
  }

  /** Every request in flight on `worker` fails; the next one spawns a fresh thread. */
  private fail(worker: Worker, message: string): void {
    if (this.worker !== worker) return;
    this.worker = null;
    this.mayHoldState = false;
    worker.terminate();
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const p of waiting) {
      clearTimeout(p.timer);
      p.reject(new OpThreadError(message));
    }
  }

  async run(request: Request): Promise<Response> {
    const body = request.method === "GET" || request.method === "HEAD" ? null : await request.arrayBuffer();
    const worker = (this.worker ??= this.spawn());
    const id = this.nextId++;
    const message: OpRequest = { kind: "op", id, url: request.url, method: request.method, headers: [...request.headers], body };
    const reply = await new Promise<OpReply>((resolve, reject) => {
      // A missed deadline is never retried: the op may have run, a write
      // included, and may still be running.
      const timer = setTimeout(() => {
        if (!this.pending.delete(id)) return;
        reject(new OpThreadError(`outcome unknown: no reply from the op thread within ${this.deadlineMs / 1000} s; the op may or may not have run, and may still be running`));
      }, this.deadlineMs);
      (timer as unknown as { unref?: () => void }).unref?.();
      this.pending.set(id, { resolve, reject, timer });
      try {
        worker.postMessage(message, body === null ? [] : [body]);
        this.mayHoldState = true;
      } catch (error) {
        this.pending.delete(id);
        clearTimeout(timer);
        reject(new OpThreadError(`the op was not sent to the op thread: ${error instanceof Error ? error.message : String(error)}`));
      }
    });
    if (!reply.ok) throw new OpThreadError(reply.message);
    return new Response(reply.body, { status: reply.status, headers: reply.headers });
  }

  /** Ask the thread to close its state backends, once per stretch of ops.
   * A failed send is logged and tried again on the next call; it never fails
   * the request that triggered it. */
  releaseState(): void {
    if (!this.mayHoldState || this.worker === null) return;
    this.releaseAttempts += 1;
    try {
      this.worker.postMessage({ kind: "release" } satisfies OpRequest);
      this.mayHoldState = false;
    } catch (error) {
      logWeb(`WARN cannot ask the op thread to close its state: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Tests only. */
  get pendingCount(): number {
    return this.pending.size;
  }
}

let thread: OpThread | null = null;

/** A warning from a recovery path: web.log, or stderr when web.log cannot
 * take it. Never throws, so a logging failure cannot undo the recovery. */
function logWeb(line: string): void {
  const stamped = `${fsx.nowIso()} ${line}`;
  try {
    fsx.appendLine(paths.logFile("web"), stamped);
  } catch (error) {
    try {
      process.stderr.write(`${stamped} (web.log not writable: ${error instanceof Error ? error.message : String(error)})\n`);
    } catch {
      // Nowhere left to report it.
    }
  }
}

function onThisThread(request: Request, route: RouteEntry, url: URL): Promise<Response> {
  return onServerThread.run(true, () => withStatePin(() => handleOp(request, route, url)));
}

/** Run one op route: on the op thread when config.yaml selects postgres,
 * in this thread otherwise. A config.yaml that cannot be read runs the op
 * here, exactly as before this thread existed: the op reports that error
 * itself, and the guard above keeps postgres off this thread either way. */
export async function dispatchOp(request: Request, route: RouteEntry, url: URL): Promise<Response> {
  let kind: string;
  try {
    kind = configuredBackendKind();
  } catch {
    return onThisThread(request, route, url);
  }
  if (kind !== "postgres") thread?.releaseState();
  if (kind !== "postgres" || SERVER_THREAD_OPS.has(route.name)) return onThisThread(request, route, url);
  thread ??= new OpThread();
  try {
    return await thread.run(request);
  } catch (error) {
    return mapError(error);
  }
}
