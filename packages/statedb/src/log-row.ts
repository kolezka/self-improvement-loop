// The derived columns of a log_records row, and SQLite's one insert of such a
// row. Both backends derive ts, world, ref and kind here, in JS, from the
// stored body as JSON.parse reads it (design 3.2 item 3): the last value of a
// duplicated key, null for a non-string value. SQL never reads these fields
// out of the body.

import type { Database } from "bun:sqlite";
import { StateWriteError } from "@sil/core/errors";

export interface Derived {
  ts: string | null;
  world: string | null;
  ref: string | null;
  kind: string | null;
}

const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** A body as it will be stored and the object it parses to. Only `fromText`
 * and `fromRecord` make one, so the columns cannot come from anything else. */
export class StoredRecord {
  private constructor(
    readonly body: string,
    readonly value: Record<string, unknown>,
  ) {}

  /** A line read from a file or bundle, stored exactly as given. */
  static fromText(text: string): StoredRecord | "not JSON" | "not a JSON object" {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return "not JSON";
    }
    return isObject(value) ? new StoredRecord(text, value) : "not a JSON object";
  }

  /** An object a process writes: serialized once, and the columns come from
   * the parse of that text, so a toJSON that rewrites a field is honored.
   * Throws StateWriteError when the serialized form is not a JSON object, or
   * with the serializer's own message when serializing throws (a toJSON that
   * throws, a BigInt, a cycle). */
  static fromRecord(record: unknown): StoredRecord {
    let body: string | undefined;
    try {
      body = isObject(record) ? JSON.stringify(record) : undefined;
    } catch (error) {
      throw new StateWriteError(error instanceof Error ? error.message : String(error));
    }
    const stored = typeof body === "string" ? StoredRecord.fromText(body) : "not a JSON object";
    if (typeof stored === "string") throw new StateWriteError("not a JSON object");
    return stored;
  }
}

/** The columns of one stored record. Its own string `world` (NFC) wins unless
 * `pinWorld`; else the row gets `fallbackWorld`. */
export function deriveColumns(stored: StoredRecord, fallbackWorld: string | null, pinWorld = false): Derived {
  const record = stored.value;
  const ownWorld = textOrNull(record["world"]);
  return {
    ts: textOrNull(record["ts"]),
    world: pinWorld || ownWorld === null ? fallbackWorld : ownWorld.normalize("NFC"),
    ref: textOrNull(record["ref"]),
    kind: textOrNull(record["kind"]),
  };
}

// `cols = 1` marks a row whose ref and kind were derived. A schema 4 process
// that opened its handle before the migration still inserts rows without
// them; those keep cols NULL until deriveUnderived fills them.
const INSERT_SQL =
  "INSERT INTO log_records (stream, ts, world, body, recorded_at, import_id, ref, kind, cols) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)";

const INSERT_WITH_ID_SQL =
  "INSERT INTO log_records (id, stream, ts, world, body, recorded_at, import_id, ref, kind, cols) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)";

/** The INSERT into SQLite's log_records (insertLogRowWithId aside): every writer (append, replace,
 * hook batch, legacy and spill import) passes through here. Returns the rows
 * the database stored: 0 when a trigger skipped it. */
export function insertLogRow(
  db: Database,
  stream: string,
  stored: StoredRecord,
  recordedAt: string,
  importId: number | null,
  fallbackWorld: string | null,
  pinWorld = false,
): number {
  const d = deriveColumns(stored, fallbackWorld, pinWorld);
  return db.query(INSERT_SQL).run(stream, d.ts, d.world, stored.body, recordedAt, importId, d.ref, d.kind).changes;
}

/** insertLogRow with an explicit id, for migrate-backend's copy back from
 * postgres: ts, ref and kind come from the body as on every insert; the row
 * keeps the world it had. Same marker, so the row counts as derived. */
export function insertLogRowWithId(
  db: Database,
  id: bigint,
  stream: string,
  stored: StoredRecord,
  recordedAt: string,
  importId: bigint | null,
  world: string | null,
): number {
  const d = deriveColumns(stored, world, true);
  return db.query(INSERT_WITH_ID_SQL).run(id, stream, d.ts, d.world, stored.body, recordedAt, importId, d.ref, d.kind).changes;
}

/** Whether any row (of `stream`, when given) still waits for its columns. Uses the partial index. */
export const hasUnderived = (db: Database, stream: string | null = null): boolean =>
  (stream === null
    ? db.query("SELECT 1 FROM log_records WHERE cols IS NULL LIMIT 1").get()
    : db.query("SELECT 1 FROM log_records WHERE cols IS NULL AND stream = ? LIMIT 1").get(stream)) !== null;

/** Rows deriveUnderived reads per batch, so memory stays bounded on a big table. */
export const DERIVE_BATCH_ROWS = 5000;

/** Fill ref, kind and the marker of rows with cols NULL (of `stream` only,
 * when given), lowest id first, at most `maxRows` of them, inside the
 * caller's write transaction. Ids travel as text so an id past 2^53 is not
 * rounded. A body JSON.parse refuses throws StateWriteError (`what` names the
 * operation); a body that is not an object derives to null columns. Returns
 * the rows derived. */
export function deriveUnderived(db: Database, what: string, stream: string | null = null, maxRows = Number.POSITIVE_INFINITY): number {
  // The common case, checked on the partial index without touching a body.
  if (!hasUnderived(db, stream)) return 0;
  const select =
    stream === null
      ? db.query("SELECT CAST(id AS TEXT) AS id, body FROM log_records WHERE cols IS NULL ORDER BY id LIMIT ?2")
      : db.query("SELECT CAST(id AS TEXT) AS id, body FROM log_records WHERE cols IS NULL AND stream = ?1 ORDER BY id LIMIT ?2");
  const update = db.query("UPDATE log_records SET ref = ?, kind = ?, cols = 1 WHERE id = CAST(? AS INTEGER) AND cols IS NULL");
  let total = 0;
  while (total < maxRows) {
    const batch = Math.min(DERIVE_BATCH_ROWS, maxRows - total);
    const rows = (stream === null ? select.all(null, batch) : select.all(stream, batch)) as { id: string; body: string }[];
    if (rows.length === 0) return total;
    for (const row of rows) {
      const stored = StoredRecord.fromText(row.body);
      if (stored === "not JSON") throw new StateWriteError(`${what} (log_records row ${row.id} has a body JSON.parse refuses)`);
      const d = typeof stored === "string" ? null : deriveColumns(stored, null);
      // Each row leaves the cols IS NULL set here, so the loop ends.
      if (update.run(d?.ref ?? null, d?.kind ?? null, row.id).changes !== 1) {
        throw new StateWriteError(`${what} (log_records row ${row.id} was not updated)`);
      }
    }
    total += rows.length;
  }
  return total;
}

/** Run `remove`, which deletes log_records rows, holding the delete permit.
 * The v5 trigger aborts any delete without it, so a schema 4 process still
 * holding a handle (and its first-wins compaction) cannot delete. The permit
 * row lives only inside the caller's write transaction, so no other
 * connection ever sees it. Every log_records delete goes through here. */
export function withDeletePermit<T>(db: Database, remove: () => T): T {
  if (!db.inTransaction) throw new StateWriteError("loop state: a log_records delete must run inside a write transaction");
  db.run("INSERT INTO delete_permit (id) VALUES (1)");
  try {
    return remove();
  } finally {
    db.run("DELETE FROM delete_permit");
  }
}
