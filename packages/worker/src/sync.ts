// One sync pass of a synced world, shared by the worker and `sil sync`, and
// the per-world sync report `sil status`, `sil sync status` and the console show.
// The caller holds the worker lock: the pull writes the operator's checkout.

import { type Config, isSyncCurator, type World } from "@sil/core";
import {
  ensureDataTree,
  exportNew,
  fetchData,
  type PeerClaim,
  type PullRecord,
  pushIfDue,
  readMachineClaims,
  readSyncState,
  type SyncState,
  writeSyncState,
} from "@sil/sync";

export type SyncPassStep = "tree" | "export" | "push" | "fetch" | "pull";

export interface SyncPassOptions {
  /** Push even when the interval has not passed. */
  force?: boolean;
  /** Push at all; enable skips it. Default true. */
  push?: boolean;
  /** Fetch peers' data; default only on the curator, which reads it. */
  fetch?: boolean;
}

export interface SyncPassResult {
  /** What each step that ran did, in order. */
  done: Partial<Record<SyncPassStep, string>>;
  /** Steps that failed, with the message. Later steps ran anyway. */
  errors: Partial<Record<SyncPassStep, string>>;
  pull: PullRecord | null;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** ensureDataTree, exportNew, pushIfDue, fetchData (curator, or `fetch`),
 * then the default-branch pull. Each step's failure is recorded (sync state
 * errors, `pull_error`) and returned; it never stops the steps after it. */
export async function syncPass(world: World, cfg: Config, now: Date, opts: SyncPassOptions = {}): Promise<SyncPassResult> {
  const out: SyncPassResult = { done: {}, errors: {}, pull: null };
  const step = (name: SyncPassStep, fn: () => string): void => {
    try {
      out.done[name] = fn();
    } catch (e) {
      out.errors[name] = message(e);
    }
  };
  step("tree", () => {
    ensureDataTree(world);
    return "ok";
  });
  step("export", () => {
    const r = exportNew(world);
    const rows = Object.values(r.rows).reduce((a, b) => a + b, 0);
    return `${r.reflections} reflection(s), ${rows} row(s)`;
  });
  if (opts.push ?? true) step("push", () => pushIfDue(world, now, opts.force ?? false));
  if (opts.fetch ?? isSyncCurator(world)) {
    step("fetch", () => {
      fetchData(world);
      return "ok";
    });
  }

  const { pullDefault } = await import("@sil/review");
  let pulled: ReturnType<typeof pullDefault> | null = null;
  let pullError: string | null = null;
  try {
    pulled = pullDefault(world, cfg);
  } catch (e) {
    pullError = message(e);
  }
  if (pulled !== null) {
    out.pull = {
      pulled: pulled.pulled,
      from: pulled.from,
      to: pulled.to,
      reason: pulled.reason,
      note: pulled.note,
      ready_error: pulled.ready_error,
      removed: pulled.removed,
      kept: pulled.kept.map(({ pattern, link, reason }) => ({ pattern, link, reason })),
    };
    out.done.pull = pulled.pulled ? `pulled ${pulled.to.slice(0, 12)}` : pulled.reason === null ? "up to date" : `not pulled: ${pulled.reason}`;
  } else {
    out.errors.pull = pullError!;
  }
  try {
    const s = readSyncState(world.name);
    writeSyncState(
      world.name,
      out.pull === null ? { ...s, pull_error: pullError } : { ...s, last_pull: now.toISOString(), pull_error: null, last_pull_result: out.pull },
    );
  } catch (e) {
    const note = `the pull could not be recorded (${message(e)})`;
    out.errors.pull = out.errors.pull ? `${out.errors.pull}; ${note}` : note;
  }
  return out;
}

export interface SyncReport {
  world: string;
  machine_id: string | null;
  curator: boolean;
  last_export: string | null;
  last_push: string | null;
  last_fetch: string | null;
  last_pull: string | null;
  exported: Record<string, number>;
  worldless: Record<string, number>;
  quarantined: Record<string, number>;
  errors: SyncState["errors"];
  pull_error: string | null;
  last_pull_result: PullRecord | null;
  /** Every other machine in the sync tree as last fetched. */
  peers: PeerClaim[];
}

/** The world's sync state and peers. A state or tree that cannot be read throws. */
export function syncReport(world: World): SyncReport {
  const s = readSyncState(world.name);
  const self = world.sync?.machine_id ?? null;
  return {
    world: world.name,
    machine_id: self,
    curator: isSyncCurator(world),
    last_export: s.last_export,
    last_push: s.last_push,
    last_fetch: s.last_fetch,
    last_pull: s.last_pull,
    exported: s.exported,
    worldless: s.worldless,
    quarantined: s.quarantined,
    errors: s.errors,
    pull_error: s.pull_error,
    last_pull_result: s.last_pull_result,
    peers: readMachineClaims(world).filter((p) => p.id !== self),
  };
}

const total = (m: Record<string, number>): number => Object.values(m).reduce((a, b) => a + b, 0);

/** The failures a report carries, as "step: message" strings. */
export function syncProblems(r: SyncReport): string[] {
  const out = Object.entries(r.errors).flatMap(([step, err]) => (err ? [`${step}: ${err}`] : []));
  if (r.pull_error) out.push(`pull: ${r.pull_error}`);
  const p = r.last_pull_result;
  if (p?.ready_error) out.push(`ready: ${p.ready_error}`);
  return out;
}

/** One line per synced world, for `sil status` and the console. */
export function syncLine(r: SyncReport): string {
  const p = r.last_pull_result;
  const pull = p === null ? "never" : p.pulled ? "pulled" : p.reason === null ? "up to date" : `not pulled (${p.reason})`;
  const parts = [
    `machine=${r.machine_id ?? "?"}${r.curator ? " (curator)" : ""}`,
    `push=${r.last_push ?? "never"}`,
    `pull=${r.last_pull ?? "never"} ${pull}`,
    `peers=${r.peers.length}`,
  ];
  const quarantined = total(r.quarantined);
  if (quarantined > 0) parts.push(`quarantined=${quarantined}`);
  const problems = syncProblems(r);
  if (problems.length > 0) parts.push(`errors: ${problems.join("; ")}`);
  return parts.join(" ");
}
