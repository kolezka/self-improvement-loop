// The loop-state schema ladder. Migrations are the only DDL: each step runs once,
// in order, and PRAGMA user_version records the last one applied.

import type { Database } from "bun:sqlite";
import { StateWriteError } from "@sil/core/errors";
import { deriveColumns } from "./log-row.ts";

export interface Migration {
  version: number;
  up(db: Database): void;
}

// Copied from the D7 "v1 (phase 1)" block of the loop-state design.
const V1 = `
-- v1 (phase 1)
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE log_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stream TEXT NOT NULL,          -- 'reflect_runs' | 'critic' | 'human' | 'proposal_events' (phase 3 adds more)
  ts TEXT,                       -- the record's own ts, as written; null when it has none
  world TEXT,                    -- NFC of the record's world field; null when it has none
  body TEXT NOT NULL CHECK (json_valid(body)),  -- the exact JSON line, minus newline
  recorded_at TEXT NOT NULL,     -- when this row was inserted
  import_id INTEGER REFERENCES legacy_imports(id)
);
CREATE INDEX log_records_stream_world_ts ON log_records (stream, world, ts);
CREATE INDEX log_records_stream_id ON log_records (stream, id);
CREATE INDEX log_records_import ON log_records (import_id) WHERE import_id IS NOT NULL;
CREATE TABLE legacy_imports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store TEXT NOT NULL,             -- 'reflect_runs' | 'critic' | 'human' | 'proposal_events' | later phases
  world TEXT,                      -- per-world stores only (payloads, refine attempts); else null
  original_path TEXT NOT NULL,     -- P
  backup_path TEXT,                -- P.imported-<stamp>-<id>, set in the verifying transaction
  state TEXT NOT NULL CHECK (state IN ('verified', 'failed')),
  origin TEXT NOT NULL DEFAULT 'import' CHECK (origin IN ('import', 'export')),
  superseded_by INTEGER REFERENCES legacy_imports(id),
  lines_imported INTEGER NOT NULL DEFAULT 0,
  lines_quarantined INTEGER NOT NULL DEFAULT 0,
  lines_blank INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT, size INTEGER, dev INTEGER, ino INTEGER,   -- of the bytes read; size grows on a late-append import
  failure TEXT,                    -- reason when state = 'failed'
  started_at TEXT NOT NULL, verified_at TEXT);
CREATE INDEX legacy_imports_store_state ON legacy_imports (store, state);
CREATE TABLE quarantine (id INTEGER PRIMARY KEY, store TEXT NOT NULL, source TEXT NOT NULL,
  import_id INTEGER REFERENCES legacy_imports(id),
  line_no INTEGER, reason TEXT NOT NULL, raw TEXT NOT NULL, quarantined_at TEXT NOT NULL);
CREATE INDEX quarantine_store ON quarantine (store);
CREATE INDEX legacy_imports_inode ON legacy_imports (store, dev, ino);
-- meta keys: created_at, fs_class, fs_dev, fs_probed_at
`;

// Phase 2: documents, aliases, and the world of a quarantined per-world line.
const V2 = `
CREATE TABLE docs (name TEXT NOT NULL, world TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL CHECK (json_valid(body)), updated_at TEXT NOT NULL,
  PRIMARY KEY (name, world));
CREATE TABLE aliases (world TEXT NOT NULL, alias TEXT NOT NULL, canonical TEXT NOT NULL,
  PRIMARY KEY (world, alias));
ALTER TABLE quarantine ADD COLUMN world TEXT;
`;

// Phase 3: the hook-written streams need no table, only an index for compaction.
const V3 = `
CREATE INDEX log_records_usage_ref ON log_records (stream, world, json_extract(body, '$.ref'), ts);
`;

// Phase 4, copied from the D7 "v4 (phase 4)" block.
const V4 = `
-- v4 (phase 4)
CREATE TABLE reflection_index (
  path TEXT PRIMARY KEY,          -- realpath of the .md file
  dir_world TEXT NOT NULL,        -- world whose dir (or extraDir) it was found under
  id TEXT NOT NULL, world TEXT NOT NULL, pattern TEXT NOT NULL,
  session_id TEXT, created TEXT NOT NULL, created_at TEXT,
  head TEXT NOT NULL CHECK (json_valid(head)),  -- the Reflection record minus body and lesson
  size INTEGER NOT NULL, mtime_ms REAL NOT NULL, ino INTEGER NOT NULL,
  indexed_at TEXT NOT NULL);
CREATE INDEX reflection_index_world ON reflection_index (dir_world, world, pattern);
`;

// Phase 5 (design 3.2 item 3, open question 8): ref and kind become columns
// derived in JS, so a duplicated key resolves to its last value and a
// non-string one to null, as on PostgreSQL. The usage index moves to the column.
const V5 = `
ALTER TABLE log_records ADD COLUMN ref TEXT;
ALTER TABLE log_records ADD COLUMN kind TEXT;
DROP INDEX log_records_usage_ref;
CREATE INDEX log_records_usage_ref ON log_records (stream, world, ref, ts);
`;

/** Rows the v5 backfill reads per batch, so memory stays bounded on a big table. */
export const BACKFILL_BATCH_ROWS = 5000;

/** Fill ref and kind of every existing row from its body, parsed in JS. Runs
 * inside the migration's transaction. A body JSON.parse refuses throws, so
 * the step rolls back instead of leaving a row without its columns. */
function backfillRefKind(db: Database): void {
  const select = db.query("SELECT id, body FROM log_records WHERE id > ? ORDER BY id LIMIT ?");
  const update = db.query("UPDATE log_records SET ref = ?, kind = ? WHERE id = ?");
  let after = 0;
  for (;;) {
    const rows = select.all(after, BACKFILL_BATCH_ROWS) as { id: number; body: string }[];
    if (rows.length === 0) return;
    for (const row of rows) {
      let value: unknown;
      try {
        value = JSON.parse(row.body);
      } catch (error) {
        throw new StateWriteError(`loop state: cannot migrate to schema 5 (log_records row ${row.id} has a body JSON.parse refuses: ${(error as Error).message})`);
      }
      if (value === null || typeof value !== "object" || Array.isArray(value)) continue;
      const d = deriveColumns(value as Record<string, unknown>, null);
      if (d.ref !== null || d.kind !== null) update.run(d.ref, d.kind, row.id);
    }
    after = rows.at(-1)!.id;
  }
}

export const MIGRATIONS: readonly Migration[] = [
  { version: 1, up: (db) => db.run(V1) },
  { version: 2, up: (db) => db.run(V2) },
  { version: 3, up: (db) => db.run(V3) },
  { version: 4, up: (db) => db.run(V4) },
  {
    version: 5,
    up: (db) => {
      db.run(V5);
      backfillRefKind(db);
    },
  },
];

export const SCHEMA_VERSION = 5;
