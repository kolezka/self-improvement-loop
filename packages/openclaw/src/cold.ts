// OpenClaw's cold storage. After `session.maintenance.coldStorage.afterDays`
// OpenClaw moves a session's events into zstd JSONL archives and empties
// event_json and event_zstd of the rows it leaves in transcript_events, so a
// cold session must be recognized before those rows are read.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { agentStoreFile, StoreUnavailableError, TranscriptDecodeError, type ColdArchive, type ColdPiece, type EventRow } from "./store.ts";

const ARCHIVE_NAME = /^[a-f0-9]{64}\.jsonl\.zst$/;

export function coldDir(agentId: string, env: NodeJS.ProcessEnv = process.env): string {
  return join(dirname(dirname(agentStoreFile(agentId, env))), "sessions", "cold");
}

/** Read the archive files. False when one is missing: OpenClaw removes the file
 * of a session it restores, so the caller can look at the store again. An
 * unreadable directory says nothing about the session. */
export function loadCold(cold: ColdArchive, dir: string): boolean {
  if (cold.storage !== "file") return true;
  let complete = true;
  for (const piece of cold.pieces) {
    if (!ARCHIVE_NAME.test(piece.archive_name)) continue; // decodeCold reports it
    try {
      piece.archive_blob = readFileSync(join(dir, piece.archive_name));
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" || !existsSync(dir)) throw new StoreUnavailableError(`OpenClaw cold storage ${dir} cannot be read: ${code ?? String(err)}`);
      complete = false;
    }
  }
  return complete;
}

/** The rows transcript_events and session_transcript_active_events held, in the
 * shape decodeSessionRows takes. */
export function decodeCold(sessionId: string, cold: ColdArchive): { offBranchFirst: EventRow | null; rows: Array<EventRow & { pointer?: number }> } {
  const events: EventRow[] = [];
  const active: Array<{ position: number; seq: number }> = [];
  for (const piece of cold.pieces) {
    const before = events.length;
    for (const record of pieceRecords(sessionId, cold.generation, piece)) {
      const row = record["row"] as Record<string, unknown> | undefined;
      if (record["kind"] === "event") events.push({ seq: Number(row?.["seq"]), event_json: String(row?.["event_json"]), event_zstd: null });
      else if (record["kind"] === "active") active.push({ position: Number(row?.["active_position"]), seq: Number(row?.["event_seq"]) });
    }
    if (events.length - before !== piece.event_count || events.at(-1)?.seq !== piece.last_seq) {
      throw new TranscriptDecodeError(sessionId, piece.last_seq, `cold archive ${piece.archive_name} does not hold the events the store lists`);
    }
  }
  if (events.length !== cold.event_count) {
    throw new TranscriptDecodeError(sessionId, events.at(-1)?.seq ?? 0, `cold archives hold ${events.length} of ${cold.event_count} events`);
  }
  events.sort((a, b) => a.seq - b.seq);
  if (active.length === 0) return { offBranchFirst: null, rows: events };
  const bySeq = new Map(events.map((e) => [e.seq, e]));
  const onBranch = new Set(active.map((a) => a.seq));
  active.sort((a, b) => a.position - b.position);
  const rows = active.map(({ seq }) => {
    const event = bySeq.get(seq);
    if (event === undefined) throw new TranscriptDecodeError(sessionId, seq, "active branch points at a missing event");
    return event;
  });
  return { offBranchFirst: events.find((e) => !onBranch.has(e.seq)) ?? null, rows };
}

function pieceRecords(sessionId: string, generation: string, piece: ColdPiece): Array<Record<string, unknown>> {
  const fail = (detail: string) => new TranscriptDecodeError(sessionId, 0, `cold archive ${JSON.stringify(piece.archive_name)}: ${detail}`);
  if (!ARCHIVE_NAME.test(piece.archive_name)) throw fail("unexpected name");
  const blob = piece.archive_blob;
  if (blob === null) throw fail("missing");
  if (blob.byteLength !== piece.archive_bytes || createHash("sha256").update(blob).digest("hex") !== piece.archive_sha256) throw fail("size or checksum does not match the store");
  let records: Array<Record<string, unknown>>;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Bun.zstdDecompressSync(blob));
    records = text.split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as Record<string, unknown>);
  } catch (err) {
    throw fail((err as Error).message);
  }
  const header = records[0];
  if (header?.["kind"] !== "header" || header["version"] !== 1) throw fail("unknown format");
  if (header["sessionId"] !== sessionId || header["generation"] !== generation) throw fail("belongs to another session or generation");
  return records;
}
