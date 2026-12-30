import { fsx, ValidationError, type QueueEntry } from "@sil/core";
import { SECRET_RE } from "@sil/curriculum";
import { isHidden, listQueueStrict, listReflectionHeadsStrict, loadEntryStrict, loadQueueCleared, setQueueCleared, type Bucket } from "@sil/store";
import { storeAgentOf, StoreUnavailableError, TranscriptDecodeError, TranscriptStores } from "@sil/openclaw";
import { iterEvidenceRecords, readEvidenceRecordsStrict, type TranscriptRead } from "@sil/transcript";
import type { ClearArgs, QueueListArgs, SessionArgs, WorldArgs, WorldFilterArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";
import { deps } from "../deps.ts";
import { spawnCli } from "../spawn.ts";

// SECRET_RE has no "g" flag (it is used as a one-shot test elsewhere), so a
// global copy is needed here to replace every match, not just the first.
const SECRET_RE_GLOBAL = new RegExp(SECRET_RE.source, SECRET_RE.flags.includes("g") ? SECRET_RE.flags : `${SECRET_RE.flags}g`);

/** A transcript preview can carry raw command output; redact anything that
 * looks like a key, token or password before it leaves the server. */
function redactSecrets(text: string): string {
  return text.replace(SECRET_RE_GLOBAL, "[redacted]");
}

const QUEUE_LIST_CAP = 200;

function byLastStopDesc(a: { last_stop: string }, b: { last_stop: string }): number {
  return a.last_stop < b.last_stop ? 1 : a.last_stop > b.last_stop ? -1 : 0;
}

// Strict: a list read as the whole queue must not drop what it cannot read.
// A world, when given, filters before the cap so another world's newer rows
// cannot push this world's out of the list.
function rows(bucket: Bucket, world: string | undefined) {
  const all = listQueueStrict(bucket);
  return world === undefined ? all : all.filter((e) => e.world === world);
}

function capped(bucket: Bucket, world: string | undefined) {
  return [...rows(bucket, world)].sort(byLastStopDesc).slice(0, QUEUE_LIST_CAP);
}

// web console: history and queue ops
/** Entries not hidden by the bucket's clear cutoff, capped after hiding: the
 * cap bounds what the console renders, hidden counts the whole bucket. */
function visibleCapped(bucket: Bucket, clearedBefore: string | null, world: string | undefined): { visible: ReturnType<typeof listQueueStrict>; hidden: number } {
  const all = rows(bucket, world);
  const shown = all.filter((e) => !isHidden(e, clearedBefore));
  return { visible: shown.sort(byLastStopDesc).slice(0, QUEUE_LIST_CAP), hidden: all.length - shown.length };
}

export function queueList(args: QueueListArgs) {
  const cleared = loadQueueCleared();
  const done = visibleCapped("done", cleared.done, args.world);
  const failed = visibleCapped("failed", cleared.failed, args.world);
  return {
    pending: capped("pending", args.world),
    done: done.visible,
    failed: failed.visible,
    hidden: { done: done.hidden, failed: failed.hidden },
    cleared,
    // Names the world the reply was held to, so a caller can tell it apart
    // from an installation-wide one.
    ...(args.world === undefined ? {} : { world: args.world }),
  };
}

export function queueClear(args: ClearArgs) {
  return setQueueCleared(args.bucket, fsx.nowIso());
}

export function queueUnclear(args: ClearArgs) {
  return setQueueCleared(args.bucket, null);
}
// end: web console: history and queue ops

export function queueSkip(args: SessionArgs) {
  return { session_id: args.session_id, skipped: deps.worker.skipSession(args.session_id) };
}

const TRANSCRIPT_MESSAGE_LIMIT = 40;
const TRANSCRIPT_TEXT_MAX_CHARS = 2000;
const DETAIL_BUCKETS: Bucket[] = ["pending", "done", "failed"];

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** The length a tool_result's text would have if built the way messageText
 * used to (each text block joined with "\n"), without ever building that
 * string: a large tool result is only ever measured here, never copied. */
function toolResultCharCount(content: unknown): number {
  if (typeof content === "string") return content.length;
  if (!Array.isArray(content)) return 0;
  const lengths = content.map((x) => (asRecord(x)?.["type"] === "text" ? String(asRecord(x)?.["text"] ?? "").length : 0));
  const separators = Math.max(0, lengths.length - 1); // one "\n" between each block
  return lengths.reduce((sum, n) => sum + n, 0) + separators;
}

/** Readable text for one transcript record: joined text blocks, plus a short
 * marker for a tool use or its result so the preview is not just prose. */
function messageText(rec: Record<string, unknown>): string {
  const message = asRecord(rec["message"]) ?? {};
  const content = message["content"];
  if (typeof content === "string") return redactSecrets(content);
  if (!Array.isArray(content)) return "";
  const parts: string[] = [];
  for (const block of content) {
    const b = asRecord(block);
    if (!b) continue;
    if (b["type"] === "text") parts.push(String(b["text"] ?? ""));
    else if (b["type"] === "tool_use") parts.push(`[tool_use: ${String(b["name"] ?? "")}]`);
    else if (b["type"] === "tool_result") {
      // Command output can carry anything, secrets included, and is not
      // useful as a queue preview anyway: report its size, never its text.
      // Summed directly rather than joined into one string just to measure
      // it: a large tool result should not cost a second full copy here.
      parts.push(`[tool_result: ${toolResultCharCount(b["content"])} chars${b["is_error"] ? " error" : ""}]`);
    }
  }
  return redactSecrets(parts.join("\n").trim());
}

/** The last `limit` user/assistant messages with actual text: hook
 * attachments, ai-title lines and empty tool-only turns are not a message. */
function transcriptMessages(records: Record<string, unknown>[], limit: number, maxChars: number): { role: string; text: string; ts: string | null }[] {
  const out: { role: string; text: string; ts: string | null }[] = [];
  for (const rec of records) {
    if (rec["type"] !== "user" && rec["type"] !== "assistant") continue;
    const text = messageText(rec).trim();
    if (!text) continue;
    const message = asRecord(rec["message"]) ?? {};
    const role = typeof message["role"] === "string" ? (message["role"] as string) : String(rec["type"]);
    const ts = typeof rec["timestamp"] === "string" ? (rec["timestamp"] as string) : null;
    out.push({ role, text: text.length > maxChars ? text.slice(0, maxChars) : text, ts });
  }
  return out.slice(-limit);
}

/** The preview's records, or why there are none. The store's error text names
 * schemas and hosts, so only its kind is shown. */
async function readTranscript(entry: QueueEntry): Promise<TranscriptRead> {
  const agent = storeAgentOf(entry);
  if (agent === null) return readEvidenceRecordsStrict(entry.transcript_path);
  const stores = new TranscriptStores();
  try {
    const read = await stores.read(agent, entry.session_id);
    if ("skipped" in read) return { ok: false, reason: read.skipped.replace(/^skipped: /, "") };
    return { ok: true, records: [...iterEvidenceRecords(read.events)] };
  } catch (err) {
    if (err instanceof TranscriptDecodeError) return { ok: false, reason: "transcript malformed in the OpenClaw store" };
    if (err instanceof StoreUnavailableError) return { ok: false, reason: "transcript unreadable: the OpenClaw store is unavailable" };
    throw err;
  } finally {
    await stores.close();
  }
}

export async function queueDetail(args: SessionArgs) {
  for (const bucket of DETAIL_BUCKETS) {
    const entry = loadEntryStrict(bucket, args.session_id);
    if (!entry) continue;
    const reflectionIds = listReflectionHeadsStrict(entry.world)
      .filter((r) => r.session_id === entry.session_id)
      .map((r) => r.id);
    // One read supplies both the messages and, when it fails, the reason:
    // never an empty transcript with no reason.
    const read = await readTranscript(entry);
    return {
      bucket,
      entry,
      reflection_ids: reflectionIds,
      transcript: read.ok ? transcriptMessages(read.records, TRANSCRIPT_MESSAGE_LIMIT, TRANSCRIPT_TEXT_MAX_CHARS) : null,
      transcript_reason: read.ok ? null : read.reason,
    };
  }
  throw new ValidationError(`unknown session: ${JSON.stringify(args.session_id)}`);
}

export function workerStatus(args: WorldFilterArgs) {
  return deps.worker.status(args.world);
}

export function loopRun(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  return spawnCli(["worker", "--once", "--world", world.name], "worker");
}
