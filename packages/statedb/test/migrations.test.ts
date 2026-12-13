import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { paths, StateWriteError } from "@sil/core";
import { closeState, MIGRATIONS, SCHEMA_VERSION } from "../src/index.ts";
import { DERIVE_BATCH_ROWS } from "../src/log-row.ts";
import { openState } from "../src/testing.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-migrations-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  try {
    closeState();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

const pragma = (db: Database, name: string): unknown => Object.values(db.query(`PRAGMA ${name}`).get() as object)[0];
const tables = (db: Database): string[] =>
  (db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
const columns = (db: Database, table: string): string[] =>
  (db.query(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name);

const INDEX_COLUMNS = [
  "path", "dir_world", "id", "world", "pattern", "session_id", "created", "created_at",
  "head", "size", "mtime_ms", "ino", "indexed_at",
];

function rawDb(): Database {
  const p = paths.loopStateDb();
  mkdirSync(dirname(p), { recursive: true });
  return new Database(p, { create: true });
}

describe("schema v4", () => {
  test("a v1 database upgrades to the current version and keeps its rows", () => {
    const raw = rawDb();
    try {
      MIGRATIONS[0]!.up(raw);
      raw.run("PRAGMA user_version = 1");
      raw.run("INSERT INTO meta (key, value) VALUES ('created_at', '2026-01-01T00:00:00.000Z')");
      raw.run(
        "INSERT INTO legacy_imports (id, store, original_path, state, lines_imported, started_at) VALUES (7, 'critic', '/old/critic.jsonl', 'verified', 1, 's')",
      );
      raw.run(
        `INSERT INTO log_records (id, stream, ts, world, body, recorded_at, import_id) VALUES (3, 'critic', 't1', 'w', '{"ts":"t1","world":"w"}', 'r1', 7)`,
      );
      raw.run(
        "INSERT INTO quarantine (id, store, source, import_id, line_no, reason, raw, quarantined_at) VALUES (5, 'critic', '/old/critic.jsonl', 7, 2, 'not JSON', 'oops', 'q1')",
      );
    } finally {
      raw.close();
    }

    const db = openState();
    // The ladder runs on to the current version; this test pins what the upgrade kept.
    expect(pragma(db, "user_version")).toBe(5);
    expect(tables(db)).toContain("docs");
    expect(tables(db)).toContain("aliases");
    expect(columns(db, "quarantine")).toContain("world");
    expect(columns(db, "reflection_index")).toEqual(INDEX_COLUMNS);
    expect(db.query("SELECT value FROM meta WHERE key = 'created_at'").get()).toEqual({ value: "2026-01-01T00:00:00.000Z" });
    expect(db.query("SELECT id, store, original_path, state, lines_imported, started_at FROM legacy_imports").all()).toEqual([
      { id: 7, store: "critic", original_path: "/old/critic.jsonl", state: "verified", lines_imported: 1, started_at: "s" },
    ]);
    expect(db.query("SELECT id, stream, ts, world, body, recorded_at, import_id FROM log_records").all()).toEqual([
      { id: 3, stream: "critic", ts: "t1", world: "w", body: '{"ts":"t1","world":"w"}', recorded_at: "r1", import_id: 7 },
    ]);
    expect(db.query("SELECT id, store, source, import_id, line_no, reason, raw, quarantined_at, world FROM quarantine").all()).toEqual([
      { id: 5, store: "critic", source: "/old/critic.jsonl", import_id: 7, line_no: 2, reason: "not JSON", raw: "oops", quarantined_at: "q1", world: null },
    ]);
  });

  test("a fresh database has the reflection index", () => {
    const db = openState();
    expect(pragma(db, "user_version")).toBe(5);
    expect(tables(db)).toContain("docs");
    expect(tables(db)).toContain("aliases");
    expect(columns(db, "docs")).toEqual(["name", "world", "body", "updated_at"]);
    expect(columns(db, "aliases")).toEqual(["world", "alias", "canonical"]);
    expect(columns(db, "quarantine")).toContain("world");
    expect(columns(db, "reflection_index")).toEqual(INDEX_COLUMNS);
    const indexes = db.query("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'reflection_index' AND sql IS NOT NULL").all();
    expect(indexes).toEqual([{ name: "reflection_index_world" }]);
  });
});

const indexes = (db: Database): string[] =>
  (db.query("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]).map((r) => r.name);

describe("schema v3", () => {
  test("a v2 database upgrades through v3 and keeps its rows", () => {
    const raw = rawDb();
    try {
      MIGRATIONS[0]!.up(raw);
      MIGRATIONS[1]!.up(raw);
      raw.run("PRAGMA user_version = 2");
      raw.run(
        "INSERT INTO legacy_imports (id, store, world, original_path, state, lines_imported, started_at) VALUES (7, 'refine_attempts', 'w', '/old/w.json', 'verified', 1, 's')",
      );
      raw.run(
        `INSERT INTO log_records (id, stream, ts, world, body, recorded_at, import_id) VALUES (3, 'critic', 't1', 'w', '{"ts":"t1","world":"w"}', 'r1', 7)`,
      );
      raw.run(
        "INSERT INTO quarantine (id, store, source, import_id, line_no, reason, raw, quarantined_at, world) VALUES (5, 'refine_attempts', '/old/w.json', 7, NULL, 'not JSON', 'oops', 'q1', 'w')",
      );
      raw.run(`INSERT INTO docs (name, world, body, updated_at) VALUES ('worker_status', '', '{"state":"idle"}', 'u1')`);
      raw.run("INSERT INTO aliases (world, alias, canonical) VALUES ('w', 'old', 'new')");
    } finally {
      raw.close();
    }

    const db = openState();
    expect(pragma(db, "user_version")).toBe(5);
    expect(indexes(db)).toContain("log_records_usage_ref");
    expect(tables(db)).toContain("reflection_index");
    expect(db.query("SELECT id, store, world, original_path, state, lines_imported, started_at FROM legacy_imports").all()).toEqual([
      { id: 7, store: "refine_attempts", world: "w", original_path: "/old/w.json", state: "verified", lines_imported: 1, started_at: "s" },
    ]);
    expect(db.query("SELECT id, stream, ts, world, body, recorded_at, import_id FROM log_records").all()).toEqual([
      { id: 3, stream: "critic", ts: "t1", world: "w", body: '{"ts":"t1","world":"w"}', recorded_at: "r1", import_id: 7 },
    ]);
    expect(db.query("SELECT id, store, source, import_id, line_no, reason, raw, quarantined_at, world FROM quarantine").all()).toEqual([
      { id: 5, store: "refine_attempts", source: "/old/w.json", import_id: 7, line_no: null, reason: "not JSON", raw: "oops", quarantined_at: "q1", world: "w" },
    ]);
    expect(db.query("SELECT name, world, body, updated_at FROM docs").all()).toEqual([
      { name: "worker_status", world: "", body: '{"state":"idle"}', updated_at: "u1" },
    ]);
    expect(db.query("SELECT world, alias, canonical FROM aliases").all()).toEqual([{ world: "w", alias: "old", canonical: "new" }]);
  });

  test("a fresh database has the usage index", () => {
    const db = openState();
    expect(indexes(db)).toContain("log_records_usage_ref");
    expect(pragma(db, "user_version")).toBe(5);
  });

  test("a database newer than the build is refused", () => {
    const raw = rawDb();
    try {
      raw.run("PRAGMA user_version = 6");
    } finally {
      raw.close();
    }
    expect(() => openState()).toThrow(new StateWriteError("loop state was written by a newer sil (schema 6, this build knows 5)"));
  });

  test("the last ladder step is the build's version", () => {
    expect(MIGRATIONS.at(-1)!.version).toBe(SCHEMA_VERSION);
  });

  // Phase 3 and phase 4 were built on parallel branches that each added one
  // step; a gap here would leave a database upgraded by one branch's build
  // without the other's step forever.
  test("the ladder is contiguous from 1 to the build's version", () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual(Array.from({ length: SCHEMA_VERSION }, (_, i) => i + 1));
  });
});

/** A database at v4, as a 1.11 build left it, with `bodies` as raw usage rows. */
function v4Database(bodies: string[], extra: (raw: Database) => void = () => {}): void {
  const raw = rawDb();
  try {
    for (const step of MIGRATIONS.slice(0, 4)) step.up(raw);
    raw.run("PRAGMA user_version = 4");
    const insert = raw.query("INSERT INTO log_records (stream, ts, world, body, recorded_at) VALUES ('usage_events', NULL, NULL, ?, 'r')");
    raw.transaction(() => {
      for (const body of bodies) insert.run(body);
    })();
    extra(raw);
  } finally {
    raw.close();
  }
}

const refKind = (db: Database): { id: number; ref: string | null; kind: string | null; body: string }[] =>
  db.query("SELECT id, ref, kind, body FROM log_records ORDER BY id").all() as { id: number; ref: string | null; kind: string | null; body: string }[];

const AWKWARD = [
  '{"ts":"t","world":"w","ref":"skill:a","ref":"skill:b"}',
  '{"ref":"skill:c","kind":"skill","kind":"hook_run"}',
  '{"ref":7,"kind":"skill"}',
  '{"ref":{"name":"skill:d"},"kind":["x"]}',
  '{"ref":"skill:zażółć 🦀","kind":"użycie"}',
  '{"ref":"skill:e","ref":7}',
  '{"other":1}',
];

describe("schema v5", () => {
  test("a v4 database gets ref and kind backfilled from the last value of each key", () => {
    v4Database(AWKWARD);
    const db = openState();
    expect(pragma(db, "user_version")).toBe(5);
    expect(columns(db, "log_records")).toEqual(["id", "stream", "ts", "world", "body", "recorded_at", "import_id", "ref", "kind", "cols"]);
    expect(db.query("SELECT count(*) AS n FROM log_records WHERE cols IS NOT 1").get()).toEqual({ n: 0 });
    expect(refKind(db)).toEqual([
      { id: 1, ref: "skill:b", kind: null, body: AWKWARD[0]! },
      { id: 2, ref: "skill:c", kind: "hook_run", body: AWKWARD[1]! },
      { id: 3, ref: null, kind: "skill", body: AWKWARD[2]! },
      { id: 4, ref: null, kind: null, body: AWKWARD[3]! },
      { id: 5, ref: "skill:zażółć 🦀", kind: "użycie", body: AWKWARD[4]! },
      { id: 6, ref: null, kind: null, body: AWKWARD[5]! },
      { id: 7, ref: null, kind: null, body: AWKWARD[6]! },
    ]);
    const index = db.query("SELECT sql FROM sqlite_master WHERE name = 'log_records_usage_ref'").get() as { sql: string };
    expect(index.sql).toBe("CREATE INDEX log_records_usage_ref ON log_records (stream, world, ref, ts)");
  });

  test("the backfill reaches every row past the first batch", () => {
    const n = DERIVE_BATCH_ROWS * 2 + 3;
    v4Database(Array.from({ length: n }, (_, i) => JSON.stringify({ ref: `skill:${i}`, kind: "skill" })));
    const db = openState();
    const rows = db.query("SELECT id, ref FROM log_records ORDER BY id").all() as { id: number; ref: string | null }[];
    expect(rows).toHaveLength(n);
    expect(rows.filter((r, i) => r.ref !== `skill:${i}`)).toEqual([]);
  });

  test("the backfill reaches id 0, a negative id and an id past 2^53", () => {
    v4Database([], (raw) => {
      const insert = raw.query("INSERT INTO log_records (id, stream, ts, world, body, recorded_at) VALUES (CAST(? AS INTEGER), 'usage_events', NULL, NULL, ?, 'r')");
      insert.run("0", '{"ref":"skill:zero"}');
      insert.run("-5", '{"ref":"skill:negative"}');
      insert.run("9007199254740995", '{"ref":"skill:big"}');
    });
    const db = openState();
    expect(db.query("SELECT CAST(id AS TEXT) AS id, ref FROM log_records ORDER BY id").all()).toEqual([
      { id: "-5", ref: "skill:negative" },
      { id: "0", ref: "skill:zero" },
      { id: "9007199254740995", ref: "skill:big" },
    ]);
  });

  test("reopening a v5 database changes nothing", () => {
    v4Database(AWKWARD);
    const first = refKind(openState());
    closeState();
    const db = openState();
    expect(pragma(db, "user_version")).toBe(5);
    expect(refKind(db)).toEqual(first);
  });

  test("a body JSON.parse refuses stops the step and leaves the database at v4", () => {
    // No writer stores such a body; the v3 index and the CHECK both refuse
    // one, so the fixture drops the index and switches the check off.
    v4Database(AWKWARD, (raw) => {
      raw.run("DROP INDEX log_records_usage_ref");
      raw.run("CREATE INDEX log_records_usage_ref ON log_records (stream, world, ts)");
      raw.run("PRAGMA ignore_check_constraints = ON");
      raw.run(`INSERT INTO log_records (stream, ts, world, body, recorded_at) VALUES ('usage_events', NULL, NULL, '{"ref":', 'r')`);
    });
    let error: unknown = null;
    try {
      openState();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(StateWriteError);
    expect((error as Error).message).toBe("loop state: cannot migrate to schema 5 (log_records row 8 has a body JSON.parse refuses)");
    closeState();
    const raw = rawDb();
    try {
      expect(pragma(raw, "user_version")).toBe(4);
      expect(columns(raw, "log_records")).not.toContain("ref");
    } finally {
      raw.close();
    }
  });
});
