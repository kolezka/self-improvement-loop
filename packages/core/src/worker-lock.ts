import { closeSync, openSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { LockHeld } from "./errors.ts";
import * as fsx from "./fsx.ts";
import * as paths from "./paths.ts";

// --- lock --------------------------------------------------------------------

function readPid(path: string): number | null {
  const text = fsx.readTextOr(path, "").trim();
  if (!text) return null;
  const pid = Number.parseInt(text, 10);
  return Number.isFinite(pid) ? pid : null;
}

export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    return err.code === "EPERM"; // exists, owned by someone else
  }
}

// The file is created empty and its pid written a moment later, so an empty lock
// file can be a live acquire microseconds old. Re-read before calling it a
// leftover; a crash between the two writes costs this long, once.
const PID_SETTLE_TRIES = 5;
const PID_SETTLE_MS = 10;
// A reclaim mutex is held across a read, an unlink and a create, so a file older
// than this is a leftover from a process that died inside that section. Set far
// above any plausible stall: taking a mutex that is still live is what produces
// two holders, and the only cost of waiting too long is one skipped worker run.
const RECLAIM_MUTEX_STALE_MS = 60_000;

/** Create `path` holding `text`, or return false when it already exists.
 *
 * The exclusive create is the only way ownership is ever taken: it is one
 * atomic operation, so two processes racing for the same free path cannot both
 * win. Reading and then writing left a window in which both read "free". */
function createExclusive(path: string, text: string): boolean {
  let fd: number;
  try {
    fd = openSync(path, "wx");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw e;
  }
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
  return true;
}

/** The pid in the lock file once it has stopped being empty, or null.
 *
 * Reclaiming on the first empty read is how two processes both end up holding
 * the lock: one is between its create and its write, the other calls the file
 * abandoned and takes it. */
function settledPid(path: string): number | null {
  for (let i = 0; i < PID_SETTLE_TRIES; i++) {
    const pid = readPid(path);
    if (pid !== null) return pid;
    if (!fsx.exists(path)) return null;
    Bun.sleepSync(PID_SETTLE_MS);
  }
  return readPid(path);
}

/** Take the right to reclaim a crashed lock, or return false.
 *
 * A reclaimer that loses this does not get the lock. Losing is the correct
 * answer: the winner is about to become the holder. */
function takeReclaimMutex(mutex: string): boolean {
  if (createExclusive(mutex, String(process.pid))) return true;
  let ageMs: number;
  try {
    ageMs = Date.now() - statSync(mutex).mtimeMs;
  } catch {
    return createExclusive(mutex, String(process.pid)); // vanished between the two calls
  }
  if (ageMs < RECLAIM_MUTEX_STALE_MS) return false;
  try {
    unlinkSync(mutex);
  } catch {
    // another reclaimer cleared it first
  }
  return createExclusive(mutex, String(process.pid));
}

/** Single-instance guard on `paths.workerLockFile()`. A lock file whose
 * recorded pid is no longer alive, missing, or empty is reclaimed. */
export class Lock {
  private readonly path: string;

  constructor() {
    this.path = paths.workerLockFile();
  }

  /** Take the lock, or throw LockHeld.
   *
   * Ownership is only ever taken by the exclusive create, on both the fast path
   * and the reclaim path, so it is never decided by timing. */
  acquire(): void {
    fsx.ensureDir(dirname(this.path));
    if (createExclusive(this.path, String(process.pid))) return;
    const pid = settledPid(this.path);
    if (pid !== null && pidAlive(pid)) throw new LockHeld(`worker lock held: ${this.path}`);

    // A crashed worker's file: no pid, an unparsable one, or a dead one.
    // Removing it is the one step that must never run twice at once, so the
    // reclaim runs behind a second exclusive create. Before this, every
    // reclaimer wrote its own pid and slept a fixed 60ms to see whose write
    // came last; a process descheduled for longer than that sleep wrote after
    // the earlier winner had already checked, and both held the lock. Measured
    // on CI, 8 racing processes, 2 holders.
    const mutex = `${this.path}.reclaim`;
    if (!takeReclaimMutex(mutex)) throw new LockHeld(`worker lock held: ${this.path}`);
    try {
      // Re-read under the mutex: the holder may have changed since the check
      // above, and a live lock must never be unlinked.
      const current = settledPid(this.path);
      if (current !== null && pidAlive(current)) throw new LockHeld(`worker lock held: ${this.path}`);
      // A mutex old enough to look abandoned can be taken from under us. Check
      // it here so a stalled reclaimer cannot unlink the new holder's lock.
      if (readPid(mutex) !== process.pid) throw new LockHeld(`worker lock held: ${this.path}`);
      try {
        unlinkSync(this.path);
      } catch {
        // already gone
      }
      // A process on the fast path can create the lock in the moment between
      // the unlink and this create. It then owns it and this one does not.
      if (!createExclusive(this.path, String(process.pid))) throw new LockHeld(`worker lock held: ${this.path}`);
    } finally {
      // Only ours. Clearing a mutex another process now holds would let a third
      // one into the reclaim alongside it.
      if (readPid(mutex) === process.pid) {
        try {
          unlinkSync(mutex);
        } catch {
          // already gone
        }
      }
    }
  }

  release(): void {
    // Truncate first. If the unlink then fails, what is left reads as free.
    try {
      writeFileSync(this.path, "", "utf8");
    } catch {
      // no lock file to truncate
    }
    try {
      unlinkSync(this.path);
    } catch {
      // already gone
    }
  }

  static held(): boolean {
    const pid = readPid(paths.workerLockFile());
    return pid !== null && pidAlive(pid);
  }
}

export async function withLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const lock = new Lock();
  lock.acquire();
  try {
    return await fn();
  } finally {
    lock.release();
  }
}
