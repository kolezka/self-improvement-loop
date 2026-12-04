// Per-event handlers plus the usage event writes. Ported from sil/hook.py's
// _dispatch_nudge, _handle_*, HANDLERS, and sil/usage.py's append_event /
// artifact_ref (folded in here: only handlers need them).

import { statSync } from "node:fs";
import * as paths from "@sil/core/paths";
import { atomicWrite } from "@sil/core/fsx";
import { sessionStartStatusLine } from "@sil/core/hook-snapshot";
import { lessonsDeliverable } from "@sil/core/lessons";
import { sampleRecord } from "@sil/core/samples";
import type { HookEvent } from "@sil/core/consts";
import { claimMarker, dispatch, loadNudgesDetailed, writeBreadcrumb } from "@sil/nudges";
import { hookWrite } from "@sil/statedb/hook";
import { log, nowIso } from "./log.ts";
import { snapshotPresent as hookSnapshotWasRead } from "./snapshot.ts";
import type { HookSnapshot, HookWorld } from "./snapshot.ts";
import { gitHead } from "./worlds.ts";
import { formatLesson, pendingLessons, rulesBlock, rulesImportedByClaudeMd } from "./lessons.ts";
import { maybeKickWorker } from "./kick.ts";
import { hasTranscript, keepHarnessTranscript, markQueueEnded, sessionLock, upsertStopQueue } from "./queue.ts";
import { scanTranscript } from "./scan.ts";
import { ingestSpool, ORPHAN_SPOOL_OLDER_THAN_MS, ORPHAN_SPOOL_SWEEP_LIMIT, sweepOrphanSpools } from "./spool-ingest.ts";
import { appendHookRun, appendUsageEvent } from "./usage-log.ts";

// --- usage event log ------------------------------------------------------

export function artifactRef(kind: string, name: string): string {
  return `${kind}:${name}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// --- payload samples ------------------------------------------------------

// The record shape lives in @sil/core/samples, shared with `sil import
// payloads`. Samples go to loop state rows, and to the per-world file's spill
// dir only when the database is not available. Re-exported here so
// importers of the old names keep working.
export { SAMPLED_INPUT_KEYS, SAMPLE_VALUE_MAX_CHARS, redactCredentials } from "@sil/core/samples";

// One hook.log line per process when a sample is lost, not one per hook.
let sampleFailureLogged = false;

function reportSampleLost(worldName: string, detail: string): void {
  if (sampleFailureLogged) return;
  sampleFailureLogged = true;
  log(`usage.record_payload_sample failed for world ${worldName}: ${detail}`);
}

/** One line per PreToolUse call, allowlisted keys only, string values truncated. Never throws.
 *
 * The curriculum router proves a drafted gate by running it over recorded
 * payloads. With only the synthetic fixtures to test against, a gate on a real
 * command (`--no-verify`, `pkill`) can never match, and every hook it proposed
 * was downgraded to a rule. */
export function recordPayloadSample(payload: Record<string, unknown>, worldName: string): void {
  try {
    const record = sampleRecord(payload, nowIso());
    if (!record) return;
    if (hookWrite("payload_samples", [{ ...record }], worldName) === "lost") reportSampleLost(worldName, "record lost, see the loop state lines above");
  } catch (e) {
    reportSampleLost(worldName, (e as Error).message);
  }
}

// The tag the curriculum writes after a promoted rule line, e.g.
// `<!--rule:evidence-level-overclaim-->`.
const RULE_TAG_RE = /<!--\s*rule:([A-Za-z0-9._-]+)\s*-->/g;

/** One usage event per rule the injected block carried, tagged
 * `detail.via: "injection"`.
 *
 * The scorecard reads it as injected_30d, not as a use: a rule in the context
 * is served, which says nothing about whether it helped. Only fires, critic
 * verdicts and human votes keep a rule off the retire list.
 *
 * Claimed once per session because SessionStart runs again on resume and on
 * compact, and the same rule in one session is still one use. Untagged
 * lines are hand-written notes, not artifacts, so they are skipped. */
function recordRuleUses(rulesText: string, worldName: string, sessionId: string): void {
  const sessionDir = paths.sessionDir(sessionId);
  for (const match of new Set([...rulesText.matchAll(RULE_TAG_RE)].map((m) => m[1] ?? ""))) {
    if (!match || !claimMarker(sessionDir, `rule-use-${match}`)) continue;
    appendUsageEvent({
      ts: nowIso(),
      session_id: sessionId,
      world: worldName,
      kind: "rule",
      ref: artifactRef("rule", match),
      // An injection, not a use: the scorecard counts it as injected_30d.
      detail: { via: "injection" },
    });
  }
}

// --- nudge dispatch ---------------------------------------------------

function isDir(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// One hook.log line per process when a fire record is lost. Never throws:
// the nudges sink calls this from inside dispatch.
let fireFailureLogged = false;

// The fires log is a global stream, so the world has to travel inside each
// record: without it every world's scorecards count every other world's fires.
function writeFire(world: string, record: Record<string, unknown>): void {
  try {
    if (hookWrite("nudge_fires", [{ world, ...record }]) !== "lost" || fireFailureLogged) return;
    fireFailureLogged = true;
    log("nudges.fire failed: record lost, see the loop state lines above");
  } catch (e) {
    if (fireFailureLogged) return;
    fireFailureLogged = true;
    log(`nudges.fire failed: ${(e as Error).message}`);
  }
}

function dispatchNudge(payload: Record<string, unknown>, world: HookWorld, sessionId: string): string {
  const event = typeof payload["hook_event_name"] === "string" ? payload["hook_event_name"] : "";
  const sdir = paths.sessionDir(sessionId);
  const worldDir = world.nudges_dir;
  const dirs = typeof worldDir === "string" && worldDir.trim() ? [worldDir] : [];
  dirs.push(paths.builtinNudgesDir());

  // Breadcrumbs and fires go to the same log, so both are stamped with the world.
  const fire = (record: Record<string, unknown>): void => writeFire(world.name, record);
  if (!dirs.some(isDir)) {
    writeBreadcrumb(fire, sdir, "nudge_dir_missing", sessionId, event);
  }
  const { nudges, rejected } = loadNudgesDetailed(dirs);
  // One breadcrumb per rejected file per session, not per (kind, event):
  // a hand-placed nudge that lint refuses is never evaluated, and silence
  // about it is how a nudge appears to be installed but never fires.
  for (const r of rejected) {
    writeBreadcrumb(
      fire,
      sdir,
      "nudge_invalid",
      sessionId,
      event,
      { file: r.file, problems: r.problems.slice(0, 3) },
      `nudge_invalid-${r.file}`,
    );
  }
  return dispatch(payload, nudges, { sessionDir: sdir, fire }) ?? "";
}

// --- per-event handlers ------------------------------------------------

function sessionIdOf(payload: Record<string, unknown>): string {
  return typeof payload["session_id"] === "string" && payload["session_id"] ? payload["session_id"] : "unknown";
}

function cwdOf(payload: Record<string, unknown>): string {
  return typeof payload["cwd"] === "string" && payload["cwd"] ? payload["cwd"] : process.cwd();
}

function writeStartJson(sessionId: string, obj: unknown): void {
  atomicWrite(`${paths.sessionDir(sessionId)}/start.json`, `${JSON.stringify(obj, null, 2)}\n`);
}

function handleSessionStart(payload: Record<string, unknown>, world: HookWorld, snapshot: HookSnapshot): string {
  const sessionId = sessionIdOf(payload);
  const cwd = cwdOf(payload);
  const worldName = world.name || "default";
  const parts: string[] = [];

  const rulesText = rulesBlock(world);
  // The import is the delivery: when the effective CLAUDE.md already named the
  // rules file, Claude Code loaded it before this hook ran. Injecting again
  // would put the same bytes in context twice. A stale or missing import falls
  // back to injection, so a broken link is loud in cost but never silent in
  // loss. DeepSeek Harness does not expand `@` imports, so there the import
  // delivers nothing and the hook must inject.
  const importsExpand = process.env["CLAUDE_HARNESS"] !== "dsh";
  const rulesImported =
    importsExpand && rulesText !== "" && world.rules_file ? rulesImportedByClaudeMd(world.rules_file) : false;
  if (rulesText && !rulesImported) parts.push(`Promoted rules for world ${worldName}:\n${rulesText}`);

  // Off is checked before pendingLessons so an undelivered lesson is not
  // counted as delivered either.
  const lessons = lessonsDeliverable(world) ? pendingLessons(worldName, sessionId, cwd, 3) : [];
  if (lessons.length > 0) parts.push(lessons.map(formatLesson).join("\n"));

  // "Present" means the file was actually read, not merely existsSync-true:
  // an existing file this process cannot read must read the same as "never
  // init'ed", matching apps/hook-module's state.snapshotPresent (set from
  // whether its own read succeeded), not maybeKickWorker's cheaper
  // existsSync-only gate below.
  parts.push(sessionStartStatusLine(hookSnapshotWasRead(), snapshot.plugin_root || null, process.env["CLAUDE_HARNESS"] ?? null));

  const nudgeText = dispatchNudge(payload, world, sessionId);
  if (nudgeText) parts.push(nudgeText);

  // Both are bookkeeping, and both can fail on their own (an unwritable
  // session dir, a spawn that will not start). The injection text is already
  // built at this point: neither failure may take it down, and the first
  // must not skip the second.
  try {
    if (rulesText) recordRuleUses(rulesText, worldName, sessionId);
  } catch (e) {
    log(`SessionStart could not record rule uses: ${(e as Error).message}`);
  }
  try {
    writeStartJson(sessionId, { ts: nowIso(), cwd: String(cwd), world: worldName, git_head: gitHead(cwd) });
  } catch (e) {
    log(`SessionStart could not write start.json: ${(e as Error).message}`);
  }
  try {
    maybeKickWorker(snapshot);
  } catch (e) {
    log(`SessionStart could not kick the worker: ${(e as Error).message}`);
  }

  return parts.filter((p) => p).join("\n\n");
}

function handleUserPromptSubmit(payload: Record<string, unknown>, world: HookWorld): string {
  const sessionId = sessionIdOf(payload);
  const cwd = cwdOf(payload);
  const worldName = world.name || "default";
  const parts: string[] = [];

  const lessons = lessonsDeliverable(world) ? pendingLessons(worldName, sessionId, cwd, 2, true) : [];
  if (lessons.length > 0) parts.push(lessons.map(formatLesson).join("\n"));

  const nudgeText = dispatchNudge(payload, world, sessionId);
  if (nudgeText) parts.push(nudgeText);

  return parts.filter((p) => p).join("\n\n");
}

function handlePreToolUse(payload: Record<string, unknown>, world: HookWorld): string {
  recordPayloadSample(payload, world.name || "default");
  return dispatchNudge(payload, world, sessionIdOf(payload));
}

function handlePostToolUse(payload: Record<string, unknown>, world: HookWorld): string {
  const sessionId = sessionIdOf(payload);
  const worldName = world.name || "default";
  const toolName = payload["tool_name"];
  const toolInputRaw = payload["tool_input"];
  const toolInput = isRecord(toolInputRaw) ? toolInputRaw : {};

  if (toolName === "Skill") {
    // No "args": it is free text and can carry secrets. The ref already
    // names the skill; that is what usage counting needs.
    appendUsageEvent({
      ts: nowIso(),
      session_id: sessionId,
      world: worldName,
      kind: "skill",
      ref: artifactRef("skill", String(toolInput["skill"] ?? "")),
      detail: {},
    });
  } else if (toolName === "Agent") {
    // No "description" for the same reason Skill drops "args": it is free
    // text the model wrote and can carry anything it was reasoning about.
    // The ref names the agent and detail names the model; that is what
    // usage counting needs.
    appendUsageEvent({
      ts: nowIso(),
      session_id: sessionId,
      world: worldName,
      kind: "agent",
      ref: artifactRef("agent", String(toolInput["subagent_type"] ?? "")),
      detail: { model: toolInput["model"] ?? null },
    });
  }

  return dispatchNudge(payload, world, sessionId);
}

function handleStop(payload: Record<string, unknown>, world: HookWorld): string {
  const sessionId = sessionIdOf(payload);
  const worldName = world.name || "default";
  // Stop is not in nudge.EVENTS: hook.ts never delivers additionalContext on
  // it (not in OUTPUT_EVENTS), so a nudge dispatch here would claim its
  // once-per marker and log a fire for a delivery that never happens.
  if (payload["stop_hook_active"] !== true) {
    sessionLock(sessionId, () => {
      // The module (SessionStart/UserPromptSubmit/PreToolUse/PostToolUse, when
      // loaded) cannot append to files in its sandbox, so it buffers writes to
      // a spool and this command hook applies them. Must run before the
      // transcript-missing check: a session with no transcript still needs its
      // spool ingested, or the buffered writes leak until the next Stop.
      ingestSpool(sessionId);
      if (!hasTranscript(payload, sessionId)) {
        log(`Stop not queued for ${sessionId}: transcript not on disk (session not persisted)`);
        return;
      }
      const kept = keepHarnessTranscript(payload, sessionId);
      upsertStopQueue(kept, worldName, sessionId);
      scanTranscript(kept, sessionId, (kind, ref, detail) => {
        const event = { ts: nowIso(), session_id: sessionId, world: worldName, kind, ref, detail };
        if (kind === "hook_run") appendHookRun(event);
        else appendUsageEvent(event);
      });
    });
  }
  // Outside this session's own lock and unconditional on stop_hook_active:
  // a session whose last Stop hits the stop_hook_active guard above never
  // gets another Stop, so this is the only remaining chance to reclaim it.
  sweepOrphanSpools({ olderThanMs: ORPHAN_SPOOL_OLDER_THAN_MS, limit: ORPHAN_SPOOL_SWEEP_LIMIT });
  return "";
}

function truthy(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function handleSubagentStop(payload: Record<string, unknown>, world: HookWorld): string {
  const sessionId = sessionIdOf(payload);
  const worldName = world.name || "default";
  const agentType = truthy(payload["agent_type"]) ?? truthy(payload["subagent_type"]) ?? truthy(payload["agentType"]) ?? "unknown";

  // Allowlisted to subagent_type only: the full payload carries the
  // subagent's prompt, result, last assistant message and transcript path,
  // none of which belong in a usage log.
  appendUsageEvent({
    ts: nowIso(),
    session_id: sessionId,
    world: worldName,
    kind: "agent_stop",
    ref: artifactRef("agent", agentType),
    detail: { subagent_type: agentType },
  });
  // SubagentStop is not in nudge.EVENTS either; see handleStop.
  return "";
}

// How long SessionEnd waits for the session lock. The hook deadline is 5 s.
const SESSION_END_LOCK_MS = 4000;

function handleSessionEnd(payload: Record<string, unknown>, world: HookWorld): string {
  const sessionId = sessionIdOf(payload);
  const worldName = world.name || "default";
  // Under the same lock as Stop. Both read the queue entry, change it and write
  // it back, so an unlocked SessionEnd that starts before a running Stop writes
  // its stale copy back on top and loses the stop it never saw.
  //
  // It waits longer than the 2 s a Stop waits. A Stop holds the lock across a
  // transcript scan of up to 20 MB, nothing reads SessionEnd's output, and the
  // hook deadline is 5 s. Giving up here would drop `ended`, and then the worker
  // waits out `idle_minutes` on a session that is already over.
  sessionLock(
    sessionId,
    () => {
      // Same reasoning as handleStop: ingest the spool before the
      // transcript-missing check, since that check can return early.
      ingestSpool(sessionId);
      if (!hasTranscript(payload, sessionId)) {
        log(`SessionEnd not queued for ${sessionId}: transcript not on disk (session not persisted)`);
        return;
      }
      markQueueEnded(keepHarnessTranscript(payload, sessionId), worldName, sessionId);
    },
    SESSION_END_LOCK_MS,
  );
  // Outside this session's own lock; see handleStop for why the sweep runs
  // unconditionally.
  sweepOrphanSpools({ olderThanMs: ORPHAN_SPOOL_OLDER_THAN_MS, limit: ORPHAN_SPOOL_SWEEP_LIMIT });
  return "";
}

export type Handler = (payload: Record<string, unknown>, world: HookWorld, snapshot: HookSnapshot) => string;

export const HANDLERS: Partial<Record<HookEvent, Handler>> = {
  SessionStart: handleSessionStart,
  UserPromptSubmit: handleUserPromptSubmit,
  PreToolUse: handlePreToolUse,
  PostToolUse: handlePostToolUse,
  Stop: handleStop,
  SubagentStop: handleSubagentStop,
  SessionEnd: handleSessionEnd,
};

/** HANDLERS keyed by an arbitrary event string, for main.ts's lookup: the
 * event name comes from the payload, not from HookEvent's closed set, so a
 * payload naming "toString" or "constructor" would otherwise pull a function
 * off Object.prototype and call it as a handler. */
export function getHandler(event: string): Handler | undefined {
  if (!Object.hasOwn(HANDLERS, event)) return undefined;
  return (HANDLERS as Record<string, Handler | undefined>)[event];
}
