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
   * Throws StateWriteError when the serialized form is not a JSON object. */
  static fromRecord(record: unknown): StoredRecord {
    const body = isObject(record) ? JSON.stringify(record) : undefined;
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

/** The only INSERT into SQLite's log_records: every writer (append, replace,
 * hook batch, legacy and spill import) passes through here. */
export function insertLogRow(
  db: Database,
  stream: string,
  stored: StoredRecord,
  recordedAt: string,
  importId: number | null,
  fallbackWorld: string | null,
  pinWorld = false,
): void {
  const d = deriveColumns(stored, fallbackWorld, pinWorld);
  db.query(INSERT_SQL).run(stream, d.ts, d.world, stored.body, recordedAt, importId, d.ref, d.kind);
}

/** Whether any row still waits for its columns. Uses the partial index. */
export const hasUnderived = (db: Database): boolean =>
  db.query("SELECT 1 FROM log_records WHERE cols IS NULL LIMIT 1").get() !== null;

/** Rows deriveUnderived reads per batch, so memory stays bounded on a big table. */
export const DERIVE_BATCH_ROWS = 5000;

/** Fill ref, kind and the marker of every row with cols NULL, in batches,
 * inside the caller's write transaction. Ids travel as text so an id past
 * 2^53 is not rounded. A body JSON.parse refuses throws StateWriteError
 * (`what` names the operation); a body that is not an object derives to
 * null columns. Returns the rows derived. */
export function deriveUnderived(db: Database, what: string): number {
  // The common case, checked on the partial index without touching a body.
  if (!hasUnderived(db)) return 0;
  const select = db.query("SELECT CAST(id AS TEXT) AS id, body FROM log_records WHERE cols IS NULL ORDER BY id LIMIT ?");
  const update = db.query("UPDATE log_records SET ref = ?, kind = ?, cols = 1 WHERE id = CAST(? AS INTEGER) AND cols IS NULL");
  let total = 0;
  for (;;) {
    const rows = select.all(DERIVE_BATCH_ROWS) as { id: string; body: string }[];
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
}
