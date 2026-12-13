// The synchronous facade over pg-worker.ts (design 2.2). The caller posts a
// request and blocks on Atomics.wait until the worker bumps the reply
// counter, then reads the reply with receiveMessageOnPort. A worker that does
// not answer in time is dropped and a fresh one is spawned on the next call:
// a dead worker and a stuck one look the same from here.

import { MessageChannel, type MessagePort, receiveMessageOnPort } from "node:worker_threads";
import type { BridgeInit, Step, StepResult, WorkerFailure, WorkerReply, WorkerRequest } from "./pg-protocol.ts";

// Shared counters: [0] replies posted by the worker, [1] worker ready.
const COUNTER = 0;
const READY = 1;

/** No reply arrived: the worker did not start, or did not answer in time. */
export class BridgeFailure extends Error {
  override name = "BridgeFailure";
  constructor(
    readonly kind: "spawn" | "timeout",
    message: string,
  ) {
    super(message);
  }
}

/** The worker answered with a failure. */
export class WorkerError extends Error {
  override name = "WorkerError";
  constructor(readonly failure: WorkerFailure) {
    super(failure.message);
  }
}

export interface BridgeTimeouts {
  startupMs: number;
  callMs: number;
  closeMs: number;
}

interface Live {
  worker: Worker;
  port: MessagePort;
  counter: Int32Array;
}

/** Source runs load pg-worker.ts; a bundle loads pg-worker.js next to itself. */
export function workerUrl(base: string = import.meta.url): URL {
  return new URL(`./pg-worker.${base.endsWith(".ts") ? "ts" : "js"}`, base);
}

export class PgBridge {
  private live: Live | null = null;
  private nextId = 1;

  constructor(
    private readonly init: BridgeInit,
    private readonly timeouts: BridgeTimeouts,
  ) {}

  private spawn(): Live {
    const counter = new Int32Array(new SharedArrayBuffer(8));
    const { port1, port2 } = new MessageChannel();
    let worker: Worker;
    try {
      worker = new Worker(workerUrl().href);
    } catch (error) {
      throw new BridgeFailure("spawn", `the postgres worker did not start (${error instanceof Error ? error.name : "unknown error"})`);
    }
    worker.postMessage({ ...this.init, port: port2, sab: counter.buffer }, [port2]);
    Atomics.wait(counter, READY, 0, this.timeouts.startupMs);
    if (Atomics.load(counter, READY) !== 1) {
      worker.terminate();
      port1.close();
      throw new BridgeFailure("spawn", `the postgres worker was not ready within ${this.timeouts.startupMs} ms`);
    }
    // The bridge must never keep the process alive on its own.
    (worker as unknown as { unref(): void }).unref();
    (port1 as unknown as { unref?: () => void }).unref?.();
    return { worker, port: port1, counter };
  }

  /** Post one request and block until its reply. */
  private request(body: WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, "id"> : never) : never, timeoutMs: number): WorkerReply {
    this.live ??= this.spawn();
    const live = this.live;
    const id = this.nextId++;
    let seen = Atomics.load(live.counter, COUNTER);
    live.port.postMessage({ ...body, id });
    const deadline = performance.now() + timeoutMs;
    for (;;) {
      const got = receiveMessageOnPort(live.port);
      if (got) {
        const reply = got.message as WorkerReply;
        // A reply to a request that timed out earlier on this worker.
        if (reply.id < id) continue;
        if (reply.id !== id) throw new Error(`postgres worker replied ${reply.id} to request ${id}`);
        return reply;
      }
      const left = deadline - performance.now();
      if (left <= 0) {
        this.terminate();
        throw new BridgeFailure("timeout", `no reply from the postgres worker within ${timeoutMs} ms`);
      }
      const now = Atomics.load(live.counter, COUNTER);
      if (now !== seen) {
        // The counter moved before the message is visible: look again shortly.
        seen = now;
        Atomics.wait(live.counter, COUNTER, now, Math.min(left, 1));
        continue;
      }
      Atomics.wait(live.counter, COUNTER, seen, left);
    }
  }

  /** Run `steps` in order on the worker's connection. `tx`: the steps open a
   * transaction, and the worker rolls it back when one fails. Throws
   * BridgeFailure or WorkerError. */
  run(steps: Step[], tx: boolean): StepResult[] {
    return this.runIn(steps, tx, null, false).results;
  }

  /** run, inside a transaction: `session` is the token begin returned (null
   * for the request that opens it), `hold` keeps the transaction open past
   * this request. Returns the token of the session the steps ran on. */
  runIn(steps: Step[], tx: boolean, session: string | null, hold: boolean): { results: StepResult[]; session: string | null } {
    const reply = this.request({ op: "run", steps, tx, session, hold }, this.timeouts.callMs);
    if (!reply.ok) throw new WorkerError(reply.failure);
    return { results: reply.results, session: reply.session };
  }

  private terminate(): void {
    const live = this.live;
    this.live = null;
    if (live === null) return;
    live.worker.terminate();
    live.port.close();
  }

  /** Release the connection and stop the worker. The worker gets closeMs to
   * end its session cleanly; after that it is terminated anyway. */
  close(): void {
    if (this.live === null) return;
    try {
      this.request({ op: "close" }, this.timeouts.closeMs);
    } catch {
      // A worker that cannot close cleanly is terminated below; its socket goes with it.
    }
    this.terminate();
  }

  /** Whether a worker is running. */
  get running(): boolean {
    return this.live !== null;
  }

  /** Tests only: stop the worker the way a crash would, leaving the bridge
   * believing it is alive. */
  killWorkerForTest(): void {
    this.live?.worker.terminate();
  }
}
