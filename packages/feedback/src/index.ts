// Per-artifact scorecards: usage, nudge fires, critic votes and human
// feedback folded into one record the planner and web UI read.

import {
  fsx,
  isSyncCurator,
  syncOn,
  ledgerPath,
  OpenClawRuleDelivery,
  paths,
  servedType,
  StateReadError,
  StateWriteError,
  type Config,
  type HumanFeedback,
  type Ledger,
  type RateWindow,
  type ReflectRunEvent,
  Scorecard,
  type UsageEvent,
  type World,
} from "@sil/core";
import type { Database, SQLQueryBindings } from "bun:sqlite";
import { appendRecord, ensureImported, legacyWorlds, openState, readRecords, readSyncState, type Stream, STREAMS } from "@sil/statedb";
import {
  evidenceDirs,
  listReflectionHeads,
  listReflectionHeadsStrict,
  loadAliases,
  loadAliasesStrict,
  loadLedger,
  managedRuleRevisions,
  managedRuleText,
  peerReflectionProblems,
  readPeerEvents,
  SYNC_STREAMS,
} from "@sil/store";
import { installedArtifacts } from "@sil/critic";
import { trimBounds } from "./trim-bounds.ts";
import { patternRates, sincePromotionText, splitRate, type RateWindows, type SessionDayRow } from "./rates.ts";

export { patternRates, promotionWindowStart, sincePromotionText, type RateWindows, type SessionDayRow } from "./rates.ts";

export interface ScorecardOptions {
  now?: Date;
  windowDays?: number;
  /** For scorecards shown as complete (the consoles' artifact list): an input
   * log, the ledger, reflections, aliases or installed artifacts that exist
   * but cannot be read raise StateReadError instead of counting as empty.
   * Off for the worker's rebuild and the planner, which stay best-effort. */
  strict?: boolean;
}

/** Diagnostics alongside a scorecard build: signal that would otherwise be
 * silently dropped. Not part of `Scorecard[]` itself, so every existing
 * reader keeps its return type; call `scorecardDiagnostics` for this. */
export interface ScorecardDiagnostics {
  /** Critic feedback records for this world with a bare (unprefixed) ref that did
   * not resolve to exactly one installed artifact: unknown or ambiguous.
   * Excluded from every scorecard row rather than guessed into one. */
  unresolved_critic_refs: number;
  /** On a sync curator, peer reflections and event lines a tolerant build
   * skipped as unreadable or malformed. Empty elsewhere. */
  peer_problems: string[];
}

/** Fold a bare critic-feedback ref ("name", no "type:" prefix) into its
 * "type:name" row when exactly one ref already known to this world carries
 * that name. Returns null, never a guess, when it is unknown or ambiguous;
 * the caller counts that in diagnostics instead of adding a phantom row. */
function resolveBareRef(ref: string, byName: ReadonlyMap<string, readonly string[]>): string | null {
  if (ref.includes(":")) return ref;
  const matches = byName.get(ref) ?? [];
  return matches.length === 1 ? matches[0]! : null;
}

/** name to every "type:name" ref carrying it, built once per read so bare-ref
 * resolution stays linear in the number of feedback lines. */
function refsByName(refs: Iterable<string>): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of refs) {
    const name = r.slice(r.indexOf(":") + 1);
    const list = out.get(name);
    if (list) list.push(r);
    else out.set(name, [r]);
  }
  return out;
}

/** Days after a refine was staged or refused before recurrence may propose it again. */
export const REFINE_COOLDOWN_DAYS = 7;

export function appendUsage(event: UsageEvent): void {
  appendRecord("usage_events", event as unknown as Record<string, unknown>);
}

/** One line per critic run that finished, recorded or not. The worker calls
 * this once per run, where a critic outcome is finalised, or later for a run
 * whose reflection was written but whose record was lost to a crash
 * (completeInterruptedReflection), and never for a session skipped before the
 * critic ran: see worker/src/index.ts. */
export function recordReflectRun(event: ReflectRunEvent): void {
  appendRecord("reflect_runs", event);
}

/** Returns where the record now lives: the loop state database. */
export function recordHuman(fb: HumanFeedback): string {
  appendRecord("human", fb);
  return paths.loopStateDb();
}

export function listHuman(world?: string): HumanFeedback[] {
  const all = readRecords("human", "tolerant").records as unknown as HumanFeedback[];
  return world === undefined ? all : all.filter((f) => f.world === world);
}

/** What people said was wrong with one artifact: critic misfire reasons and
 * the notes on bad human votes, oldest first, optionally only after `since`.
 *
 * A critic misfire line may carry a legacy bare ref ("name", no "type:"
 * prefix). It is resolved against this world's own installed artifacts, the
 * same rule the scorecard itself folds bare refs under, so a card that counts
 * the misfire is not left with no text to explain it. */
export function complaints(world: World, cfg: Config, ref: string, since?: string | null): string[] {
  const out: { ts: string; text: string }[] = [];
  const push = (ts: unknown, text: unknown): void => {
    const tsStr = String(ts ?? "");
    if (since && !(tsStr > since)) return;
    const t = String(text ?? "").trim();
    if (t) out.push({ ts: tsStr, text: t });
  };

  const known = refsByName(installedArtifacts(world, cfg));
  // Peer lines a tolerant read skips are already named by the scorecard diagnostics.
  const skipped: string[] = [];
  for (const ev of evidenceRecords(world, "critic", "tolerant", skipped)) {
    if (ev["verdict"] !== "misfired" || ev["world"] !== world.name) continue;
    const rawRef = ev["ref"];
    if (!rawRef || resolveBareRef(String(rawRef), known) !== ref) continue;
    push(ev["ts"], ev["reason"]);
  }
  for (const ev of evidenceRecords(world, "human", "tolerant", skipped)) {
    if (ev["vote"] !== "bad" || ev["world"] !== world.name || ev["ref"] !== ref) continue;
    push(ev["ts"], ev["note"]);
  }
  return out.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0)).map((c) => c.text);
}

function buildScorecards(world: World, cfg: Config, opts: ScorecardOptions = {}): { cards: Scorecard[]; diagnostics: ScorecardDiagnostics } {
  const now = opts.now ?? new Date();
  const windowDays = opts.windowDays ?? 30;
  const windowStart = new Date(now.getTime() - windowDays * 86_400_000);
  const retireCutoff = new Date(now.getTime() - cfg.promotion.retire_after_days * 86_400_000);

  const strict = opts.strict === true;
  // Every log lives in loop state, read strict for the consoles and tolerant
  // for the worker's rebuild and the planner; the labels are STREAMS'.
  const mode = strict ? "strict" : "tolerant";
  const self = curatorSelf(world);
  const peerProblems = self === null ? [] : peerReflectionProblems(world.name, self);
  const readStream = (stream: Stream): Record<string, unknown>[] => evidenceRecords(world, stream, mode, peerProblems);
  const ledger = strict ? loadLedger(ledgerPath(world)) : loadLedgerSafe(world);
  // Frozen before usage, fires or human feedback add anything: a bare critic
  // ref may only resolve against this world's own installed artifacts, never
  // against a ref merely seen in an event log. Nudge fires carry no world at
  // all, so that set can leak a name from a different world's hook.
  const installedRefs = new Set<string>(installedArtifacts(world, cfg, { strict }));
  const refs = new Set<string>(installedRefs);
  const installedByName = refsByName(installedRefs);

  const usesByRef = new Map<string, number>();
  const injectedByRef = new Map<string, number>();
  const firesByRef = new Map<string, number>();
  const helpfulByRef = new Map<string, number>();
  const misfiredByRef = new Map<string, number>();
  const humanGoodByRef = new Map<string, number>();
  const humanBadByRef = new Map<string, number>();
  const lastTsByRef = new Map<string, string>();

  const bump = (m: Map<string, number>, ref: string): void => {
    m.set(ref, (m.get(ref) ?? 0) + 1);
  };
  const noteTs = (ref: string, ts: unknown): void => {
    if (!ts) return;
    const str = String(ts);
    const cur = lastTsByRef.get(ref);
    if (cur === undefined || str > cur) lastTsByRef.set(ref, str);
  };

  for (const ev of readStream("usage_events")) {
    if (ev["world"] !== world.name) continue;
    const kind = ev["kind"];
    // agent_stop repeats an agent event already counted, hook_run counts
    // hook process runs rather than artifact deliveries. Neither is a use.
    if (kind !== "skill" && kind !== "agent" && kind !== "rule") continue;
    const ref = ev["ref"];
    if (!ref) continue;
    const r = String(ref);
    refs.add(r);
    // An injection puts the rule in front of the model, which says nothing
    // about whether it was used. It must not reset the retire clock either.
    if (isInjection(ev)) {
      if (within(ev["ts"], windowStart, now)) bump(injectedByRef, r);
      continue;
    }
    noteTs(r, ev["ts"]);
    if (within(ev["ts"], windowStart, now)) bump(usesByRef, r);
  }

  // Fires are a global stream, so the record carries its world. Rows written
  // before that field existed have no world and stay ambiguous: they count in
  // every world until the 30-day window ages them out.
  for (const line of readStream("nudge_fires")) {
    const fireWorld = line["world"];
    if (typeof fireWorld === "string" && fireWorld !== world.name) continue;
    const pattern = line["pattern"];
    if (!pattern) continue;
    const ref = `hook:${String(pattern)}`;
    refs.add(ref);
    noteTs(ref, line["ts"]);
    // A fire is how a hook gets used, so it counts in both columns: uses_30d
    // is "times served" for every artifact type, fires_30d keeps the
    // hook-only detail.
    if (within(line["ts"], windowStart, now)) {
      bump(firesByRef, ref);
      bump(usesByRef, ref);
    }
  }

  // World filter first, name resolution after (design rule 6): a bare ref is
  // only ever matched against this world's own refs, never across worlds.
  let unresolvedCriticRefs = 0;
  for (const ev of readStream("critic")) {
    if (ev["world"] !== world.name) continue;
    if (ev["ref_unresolved"]) {
      unresolvedCriticRefs += 1;
      continue;
    }
    const rawRef = ev["ref"];
    if (!rawRef) continue;
    const r = resolveBareRef(String(rawRef), installedByName);
    if (r === null) {
      unresolvedCriticRefs += 1;
      continue;
    }
    refs.add(r);
    // A critic verdict judges a past session and is not a use, so it leaves
    // last_used alone. Counting it kept every judged artifact from going stale.
    if (ev["verdict"] === "helpful") bump(helpfulByRef, r);
    else if (ev["verdict"] === "misfired") bump(misfiredByRef, r);
  }

  for (const ev of readStream("human")) {
    if (ev["world"] !== world.name) continue;
    const ref = ev["ref"];
    if (!ref) continue;
    const r = String(ref);
    refs.add(r);
    noteTs(r, ev["ts"]);
    if (ev["vote"] === "good") bump(humanGoodByRef, r);
    else if (ev["vote"] === "bad") bump(humanBadByRef, r);
  }

  const createdByPattern = new Map<string, { created: string; session_id: string | null }[]>();
  // Every reflected session of the world (source 1) and, per pattern, the
  // sessions that reflected it: the rate windows' denominator and numerator.
  // No 30 day cap, unlike createdByPattern above: these describe a pattern's
  // whole life since promotion, not a rolling window.
  const allSessionRows: SessionDayRow[] = [];
  const hitsByPattern = new Map<string, SessionDayRow[]>();
  const aliases = strict ? loadAliasesStrict(world.name) : loadAliases(world.name);
  const dirs = evidenceDirs(world);
  for (const r of strict ? listReflectionHeadsStrict(world.name, dirs) : listReflectionHeads(world.name, dirs)) {
    // Own keys only: a pattern named like a prototype member ("constructor")
    // is an ordinary pattern, not an alias of an inherited function.
    const pattern = Object.hasOwn(aliases, r.pattern) ? aliases[r.pattern]! : r.pattern;
    if (within(r.created, windowStart, now)) {
      const hit = { created: r.created, session_id: r.session_id };
      const bucket = createdByPattern.get(pattern);
      if (bucket) bucket.push(hit);
      else createdByPattern.set(pattern, [hit]);
    }
    if (r.session_id) {
      const row: SessionDayRow = { session_id: r.session_id, day: r.created.slice(0, 10), ...(r.created_at ? { at: r.created_at } : {}) };
      allSessionRows.push(row);
      const bucket = hitsByPattern.get(pattern);
      if (bucket) bucket.push(row);
      else hitsByPattern.set(pattern, [row]);
    }
  }
  // Source 2: the critic ran on this session but did not always record. The
  // queue's `done` bucket is pruned to 500 and cannot serve as history.
  for (const rec of readStream("reflect_runs")) {
    if (rec["world"] !== world.name) continue;
    const sid = rec["session_id"];
    const ts = rec["ts"];
    if (typeof sid === "string" && sid.length > 0 && typeof ts === "string") {
      allSessionRows.push({ session_id: sid, day: ts.slice(0, 10), at: ts });
    }
  }

  const delivered = confirmedRuleSessions(world, ledger, strict, now, peerProblems);
  const splitRates = new Map<string, NonNullable<Scorecard["split_recurrence"]>>();
  for (const entry of Object.values(ledger.entries)) {
    const evaluation = entry.proposal_evaluation;
    if (entry.status !== "retired" || !entry.split_accepted_at || evaluation?.kind !== "split" || evaluation.parent !== entry.pattern) continue;
    const type = servedType(entry);
    if (type === "none" || type === "skill-patch") continue;
    const ref = `${type}:${entry.pattern}`;
    const hits = evaluation.children.flatMap((child) => hitsByPattern.get(child) ?? []);
    const group = { parent: entry.pattern, ...splitRate(entry.split_accepted_at, allSessionRows, hits, cfg.promotion.observe_min_sessions, now) };
    splitRates.set(ref, group);
    refs.add(ref);
    for (const child of evaluation.children) {
      if (!Object.hasOwn(ledger.entries, child)) continue;
      const row = ledger.entries[child]!;
      const childType = servedType(row);
      if (row.status !== "promoted" || childType === "none" || childType === "skill-patch") continue;
      splitRates.set(`${childType}:${child}`, group);
    }
  }
  const out: Scorecard[] = [];
  for (const ref of [...refs].sort()) {
    const sep = ref.indexOf(":");
    const atype = sep === -1 ? ref : ref.slice(0, sep);
    const name = sep === -1 ? "" : ref.slice(sep + 1);
    const uses = usesByRef.get(ref) ?? 0;
    const injected = injectedByRef.get(ref) ?? 0;
    const fires = firesByRef.get(ref) ?? 0;
    const helpful = helpfulByRef.get(ref) ?? 0;
    const misfired = misfiredByRef.get(ref) ?? 0;
    const humanGood = humanGoodByRef.get(ref) ?? 0;
    const humanBad = humanBadByRef.get(ref) ?? 0;
    const lastUsed = lastTsByRef.get(ref) ?? null;
    const entry = ledger.entries[name];
    const recurrence = recurrenceSince(entry, createdByPattern.get(name) ?? []);
    const rates = patternRates(entry, allSessionRows, hitsByPattern.get(name) ?? [], cfg.promotion.observe_min_sessions, now);
    const splitRecurrence = splitRates.get(ref);
    const [proposal, reason] = propose(entry, { uses, injected, fires, helpful, misfired, humanGood, humanBad }, recurrence, rates, lastUsed, now, retireCutoff, cfg);
    out.push({
      ref,
      type: atype,
      name,
      uses_30d: uses,
      injected_30d: injected,
      fires_30d: fires,
      helpful,
      misfired,
      human_good: humanGood,
      human_bad: humanBad,
      recurrence_30d: recurrence,
      ...(atype === "rule" && entry?.status === "promoted" && servedType(entry) === "rule"
        ? { confirmed_delivery_since_revision: delivered.get(name) ?? null }
        : {}),
      last_used: lastUsed,
      proposal,
      reason,
      snapshot_at: null,
      rate_baseline: rates.rate_baseline,
      rate_since_promotion: rates.rate_since_promotion,
      rate_since_revision: rates.rate_since_revision,
      ...(splitRecurrence && { split_recurrence: splitRecurrence }),
    });
  }
  return { cards: out, diagnostics: { unresolved_critic_refs: unresolvedCriticRefs, peer_problems: peerProblems } };
}

export function scorecards(world: World, cfg: Config, opts: ScorecardOptions = {}): Scorecard[] {
  return buildScorecards(world, cfg, opts).cards;
}

/** Signal `scorecards` drops rather than guesses at: see `ScorecardDiagnostics`. */
export function scorecardDiagnostics(world: World, cfg: Config, opts: ScorecardOptions = {}): ScorecardDiagnostics {
  return buildScorecards(world, cfg, opts).diagnostics;
}

/** This machine's id when it is the world's sync curator, else null. */
function curatorSelf(world: World): string | null {
  if (!isSyncCurator(world)) return null;
  const self = world.sync?.machine_id;
  if (!self) throw new Error(`world ${JSON.stringify(world.name)} is a sync curator without a machine_id`);
  return self;
}

/** A stream's evidence for `world`: this machine's records, plus on the sync
 * curator every peer's lines of a synced stream, session ids qualified. A peer
 * line a tolerant read skips is named in `problems`; a strict read throws. */
function evidenceRecords(world: World, stream: Stream, mode: "strict" | "tolerant", problems: string[]): Record<string, unknown>[] {
  const local = readRecords(stream, mode).records;
  const self = curatorSelf(world);
  if (self === null || !SYNC_STREAMS.includes(stream)) return local;
  const peer = readPeerEvents(world.name, stream, self, mode);
  for (const b of peer.bad) problems.push(b.line === 0 ? `${b.machine} ${b.file}` : `${b.machine} ${b.file} line ${b.line}`);
  return [...local, ...peer.records];
}

function confirmedRuleSessions(world: World, ledger: Ledger, strict: boolean, now: Date, peerProblems: string[]): Map<string, { sessions: number }> {
  const none = new Map<string, { sessions: number }>();
  if (!world.rules_inject || !Object.values(ledger.entries).some((entry) => entry.status === "promoted" && servedType(entry) === "rule")) return none;
  const unreadable = (error: unknown): Map<string, { sessions: number }> => {
    if (strict) throw new StateReadError(`the OpenClaw rule delivery evidence cannot be read (${reasonOf(error)})`);
    return none;
  };
  let live: ReturnType<typeof managedRuleRevisions>;
  try {
    live = managedRuleRevisions(managedRuleText(world), ledger.entries);
  } catch (error) {
    return unreadable(error);
  }
  if (live.size === 0) return none;
  // Only now that a live revision needs receipts, and outside the catch below:
  // a peer batch that cannot be read fails the build like every other peer
  // stream, rather than reading as no deliveries.
  const self = curatorSelf(world);
  const peerReceipts = self === null ? null : readPeerEvents(world.name, "openclaw_rule_deliveries", self, strict ? "strict" : "tolerant");
  try {
    const sessionsByPattern = new Map<string, Set<string>>();
    // `written` is the receipt as its machine wrote it; `sid` the session key,
    // qualified for a peer's so it stays apart from a local session of that name.
    const receipts: { written: Record<string, unknown>; sid: unknown; peer: string | null }[] = readRecords("openclaw_rule_deliveries", "strict").records.map((r) => ({ written: r, sid: r["session_id"], peer: null }));
    if (peerReceipts !== null) {
      // A local receipt problem still voids every receipt, as before; a peer's
      // is that machine's problem, named and skipped by a tolerant build.
      for (const b of peerReceipts.bad) peerProblems.push(b.line === 0 ? `${b.machine} ${b.file}` : `${b.machine} ${b.file} line ${b.line}`);
      for (const r of peerReceipts.records) {
        const sid = r["session_id"];
        // readPeerEvents qualified a string id as "<machine>/<id>"; a machine id is a slug, so the first "/" splits it.
        const cut = typeof sid === "string" ? sid.indexOf("/") : -1;
        receipts.push({ written: cut === -1 ? r : { ...r, session_id: (sid as string).slice(cut + 1) }, sid, peer: cut === -1 ? "a peer" : (sid as string).slice(0, cut) });
      }
    }
    for (const { written, sid, peer } of receipts) {
      if (written["world"] !== world.name) continue;
      const event = OpenClawRuleDelivery.safeParse(written);
      const deliveredAt = event.success ? parseTs(event.data.ts) : null;
      if (!event.success || deliveredAt === null) {
        if (peer !== null && !strict) {
          // Never serialize a non-string id: String() and JSON.stringify both throw on some parsed values.
          peerProblems.push(`${peer} openclaw_rule_deliveries receipt ${typeof sid === "string" ? sid : `<non-string session_id: ${typeof sid}>`} is not a valid receipt`);
          continue;
        }
        throw new StateReadError("invalid OpenClaw rule delivery receipt");
      }
      if (deliveredAt > now) continue;
      for (const token of event.data.revisions) {
        const pattern = token.slice(0, token.indexOf(":"));
        const revision = live.get(pattern);
        const acceptedAt = parseTs(revision?.acceptedAt);
        if (revision?.token !== token || acceptedAt === null || deliveredAt < acceptedAt) continue;
        const sessions = sessionsByPattern.get(pattern) ?? new Set<string>();
        sessions.add(peer === null ? event.data.session_id : (sid as string));
        sessionsByPattern.set(pattern, sessions);
      }
    }
    return new Map([...sessionsByPattern].map(([pattern, sessions]) => [pattern, { sessions: sessions.size }]));
  } catch (error) {
    return unreadable(error);
  }
}

/** Distinct recurring sessions in the window since the promotion day. Legacy
 * reflections without a session ID remain individual observations. */
function recurrenceSince(entry: Ledger["entries"][string] | undefined, hits: readonly { created: string; session_id: string | null }[]): number {
  if (entry === undefined) return 0;
  // A reject changes last_updated, not the start of the recurrence window.
  const day = parseTs(entry.promoted_at ?? null) === null ? null : entry.promoted_at!.slice(0, 10);
  const sessions = new Set<string>();
  let legacy = 0;
  for (const hit of hits) {
    if (day !== null && hit.created < day) continue;
    if (hit.session_id) sessions.add(hit.session_id);
    else legacy++;
  }
  return sessions.size + legacy;
}

/** Reflected sessions since promotion before a measured refine or retire may
 * judge a rule. Well above `observe_min_sessions` (the floor for any rate at
 * all) because this one names an artifact for retirement: at 50 sessions one
 * stray hit moves the rate by 2 points, not 10. */
export const INEFFECTIVE_MIN_SESSIONS = 50;

/** A usage event that records a rule riding in the injected context. Every
 * `kind: "rule"` event written before `detail.via` existed was an injection
 * (the hook was the only writer), so a missing `via` reads as one too. */
function isInjection(ev: Record<string, unknown>): boolean {
  if (ev["kind"] !== "rule") return false;
  const detail = ev["detail"];
  const via = detail && typeof detail === "object" ? (detail as Record<string, unknown>)["via"] : undefined;
  return via === undefined || via === "injection";
}

interface Counts {
  uses: number;
  injected: number;
  fires: number;
  helpful: number;
  misfired: number;
  humanGood: number;
  humanBad: number;
}

function propose(
  entry: Ledger["entries"][string] | undefined,
  counts: Counts,
  recurrence: number,
  rates: RateWindows,
  lastUsed: string | null,
  now: Date,
  retireCutoff: Date,
  cfg: Config,
): [Scorecard["proposal"], string] {
  const { uses, injected, fires, helpful, misfired, humanGood, humanBad } = counts;
  const retireDays = cfg.promotion.retire_after_days;
  // Both clocks below run from the promotion, not from the last write to the
  // row: reject, re-home and retire all bump last_updated, and a refused
  // redraft is neither a new promotion nor evidence of use. Rows written
  // before promoted_at existed fall back to the old approximation for the
  // retire clock only.
  const promotedTs = entry === undefined ? null : (entry.promoted_at ?? entry.last_updated);
  const promotedDt = parseTs(promotedTs);
  // No fallback here: a reject bumps last_updated, and read as a promotion it
  // hid a migrated row behind `new` for a week.
  const newDt = parseTs(entry?.promoted_at ?? null);

  // Counted past the snapshot stamped at the last stage or reject, so complaints
  // a human already answered do not propose the same refine again.
  const seen = entry?.feedback ? entry.feedback.misfired + entry.feedback.human_bad : 0;
  const complained = misfired + humanBad - seen >= 2 && misfired + humanBad > helpful + humanGood;
  const complaint: [Scorecard["proposal"], string] = [
    "refine",
    `misfired+human_bad=${misfired + humanBad} exceeds helpful+human_good=${helpful + humanGood}`,
  ];

  // Policy: a rule that works is kept however old it is; one that is new, or
  // bad for a while, is refined; only one measured bad for a long time retires.
  if (newDt !== null && newDt.getTime() >= now.getTime() - 7 * 86_400_000) {
    if (complained) return complaint;
    const days = Math.floor((now.getTime() - newDt.getTime()) / 86_400_000);
    return ["new", `promoted ${days}d ago, within the 7 day new window`];
  }

  // An inline rule lives in a CLAUDE.md the loop does not inject, so its uses
  // are never counted. Zero uses says nothing about it. An injected rule with
  // no complaint is working as far as anything measures, so it is kept.
  const uncounted = entry !== undefined && entry.origin === "inline" && servedType(entry) === "rule";
  if (entry !== undefined && entry.status === "promoted" && !uncounted && uses + fires + injected === 0 && humanGood === 0 && helpful === 0) {
    const lastDt = parseTs(lastUsed);
    const basisDt = lastDt ?? promotedDt;
    const stale = basisDt === null || basisDt.getTime() < retireCutoff.getTime();
    if (stale) {
      const used = lastUsed === null ? "never used" : `last used ${lastUsed}, which is not a readable date`;
      const basis =
        lastDt !== null
          ? `last used ${lastUsed}, older than ${retireDays}d`
          : basisDt !== null
            ? `${used}, promoted ${promotedTs}, older than ${retireDays}d`
            : "no parsable date to judge staleness from";
      return ["retire-candidate", `no uses, fires or injections in the last window, ${basis}`];
    }
  }

  // Served and still failing: the artifact is not preventing what it was promoted
  // for. Only growth past the last snapshot counts, and half the snapshot again
  // at least, so a steady rate does not refine once a week for ever.
  if (entry !== undefined && entry.status === "promoted" && uses + injected > 0) {
    const snapRecurrence = entry.feedback === null ? 0 : entry.feedback.recurrence_30d;
    if (snapRecurrence !== null) {
      const need = Math.max(cfg.promotion.threshold, Math.ceil(0.5 * snapRecurrence));
      const snapDt = parseTs(entry.feedback?.snapshot_at ?? null);
      const cooling = snapDt !== null && snapDt.getTime() > now.getTime() - REFINE_COOLDOWN_DAYS * 86_400_000;
      if (!cooling && recurrence - snapRecurrence >= need) {
        const span = entry.promoted_at ? "since promotion" : "in the last 30 days";
        return ["refine", `served ${uses + injected} times, failure reflected ${recurrence} times ${span}`];
      }
    }
  }

  if (complained) return complaint;

  // Measured, not inferred from use counts: enough sessions since promotion
  // and the pattern recurs at least as often as it did before. Hits must be
  // real, so 0 >= 0 never names a rule that stopped the failure. Past the
  // retire window that is bad for a long time and retires; inside it, refine.
  const base = rates.rate_baseline;
  const since = rates.rate_since_promotion;
  if (
    entry !== undefined &&
    entry.status === "promoted" &&
    base !== null &&
    since !== null &&
    base.rate !== null &&
    since.rate !== null &&
    since.sessions >= INEFFECTIVE_MIN_SESSIONS &&
    since.hits > 0 &&
    since.rate >= base.rate
  ) {
    const per1000 = (r: number): number => Math.round(r * 1000);
    const measured =
      `recurs in ${per1000(since.rate)} per 1000: ${sincePromotionText(entry.promoted_at!, since)}, ` +
      `against ${per1000(base.rate)} per 1000 before it (${base.hits}/${base.sessions})`;
    // The windows count reflected sessions, not sessions that received the
    // artifact, so the comparison cannot establish whether it worked.
    const undetermined = "which of these sessions received the artifact is not checked, so its effect is undetermined";
    const longBad = promotedDt !== null && promotedDt.getTime() < retireCutoff.getTime();
    return longBad
      ? ["retire-candidate", `${measured}, promoted over ${retireDays}d ago; ${undetermined}`]
      : ["refine", `${measured}; ${undetermined}`];
  }

  return ["keep", "no signal strong enough to change"];
}

// Keep events for longer than the longest window a scorecard reads: `uses_30d`
// looks back 30 days, the retire clock looks back `retire_after_days`.
const COMPACT_SLACK_DAYS = 30;

export { TRIM_BOUNDS } from "./trim-bounds.ts";

/** Most rows one DELETE removes, so a hook waits on one chunk, never a whole pass. */
export const TRIM_CHUNK_ROWS = 1000;

/** Run a chunked DELETE until it deletes nothing, each run in its own
 * BEGIN IMMEDIATE. Returns the rows deleted. */
function deleteInChunks(db: Database, sql: string, args: SQLQueryBindings[]): number {
  const statement = db.query(sql);
  let total = 0;
  for (;;) {
    db.run("BEGIN IMMEDIATE");
    let deleted: number;
    try {
      deleted = statement.run(...args).changes;
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
    if (deleted === 0) return total;
    total += deleted;
  }
}

interface SyncFloors {
  /** Highest exported row id per synced world, 0 when none or unreadable. */
  floors: Map<string, number>;
  /** Why a synced world's sync state could not be read; all its rows are kept. */
  errors: Record<string, string>;
}

/** The export floor of `stream` for each synced world. The doc goes through
 * the same reader @sil/sync uses; one it rejects keeps the world at 0 and is
 * reported, so its rows are never deleted on a guess. */
function syncFloors(worlds: readonly string[], stream: Stream): SyncFloors {
  const floors = new Map<string, number>();
  const errors: [string, string][] = [];
  for (const world of new Set(worlds)) {
    let floor = 0;
    try {
      const exported = readSyncState(world).exported;
      if (Object.hasOwn(exported, stream)) floor = exported[stream]!;
    } catch (error) {
      errors.push([world, reasonOf(error)]);
    }
    floors.set(world, floor);
  }
  return { floors, errors: Object.fromEntries(errors) };
}

/** The ids of the candidate rows `sql` returns (id, body) that are safe to
 * delete: every row except one of a synced world above its floor. Rows are
 * streamed and only ids kept; the read ends before any write transaction.
 * The world is read with JSON.parse, exactly as the exporter reads it, so a
 * duplicated `world` key resolves to the last one. */
function exportedOrUnsynced(db: Database, sql: string, args: SQLQueryBindings[], floors: Map<string, number>): number[] {
  const ids: number[] = [];
  for (const row of db.query(sql).iterate(...args) as IterableIterator<{ id: number; body: string }>) {
    const world = (JSON.parse(row.body) as Record<string, unknown>)["world"];
    const floor = typeof world === "string" ? floors.get(world) : undefined;
    if (floor === undefined || row.id <= floor) ids.push(row.id);
  }
  return ids;
}

const syncNote = (errors: Record<string, string>): string =>
  `kept every row of a world whose sync state cannot be read (${Object.values(errors).join("; ")})`;

// Rows compaction deletes: hook_run rows, rows with no string ts, and rows
// past the cutoff that are not the newest of their (world, ref) by ts (ties to
// the higher id). Scorecards read that newest ts as last_used, so it stays
// whatever its age. Bodies are selected only when a world syncs.
const compactCandidatesSql = (columns: "id" | "id, body"): string => `
SELECT ${columns} FROM log_records WHERE stream = 'usage_events' AND (
  json_extract(body, '$.kind') = 'hook_run'
  OR ts IS NULL
  OR (ts < ?1 AND id NOT IN (
    SELECT id FROM (
      SELECT id, row_number() OVER (PARTITION BY world, json_extract(body, '$.ref') ORDER BY ts DESC, id DESC) AS rank
      FROM log_records
      WHERE stream = 'usage_events' AND ts IS NOT NULL AND json_extract(body, '$.kind') IS NOT 'hook_run'
    ) WHERE rank = 1
  ))
)
ORDER BY id`;

/** Delete rows of `stream` by id, TRIM_CHUNK_ROWS per BEGIN IMMEDIATE. */
function deleteIds(db: Database, stream: Stream, ids: number[]): number {
  const statement = db.query("DELETE FROM log_records WHERE stream = ?2 AND id IN (SELECT value FROM json_each(?1))");
  let total = 0;
  for (let at = 0; at < ids.length; at += TRIM_CHUNK_ROWS) {
    db.run("BEGIN IMMEDIATE");
    try {
      total += statement.run(JSON.stringify(ids.slice(at, at + TRIM_CHUNK_ROWS)), stream).changes;
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
  }
  return total;
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Delete usage events no scorecard can use any more and return how many
 * went. Three classes go: hook_run diagnostics, which have their own stream,
 * rows with no string ts, and events past the retire clock. The newest event
 * per (world, ref) stays whatever its age: `scorecards` reads it as
 * `last_used`, and that is what the retire proposal runs on.
 *
 * Rows of a world with sync on that are not yet exported (id above its
 * `sync_state` exported floor) are kept. When a synced world's sync state
 * cannot be read, all its rows are kept, the rest compact, and then this
 * throws StateWriteError naming the world.
 *
 * A legacy or spill file is imported first, so its rows are compacted too.
 * Deletes commit TRIM_CHUNK_ROWS at a time, so a hook waits on one chunk.
 * Any failure throws StateWriteError starting with the usage log's label.
 * Call this from the worker, inside the worker lock. */
export function compactUsageEvents(cfg: Config, now: Date = new Date()): number {
  const label = STREAMS.usage_events.label(null);
  let deleted: number;
  let syncErrors: Record<string, string> = {};
  try {
    ensureImported({ store: "usage_events", world: null });
    const keepDays = cfg.promotion.retire_after_days + COMPACT_SLACK_DAYS;
    const cutoff = new Date(now.getTime() - keepDays * 86_400_000).toISOString();
    const sync = syncFloors(cfg.worlds.filter(syncOn).map((w) => w.name), "usage_events");
    syncErrors = sync.errors;
    const db = openState();
    // Chosen once, outside the write lock: recomputing the newest per ref in
    // every chunk held the lock for 36 ms a chunk at 60k rows and grew with
    // the table. A candidate stays one: other writers only add rows, so the
    // newest of its (world, ref) can only get newer. replaceStream --force
    // deletes and reinserts the rows under new AUTOINCREMENT ids, so a stale
    // candidate id can only miss a row, never hit a replacement.
    const ids = sync.floors.size === 0
      ? (db.query(compactCandidatesSql("id")).all(cutoff) as { id: number }[]).map((r) => r.id)
      : exportedOrUnsynced(db, compactCandidatesSql("id, body"), [cutoff], sync.floors);
    deleted = deleteIds(db, "usage_events", ids);
  } catch (error) {
    const kept = Object.keys(syncErrors).length > 0 ? `; it also ${syncNote(syncErrors)}` : "";
    throw new StateWriteError(`${label} cannot be compacted (${reasonOf(error)})${kept}`);
  }
  if (Object.keys(syncErrors).length > 0) throw new StateWriteError(`${label} ${syncNote(syncErrors)}; ${deleted} other rows were compacted`);
  return deleted;
}

export interface TrimResult {
  hook_runs: number;
  nudge_fires: number;
  /** Rows deleted per world that has payload samples, 0 included. */
  payload_samples: Record<string, number>;
  /** Synced worlds whose sync state could not be read, with the reason; none of their nudge fires were trimmed. */
  sync_state_errors: Record<string, string>;
}

// Rows past the newest `bound` of one stream (and one world), oldest first.
const trimSql = (perWorld: boolean): string => {
  const where = perWorld ? "stream = ?1 AND world = ?2" : "stream = ?1";
  return `
DELETE FROM log_records WHERE id IN (
  SELECT id FROM log_records WHERE ${where} AND id NOT IN (
    SELECT id FROM log_records WHERE ${where} ORDER BY id DESC LIMIT ?3
  )
  ORDER BY id LIMIT ${TRIM_CHUNK_ROWS}
)`;
};

// Nudge fires past the newest `bound`, with their bodies, read outside any write transaction.
const NUDGE_TRIM_CANDIDATES_SQL = `
SELECT id, body FROM log_records WHERE stream = 'nudge_fires' AND id NOT IN (
  SELECT id FROM log_records WHERE stream = 'nudge_fires' ORDER BY id DESC LIMIT ?1
)
ORDER BY id`;

/** Keep each hook-written stream inside its TRIM_BOUNDS row count. Like any
 * store access (D4), each trim first imports a legacy or spill file waiting at
 * the old path, so its lines are trimmed with the rows. Nudge fires of a
 * world in `syncedWorlds` above its exported floor are kept past the bound
 * until the export catches up; a synced world whose sync state cannot be read
 * keeps all of them and is listed in `sync_state_errors`. Any other failure
 * throws StateWriteError starting with that stream's label. Call this from the
 * worker, inside the worker lock, after compaction. */
export function trimStreams(syncedWorlds: readonly string[] = []): TrimResult {
  let sync: SyncFloors = { floors: new Map(), errors: {} };
  // A later failure must not hide a world kept for an unreadable sync state.
  const fail = (message: string): StateWriteError =>
    new StateWriteError(Object.keys(sync.errors).length > 0 ? `${message}; the trim also ${syncNote(sync.errors)}` : message);
  const trimOne = (stream: "hook_runs" | "nudge_fires" | "payload_samples", world: string | null): number => {
    try {
      ensureImported({ store: stream, world });
      if (stream !== "nudge_fires" || syncedWorlds.length === 0) return deleteInChunks(openState(), trimSql(world !== null), [stream, world, trimBounds()[stream]]);
      sync = syncFloors(syncedWorlds, stream);
      // Chosen in a read, then deleted by id in chunks: filtering every
      // protected row inside the write lock held it near a hook's busy timeout.
      const db = openState();
      return deleteIds(db, stream, exportedOrUnsynced(db, NUDGE_TRIM_CANDIDATES_SQL, [trimBounds()[stream]], sync.floors));
    } catch (error) {
      throw fail(`${STREAMS[stream].label(world)} cannot be trimmed (${reasonOf(error)})`);
    }
  };
  const result: TrimResult = { hook_runs: trimOne("hook_runs", null), nudge_fires: trimOne("nudge_fires", null), payload_samples: {}, sync_state_errors: sync.errors };
  let worlds: string[];
  try {
    // Worlds with rows, and worlds whose payload file still waits to be imported.
    const withRows = (openState().query("SELECT DISTINCT world FROM log_records WHERE stream = 'payload_samples' AND world IS NOT NULL").all() as { world: string }[]).map((r) => r.world);
    worlds = [...new Set([...withRows, ...legacyWorlds("payload_samples")])].sort();
  } catch (error) {
    throw fail(`the payload samples cannot be trimmed (${reasonOf(error)})`);
  }
  for (const world of worlds) result.payload_samples[world] = trimOne("payload_samples", world);
  return result;
}

export function rebuild(world: World, cfg: Config, opts: ScorecardOptions = {}): string {
  const cards = scorecards(world, cfg, opts);
  const path = paths.scorecardsFile(world.name);
  fsx.writeJson(path, cards);
  return path;
}

/** Scorecards exactly as last written to scorecards.json, for display or
 * export only. Never recomputed here: a cached row can go stale from a write
 * no fixed list of source files can watch for (a reflection with no usage,
 * critic or human event; an alias change; a promotion). Every reader that
 * DECIDES from a scorecard (the curriculum planner and run, the review
 * reject path, the ops/server artifacts handler, the CLI) calls
 * `scorecards()` instead, live, every time. */
export function load(world: World, cfg: Config): Scorecard[] {
  const path = paths.scorecardsFile(world.name);
  try {
    const text = fsx.readTextIfPresent(path);
    if (text === null) return [];
    const raw: unknown = JSON.parse(text);
    if (!Array.isArray(raw)) throw new Error("expected a scorecard list");
    return raw.map((item, index) => {
      const card = validateScorecard(item);
      if (card === null) throw new Error(`invalid scorecard at index ${index}`);
      return card;
    });
  } catch (error) {
    throw new StateReadError(`the saved scorecards cannot be read (${reasonOf(error)})`);
  }
}

function parseRateWindow(v: unknown): RateWindow | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const rate = typeof o["rate"] === "number" ? o["rate"] : null;
  return { sessions: Number(o["sessions"] ?? 0), hits: Number(o["hits"] ?? 0), rate };
}

function validateScorecard(item: unknown): Scorecard | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  if (typeof o["ref"] !== "string" || typeof o["type"] !== "string" || typeof o["name"] !== "string") return null;
  const recurrence = Scorecard.shape.recurrence_30d.safeParse(o["recurrence_30d"]);
  if (!recurrence.success) throw new Error("invalid recurrence_30d");
  const delivery = Scorecard.shape.confirmed_delivery_since_revision.safeParse(o["confirmed_delivery_since_revision"]);
  if (!delivery.success) throw new Error("invalid confirmed_delivery_since_revision");
  const split = Scorecard.shape.split_recurrence.safeParse(o["split_recurrence"]);
  if (!split.success) throw new Error("invalid split_recurrence");
  return {
    ref: o["ref"],
    type: o["type"],
    name: o["name"],
    uses_30d: Number(o["uses_30d"] ?? 0),
    // Absent on snapshots taken before injections were split out of uses.
    injected_30d: Number(o["injected_30d"] ?? 0),
    fires_30d: Number(o["fires_30d"] ?? 0),
    helpful: Number(o["helpful"] ?? 0),
    misfired: Number(o["misfired"] ?? 0),
    human_good: Number(o["human_good"] ?? 0),
    human_bad: Number(o["human_bad"] ?? 0),
    recurrence_30d: recurrence.data,
    ...(delivery.data !== undefined && { confirmed_delivery_since_revision: delivery.data }),
    last_used: o["last_used"] ? String(o["last_used"]) : null,
    proposal: (o["proposal"] as Scorecard["proposal"]) ?? "keep",
    reason: o["reason"] ? String(o["reason"]) : "",
    snapshot_at: o["snapshot_at"] ? String(o["snapshot_at"]) : null,
    rate_baseline: parseRateWindow(o["rate_baseline"]),
    rate_since_promotion: parseRateWindow(o["rate_since_promotion"]),
    rate_since_revision: parseRateWindow(o["rate_since_revision"]),
    ...(split.data !== undefined && { split_recurrence: split.data }),
  };
}

function loadLedgerSafe(world: World): Ledger {
  try {
    return loadLedger(ledgerPath(world));
  } catch {
    return { version: 1, entries: {} };
  }
}

function parseTs(ts: unknown): Date | null {
  if (!ts) return null;
  const d = new Date(String(ts));
  return Number.isNaN(d.getTime()) ? null : d;
}

function within(ts: unknown, start: Date, end: Date): boolean {
  const t = parseTs(ts);
  return t !== null && t.getTime() >= start.getTime() && t.getTime() <= end.getTime();
}
