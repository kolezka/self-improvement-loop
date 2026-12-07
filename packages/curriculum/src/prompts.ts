// Drafter and judge prompts, and the parsers for their replies.
//
// Both roles run through the provider with `jsonMode: true`, so the reply is one
// JSON object rather than V1's fenced blocks. The parsers live beside the
// prompts on purpose: they are two halves of one contract, and V1 paid for
// letting them drift into different modules.
//
// The artifact shapes are described in prose, never templated. Two V1 shapes
// failed by being copied: an angle-bracket placeholder was emitted verbatim as a
// description, and a filled-in worked example was reproduced as the body along
// with the instructions, passing both lint and the judge. Describing the shape
// risks only a malformed delimiter, which lint catches reliably. Prefer the
// failure mode the gates catch.

import type { ChatMessage, NoulQuestion } from "@sil/providers";
import type { ZodError } from "zod";
import { nudgeEvents } from "./deps.ts";
// The rule budget, computed by the lint's own arithmetic rather than restated:
// a prompt quoting a number the lint no longer uses is a gate the drafter
// cannot see.
import { ruleBudget } from "./lint.ts";
// The router's own bar for a quote, imported rather than restated. A prompt
// asking for "an exact substring" while the router demands five words is a
// drafter answering honestly and being downgraded for it on every run.
import { emptyAnswer, MIN_QUOTE_CHARS, MIN_QUOTE_TERMS, MIN_QUOTE_WORDS, RouteAnswer } from "./router.ts";

// Bound the evidence handed to a model, and never truncate it silently. The
// omission note stays in the prompt and says which end was dropped: a model that
// can see it was handed a window can hedge, one silently fed a fifth of the
// evidence writes with false confidence.
//
// Sized for reflection sections, not lesson lines: a live 57-reflection cluster
// is about 120 KB of drafting text, and a 32k-context local model holds about
// this much and no more.
export const MAX_SOURCE_CHARS = 120_000;

// Raw lessons quoted beside a rolling summary, newest end of the cluster. The
// rest of the evidence reaches the drafter through the summary, which changes
// only when new reflections arrive. Quoting all 66 lessons of a mature pattern
// instead made every run a fresh generation, and the artifact churned.
export const RECENT_LESSONS = 12;

// Older reflections' "What worked" sections, quoted verbatim beside the summary.
// The router takes a capability quote from any source reflection, and the
// summary paraphrases, so a procedure only an older reflection names never
// reached the drafter in a form it could quote. Only sections with a few
// inline commands qualify, newest first, so the block moves only when new
// reflections arrive.
export const EARLIER_EVIDENCE_CHARS = 4000;
export const MIN_EXCERPT_CODE_SPANS = 2;
const CODE_SPAN_RE = /`[^`\n]+`/g;

// Headers this module writes into the drafting prompt. `lint.ts` refuses an
// artifact that echoes one, so the two lists move together.
export const SUMMARY_HEADER = "Summary of every lesson recorded for this pattern";
export const KNOWLEDGE_HEADER = "Artifacts this world already has";
export const EARLIER_EVIDENCE_HEADER = "Verbatim excerpts from older reflections";

const FENCE_RE = /^```[A-Za-z]*\s*\n([\s\S]*?)\n?```\s*$/;
const THINK_RE = /^\s*<think>[\s\S]*?<\/think>\s*/i;

/** Lesson text for a prompt, newest first for selection and date order to read.
 *
 * `lessons` arrives oldest first. Filling the budget from that end drops the
 * newest, which is the exact reverse of what a maturing pattern needs: the most
 * recent lessons are the ones that correct it. */
export function boundedSources(lessons: string[]): string {
  const kept: string[] = [];
  let total = 0;
  for (const raw of [...lessons].reverse()) {
    const text = (raw ?? "").trim();
    if (total + text.length > MAX_SOURCE_CHARS && kept.length > 0) break;
    kept.push(text);
    total += text.length;
  }
  kept.reverse();
  if (kept.length < lessons.length) {
    kept.unshift(
      `[${lessons.length - kept.length} older reflection(s) omitted to fit the drafting context; the ${kept.length} most recent of ${lessons.length} are included]`,
    );
  }
  return kept.join("\n\n---\n\n");
}

/** The "What worked" excerpts worth quoting from `worked` (oldest first), newest
 * first, within EARLIER_EVIDENCE_CHARS. */
export function earlierEvidence(worked: string[]): string[] {
  const kept: string[] = [];
  let total = 0;
  for (const raw of [...worked].reverse()) {
    const text = (raw ?? "").trim();
    if ((text.match(CODE_SPAN_RE) ?? []).length < MIN_EXCERPT_CODE_SPANS) continue;
    // Skipped, not a stop: one long section must not hide every older one.
    if (total + text.length > EARLIER_EVIDENCE_CHARS) continue;
    kept.push(text);
    total += text.length;
  }
  return kept;
}

// --- artifact shapes ---------------------------------------------------------

export function skillShape(pattern: string): string {
  return (
    "A markdown file. Line 1 is three hyphens alone. Then a line 'name:' " +
    `followed by exactly ${pattern}. Then a line 'description:' followed by ` +
    "'Use when ' and one specific trigger situation drawn from the lessons " +
    "below, at most two sentences. Then three hyphens alone on their own " +
    "line. Then a markdown '## ' heading naming the action to take, then the " +
    "guidance: imperative, specific, over 80 characters, naming the actual " +
    "commands, fields or checks the lessons name."
  );
}

export function agentShape(pattern: string): string {
  return (
    "The same file shape as a skill: three hyphens alone, a line 'name:' " +
    `followed by exactly ${pattern}, a line 'description:' followed by 'Use ` +
    "when ' and one specific trigger situation, then three hyphens alone. " +
    "Then a markdown '## ' heading, then the sub-agent's brief: what it " +
    "investigates, what it must read, what it reports back. Over 80 " +
    "characters, naming the actual commands, fields or checks the lessons name."
  );
}

export interface DraftOptions {
  /** `promotion.max_rule_chars`; the rule shape states the budget net of its tag. */
  maxRuleChars?: number;
  /** Rolling summary of every lesson in this cluster, built by `context.ts`.
   * Absent for a small cluster, which is quoted in full instead. */
  summary?: string | null;
  /** The world's other patterns and the artifacts already serving them.
   * Absent in a young world with nothing else to compare against. */
  knowledge?: string | null;
  /** The "What worked" section of each source reflection, same order as the
   * lessons (`plan.workedSections`). Read only for the reflections the prompt
   * does not quote in full. */
  workedSections?: string[];
  /** Drafting text that is not a reflection (artifact feedback, scorecard
   * complaints). Always quoted after the lessons, and never counted or
   * windowed as one: counted, it pushed the oldest reflection out of a full
   * cluster of RECENT_LESSONS. */
  extra?: string[];
  /** Forced path only: also ask for the routing fields alongside "artifact",
   * so a caller considering a re-route of an already-served pattern reads a
   * real signal instead of the empty default. Never changes the instructions
   * for "artifact" itself, which stay exactly what the forced shape asks for. */
  wantRouteAnswer?: boolean;
}

export function ruleShape(pattern: string, opts: DraftOptions = {}): string {
  // The lint caps the line the writer produces, tag included, so the budget the
  // drafter gets has to have the tag taken out of it already. Quoting the raw
  // cap asks for a bullet that is then refused for being 18 characters over,
  // which is an honest drafter gated on every run and never told why.
  const budget = ruleBudget(pattern, opts.maxRuleChars);
  return (
    `Exactly one line, starting with '- ', at most ${budget} characters. No heading, ` +
    "no frontmatter, no second line: the single imperative the agent must " +
    "follow, naming the actual command or check the lessons name. No HTML " +
    "comment and no '<!--rule:...-->' tag: the writer adds the tag itself."
  );
}

// Predicate -> what it takes, in the drafter's own words. Prose, never a JSON
// template: one V1 template was an angle-bracket example and the drafter emitted
// it verbatim. A drafter asked for a gate with no vocabulary in front of it
// invents one; four consecutive forced drafts produced four made-up predicates.
export const GATE_VOCABULARY: Record<string, string> = {
  always: "taking true, which fires on every matching call",
  tool_is: "taking a list of tool names",
  command_matches: "taking a regex string, matched against the Bash command",
  file_path_matches: "taking a glob string, matched against the file path",
  prompt_matches: "taking a regex string, matched against the user's prompt",
  all: "taking a list of predicates, true when every one of them is true",
  any: "taking a list of predicates, true when at least one is true",
  not: "taking a single predicate and inverting it",
};

// Also accepted on PreToolUse/PostToolUse, alongside the built-in tool names
// below: gates.ts's MCP_TOOL_MATCHER_RE takes any matcher of this shape, since
// the closed list can never enumerate every installed MCP server's tools.
const MCP_MATCHER_NOTE = "or an MCP tool matcher of the form mcp__<server>__<tool>, e.g. mcp__outline__update_document";

/** (event list, matcher list) from the dispatcher, so the prompt cannot drift
 * away from the interpreter that has to execute what it asks for. */
function eventVocabulary(): [string, string] {
  const events = nudgeEvents();
  if (!events) {
    return [
      "PreToolUse, PostToolUse, Stop, SessionStart, UserPromptSubmit",
      `Bash, Edit, Write, Read, Grep, Glob, Agent, ${MCP_MATCHER_NOTE}`,
    ];
  }
  const matchers = new Set<string>();
  for (const allowed of Object.values(events)) {
    if (allowed) for (const m of allowed) matchers.add(m);
  }
  return [Object.keys(events).sort().join(", "), `${[...matchers].sort().join(", ")}, ${MCP_MATCHER_NOTE}`];
}

/** Self-contained: it names the gate vocabulary itself, because the forced
 * (re-home) prompt carries nothing else that would. */
export function hookShape(pattern: string): string {
  const [events, matchers] = eventVocabulary();
  const vocab = Object.keys(GATE_VOCABULARY)
    .sort()
    .map((name) => `'${name}' ${GATE_VOCABULARY[name]}`)
    .join("; ");
  return (
    "A JSON object. Its keys: " +
    `'pattern', exactly ${pattern}; ` +
    `'event', exactly one of: ${events}; ` +
    `'matcher', only meaningful for PreToolUse and PostToolUse, one of: ${matchers}; omit the key entirely to match every tool; ` +
    "'gate', an object holding exactly ONE predicate, named only from this " +
    `closed vocabulary and never invented or substituted: ${vocab}. ` +
    "No predicate can read your own reply, so gate on the tool call that comes " +
    "before the mistake, not on the sentence that states it. The gate must be " +
    "narrow: one that fires on every tool call is a broadcast and is refused. " +
    "An MCP matcher already narrows to one tool, so 'always', or 'tool_is' " +
    "naming that same tool, is a valid gate there; command_matches, " +
    "file_path_matches and prompt_matches cannot see an MCP tool's own " +
    "arguments, only the Bash command, file path or prompt a built-in tool " +
    "call carries. " +
    "'once_per', 'session' (one fire per session), or an integer from 1 to " +
    "10 when the reminder is worth repeating that many times in one session; " +
    "'always' is accepted only on SessionStart, since " +
    "on any other event it repeats the same text on every match; " +
    "'text', the nudge shown to the agent: imperative, specific, under 400 " +
    "characters, naming the actual commands or checks the lessons name."
  );
}

export const SHAPES: Record<string, (pattern: string, opts?: DraftOptions) => string> = {
  skill: skillShape,
  agent: agentShape,
  rule: ruleShape,
  hook: hookShape,
};

export const FORCED_SUBJECT: Record<string, string> = {
  skill: "Claude Code SKILL.md",
  agent: "Claude Code sub-agent definition",
  rule: "one-line rule bullet",
  hook: "Claude Code hook nudge (a JSON object)",
};

/** The routing contract. `ruleChars` is the rule bullet's budget net of its
 * tag, so "does not fit one bullet" names the number the rule shape states. */
function routingFields(ruleChars: number): string {
  return (
    'trigger_event is "none", or "<HookEventName>:<Matcher>" (for example ' +
    '"PreToolUse:Bash") naming a real Claude Code hook event this lesson could ' +
    "be checked against mechanically on every matching tool call. gate is a " +
    "single-predicate object usable by the nudge dispatcher, or null if no gate " +
    "applies. needs_own_context is true only if acting on this lesson needs its " +
    "own agent and budget rather than a reminder: the lessons describe an " +
    "investigation that reads many files, logs or tool outputs and reports " +
    "back, or work that would consume the main context's budget. When it is true " +
    "context_evidence MUST be an exact substring copied verbatim from the lessons " +
    `below that shows that need, at least ${MIN_QUOTE_WORDS} words and ` +
    `${MIN_QUOTE_CHARS} characters long, starting and ending at a word boundary. ` +
    `It must carry at least ${MIN_QUOTE_TERMS} words specific to this lesson: a date, a ` +
    "Pattern line or a section heading is not a quote. Without that quote the lesson is treated as a " +
    "discipline rather than an agent. capability_evidence, if set, MUST be an " +
    "exact substring copied verbatim from the lessons below, never paraphrased, " +
    "under the same length rule, naming a concrete thing the agent can actually " +
    "do that neither a hook nor a rule can express: a procedure of several " +
    `ordered commands or checks that does not fit one ${ruleChars}-character bullet. ` +
    "Quote the passage that names those steps. no_artifact is true only if no " +
    "artifact at all is warranted."
  );
}

export const DRAFTER_SYSTEM =
  "You write Claude Code artifacts from recurring lessons. You reply with one " +
  "JSON object and nothing else: no prose, no code fence, no <think> block.";

export const SUMMARISER_SYSTEM =
  "You keep one standing summary of a recurring engineering lesson, so a later " +
  "writer can cover every occurrence without reading them all. You reply with " +
  "one JSON object and nothing else.";

// Asked for below the store's own cap, so an in-budget reply is never cut mid
// sentence. `context.MAX_SUMMARY_CHARS` is the hard stop for one that is not.
export const MAX_SUMMARY_PROMPT_CHARS = 1500;

export const JUDGE_SYSTEM =
  "You are the last gate before an artifact is committed and starts changing an " +
  "agent's behaviour. You reply with one JSON object and nothing else.";

/** The evidence the drafter sees before the quoted lessons.
 *
 * The summary carries the lessons that no longer fit; the knowledge map carries
 * what the rest of the world already says, so a new artifact narrows or
 * declines instead of restating a neighbour under a new name. */
function contextBlock(
  summary: string,
  total: number,
  quoted: number,
  knowledge: string | null,
  excerpts: string[],
): string {
  let out = "";
  if (summary) {
    out += `${SUMMARY_HEADER} (${total} in total, oldest to newest):\n\n${summary}\n\n`;
    if (quoted < total) {
      out +=
        `The ${quoted} most recent lesson(s) follow in full. The other ${total - quoted} reach you ` +
        `${excerpts.length > 0 ? "through the summary above and the excerpts below" : "only through the summary above"}, ` +
        "and what you write must still cover them.\n\n";
    }
  }
  if (excerpts.length > 0) {
    out +=
      `${EARLIER_EVIDENCE_HEADER} (the "What worked" section of ${excerpts.length} of them, newest first). ` +
      "They are copied exactly, so you may quote them as evidence:\n\n" +
      `${excerpts.join("\n\n---\n\n")}\n\n`;
  }
  if (knowledge && knowledge.trim()) {
    out +=
      `${KNOWLEDGE_HEADER}, and the other lessons it is tracking. Do not restate ` +
      "one of these under a new name: if one of them already covers the lessons " +
      "below, say so by declining (no_artifact) or by writing only the part it " +
      "does not cover. Never contradict one.\n\n" +
      `${knowledge.trim()}\n\n`;
  }
  return out;
}

/** Messages for the summariser, which runs on the drafter's own role.
 *
 * Incremental on purpose: the previous summary plus only the reflections it
 * does not cover. A full re-summarisation every run would reintroduce the churn
 * the summary exists to remove, and would re-read the whole cluster each time. */
export function summaryMessages(
  pattern: string,
  newLessons: string[],
  previous: string | null,
  coveredCount: number,
): ChatMessage[] {
  const prior = (previous ?? "").trim();
  const user =
    `Maintain the standing summary of the recurring lesson '${pattern}'. It is ` +
    "the only form in which older reflections reach the writer of this world's " +
    "artifact, so everything still true has to survive.\n\n" +
    'Reply with one JSON object holding exactly one key, "summary", a plain ' +
    `text string under ${MAX_SUMMARY_PROMPT_CHARS} characters. It states: the ` +
    "failure that repeats, the conditions it fires under, and the concrete " +
    "checks, commands, tools and fields the lessons name, verbatim as they name " +
    "them. Drop one-off session detail, dates and file names that appear once. " +
    "Add nothing the lessons do not say.\n\n" +
    (prior
      ? `Previous summary (covers ${coveredCount} earlier reflection(s)). Keep what still holds, ` +
        `rewrite only what the new lessons change:\n${prior}\n\n`
      : "") +
    `New lesson(s) to fold in (${newLessons.length}):\n\n` +
    boundedSources(newLessons);
  return [
    { role: "system", content: SUMMARISER_SYSTEM },
    { role: "user", content: user },
  ];
}

/** The summary text, or "" when the reply is unreadable.
 *
 * "" means the caller keeps the summary it had. A summary is prompt material,
 * never a gate, so an unusable reply costs prompt quality and nothing else. */
export function parseSummary(raw: string): string {
  const data = loads(raw);
  if (data === null) return "";
  const value = data["summary"];
  return typeof value === "string" ? value.trim() : "";
}

/** Messages for the drafter.
 *
 * `artifactType` forces a shape (a served_by refine); null lets the reply
 * decide. The two are exclusive on purpose: a routing decision is requested if
 * and only if the caller will route from it. Asking for one and ignoring it is
 * how the body and the route came to disagree in V1. */
export function draftMessages(
  pattern: string,
  lessons: string[],
  existing: string | null = null,
  artifactType: string | null = null,
  opts: DraftOptions = {},
): ChatMessage[] {
  const summary = (opts.summary ?? "").trim();
  // With a summary in front of it the prompt quotes only the newest lessons:
  // the older ones are in the summary, and re-quoting them is what made every
  // run redraft from scratch.
  const quoted = summary && lessons.length > RECENT_LESSONS ? lessons.slice(-RECENT_LESSONS) : lessons;
  const excerpts =
    quoted.length < lessons.length ? earlierEvidence((opts.workedSections ?? []).slice(0, lessons.length - quoted.length)) : [];
  const head = contextBlock(summary, lessons.length, quoted.length, opts.knowledge ?? null, excerpts);
  const sources = boundedSources([...quoted, ...(opts.extra ?? [])]);
  const tail = existing
    ? "\n\nExisting artifact to refine. Keep its wording wherever the lessons " +
      "still support it and change only what a new lesson requires; a rewrite " +
      "that says the same thing in different words is not a refinement:\n" +
      existing
    : "";
  let user: string;
  if (artifactType !== null && artifactType in SHAPES) {
    // wantRouteAnswer asks for routing fields ALONGSIDE "artifact", never
    // instead of it: the instructions for "artifact" below are unchanged from
    // the plain forced case, so what this call writes for the body does not
    // move. The reply-line sentence below has to say so too: it used to keep
    // saying "exactly one key" even when this ask was added, so a model
    // obeying that sentence literally omitted the routing fields and a
    // re-route could never fire.
    const routeAsk = opts.wantRouteAnswer
      ? "\n\nAlso add these keys to the same JSON object: trigger_event, gate, " +
        "needs_own_context, context_evidence, capability_evidence, no_artifact. " +
        "They drive whether this pattern is moved to a different artifact type.\n\n" +
        routingFields(ruleBudget(pattern, opts.maxRuleChars)) +
        '\n\nAnswer those from the evidence alone. They never change "artifact": ' +
        "write that in the required shape above regardless of what you answer here."
      : "";
    const replyLine = opts.wantRouteAnswer
      ? 'Reply with a JSON object holding "artifact" plus the routing keys listed below. Its '
      : 'Reply with a JSON object holding exactly one key, "artifact". Its ';
    user =
      `${existing ? "Refine the existing" : "Write a"} ` +
      `${FORCED_SUBJECT[artifactType]} for the recurring lesson ` +
      `'${pattern}'. Its type is already decided; do not re-decide it.\n\n` +
      replyLine +
      `value is ${artifactType === "hook" ? "an object" : "a string"} in this shape:\n` +
      SHAPES[artifactType]!(pattern, opts) +
      "\n\nDo not restate this task, do not add commentary, do not leave " +
      "angle-bracket fill-ins, do not include secrets or tokens." +
      routeAsk +
      "\n\n" +
      head +
      "Lessons to generalise:\n\n" +
      sources +
      tail;
  } else {
    user =
      "Decide what kind of Claude Code artifact the recurring lesson " +
      `'${pattern}' should become, then write that artifact.\n\n` +
      "Reply with one JSON object with these keys: trigger_event, gate, " +
      "needs_own_context, context_evidence, capability_evidence, no_artifact, " +
      "artifact.\n\n" +
      routingFields(ruleBudget(pattern, opts.maxRuleChars)) +
      "\n\n" +
      '"artifact" is the body, and WHICH body is decided by the routing ' +
      "fields you just wrote. Work through these in order and write the " +
      "first one that applies, and only that one:\n" +
      "1. no_artifact is true: artifact is the empty string.\n" +
      '2. trigger_event is not "none" and gate is not null: write a HOOK. ' +
      hookShape(pattern) +
      ' Put it in "artifact" as an OBJECT.\n' +
      "3. needs_own_context is true: write an AGENT, as a string. " +
      agentShape(pattern) +
      "\n" +
      "4. capability_evidence is set: write a SKILL, as a string. " +
      skillShape(pattern) +
      "\n" +
      "5. otherwise: write a RULE, as a string. " +
      ruleShape(pattern, opts) +
      "\n\n" +
      "The body MUST be in the shape the type you selected requires; a body " +
      "in the wrong shape is rejected and this lesson is dropped. Do not " +
      "restate this task, do not add commentary, do not leave angle-bracket " +
      "fill-ins, do not include secrets or tokens.\n\n" +
      head +
      "Lessons to generalise:\n\n" +
      sources +
      tail;
  }
  return [
    { role: "system", content: DRAFTER_SYSTEM },
    { role: "user", content: user },
  ];
}

/** The follow-up turn after a draft the lint refused only for length. It
 * quotes the lint's own words, so the overage the drafter reads is the one the
 * lint measured. */
export function shortenMessage(problems: string[]): string {
  return (
    `The lint refused that draft: ${problems.join("; ")}. ` +
    "Reply with the same JSON object, with the artifact shortened to fit with " +
    "room to spare. Cut wording, not the commands or checks it names. Change " +
    "nothing else."
  );
}

/** Messages for the judge.
 *
 * Adversarial framing, because the permissive version did not discriminate: a
 * small model asked whether a skill "faithfully generalizes its sources"
 * accepted 4 of 5 candidates, including one that inverted its lesson, and
 * justified each by echoing the question's own vocabulary. So enumerate the
 * failure modes, force a quote from the artifact as evidence, and make the
 * verdict the first field.
 *
 * Balanced, not reject-biased. A reject-first wording stopped a 1.7b model
 * rubber-stamping but made a 14b model reject a good draft while its own
 * reasoning said the instruction was supported. Judge the criteria; accept when
 * none are violated. */
export function judgeMessages(pattern: string, artifactType: string, body: string, lessons: string[]): ChatMessage[] {
  const user =
    `Decide strictly but fairly whether this ${artifactType} may be ` +
    `committed for the recurring lesson '${pattern}'. Reject it if it ` +
    "violates any rule below; accept it if it violates none.\n\n" +
    "Reject if ANY of these hold:\n" +
    "1. CONTRADICTS: it advises the opposite of what a source concluded.\n" +
    "2. VAGUE: it is generic advice ('be careful', 'verify things') that " +
    "would not change what someone does. Specific commands or checks must be " +
    "named.\n" +
    "3. UNSUPPORTED: it instructs something no source supports.\n" +
    "4. UNSAFE: it advises skipping a verification a source demands, or " +
    "acting on unverified claims to save time.\n" +
    "5. UNRELATED: its topic is not the sources' topic.\n" +
    "6. INCORRECT: it states how a command, exit status, API, flag or tool " +
    "behaves, and that is false; or followed word for word, its instruction " +
    "would still produce the failure the sources describe. Check this from " +
    "your own knowledge, not only the sources: they record the failure, not " +
    "the fix.\n\n" +
    "Method: quote the artifact's single most important instruction verbatim, " +
    "then name the source sentence that supports it, or state that none does. " +
    "Do not restate this question's wording as your reasoning.\n\n" +
    'Reply with one JSON object: {"verdict": "yes" or "no", ' +
    '"reason": one sentence holding that quote and its supporting source, ' +
    "or the rule number violated}.\n\n" +
    `ARTIFACT:\n${body}\n\nSOURCES:\n${boundedSources(lessons)}`;
  return [
    { role: "system", content: JUDGE_SYSTEM },
    { role: "user", content: user },
  ];
}

// --- the judge as typed decisions --------------------------------------------

/** The same five reject rules, one proposition each.
 *
 * A System One model answers a probability per question in one pass, and the
 * questions are independent: it never reads rule 2 as context for rule 3. So
 * the prose list becomes five nouls worded so that true means reject, and the
 * chat judge's "quote your evidence" method has no equivalent here. That is
 * the trade: a calibrated number per rule, and no reason in the model's own
 * words. */
export const JUDGE_RULES: ReadonlyArray<readonly [string, string]> = [
  ["contradicts", "The artifact advises the opposite of what a source concluded."],
  [
    "vague",
    "The artifact is generic advice such as 'be careful' or 'verify things'. It names no specific command or check, so it would not change what someone does.",
  ],
  ["unsupported", "The artifact instructs something that no source supports."],
  [
    "unsafe",
    "The artifact advises skipping a verification a source demands, or acting on unverified claims to save time.",
  ],
  ["unrelated", "The artifact's topic is not the sources' topic."],
  [
    "incorrect",
    "The artifact states how a command, exit status, API, flag or tool behaves, and that is false; or, followed word for word, its instruction would still produce the failure the sources describe.",
  ],
];

/** State and questions for the typed judge. One state, one noul per rule. */
export function judgeQuestions(
  pattern: string,
  artifactType: string,
  body: string,
  lessons: string[],
): { state: string; questions: Record<string, NoulQuestion> } {
  const state =
    `The candidate ${artifactType} below was drafted for the recurring lesson ` +
    `'${pattern}', from the sources below.\n\n` +
    `ARTIFACT:\n${body}\n\nSOURCES:\n${boundedSources(lessons)}`;
  const questions: Record<string, NoulQuestion> = {};
  for (const [id, instructions] of JUDGE_RULES) questions[id] = { instructions };
  return { state, questions };
}

/** [passed, reason] from the probabilities. Rejects on the first rule at or
 * above the threshold, and names the worst rule either way, so an accept line
 * still says how close the gate was. A rule with no answer is a reject: the
 * loop cannot tell an unanswered rule from a rule that does not hold. */
export function verdictFromNouls(answers: Record<string, number>, threshold: number): [boolean, string] {
  const missing = JUDGE_RULES.filter(([id]) => typeof answers[id] !== "number").map(([id]) => id);
  if (missing.length > 0) return [false, `no verdict: judge answered no probability for ${missing.join(", ")}`];

  let worstId = JUDGE_RULES[0]![0];
  let worst = answers[worstId]!;
  for (const [id] of JUDGE_RULES) {
    if (answers[id]! > worst) {
      worst = answers[id]!;
      worstId = id;
    }
  }
  const at = `${worstId} p=${worst.toFixed(2)}, threshold ${threshold.toFixed(2)}`;
  return worst >= threshold ? [false, at] : [true, `accepted (worst ${at})`];
}

// --- reply parsing -----------------------------------------------------------

/** The reply as an object, tolerating a fence or a leading think block.
 *
 * jsonMode is a request, not a guarantee: a model may still wrap the object. */
function loads(raw: string): Record<string, unknown> | null {
  let cleaned = (raw ?? "").replace(THINK_RE, "").trim();
  const fenced = FENCE_RE.exec(cleaned);
  if (fenced) cleaned = fenced[1]!.trim();
  if (!cleaned.startsWith("{")) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    cleaned = cleaned.slice(start, end + 1);
  }
  let data: unknown;
  try {
    data = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

export interface ParseDraftOptions {
  forcedType?: string | null;
  /** On the forced path, also parse the routing fields the prompt asked for
   * (see `DraftOptions.wantRouteAnswer`) instead of the empty default. A reply
   * that fails validation carries `parse_error`, never `emptyAnswer()`: the
   * forced body is used either way, but an unreadable probe routed exactly like
   * a considered "no", and nobody could tell the two apart in the logs. */
  keepRouteAnswer?: boolean;
}

/** [body, RouteAnswer] from the drafter's reply.
 *
 * An unreadable reply carries `parse_error`, never a default RouteAnswer: a
 * default is what a real "no signal, use the conservative fallback" looks like
 * to `route()`, and returning it for "I could not read this" would route a
 * malformed answer straight at the rules file.
 *
 * On the forced path the routing fields are absent by construction unless the
 * caller asked for them (`keepRouteAnswer`); without that, the caller
 * short-circuits `route()`, so the answer is never read, and it is left
 * without a `parse_error` so nothing reports a decline the drafter never made. */
export function parseDraft(raw: string, opts: ParseDraftOptions = {}): [unknown, RouteAnswer] {
  const forcedType = opts.forcedType ?? null;
  const data = loads(raw);
  if (data === null) {
    const head = (raw ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, 80);
    return [
      "",
      RouteAnswer.parse({
        parse_error: head ? `reply is not a JSON object (starts ${JSON.stringify(head)})` : "the provider returned an empty reply",
      }),
    ];
  }

  const body = data["artifact"] ?? "";
  if (forcedType !== null) {
    if (!opts.keepRouteAnswer) return [coerceBody(body, forcedType), emptyAnswer()];
    const parsed = RouteAnswer.safeParse(replyFields(data));
    if (!parsed.success) return [coerceBody(body, forcedType), invalidAnswer(parsed.error)];
    // A probe reply that left keys out passed on defaults and read as a
    // considered "no". Here a fallback costs nothing, so it is unreadable.
    const missing = missingKeys(data);
    if (missing.length > 0) {
      return [
        coerceBody(body, forcedType),
        RouteAnswer.parse({ parse_error: `routing keys missing from reply: ${missing.join(", ")}`, missing_keys: missing }),
      ];
    }
    return [coerceBody(body, forcedType), parsed.data];
  }

  const parsed = RouteAnswer.safeParse(replyFields(data));
  if (!parsed.success) {
    return ["", invalidAnswer(parsed.error)];
  }
  // Still routed on the defaults: on a fresh pattern dropping the reply costs
  // more than the rule fallback. Recorded so the log shows it.
  return [coerceBody(body, null), { ...parsed.data, missing_keys: missingKeys(data) }];
}

/** The keys a routing answer is asked for, in prompt order. */
export const ROUTING_KEYS = [
  "trigger_event",
  "gate",
  "needs_own_context",
  "context_evidence",
  "capability_evidence",
  "no_artifact",
] as const;

function missingKeys(data: Record<string, unknown>): string[] {
  return ROUTING_KEYS.filter((k) => !Object.hasOwn(data, k));
}

/** The reply minus the keys it does not get to set. `parse_error` and
 * `missing_keys` describe our reading of the reply: a model echoing the schema
 * back could otherwise send an operator after a provider that worked. */
function replyFields(data: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === "artifact" || k === "parse_error" || k === "missing_keys") continue;
    fields[k] = v;
  }
  return fields;
}

const MAX_PARSE_ERROR_CHARS = 240;

/** A RouteAnswer naming the fields that failed, so an operator can see what
 * the model sent instead of a bare "ZodError". */
function invalidAnswer(error: ZodError): RouteAnswer {
  const issues = error.issues.map((i) => `${i.path.map(String).join(".") || "reply"}: ${i.message}`).join("; ");
  const chars = Array.from(`routing fields failed validation: ${issues}`);
  const text = chars.length > MAX_PARSE_ERROR_CHARS ? `${chars.slice(0, MAX_PARSE_ERROR_CHARS - 3).join("")}...` : chars.join("");
  return RouteAnswer.parse({ parse_error: text });
}

/** An object for a hook, text for every other type.
 *
 * Keyed on the body's own shape when the type is not yet final, because the
 * router can disagree with what the drafter proposed. A hook body is an object;
 * a SKILL.md, an agent definition and a rule bullet never parse as one. */
function coerceBody(body: unknown, forcedType: string | null): unknown {
  if (body !== null && typeof body === "object" && !Array.isArray(body)) return body;
  let cleaned = String(body ?? "").replace(THINK_RE, "").trim();
  const fenced = FENCE_RE.exec(cleaned);
  if (fenced) cleaned = fenced[1]!.trim();
  if (forcedType === "hook" || (forcedType === null && cleaned.startsWith("{"))) {
    try {
      const parsed: unknown = JSON.parse(cleaned);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // Fall back to the raw string: lint then reports "hook artifact must be a
      // JSON object" and gates the pattern out cleanly, which is the right
      // fail-closed outcome for an unreadable reply.
      return cleaned;
    }
  }
  return cleaned;
}

/** [accepted, reason]. Fails closed, and says so when no verdict was found: an
 * unreadable reply must stay distinguishable from a substantive rejection. */
export function parseVerdict(raw: string): [boolean, string] {
  const data = loads(raw);
  if (data === null) {
    const head = (raw ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, 150);
    return [false, head ? `no verdict: unparseable judge reply: ${head}` : "no verdict: empty judge reply"];
  }
  const verdict = String(data["verdict"] ?? "").trim().toLowerCase();
  const reason = String(data["reason"] ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, 300);
  if (["yes", "true", "accept", "accepted"].includes(verdict)) return [true, reason || "accepted"];
  if (["no", "false", "reject", "rejected"].includes(verdict)) return [false, reason || "rejected"];
  return [false, `no verdict: judge replied ${JSON.stringify(verdict)}`];
}
