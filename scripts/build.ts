// Build dist/: single-file bundles for the hook, the CLI and the server, the
// Svelte UI, and a source hash so a test can catch drift.
//
// A plugin install has no install step, so the runtime needs a prebuilt dist/.
// It is not committed on main: .github/workflows/release.yml builds it and
// commits it on the release tag and the release branch. Locally, `make build`.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

export const ROOT = join(import.meta.dir, "..");
export const DIST = join(ROOT, "dist");

export const BUNDLES: Array<{ entry: string; out: string; target?: "bun" | "browser" }> = [
  { entry: "apps/hook/src/main.ts", out: "hook.js" },
  { entry: "apps/cli/src/main.ts", out: "cli.js" },
  { entry: "apps/server/src/main.ts", out: "server.js" },
  // Gate evaluation runs out of process under a timeout; see @sil/nudges gate-runner.
  { entry: "packages/nudges/src/gate-runner.ts", out: "gate-runner.js" },
  // The postgres state backend's worker thread. pg-bridge.ts loads it by URL
  // from next to the bundle that spawns it, so only that worker carries Bun.SQL.
  { entry: "packages/statedb/src/pg-worker.ts", out: "pg-worker.js" },
  // sil web's op thread: with the postgres backend, ops run there so a state
  // call blocks that thread, not the server. op-thread.ts loads it by URL.
  { entry: "apps/server/src/op-worker.ts", out: "op-worker.js" },
  // Claude Code's function-hooks module sandbox has no Node and no Bun
  // globals. "browser" does not refuse a "node:" import at bundle time: it
  // inlines a full polyfill for it instead (confirmed empirically: a
  // "node:crypto" import bundles to ~900KB with a "// node:crypto" header,
  // not a build error). checkForbiddenModuleImports() below catches that
  // case by its polyfill header instead, and checkBundleSize() catches the
  // size a stack of polyfills adds.
  { entry: "apps/hook-module/src/register.ts", out: "hook-module.js", target: "browser" },
];

// The module sandbox refuses these at load, so a bundle containing one is a
// hook that never runs. A "from \"node:...\"" specifier never survives
// bundling in either target (Bun always resolves and inlines or polyfills
// it), so checking for the specifier text would never trigger; the
// NODE_POLYFILL_HEADER_RE check below is what actually catches a stray node:
// import in the browser-target bundle.
const FORBIDDEN_MODULE_STRINGS = ["process.env", "Bun.", "import.meta.dir"];

// Bun's browser-target polyfill for a node: builtin starts with a comment
// naming it, e.g. "// node:crypto". Multiline so it matches anywhere in the
// bundle, not just at the start of the string.
const NODE_POLYFILL_HEADER_RE = /^\/\/ node:/m;

/** Throws when `code` contains anything the hooks module sandbox refuses. */
export function checkForbiddenModuleImports(code: string, label: string): void {
  for (const needle of FORBIDDEN_MODULE_STRINGS) {
    if (code.includes(needle)) throw new Error(`${label} contains forbidden module code: ${needle}`);
  }
  if (NODE_POLYFILL_HEADER_RE.test(code)) throw new Error(`${label} contains a node: builtin polyfill`);
}

// Our own bundle-growth budget for dist/hook-module.js, not a measured engine
// limit. It was 49KB at first; with the native Lessons view and the shared
// lesson editor it measured 257881 bytes (2026-10-24, unminified). A jump past
// this budget means something grew a lot (a stray node: polyfill, or the
// entrypoint's own code) and wants a look; checkForbiddenModuleImports and the
// source import-closure test are the actual guards against node: code.
export const MAX_HOOK_MODULE_BYTES = 320 * 1024;

// What marks the postgres client in a bundle: Bun.SQL imported from "bun"
// (bundled as a destructure of globalThis.Bun) or reached as Bun.SQL, and
// the worker the state backend spawns, named by its file stem.
const POSTGRES_CLIENT_RE =
  /\{[^}]*\bSQL\b[^}]*\}\s*(?:from\s*["']bun["']|=\s*globalThis\.Bun\b)|\bBun\.SQL\b|pg-worker\./;

/** Throws when `code` carries the postgres client or its worker. dist/hook.js
 * runs under a 25 ms budget and must never open a database connection. */
export function checkNoPostgresClient(code: string, label: string): void {
  const hit = POSTGRES_CLIENT_RE.exec(code);
  if (hit) throw new Error(`${label} contains the postgres client: ${hit[0]}`);
}

/** Throws when `bytes` exceeds `MAX_HOOK_MODULE_BYTES`. */
export function checkBundleSize(bytes: number, label: string): void {
  if (bytes > MAX_HOOK_MODULE_BYTES) {
    throw new Error(`${label} is ${bytes} bytes, over the ${MAX_HOOK_MODULE_BYTES} byte cap for the hooks module sandbox`);
  }
}

/** Every source file that feeds dist/, in a stable order, relative to `root`.
 * types/index.d.ts (the state contract the hooks module is built against) and
 * the manifest that loads it count too. `root` exists for tests on a copy. */
export function sourceFiles(root: string = ROOT): string[] {
  const roots = ["packages", "apps", "scripts/build.ts", "package.json", "bun.lock", "types", ".claude-plugin/plugin.json"];
  const out: string[] = [];
  const walk = (p: string) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) {
      const name = p.split("/").pop()!;
      if (name === "node_modules" || name === "test" || name === "dist" || name === ".svelte-kit") return;
      for (const child of readdirSync(p).sort()) walk(join(p, child));
    } else if (/\.(ts|tsx|js|svelte|json|css|html|lock)$/.test(p) && !p.endsWith(".test.ts") && !p.endsWith(".native.tsx")) {
      // .tsx: the hooks module's views. *.native.tsx are engine tests, no bundle input.
      out.push(relative(root, p));
    }
  };
  for (const r of roots) walk(join(root, r));
  return out;
}

export function sourceHash(root: string = ROOT): string {
  const h = createHash("sha256");
  for (const f of sourceFiles(root)) {
    h.update(f);
    h.update("\0");
    h.update(readFileSync(join(root, f)));
    h.update("\0");
  }
  return h.digest("hex");
}

async function bundle(): Promise<void> {
  for (const b of BUNDLES) {
    const result = await Bun.build({
      entrypoints: [join(ROOT, b.entry)],
      outdir: DIST,
      naming: b.out,
      target: b.target ?? "bun",
      format: "esm",
      minify: false,
      sourcemap: "none",
    });
    if (!result.success) {
      for (const log of result.logs) console.error(String(log));
      throw new Error(`bundle failed: ${b.entry}`);
    }
    if (b.out === "hook.js") checkNoPostgresClient(readFileSync(join(DIST, b.out), "utf8"), `dist/${b.out}`);
    if (b.target === "browser") {
      const outPath = join(DIST, b.out);
      checkForbiddenModuleImports(readFileSync(outPath, "utf8"), `dist/${b.out}`);
      checkBundleSize(statSync(outPath).size, `dist/${b.out}`);
    }
    console.log(`built dist/${b.out}`);
  }
}

// The OpenClaw gateway plugin: a Node entry, a native Control UI module under a
// content-hashed directory (OpenClaw captures UI assets as immutable revisions),
// and the manifest pointing at both. `sil openclaw install` copies this tree.
export const OPENCLAW_PLUGIN_SRC = "apps/openclaw-plugin";
export const OPENCLAW_PLUGIN_OUT = "openclaw-plugin";

async function buildOne(entry: string, target: "node" | "browser", label: string): Promise<string> {
  const result = await Bun.build({ entrypoints: [entry], target, format: "esm", minify: false, sourcemap: "none" });
  if (!result.success) {
    for (const log of result.logs) console.error(String(log));
    throw new Error(`bundle failed: ${label}`);
  }
  if (result.outputs.length !== 1) throw new Error(`${label}: expected one output, got ${result.outputs.length}`);
  return await result.outputs[0]!.text();
}

export async function buildOpenclawPlugin(root: string = ROOT, outDir: string = join(DIST, OPENCLAW_PLUGIN_OUT)): Promise<void> {
  const src = join(root, OPENCLAW_PLUGIN_SRC);
  const entry = await buildOne(join(src, "src/index.ts"), "node", "openclaw plugin entry");
  // The gateway runs Node: a Bun global would throw at load.
  if (entry.includes("Bun.")) throw new Error("openclaw plugin entry contains Bun globals");
  const ui = buildConsoleModule(root);
  checkForbiddenModuleImports(ui, "openclaw control ui");
  // The console's own styles live in its shadow root; this sheet only sizes the host.
  const css = readFileSync(join(src, "src/control-ui.css"), "utf8");
  const hash = createHash("sha256").update(ui).update("\0").update(css).digest("hex");
  // validate wants both under dist/, the UI in its own subdirectory.
  const uiDir = `dist/control-ui/${hash}`;

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, uiDir), { recursive: true });
  writeFileSync(join(outDir, "dist/index.js"), entry);
  writeFileSync(join(outDir, uiDir, "index.js"), ui);
  writeFileSync(join(outDir, uiDir, "index.css"), css);
  const manifest = JSON.parse(readFileSync(join(src, "openclaw.plugin.json"), "utf8"));
  manifest.controlUi = { entry: `${uiDir}/index.js`, styles: [`${uiDir}/index.css`] };
  writeFileSync(join(outDir, "openclaw.plugin.json"), JSON.stringify(manifest, null, 2) + "\n");
  const pkg = { name: "sil-openclaw-plugin", version: manifest.version, private: true, type: "module", openclaw: { extensions: ["./dist/index.js"] } };
  writeFileSync(join(outDir, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  console.log(`built dist/${OPENCLAW_PLUGIN_OUT}`);
}

// The whole sil web console as one ES module for the Control UI. Bun cannot
// compile Svelte, so this is a Vite library build of apps/web/src/gateway.
function buildConsoleModule(root: string): string {
  const out = mkdtempSync(join(tmpdir(), "sil-openclaw-console-"));
  try {
    const proc = Bun.spawnSync(["bunx", "vite", "build", "--config", "vite.gateway.config.ts", "--logLevel", "warn"], {
      cwd: join(root, "apps/web"),
      env: { ...process.env, SIL_GATEWAY_OUT: out },
      stdout: "inherit",
      stderr: "inherit",
    });
    if (proc.exitCode !== 0) throw new Error("openclaw console build failed");
    const files = readdirSync(out);
    if (files.length !== 1 || files[0] !== "index.js") throw new Error(`openclaw console build: expected only index.js, got ${files.join(", ")}`);
    return readFileSync(join(out, "index.js"), "utf8");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function buildWeb(): void {
  const webDist = join(DIST, "web");
  rmSync(webDist, { recursive: true, force: true });
  const proc = Bun.spawnSync(["bun", "run", "build"], { cwd: join(ROOT, "apps/web"), stdout: "inherit", stderr: "inherit" });
  if (proc.exitCode !== 0) throw new Error("web build failed");
  if (!existsSync(join(webDist, "index.html"))) throw new Error("web build produced no dist/web/index.html");
  console.log("built dist/web");
}

if (import.meta.main) {
  mkdirSync(DIST, { recursive: true });
  await bundle();
  await buildOpenclawPlugin();
  if (!process.argv.includes("--no-web")) buildWeb();
  writeFileSync(join(DIST, ".srchash"), sourceHash() + "\n");
  console.log("wrote dist/.srchash");
}
