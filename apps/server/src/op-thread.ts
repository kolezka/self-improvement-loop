// The op thread (design 2.2, open question 9). With the postgres state
// backend every state call blocks its caller on Atomics.wait until the
// database answers, and a lock wait lasts up to lock_timeout. sil web runs
// its ops on this one worker thread then, so a wait stalls the ops queued
// behind it, never /api/ops, the log stream or static files. SQLite runs ops
// in the server's own thread, as before.
//
// The thread runs the same handleOp as the server thread: the error mapping,
// status codes and web.log traces cannot differ between the two paths.

import { configuredBackendKind } from "@sil/statedb";
import { handleOp, mapError, type RouteEntry } from "./routes.ts";

export interface OpRequest {
  id: number;
  url: string;
  method: string;
  headers: [string, string][];
  body: ArrayBuffer | null;
}

export type OpReply =
  | { id: number; ok: true; status: number; headers: [string, string][]; body: ArrayBuffer }
  | { id: number; ok: false; message: string };

/** The op thread died or failed outside handleOp: mapped to a 500 and logged. */
export class OpThreadError extends Error {
  override name = "OpThreadError";
}

/** Source runs load op-worker.ts; a bundle loads op-worker.js next to itself. */
export function opWorkerUrl(base: string = import.meta.url): URL {
  return new URL(`./op-worker.${base.endsWith(".ts") ? "ts" : "js"}`, base);
}

interface Pending {
  resolve: (reply: OpReply) => void;
  reject: (error: Error) => void;
}

/** Exported for tests, which point it at a worker that fails. */
export class OpThread {
  private worker: Worker | null = null;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(private readonly url: URL = opWorkerUrl()) {}

  private spawn(): Worker {
    const worker = new Worker(this.url.href);
    worker.addEventListener("message", (event: MessageEvent<OpReply>) => {
      const reply = event.data;
      const waiting = this.pending.get(reply.id);
      if (waiting === undefined) return;
      this.pending.delete(reply.id);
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
    worker.terminate();
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const p of waiting) p.reject(new OpThreadError(message));
  }

  async run(request: Request): Promise<Response> {
    const body = request.method === "GET" || request.method === "HEAD" ? null : await request.arrayBuffer();
    this.worker ??= this.spawn();
    const id = this.nextId++;
    const message: OpRequest = { id, url: request.url, method: request.method, headers: [...request.headers], body };
    const reply = await new Promise<OpReply>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage(message, body === null ? [] : [body]);
    });
    if (!reply.ok) throw new OpThreadError(reply.message);
    return new Response(reply.body, { status: reply.status, headers: reply.headers });
  }
}

let thread: OpThread | null = null;

/** Run one op route: on the op thread when config.yaml selects postgres,
 * in this thread otherwise. A config.yaml that cannot be read runs the op
 * here, exactly as before this thread existed: the op reports that error
 * itself, and no state call can block, since the backend refuses with the
 * same error before it connects. */
export async function dispatchOp(request: Request, route: RouteEntry, url: URL): Promise<Response> {
  let kind: string;
  try {
    kind = configuredBackendKind();
  } catch {
    return handleOp(request, route, url);
  }
  if (kind !== "postgres") return handleOp(request, route, url);
  thread ??= new OpThread();
  try {
    return await thread.run(request);
  } catch (error) {
    return mapError(error);
  }
}
