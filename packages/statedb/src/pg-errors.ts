// What a failed postgres call means for its caller (design 2.3): the three
// outcomes, the busy flag, and whether the database was out of reach. The
// bridge and worker mark where a failure happened (BridgeFailure, and
// WorkerFailure.stage); this module turns that into the typed fields callers
// branch on, so nothing decides by message text. No Bun.SQL here: api.ts and
// the import code load this without the worker.

import { StateReadError, StateWriteError } from "@sil/core";
import { ImportError } from "./import.ts";
import { BridgeFailure, WorkerError } from "./pg-bridge.ts";

export type PgOutcome = "not_sent" | "unknown" | "rolled_back";

/** What a failed postgres call means for the caller (design 2.3). */
export interface PgFailure {
  outcome: PgOutcome;
  /** Lock timeout: the postgres twin of SQLITE_BUSY. */
  busy: boolean;
  /** The failure was the database being out of reach: no worker, no
   * connection, a refused or lost session, or no reply in time. Together with
   * outcome "not_sent" it means the operation's own statement never left
   * this process, so its record may go to a spill file instead. */
  unreachable: boolean;
}

export class PgStateReadError extends StateReadError implements PgFailure {
  constructor(
    message: string,
    readonly outcome: PgOutcome,
    readonly busy: boolean,
    /** The handle refused: the schema is not ready (design 3.5). Even a
     * tolerant read throws this, so a refusal never reads as empty state. */
    readonly refused = false,
    readonly unreachable = false,
  ) {
    super(message);
  }
}

export class PgStateWriteError extends StateWriteError implements PgFailure {
  constructor(
    message: string,
    readonly outcome: PgOutcome,
    readonly busy: boolean,
    readonly unreachable = false,
  ) {
    super(message);
  }
}

export interface Classified extends PgFailure {
  reason: string;
  refused?: boolean;
  /** A read may run again on a fresh connection. */
  retry: boolean;
}

export const BUSY_SQLSTATE = "55P03";

export function classify(error: unknown): Classified {
  if (error instanceof BridgeFailure) {
    return error.kind === "spawn"
      ? { outcome: "not_sent", busy: false, unreachable: true, retry: false, reason: error.message }
      : { outcome: "unknown", busy: false, unreachable: true, retry: false, reason: `outcome unknown: ${error.message}` };
  }
  if (error instanceof WorkerError) {
    const f = error.failure;
    if (f.stage === "connect") return { outcome: "not_sent", busy: false, unreachable: true, retry: false, reason: `cannot connect to postgres: ${f.message}` };
    if (f.stage === "ready") {
      return f.notReady
        ? { outcome: "not_sent", busy: false, unreachable: true, retry: false, refused: true, reason: `postgres loop state is not ready: ${f.message}` }
        : { outcome: "not_sent", busy: false, unreachable: true, retry: true, reason: `postgres connection lost before the request: ${f.message}` };
    }
    if (f.lost) return { outcome: "unknown", busy: false, unreachable: true, retry: true, reason: `outcome unknown, postgres connection lost: ${f.message}` };
    if (f.sqlstate === BUSY_SQLSTATE) return { outcome: "rolled_back", busy: true, unreachable: false, retry: false, reason: "busy: another writer held the lock past the lock timeout" };
    return { outcome: "rolled_back", busy: false, unreachable: false, retry: false, reason: `postgres error ${f.sqlstate ?? f.code ?? "unknown"}: ${f.message}` };
  }
  // An import that ran before this operation's own statement: that statement
  // was never sent, whatever became of the import.
  if (error instanceof ImportError) {
    const origin = error.origin === null ? null : classify(error.origin);
    return { outcome: "not_sent", busy: error.busy, unreachable: origin?.unreachable ?? false, refused: origin?.refused, retry: false, reason: error.reason };
  }
  if (error instanceof PgStateReadError || error instanceof PgStateWriteError) {
    return { outcome: error.outcome, busy: error.busy, unreachable: error.unreachable, refused: error instanceof PgStateReadError && error.refused, retry: false, reason: error.message };
  }
  if (error instanceof StateReadError || error instanceof StateWriteError) return { outcome: "not_sent", busy: false, unreachable: false, retry: false, reason: error.message };
  return { outcome: "not_sent", busy: false, unreachable: false, retry: false, reason: error instanceof Error ? error.message : "unknown error" };
}

/** The SQLSTATE of a server error that left the session usable, else null. */
export function serverSqlstate(error: unknown): string | null {
  if (!(error instanceof WorkerError)) return null;
  const f = error.failure;
  return f.stage === "statement" && !f.lost ? f.sqlstate : null;
}

/** Whether `error` says the session is gone, so no transaction is open on it any more. */
export function sessionGone(error: unknown): boolean {
  if (error instanceof BridgeFailure) return true;
  return error instanceof WorkerError && (error.failure.lost || error.failure.stage !== "statement");
}

/** An append that may go to its spill file instead (design 2.5): the
 * database was out of reach and the append's own insert was never sent. */
export const spillable = (error: unknown): boolean => error instanceof PgStateWriteError && error.outcome === "not_sent" && error.unreachable;
