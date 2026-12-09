// One sync pass of a synced world, shared by the worker and `sil sync`, and
// the per-world sync report `sil status`, `sil sync status` and the console show.
// The caller holds the worker lock: the pull writes the operator's checkout.

import { type Config, isSyncCurator, type World } from "@sil/core";
import { peerReflectionProblems, readPeerEvents, SYNC_STREAMS } from "@sil/store";
import {
  ensureDataTree,
  exportNew,
  fetchData,
  type PeerClaim,
  type PullRecord,
  pushIfDue,
  readMachineClaims,
  readSyncState,
  requireSyncGit,
  type SyncState,
  writeSyncState,
} from "@sil/sync";

export type SyncPassStep = "tree" | "export" | "push" | "fetch" | "curator" | "pull";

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
  /** How the default-branch pull ended; null when it did not run. */
  pull_outcome: PullOutcome | null;
  /** Why the pull is blocked or incomplete, else null. */
  pull_detail: string | null;
  /** Set on a curator that sees a newer curator claim: curriculum skips this pass. */
  curator_conflict: string | null;
}

/** On a curator, another machine's claim that also says curator and was
 * updated later: both would stage and decide. The older claim stands down
 * until one is demoted. Null otherwise. An unreadable claim is not counted
 * here; the curator gate reports it. */
export function curatorConflict(world: World, claims: PeerClaim[]): string | null {
  if (!isSyncCurator(world)) return null;
  const self = world.sync!.machine_id;
  const own = claims.find((c) => c.id === self)?.updated ?? null;
  const newer = claims
    .filter((c) => c.id !== self && c.problem === null && c.curator === true && c.updated !== null && (own === null || c.updated > own))
    .map((c) => c.id);
  return newer.length === 0 ? null : `another curator: ${newer.join(", ")}; demote one`;
}

/** ok: moved, or level with origin, and fully reconciled; a note alone is
 * information. blocked: nothing moved for a reason, readiness could not be
 * recorded, or the pull threw. incomplete: links were not fully reconciled
 * (problems, so neither ready ref was written) or a link was kept. */
export type PullOutcome = "ok" | "blocked" | "incomplete";

export function pullOutcome(pull: PullRecord | null, error: string | null): { outcome: PullOutcome; detail: string | null } | null {
  if (error !== null) return { outcome: "blocked", detail: error };
  if (pull === null) return null;
  if (pull.ready_error !== null) return { outcome: "blocked", detail: `not recorded as ready: ${pull.ready_error}` };
  if (!pull.pulled && pull.reason !== null) return { outcome: "blocked", detail: pull.reason };
  if (pull.problems.length > 0) return { outcome: "incomplete", detail: pull.problems.join("; ") };
  if (pull.kept.length > 0) return { outcome: "incomplete", detail: `kept ${pull.kept.length} link(s): ${pull.kept.map((k) => `${k.link} (${k.reason})`).join("; ")}` };
  return { outcome: "ok", detail: null };
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Refused whole, and recorded as a blocked pull, on a git older than sync
 * needs. Else ensureDataTree, exportNew, pushIfDue, fetchData (curator, or
 * `fetch`), then the default-branch pull. Each step's failure is recorded (sync state
 * errors, `pull_error`) and returned; it never stops the steps after it. */
export async function syncPass(world: World, cfg: Config, now: Date, opts: SyncPassOptions = {}): Promise<SyncPassResult> {
  const out: SyncPassResult = { done: {}, errors: {}, pull: null, pull_outcome: null, pull_detail: null, curator_conflict: null };
  const step = (name: SyncPassStep, fn: () => string): void => {
    try {
      out.done[name] = fn();
    } catch (e) {
      out.errors[name] = message(e);
    }
  };
  // Before the first step: an older git cannot record readiness, so nothing is started.
  try {
    requireSyncGit();
  } catch (e) {
    const refusal = message(e);
    out.errors.pull = refusal;
    out.pull_outcome = "blocked";
    out.pull_detail = refusal;
    try {
      writeSyncState(world.name, { ...readSyncState(world.name), pull_error: refusal });
    } catch (err) {
      out.errors.pull = `${refusal}; the refusal could not be recorded (${message(err)})`;
    }
    return out;
  }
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

  if (isSyncCurator(world)) {
    try {
      out.curator_conflict = curatorConflict(world, readMachineClaims(world));
      if (out.curator_conflict !== null) out.errors.curator = out.curator_conflict;
    } catch (e) {
      // Fail safe: a tree that cannot be read cannot rule a second curator out.
      out.curator_conflict = `the machine claims cannot be read (${message(e)})`;
      out.errors.curator = out.curator_conflict;
    }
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
      problems: pulled.problems,
    };
    out.done.pull = pulled.pulled ? `pulled ${pulled.to.slice(0, 12)}` : pulled.reason === null ? "up to date" : `not pulled: ${pulled.reason}`;
  } else {
    out.errors.pull = pullError!;
  }
  const outcome = pullOutcome(out.pull, pullError);
  out.pull_outcome = outcome?.outcome ?? null;
  out.pull_detail = outcome?.detail ?? null;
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
  /** Local lines quarantined at export: they never became rows, so they were not exported. */
  local_export_quarantined: Record<string, number>;
  errors: SyncState["errors"];
  pull_error: string | null;
  last_pull_result: PullRecord | null;
  pull_outcome: PullOutcome | null;
  pull_detail: string | null;
  /** Every other machine in the sync tree as last fetched. */
  peers: PeerReport[];
  /** See curatorConflict, from the sync tree as last fetched. */
  curator_conflict: string | null;
  /** Peer reflections a read of this world skips; only with `evidence`. */
  peer_reflection_problems?: string[];
}

export interface PeerReport extends PeerClaim {
  /** This world's peer event lines, read and malformed, per stream; only with `evidence`. */
  events?: Record<string, { readable: number; bad: number }>;
}

export interface SyncReportOptions {
  /** Read every peer's events and reflections. Reads the whole peer tree, so
   * only `sil sync status` asks for it; the status line and the console do not. */
  evidence?: boolean;
}

/** The world's sync state and peers. A state or tree that cannot be read throws. */
export function syncReport(world: World, opts: SyncReportOptions = {}): SyncReport {
  const s = readSyncState(world.name);
  const self = world.sync?.machine_id ?? null;
  const outcome = pullOutcome(s.last_pull_result, s.pull_error);
  const claims = readMachineClaims(world);
  const peers: PeerReport[] = claims.filter((p) => p.id !== self);
  const report: SyncReport = {
    world: world.name,
    machine_id: self,
    curator: isSyncCurator(world),
    last_export: s.last_export,
    last_push: s.last_push,
    last_fetch: s.last_fetch,
    last_pull: s.last_pull,
    exported: s.exported,
    worldless: s.worldless,
    local_export_quarantined: s.quarantined,
    errors: s.errors,
    pull_error: s.pull_error,
    last_pull_result: s.last_pull_result,
    pull_outcome: outcome?.outcome ?? null,
    pull_detail: outcome?.detail ?? null,
    peers,
    curator_conflict: curatorConflict(world, claims),
  };
  if (opts.evidence && self !== null) {
    for (const peer of peers) peer.events = {};
    for (const stream of SYNC_STREAMS) {
      const read = readPeerEvents(world.name, stream, self, "tolerant");
      for (const peer of peers) {
        const bad = read.bad.filter((b) => b.machine === peer.id).length;
        peer.events![stream] = { readable: Object.hasOwn(read.by_machine, peer.id) ? read.by_machine[peer.id]! : 0, bad };
      }
    }
    report.peer_reflection_problems = peerReflectionProblems(world.name, self);
  }
  return report;
}

const total = (m: Record<string, number>): number => Object.values(m).reduce((a, b) => a + b, 0);

/** The failures a report carries, as "step: message" strings. */
export function syncProblems(r: SyncReport): string[] {
  const out = Object.entries(r.errors).flatMap(([step, err]) => (err ? [`${step}: ${err}`] : []));
  if (r.curator_conflict !== null) out.push(`curator: ${r.curator_conflict}`);
  if (r.pull_outcome === "blocked" || r.pull_outcome === "incomplete") out.push(`pull ${r.pull_outcome}: ${r.pull_detail}`);
  return out;
}

/** One line per synced world, for `sil status` and the console. */
export function syncLine(r: SyncReport): string {
  const p = r.last_pull_result;
  const pull = r.pull_outcome === null ? "never" : r.pull_outcome !== "ok" ? r.pull_outcome : p?.pulled ? "pulled" : "up to date";
  const parts = [
    `machine=${r.machine_id ?? "?"}${r.curator ? " (curator)" : ""}`,
    `push=${r.last_push ?? "never"}`,
    `pull=${r.last_pull ?? "never"} ${pull}`,
    `peers=${r.peers.length}`,
  ];
  const quarantined = total(r.local_export_quarantined);
  if (quarantined > 0) parts.push(`local_export_quarantined=${quarantined}`);
  const problems = syncProblems(r);
  if (problems.length > 0) parts.push(`errors: ${problems.join("; ")}`);
  return parts.join(" ");
}
