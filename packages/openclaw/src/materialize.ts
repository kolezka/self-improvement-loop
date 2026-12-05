// Write one store session as an OpenClaw-format JSONL file under the sil state
// dir. The worker, critic and evidence pack read that file unchanged, and its
// mtime (transcript_updated_at) drives the worker's idle window.

import { Database } from "bun:sqlite";
import { chmodSync, mkdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fsx, paths, SKIPPED_COLD_ARCHIVED } from "@sil/core";
import { sqliteReader, TranscriptDecodeError, type SessionReader, type StoreWindow } from "./store.ts";

export const SKIPPED_NO_EVENTS = "no transcript events in the store";

export type MaterializeResult = { file: string; cwd: string; mtime_ms: number } | { skipped: string };

export function materializedFile(agentId: string, sessionId: string): string {
  return join(paths.stateDir(), "openclaw", "transcripts", paths.safeComponent(agentId), `${paths.safeComponent(sessionId)}.jsonl`);
}

/** Must run under the session lock (queue.ts withSessionLock): the compare
 * against the published file and the rename are one decision. */
export function materializeSession(store: Database | SessionReader, agentId: string, window: StoreWindow): MaterializeResult {
  const reader = store instanceof Database ? sqliteReader(store) : store;
  const sessionId = window.session_id;
  const source = reader.source(sessionId);
  if (source.kind === "cold-archived") return { skipped: SKIPPED_COLD_ARCHIVED };
  if (source.kind === "missing") return { skipped: SKIPPED_NO_EVENTS };
  if (window.transcript_updated_at === null) {
    throw new TranscriptDecodeError(sessionId, 0, "session window has no transcript_updated_at");
  }

  // Decode everything before touching the file: a bad row must not leave a
  // partial transcript behind for the worker.
  const lines: string[] = [];
  let cwd: string | null = null;
  for (const event of reader.events(sessionId)) {
    if (cwd === null && event["type"] === "session" && typeof event["cwd"] === "string" && event["cwd"] !== "") cwd = event["cwd"];
    lines.push(JSON.stringify(event));
  }
  if (cwd === null) throw new TranscriptDecodeError(sessionId, 0, "no session header with a cwd");

  const file = materializedFile(agentId, sessionId);
  const agentDir = dirname(file);
  const root = dirname(agentDir);
  fsx.ensureDir(dirname(root));
  // Transcripts hold the user's prompts and tool output: owner only. The
  // parent stays as is, since the plugin's delivery cache lives there.
  for (const dir of [root, agentDir]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }
  // Publish only a snapshot newer than the one on disk. The caller holds the
  // session lock, so a scan that read the window before a newer session_end
  // cannot rename its older file over the newer one, and an unchanged scan
  // leaves the file (and the inode the worker may be reading) alone.
  const current = mtimeIfPresent(file);
  if (current !== null && current >= window.transcript_updated_at) {
    chmodSync(file, 0o600);
    return { file, cwd, mtime_ms: current };
  }
  // Per process: scan and session_end can materialize the same session at
  // once, and a shared temp name lets one rename the other's half written file.
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(tmp, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
    const at = new Date(window.transcript_updated_at);
    utimesSync(tmp, at, at);
    renameSync(tmp, file);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
  return { file, cwd, mtime_ms: window.transcript_updated_at };
}

function mtimeIfPresent(file: string): number | null {
  try {
    return statSync(file).mtimeMs;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}
