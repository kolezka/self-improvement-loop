// Read OpenClaw transcripts where OpenClaw keeps them. The queue entry of a
// store session names the session, not a file: the worker and the queue view
// read the store at the moment they need the transcript, and sil keeps no copy.

import { dirname, join } from "node:path";
import { paths, SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX, type QueueEntry } from "@sil/core";
import { openAgentStore, type AgentStore } from "./agent-store.ts";
import type { PgConnect } from "./pgstore.ts";
import { StoreUnavailableError, TranscriptDecodeError, type SessionReader, type StoreWindow } from "./store.ts";

export const SKIPPED_NO_EVENTS = "no transcript events in the store";

/** OpenClaw deleted the session and its own archive of it has expired too. */
export const SKIPPED_NOT_KEPT = `${SKIPPED_TRANSCRIPT_UNAVAILABLE_PREFIX}no longer in the OpenClaw store or its archive`;

const REF = /^openclaw:\/\/([A-Za-z0-9][A-Za-z0-9._-]*)\/[^/]+$/;

/** What `transcript_path` holds for a store session. */
export function transcriptRef(agentId: string, sessionId: string): string {
  return `openclaw://${agentId}/${encodeURIComponent(sessionId)}`;
}

/** The agent whose store holds the entry's transcript, or null when
 * transcript_path is a real file. Up to 1.12.7 sil wrote a copy to
 * `<state>/openclaw/transcripts/<agent>/<session>.jsonl` and queued that path;
 * those entries are read from the store as well. */
export function storeAgentOf(entry: Pick<QueueEntry, "transcript_path">): string | null {
  const ref = REF.exec(entry.transcript_path);
  if (ref) return ref[1]!;
  const agentDir = dirname(entry.transcript_path);
  if (dirname(agentDir) !== join(paths.stateDir(), "openclaw", "transcripts")) return null;
  return agentDir.slice(dirname(agentDir).length + 1);
}

export type DecodedSession = { events: Array<Record<string, unknown>>; cwd: string; updated_at: number } | { skipped: string };

/** Decode one live session completely, so a bad row fails the session instead
 * of cutting its transcript short. */
export function decodeSession(reader: SessionReader, window: StoreWindow): DecodedSession {
  const sessionId = window.session_id;
  const source = reader.source(sessionId);
  if (source.kind !== "events" && source.kind !== "cold") return { skipped: SKIPPED_NO_EVENTS };
  if (window.transcript_updated_at === null) {
    throw new TranscriptDecodeError(sessionId, 0, "session window has no transcript_updated_at");
  }
  const events = [...reader.events(sessionId)];
  const header = events.find((e) => e["type"] === "session" && typeof e["cwd"] === "string" && e["cwd"] !== "");
  if (header === undefined) throw new TranscriptDecodeError(sessionId, 0, "no session header with a cwd");
  return { events, cwd: header["cwd"] as string, updated_at: window.transcript_updated_at };
}

/** `updated_at` is null for a session OpenClaw deleted: it cannot change. */
export type StoredTranscript = { events: Array<Record<string, unknown>>; updated_at: number | null } | { skipped: string };

export interface TranscriptStoreOptions {
  env?: NodeJS.ProcessEnv;
  /** Opens the Postgres connection of a Postgres-backed agent. Tests inject one. */
  pgConnect?: PgConnect;
}

/** The agent stores one worker pass or one queue view reads, each opened on
 * first use. `read` throws TranscriptDecodeError when the session itself is
 * broken and StoreUnavailableError for everything that says nothing about it
 * (no store, no DSN, a lost connection, a changed schema). */
export class TranscriptStores {
  private readonly stores = new Map<string, AgentStore>();

  constructor(private readonly opts: TranscriptStoreOptions = {}) {}

  async read(agentId: string, sessionId: string): Promise<StoredTranscript> {
    const reused = this.stores.has(agentId);
    try {
      return await this.readOnce(agentId, sessionId);
    } catch (err) {
      if (err instanceof TranscriptDecodeError) throw err;
      await this.drop(agentId);
      // A connection can die while the critic runs between two reads.
      if (reused) return this.readFresh(agentId, sessionId);
      throw unavailable(agentId, err);
    }
  }

  async close(): Promise<void> {
    for (const agentId of [...this.stores.keys()]) await this.drop(agentId);
  }

  private async readFresh(agentId: string, sessionId: string): Promise<StoredTranscript> {
    try {
      return await this.readOnce(agentId, sessionId);
    } catch (err) {
      if (err instanceof TranscriptDecodeError) throw err;
      await this.drop(agentId);
      throw unavailable(agentId, err);
    }
  }

  private async readOnce(agentId: string, sessionId: string): Promise<StoredTranscript> {
    let store = this.stores.get(agentId);
    if (store === undefined) {
      store = await openAgentStore(agentId, this.opts.env ?? process.env, this.opts.pgConnect);
      this.stores.set(agentId, store);
    }
    const { reader, window } = await store.prepare(sessionId);
    const source = reader.source(sessionId);
    if (source.kind === "missing") return { skipped: SKIPPED_NOT_KEPT };
    return { events: [...reader.events(sessionId)], updated_at: source.kind === "deleted" ? null : (window?.transcript_updated_at ?? null) };
  }

  private async drop(agentId: string): Promise<void> {
    const store = this.stores.get(agentId);
    this.stores.delete(agentId);
    await store?.close().catch(() => undefined);
  }
}

function unavailable(agentId: string, err: unknown): StoreUnavailableError {
  if (err instanceof StoreUnavailableError) return err;
  return new StoreUnavailableError(`agent ${agentId}: ${err instanceof Error ? err.message : String(err)}`);
}
