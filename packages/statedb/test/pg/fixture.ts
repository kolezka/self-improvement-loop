// PostgreSQL fixtures for the statedb tests. They run only when
// SIL_TEST_STATE_PG_DSN names a server the tests may create and drop schemas
// on (CI sets it for its postgres service container; locally, see
// docs/OPERATIONS.md "Testing the postgres backend"). Without it every
// postgres test is skipped, and says so.

import { SQL } from "bun";
import { ladderSql } from "../../src/testing.ts";

export const PG_DSN_ENV = "SIL_TEST_STATE_PG_DSN";

// The test servers speak plain TCP: a TLS setting exported in the developer's shell would
// make every postgres test fail to connect, which reads as a product bug.
for (const k of ["SIL_STATE_PG_TLS_INSECURE", "SIL_STATE_PG_CA_FILE"]) delete process.env[k];

const raw = process.env[PG_DSN_ENV]?.trim();
/** The test server's DSN, or null when postgres tests are skipped. */
export const pgDsn: string | null = raw ? raw : null;

if (pgDsn === null) console.warn(`${PG_DSN_ENV} is not set: postgres statedb tests skipped`);

let adminSql: SQL | null = null;

/** A pool on the test server, separate from the backend's own connection. */
export function admin(): SQL {
  if (pgDsn === null) throw new Error(`${PG_DSN_ENV} is not set`);
  adminSql ??= new SQL({ url: pgDsn, max: 4, tls: false });
  return adminSql;
}

/** A second, independent connection, for tests that need two sessions. */
export function separateConnection(): SQL {
  if (pgDsn === null) throw new Error(`${PG_DSN_ENV} is not set`);
  return new SQL({ url: pgDsn, max: 1, tls: false });
}

let counter = 0;

/** A new schema with the whole ladder. `state` is meta.backend_state; null
 * leaves it unset, as a schema the ladder ran on but Phase 5 never readied. */
export async function freshSchema(state: string | null = "ready"): Promise<string> {
  const name = `sil_t_${process.pid}_${Date.now().toString(36)}_${counter++}`;
  const ready = state === null ? "" : `INSERT INTO "${name}".meta (key, value) VALUES ('backend_state', '${state.replace(/'/g, "''")}');`;
  await admin().unsafe(`CREATE SCHEMA "${name}"; ${ladderSql(name, 0)} ${ready}`);
  return name;
}

/** Set meta.backend_state the way Phase 5's command will. */
export async function setBackendState(schema: string, state: string): Promise<void> {
  await admin().unsafe(`INSERT INTO "${schema}".meta (key, value) VALUES ('backend_state', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [state]);
}

export async function dropSchema(name: string): Promise<void> {
  await admin().unsafe(`DROP SCHEMA IF EXISTS "${name}" CASCADE`);
}

/** config.yaml for a postgres backend on `schema`. */
export const pgConfigYaml = (schema: string): string => `state:\n  backend: postgres\n  dsn_env: ${PG_DSN_ENV}\n  schema: ${schema}\n`;

/** pg_stat_activity rows of one backend pid. */
export async function sessionOf(pid: number): Promise<{ state: string | null; application_name: string }[]> {
  return [...(await admin().unsafe("SELECT state, application_name FROM pg_stat_activity WHERE pid = $1", [pid]))];
}

/** Poll `check` until it returns true or `ms` passes. */
export async function eventually(check: () => Promise<boolean>, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await check()) return true;
    if (Date.now() > end) return false;
    await Bun.sleep(25);
  }
}
