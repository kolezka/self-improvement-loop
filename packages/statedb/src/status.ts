// What `sil state` shows and does: status, quarantine list and drop, and the
// export back to the legacy file paths (design D14). The logic here is shared
// by both backends; each supplies a StatusDb with the statements it needs
// (SQLite below, postgres in pg-import.ts).

import type { Database } from "bun:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fsx, paths, StateReadError, StateWriteError, WORLD_NAME_RE } from "@sil/core";
import { ensureImported, importAll, type ImportAllResult, importAllOn, type ImportDb, legacyIo, reasonOf, SUSPENDED_KEY, sqliteImportDb } from "./import.ts";
import { quarantineCountOn, quarantinedMessage, storeRef, strictStoreImportError } from "./docs.ts";
import { openState, openStateReporting } from "./open.ts";
import { spillPending } from "./spill.ts";
import { type DocName, legacyWorldsReport, type PerWorldStore, type StoreName, type StoreRef, STORES } from "./stores.ts";
import { type Stream, STREAMS, strictImportError } from "./streams.ts";

export type BackupCheck = "ok" | "missing" | "grew" | "changed";

export interface StatusImport {
  store: string;
  world: string | null;
  state: string;
  /** The file the import claimed: `P`, a sealed segment or the open spill file. */
  originalPath: string;
  backupPath: string | null;
  failure: string | null;
  /** Lines imported as rows. */
  lines: number;
  /** Verified rows only; null for `failed` rows. */
  backupCheck: BackupCheck | null;
  /** Bytes past the recorded size when `backupCheck` is "grew", else null. */
  grewBytes: number | null;
}

export interface StateStatus {
  dbPath: string;
  schemaVersion: number;
  fsClass: string | null;
  /** The export time while `sil state export` has suspended legacy imports, else null. */
  suspended: string | null;
  streams: Record<GlobalStream, { rows: number; quarantined: number; pending: boolean }>;
  /** Every world of a per-world stream seen, sorted by world. */
  worldStreams: StatusStream[];
  /** Every document and aliases world seen, sorted by store then world. */
  docs: StatusDoc[];
  /** Legacy files whose raw on-disk world names cannot be imported safely. */
  invalidWorldEntries: { store: PerWorldStore; name: string }[];
  imports: StatusImport[];
  /** Reflection index rows per dir_world, sorted by world. */
  reflectionIndex: { world: string; rows: number }[];
  /** Postgres only: the connection's TLS. "unverified" means encrypted with
   * SIL_STATE_PG_TLS_INSECURE=1, the server certificate never checked. */
  tls?: "verified" | "unverified" | "off";
}

/** `rows` is 0 or 1 for a document and the pair count for aliases. */
export interface StatusDoc {
  store: DocName | "aliases";
  world: string | null;
  rows: number;
  quarantined: number;
  pending: boolean;
}

export type GlobalStream = Exclude<Stream, "payload_samples">;

/** One world of a per-world stream. */
export interface StatusStream {
  store: "payload_samples";
  world: string;
  rows: number;
  quarantined: number;
  pending: boolean;
}

const STREAM_NAMES = (Object.keys(STREAMS) as Stream[]).filter((stream) => !STREAMS[stream].perWorld) as GlobalStream[];
type DocStore = DocName | "aliases";
const DOC_STORES = (Object.keys(STORES) as StoreName[]).filter((store) => STORES[store].kind !== "stream") as DocStore[];
const isDocStore = (store: string): store is DocStore => (DOC_STORES as string[]).includes(store);
const PER_WORLD_DOC_STORES = DOC_STORES.filter((store) => STORES[store].perWorld) as Exclude<PerWorldStore, "payload_samples">[];
const GLOBAL_DOC_STORES = DOC_STORES.filter((store) => !STORES[store].perWorld);
const PER_WORLD_STORES: readonly PerWorldStore[] = [...PER_WORLD_DOC_STORES, "payload_samples"];

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Sort refs by store, then world (null first). */
const byStoreThenWorld = (a: StoreRef, b: StoreRef): number =>
  cmp(a.store, b.store) || (a.world === b.world ? 0 : a.world === null ? -1 : b.world === null ? 1 : cmp(a.world, b.world));

/** The D6 pending check for one store and world: its legacy path or its claim
 * exists, or, for a stream, a segment, a claim or a nonempty open spill file
 * waits in its spill dir (D5). */
function pendingAt(ref: StoreRef): boolean {
  const legacy = STORES[ref.store].legacyPath(ref.world);
  try {
    return present(legacy) || present(`${legacy}.importing`) || (STORES[ref.store].kind === "stream" && spillPending(legacy));
  } catch (error) {
    throw new StateReadError(`${STORES[ref.store].label(ref.world)} cannot be checked (${fsx.errnoCode(error) || reasonOf(error)})`);
  }
}

/** Per-world legacy files, as StateReadError when they cannot be listed. */
function legacyWorldsReportOrThrow(store: PerWorldStore): { worlds: string[]; invalid: string[] } {
  try {
    return legacyWorldsReport(store);
  } catch (error) {
    throw new StateReadError(`the legacy ${store} files cannot be listed (${fsx.errnoCode(error) || reasonOf(error)})`);
  }
}

/** What the database holds for status and export, read in one snapshot:
 * aggregates only, never a body. */
export interface StatusFacts {
  /** The backend's schema version. */
  version: number;
  fsClass: string | null;
  suspended: string | null;
  /** log_records rows per stream and world. */
  rows: { stream: string; world: string | null; n: number }[];
  /** quarantine rows per store and world. */
  quarantine: { store: string; world: string | null; n: number }[];
  /** docs rows per name and row world (1 each), and aliases rows per world under store 'aliases'. */
  docs: { store: string; world: string; n: number }[];
  /** Every distinct store and world of legacy_imports. */
  importRefs: { store: string; world: string | null }[];
  /** legacy_imports rows status shows, in id order (see IMPORT_ROWS_SQL). */
  imports: ImportRowFull[];
  /** reflection_index rows per dir_world, sorted by world. */
  reflectionIndex: { world: string; rows: number }[];
}

/** The legacy_imports rows status shows. A failed row is history once a later
 * verified import of the same file (store, dev, ino) succeeded; a superseded
 * export row without a backup is hidden. Plain SQL both backends run. */
export const IMPORT_ROWS_SQL = (t: (table: string) => string): string =>
  `SELECT id, store, world, state, backup_path, failure, lines_imported, sha256, size, original_path, dev, ino FROM ${t("legacy_imports")} f
   WHERE (f.state = 'verified' OR NOT EXISTS (
     SELECT 1 FROM ${t("legacy_imports")} v WHERE v.state = 'verified' AND v.id > f.id
       AND v.store = f.store AND v.dev = f.dev AND v.ino = f.ino))
     AND NOT (f.origin = 'export' AND f.superseded_by IS NOT NULL AND f.backup_path IS NULL)
   ORDER BY id`;

/** The statements status, export and migrate run, on one backend. */
export interface StatusDb extends ImportDb {
  /** StatusFacts in a read snapshot of its own. */
  snapshotFacts(): StatusFacts;
  /** StatusFacts inside the caller's write transaction. */
  facts(): StatusFacts;
  /** A stream's bodies in id order (one world's for a per-world stream) and its quarantine count, inside the caller's transaction. */
  exportBodies(ref: StoreRef): { bodies: string[]; quarantined: number };
  /** Quarantine rows for exactly this store and world, inside the caller's transaction. */
  quarantineCount(ref: StoreRef): number;
  /** The aliases of `rowWorld` sorted by alias in byte order. */
  aliasRows(rowWorld: string): [string, string][];
  /** The stored body of a document, or null. */
  docBody(name: string, rowWorld: string): string | null;
  /** The newest verified row recorded for exactly these bytes at `target`. */
  matchVerified(target: string, dev: number, ino: number, size: number, sha256: string): { id: number; origin: string } | null;
  /** A verified export row for a staged file; returns its id. */
  recordExport(ref: StoreRef, target: string, lines: number, sha256: string, size: number, dev: number, ino: number, now: string): number;
  setSuspended(now: string): void;
  /** Outside any transaction. */
  markSuperseded(rowId: number, supersedes: number): void;
  /** The StateReadError a failed read of `label` throws on this backend. */
  readError(label: string, error: unknown): StateReadError;
}

/** The SQLite statements of status and export, on `db`. */
export function sqliteStatusDb(db: Database): StatusDb {
  const facts = (): StatusFacts => {
    const version = Number(Object.values(db.query("PRAGMA user_version").get() as object)[0]);
    const fs = db.query("SELECT value FROM meta WHERE key = 'fs_class'").get() as { value: string } | null;
    const suspended = db.query("SELECT value FROM meta WHERE key = ?").get(SUSPENDED_KEY) as { value: string } | null;
    return {
      version,
      fsClass: fs?.value ?? null,
      suspended: suspended?.value ?? null,
      rows: db.query("SELECT stream, world, count(*) AS n FROM log_records GROUP BY stream, world").all() as StatusFacts["rows"],
      quarantine: db.query("SELECT store, world, count(*) AS n FROM quarantine GROUP BY store, world").all() as StatusFacts["quarantine"],
      docs: db
        .query("SELECT name AS store, world, count(*) AS n FROM docs GROUP BY name, world UNION ALL SELECT 'aliases', world, count(*) FROM aliases GROUP BY world")
        .all() as StatusFacts["docs"],
      importRefs: db.query("SELECT DISTINCT store, world FROM legacy_imports").all() as StatusFacts["importRefs"],
      imports: db.query(IMPORT_ROWS_SQL((table) => table)).all() as ImportRowFull[],
      reflectionIndex: db
        .query("SELECT dir_world AS world, count(*) AS rows FROM reflection_index GROUP BY dir_world ORDER BY dir_world")
        .all() as StatusFacts["reflectionIndex"],
    };
  };
  return {
    ...sqliteImportDb(db),
    facts,
    snapshotFacts: () => inSnapshot(db, facts),
    exportBodies: (ref) => {
      const rows = ref.world === null
        ? db.query("SELECT body FROM log_records WHERE stream = ? ORDER BY id").all(ref.store)
        : db.query("SELECT body FROM log_records WHERE stream = ? AND world = ? ORDER BY id").all(ref.store, ref.world);
      const bodies = (rows as { body: string }[]).map((r) => r.body);
      const quarantined = ref.world === null
        ? (db.query("SELECT count(*) AS n FROM quarantine WHERE store = ?").get(ref.store) as { n: number }).n
        : quarantineCountOn(db, ref);
      return { bodies, quarantined };
    },
    quarantineCount: (ref) => quarantineCountOn(db, ref),
    aliasRows: (rowWorld) =>
      (db.query("SELECT alias, canonical FROM aliases WHERE world = ? ORDER BY alias").all(rowWorld) as { alias: string; canonical: string }[]).map(
        (row): [string, string] => [row.alias, row.canonical],
      ),
    docBody: (name, rowWorld) => (db.query("SELECT body FROM docs WHERE name = ? AND world = ?").get(name, rowWorld) as { body: string } | null)?.body ?? null,
    matchVerified: (target, dev, ino, size, digest) =>
      db
        .query(
          `SELECT id, origin FROM legacy_imports WHERE state = 'verified' AND original_path = ? AND dev = ? AND ino = ? AND size = ? AND sha256 = ?
           ORDER BY id DESC LIMIT 1`,
        )
        .get(target, dev, ino, size, digest) as { id: number; origin: string } | null,
    recordExport: (ref, target, lines, digest, size, dev, ino, now) =>
      (
        db
          .query(
            `INSERT INTO legacy_imports (store, world, original_path, backup_path, state, origin, lines_imported, sha256, size, dev, ino, started_at, verified_at)
             VALUES (?, ?, ?, NULL, 'verified', 'export', ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          )
          .get(ref.store, ref.world, target, lines, digest, size, dev, ino, now, now) as { id: number }
      ).id,
    setSuspended: (now) => {
      db.query("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(SUSPENDED_KEY, now);
    },
    markSuperseded: (rowId, supersedes) => {
      db.query("UPDATE legacy_imports SET superseded_by = ? WHERE id = ? AND origin = 'export'").run(rowId, supersedes);
    },
    readError: (label, error) => new StateReadError(`${label} cannot be read (${reasonOf(error)})`),
  };
}

const factWorld = (world: string | null): string => world ?? "\0";

/** Count lookups over StatusFacts. */
function factIndex(facts: StatusFacts): {
  streamRows(stream: string, world?: string): number;
  quarantined(store: string, world?: string | null): number;
  docRows(ref: StoreRef): number;
} {
  const rows = new Map<string, number>();
  const rowsByStream = new Map<string, number>();
  for (const r of facts.rows) {
    rows.set(`${r.stream}\0${factWorld(r.world)}`, Number(r.n));
    rowsByStream.set(r.stream, (rowsByStream.get(r.stream) ?? 0) + Number(r.n));
  }
  const quarantine = new Map<string, number>();
  const quarantineByStore = new Map<string, number>();
  for (const q of facts.quarantine) {
    quarantine.set(`${q.store}\0${factWorld(q.world)}`, Number(q.n));
    quarantineByStore.set(q.store, (quarantineByStore.get(q.store) ?? 0) + Number(q.n));
  }
  const docs = new Map<string, number>();
  for (const d of facts.docs) docs.set(`${d.store}\0${d.world}`, Number(d.n));
  return {
    streamRows: (stream, world) => (world === undefined ? rowsByStream.get(stream) : rows.get(`${stream}\0${world}`)) ?? 0,
    quarantined: (store, world) => (world === undefined ? quarantineByStore.get(store) : quarantine.get(`${store}\0${factWorld(world)}`)) ?? 0,
    docRows: (ref) => docs.get(`${ref.store}\0${ref.world ?? ""}`) ?? 0,
  };
}

/** Every world of the payload samples stream: rows, quarantine rows and import
 * rows in the database, plus each legacyWorlds() world. Sorted and unique.
 * Throws StateReadError when the legacy files cannot be listed. */
function payloadWorlds(facts: StatusFacts): string[] {
  const found = [
    ...facts.rows.filter((r) => r.stream === "payload_samples").map((r) => r.world),
    ...facts.quarantine.filter((q) => q.store === "payload_samples").map((q) => q.world),
    ...facts.importRefs.filter((i) => i.store === "payload_samples").map((i) => i.world),
  ].filter((world): world is string => world !== null);
  return [...new Set([...found, ...legacyWorldsReportOrThrow("payload_samples").worlds])].sort(cmp);
}

/** Every document and aliases world the database has seen: rows, quarantine
 * rows and import rows. A per-world row without a world is not a ref. */
function docRefsOf(facts: StatusFacts): StoreRef[] {
  const found: { store: string; world: string | null }[] = [...facts.docs, ...facts.quarantine, ...facts.importRefs];
  const refs: StoreRef[] = [];
  for (const { store, world } of found) {
    if (!isDocStore(store)) continue;
    const perWorld = STORES[store].perWorld;
    if (perWorld && (world === null || world === "")) continue;
    refs.push({ store, world: perWorld ? world : null });
  }
  return refs;
}

/** Refs with a legacy file at the old path: a global document whose file or
 * claim exists, and every legacyWorlds() world. Throws StateReadError when a
 * path cannot be checked or the worlds cannot be listed. */
function legacyDocRefs(): StoreRef[] {
  const refs: StoreRef[] = [];
  for (const store of GLOBAL_DOC_STORES) if (pendingAt({ store, world: null })) refs.push({ store, world: null });
  for (const store of PER_WORLD_DOC_STORES) for (const world of legacyWorldsReportOrThrow(store).worlds) refs.push({ store, world });
  return refs;
}

/** Every document and aliases ref the loop state or the legacy paths know,
 * unique and sorted. Status and export both enumerate through this, so a
 * file with no loop-state trace is never left out of either. */
function allDocRefs(facts: StatusFacts): StoreRef[] {
  return uniqueSorted([...docRefsOf(facts), ...legacyDocRefs()]);
}

/** Unique refs, sorted by store then world. */
function uniqueSorted(refs: StoreRef[]): StoreRef[] {
  const byKey = new Map<string, StoreRef>();
  for (const ref of refs) byKey.set(refKey(ref), ref);
  return [...byKey.values()].sort(byStoreThenWorld);
}

const refKey = (ref: StoreRef): string => `${ref.store}\0${ref.world ?? ""}`;

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** True when the path exists; ENOENT is false, any other stat error throws. */
function present(path: string): boolean {
  try {
    statSync(path);
    return true;
  } catch (error) {
    if (fsx.errnoCode(error) === "ENOENT") return false;
    throw error;
  }
}

/** Run `fn` in one read snapshot. */
function inSnapshot<T>(db: Database, fn: () => T): T {
  db.run("BEGIN");
  try {
    const value = fn();
    db.run("COMMIT");
    return value;
  } finally {
    if (db.inTransaction) db.run("ROLLBACK");
  }
}

export interface ImportRowFull {
  id: number;
  store: string;
  world: string | null;
  state: string;
  backup_path: string | null;
  failure: string | null;
  lines_imported: number;
  sha256: string | null;
  size: number | null;
  original_path: string;
  dev: number | null;
  ino: number | null;
}

function labelOf(store: string, world: string | null): string {
  if (!Object.hasOwn(STORES, store)) return store;
  const spec = STORES[store as StoreName];
  return spec.perWorld && world === null ? store : spec.label(world);
}

/** Re-read a backup and compare it with the bytes its import row recorded. */
function checkBackup(row: ImportRowFull): { check: BackupCheck | null; grewBytes: number | null } {
  // An export row (D14) has no backup until migrate claims its file. Its file
  // sits at the legacy path; only a missing or replaced file is worth showing.
  if (!row.backup_path) {
    let current: { dev: number; ino: number };
    try {
      current = statSync(row.original_path);
    } catch (error) {
      if (fsx.errnoCode(error) === "ENOENT") return { check: "missing", grewBytes: null };
      throw new StateReadError(`the export of ${labelOf(row.store, row.world)} cannot be checked (${fsx.errnoCode(error) || reasonOf(error)})`);
    }
    const same = current.dev === row.dev && current.ino === row.ino;
    return { check: same ? null : "changed", grewBytes: null };
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(row.backup_path);
  } catch (error) {
    if (fsx.errnoCode(error) === "ENOENT") return { check: "missing", grewBytes: null };
    throw new StateReadError(`the backup of ${labelOf(row.store, row.world)} cannot be read (${fsx.errnoCode(error) || reasonOf(error)})`);
  }
  const size = row.size ?? -1;
  if (bytes.length === size && sha256(bytes) === row.sha256) return { check: "ok", grewBytes: null };
  if (size >= 0 && bytes.length > size && sha256(bytes.subarray(0, size)) === row.sha256) return { check: "grew", grewBytes: bytes.length - size };
  return { check: "changed", grewBytes: null };
}

/** Everything `sil state status` shows. Opening the database runs the
 * first-open import, so `pending` is what is still waiting after it. */
export function stateStatus(): StateStatus {
  return stateStatusWith(sqliteStatusDb(openState()), resolve(paths.loopStateDb()));
}

/** stateStatus on any backend; `dbPath` names where its state lives. */
export function stateStatusWith(db: StatusDb, dbPath: string): StateStatus {
  let facts: StatusFacts;
  try {
    facts = db.snapshotFacts();
  } catch (error) {
    throw db.readError("loop state", error);
  }
  const at = factIndex(facts);

  const streams = {} as StateStatus["streams"];
  for (const stream of STREAM_NAMES) {
    streams[stream] = { rows: at.streamRows(stream), quarantined: at.quarantined(stream), pending: pendingAt({ store: stream, world: null }) };
  }

  const worldStreams = payloadWorlds(facts).map(
    (world): StatusStream => ({
      store: "payload_samples",
      world,
      rows: at.streamRows("payload_samples", world),
      quarantined: at.quarantined("payload_samples", world),
      pending: pendingAt({ store: "payload_samples", world }),
    }),
  );

  const docs = allDocRefs(facts).map(
    (ref): StatusDoc => ({ store: ref.store as DocStore, world: ref.world, rows: at.docRows(ref), quarantined: at.quarantined(ref.store, ref.world), pending: pendingAt(ref) }),
  );

  const invalidWorldEntries = PER_WORLD_STORES.flatMap((store) =>
    legacyWorldsReportOrThrow(store).invalid.map((name) => ({ store, name })),
  );

  const imports = facts.imports.map((row): StatusImport => {
    const verified = row.state === "verified";
    const backup = verified ? checkBackup(row) : null;
    return {
      store: row.store,
      world: row.world,
      state: row.state,
      originalPath: row.original_path,
      backupPath: row.backup_path,
      failure: row.failure,
      lines: row.lines_imported,
      backupCheck: backup?.check ?? null,
      grewBytes: backup?.grewBytes ?? null,
    };
  });

  return {
    dbPath,
    schemaVersion: facts.version,
    fsClass: facts.fsClass,
    suspended: facts.suspended,
    streams,
    worldStreams,
    docs,
    invalidWorldEntries,
    imports,
    reflectionIndex: facts.reflectionIndex,
  };
}

export interface QuarantineEntry {
  id: number;
  store: string;
  world: string | null;
  source: string;
  lineNo: number | null;
  reason: string;
}

/** Quarantined lines and files in id order, for one store or all of them. */
export function listQuarantine(store?: StoreName): QuarantineEntry[] {
  const db = openState();
  try {
    const sql = "SELECT id, store, world, source, line_no AS lineNo, reason FROM quarantine";
    const rows = store === undefined ? db.query(`${sql} ORDER BY id`).all() : db.query(`${sql} WHERE store = ? ORDER BY id`).all(store);
    return rows as QuarantineEntry[];
  } catch (error) {
    throw new StateReadError(`the quarantine cannot be read (${reasonOf(error)})`);
  }
}

/** The label dropQuarantine's error names. */
export const quarantineLabel = (store: StoreName, world: string | null): string => `the quarantine of ${labelOf(store, world)}`;

/** Delete a store's quarantine rows: one world's when `world` is given, else
 * every world's. Their raw text stays in the backup file. Returns how many went. */
export function dropQuarantine(store: StoreName, world?: string): number {
  const ref = world === undefined ? null : storeRef(store, world);
  const db = openState();
  try {
    if (ref === null) return db.query("DELETE FROM quarantine WHERE store = ?").run(store).changes;
    return db.query("DELETE FROM quarantine WHERE store = ? AND world IS ?").run(store, ref.world).changes;
  } catch (error) {
    throw new StateWriteError(`${quarantineLabel(store, ref?.world ?? null)} cannot be written (${reasonOf(error)})`);
  }
}

export interface ExportLegacyResult {
  written: string[];
  refused: { store: StoreName; world: string | null; path: string; message: string }[];
  failures: { store: StoreName; world: string | null; message: string }[];
}

/** Why an existing target may not be replaced, or null when it may. Only a file
 * byte-identical to a recorded verified row for that path may go, and only
 * with `force`: anything else may hold lines the database does not have. */
function refusalFor(db: StatusDb, target: string, force: boolean): { message: string; supersedes: number | null } | null {
  let bytes: Buffer;
  let st: { dev: number; ino: number };
  try {
    st = statSync(target);
    bytes = readFileSync(target);
  } catch (error) {
    if (fsx.errnoCode(error) === "ENOENT") return null;
    throw error;
  }
  const match = db.matchVerified(target, st.dev, st.ino, bytes.length, sha256(bytes));
  if (!match) return { message: `${target} has lines that are not in the loop state; run sil state migrate first`, supersedes: null };
  if (!force) return { message: `${target} already exists; pass --force to overwrite it`, supersedes: null };
  return { message: "", supersedes: match.origin === "export" ? match.id : null };
}

interface Staged {
  ref: StoreRef;
  target: string;
  temp: string;
  /** The earlier export row this file replaces, marked only after the rename. */
  supersedes: number | null;
  rowId: number;
}

/** The legacy file text of a document or aliases world, in fsx.writeJson's
 * format, or null when it has no row. Read on `db` inside the caller's transaction. */
function docText(db: StatusDb, ref: StoreRef): { text: string; lines: number } | null {
  const rowWorld = ref.world ?? "";
  if (ref.store === "aliases") {
    const rows = db.aliasRows(rowWorld);
    if (rows.length === 0) return null;
    // fromEntries defines own keys, so a "__proto__" row is not lost to the setter.
    const map = Object.fromEntries(rows);
    return { text: `${JSON.stringify(map, null, 2)}\n`, lines: rows.length };
  }
  const body = db.docBody(ref.store, rowWorld);
  return body !== null ? { text: `${JSON.stringify(JSON.parse(body), null, 2)}\n`, lines: 1 } : null;
}

const plural = (n: number, word: string): string => `${n} ${n === 1 ? word : `${word}s`}`;

/** A stream's bodies for the export, inside the caller's transaction. Throws
 * StateReadError when the stream has quarantined lines (design D13). */
function exportBodies(db: StatusDb, stream: Stream, world: string | null): string[] {
  const ref: StoreRef = { store: stream, world: STREAMS[stream].perWorld ? world : null };
  const label = STREAMS[stream].label(ref.world);
  let read: { bodies: string[]; quarantined: number };
  try {
    read = db.exportBodies(ref);
  } catch (error) {
    throw new StateReadError(`${label} cannot be read (${reasonOf(error)})`);
  }
  if (read.quarantined > 0) throw new StateReadError(`${label} has ${plural(read.quarantined, "quarantined line")}; see sil state quarantine`);
  return read.bodies;
}

/** Write every store back to its legacy path (design D14): streams as JSONL,
 * one file per payload world (the worlds `sil state status` lists), documents
 * and aliases in fsx.writeJson's format. An existing file is
 * refused unless it is an unchanged recorded file and `force` is set; a store
 * with no rows writes nothing; a store that cannot be exported is a failure
 * and the others still go out. Files are written to temps, recorded as
 * `verified` import rows with the suspension of legacy imports in one
 * transaction, and renamed into place only after the commit, so a failed
 * export never touches an original and the next open does not import the
 * files again. */
export function exportLegacy(force: boolean): ExportLegacyResult {
  return exportLegacyWith(() => sqliteStatusDb(openState()), ensureImported, force);
}

/** exportLegacy on any backend. `open` gives the backend's StatusDb once
 * every pending file was imported through `importFirst`. */
export function exportLegacyWith(open: () => StatusDb, importOne: (ref: StoreRef) => unknown, force: boolean): ExportLegacyResult {
  const result: ExportLegacyResult = { written: [], refused: [], failures: [] };
  const fail = (ref: StoreRef, message: string): void => {
    result.failures.push({ store: ref.store, world: ref.world, message });
  };
  const refuse = (ref: StoreRef, path: string, message: string): void => {
    result.refused.push({ store: ref.store, world: ref.world, path, message });
  };
  // Every pending legacy file is imported first, so the export is never older than it.
  const ready: Stream[] = [];
  const notImported = new Set<string>();
  const importFirst = (ref: StoreRef): boolean => {
    try {
      importOne(ref);
      return true;
    } catch (error) {
      if (!(error instanceof StateReadError || error instanceof StateWriteError)) throw error;
      const message = STORES[ref.store].kind === "stream" ? strictImportError(ref.store as Stream, error, ref.world).message : strictStoreImportError(ref, error).message;
      fail(ref, message);
      notImported.add(refKey(ref));
      return false;
    }
  };
  for (const stream of STREAM_NAMES) if (importFirst({ store: stream, world: null })) ready.push(stream);
  for (const store of GLOBAL_DOC_STORES) importFirst({ store, world: null });
  // A world dir that cannot be listed fails the whole export as StateReadError.
  for (const store of PER_WORLD_DOC_STORES) for (const world of legacyWorldsReportOrThrow(store).worlds) importFirst({ store, world });
  for (const world of legacyWorldsReportOrThrow("payload_samples").worlds) importFirst({ store: "payload_samples", world });

  const db = open();
  const io = legacyIo();
  try {
    db.begin();
  } catch (error) {
    throw new StateWriteError(`loop state export cannot start (${reasonOf(error)})`);
  }
  const staged: Staged[] = [];
  try {
    const now = new Date().toISOString();
    /** Write `text` to a temp next to `target` and record it; a temp that cannot be written is a failure. */
    const stage = (ref: StoreRef, target: string, text: string, lines: number, supersedes: number | null): void => {
      const temp = `${target}.export-${process.pid}-${randomBytes(6).toString("hex")}`;
      try {
        fsx.ensureDir(dirname(target));
        writeFileSync(temp, text, { flag: "wx" });
      } catch (error) {
        rmSync(temp, { force: true });
        fail(ref, `${labelOf(ref.store, ref.world)} cannot be exported (${fsx.errnoCode(error) || reasonOf(error)})`);
        return;
      }
      // Record what is on disk; the rename keeps the inode.
      const entry: Staged = { ref, target, temp, supersedes, rowId: -1 };
      staged.push(entry);
      const st = io.stat(temp);
      const bytes = io.readFile(temp);
      entry.rowId = db.recordExport(ref, target, lines, sha256(bytes), bytes.length, st.dev, st.ino, now);
    };

    /** One stream, or one world of a per-world stream, as JSONL at its legacy path. */
    const stageStream = (stream: Stream, world: string | null): void => {
      const ref: StoreRef = { store: stream, world };
      const target = STREAMS[stream].legacyPath(world);
      let bodies: string[];
      try {
        // A quarantined world is refused here (design D13), as a global stream is.
        bodies = exportBodies(db, stream, world);
      } catch (error) {
        if (!(error instanceof StateReadError)) throw error;
        fail(ref, error.message);
        return;
      }
      const refusal = refusalFor(db, target, force);
      if (bodies.length === 0 && !refusal) return;
      if (refusal?.message) {
        refuse(ref, target, refusal.message);
        return;
      }
      stage(ref, target, bodies.length === 0 ? "" : `${bodies.join("\n")}\n`, bodies.length, refusal?.supersedes ?? null);
    };

    for (const stream of ready) stageStream(stream, null);
    const facts = db.facts();
    const payloadGroups = new Map<string, { world: string; target: string }[]>();
    for (const world of payloadWorlds(facts)) {
      const ref: StoreRef = { store: "payload_samples", world };
      const target = STREAMS.payload_samples.legacyPath(world);
      if (!(WORLD_NAME_RE.test(world) && paths.safeComponent(world) === world)) {
        refuse(ref, target, `${labelOf(ref.store, ref.world)}: world name is not path-safe`);
        continue;
      }
      const pathKey = target.toLowerCase();
      const group = payloadGroups.get(pathKey) ?? [];
      group.push({ world, target });
      payloadGroups.set(pathKey, group);
    }
    for (const group of payloadGroups.values()) {
      if (group.length > 1) {
        const names = group.map(({ world }) => world).join(", ");
        for (const { world, target } of group) {
          const ref: StoreRef = { store: "payload_samples", world };
          refuse(ref, target, `${labelOf(ref.store, ref.world)}: world names collide on a case-insensitive filesystem: ${names}`);
        }
        continue;
      }
      const [payload] = group;
      if (payload && !notImported.has(refKey({ store: "payload_samples", world: payload.world }))) {
        stageStream("payload_samples", payload.world);
      }
    }

    for (const ref of allDocRefs(facts)) {
      if (notImported.has(refKey(ref))) continue;
      const label = labelOf(ref.store, ref.world);
      let content: { text: string; lines: number } | null;
      try {
        // Like a stream with quarantined lines (design D13), never exported silently short.
        if (db.quarantineCount(ref) > 0) {
          fail(ref, quarantinedMessage(ref));
          continue;
        }
        content = docText(db, ref);
      } catch (error) {
        fail(ref, `${label} cannot be read (${reasonOf(error)})`);
        continue;
      }
      const target = STORES[ref.store].legacyPath(ref.world);
      const refusal = refusalFor(db, target, force);
      // Nothing in the loop state and no file at the path: nothing to write.
      if (content === null && !refusal) continue;
      if (refusal?.message) {
        refuse(ref, target, refusal.message);
        continue;
      }
      // An emptied store whose recorded file is still there (design D14, final
      // review I1): aliases get the empty map; a document has no empty form.
      if (content === null) {
        if (ref.store !== "aliases") {
          refuse(ref, target, `${target} holds ${label}, which no longer exists in the loop state`);
          continue;
        }
        content = { text: "{}\n", lines: 0 };
      }
      stage(ref, target, content.text, content.lines, refusal?.supersedes ?? null);
    }

    if (staged.length > 0) db.setSuspended(now);
    db.commit();
  } catch (error) {
    db.rollback();
    for (const s of staged) rmSync(s.temp, { force: true });
    if (error instanceof StateReadError) throw error;
    throw new StateWriteError(`loop state export cannot be recorded (${fsx.errnoCode(error) || reasonOf(error)})`);
  }
  for (const s of staged) {
    const label = labelOf(s.ref.store, s.ref.world);
    try {
      io.rename(s.temp, s.target);
      result.written.push(s.target);
    } catch (error) {
      // The original keeps its row, so a later migrate only moves it to a backup.
      // The row is committed; status shows its file as missing until this is fixed by hand.
      fail(s.ref, `${label} was exported but not moved into place (${fsx.errnoCode(error) || reasonOf(error)}); the export is at ${s.temp}`);
      continue;
    }
    // Keep the older row for crash recovery even if a migrate claimed it
    // before this rename. Only status hides a superseded export row.
    if (s.supersedes === null) continue;
    try {
      db.markSuperseded(s.rowId, s.supersedes);
    } catch (error) {
      fail(s.ref, `${label} was exported but its earlier export row was not marked as superseded (${reasonOf(error)})`);
    }
  }
  return result;
}

/** What `sil state migrate` does: clear the export's suspension of legacy
 * imports, then import every pending file. `resumed` is the export time it
 * cleared, or null when imports were not suspended. */
export function migrateLegacy(): ImportAllResult & { resumed: string | null } {
  let opened: ReturnType<typeof openStateReporting>;
  try {
    opened = openStateReporting();
  } catch {
    // importAll reports the failed open per stream.
    return { resumed: null, ...importAll() };
  }
  const { db } = opened;
  let resumed: string | null;
  try {
    const row = db.query("DELETE FROM meta WHERE key = ? RETURNING value").get(SUSPENDED_KEY) as { value: string } | null;
    resumed = row?.value ?? null;
  } catch (error) {
    throw new StateWriteError(`loop state cannot resume legacy imports (${reasonOf(error)})`);
  }
  // While suspended, the first open imported nothing, so import now.
  if (resumed === null && opened.firstOpen) return { resumed, ...opened.firstOpen };
  return { resumed, ...importAllOn(db) };
}
