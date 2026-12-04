// Inbox lesson selection and rules block extraction, with the filesystem
// lifted out. apps/hook/src/lessons.ts does the reading and the delivery
// bookkeeping; everything that decides *which* lessons go out lives here so
// the sandboxed hooks module can run the same selection.

import { RULE_END, RULE_START } from "./consts.ts";

export interface Lesson {
  id: string;
  pattern?: string;
  text?: string;
  created?: string;
  repo?: string;
  deliveries?: number;
  [key: string]: unknown;
}

/** One inbox file the caller already stat'ed and parsed. `stem` is the file
 * name without ".json"; `raw` is undefined when the file was unparseable. */
export interface LessonCandidate {
  path: string;
  stem: string;
  mtimeMs: number;
  raw: unknown;
}

export const LESSON_ARCHIVE_AT_DELIVERIES = 5;

// The rules block is a handful of lines. Anything above this is not a rules
// file, and reading it on the hook's hot path is time a session cannot
// afford. Shared so the command hook and the sandboxed module read the same
// cap instead of two copies that can drift.
export const MAX_RULES_BYTES = 256 * 1024;

// A lesson is the critic's own text from one transcript, never reviewed by a
// human. The caps keep it one bounded line in a later session's context.
export const LESSON_TEXT_MAX_CHARS = 300;
export const LESSON_LABEL_MAX_CHARS = 80;

/** One line, whitespace collapsed, cut to `max` chars ending in "...". */
function oneLine(v: unknown, max: number): string {
  const text = (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/[\s\u0085]+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

/** The injected line. It says the text is unreviewed and names the
 * reflection it came from, so a reader can check the evidence first. */
export function formatLesson(lesson: Lesson): string {
  const pattern = oneLine(lesson["pattern"], LESSON_LABEL_MAX_CHARS) || "unknown";
  const reflection = oneLine(lesson["reflection_id"] ?? lesson["id"], LESSON_LABEL_MAX_CHARS) || "unknown";
  const text = oneLine(lesson["text"], LESSON_TEXT_MAX_CHARS);
  return `Lesson (unreviewed, ${pattern}, reflection ${reflection}): ${text}`;
}

/** Whether a world's inbox lessons may be injected into sessions. The one
 * place `lessons_delivery` is decided, so the command hook and the sandboxed
 * module cannot disagree. Absent means "inject" (a snapshot written before
 * the option existed); any value other than "inject" fails closed. */
export function lessonsDeliverable(world: { lessons_delivery?: unknown }): boolean {
  return world.lessons_delivery === undefined || world.lessons_delivery === "inject";
}

/** Whether a world's rules file is eligible for live injection right now.
 *
 * Pure: the caller stats the path itself, through whichever filesystem
 * interface it has (node:fs for the command hook, `$.fs` for the sandboxed
 * module, nothing at all for a verify/preview check that only wants the
 * same decision without reading the file), and passes the result in. `stat`
 * is null when the path does not exist, could not be read, or was never
 * checked. This is the one place `rules_inject` and the size cap are
 * decided, so a reader that claims an artifact is "live" and the hook that
 * actually injects it can never disagree. */
export function rulesInjectable(
  world: { rules_inject?: boolean; rules_file?: string | null },
  stat: { isFile: boolean; size: number } | null,
): boolean {
  if (world.rules_inject === false) return false;
  if (!world.rules_file) return false;
  if (!stat || !stat.isFile) return false;
  return stat.size <= MAX_RULES_BYTES;
}

/** The text between RULE_START and RULE_END, trimmed. "" when either marker
 * is missing or the end marker precedes the start. */
export function rulesBlockFrom(text: string): string {
  const start = text.indexOf(RULE_START);
  const end = text.indexOf(RULE_END);
  if (start === -1 || end === -1 || end <= start) return "";
  return text.slice(start + RULE_START.length, end).trim();
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Undelivered lessons, newest `created` first, capped at `limit`. Pure: the
 * caller marks them delivered afterwards. A lesson is skipped when its file
 * stem or its id is already delivered, when it predates `minMtime`, when it
 * does not parse to an object, when it has no usable id, or when it names a
 * repo that does not own the cwd. */
export function selectLessons(
  candidates: LessonCandidate[],
  delivered: ReadonlySet<string>,
  cwdUnderRepo: (repo: string) => boolean,
  limit: number,
  minMtime: number | null,
): Array<{ obj: Lesson; path: string }> {
  const chosen: Array<{ obj: Lesson; path: string }> = [];
  for (const candidate of candidates) {
    if (delivered.has(candidate.stem)) continue;
    if (minMtime !== null && candidate.mtimeMs < minMtime) continue;
    const raw = candidate.raw;
    if (!isRecord(raw)) continue;
    const id = typeof raw["id"] === "string" ? raw["id"] : raw["id"] != null ? String(raw["id"]) : "";
    if (!id || delivered.has(id)) continue;
    const repo = raw["repo"];
    // "" is a repo restriction too, not "no repo": cwdUnder never matches it.
    if (typeof repo === "string" && !cwdUnderRepo(repo)) continue;
    chosen.push({ obj: raw as Lesson, path: candidate.path });
  }

  chosen.sort((a, b) => {
    const ca = String(a.obj["created"] ?? "");
    const cb = String(b.obj["created"] ?? "");
    return ca < cb ? 1 : ca > cb ? -1 : 0;
  });
  return chosen.slice(0, limit);
}
