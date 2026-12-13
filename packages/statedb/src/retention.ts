// Retention on log_records: usage compaction and the per-stream trims the
// worker runs. Each export is one operation with plain inputs and outputs, so
// a second storage backend can implement the same contract.

import type { Database, SQLQueryBindings } from "bun:sqlite";
import { deriveUnderived, hasUnderived } from "./log-row.ts";
import { openState } from "./open.ts";
import type { Stream } from "./streams.ts";

/** Most rows one DELETE removes, so a hook waits on one chunk, never a whole pass. */
export const TRIM_CHUNK_ROWS = 1000;

/** Run a chunked DELETE until it deletes nothing, each run in its own
 * BEGIN IMMEDIATE. Returns the rows deleted. */
function deleteInChunks(db: Database, sql: string, args: SQLQueryBindings[]): number {
  const statement = db.query(sql);
  let total = 0;
  for (;;) {
    db.run("BEGIN IMMEDIATE");
    let deleted: number;
    try {
      deleted = statement.run(...args).changes;
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
    if (deleted === 0) return total;
    total += deleted;
  }
}

/** The ids of the candidate rows `sql` returns (id, body) that are safe to
 * delete: every row except one of a synced world above its floor. Rows are
 * streamed and only ids kept.
 * The world is read with JSON.parse, exactly as the exporter reads it, so a
 * duplicated `world` key resolves to the last one. */
function exportedOrUnsynced(db: Database, sql: string, args: SQLQueryBindings[], floors: ReadonlyMap<string, number>): number[] {
  const ids: number[] = [];
  for (const row of db.query(sql).iterate(...args) as IterableIterator<{ id: number; body: string }>) {
    const world = (JSON.parse(row.body) as Record<string, unknown>)["world"];
    const floor = typeof world === "string" ? floors.get(world) : undefined;
    if (floor === undefined || row.id <= floor) ids.push(row.id);
  }
  return ids;
}

// Rows compaction deletes: hook_run rows, rows with no string ts, and rows
// past the cutoff that are not the newest of their (world, ref) by ts (ties to
// the higher id). Scorecards read that newest ts as last_used, so it stays
// whatever its age. ref and kind are the derived columns (log-row.ts), never
// json_extract, which takes the first of a duplicated key; withDerivedColumns
// fills any row an older writer left without them first. Bodies are selected
// only when a world syncs.
const compactCandidatesSql = (columns: "id" | "id, body"): string => `
SELECT ${columns} FROM log_records WHERE stream = 'usage_events' AND (
  kind = 'hook_run'
  OR ts IS NULL
  OR (ts < ?1 AND id NOT IN (
    SELECT id FROM (
      SELECT id, row_number() OVER (PARTITION BY world, ref ORDER BY ts DESC, id DESC) AS rank
      FROM log_records
      WHERE stream = 'usage_events' AND ts IS NOT NULL AND kind IS NOT 'hook_run'
    ) WHERE rank = 1
  ))
)
ORDER BY id`;

/** Ids of the usage events compaction may delete, ascending: hook_run rows,
 * rows with no ts, and rows with ts before `cutoff` (ISO) that are not the
 * newest of their (world, ref). With `floors` non-empty (synced world to its
 * exported floor), a row of a synced world is kept unless its id is at or
 * below that floor. Deletes nothing; opening the handle may still create,
 * migrate or import. */
export function usageCompactionCandidates(cutoff: string, floors: ReadonlyMap<string, number>): number[] {
  const db = openState();
  return withDerivedColumns(db, () =>
    floors.size === 0
      ? (db.query(compactCandidatesSql("id")).all(cutoff) as { id: number }[]).map((r) => r.id)
      : exportedOrUnsynced(db, compactCandidatesSql("id, body"), [cutoff], floors),
  );
}

/** Snapshot attempts before the read runs under the write lock instead. */
const DERIVE_ATTEMPTS = 3;

/** Run `read` on a view in which every row has its ref and kind. A schema 4
 * process still holding a handle opened before the v5 migration inserts rows
 * without them (cols NULL), so those are derived first, in a short BEGIN
 * IMMEDIATE, and `read` runs in a read snapshot that holds none. If such a
 * writer keeps racing in, the last attempt derives and reads under one write
 * lock. Old writers are never refused: hooks must not block. */
function withDerivedColumns<T>(db: Database, read: () => T): T {
  const what = "the usage log cannot be compacted";
  for (let attempt = 1; ; attempt++) {
    const last = attempt >= DERIVE_ATTEMPTS;
    db.run("BEGIN IMMEDIATE");
    try {
      deriveUnderived(db, what);
      const out = last ? read() : undefined;
      db.run("COMMIT");
      if (last) return out as T;
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
    // A deferred BEGIN: the first SELECT fixes the snapshot `read` sees too (WAL).
    db.run("BEGIN");
    try {
      if (!hasUnderived(db)) {
        const out = read();
        db.run("COMMIT");
        return out;
      }
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
  }
}

// Nudge fires past the newest `bound`, with their bodies, read outside any write transaction.
const NUDGE_TRIM_CANDIDATES_SQL = `
SELECT id, body FROM log_records WHERE stream = 'nudge_fires' AND id NOT IN (
  SELECT id FROM log_records WHERE stream = 'nudge_fires' ORDER BY id DESC LIMIT ?1
)
ORDER BY id`;

/** Ids of nudge fires past the newest `keep`, ascending, minus those of a
 * world in `floors` whose id is above its exported floor. Deletes nothing;
 * opening the handle may still create, migrate or import. */
export function nudgeFireTrimCandidates(keep: number, floors: ReadonlyMap<string, number>): number[] {
  return exportedOrUnsynced(openState(), NUDGE_TRIM_CANDIDATES_SQL, [keep], floors);
}

/** Delete rows of `stream` by id, TRIM_CHUNK_ROWS per BEGIN IMMEDIATE, in
 * the order given. Returns the rows deleted. */
export function deleteRecordIds(stream: Stream, ids: readonly number[]): number {
  const db = openState();
  const statement = db.query("DELETE FROM log_records WHERE stream = ?2 AND id IN (SELECT value FROM json_each(?1))");
  let total = 0;
  for (let at = 0; at < ids.length; at += TRIM_CHUNK_ROWS) {
    db.run("BEGIN IMMEDIATE");
    try {
      total += statement.run(JSON.stringify(ids.slice(at, at + TRIM_CHUNK_ROWS)), stream).changes;
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
  }
  return total;
}

// Rows past the newest `bound` of one stream (and one world), oldest first.
const trimSql = (perWorld: boolean): string => {
  const where = perWorld ? "stream = ?1 AND world = ?2" : "stream = ?1";
  return `
DELETE FROM log_records WHERE id IN (
  SELECT id FROM log_records WHERE ${where} AND id NOT IN (
    SELECT id FROM log_records WHERE ${where} ORDER BY id DESC LIMIT ?3
  )
  ORDER BY id LIMIT ${TRIM_CHUNK_ROWS}
)`;
};

/** Delete the rows of `stream` (of `world` only, when not null) past the
 * newest `keep` by id, oldest first, TRIM_CHUNK_ROWS per BEGIN IMMEDIATE,
 * until none are left. Returns the rows deleted. */
export function trimStream(stream: Stream, world: string | null, keep: number): number {
  return deleteInChunks(openState(), trimSql(world !== null), [stream, world, keep]);
}

/** The distinct non-null worlds that have rows in `stream`, in no set order. */
export function streamWorlds(stream: Stream): string[] {
  return (openState().query("SELECT DISTINCT world FROM log_records WHERE stream = ? AND world IS NOT NULL").all(stream) as { world: string }[]).map((r) => r.world);
}
