import { fsx, HumanFeedback } from "@sil/core";
import { listLessonsStrict } from "@sil/store";
import type { FeedbackArgs, PatternArgs, RefineArgs, RefineRequestArgs, WorldArgs } from "../args.ts";
import { submitRequest } from "./requests.ts";
import { cfgWorld } from "../cfg-world.ts";
import { deps } from "../deps.ts";

export function artifactsScorecards(args: WorldArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return deps.feedback.scorecards(world, cfg);
}

export function artifactsRebuild(args: WorldArgs) {
  const [cfg, world] = cfgWorld(args.world);
  const path = deps.feedback.rebuild(world, cfg);
  return { world: args.world, path };
}

export function feedbackAdd(args: FeedbackArgs) {
  const [, world] = cfgWorld(args.world);
  const hf = HumanFeedback.parse({
    ts: fsx.nowIso(),
    world: world.name,
    ref: args.ref,
    vote: args.vote,
    note: args.note,
  });
  const path = deps.feedback.recordHuman(hf);
  return { path, feedback: hf };
}

export function lessonsList(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  return listLessonsStrict(world.name);
}

// The reply is JSON-encoded twice on its way to the console (sil web's body,
// then the plugin's result), under the 262144 bytes OpenClaw passes on.
export const INBOX_MAX_BYTES = 200 * 1024;

export interface ConsoleInbox {
  world: string;
  /** Every lesson in the inbox, counted before any is left out. */
  total: number;
  /** Older lessons left out to fit the reply cap. */
  omitted: number;
  /** Newest first, only the fields the console shows. */
  lessons: { pattern: string; text: string }[];
}

function travelBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(JSON.stringify(value)), "utf8");
}

/** The inbox as the console reads it: the newest lessons that fit maxBytes,
 * with the full count. lessons.list stays the whole inbox for other callers. */
export function consoleInbox(world: string, all: { pattern: string; text: string }[], maxBytes = INBOX_MAX_BYTES): ConsoleInbox {
  const lessons = all.map(({ pattern, text }) => ({ pattern, text }));
  const page = (n: number): ConsoleInbox => ({ world, total: all.length, omitted: all.length - n, lessons: lessons.slice(0, n) });
  let lo = 0;
  let hi = lessons.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (travelBytes(page(mid)) <= maxBytes) lo = mid;
    else hi = mid - 1;
  }
  return page(lo);
}

export function lessonsInbox(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  return consoleInbox(world.name, listLessonsStrict(world.name));
}

// web console: preview and verify
export function artifactsPreview(args: PatternArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return deps.curriculum.previewArtifact(world, cfg, args.pattern);
}

export function artifactsVerify(args: PatternArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return deps.curriculum.verifyArtifact(world, cfg, args.pattern);
}
// end: web console: preview and verify

// web console: refine and escalated review
export function artifactsRefine(args: RefineArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return deps.review.refine(world, cfg, args.pattern, args.instruction, { reason: args.reason });
}
export function requestsRefine(args: RefineRequestArgs) {
  return submitRequest("refine", args);
}
