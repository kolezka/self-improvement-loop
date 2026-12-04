// The one critic implementation: one model call per session, reporter not
// fixer. Builds a reflection from the transcript evidence pack, never debugs
// or fixes anything itself.

import { accessSync, constants, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  fsx,
  isSlug,
  loadLlm,
  ledgerPath,
  paths,
  servedType,
  modelFor,
  SECTIONS,
  StateReadError,
  targetRoot,
  type Config,
  type LlmConfig,
  type QueueEntry,
  type World,
} from "@sil/core";
import { gitRepositoryRoot } from "@sil/core/repo-root";
import type { ChatFn, ChatMessage } from "@sil/providers";
import { chat as defaultChat } from "@sil/providers";
import { appendRecord } from "@sil/statedb";
import { listReflectionHeads, loadLedger, patternCounts, putLesson, writeReflection } from "@sil/store";
import { evidencePack, loadRedactionPatterns, redactEvidencePack, type EvidencePack, type RedactionPattern } from "@sil/transcript";

export interface CriticAnswer {
  record: boolean; pattern: string | null; mechanism: string | null; what_worked: string; what_failed: string; lesson: string; verification: string;
  not_verified: string[]; lesson_short: string | null; confidence: number; artifacts_used: string[]; artifacts_helpful: string[];
  artifacts_misfired: Array<{ ref: string; reason: string }>; rules_relevant: string[]; reason?: string;
}
export interface ReflectResult { recorded: boolean; reflection_id: string | null; pattern: string | null; path: string | null; reason: string }
export interface BuildOptions { world: World; existingPatterns: Record<string, number>; installedArtifacts: string[]; recentTitles: string[] }
export interface ReflectOptions { cfg: Config; world: World; llm?: LlmConfig; chat?: ChatFn }

// A closed pattern is a category, not a mechanism: it absorbed every claim
// failure it was shown, so the rule written for it grew to the cap and could
// not name any single check. The critic must now name the mechanism for one of
// these, and that name becomes the pattern. Weaker mechanisms are refused
// because they recreate the category under a new slug.
export const CLOSED_PATTERNS: ReadonlySet<string> = new Set(["evidence-level-overclaim"]);

/** The closed set for one world: the built-in set plus the world's own
 * `closed_patterns`. Per world, so closing a catch-all in one world leaves
 * another world's critic free to return that slug. */
export function closedPatterns(world: Pick<World, "closed_patterns"> | null | undefined): ReadonlySet<string> {
  const extra = world?.closed_patterns ?? [];
  return extra.length === 0 ? CLOSED_PATTERNS : new Set([...CLOSED_PATTERNS, ...extra]);
}

// Whole-slug refusals: these name an evidence grade, not a cause.
const VAGUE_MECHANISMS: ReadonlySet<string> = new Set([
  "overclaim", "overclaimed", "unverified", "insufficient-evidence", "claim",
  "claims", "verification", "evidence-discipline",
]);

// Token refusals: a slug built from one of these names a drawer, not a
// mechanism, so "general-evidence" is refused while "relayed-subagent-claim"
// stays allowed.
const VAGUE_TOKENS: ReadonlySet<string> = new Set([
  "other", "misc", "miscellaneous", "general", "unknown", "none", "various",
  "multiple", "evidence",
]);

/** Whether a mechanism slug would recreate the closed category it came from. */
export function vagueMechanism(mechanism: string): boolean {
  if (VAGUE_MECHANISMS.has(mechanism)) return true;
  return mechanism.split("-").some((token) => VAGUE_TOKENS.has(token));
}

// --- installed artifacts ----------------------------------------------------

/** Every artifact ref this world currently has installed, from the ledger's
 * promoted entries, the target repo and configured skill inventories. By default
 * it never raises: a missing or unreadable dir or file contributes nothing.
 * `strict` raises StateReadError for what exists but cannot be read. */
export function installedArtifacts(world: World, _cfg: Config, opts: { strict?: boolean } = {}): string[] {
  // Tolerant for the critic: anything unreadable contributes nothing. Strict
  // (scorecards shown as complete): only what is not there is nothing; what
  // is there but cannot be read raises StateReadError.
  const strict = opts.strict === true;
  const refs = new Set<string>();
  try {
    const ledger = loadLedger(ledgerPath(world));
    for (const entry of Object.values(ledger.entries)) {
      const type = servedType(entry);
      if (entry.status === "promoted" && type !== "none") refs.add(`${type}:${entry.pattern}`);
    }
  } catch (err) {
    // a corrupt or missing ledger contributes nothing
    if (strict) throw err;
  }

  let root: string;
  try {
    root = targetRoot(world);
  } catch (err) {
    if (strict) throw err;
    return [...refs].sort();
  }

  const skillsDir = join(root, world.layout.skills_dir);
  for (const name of listDir(skillsDir, strict)) {
    if (isDir(join(skillsDir, name), strict)) refs.add(`skill:${name}`);
  }

  // Skills the host loads from elsewhere (a gateway's shared dir, its own
  // learned skills). Read only, so the critic refines instead of duplicating.
  for (const dir of world.skill_inventory_dirs) {
    const base = paths.expandHome(dir);
    for (const name of listDir(base, strict)) {
      if (isReadableFile(join(base, name, "SKILL.md"), strict)) refs.add(`skill:${name}`);
    }
  }

  const nudgesDir = join(root, world.layout.nudges_dir);
  for (const name of listDir(nudgesDir, strict)) {
    if (name.endsWith(".json")) refs.add(`hook:${nudgePattern(join(nudgesDir, name), strict)}`);
  }

  const agentsDir = join(root, world.layout.agents_dir);
  for (const name of listDir(agentsDir, strict)) {
    if (name.endsWith(".md")) refs.add(`agent:${name.replace(/\.md$/, "")}`);
  }

  const rulesFile = join(root, world.layout.rules_file);
  let rules: string | null;
  if (strict) {
    try {
      rules = fsx.readTextIfPresent(rulesFile);
    } catch (err) {
      throw new StateReadError(`the rules file ${world.layout.rules_file} cannot be read (${fsx.errnoCode(err)})`);
    }
  } else {
    rules = fsx.exists(rulesFile) ? fsx.readTextOr(rulesFile, "") : null;
  }
  if (rules !== null) {
    for (const m of rules.matchAll(/<!--rule:([a-z0-9-]+)-->/g)) refs.add(`rule:${m[1]}`);
  }

  return [...refs].sort();
}

/** Fold a critic-reported ref into "type:name". A ref that already carries a
 * type passes through unchanged. A bare name (the model often copies one
 * straight from the evidence pack's skills_used) resolves only when exactly
 * one installed artifact carries that name. Otherwise null: unknown or
 * ambiguous names are never guessed into a type. */
export function resolveArtifactRef(ref: string, installed: readonly string[]): string | null {
  if (ref.includes(":")) return ref;
  const matches = installed.filter((r) => r.slice(r.indexOf(":") + 1) === ref);
  return matches.length === 1 ? matches[0]! : null;
}

function listDir(dir: string, strict = false): string[] {
  try {
    return readdirSync(dir);
  } catch (err) {
    if (!strict || fsx.errnoCode(err) === "ENOENT") return [];
    throw new StateReadError(`the artifact dir ${dir.split("/").slice(-1)[0]} cannot be listed (${fsx.errnoCode(err)})`);
  }
}

function isDir(p: string, strict = false): boolean {
  try {
    return statSync(p).isDirectory();
  } catch (err) {
    if (!strict || fsx.errnoCode(err) === "ENOENT") return false;
    throw new StateReadError(`the artifact ${p.split("/").slice(-2).join("/")} cannot be read (${fsx.errnoCode(err)})`);
  }
}

function isReadableFile(p: string, strict: boolean): boolean {
  try {
    if (!statSync(p).isFile()) return false;
    accessSync(p, constants.R_OK);
    return true;
  } catch (err) {
    const code = fsx.errnoCode(err);
    if (!strict || code === "ENOENT" || code === "ENOTDIR") return false;
    throw new StateReadError(`the artifact ${p.split("/").slice(-2).join("/")} cannot be read (${code})`);
  }
}

function nudgePattern(p: string, strict = false): string {
  const stem = p.split("/").pop()!.replace(/\.json$/, "");
  let raw: unknown = null;
  if (strict) {
    let text: string | null;
    try {
      text = fsx.readTextIfPresent(p);
    } catch (err) {
      throw new StateReadError(`the nudge ${stem}.json cannot be read (${fsx.errnoCode(err)})`);
    }
    if (text !== null) {
      try {
        raw = JSON.parse(text);
      } catch {
        throw new StateReadError(`the nudge ${stem}.json is not valid JSON`);
      }
    }
  } else {
    raw = fsx.readJsonOr<unknown>(p, null);
  }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const pattern = (raw as Record<string, unknown>)["pattern"];
    if (pattern) return String(pattern);
  }
  return stem;
}

// --- prompt ------------------------------------------------------------------

export function buildMessages(pack: EvidencePack, opts: BuildOptions): ChatMessage[] {
  const closed = [...closedPatterns(opts.world)].sort();
  const system =
    "You are a reporter, not a fixer. Audit the claims in this evidence pack " +
    "against the recorded tool calls and their results, not the assistant's " +
    "prose alone. Output STRICT JSON only, no prose, no code fence, with " +
    "exactly these keys: record (bool), pattern (kebab-case slug or null), " +
    "mechanism (kebab-case slug naming the concrete failure mechanism; null " +
    "unless the pattern you return is one of the closed slugs), " +
    "what_worked (string), what_failed (string), lesson (string, one " +
    "concrete imperative rule, <= 300 chars), verification (string: what " +
    "the evidence shows, commands and exit codes), not_verified (list of " +
    "strings), lesson_short (string <= 200 chars for a future session, or " +
    "null), confidence (number 0..1), artifacts_used (list of strings), " +
    "artifacts_helpful (list of strings), artifacts_misfired (list of " +
    '{"ref": string, "reason": string}), rules_relevant (list of strings). ' +
    "artifacts_used/artifacts_helpful/artifacts_misfired/rules_relevant " +
    "must only reference refs from the installed artifacts list, or ones " +
    "derivable from the pack's skills_used/agents_used/hooks fields. A " +
    "`truncated` map in the pack counts entries dropped from a list to fit " +
    "the budget: such a list is a sample, not the whole session. Set " +
    "record false and pattern null when there is no concrete reusable " +
    "lesson.\n\n" +
    `The slug(s) ${JSON.stringify(closed)} are CLOSED and must not be returned ` +
    "as the pattern. When the failure is one of theirs, name the concrete " +
    "mechanism in `mechanism` and that name becomes the pattern: one checkable " +
    "cause, such as stale-cached-env, relayed-subagent-claim, " +
    "branch-protection-snapshot or gui-action-assumed-from-api. Never use an " +
    "evidence grade or a catch-all (overclaim, unverified, general, other) as " +
    "the mechanism, since those recreate the category. Reuse an existing " +
    "pattern slug below when its mechanism matches this occurrence rather than " +
    "coining a near-duplicate.";

  const existingDesc =
    Object.entries(opts.existingPatterns)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([p, n]) => `${p} (${n})`)
      .join(", ") || "none yet";

  const user = {
    world: opts.world.name,
    existing_patterns: opts.existingPatterns,
    installed_artifacts: opts.installedArtifacts,
    recent_reflection_ids: opts.recentTitles,
    evidence: pack,
  };

  return [
    { role: "system", content: system },
    {
      role: "user",
      content:
        `Existing pattern slugs and occurrence counts for world ` +
        `${JSON.stringify(opts.world.name)}: ${existingDesc}. Reuse one when the mechanism ` +
        "matches this occurrence.\n\nEvidence pack (JSON):\n" +
        JSON.stringify(user),
    },
  ];
}

// --- answer parsing ------------------------------------------------------------

const FENCE_RE = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```\s*$/;

export class InvalidCriticOutput extends Error {}

/** `closed` defaults to the built-in set; `reflectSession` passes the world's. */
export function parseAnswer(text: string, closed: ReadonlySet<string> = CLOSED_PATTERNS): CriticAnswer {
  let cleaned = (text ?? "").trim();
  const fence = FENCE_RE.exec(cleaned);
  if (fence) cleaned = fence[1]!.trim();

  // A whole reply that is valid JSON must itself be the object; slicing from
  // the first "{" would unwrap an array and accept the object inside it.
  if (cleaned.startsWith("[")) throw new InvalidCriticOutput("critic reply JSON is not an object");
  try {
    const whole: unknown = JSON.parse(cleaned);
    if (!whole || typeof whole !== "object" || Array.isArray(whole)) throw new InvalidCriticOutput("critic reply JSON is not an object");
    return validated(whole as Record<string, unknown>, closed);
  } catch (e) {
    if (e instanceof InvalidCriticOutput) throw e;
  }

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) throw new InvalidCriticOutput("no JSON object found in critic reply");

  let data: unknown;
  try {
    data = JSON.parse(cleaned.slice(start, end + 1));
  } catch (e) {
    throw new InvalidCriticOutput(`unparseable critic reply: ${(e as Error).message}`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new InvalidCriticOutput("critic reply JSON is not an object");
  return validated(data as Record<string, unknown>, closed);
}

function rejected(reason: string): CriticAnswer {
  return {
    record: false,
    pattern: null,
    mechanism: null,
    what_worked: "",
    what_failed: "",
    lesson: "",
    verification: "",
    not_verified: [reason],
    lesson_short: null,
    confidence: 0,
    artifacts_used: [],
    artifacts_helpful: [],
    artifacts_misfired: [],
    rules_relevant: [],
    reason,
  };
}

function slugField(raw: unknown): string | null {
  if (raw == null) return null;
  return String(raw).trim().toLowerCase().replace(/ /g, "-").replace(/-+/g, "-");
}

function validated(data: Record<string, unknown>, closed: ReadonlySet<string>): CriticAnswer {
  const record = data["record"];
  if (typeof record !== "boolean") throw new InvalidCriticOutput("critic reply record must be a boolean");
  const pattern = slugField(data["pattern"]);
  const mechanism = slugField(data["mechanism"]);
  if (record && (!pattern || !isSlug(pattern))) return rejected(`record is true but pattern ${JSON.stringify(pattern)} is not a valid slug`);

  // A closed pattern names a category. The mechanism the critic names becomes
  // the pattern, so the rule that accumulates every overclaim cannot grow
  // again: each cause gets its own row, its own artifact and its own cap.
  let identity = pattern;
  // `mechanism` answers a closed pattern, nothing else. A critic that fills it
  // for every row would turn it into a second pattern field with no reader.
  let named: string | null = null;
  if (record && pattern !== null && closed.has(pattern)) {
    if (mechanism === null || !isSlug(mechanism)) {
      return rejected(`closed pattern ${pattern} needs a concrete mechanism slug, got ${JSON.stringify(mechanism)}`);
    }
    if (closed.has(mechanism)) return rejected(`mechanism ${mechanism} is itself a closed pattern`);
    if (vagueMechanism(mechanism)) {
      return rejected(`mechanism ${mechanism} is a catch-all, not a cause`);
    }
    identity = mechanism;
    named = mechanism;
  }

  let confidence = 0;
  const rawConfidence = data["confidence"];
  const num = typeof rawConfidence === "number" ? rawConfidence : typeof rawConfidence === "string" ? Number(rawConfidence) : NaN;
  if (Number.isFinite(num)) confidence = Math.max(0, Math.min(1, num));

  const lessonShort = data["lesson_short"];

  return {
    record,
    pattern: record ? identity : null,
    mechanism: record ? named : null,
    what_worked: strOr(data["what_worked"]),
    what_failed: strOr(data["what_failed"]),
    lesson: strOr(data["lesson"]).slice(0, 300),
    verification: strOr(data["verification"]),
    not_verified: strList(data["not_verified"]),
    lesson_short: lessonShort ? String(lessonShort).slice(0, 200) : null,
    confidence,
    artifacts_used: strList(data["artifacts_used"]),
    artifacts_helpful: strList(data["artifacts_helpful"]),
    artifacts_misfired: misfiredList(data["artifacts_misfired"]),
    rules_relevant: strList(data["rules_relevant"]),
  };
}

function strOr(v: unknown): string {
  return v ? String(v) : "";
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}

function misfiredList(v: unknown): Array<{ ref: string; reason: string }> {
  if (!Array.isArray(v)) return [];
  const out: Array<{ ref: string; reason: string }> = [];
  for (const item of v) {
    if (item && typeof item === "object" && !Array.isArray(item) && (item as Record<string, unknown>)["ref"]) {
      const obj = item as Record<string, unknown>;
      out.push({ ref: String(obj["ref"]), reason: obj["reason"] ? String(obj["reason"]) : "" });
    } else if (typeof item === "string" && item) {
      out.push({ ref: item, reason: "" });
    }
  }
  return out;
}

// --- reflect -------------------------------------------------------------------

const redactionPatterns = new Map<string, RedactionPattern[]>();

export async function reflectSession(entry: QueueEntry, opts: ReflectOptions): Promise<ReflectResult> {
  const chatFn = opts.chat ?? defaultChat;
  const llmCfg = opts.llm ?? loadLlm(opts.world);
  const model = modelFor(llmCfg, "critic", opts.world); // raises on misconfig; enforces locality

  let pack = evidencePack(entry.transcript_path, entry.cwd, { gitHeadAtStart: entry.git_head });
  const patternsFile = process.env["SIL_REDACTION_PATTERNS"];
  if (patternsFile !== undefined) {
    let patterns = redactionPatterns.get(patternsFile);
    if (!patterns) {
      patterns = loadRedactionPatterns(patternsFile);
      redactionPatterns.set(patternsFile, patterns);
    }
    pack = redactEvidencePack(pack, patterns);
  }
  const existingPatterns = patternCounts(opts.world.name);
  const recentTitles = listReflectionHeads(opts.world.name).slice(0, 25).map((r) => r.id);
  const artifacts = installedArtifacts(opts.world, opts.cfg);

  const messages = buildMessages(pack, {
    world: opts.world,
    existingPatterns,
    installedArtifacts: artifacts,
    recentTitles,
  });
  const raw = await chatFn("critic", messages, { world: opts.world, llm: llmCfg, jsonMode: true });
  const answer = parseAnswer(raw, closedPatterns(opts.world));

  if (!answer.record || !answer.pattern) {
    return {
      recorded: false,
      reflection_id: null,
      pattern: null,
      path: null,
      reason: answer.reason || "not-recorded: no reusable lesson found",
    };
  }

  const pattern = answer.pattern;
  // These refs are model output. Sessions also use skills the loop did not
  // make, so an unknown name is normal and must not cost the reflection.
  const resolve = (ref: string): ArtifactRef => {
    const r = resolveArtifactRef(ref, artifacts);
    return r === null ? { ref: null, raw: ref } : { ref: r, raw: ref };
  };
  const resolvedUsed = answer.artifacts_used.map(resolve);
  const resolvedHelpful = answer.artifacts_helpful.map(resolve);
  const resolvedMisfired = answer.artifacts_misfired.map((m) => ({ ...resolve(m.ref), reason: m.reason }));
  const body = renderBody(pattern, answer);
  const headNow = pack.git.head_now;
  const revision = entry.git_head && headNow ? `${entry.git_head}..${headNow}` : null;
  const meta = {
    session_id: entry.session_id,
    cwd: entry.cwd,
    revision,
    model,
    artifacts_used: resolvedUsed.map((a) => a.ref ?? a.raw),
    artifacts_helpful: resolvedHelpful.map((a) => a.ref ?? a.raw),
    artifacts_misfired: resolvedMisfired.map((a) => a.ref ?? a.raw),
    confidence: answer.confidence,
  };
  const path = writeReflection(opts.world.name, meta, body);
  const reflectionId = path.split("/").pop()!.replace(/\.md$/, "");

  const ts = fsx.nowIso();
  appendFeedbackEvents(opts.world.name, reflectionId, ts, resolvedUsed, resolvedHelpful, resolvedMisfired, answer.rules_relevant);

  if (answer.lesson_short && answer.confidence >= 0.5) {
    putLesson({
      id: reflectionId,
      world: opts.world.name,
      pattern,
      text: answer.lesson_short,
      created: ts,
      reflection_id: reflectionId,
      repo: gitRepositoryRoot(entry.cwd),
      deliveries: 0,
    });
  }

  return { recorded: true, reflection_id: reflectionId, pattern, path, reason: "" };
}

function renderBody(pattern: string, answer: CriticAnswer): string {
  const today = fsx.today();
  const notVerifiedText = answer.not_verified.length > 0
    ? answer.not_verified.map((x) => `- ${x}`).join("\n")
    : "none, checked scope: transcript evidence pack and repo diff";
  const [worked, failed, lesson, verification, notVerified] = SECTIONS;
  return (
    `Last updated: ${today}\n\n` +
    `Pattern: ${pattern}\n\n` +
    `${worked}\n` +
    `${answer.what_worked || "n/a"}\n` +
    `${failed}\n` +
    `${answer.what_failed || "n/a"}\n` +
    `${lesson}\n` +
    `${answer.lesson || "n/a"}\n` +
    `${verification}\n` +
    `${answer.verification || "n/a"}\n` +
    `${notVerified}\n` +
    `${notVerifiedText}\n`
  );
}

interface ArtifactRef {
  ref: string | null;
  raw: string;
}

function appendFeedbackEvents(
  world: string,
  reflectionId: string,
  ts: string,
  used: ArtifactRef[],
  helpful: ArtifactRef[],
  misfired: Array<ArtifactRef & { reason: string }>,
  rulesRelevant: string[],
): void {
  const lines: Record<string, unknown>[] = [];
  // An unresolved name goes under `ref_unresolved`, never `ref`, so it stays
  // visible without becoming a phantom scorecard row.
  const refField = (a: ArtifactRef): Record<string, string> => (a.ref === null ? { ref_unresolved: a.raw } : { ref: a.ref });
  for (const a of used) lines.push({ ...refField(a), verdict: "used", reflection_id: reflectionId, ts, world });
  for (const a of helpful) lines.push({ ...refField(a), verdict: "helpful", reflection_id: reflectionId, ts, world });
  for (const m of misfired) lines.push({ ...refField(m), verdict: "misfired", reflection_id: reflectionId, ts, world, reason: m.reason });
  // The model often names a rule by its slug alone; scorecards join on `rule:<slug>`.
  for (const ref of rulesRelevant) lines.push({ ref: ref.includes(":") ? ref : `rule:${ref}`, verdict: "relevant", reflection_id: reflectionId, ts, world });
  for (const line of lines) appendRecord("critic", line);
}
