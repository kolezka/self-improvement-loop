// SIL_STATE_PG_TLS_INSECURE: TLS on, the server certificate not verified, for
// a gateway whose CA is unavailable (design 4.3). The resolution tests need no
// server. The connection tests run only when SIL_TEST_STATE_PG_TLS_DSN names
// a postgres with ssl=on and a self-signed certificate (no sslmode in the
// DSN); CI does not set it. See docs/OPERATIONS.md "Testing the postgres
// backend" for the container.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { ConfigError, paths } from "@sil/core";
import { appendRecord, closeState, readRecords, stateStatus } from "../src/index.ts";
import { pgConnection, PgStateReadError, STATE_PG_CA_FILE_ENV, STATE_PG_TLS_INSECURE_ENV, tlsMode } from "../src/pg-backend.ts";
import { ladderSql, postgresBackend, stateBackend } from "../src/testing.ts";

const DSN = "postgres://sil:hunter2@db.example:5432/sil";
const choice = (dsn = DSN) => ({ dsn, dsnEnv: "SIL_STATE_DATABASE_DSN", schema: "sil" });

let tmp = "";

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
};

describe("SIL_STATE_PG_TLS_INSECURE resolution", () => {
  let caFile = "";
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-tls-"));
    caFile = join(tmp, "ca.pem");
    writeFileSync(caFile, "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n");
  });
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  test("unset: verified TLS", () => {
    const c = pgConnection(choice(), {});
    expect(c.tls).toEqual({ rejectUnauthorized: true });
    expect(tlsMode(c.tls)).toBe("verified");
  });

  test('"1": TLS required, certificate not verified', () => {
    const c = pgConnection(choice(), { [STATE_PG_TLS_INSECURE_ENV]: "1" });
    expect(c.tls).toBe("require");
    expect(tlsMode(c.tls)).toBe("unverified");
  });

  test("any value but 1 keeps verification on, as SIL_OPENCLAW_PG_TLS_INSECURE does", () => {
    for (const value of ["", "0", "true", "yes", "TRUE", " 1", "1 ", "01", "on"]) {
      expect([value, pgConnection(choice(), { [STATE_PG_TLS_INSECURE_ENV]: value }).tls]).toEqual([value, { rejectUnauthorized: true }]);
    }
  });

  test("the flag and a CA file together are a ConfigError naming both variables, never the DSN", () => {
    const error = caught(() => pgConnection(choice(), { [STATE_PG_TLS_INSECURE_ENV]: "1", [STATE_PG_CA_FILE_ENV]: caFile }));
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as Error).message;
    expect(message).toContain(STATE_PG_TLS_INSECURE_ENV);
    expect(message).toContain(STATE_PG_CA_FILE_ENV);
    expect(message).not.toContain("hunter2");
    expect(message).not.toContain("db.example");
  });

  test("a CA file with the flag off verifies against it; an empty CA variable with the flag on is no conflict", () => {
    const pem = readFileSync(caFile, "utf8");
    expect(pgConnection(choice(), { [STATE_PG_TLS_INSECURE_ENV]: "0", [STATE_PG_CA_FILE_ENV]: caFile }).tls).toEqual({ rejectUnauthorized: true, ca: pem });
    expect(pgConnection(choice(), { [STATE_PG_TLS_INSECURE_ENV]: "1", [STATE_PG_CA_FILE_ENV]: "  " }).tls).toBe("require");
  });

  test("the flag beats sslmode in the DSN, sslmode=disable included: TLS stays on", () => {
    for (const mode of ["disable", "prefer", "require", "verify-full"]) {
      expect([mode, pgConnection(choice(`${DSN}?sslmode=${mode}`), { [STATE_PG_TLS_INSECURE_ENV]: "1" }).tls]).toEqual([mode, "require"]);
    }
    expect(pgConnection(choice(`${DSN}?sslmode=disable`), {}).tls).toBe(false);
  });

  test("a unix socket never uses TLS, flag or not", () => {
    const c = pgConnection(choice("postgres://sil:hunter2@localhost/sil?host=/var/run/postgresql"), { [STATE_PG_TLS_INSECURE_ENV]: "1" });
    expect([c.tls, tlsMode(c.tls)]).toEqual([false, "off"]);
  });

  test("an inherited prototype key is not an opt-in", () => {
    const env = Object.create({ [STATE_PG_TLS_INSECURE_ENV]: "1" }) as NodeJS.ProcessEnv;
    expect(pgConnection(choice(), env).tls).toEqual({ rejectUnauthorized: true });
  });
});

const TLS_DSN_ENV = "SIL_TEST_STATE_PG_TLS_DSN";
const UNDER_TEST = "SIL_TEST_STATE_PG_TLS_DSN_UNDER_TEST";
const rawTls = process.env[TLS_DSN_ENV]?.trim();
const tlsDsn = rawTls ? rawTls : null;
if (tlsDsn === null) console.warn(`${TLS_DSN_ENV} is not set: the postgres self-signed TLS test is skipped`);

describe.skipIf(tlsDsn === null)("postgres with a self-signed certificate", () => {
  const saved: Record<string, string | undefined> = {};
  let schema = "";
  let admin: SQL | null = null;

  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-tls-"));
    for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", UNDER_TEST, STATE_PG_TLS_INSECURE_ENV, STATE_PG_CA_FILE_ENV]) saved[k] = process.env[k];
    for (const k of [STATE_PG_TLS_INSECURE_ENV, STATE_PG_CA_FILE_ENV]) delete process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    process.env[UNDER_TEST] = tlsDsn!;
    admin = new SQL({ url: tlsDsn!, max: 1, tls: "require" } as ConstructorParameters<typeof SQL>[0]);
    schema = `sil_tls_${process.pid}_${Date.now().toString(36)}`;
    await admin.unsafe(`CREATE SCHEMA "${schema}"; ${ladderSql(schema, 0)} INSERT INTO "${schema}".meta (key, value) VALUES ('backend_state', 'ready');`);
    mkdirSync(paths.configDir(), { recursive: true });
    writeFileSync(paths.configFile(), `state:\n  backend: postgres\n  dsn_env: ${UNDER_TEST}\n  schema: ${schema}\n`);
  });

  afterEach(async () => {
    try {
      closeState();
      await admin?.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await admin?.close();
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("without the flag the self-signed certificate fails verification", () => {
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(postgresBackend.driverOptionsForTest().tls).toEqual({ rejectUnauthorized: true });
    const error = caught(() => readRecords("critic", "strict"));
    expect(error).toBeInstanceOf(PgStateReadError);
    expect((error as PgStateReadError).outcome).toBe("not_sent");
    expect((error as Error).message).toContain("cannot connect to postgres");
    expect((error as Error).message).toContain("self signed certificate");
    expect((error as Error).message).not.toContain("postgres://");
  });

  test("with SIL_STATE_PG_TLS_INSECURE=1 it connects over TLS, appends and reads, and status says unverified", () => {
    process.env[STATE_PG_TLS_INSECURE_ENV] = "1";
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    expect(() => appendRecord("critic", { tls: "unverified" })).not.toThrow();
    expect(readRecords("critic", "strict").records).toEqual([{ tls: "unverified" }]);
    // The worker's own session is encrypted, not a plaintext fallback.
    const [row] = postgresBackend.runForTest([{ text: "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()" }])[0]!.rows;
    expect(row).toEqual({ ssl: true });
    const status = stateStatus();
    expect(status.tls).toBe("unverified");
    expect(JSON.stringify(status)).not.toContain("postgres://");
  });

  test("with the flag, sslmode=disable in the DSN still connects over TLS", () => {
    const url = new URL(tlsDsn!);
    url.searchParams.set("sslmode", "disable");
    process.env[UNDER_TEST] = url.toString();
    process.env[STATE_PG_TLS_INSECURE_ENV] = "1";
    expect(() => appendRecord("critic", { a: 1 })).not.toThrow();
    const [row] = postgresBackend.runForTest([{ text: "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()" }])[0]!.rows;
    expect(row).toEqual({ ssl: true });
  });
});
