import { readdirSync, unlinkSync } from "node:fs";
import { pidAlive } from "@sil/core/worker-lock";
import { join } from "node:path";
import { fsx, paths, slug, StateReadError, ValidationError, WORLD_NAME_RE } from "@sil/core";
import { withDirLock } from "@sil/nudges";
import { z } from "zod";

export const OperatorRequestId = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
export const LiveState = z.string().regex(/^[a-f0-9]{64}$/);
const RequestWorld = z.string().regex(WORLD_NAME_RE).max(64);
const Intent = z.object({
  id: OperatorRequestId,
  world: RequestWorld,
  kind: z.enum(["refine", "retire"]),
  pattern: slug,
  live_state: LiveState,
  instruction: z.string().optional(),
  reason: z.string().optional(),
});
type Intent = z.infer<typeof Intent>;
const Request = Intent.extend({
  state: z.enum(["queued", "running", "done", "stale", "failed", "cancelled"]),
  attempts: z.number().int().nonnegative(),
  submitted_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  result: z.object({
    pattern: slug,
    branch: z.string().min(1),
    commit: z.string().regex(/^[a-f0-9]{40}([a-f0-9]{24})?$/),
    disposition: z.enum(["staged", "merged"]),
  }).optional(),
  error: z.string().optional(),
}).refine((r) => (r.state === "done") === (r.result !== undefined)
  && (r.state === "failed" || r.state === "stale") === (r.error !== undefined));
export type OperatorRequest = z.infer<typeof Request>;

function requestRoot(): string { return join(paths.stateDir(), "requests"); }
function dir(world: string): string { return join(requestRoot(), world); }

function withWakeLock<T>(fn: (pidFile: string) => T): T {
  const root = requestRoot();
  fsx.ensureDir(root);
  return withDirLock(join(root, ".wake.lock"), () => fn(join(root, ".wake.pid")));
}

function wakePid(pidFile: string): number | null {
  const text = fsx.readTextIfPresent(pidFile)?.trim();
  const pid = Number(text);
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}

export function wakeOperatorRequests(spawn: () => number): boolean {
  return withWakeLock((pidFile) => {
    const pid = wakePid(pidFile);
    if (pid !== null && pidAlive(pid)) return false;
    fsx.atomicWrite(pidFile, `${spawn()}\n`);
    return true;
  });
}

// Submission persists before looking at the waiter PID. A submit either sees
// a live waiter before this final scan, or sees no waiter and launches one.
export function relinquishRequestWake(hasPending: () => boolean): boolean {
  return withWakeLock((pidFile) => {
    if (hasPending()) return false;
    if (wakePid(pidFile) === process.pid) unlinkSync(pidFile);
    return true;
  });
}
function file(world: string, id: string): string { return join(dir(world), `${id}.json`); }

function read(world: string, id: string): OperatorRequest | null {
  try {
    const text = fsx.readTextIfPresent(file(world, id));
    if (text === null) return null;
    const row = Request.parse(JSON.parse(text));
    if (row.world !== world || row.id !== id) throw new Error("world or request ID does not match its file");
    return row;
  } catch (err) {
    throw new StateReadError(`cannot read operator request ${world}/${id}: ${(err as Error).message}`);
  }
}

export function listOperatorRequests(world: string): OperatorRequest[] {
  RequestWorld.parse(world);
  let names: string[];
  try {
    names = readdirSync(dir(world));
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return [];
    throw new StateReadError(`cannot list operator requests for ${world}: ${(err as Error).message}`);
  }
  return names.filter((name) => name.endsWith(".json")).map((name) => {
    const id = name.slice(0, -5);
    if (!OperatorRequestId.safeParse(id).success) throw new StateReadError(`invalid operator request filename: ${name}`);
    const row = read(world, id);
    if (!row) throw new StateReadError(`operator request ${world}/${id} disappeared during listing`);
    return row;
  }).sort((a, b) => a.submitted_at.localeCompare(b.submitted_at) || a.id.localeCompare(b.id));
}

function withRequestLock<T>(world: string, id: string, fn: () => T): T {
  RequestWorld.parse(world);
  OperatorRequestId.parse(id);
  fsx.ensureDir(dir(world));
  return withDirLock(join(dir(world), `${id}.lock`), fn);
}

export function submitOperatorRequest(input: Intent): { request: OperatorRequest; duplicate: boolean } {
  const intent = Intent.parse(input);
  return withRequestLock(intent.world, intent.id, () => {
    const existing = read(intent.world, intent.id);
    if (existing) {
      if (JSON.stringify(Intent.parse(existing)) !== JSON.stringify(intent)) {
        throw new ValidationError(`request id ${intent.id} already used for a different intent`);
      }
      return { request: existing, duplicate: true };
    }
    const now = fsx.nowIso();
    const request: OperatorRequest = { ...intent, state: "queued", attempts: 0, submitted_at: now, updated_at: now };
    fsx.writeJson(file(intent.world, intent.id), request);
    return { request, duplicate: false };
  });
}

function transition(world: string, id: string, change: (row: OperatorRequest) => Partial<OperatorRequest> | null): OperatorRequest | null {
  return withRequestLock(world, id, () => {
    const row = read(world, id);
    if (!row) throw new ValidationError(`operator request ${id} is unknown in world ${world}`);
    const patch = change(row);
    if (!patch) return null;
    const result = Request.parse({ ...row, ...patch, updated_at: fsx.nowIso() });
    fsx.writeJson(file(world, id), result);
    return result;
  });
}

export function cancelOperatorRequest(world: string, id: string): OperatorRequest {
  const row = transition(world, id, (current) => {
    if (current.state !== "queued") throw new ValidationError(`operator request ${id} is not queued`);
    return { state: "cancelled" };
  });
  return row!;
}

// Only the exclusive worker can claim and finish, while submission and cancel
// serialize on this short per-request lock instead of the worker lock.
export function claimOperatorRequest(world: string, id: string): OperatorRequest | null {
  return transition(world, id, (row) => row.state === "queued" || row.state === "running"
    ? { state: "running", attempts: row.attempts + 1 }
    : null);
}

export function finishOperatorRequest(row: OperatorRequest, result: { state: "done"; result: NonNullable<OperatorRequest["result"]> } | { state: "stale" | "failed"; error: string }): void {
  transition(row.world, row.id, (current) => {
    if (current.state !== "running" || current.attempts !== row.attempts) throw new Error(`operator request ${row.id} claim changed`);
    return result;
  });
}
