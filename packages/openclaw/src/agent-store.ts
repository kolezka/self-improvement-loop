// One OpenClaw agent's session store, whichever engine it lives in.

import { connectPg, PgAgentStore, snapshotReader, type PgConnect } from "./pgstore.ts";
import { coldDir, decodeCold, loadCold } from "./cold.ts";
import type { Database } from "bun:sqlite";
import {
  agentStoreFile,
  checkSchema,
  coldArchive,
  decodeSessionRows,
  getWindow,
  listWindows,
  openStore,
  readStoreAnchor,
  sqliteReader,
  TranscriptDecodeError,
  type ColdArchive,
  type SessionReader,
  type StoreWindow,
} from "./store.ts";

/** One agent's session store, SQLite or Postgres, behind the calls the queue
 * makes. `prepare` reads one session completely, in one snapshot, so a step
 * under the session lock stays synchronous and OpenClaw cannot move the session
 * to cold storage between two of its queries. */
export interface AgentStore {
  engine: "sqlite" | "postgres";
  listWindows(sinceMs: number): Promise<StoreWindow[]>;
  getWindow(sessionId: string): Promise<StoreWindow | null>;
  /** The window is null for a session the store no longer lists. */
  prepare(sessionId: string): Promise<PreparedSession>;
  close(): Promise<void>;
}

export interface PreparedSession {
  reader: SessionReader;
  window: StoreWindow | null;
}

/** A decode error is kept for `events`: it belongs to the session, and the
 * caller handles it where it reads the events. */
function sqliteSession(db: Database, sessionId: string): PreparedSession & { cold: ColdArchive | null } {
  return db.transaction(() => {
    const live = sqliteReader(db);
    const source = live.source(sessionId);
    let events: Array<Record<string, unknown>> = [];
    let broken: TranscriptDecodeError | null = null;
    if (source.kind === "events" || source.kind === "deleted") {
      try {
        events = [...live.events(sessionId)];
      } catch (err) {
        if (!(err instanceof TranscriptDecodeError)) throw err;
        broken = err;
      }
    }
    const reader: SessionReader = {
      source: () => source,
      events: () => {
        if (broken !== null) throw broken;
        return events;
      },
    };
    return { reader, window: getWindow(db, sessionId), cold: coldArchive(db, sessionId) };
  })();
}

/** Add the archive files of a cold session to what the database said. A missing
 * file can mean OpenClaw restored the session in between, so the database is
 * read once more. */
async function withCold(read: () => Promise<PreparedSession & { cold: ColdArchive | null }>, dir: string): Promise<PreparedSession> {
  let session = await read();
  if (session.cold !== null && !loadCold(session.cold, dir)) {
    session = await read();
    if (session.cold !== null) loadCold(session.cold, dir);
  }
  const { cold, reader, window } = session;
  if (cold === null) return { reader, window };
  return {
    window,
    reader: {
      source: () => ({ kind: "cold" }),
      events: (id) => {
        const { offBranchFirst, rows } = decodeCold(id, cold);
        return decodeSessionRows(id, offBranchFirst, rows);
      },
    },
  };
}

/** Open an agent's store and check its schema. The SQLite file is always the
 * entry point: when its `openclaw_engine_anchor` names Postgres, the sessions
 * are read from that schema, and a missing DSN is a StoreUnavailableError. */
export async function openAgentStore(agentId: string, env: NodeJS.ProcessEnv, connect: PgConnect = connectPg): Promise<AgentStore> {
  const file = agentStoreFile(agentId, env);
  const cold = coldDir(agentId, env);
  const db = openStore(file);
  let anchor;
  try {
    anchor = readStoreAnchor(db, file);
    if (anchor.engine === "sqlite") checkSchema(db);
  } catch (err) {
    db.close();
    throw err;
  }
  if (anchor.engine === "sqlite") {
    return {
      engine: "sqlite",
      listWindows: async (since) => listWindows(db, since),
      getWindow: async (id) => getWindow(db, id),
      prepare: (id) => withCold(async () => sqliteSession(db, id), cold),
      close: async () => db.close(),
    };
  }
  db.close();
  const pg = await PgAgentStore.open(agentId, anchor, env, connect);
  return {
    engine: "postgres",
    listWindows: (since) => pg.listWindows(since),
    getWindow: (id) => pg.getWindow(id),
    prepare: (id) =>
      withCold(async () => {
        const snap = await pg.readSession(id);
        // The snapshot's own window: its events and transcript_updated_at match.
        return { reader: snapshotReader(snap), window: snap.window, cold: snap.cold ?? null };
      }, cold),
    close: () => pg.close(),
  };
}
