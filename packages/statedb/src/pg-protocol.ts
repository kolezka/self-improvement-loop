// Messages between the bridge (caller thread) and pg-worker.ts. Types only.

import type { PgTls } from "@sil/core/pg-url";

export interface BridgeInit {
  /** What Bun.SQL connects to: driverUrl(dsn). */
  url: string;
  /** The DSN as configured, only so the worker can scrub it from messages. */
  dsn: string;
  tls: PgTls;
  /** A unix socket (file, or directory for .s.PGSQL.<port>), or null for TCP. */
  socketPath: string | null;
  schema: string;
  /** The worker releases its reservation after this long without a request. */
  idleReleaseMs: number;
  connectTimeoutS: number;
  /** The meta.backend_state a handle works in. Only migrate-backend's
   * verifier sets it, to read a schema it is filling or draining. */
  acceptState?: string;
}

export interface Step {
  text: string;
  params?: unknown[];
}

export type WorkerRequest =
  | {
      id: number;
      op: "run";
      steps: Step[];
      tx: boolean;
      /** The session a transaction was opened on: the request runs only on
       * that session, and is refused as lost when it is gone. Null runs on
       * the current session, or a new one. */
      session: string | null;
      /** A transaction stays open after this request: the worker must not
       * release the session for idleness until a request without it. */
      hold: boolean;
    }
  | { id: number; op: "close" };

export interface StepResult {
  rows: Record<string, unknown>[];
  /** Rows a write touched; null when the driver reports none. */
  count: number | null;
}

export interface WorkerFailure {
  /** connect: no connection, nothing sent. ready: connected, the handle
   * refused before the request's first step. statement: a step failed. */
  stage: "connect" | "ready" | "statement";
  /** SQLSTATE of a server error, null for anything else. */
  sqlstate: string | null;
  code: string | null;
  /** Already scrubbed of the DSN and its password. */
  message: string;
  /** The session is gone; the worker dropped it and reconnects next time. */
  lost: boolean;
  notReady: boolean;
  /** The step that failed, for stage statement. */
  step?: number;
}

export type WorkerReply = { id: number; ok: true; results: StepResult[]; session: string | null } | { id: number; ok: false; failure: WorkerFailure };
