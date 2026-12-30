// Read a Claude Code session transcript (JSONL) and build a compact evidence
// pack for the critic. Pure apart from the git subprocess calls in evidencePack.

import { closeSync, existsSync, fstatSync, openSync, readSync } from "node:fs";
import { redactSecrets, redactSecretsDeep } from "@sil/core/redact";
import { adaptOpenclawRecords, isOpenclawRecord } from "./openclaw.ts";

export { adaptOpenclawRecords, isOpenclawRecord } from "./openclaw.ts";
export { loadRedactionPatterns, redactEvidencePack, redactText, RedactionConfigError, type RedactionPattern } from "./redact.ts";

export interface ToolCall { name: string; summary: string; is_error: boolean }
/** `call` is the 1-based position of this tool use in the session. `is_error`
 * is the tool's flag and `exit_code` the process exit code, kept apart: a
 * nonzero code is not a tool error (grep exits 1 on no match), and 0 from a
 * pipeline says nothing about its earlier stages. null means not recorded. */
export interface BashCall { call: number; command: string; is_error: boolean; exit_code: number | null; tail: string }
/** An assistant text and how many tool calls preceded it, so a claim can be
 * placed before or after the call it is about. */
export interface AssistantText { after_call: number; text: string }
export interface HookStat { runs: number; errors: number; max_ms: number }
export interface EvidencePack {
  session_id: string; cwd: string; prompts: string[]; final_assistant_texts: AssistantText[]; tool_calls: ToolCall[];
  bash: BashCall[]; test_like: BashCall[]; skills_used: string[]; agents_used: Array<{ subagent_type: string; model: string | null }>;
  hooks: Record<string, HookStat>; errors: string[];
  counts: { tool_uses: number; turns: number; user_prompts: number; attachments: number };
  git: { head_at_start: string | null; head_now: string | null; diff_stat: string; diff_excerpt: string; files_changed: string[] };
  /** How many entries each list lost to the caps and the budget, so the
   * critic knows a list is not the whole story. Absent when none were. */
  truncated?: Partial<Record<TruncatedField, number>>;
}
export type TruncatedField =
  | "skills_used" | "agents_used" | "files_changed" | "hooks" | "errors"
  | "prompts" | "final_assistant_texts" | "tool_calls" | "bash" | "test_like";

/** Hard per-field caps. One entry per tool call, so before these a session
 * with hundreds of Agent or Skill uses blew past the budget: the trim loop
 * never touched these lists. */
export const EVIDENCE_LIST_CAPS = { skills_used: 40, agents_used: 40, files_changed: 100, hooks: 30 } as const;
export interface EvidenceOptions { gitHeadAtStart?: string | null; maxChars?: number }

const NOISE_TYPES = new Set(["ai-title", "last-prompt", "queue-operation", "atis-latch"]);

const TEST_LIKE_RE = /pytest|jest|vitest|go test|cargo test|npm test|pnpm test|make test|ruff|eslint|tsc|mypy/;

// Fields tried in order for a tool_use input's human-readable summary.
const SUMMARY_KEYS = ["command", "file_path", "skill", "subagent_type", "pattern", "path"] as const;

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Yield each JSON object line of a transcript, skipping bad lines. Stops
 * reading once maxBytes of the file have been consumed. */
export function* iterRecords(path: string, maxBytes = 50_000_000): Generator<Record<string, unknown>> {
  if (!existsSync(path)) return;
  let text: string;
  try {
    text = readHead(path, maxBytes);
  } catch {
    return;
  }
  yield* recordsFromText(text, maxBytes, () => undefined);
}

/** At most the first maxBytes of the file as UTF-8. recordsFromText never
 * looks past maxBytes, so this returns the same records as a whole-file read
 * without loading a huge transcript. The read itself is capped, so a file that
 * grows after the stat still cannot push past the ceiling. */
function readHead(path: string, maxBytes: number): string {
  const fd = openSync(path, "r");
  try {
    const buf = Buffer.alloc(Math.max(0, Math.min(fstatSync(fd).size, maxBytes)));
    let filled = 0;
    while (filled < buf.length) {
      const n = readSync(fd, buf, filled, buf.length - filled, filled);
      if (n === 0) break;
      filled += n;
    }
    return buf.toString("utf8", 0, filled);
  } finally {
    closeSync(fd);
  }
}

/** The JSON object lines of `text` within maxBytes. A line that is not a JSON
 * object is reported to `onBad` and skipped. */
function* recordsFromText(text: string, maxBytes: number, onBad: () => void): Generator<Record<string, unknown>> {
  let readBytes = 0;
  for (const rawLine of text.split("\n")) {
    readBytes += Buffer.byteLength(rawLine, "utf8") + 1;
    if (readBytes > maxBytes) break;
    const line = rawLine.trim();
    if (!line) continue;
    let rec: unknown;
    try {
      rec = JSON.parse(line);
    } catch {
      onBad();
      continue;
    }
    const obj = asRecord(rec);
    if (obj) yield obj;
    else onBad();
  }
}

/** What a strict transcript read found: the records, or why there are none. */
export type TranscriptRead = { ok: true; records: Record<string, unknown>[] } | { ok: false; reason: string };

/** The transcript at `path` read once, strictly, for a value shown to someone
 * (the queue's transcript preview). The reason comes from that same read:
 * missing is "transcript not persisted"; a read that fails names its error
 * code; lines that are not JSON records make it "malformed", never a shorter
 * transcript. Records are returned in Claude Code shape, bounded by maxBytes
 * like iterRecords. Never the path or any line's content in a reason. The
 * critic keeps the tolerant iterEvidenceRecords. */
export function readEvidenceRecordsStrict(path: string, maxBytes = 50_000_000): TranscriptRead {
  let text: string;
  try {
    text = readHead(path, maxBytes);
  } catch (err) {
    const code = err && typeof err === "object" ? (err as NodeJS.ErrnoException).code : undefined;
    if (code === "ENOENT") return { ok: false, reason: "transcript not persisted" };
    return { ok: false, reason: `transcript unreadable: ${typeof code === "string" ? code : "unknown error"}` };
  }
  let bad = 0;
  const records = [...recordsFromText(text, maxBytes, () => (bad += 1))];
  if (bad > 0) return { ok: false, reason: `transcript malformed: ${bad} ${bad === 1 ? "line is" : "lines are"} not a JSON record` };
  const first = records[0];
  return { ok: true, records: first !== undefined && isOpenclawRecord(first) ? [...adaptOpenclawRecords(records)] : records };
}

/** A transcript file, or records already read from a host's own store. */
export type TranscriptSource = string | readonly Record<string, unknown>[];

/** Records in Claude Code shape, whatever the host wrote. An OpenClaw
 * transcript is detected from its first record and translated on the fly. */
export function* iterEvidenceRecords(source: TranscriptSource, maxBytes = 50_000_000): Generator<Record<string, unknown>> {
  const raw = typeof source === "string" ? iterRecords(source, maxBytes) : source[Symbol.iterator]();
  const first = raw.next();
  if (first.done) return;
  if (isOpenclawRecord(first.value)) {
    yield* adaptOpenclawRecords(prepend(first.value, raw));
    return;
  }
  yield* prepend(first.value, raw);
}

function* prepend<T>(head: T, rest: Iterator<T>): Generator<T> {
  yield head;
  for (let step = rest.next(); !step.done; step = rest.next()) yield step.value;
}

export function countToolUses(source: TranscriptSource): number {
  let count = 0;
  for (const rec of iterEvidenceRecords(source)) {
    if (rec["type"] !== "assistant") continue;
    for (const block of contentBlocks(rec)) {
      const b = asRecord(block);
      if (b && b["type"] === "tool_use") count++;
    }
  }
  return count;
}

function contentBlocks(rec: Record<string, unknown>): unknown[] {
  const message = asRecord(rec["message"]) ?? {};
  return asArray(message["content"]);
}

function recordText(rec: Record<string, unknown>): string {
  const message = asRecord(rec["message"]) ?? {};
  const content = message["content"];
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts = content
      .map((b) => asRecord(b))
      .filter((b): b is Record<string, unknown> => b !== null && b["type"] === "text")
      .map((b) => String(b["text"] ?? ""));
    return parts.join("\n");
  }
  return "";
}

function stringifyToolResultContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const b of content) {
      const obj = asRecord(b);
      if (obj && obj["type"] === "text") parts.push(String(obj["text"] ?? ""));
      else if (typeof b === "string") parts.push(b);
    }
    return parts.join("\n");
  }
  if (content === null || content === undefined) return "";
  return String(content);
}

function toolSummary(inp: Record<string, unknown>): string {
  for (const key of SUMMARY_KEYS) {
    const val = inp[key];
    if (val) return String(val);
  }
  return Object.keys(inp).length > 0 ? JSON.stringify(inp).slice(0, 160) : "";
}

interface ToolUseEntry { id: string | null; name: string; summary: string }
interface ToolResult { is_error: boolean; exit_code: number | null; content: string }

function recordHook(rec: Record<string, unknown>, hooks: Record<string, HookStat>): void {
  const att = asRecord(rec["attachment"]);
  if (!att || !att["hookName"]) return;
  const name = String(att["hookName"]);
  const h = (hooks[name] ??= { runs: 0, errors: 0, max_ms: 0 });
  h.runs += 1;
  if (String(att["exitCode"] ?? "0") !== "0") h.errors += 1;
  const ms = Number.parseInt(String(att["durationMs"] ?? "0"), 10);
  h.max_ms = Math.max(h.max_ms, Number.isFinite(ms) ? ms : 0);
}

function recordUser(
  rec: Record<string, unknown>,
  prompts: string[],
  counts: EvidencePack["counts"],
  toolResultById: Map<string, ToolResult>,
  errors: string[],
): void {
  const message = asRecord(rec["message"]) ?? {};
  const content = message["content"];
  const blocks = asArray(content);
  const hasText = typeof content === "string" || blocks.some((b) => {
    const obj = asRecord(b);
    return obj !== null && obj["type"] === "text";
  });
  for (const b of blocks) {
    const obj = asRecord(b);
    if (!obj || obj["type"] !== "tool_result") continue;
    const toolUseId = obj["tool_use_id"];
    const isError = Boolean(obj["is_error"]);
    const exitCode = Number.isInteger(obj["exit_code"]) ? (obj["exit_code"] as number) : null;
    const contentText = stringifyToolResultContent(obj["content"]);
    if (toolUseId) toolResultById.set(String(toolUseId), { is_error: isError, exit_code: exitCode, content: contentText });
    if (isError) errors.push(contentText.slice(0, 300));
  }
  if (hasText) {
    const text = recordText(rec).trim();
    if (text && !text.startsWith("<")) {
      counts.user_prompts += 1;
      prompts.push(text.slice(0, 400));
    }
  }
}

export function evidencePack(transcript: TranscriptSource, cwd: string, opts: EvidenceOptions = {}): EvidencePack {
  const maxChars = opts.maxChars ?? 24_000;
  const gitHeadAtStart = opts.gitHeadAtStart ?? null;

  let sessionId: string | null = null;
  const prompts: string[] = [];
  const finalAssistantTexts: AssistantText[] = [];
  const toolUseEntries: ToolUseEntry[] = [];
  const toolResultById = new Map<string, ToolResult>();
  const skillsUsed: string[] = [];
  const agentsUsed: Array<{ subagent_type: string; model: string | null }> = [];
  const hooks: Record<string, HookStat> = {};
  const errors: string[] = [];
  const counts = { tool_uses: 0, turns: 0, user_prompts: 0, attachments: 0 };

  for (const raw of iterEvidenceRecords(transcript)) {
    // Blank credentials before any field is cut to length below: a cut through
    // a token leaves a prefix the shape matchers in providers.chat no longer
    // recognise, and that prefix would reach the model.
    const rec = redactSecretsDeep(raw);
    const rtype = rec["type"];
    if (typeof rtype === "string" && NOISE_TYPES.has(rtype)) continue;
    if (sessionId === null && rec["sessionId"]) sessionId = String(rec["sessionId"]);

    if (rtype === "attachment") {
      counts.attachments += 1;
      recordHook(rec, hooks);
      continue;
    }

    if (rtype === "user") {
      recordUser(rec, prompts, counts, toolResultById, errors);
      continue;
    }

    if (rtype === "assistant") {
      counts.turns += 1;
      const text = recordText(rec);
      if (text && text.trim()) finalAssistantTexts.push({ after_call: counts.tool_uses, text: text.trim().slice(0, 800) });
      for (const block of contentBlocks(rec)) {
        const b = asRecord(block);
        if (!b || b["type"] !== "tool_use") continue;
        counts.tool_uses += 1;
        const name = String(b["name"] ?? "");
        const inp = asRecord(b["input"]) ?? {};
        const summary = toolSummary(inp);
        toolUseEntries.push({ id: b["id"] != null ? String(b["id"]) : null, name, summary: summary.slice(0, 160) });
        if (name === "Skill" && inp["skill"]) skillsUsed.push(String(inp["skill"]));
        else if (name === "Agent") {
          agentsUsed.push({
            subagent_type: inp["subagent_type"] != null ? String(inp["subagent_type"]) : "",
            model: inp["model"] != null ? String(inp["model"]) : null,
          });
        }
      }
      continue;
    }
    // any other type is ignored, not noise but not evidence either
  }

  const toolCallsFull: ToolCall[] = [];
  const bashFull: BashCall[] = [];
  for (const [i, t] of toolUseEntries.entries()) {
    const res = (t.id !== null ? toolResultById.get(t.id) : undefined) ?? { is_error: false, exit_code: null, content: "" };
    toolCallsFull.push({ name: t.name, summary: t.summary, is_error: res.is_error });
    if (t.name === "Bash") {
      const tail = res.content.slice(-300);
      bashFull.push({ call: i + 1, command: t.summary, is_error: res.is_error, exit_code: res.exit_code, tail });
    }
  }

  const toolCalls = toolCallsFull.length > 80 ? [...toolCallsFull.slice(0, 20), ...toolCallsFull.slice(-60)] : toolCallsFull;

  // Most recent bash calls are the ones closest to the session's final state.
  const bash = bashFull.slice(-30);
  const testLike = bash.filter((b) => TEST_LIKE_RE.test(b.command || ""));

  const pack: EvidencePack = {
    session_id: sessionId ?? "",
    cwd: String(cwd),
    prompts: prompts.slice(0, 12),
    final_assistant_texts: finalAssistantTexts.slice(-3),
    tool_calls: toolCalls,
    bash,
    test_like: testLike,
    skills_used: skillsUsed,
    agents_used: agentsUsed,
    hooks,
    errors: errors.slice(0, 15),
    counts,
    git: gitInfo(cwd, gitHeadAtStart),
  };
  return enforceBudget(pack, maxChars);
}

function git(cwd: string, args: string[], timeoutMs = 5000): string | null {
  try {
    const r = Bun.spawnSync(["git", ...args], { cwd, timeout: timeoutMs, stdout: "pipe", stderr: "pipe" });
    return r.success ? r.stdout.toString("utf8") : null;
  } catch {
    return null;
  }
}

function gitInfo(cwd: string, headAtStart: string | null): EvidencePack["git"] {
  const info: EvidencePack["git"] = {
    head_at_start: headAtStart,
    head_now: null,
    diff_stat: "",
    diff_excerpt: "",
    files_changed: [],
  };
  if (git(cwd, ["rev-parse", "--show-toplevel"]) === null) return info;
  const headNow = git(cwd, ["rev-parse", "HEAD"]);
  info.head_now = headNow ? headNow.trim() : null;

  const diffs: string[] = [];
  const stats: string[] = [];
  const names = new Set<string>();
  if (headAtStart) {
    diffs.push(git(cwd, ["diff", `${headAtStart}..HEAD`]) ?? "");
    stats.push(git(cwd, ["diff", "--stat", `${headAtStart}..HEAD`]) ?? "");
    for (const line of (git(cwd, ["diff", "--name-only", `${headAtStart}..HEAD`]) ?? "").split("\n")) {
      if (line.trim()) names.add(line.trim());
    }
  }
  diffs.push(git(cwd, ["diff"]) ?? "");
  stats.push(git(cwd, ["diff", "--stat"]) ?? "");
  for (const line of (git(cwd, ["diff", "--name-only"]) ?? "").split("\n")) {
    if (line.trim()) names.add(line.trim());
  }

  info.diff_excerpt = redactSecrets(diffs.filter((d) => d).join("\n")).slice(0, 6000);
  info.diff_stat = stats.filter((s) => s).join("\n").trim();
  info.files_changed = [...names].sort();
  return info;
}

function noteDropped(pack: EvidencePack, field: TruncatedField, n: number): void {
  if (n <= 0) return;
  pack.truncated = { ...pack.truncated, [field]: (pack.truncated?.[field] ?? 0) + n };
}

function capLists(pack: EvidencePack): void {
  const caps = EVIDENCE_LIST_CAPS;
  if (pack.skills_used.length > caps.skills_used) {
    noteDropped(pack, "skills_used", pack.skills_used.length - caps.skills_used);
    pack.skills_used = pack.skills_used.slice(0, caps.skills_used);
  }
  if (pack.agents_used.length > caps.agents_used) {
    noteDropped(pack, "agents_used", pack.agents_used.length - caps.agents_used);
    pack.agents_used = pack.agents_used.slice(0, caps.agents_used);
  }
  if (pack.git.files_changed.length > caps.files_changed) {
    noteDropped(pack, "files_changed", pack.git.files_changed.length - caps.files_changed);
    pack.git.files_changed = pack.git.files_changed.slice(0, caps.files_changed);
  }
  const hooks = Object.entries(pack.hooks);
  if (hooks.length > caps.hooks) {
    // The busiest hooks say the most about the session.
    hooks.sort((a, b) => b[1].runs - a[1].runs);
    noteDropped(pack, "hooks", hooks.length - caps.hooks);
    pack.hooks = Object.fromEntries(hooks.slice(0, caps.hooks));
  }
}

interface ListSlot {
  field: TruncatedField;
  get: () => unknown[];
  set: (v: unknown[]) => void;
  /** Keep the newest entries rather than the oldest. */
  tail: boolean;
}

function listSlots(pack: EvidencePack): ListSlot[] {
  return [
    { field: "agents_used", get: () => pack.agents_used, set: (v) => (pack.agents_used = v as EvidencePack["agents_used"]), tail: false },
    { field: "skills_used", get: () => pack.skills_used, set: (v) => (pack.skills_used = v as string[]), tail: false },
    { field: "files_changed", get: () => pack.git.files_changed, set: (v) => (pack.git.files_changed = v as string[]), tail: false },
    {
      field: "hooks",
      get: () => Object.entries(pack.hooks),
      set: (v) => (pack.hooks = Object.fromEntries(v as Array<[string, HookStat]>)),
      tail: false,
    },
    { field: "errors", get: () => pack.errors, set: (v) => (pack.errors = v as string[]), tail: false },
    { field: "prompts", get: () => pack.prompts, set: (v) => (pack.prompts = v as string[]), tail: false },
    { field: "final_assistant_texts", get: () => pack.final_assistant_texts, set: (v) => (pack.final_assistant_texts = v as AssistantText[]), tail: true },
    { field: "test_like", get: () => pack.test_like, set: (v) => (pack.test_like = v as BashCall[]), tail: true },
    { field: "bash", get: () => pack.bash, set: (v) => (pack.bash = v as BashCall[]), tail: true },
    { field: "tool_calls", get: () => pack.tool_calls, set: (v) => (pack.tool_calls = v as ToolCall[]), tail: true },
  ];
}

function enforceBudget(pack: EvidencePack, maxChars: number): EvidencePack {
  const size = () => JSON.stringify(pack).length;

  capLists(pack);
  if (size() <= maxChars) return pack;

  let excerpt = pack.git.diff_excerpt;
  while (excerpt && size() > maxChars) {
    excerpt = excerpt.slice(0, Math.floor(excerpt.length / 2));
    pack.git.diff_excerpt = excerpt;
  }

  while (pack.tool_calls.length > 20 && size() > maxChars) {
    pack.tool_calls.splice(20, 1);
  }

  while (size() > maxChars && pack.bash.length > 0) {
    const longest = pack.bash.reduce((a, b) => (b.tail.length > a.tail.length ? b : a));
    if (longest.tail.length <= 20) break;
    longest.tail = longest.tail.slice(0, Math.floor(longest.tail.length / 2));
  }

  // Hard bound. Whatever is still over loses entries from its biggest list,
  // half at a time, each drop counted in `truncated`.
  const slots = listSlots(pack);
  while (size() > maxChars) {
    let best: ListSlot | null = null;
    let bestChars = 0;
    for (const slot of slots) {
      const list = slot.get();
      if (list.length === 0) continue;
      const chars = JSON.stringify(list).length;
      if (chars > bestChars) {
        best = slot;
        bestChars = chars;
      }
    }
    if (best === null) break;
    const list = best.get();
    const keep = Math.floor(list.length / 2);
    noteDropped(pack, best.field, list.length - keep);
    best.set(best.tail ? list.slice(list.length - keep) : list.slice(0, keep));
  }
  if (size() > maxChars) {
    pack.git.diff_stat = "";
    pack.git.diff_excerpt = "";
  }

  const final = size();
  if (final > maxChars) {
    throw new Error(`evidence pack is ${final} chars with every list emptied, over the budget of ${maxChars}`);
  }
  return pack;
}
