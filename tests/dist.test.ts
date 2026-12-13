// dist/ is what the plugin actually runs (a plugin install has no install
// step). It is built, never committed on main: the release workflow builds it
// and commits it on the release tag. So these tests only run when a build is
// present, and then they check it has not drifted from source: every build
// input is hashed, and the hash must match dist/.srchash exactly.

import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { checkBundleSize, checkForbiddenModuleImports, checkNoPostgresClient, DIST, MAX_HOOK_MODULE_BYTES, sourceHash } from "../scripts/build.ts";

const built = existsSync(join(DIST, ".srchash"));
if (!built) console.warn("dist/ not built: drift checks skipped, run `bun run build`");

describe.skipIf(!built)("dist/", () => {
  test("dist/.srchash matches the current source tree", () => {
    const recorded = readFileSync(join(DIST, ".srchash"), "utf8").trim();
    expect(recorded).toBe(sourceHash());
  });

  test.each(["hook.js", "cli.js", "server.js", "gate-runner.js", "hook-module.js", "pg-worker.js", "op-worker.js"])("dist/%s exists", (name) => {
    expect(existsSync(join(DIST, name))).toBe(true);
  });

  // The hook never talks to postgres (design 2.4). Positive controls: the
  // worker bundle and the CLI, which spawns it, both trip the same check.
  test("dist/hook.js carries neither Bun.SQL nor the postgres worker", () => {
    expect(() => checkNoPostgresClient(readFileSync(join(DIST, "hook.js"), "utf8"), "dist/hook.js")).not.toThrow();
    expect(() => checkNoPostgresClient(readFileSync(join(DIST, "pg-worker.js"), "utf8"), "dist/pg-worker.js")).toThrow("contains the postgres client");
    expect(() => checkNoPostgresClient(readFileSync(join(DIST, "cli.js"), "utf8"), "dist/cli.js")).toThrow("contains the postgres client");
  });

  test("dist/web/index.html exists", () => {
    expect(existsSync(join(DIST, "web", "index.html"))).toBe(true);
  });

  test("the packaged OpenClaw plugin registers its hooks, proxy actions and console page", async () => {
    const dir = join(DIST, "openclaw-plugin");
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const manifest = JSON.parse(readFileSync(join(dir, "openclaw.plugin.json"), "utf8"));
    expect(pkg.openclaw.extensions).toEqual(["./dist/index.js"]);
    expect(manifest.controlUi.styles).toHaveLength(1);
    const uiEntry = join(dir, manifest.controlUi.entry);
    const uiStyle = join(dir, manifest.controlUi.styles[0]);
    const hash = createHash("sha256").update(readFileSync(uiEntry)).update("\0").update(readFileSync(uiStyle)).digest("hex");
    expect(manifest.controlUi).toEqual({
      entry: `dist/control-ui/${hash}/index.js`,
      styles: [`dist/control-ui/${hash}/index.css`],
    });
    const { default: gateway } = (await import(join(dir, pkg.openclaw.extensions[0]))) as typeof import("../apps/openclaw-plugin/src/index.ts");
    const { default: ui } = (await import(uiEntry)) as { default: ControlUiModule };
    expect(gateway.id).toBe(manifest.id);
    expect(ui.id).toBe(manifest.id);
    const hooks: string[] = [];
    const actions: string[] = [];
    gateway.register({
      pluginConfig: { sil: "sil", world: "default", agents: ["main"], cacheFile: join(dir, "cache.json"), webPort: 8768, tokenFile: join(dir, "web-token") },
      on: (id) => { hooks.push(id); },
      session: { controls: { registerSessionAction: ({ id }) => { actions.push(id); } } },
    });
    expect(hooks.sort()).toEqual(["after_tool_call", "before_prompt_build", "session_end"]);
    expect(actions.sort()).toEqual(["sil.admin", "sil.adminGet", "sil.get", "sil.post"]);
    const pages: { id: string; label: string }[] = [];
    const navs: { page: { id: string }; label: string }[] = [];
    const dispose = ui.activate({
      pluginId: manifest.id,
      request: async () => { throw new Error("unexpected request during registration"); },
      connection: { connected: false, canWrite: false },
      ui: {
        registerPage: (value) => { pages.push(value); return () => {}; },
        registerNavigation: (value) => { navs.push(value); return () => {}; },
      },
    });
    try {
      expect(pages).toMatchObject([{ id: "sil-console", label: "Self-improvement", mount: expect.any(Function) }]);
      expect(navs).toMatchObject([{ label: "Self-improvement", page: { id: "sil-console" } }]);
    } finally {
      dispose();
    }
  });

  // dist/hook-module.js runs in the hooks-module sandbox, which has no Node and
  // no Bun globals. Bun's "browser" target does not refuse a node: import; it
  // inlines a full polyfill for it (confirmed empirically: a node:crypto
  // import bundles to ~900KB with a "// node:crypto" header), so a `from
  // "node:..."` specifier never reaches the built file whether or not the
  // source used it. checkForbiddenModuleImports catches that case by the
  // polyfill's header comment instead; the test below proves that check is
  // not vacuous.
  test("dist/hook-module.js has none of the forbidden strings", () => {
    const code = readFileSync(join(DIST, "hook-module.js"), "utf8");
    expect(() => checkForbiddenModuleImports(code, "dist/hook-module.js")).not.toThrow();
  });

  test("dist/hook-module.js is under the size cap", () => {
    const bytes = statSync(join(DIST, "hook-module.js")).size;
    expect(() => checkBundleSize(bytes, "dist/hook-module.js")).not.toThrow();
    expect(bytes).toBeLessThan(MAX_HOOK_MODULE_BYTES);
  });
});

// The console module's shape as the Control UI loads it. Typed here because
// its source (apps/web/src/gateway/entry.ts) imports Svelte, which the root
// tsconfig does not compile.
interface ControlUiModule {
  id: string;
  activate(host: {
    pluginId: string;
    request: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
    connection: { connected: boolean; canWrite: boolean };
    ui: {
      registerPage: (page: { id: string; label: string; mount: unknown }) => () => void;
      registerNavigation: (item: { id: string; label: string; page: { id: string } }) => () => void;
    };
  }): () => void;
}

describe("checkForbiddenModuleImports", () => {
  test.each(["process.env.FOO", "Bun.env.FOO", "import.meta.dir"])("throws on %s", (snippet) => {
    expect(() => checkForbiddenModuleImports(snippet, "test")).toThrow();
  });

  // A node: import specifier does not survive bundling (see the dist/ describe
  // block above), so it is not a useful positive control; a polyfill header,
  // which is what the built file actually contains, is.
  test("throws on a node: builtin polyfill header", () => {
    expect(() => checkForbiddenModuleImports('const x = 1;\n// node:crypto\nexport { x };', "test")).toThrow();
  });

  // Documents the finding driving this check's design: the bare specifier
  // text alone is not something checkForbiddenModuleImports can catch, since
  // it never appears in a real bundle.
  test("does not throw on a bare node: specifier (never survives bundling)", () => {
    expect(() => checkForbiddenModuleImports('from "node:fs";', "test")).not.toThrow();
  });

  test("does not throw on clean code", () => {
    expect(() => checkForbiddenModuleImports("export function register() {}", "test")).not.toThrow();
  });
});

describe("checkNoPostgresClient", () => {
  test.each(['import { SQL } from "bun";', "import { serve, SQL as Pg } from 'bun';", "var {SQL } = globalThis.Bun;", "new Bun.SQL(url)", "new URL(`./pg-worker.${ext}`, base)"])("throws on %s", (snippet) => {
    expect(() => checkNoPostgresClient(snippet, "test")).toThrow("contains the postgres client");
  });

  test("does not throw on the hook's own bun imports", () => {
    expect(() => checkNoPostgresClient('import { Database } from "bun:sqlite";\nconst SQL_LIMIT = 3;', "test")).not.toThrow();
  });
});

describe("checkBundleSize", () => {
  test("throws when over the cap", () => {
    expect(() => checkBundleSize(MAX_HOOK_MODULE_BYTES + 1, "test")).toThrow();
  });

  test("does not throw at or under the cap", () => {
    expect(() => checkBundleSize(MAX_HOOK_MODULE_BYTES, "test")).not.toThrow();
  });
});
