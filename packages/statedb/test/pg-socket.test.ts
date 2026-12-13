// A real postgres connection over a unix socket, with no sslmode in the DSN,
// for both socket forms. Runs only when SIL_TEST_STATE_PG_SOCKET_DIR names the
// server's socket directory; its credentials come from SIL_TEST_STATE_PG_DSN.
// CI does not set it. Locally the socket is reached from a Linux container,
// because a Colima host cannot connect to a socket shared out of its VM (see
// docs/OPERATIONS.md "Testing the postgres backend"). Bun 1.4.2 ignores
// ?host=/directory, so the backend must hand Bun.SQL the socket itself.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paths } from "@sil/core";
import { appendRecord, closeState, readRecords } from "../src/index.ts";
import { postgresBackend, stateBackend } from "../src/testing.ts";
import { dropSchema, freshSchema, pgDsn } from "./pg/fixture.ts";

const DIR_ENV = "SIL_TEST_STATE_PG_SOCKET_DIR";
const SOCKET_ENV = "SIL_TEST_STATE_PG_SOCKET_DSN_UNDER_TEST";
const raw = process.env[DIR_ENV]?.trim();
const socketDir = raw ? raw : null;
if (socketDir === null) console.warn(`${DIR_ENV} is not set: the postgres unix socket test is skipped`);

/** A socket DSN with the test server's credentials and no sslmode. */
function socketDsn(form: "host" | "path"): string {
  const tcp = new URL(pgDsn!);
  const auth = `${tcp.username}:${tcp.password}@localhost`;
  const where = form === "host" ? `host=${socketDir}` : `path=${socketDir}/.s.PGSQL.5432`;
  return `postgresql://${auth}${tcp.pathname}?${where}`;
}

let tmp = "";
let schema = "";
const saved: Record<string, string | undefined> = {};

describe.skipIf(socketDir === null || pgDsn === null)("postgres over a unix socket", () => {
  beforeEach(async () => {
    tmp = mkdtempSync(join(tmpdir(), "sil-statedb-pg-socket-"));
    for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", SOCKET_ENV]) saved[k] = process.env[k];
    process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    process.env["SIL_DATA_DIR"] = join(tmp, "data");
    schema = await freshSchema();
    mkdirSync(paths.configDir(), { recursive: true });
    writeFileSync(paths.configFile(), `state:\n  backend: postgres\n  dsn_env: ${SOCKET_ENV}\n  schema: ${schema}\n`);
  });

  afterEach(async () => {
    try {
      closeState();
      await dropSchema(schema);
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test.each(["host", "path"] as const)("a socket DSN given as ?%s= without sslmode connects, writes and reads, with TLS off", (form) => {
    const dsn = socketDsn(form);
    expect(new URL(dsn).searchParams.has("sslmode")).toBe(false);
    process.env[SOCKET_ENV] = dsn;
    expect(stateBackend()).toBe(postgresBackend.currentForTest!);
    appendRecord("critic", { over: form });
    expect(readRecords("critic", "strict").records).toEqual([{ over: form }]);
    expect(postgresBackend.driverOptionsForTest().tls).toBe(false);
    // The server sees a local connection: no client address, no SSL.
    const [row] = postgresBackend.runForTest([
      { text: "SELECT inet_client_addr() IS NULL AS local, (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS ssl" },
    ])[0]!.rows;
    expect(row).toEqual({ local: true, ssl: false });
  });
});
