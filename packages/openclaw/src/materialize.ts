// Write one store session as an OpenClaw-format JSONL file under the sil state
// dir. The worker, critic and evidence pack read that file unchanged, and its
// mtime (transcript_updated_at) drives the worker's idle window.

import type { Database } from "bun:sqlite";
import { renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fsx, paths, SKIPPED_COLD_ARCHIVED } from "@sil/core";
import { readSessionEvents, sessionSource, type StoreWindow } from "./store.ts";

export const SKIPPED_NO_EVENTS = "no transcript events in the store";

export type MaterializeResult = { file: string; cwd: string; mtime_ms: number } | { skipped: string };

export function materializedFile(agentId: string, sessionId: string): string {
  return join(paths.stateDir(), "openclaw", "transcripts", paths.safeComponent(agentId), `${paths.safeComponent(sessionId)}.jsonl`);
}

export function materializeSession(db: Database, agentId: string, window: StoreWindow): MaterializeResult {
  const sessionId = window.session_id;
  const source = sessionSource(db, sessionId);
  if (source.kind === "cold-archived") return { skipped: SKIPPED_COLD_ARCHIVED };
  if (source.kind === "missing") return { skipped: SKIPPED_NO_EVENTS };
  if (window.transcript_updated_at === null) {
    throw new Error(`OpenClaw session ${sessionId} has no transcript_updated_at`);
  }

  // Decode everything before touching the file: a bad row must not leave a
  // partial transcript behind for the worker.
  const lines: string[] = [];
  let cwd: string | null = null;
  for (const event of readSessionEvents(db, sessionId)) {
    if (cwd === null && event["type"] === "session" && typeof event["cwd"] === "string" && event["cwd"] !== "") cwd = event["cwd"];
    lines.push(JSON.stringify(event));
  }
  if (cwd === null) throw new Error(`OpenClaw session ${sessionId} has no session header with a cwd`);

  const file = materializedFile(agentId, sessionId);
  fsx.ensureDir(join(file, ".."));
  const tmp = `${file}.tmp`;
  try {
    writeFileSync(tmp, `${lines.join("\n")}\n`, "utf8");
    const at = new Date(window.transcript_updated_at);
    utimesSync(tmp, at, at);
    renameSync(tmp, file);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
  return { file, cwd, mtime_ms: window.transcript_updated_at };
}
