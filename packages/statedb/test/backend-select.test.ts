// Which backend the public operations use: config.yaml `state.backend`.
// postgres never falls back to SQLite, with or without a DSN.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConfigError, paths, StateReadError, StateWriteError } from "@sil/core";
import type { PgTls } from "@sil/core/pg-url";
import * as statedb from "../src/index.ts";
import { appendRecord, closeState, readRecords } from "../src/index.ts";
import { sqliteBackend } from "../src/sqlite-backend.ts";
import { PgStateReadError, PgStateWriteError } from "../src/pg-backend.ts";
import { postgresBackend, stateBackend } from "../src/testing.ts";

const DSN_ENV = "SIL_TEST_STATE_DSN_SELECT";
const DSN = "postgres://sil_state:hunter2@db.example:5432/sil";
// Nothing listens on port 1, so a connect fails at once instead of after the connect timeout.
const REFUSED_DSN = "postgres://sil_state:hunter2@127.0.0.1:1/sil?sslmode=disable";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-select-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
  for (const k of [DSN_ENV, "SIL_STATE_PG_CA_FILE", "SIL_STATE_PG_TLS_INSECURE"]) {
    saved[k] = process.env[k];
    delete process.env[k];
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

function writeConfig(yaml: string): void {
  mkdirSync(paths.configDir(), { recursive: true });
  writeFileSync(paths.configFile(), yaml);
}

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

const POSTGRES = `state:\n  backend: postgres\n  dsn_env: ${DSN_ENV}\n`;

/** One call per StateBackend operation through the public barrel, plus the
 * sync state wrappers that reach the backend through readDoc and saveDoc. */
const ROUTED: Record<string, () => unknown> = {
  appendRecord: () => statedb.appendRecord("critic", { a: 1 }),
  readRecords: () => statedb.readRecords("critic", "tolerant"),
  readRowsAfter: () => statedb.readRowsAfter("critic", 0, 10),
  countQuarantined: () => statedb.countQuarantined("critic"),
  exportJsonl: () => statedb.exportJsonl("critic"),
  replaceStream: () => statedb.replaceStream("critic", "{}\n", "bundle", true),
  readDoc: () => statedb.readDoc("worker_status", null, "tolerant"),
  saveDoc: () => statedb.saveDoc("worker_status", null, { s: 1 }),
  readAliases: () => statedb.readAliases("alpha", "tolerant"),
  replaceAliases: () => statedb.replaceAliases("alpha", {}),
  readReflectionIndex: () => statedb.readReflectionIndex("alpha"),
  updateReflectionIndex: () => statedb.updateReflectionIndex("alpha", [], [{ path: "/x", indexedAt: "t" }]),
  usageCompactionCandidates: () => statedb.usageCompactionCandidates("2026-01-01T00:00:00Z", new Map()),
  nudgeFireTrimCandidates: () => statedb.nudgeFireTrimCandidates(1, new Map()),
  deleteRecordIds: () => statedb.deleteRecordIds("usage_events", [1]),
  trimStream: () => statedb.trimStream("hook_runs", null, 1),
  streamWorlds: () => statedb.streamWorlds("nudge_fires"),
  ensureImported: () => statedb.ensureImported({ store: "critic", world: null }),
  importAll: () => statedb.importAll(),
  stateStatus: () => statedb.stateStatus(),
  listQuarantine: () => statedb.listQuarantine(),
  dropQuarantine: () => statedb.dropQuarantine("critic"),
  exportLegacy: () => statedb.exportLegacy(false),
  migrateLegacy: () => statedb.migrateLegacy(),
};
const OPERATIONS: [string, () => unknown][] = [
  ...Object.entries(ROUTED),
  ["readSyncState", () => statedb.readSyncState("alpha")],
  ["writeSyncState", () => statedb.writeSyncState("alpha", statedb.emptySyncState())],
];

describe("state.backend selection", () => {
  test("the routing table below names every StateBackend operation", () => {
    expect(Object.keys(ROUTED).sort()).toEqual(Object.keys(sqliteBackend).filter((k) => k !== "close").sort());
  });

  test("no config.yaml and backend: sqlite both select the SQLite backend", () => {
    expect(stateBackend()).toBe(sqliteBackend);
    appendRecord("critic", { a: 1 });
    expect(existsSync(paths.loopStateDb())).toBe(true);
    closeState();
    writeConfig("state:\n  backend: sqlite\n");
    expect(stateBackend()).toBe(sqliteBackend);
    expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }]);
  });

  test("postgres without a DSN is a ConfigError from every operation, and no SQLite file appears", () => {
    writeConfig(POSTGRES);
    for (const [name, op] of OPERATIONS) {
      const error = caught(op);
      expect([name, error instanceof ConfigError]).toEqual([name, true]);
      expect((error as Error).message).toContain(`${DSN_ENV} is not set`);
    }
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });

  test("postgres with a DSN selects the postgres backend without connecting", () => {
    writeConfig(POSTGRES);
    process.env[DSN_ENV] = DSN;
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(postgresBackend.bridgeForTest()).toBeNull();
  });

  test("an unreachable postgres fails every operation loud as not sent, never names the password, and no SQLite file appears", () => {
    writeConfig(POSTGRES);
    process.env[DSN_ENV] = REFUSED_DSN;
    const tolerant = new Set(["readRecords", "readDoc", "readAliases"]);
    // Nothing is pending, so no import has a statement to send.
    const nothingPending = new Set(["ensureImported"]);
    // Reported per store as failures, as when SQLite cannot open.
    const reported = new Set(["importAll", "migrateLegacy"]);
    const writes = new Set(["appendRecord", "replaceStream", "saveDoc", "replaceAliases", "updateReflectionIndex", "deleteRecordIds", "trimStream", "writeSyncState", "dropQuarantine"]);
    for (const [name, op] of OPERATIONS) {
      const error = caught(op);
      if (tolerant.has(name) || nothingPending.has(name)) {
        expect([name, error]).toEqual([name, null]);
        continue;
      }
      if (reported.has(name)) {
        expect([name, error]).toEqual([name, null]);
        const result = op() as { outcomes: unknown[]; failures: { message: string }[] };
        expect([name, result.outcomes, result.failures.length > 0]).toEqual([name, [], true]);
        expect(result.failures.every((f) => f.message.includes("cannot connect to postgres") && !f.message.includes("hunter2"))).toBe(true);
        continue;
      }
      if (name === "exportLegacy") {
        expect([name, error instanceof StateWriteError]).toEqual([name, true]);
        expect((error as Error).message).toStartWith("loop state export cannot start (cannot connect to postgres");
        expect((error as Error).message).not.toContain("hunter2");
        continue;
      }
      const kind = writes.has(name) ? PgStateWriteError : PgStateReadError;
      expect([name, error instanceof kind, (error as PgStateReadError).outcome]).toEqual([name, true, "not_sent"]);
      expect((error as Error).message).toContain("cannot connect to postgres");
      expect((error as Error).message).not.toContain("hunter2");
      expect((error as Error).message).not.toContain(REFUSED_DSN);
    }
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });

  test("a DSN that is not postgres:// is a ConfigError at selection, and no database file appears", () => {
    writeConfig(POSTGRES);
    const file = join(tmp, "not-postgres.db");
    for (const dsn of [`sqlite://${file}`, `file://${file}`, `mysql://u:hunter2@127.0.0.1/x`]) {
      closeState();
      process.env[DSN_ENV] = dsn;
      const error = caught(() => appendRecord("critic", { a: 1 }));
      expect([dsn, error instanceof ConfigError]).toEqual([dsn, true]);
      expect((error as Error).message).toBe(`${DSN_ENV} is not a postgres:// or postgresql:// URL`);
      expect(existsSync(file)).toBe(false);
    }
    closeState();
    process.env[DSN_ENV] = "postgresql://sil_state:hunter2@db.example:5432/sil";
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });

  test("a postgres URL without an endpoint or with a bad shape is a ConfigError at selection", () => {
    writeConfig(POSTGRES);
    const cases: [string, string][] = [
      ["postgres://", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["postgresql://", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["postgres:///sil", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["postgres:///sil?host=db.example", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["postgres:///sil?path=relative.sock", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["postgres:badshape", `${DSN_ENV} names no host; give host:port, or a unix socket as ?path=/socket or ?host=/directory`],
      ["not a url", `${DSN_ENV} is not a postgres:// or postgresql:// URL`],
    ];
    for (const [dsn, message] of cases) {
      closeState();
      process.env[DSN_ENV] = dsn;
      const error = caught(() => stateBackend());
      expect([dsn, error instanceof ConfigError, (error as Error | null)?.message]).toEqual([dsn, true, message]);
    }
    // Positive controls: a host and port, and both unix socket forms.
    for (const dsn of ["postgres://sil_state:hunter2@db.example:5432/sil", "postgres:///sil?path=/run/postgresql/.s.PGSQL.5432", "postgresql:///sil?host=/run/postgresql"]) {
      closeState();
      process.env[DSN_ENV] = dsn;
      expect([dsn, stateBackend() === postgresBackend.currentForTest]).toEqual([dsn, true]);
    }
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });

  // libpq never uses TLS over a unix socket, and a server listening there
  // refuses an SSL request. TCP keeps verify-by-default.
  test("TLS is off over a unix socket unless sslmode says otherwise, and verified over TCP by default", () => {
    writeConfig(POSTGRES);
    const cases: [string, PgTls, string | null][] = [
      ["postgres://sil_state:hunter2@db.example:5432/sil", { rejectUnauthorized: true }, null],
      ["postgres://sil_state:hunter2@db.example:5432/sil?sslmode=require", { rejectUnauthorized: true }, null],
      ["postgres://sil_state:hunter2@db.example:5432/sil?sslmode=disable", false, null],
      ["postgresql:///sil?host=/run/postgresql", false, "/run/postgresql"],
      ["postgres:///sil?path=/run/postgresql/.s.PGSQL.5432", false, "/run/postgresql/.s.PGSQL.5432"],
      ["postgres:///sil?host=/run/postgresql&sslmode=disable", false, "/run/postgresql"],
      ["postgres:///sil?host=/run/postgresql&sslmode=allow", false, "/run/postgresql"],
      ["postgres:///sil?path=/run/postgresql/.s.PGSQL.5432&sslmode=prefer", false, "/run/postgresql/.s.PGSQL.5432"],
    ];
    for (const [dsn, tls, socketPath] of cases) {
      closeState();
      process.env[DSN_ENV] = dsn;
      expect(stateBackend()).toBe(postgresBackend.currentForTest!);
      expect([dsn, postgresBackend.driverOptionsForTest()]).toEqual([dsn, { tls, socketPath }]);
    }
  });

  // Bun 1.4.4 connects over the socket without TLS and 1.4.2 refuses, so a
  // mode that demands TLS would be a promise nothing keeps.
  test.each(["require", "verify-ca", "verify-full"])("sslmode=%s over a unix socket is a ConfigError at selection", (mode) => {
    writeConfig(POSTGRES);
    for (const dsn of [`postgres:///sil?host=/run/postgresql&sslmode=${mode}`, `postgres:///sil?sslmode=${mode}&path=/run/postgresql/.s.PGSQL.5432`]) {
      closeState();
      process.env[DSN_ENV] = dsn;
      const error = caught(() => stateBackend());
      expect([dsn, error instanceof ConfigError, (error as Error | null)?.message]).toEqual([dsn, true, `sslmode=${mode} cannot be enforced over a unix socket`]);
    }
    // The same mode over TCP stays a verified TLS connection.
    closeState();
    process.env[DSN_ENV] = `postgres://sil_state:hunter2@db.example:5432/sil?sslmode=${mode}`;
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(postgresBackend.driverOptionsForTest()).toEqual({ tls: { rejectUnauthorized: true }, socketPath: null });
  });

  test("a CA file that cannot be read is a ConfigError at selection, before any connect", () => {
    writeConfig(POSTGRES);
    process.env[DSN_ENV] = DSN;
    process.env["SIL_STATE_PG_CA_FILE"] = join(tmp, "missing-ca.pem");
    const error = caught(() => stateBackend());
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as Error).message).toStartWith("SIL_STATE_PG_CA_FILE: cannot read");
    expect((error as Error).message).not.toContain("hunter2");
  });

  test("a config.yaml saved by a running process takes effect on its next operation", () => {
    // sil web's config editor saves config.yaml and keeps serving state.
    appendRecord("critic", { a: 1 });
    expect(stateBackend()).toBe(sqliteBackend);
    writeConfig(POSTGRES);
    process.env[DSN_ENV] = REFUSED_DSN;
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(caught(() => appendRecord("critic", { a: 2 }))).toBeInstanceOf(StateWriteError);
    expect(caught(() => readRecords("critic", "strict"))).toBeInstanceOf(StateReadError);
    // Back to sqlite: the rows written before are still there.
    writeConfig("state:\n  backend: sqlite\n");
    expect(readRecords("critic", "tolerant").records).toEqual([{ a: 1 }]);
  });

  test("deleting config.yaml goes back to the sqlite default, and closeState still resets", () => {
    writeConfig(POSTGRES);
    expect(caught(() => stateBackend())).toBeInstanceOf(ConfigError);
    rmSync(paths.configFile());
    expect(stateBackend()).toBe(sqliteBackend);
    closeState();
    expect(stateBackend()).toBe(sqliteBackend);
  });

  test("a config dir that cannot be read is a ConfigError from the public operations", () => {
    writeFileSync(join(tmp, "not-a-dir"), "");
    process.env["SIL_CONFIG_DIR"] = join(tmp, "not-a-dir");
    expect(caught(() => readRecords("critic", "tolerant"))).toBeInstanceOf(ConfigError);
    expect(caught(() => appendRecord("critic", { a: 1 }))).toBeInstanceOf(ConfigError);
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });

  test("a config.yaml that does not parse is a ConfigError, not a quiet SQLite default", () => {
    writeConfig("state: [unclosed\n");
    expect(caught(() => readRecords("critic", "tolerant"))).toBeInstanceOf(ConfigError);
    expect(existsSync(paths.loopStateDb())).toBe(false);
  });
});

describe("setStateBackendGuard", () => {
  afterEach(() => statedb.setStateBackendGuard(null));

  test("sees the kind on the first call and on every cached call, and its refusal is what the caller gets", () => {
    writeConfig("state:\n  backend: sqlite\n");
    const seen: string[] = [];
    statedb.setStateBackendGuard((kind) => void seen.push(kind));
    readRecords("usage_events", "tolerant", "default");
    readRecords("usage_events", "tolerant", "default");
    expect(seen).toEqual(["sqlite", "sqlite"]);

    process.env[DSN_ENV] = REFUSED_DSN;
    writeConfig(`state:\n  backend: postgres\n  dsn_env: ${DSN_ENV}\n`);
    const refusal = new ConfigError("refused by the guard");
    statedb.setStateBackendGuard((kind) => {
      if (kind === "postgres") throw refusal;
    });
    // The refusal, not a connect error: the guard runs before the backend is used.
    expect(caught(() => readRecords("usage_events", "tolerant", "default"))).toBe(refusal);
  });
});

describe("withStatePin", () => {
  test("keeps the backend it started with across a config.yaml switch; the switch applies to the next run", () => {
    writeConfig("state:\n  backend: sqlite\n");
    process.env[DSN_ENV] = REFUSED_DSN;
    const inside = statedb.withStatePin(() => {
      appendRecord("usage_events", { ts: "t1", session_id: "s" }, "default");
      writeConfig(`state:\n  backend: postgres\n  dsn_env: ${DSN_ENV}\n`);
      return readRecords("usage_events", "tolerant", "default").records.length;
    });
    expect(inside).toBe(1);
    // Outside the pin the switch is live: postgres, which refuses to connect here.
    expect(caught(() => appendRecord("usage_events", { ts: "t2", session_id: "s" }, "default"))).toBeInstanceOf(StateWriteError);
  });

  test("a config.yaml that cannot be read at the start is reported by the first state call, not by the pin", () => {
    writeConfig("state: [not, a, mapping\n");
    const ran = statedb.withStatePin(() => ({ ok: true, error: caught(() => readRecords("usage_events", "tolerant", "default")) }));
    expect(ran.ok).toBe(true);
    expect(ran.error).toBeInstanceOf(ConfigError);
  });
});
