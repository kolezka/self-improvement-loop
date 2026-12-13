// The derived columns of a log_records row, and SQLite's one insert of such a
// row. Both backends derive ts, world, ref and kind here, in JS, from the
// parsed record (design 3.2 item 3): JSON.parse keeps the last value of a
// duplicated key, and a non-string value derives to null. SQL never reads
// these fields out of the body.

import type { Database } from "bun:sqlite";

export interface Derived {
  ts: string | null;
  world: string | null;
  ref: string | null;
  kind: string | null;
}

const textOrNull = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** The columns of one record. Its own string `world` (NFC) wins unless
 * `pinWorld`; else the row gets `fallbackWorld`. */
export function deriveColumns(record: Record<string, unknown>, fallbackWorld: string | null, pinWorld = false): Derived {
  const ownWorld = textOrNull(record["world"]);
  return {
    ts: textOrNull(record["ts"]),
    world: pinWorld || ownWorld === null ? fallbackWorld : ownWorld.normalize("NFC"),
    ref: textOrNull(record["ref"]),
    kind: textOrNull(record["kind"]),
  };
}

const INSERT_SQL =
  "INSERT INTO log_records (stream, ts, world, body, recorded_at, import_id, ref, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";

/** The only INSERT into SQLite's log_records: every writer (append, replace,
 * hook batch, legacy and spill import) passes through here. `body` is the
 * exact text stored; `record` is what it parses to. */
export function insertLogRow(
  db: Database,
  stream: string,
  record: Record<string, unknown>,
  body: string,
  recordedAt: string,
  importId: number | null,
  fallbackWorld: string | null,
  pinWorld = false,
): void {
  const d = deriveColumns(record, fallbackWorld, pinWorld);
  db.query(INSERT_SQL).run(stream, d.ts, d.world, body, recordedAt, importId, d.ref, d.kind);
}
