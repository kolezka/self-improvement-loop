// Import of a legacy file into the loop state, one transaction per file
// (design D6): JSONL streams into log_records, documents into docs, alias
// maps into aliases. The database's writer lock is the only mutex: no lease,
// no cursor. The protocol here is the only one; each backend supplies an
// ImportDb with the statements it needs (SQLite below, postgres in
// pg-import.ts), so both share every crash point and claim file.

import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { readFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { assertOneHop, fsx, isSlug, StateReadError, StateWriteError, ValidationError } from "@sil/core";
import { insertLogRow, StoredRecord } from "./log-row.ts";
import { openState, openStateReporting } from "./open.ts";
import { listSpillSegments, openSpillPath, SPILL_MAX_SEGMENTS, spillDir, spillPending } from "./spill.ts";
import { legacyWorlds, type StoreName, type StoreRef, STORES } from "./stores.ts";
import type { Stream } from "./streams.ts";

export interface ImportStat {
  size: number;
  dev: number;
  ino: number;
}

/** The importer's only filesystem calls. Tests wrap it to crash or append at an exact step. */
export interface ImportIo {
  stat(path: string): ImportStat;
  rename(from: string, to: string): void;
  readFile(path: string): Buffer;
}

const REAL_IMPORT_IO: ImportIo = {
  stat: (path) => statSync(path),
  rename: (from, to) => renameSync(from, to),
  readFile: (path) => readFileSync(path),
};

let importIo: ImportIo = REAL_IMPORT_IO;

/** The legacy-file calls in use; the export's temp files go through them too. */
export const legacyIo = (): ImportIo => importIo;

/** Swap the importer's filesystem calls; null restores node:fs. */
export function setImportIoForTest(io: ImportIo | null): void {
  importIo = io ?? REAL_IMPORT_IO;
}

export interface ImportOutcome {
  store: StoreName;
  world: string | null;
  imported: number;
  quarantined: number;
  blank: number;
  backupPath: string;
}

export interface ImportFailure {
  store: StoreName;
  world: string | null;
  message: string;
}

export interface ImportAllResult {
  outcomes: ImportOutcome[];
  failures: ImportFailure[];
}

const labelOf = (ref: StoreRef): string => STORES[ref.store].label(ref.world);

/** An import that did not finish. `busy` means another process held the write
 * lock past the busy timeout; otherwise a `failed` row was recorded. */
export class ImportError extends StateWriteError {
  readonly store: StoreName;
  readonly world: string | null;

  constructor(
    ref: StoreRef,
    readonly reason: string,
    readonly busy: boolean,
    /** The database error that stopped the import, when one did. */
    readonly origin: unknown = null,
  ) {
    super(busy ? `${labelOf(ref)} is being imported` : `${labelOf(ref)} cannot be imported (${reason})`);
    this.store = ref.store;
    this.world = ref.world;
  }
}

/** A refusal with a fixed reason, recorded as the `failure` text. */
class Refused extends Error {}

const CHANGED = "claimed file changed after import";
const RAW_CAP_BYTES = 64 * 1024;

/** A quarantined line's raw text, cut to the first 64 KiB. */
export const capRaw = (piece: string): string =>
  Buffer.byteLength(piece) > RAW_CAP_BYTES ? Buffer.from(piece).subarray(0, RAW_CAP_BYTES).toString("utf8") : piece;

const sqliteCode = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
};

export const isBusy = (error: unknown): boolean => sqliteCode(error).startsWith("SQLITE_BUSY");

/** A short, path-free reason. Our own error messages carry no paths by rule;
 * node:fs messages do, so for anything else only the code is kept. */
export function reasonOf(error: unknown): string {
  if (error instanceof ImportError) return error.reason;
  if (error instanceof Refused || error instanceof StateReadError || error instanceof StateWriteError) return error.message;
  const code = sqliteCode(error);
  if (code) return code;
  return error instanceof Error ? error.name : "unknown error";
}

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const stampNow = (): string => new Date().toISOString().replace(/[:.]/g, "");

function statOrNull(path: string): ImportStat | null {
  try {
    return importIo.stat(path);
  } catch (error) {
    if (fsx.errnoCode(error) === "ENOENT") return null;
    throw error;
  }
}

/** Set by `sil state export --legacy-paths` (design D14); `sil state migrate` clears it. */
export const SUSPENDED_KEY = "legacy_import_suspended";

/** The export time while legacy imports are suspended, else null. */
export function importSuspendedAt(db: Database): string | null {
  const row = db.query("SELECT value FROM meta WHERE key = ?").get(SUSPENDED_KEY) as { value: string } | null;
  return row?.value ?? null;
}

export interface ImportRow {
  id: number;
  backup_path: string | null;
  size: number;
  sha256: string;
  dev: number;
  ino: number;
}

/** An import row with the store and world it belongs to. */
export interface BackupRow extends ImportRow {
  store: string;
  world: string | null;
}

export interface Counts {
  imported: number;
  quarantined: number;
  blank: number;
}

/** One nonblank line of a stream file, validated in JS: a record to insert,
 * or the reason it is quarantined without reaching the database. */
export interface ImportLine {
  lineNo: number;
  /** The line as read, for the quarantine row. */
  piece: string;
  record: StoredRecord | null;
  reason: string | null;
}

/** What a database rejected a line with: the line is quarantined under this reason. */
export const DB_REJECTED = "rejected by the database";

/** The refusal when the database stored fewer rows than it was sent and
 * raised nothing (a trigger that skips a row): the ledger must never count
 * rows the table does not hold. */
export function storedCheck(what: string, stored: number, sent: number): void {
  if (stored !== sent) throw new StateWriteError(`the database stored ${stored} of ${sent} ${what}`);
}

/** The statements the import protocol runs, on one backend. Every method but
 * begin, commit and rollback runs inside the write transaction begin opened. */
export interface ImportDb {
  /** Open a write transaction holding the writer lock. */
  begin(): void;
  commit(): void;
  /** Roll back the open transaction, if any. Never throws for a transaction that is already gone. */
  rollback(): void;
  /** The writer lock was not granted in time. */
  isBusy(error: unknown): boolean;
  suspendedAt(): string | null;
  /** The newest verified row of this store and world for a file identity. */
  verifiedByInode(ref: StoreRef, dev: number, ino: number): ImportRow | null;
  importRow(id: number): ImportRow;
  /** The newest `limit` verified rows of this store and world that have a backup, newest first. */
  recentBackups(ref: StoreRef, limit: number): ImportRow[];
  /** recentBackups for every store and world at once, in one statement. */
  recentBackupsAll(limit: number): BackupRow[];
  setBackupPath(id: number, backupPath: string): void;
  /** A new legacy_imports row; returns its id. */
  insertImport(ref: StoreRef, original: string, failure: string | null, dev: number | null, ino: number | null, startedAt: string): number;
  verifyImport(id: number, backupPath: string, counts: Counts, sha256: string, size: number, verifiedAt: string): void;
  growImport(id: number, size: number, sha256: string, counts: Counts, verifiedAt: string): void;
  /** Rows and quarantine rows for `lines`, in line order. A line the database
   * rejects for its content is quarantined as DB_REJECTED; any other error
   * propagates. */
  insertLines(ref: StoreRef, importId: number, source: string, lines: ImportLine[], now: string): { imported: number; quarantined: number };
  /** One quarantine row for a whole document or aliases file. */
  quarantineFile(ref: StoreRef, importId: number, source: string, reason: string, raw: string, now: string): void;
  upsertDoc(ref: StoreRef, body: string, now: string): void;
  /** Every aliases row of `world` replaced by `pairs`. */
  replaceAliasRows(world: string, pairs: [string, string][]): void;
}

/** The SQLite statements of the import protocol, on `db`. */
export function sqliteImportDb(db: Database): ImportDb {
  const quarantineSql =
    "INSERT INTO quarantine (store, world, source, import_id, line_no, reason, raw, quarantined_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
  return {
    begin: () => db.run("BEGIN IMMEDIATE"),
    commit: () => db.run("COMMIT"),
    rollback: () => {
      if (db.inTransaction) db.run("ROLLBACK");
    },
    isBusy,
    suspendedAt: () => importSuspendedAt(db),
    verifiedByInode: (ref, dev, ino) =>
      db
        .query(
          `SELECT id, backup_path, size, sha256, dev, ino FROM legacy_imports
           WHERE store = ? AND world IS ? AND dev = ? AND ino = ? AND state = 'verified' ORDER BY id DESC LIMIT 1`,
        )
        .get(ref.store, ref.world, dev, ino) as ImportRow | null,
    importRow: (id) => db.query("SELECT id, backup_path, size, sha256, dev, ino FROM legacy_imports WHERE id = ?").get(id) as ImportRow,
    recentBackups: (ref, limit) =>
      db
        .query(
          `SELECT id, backup_path, size, sha256, dev, ino FROM legacy_imports
           WHERE store = ? AND world IS ? AND state = 'verified' AND backup_path IS NOT NULL ORDER BY id DESC LIMIT ?`,
        )
        .all(ref.store, ref.world, limit) as ImportRow[],
    recentBackupsAll: (limit) =>
      db
        .query(
          `SELECT id, store, world, backup_path, size, sha256, dev, ino FROM (
             SELECT id, store, world, backup_path, size, sha256, dev, ino,
               row_number() OVER (PARTITION BY store, world ORDER BY id DESC) AS rank
             FROM legacy_imports WHERE state = 'verified' AND backup_path IS NOT NULL)
           WHERE rank <= ?`,
        )
        .all(limit) as BackupRow[],
    setBackupPath: (id, backupPath) => {
      db.query("UPDATE legacy_imports SET backup_path = ? WHERE id = ?").run(backupPath, id);
    },
    insertImport: (ref, original, failure, dev, ino, startedAt) =>
      (
        db
          .query(
            "INSERT INTO legacy_imports (store, world, original_path, state, failure, dev, ino, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
          )
          .get(ref.store, ref.world, original, failure === null ? "verified" : "failed", failure, dev, ino, startedAt) as { id: number }
      ).id,
    verifyImport: (id, backupPath, counts, digest, size, verifiedAt) => {
      db.query(
        `UPDATE legacy_imports SET backup_path = ?, lines_imported = ?, lines_quarantined = ?, lines_blank = ?,
           sha256 = ?, size = ?, verified_at = ? WHERE id = ?`,
      ).run(backupPath, counts.imported, counts.quarantined, counts.blank, digest, size, verifiedAt, id);
    },
    growImport: (id, size, digest, counts, verifiedAt) => {
      db.query(
        `UPDATE legacy_imports SET size = ?, sha256 = ?, lines_imported = lines_imported + ?,
           lines_quarantined = lines_quarantined + ?, lines_blank = lines_blank + ?, verified_at = ? WHERE id = ?`,
      ).run(size, digest, counts.imported, counts.quarantined, counts.blank, verifiedAt, id);
    },
    insertLines: (ref, importId, source, lines, now) => {
      const stream = ref.store as Stream;
      // A bad line has no trusted world of its own: a global stream's quarantine row
      // has none, a per-world stream's gets the world of the file.
      const quarantine = db.query(quarantineSql);
      const counts = { imported: 0, quarantined: 0 };
      let storedRows = 0;
      let storedQuarantine = 0;
      for (const line of lines) {
        if (line.record !== null) {
          try {
            storedRows += insertLogRow(db, stream, line.record, now, importId, ref.world);
            counts.imported += 1;
            continue;
          } catch (error) {
            // A constraint failure aborts only this statement, not the transaction.
            if (!sqliteCode(error).startsWith("SQLITE_CONSTRAINT")) throw error;
          }
        }
        storedQuarantine += quarantine.run(stream, ref.world, source, importId, line.lineNo, line.reason ?? DB_REJECTED, capRaw(line.piece), now).changes;
        counts.quarantined += 1;
      }
      storedCheck("rows", storedRows, counts.imported);
      storedCheck("quarantine rows", storedQuarantine, counts.quarantined);
      return counts;
    },
    quarantineFile: (ref, importId, source, reason, raw, now) => {
      db.query(quarantineSql).run(ref.store, ref.world, source, importId, null, reason, capRaw(raw), now);
    },
    upsertDoc: (ref, body, now) => {
      db.query(
        `INSERT INTO docs (name, world, body, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (name, world) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
      ).run(ref.store, rowWorld(ref), body, now);
    },
    replaceAliasRows: (world, pairs) => {
      db.query("DELETE FROM aliases WHERE world = ?").run(world);
      const insert = db.query("INSERT INTO aliases (world, alias, canonical) VALUES (?, ?, ?)");
      for (const [alias, canonical] of pairs) insert.run(world, alias, canonical);
    },
  };
}

const originalPath = (ref: StoreRef): string => STORES[ref.store].legacyPath(ref.world);
const claimPath = (ref: StoreRef): string => `${originalPath(ref)}.importing`;

/** One file the importer claims: the old path `P`, a sealed segment of it or
 * its open spill file (D5). `original` is the row's `original_path`; backups always sit next to `P`. */
interface Claimable {
  original: string;
  claim: string;
  backupBase: string;
}

const mainClaimable = (ref: StoreRef): Claimable => ({ original: originalPath(ref), claim: claimPath(ref), backupBase: originalPath(ref) });

/** A segment or the open spill file of `P`, by its path inside the spill dir, without `.importing`. */
const segmentClaimable = (ref: StoreRef, segment: string): Claimable => ({
  original: segment,
  claim: `${segment}.importing`,
  backupBase: originalPath(ref),
});

/** Only a JSONL stream grows by appends. Every writer renames a document into
 * place whole, so a claimed document of another size is a changed file. */
const growsByAppend = (ref: StoreRef): boolean => STORES[ref.store].kind === "stream";

/** The `world` key of a `docs` or `aliases` row: '' for a global document. */
const rowWorld = (ref: StoreRef): string => ref.world ?? "";

/** The D6 pending check: two stats, plus the spill dir for a stream (D5). No database access. */
export function isPending(ref: StoreRef): boolean {
  try {
    if (statOrNull(originalPath(ref)) !== null || statOrNull(claimPath(ref)) !== null) return true;
    return growsByAppend(ref) && spillPending(originalPath(ref), statOrNull);
  } catch (error) {
    throw new ImportError(ref, reasonOf(error), false);
  }
}

function begin(db: ImportDb, ref: StoreRef): void {
  try {
    db.begin();
  } catch (error) {
    if (db.isBusy(error)) throw new ImportError(ref, "busy", true, error);
    throw new ImportError(ref, reasonOf(error), false, error);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Steps 4 and 5 for the bytes from `offset` on: every nonempty line becomes a
 * row in file order or a quarantine row. `firstLineNo` is the number of lines before `offset`. */
function importLines(db: ImportDb, ref: StoreRef, importId: number, source: string, bytes: Buffer, offset: number, firstLineNo: number): Counts {
  const pieces = bytes.subarray(offset).toString("utf8").split("\n");
  if (pieces.at(-1) === "") pieces.pop();
  const now = new Date().toISOString();
  const lines: ImportLine[] = [];
  let blank = 0;
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    const text = piece.trim();
    if (!text) {
      blank += 1;
      continue;
    }
    const stored = StoredRecord.fromText(text);
    lines.push(typeof stored === "string" ? { lineNo: firstLineNo + i + 1, piece, record: null, reason: stored } : { lineNo: firstLineNo + i + 1, piece, record: stored, reason: null });
  }
  const done = db.insertLines(ref, importId, source, lines, now);
  const counts: Counts = { imported: done.imported, quarantined: done.quarantined, blank };
  if (counts.imported + counts.quarantined + counts.blank !== pieces.length) throw new Refused("line count mismatch");
  return counts;
}

/** One quarantine row for a whole document or aliases file. */
function quarantineFile(db: ImportDb, ref: StoreRef, importId: number, source: string, reason: string, text: string): Counts {
  db.quarantineFile(ref, importId, source, reason, text, new Date().toISOString());
  return { imported: 0, quarantined: 1, blank: 0 };
}

/** Step 4 for a document: the whole file becomes its `docs` row, replacing the
 * one for its name and world, or one quarantine row. */
function importDoc(db: ImportDb, ref: StoreRef, importId: number, source: string, bytes: Buffer): Counts {
  const text = bytes.toString("utf8");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return quarantineFile(db, ref, importId, source, "not JSON", text);
  }
  if (!isRecord(value)) return quarantineFile(db, ref, importId, source, "not a JSON object", text);
  db.upsertDoc(ref, JSON.stringify(value), new Date().toISOString());
  return { imported: 1, quarantined: 0, blank: 0 };
}

/** The pairs of an aliases file under today's strict rules
 * (`loadAliasesStrict`) and the one-hop rule, or the reason it fails them. */
function aliasPairs(ref: StoreRef, text: string): [string, string][] | string {
  const label = labelOf(ref);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return "not JSON";
  }
  if (!isRecord(raw)) return `${label} are not a map of names`;
  const pairs: Record<string, string> = {};
  for (const [alias, canonical] of Object.entries(raw)) {
    if (typeof canonical !== "string" || !isSlug(alias) || !isSlug(canonical)) return `${label} hold an entry that is not two pattern names`;
    pairs[alias] = canonical;
  }
  try {
    assertOneHop(pairs);
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    return error.message;
  }
  return Object.entries(pairs);
}

/** Step 4 for aliases: a file that passes replaces every row of its world; one
 * that fails is quarantined whole and no pair is imported. */
function importAliases(db: ImportDb, ref: StoreRef, importId: number, source: string, bytes: Buffer): Counts {
  const text = bytes.toString("utf8");
  const pairs = aliasPairs(ref, text);
  if (typeof pairs === "string") return quarantineFile(db, ref, importId, source, pairs, text);
  db.replaceAliasRows(rowWorld(ref), pairs);
  return { imported: pairs.length, quarantined: 0, blank: 0 };
}

/** Step 4 for the whole claimed file, by store kind. */
function importBody(db: ImportDb, ref: StoreRef, importId: number, source: string, bytes: Buffer): Counts {
  switch (STORES[ref.store].kind) {
    case "stream":
      return importLines(db, ref, importId, source, bytes, 0, 0);
    case "doc":
      return importDoc(db, ref, importId, source, bytes);
    case "aliases":
      return importAliases(db, ref, importId, source, bytes);
  }
}

function countNewlines(bytes: Buffer, end: number): number {
  let n = 0;
  for (let at = bytes.indexOf(0x0a); at !== -1 && at < end; at = bytes.indexOf(0x0a, at + 1)) n += 1;
  return n;
}

/** Import the bytes past a verified row's size and grow the row to cover them. Streams only. */
function importTail(db: ImportDb, ref: StoreRef, row: ImportRow, bytes: Buffer): Counts {
  if (!row.backup_path) throw new Refused("verified import has no backup name");
  if (sha256(bytes.subarray(0, row.size)) !== row.sha256) throw new Refused(CHANGED);
  const counts = importLines(db, ref, row.id, row.backup_path, bytes, row.size, countNewlines(bytes, row.size));
  db.growImport(row.id, bytes.length, sha256(bytes), counts, new Date().toISOString());
  return counts;
}

/** How many of a stream's newest backups each import pass rechecks for late
 * bytes: more than the sealed segments the hook keeps, plus the open file and P. */
const RECHECKED_BACKUPS = SPILL_MAX_SEGMENTS + 2;

/** Import what a writer appended to a backup past its row's size, once. A
 * hook opens the open spill file, then writes (appendFileSync): a writer
 * that opened it before the claim rename writes into the claimed inode, and
 * that inode becomes the backup. Inside the caller's write transaction, so
 * the work under the writer lock is bounded: one stat, and at most one read
 * of the backup. Growth after that stat is left for the next import pass,
 * which rechecks the newest backups (sweepBackups, grownBackupRefs). Only
 * the row's own inode is read, and only when its recorded bytes are still
 * its prefix; anything else is left for `sil state status`, which shows it
 * as changed. */
function importGrownBackup(db: ImportDb, ref: StoreRef, rowId: number, counts: Counts): void {
  const row = db.importRow(rowId);
  if (!row.backup_path) return;
  const at = statOrNull(row.backup_path);
  if (at === null || at.dev !== row.dev || at.ino !== row.ino || at.size <= row.size) return;
  const bytes = importIo.readFile(row.backup_path);
  if (bytes.length <= row.size || sha256(bytes.subarray(0, row.size)) !== row.sha256) return;
  const more = importTail(db, ref, row, bytes);
  counts.imported += more.imported;
  counts.quarantined += more.quarantined;
  counts.blank += more.blank;
}

/** The second guard against late writers: bytes a stalled writer put into a
 * backup after its import committed. Each pass of a stream rechecks the
 * newest backups first, under the lock, so those bytes import with the next
 * spill and never twice. A stream nothing makes pending again keeps them in
 * the backup, where status shows the backup as grown. */
function sweepBackups(db: ImportDb, ref: StoreRef, outcomes: ImportOutcome[]): boolean {
  const startedAt = new Date().toISOString();
  begin(db, ref);
  try {
    if (db.suspendedAt() !== null) {
      db.commit();
      return false;
    }
    // Reported only once committed: a later failure rolls every tail back.
    const done: ImportOutcome[] = [];
    for (const row of db.recentBackups(ref, RECHECKED_BACKUPS)) {
      const counts: Counts = { imported: 0, quarantined: 0, blank: 0 };
      importGrownBackup(db, ref, row.id, counts);
      if (counts.imported + counts.quarantined + counts.blank > 0) done.push({ store: ref.store, world: ref.world, ...counts, backupPath: row.backup_path! });
    }
    db.commit();
    outcomes.push(...done);
    return true;
  } catch (error) {
    fail(db, ref, error, null, startedAt);
  }
}

/** Step 2 for a claim left by a crash, or steps 4 and 5 for a fresh claim. */
function importClaim(db: ImportDb, ref: StoreRef, target: Claimable, claim: ImportStat, startedAt: string): { row: ImportRow; counts: Counts } {
  const bytes = importIo.readFile(target.claim);
  const original = target.original;
  const backupName = (id: number): string => `${target.backupBase}.imported-${stampNow()}-${id}`;
  const known = db.verifiedByInode(ref, claim.dev, claim.ino);
  if (known) {
    // An export row (D14) has no backup yet; it gets one the way a fresh import does.
    if (!known.backup_path) {
      known.backup_path = backupName(known.id);
      db.setBackupPath(known.id, known.backup_path);
    }
    if (known.size === bytes.length && known.sha256 === sha256(bytes)) return { row: known, counts: { imported: 0, quarantined: 0, blank: 0 } };
    if (growsByAppend(ref) && known.size < bytes.length) return { row: known, counts: importTail(db, ref, known, bytes) };
    throw new Refused(CHANGED);
  }
  const id = db.insertImport(ref, original, null, claim.dev, claim.ino, startedAt);
  const backupPath = backupName(id);
  const counts = importBody(db, ref, id, backupPath, bytes);
  const digest = sha256(bytes);
  db.verifyImport(id, backupPath, counts, digest, bytes.length, new Date().toISOString());
  return { row: { id, backup_path: backupPath, size: bytes.length, sha256: digest, dev: claim.dev, ino: claim.ino }, counts };
}

/** Roll back, record a `failed` row in its own transaction, and throw. */
function fail(db: ImportDb, ref: StoreRef, error: unknown, claim: ImportStat | null, startedAt: string, original = originalPath(ref)): never {
  db.rollback();
  if (error instanceof ImportError) throw error;
  if (db.isBusy(error)) throw new ImportError(ref, "busy", true, error);
  const reason = reasonOf(error);
  recordFailure(db, ref, reason, claim, startedAt, original);
  throw new ImportError(ref, reason, false, error);
}

/** A `failed` row in its own transaction. */
function recordFailure(db: ImportDb, ref: StoreRef, reason: string, claim: ImportStat | null, startedAt: string, original = originalPath(ref)): void {
  try {
    db.begin();
    db.insertImport(ref, original, reason, claim?.dev ?? null, claim?.ino ?? null, startedAt);
    db.commit();
  } catch {
    // The row is only history for `sil state status`; the import failure the caller throws is what it sees.
    try {
      db.rollback();
    } catch {
      // Nothing more to undo.
    }
  }
}

/** Step 6: under the lock, import whatever a stream grew past the row, else
 * rename the claim to its backup. */
function finalize(db: ImportDb, ref: StoreRef, target: Claimable, rowId: number, counts: Counts): string {
  const claim = target.claim;
  for (;;) {
    const startedAt = new Date().toISOString();
    begin(db, ref);
    let current: ImportStat | null = null;
    try {
      const row = db.importRow(rowId);
      if (!row.backup_path) throw new Refused("verified import has no backup name");
      current = statOrNull(claim);
      if (!current) {
        if (!statOrNull(row.backup_path)) throw new Refused("claimed file and backup are missing");
        db.commit();
        return row.backup_path;
      }
      if (current.dev !== row.dev || current.ino !== row.ino) {
        // Another importer finished this claim and reused its name.
        db.commit();
        return row.backup_path;
      }
      if (current.size !== row.size) {
        if (!growsByAppend(ref) || current.size < row.size) throw new Refused(CHANGED);
        const more = importTail(db, ref, row, importIo.readFile(claim));
        counts.imported += more.imported;
        counts.quarantined += more.quarantined;
        counts.blank += more.blank;
        db.commit();
        continue;
      }
      if (statOrNull(row.backup_path)) throw new Refused("import backup already exists");
      importIo.rename(claim, row.backup_path);
      // Bytes appended after the size check above, before or after the
      // rename, sit in the backup now: one look before the commit takes
      // what is there; anything later waits for the next import pass.
      importGrownBackup(db, ref, row.id, counts);
      db.commit();
      return row.backup_path;
    } catch (error) {
      fail(db, ref, error, current, startedAt, target.original);
    }
  }
}

/** Run the D6 import for one store on `db`. Handles a claim left by a crash
 * first, then a stream's sealed segments and open spill file, then the old
 * path once; a spill created after that waits for the next check. */
export function importStoreWith(db: ImportDb, ref: StoreRef): ImportOutcome[] {
  const { outcomes, error } = importCollecting(db, ref);
  if (error) throw error;
  return outcomes;
}

/** importStoreWith on a SQLite handle. */
export function importStoreOn(db: Database, ref: StoreRef): ImportOutcome[] {
  return importStoreWith(sqliteImportDb(db), ref);
}

/** importStoreOn for a global JSONL stream. */
export function importStreamOn(db: Database, stream: Stream): ImportOutcome[] {
  return importStoreOn(db, { store: stream, world: null });
}

/** importStoreWith, but a failure comes back next to the outcomes already
 * committed in this call (a leftover claim can import before the old path fails). */
function importCollecting(db: ImportDb, ref: StoreRef): { outcomes: ImportOutcome[]; error: ImportError | null } {
  const outcomes: ImportOutcome[] = [];
  try {
    importPasses(db, ref, outcomes);
    return { outcomes, error: null };
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    return { outcomes, error };
  }
}

/** D5 import order for one store: a leftover claim of `P`; for a stream, each
 * segment or open-file claim a crash left, then each sealed segment in name
 * order (oldest first), then the open spill file; then `P`. Stops early when
 * legacy imports are suspended. */
function importPasses(db: ImportDb, ref: StoreRef, outcomes: ImportOutcome[]): void {
  const main = mainClaimable(ref);
  if (growsByAppend(ref) && !sweepBackups(db, ref, outcomes)) return;
  if (!importOne(db, ref, main, true, outcomes)) return;
  if (growsByAppend(ref)) {
    const dir = spillDir(main.original);
    let listed: { segments: string[]; claims: string[] };
    try {
      listed = listSpillSegments(main.original);
    } catch (error) {
      fail(db, ref, error, null, new Date().toISOString());
    }
    for (const name of listed.claims) {
      if (!importOne(db, ref, segmentClaimable(ref, join(dir, name.slice(0, -".importing".length))), true, outcomes)) return;
    }
    for (const name of listed.segments) {
      if (!importOne(db, ref, segmentClaimable(ref, join(dir, name)), false, outcomes)) return;
    }
    if (!importOne(db, ref, segmentClaimable(ref, openSpillPath(main.original)), false, outcomes)) return;
  }
  importOne(db, ref, main, false, outcomes);
}

/** Import one file: a claim already in place (a crash left it, or another
 * importer is finalizing it), else, unless `claimOnly`, the file claimed by
 * rename. False when legacy imports are suspended. */
function importOne(db: ImportDb, ref: StoreRef, target: Claimable, claimOnly: boolean, outcomes: ImportOutcome[]): boolean {
  const startedAt = new Date().toISOString();
  begin(db, ref);
  let claim: ImportStat | null = null;
  let result: { row: ImportRow; counts: Counts };
  try {
    // Checked under the write lock, so an export that commits first always wins.
    if (db.suspendedAt() !== null) {
      db.commit();
      return false;
    }
    claim = statOrNull(target.claim);
    if (!claim) {
      if (claimOnly || !claimByRename(target)) {
        db.commit();
        return true;
      }
      claim = importIo.stat(target.claim);
    }
    result = importClaim(db, ref, target, claim, startedAt);
    db.commit();
  } catch (error) {
    fail(db, ref, error, claim, startedAt, target.original);
  }
  const backupPath = finalize(db, ref, target, result.row.id, result.counts);
  outcomes.push({ store: ref.store, world: ref.world, ...result.counts, backupPath });
  return true;
}

/** Claim a file by rename. ENOENT means it is gone (a hook sealed the open
 * spill file, the spill bound unlinked a segment, or there was nothing):
 * nothing pending now. */
function claimByRename(target: Claimable): boolean {
  try {
    importIo.rename(target.original, target.claim);
    return true;
  } catch (error) {
    if (fsx.errnoCode(error) === "ENOENT") return false;
    throw error;
  }
}

/** Global stores in import order: the streams, then the global documents.
 * A function, not a constant: stores.ts and this module import each other. */
export const globalStores = (): StoreName[] => (Object.keys(STORES) as StoreName[]).filter((store) => !STORES[store].perWorld);
const PER_WORLD_STORES = ["refine_attempts", "aliases", "payload_samples", "sync_state"] as const;

/** Streams with a recent backup that grew past its row's size: the stores an
 * explicit import must visit even when nothing is pending, so a tail that a
 * crash or a stalled writer left in a backup never waits for another write.
 * One statement, then a stat per backup; no backup is read here. A backup
 * that cannot be checked counts as grown, so the store's import records why. */
function grownBackupRefs(db: ImportDb): StoreRef[] {
  const found = new Map<string, StoreRef>();
  for (const row of db.recentBackupsAll(RECHECKED_BACKUPS)) {
    if (!Object.hasOwn(STORES, row.store) || !growsByAppend({ store: row.store as StoreName, world: row.world })) continue;
    const ref: StoreRef = { store: row.store as StoreName, world: row.world };
    let grown: boolean;
    try {
      const at = statOrNull(row.backup_path!);
      grown = at !== null && at.dev === Number(row.dev) && at.ino === Number(row.ino) && at.size > Number(row.size);
    } catch {
      grown = true;
    }
    if (grown) found.set(`${ref.store}\0${ref.world ?? ""}`, ref);
  }
  return [...found.values()];
}

/** Import one store into `result`, collecting its failure instead of
 * throwing. `force`: run the import even when nothing is pending. */
function importInto(db: ImportDb, ref: StoreRef, result: ImportAllResult, force = false): void {
  try {
    let pending: boolean;
    try {
      pending = isPending(ref);
    } catch (error) {
      // No stat succeeded, so the row has no dev or ino.
      recordFailure(db, ref, (error as ImportError).reason, null, new Date().toISOString());
      throw error;
    }
    if (!pending && !force) return;
    const collected = importCollecting(db, ref);
    result.outcomes.push(...collected.outcomes);
    if (collected.error) throw collected.error;
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    result.failures.push({ store: ref.store, world: ref.world, message: error.message });
  }
}

/** The first-open import (design D4): streams, then global documents, then
 * every world with a legacy refine attempts, aliases or payload samples file. A failure here
 * never fails the open: it is recorded, and the next store access retries. */
export function importAllWith(db: ImportDb): ImportAllResult {
  const result: ImportAllResult = { outcomes: [], failures: [] };
  if (db.suspendedAt() !== null) return result;
  const grown = new Map(grownBackupRefs(db).map((ref) => [`${ref.store}\0${ref.world ?? ""}`, ref]));
  const visit = (ref: StoreRef): void => {
    const key = `${ref.store}\0${ref.world ?? ""}`;
    const force = grown.has(key);
    grown.delete(key);
    importInto(db, ref, result, force);
  };
  for (const store of globalStores()) visit({ store, world: null });
  for (const store of PER_WORLD_STORES) {
    let worlds: string[];
    try {
      worlds = legacyWorlds(store);
    } catch (error) {
      // No world is known, so there is no legacy path to record a row for.
      result.failures.push({ store, world: null, message: `the legacy ${store} files cannot be listed (${fsx.errnoCode(error) || reasonOf(error)})` });
      continue;
    }
    for (const world of worlds) visit({ store, world });
  }
  // A grown backup of a world with no legacy file left.
  for (const ref of grown.values()) importInto(db, ref, result, true);
  return result;
}

/** importAllWith on a SQLite handle. */
export function importAllOn(db: Database): ImportAllResult {
  return importAllWith(sqliteImportDb(db));
}

/** What importAll reports when no database can be reached: one failure per global store. */
export function unreachableResult(error: unknown): ImportAllResult {
  const failures = globalStores().map((store) => ({
    store,
    world: null,
    message: `${labelOf({ store, world: null })} cannot be imported (${reasonOf(error)})`,
  }));
  return { outcomes: [], failures };
}

/** Import the store's legacy file when the pending check finds one. [] when nothing was pending. */
export function ensureImported(ref: StoreRef): ImportOutcome[] {
  if (!isPending(ref)) return [];
  return importStoreOn(openState(), ref);
}

/** Import every store (see importAllOn), collecting failures instead of
 * throwing. When this call is the one that opens the database, the import
 * that first open ran is this call's result. */
export function importAll(): ImportAllResult {
  let opened: ReturnType<typeof openStateReporting>;
  try {
    opened = openStateReporting();
  } catch (error) {
    return unreachableResult(error);
  }
  return opened.firstOpen ?? importAllOn(opened.db);
}
