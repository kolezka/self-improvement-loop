// The loop-state schema ladder. Migrations are the only DDL: each step runs once,
// in order, and PRAGMA user_version records the last one applied.

import type { Database } from "bun:sqlite";
import { StateWriteError } from "@sil/core/errors";
import { deriveUnderived, hasUnderived } from "./log-row.ts";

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
// non-string one to null, as on PostgreSQL. The usage index moves to the
// column. `cols` marks a derived row; a schema 4 writer still holding a handle
// leaves it NULL, and readers of the columns derive such rows first. Such a
// process would also compact by json_extract (first key wins), so deletes are
// fenced: only a connection holding the delete permit (log-row.ts) may delete.
const V5 = `
ALTER TABLE log_records ADD COLUMN ref TEXT;
ALTER TABLE log_records ADD COLUMN kind TEXT;
ALTER TABLE log_records ADD COLUMN cols INTEGER;
DROP INDEX log_records_usage_ref;
CREATE INDEX log_records_usage_ref ON log_records (stream, world, ref, ts);
CREATE INDEX log_records_underived ON log_records (stream, id) WHERE cols IS NULL;
CREATE TABLE delete_permit (id INTEGER PRIMARY KEY CHECK (id = 1));
CREATE TRIGGER log_records_delete_fence BEFORE DELETE ON log_records
WHEN NOT EXISTS (SELECT 1 FROM delete_permit)
BEGIN SELECT RAISE(ABORT, 'log_records delete needs schema v5 or newer'); END;
`;

const V5_REFUSED = "loop state: cannot migrate to schema 5";

/** Derive every existing row inside the migration's one write transaction,
 * then refuse to commit if any row is still underived. */
function backfillRefKind(db: Database): void {
  deriveUnderived(db, V5_REFUSED);
  if (hasUnderived(db)) throw new StateWriteError(`${V5_REFUSED} (a row is still underived after the backfill)`);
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

/** meta key sil state migrate-backend writes into a SQLite file whose rows
 * now live in postgres (design 3.5). A file that carries it is never opened
 * for writing again. */
export const MIGRATED_KEY = "migrated_to_postgres_at";

/** When `db` was migrated to postgres, or null. A file without a meta table
 * (new, or schema 0) was not. */
export function migratedAt(db: Database): string | null {
  const table = db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  if (table === null) return null;
  const row = db.query("SELECT value FROM meta WHERE key = ?").get(MIGRATED_KEY) as { value: string } | null;
  return row?.value ?? null;
}

/** The refusal for a file migrate-backend sealed: explicit, never an empty read. */
export const migratedError = (at: string): StateWriteError =>
  new StateWriteError(
    `loop state: this SQLite file was migrated to postgres at ${at} and is read-only; state.backend in config.yaml must be postgres (sil state migrate-backend --to sqlite copies it back)`,
  );
