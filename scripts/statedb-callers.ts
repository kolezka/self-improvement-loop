// Lists every call of a @sil/statedb function from non-test source outside
// packages/statedb, resolved through the TypeScript checker (aliases,
// renamed and namespace imports included), so comments, definitions and
// same-named locals do not count. A function passed as a value is listed
// apart from calls.
//
//   bun scripts/statedb-callers.ts            summary
//   bun scripts/statedb-callers.ts --sites    every call site as file:line
//   bun scripts/statedb-callers.ts --json     machine-readable
//
// "backend" marks a function that reaches the StateBackend (src/api.ts, and
// src/sync-state.ts which reads and writes through it); "helper" is the rest
// (labels, world keys, legacy file scans).

import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dir, "..");
const STATEDB_SRC = join(ROOT, "packages", "statedb", "src") + "/";
const BACKEND_FILES = new Set([join(STATEDB_SRC, "api.ts"), join(STATEDB_SRC, "select.ts"), join(STATEDB_SRC, "sync-state.ts")]);
const TEST_FILE = /(?:^|\/)(?:test|tests|fixtures)\/|\.test\.[a-z]+$/;

interface Site {
  file: string;
  line: number;
  name: string;
  kind: "backend" | "helper";
  use: "call" | "reference";
  inAsyncFunction: boolean;
}

function loadProgram(): ts.Program {
  const configPath = join(ROOT, "tsconfig.json");
  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(configPath));
  return ts.createProgram(parsed.fileNames, parsed.options);
}

/** The statedb function a node names, after following import aliases, or null. */
function statedbFunction(checker: ts.TypeChecker, node: ts.Node): { name: string; file: string } | null {
  let symbol = checker.getSymbolAtLocation(node);
  if (!symbol) return null;
  if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  const decl = symbol.declarations?.[0];
  if (!decl) return null;
  const file = decl.getSourceFile().fileName;
  if (!file.startsWith(STATEDB_SRC)) return null;
  const isFunction =
    ts.isFunctionDeclaration(decl) || (ts.isVariableDeclaration(decl) && decl.initializer !== undefined && ts.isArrowFunction(decl.initializer));
  return isFunction ? { name: symbol.name, file } : null;
}

const inAsync = (node: ts.Node): boolean => {
  for (let n: ts.Node | undefined = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n)) return (ts.getCombinedModifierFlags(n as ts.Declaration) & ts.ModifierFlags.Async) !== 0;
  }
  return false;
};

function collect(): { sites: Site[]; scanned: number } {
  const program = loadProgram();
  const checker = program.getTypeChecker();
  const sites: Site[] = [];
  let scanned = 0;
  for (const source of program.getSourceFiles()) {
    const file = source.fileName;
    if (!file.startsWith(ROOT + "/") || file.includes("/node_modules/") || file.endsWith(".d.ts")) continue;
    if (file.startsWith(STATEDB_SRC.replace(/src\/$/, ""))) continue;
    const rel = relative(ROOT, file);
    if (TEST_FILE.test(rel)) continue;
    scanned += 1;
    const visit = (node: ts.Node): void => {
      // Import and export specifiers name the function without using it.
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
      const target = ts.isPropertyAccessExpression(node) ? node.name : ts.isIdentifier(node) ? node : null;
      if (target && !(ts.isIdentifier(node) && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) {
        const fn = statedbFunction(checker, target);
        if (fn) {
          const parent = node.parent;
          const use = ts.isCallExpression(parent) && parent.expression === node ? "call" : "reference";
          sites.push({
            file: rel,
            line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
            name: fn.name,
            kind: BACKEND_FILES.has(fn.file) ? "backend" : "helper",
            use,
            inAsyncFunction: inAsync(node),
          });
          return;
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  sites.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { sites, scanned };
}

function countBy<T>(items: readonly T[], key: (t: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const t of items) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

const { sites, scanned } = collect();
const args = new Set(process.argv.slice(2));
if (args.has("--json")) {
  console.log(JSON.stringify({ scanned, sites }, null, 2));
} else {
  const calls = sites.filter((s) => s.use === "call");
  const backend = calls.filter((s) => s.kind === "backend");
  const files = (xs: readonly Site[]): number => new Set(xs.map((s) => s.file)).size;
  console.log(`non-test files scanned: ${scanned}`);
  console.log(`calls: ${calls.length} in ${files(calls)} files (backend ${backend.length} in ${files(backend)} files, helper ${calls.length - backend.length})`);
  console.log(`backend calls inside an async function: ${backend.filter((s) => s.inAsyncFunction).length}`);
  const refs = sites.filter((s) => s.use === "reference");
  console.log(`passed as a value, not called: ${refs.length}${refs.length ? ` (${refs.map((s) => `${s.file}:${s.line} ${s.name}`).join(", ")})` : ""}`);
  console.log("\nbackend calls per function:");
  for (const [name, n] of countBy(backend, (s) => s.name)) console.log(`  ${String(n).padStart(4)}  ${name}`);
  console.log("\nbackend calls per file:");
  for (const [file, n] of countBy(backend, (s) => s.file)) console.log(`  ${String(n).padStart(4)}  ${file}`);
  if (args.has("--sites")) {
    console.log("\nevery call site:");
    for (const s of calls) console.log(`  ${s.file}:${s.line}  ${s.name}  ${s.kind}${s.inAsyncFunction ? "  async" : ""}`);
  }
}
