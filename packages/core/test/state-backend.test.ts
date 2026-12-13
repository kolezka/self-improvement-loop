// config.yaml `state.backend` and its copy in the hook snapshot.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coerceSnapshot, defaultWorldFor } from "../src/hook-snapshot.ts";
import { Config, ConfigError, DEFAULT_STATE_DSN_ENV, loadConfig, paths, stateBackendChoice, writeHookSnapshot } from "../src/index.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-core-state-backend-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

function writeConfig(yaml: string): void {
  mkdirSync(paths.configDir(), { recursive: true });
  writeFileSync(paths.configFile(), yaml);
}

const postgres = (dsnEnv = "SIL_TEST_STATE_DSN"): Config => Config.parse({ state: { backend: "postgres", dsn_env: dsnEnv } });

describe("state.backend in config.yaml", () => {
  test("defaults to sqlite, with the proposed DSN variable", () => {
    expect(Config.parse({}).state).toEqual({ backend: "sqlite", dsn_env: DEFAULT_STATE_DSN_ENV, schema: "sil" });
    expect(DEFAULT_STATE_DSN_ENV).toBe("SIL_STATE_DATABASE_DSN");
    writeConfig("state:\n  backend: postgres\n");
    expect(loadConfig().state.backend).toBe("postgres");
  });

  test("an unknown backend or a dsn_env that is not a variable name does not match the schema", () => {
    writeConfig("state:\n  backend: mysql\n");
    expect(caught(() => loadConfig())).toBeInstanceOf(ConfigError);
    writeConfig("state:\n  backend: postgres\n  dsn_env: postgres://user:pw@host/db\n");
    const error = caught(() => loadConfig());
    expect(error).toBeInstanceOf(ConfigError);
    // readConfig names the file and a count, never the content.
    expect((error as Error).message).not.toContain("pw@host");
  });

  test("state.schema defaults to sil and must be a plain lower case identifier", () => {
    writeConfig("state:\n  backend: postgres\n  schema: loop_state\n");
    expect(loadConfig().state.schema).toBe("loop_state");
    for (const bad of ['"sil; drop schema x"', "Sil", '"a.b"', '"1abc"', '""', `${"a".repeat(64)}`]) {
      writeConfig(`state:\n  backend: postgres\n  schema: ${bad}\n`);
      expect(caught(() => loadConfig())).toBeInstanceOf(ConfigError);
    }
  });
});

describe("stateBackendChoice", () => {
  test("sqlite needs no DSN", () => {
    expect(stateBackendChoice(Config.parse({}), {})).toEqual({ backend: "sqlite" });
  });

  test("postgres without a DSN is a ConfigError naming the variable", () => {
    for (const env of [{}, { SIL_TEST_STATE_DSN: "" }, { SIL_TEST_STATE_DSN: "  " }]) {
      const error = caught(() => stateBackendChoice(postgres(), env));
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as Error).message).toBe("state.backend is postgres, but SIL_TEST_STATE_DSN is not set; export the loop-state database DSN");
    }
  });

  test("postgres reads the DSN from the variable dsn_env names, not from another one", () => {
    const dsn = "postgres://sil_state:secret@db.example/sil";
    expect(stateBackendChoice(postgres(), { SIL_TEST_STATE_DSN: dsn })).toEqual({ backend: "postgres", dsn, dsnEnv: "SIL_TEST_STATE_DSN", schema: "sil" });
    expect(caught(() => stateBackendChoice(postgres(), { [DEFAULT_STATE_DSN_ENV]: dsn }))).toBeInstanceOf(ConfigError);
  });

  test("a dsn_env that names an Object prototype member is a missing DSN, not a TypeError", () => {
    for (const name of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      const error = caught(() => stateBackendChoice(postgres(name), {}));
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as Error).message).toBe(`state.backend is postgres, but ${name} is not set; export the loop-state database DSN`);
    }
  });
});

describe("state_backend in the hook snapshot", () => {
  const DEFAULTS = { defaultWorld: defaultWorldFor("/d"), pluginRoot: "/plugin" };

  test("writeHookSnapshot copies state.backend", () => {
    expect(JSON.parse(readFileSync(writeHookSnapshot(Config.parse({})), "utf8")).state_backend).toBe("sqlite");
    expect(JSON.parse(readFileSync(writeHookSnapshot(postgres()), "utf8")).state_backend).toBe("postgres");
  });

  test("a snapshot without the field, or with no file at all, means sqlite", () => {
    expect(coerceSnapshot({ worlds: [{ name: "w", repos: [] }] }, DEFAULTS).state_backend).toBe("sqlite");
    expect(coerceSnapshot(undefined, DEFAULTS).state_backend).toBe("sqlite");
  });

  test("postgres is kept, and any value but sqlite counts as not sqlite", () => {
    const of = (v: unknown): string => coerceSnapshot({ worlds: [{ name: "w", repos: [] }], state_backend: v }, DEFAULTS).state_backend;
    expect(of("sqlite")).toBe("sqlite");
    expect(of("postgres")).toBe("postgres");
    for (const v of ["mysql", "", null, 5, {}]) expect(of(v)).toBe("postgres");
  });

  test("the written snapshot reads back through the hook's coercion", () => {
    const text = readFileSync(writeHookSnapshot(postgres()), "utf8");
    expect(coerceSnapshot(JSON.parse(text), DEFAULTS)).toMatchObject({ state_backend: "postgres" });
    expect(coerceSnapshot(JSON.parse(text), DEFAULTS).malformed).toBeUndefined();
  });
});
