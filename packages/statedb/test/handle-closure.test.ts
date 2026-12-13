// Only @sil/statedb may hold the loop-state handle. A second storage backend
// replaces what is behind statedb's operation-level functions, so any other
// package that takes the raw Database from openState() and runs its own SQL
// would silently stay on SQLite.

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dir, "../../..");
const STATEDB = join(ROOT, "packages", "statedb");
const SCANNED = ["apps", "packages", "scripts"];
const SOURCE = /\.(?:ts|tsx|js|mjs|cjs|svelte)$/;
const SKIPPED_DIRS = new Set(["node_modules", "dist", "test", "tests", "fixtures", ".svelte-kit"]);
const HANDLE = /\bopenState\w*\b/;

/** Non-test source files under apps, packages and scripts, outside statedb. */
function sourceFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name) && path !== STATEDB) walk(path);
      } else if (SOURCE.test(entry.name) && !/\.test\.[a-z]+$/.test(entry.name)) {
        out.push(path);
      }
    }
  };
  for (const top of SCANNED) walk(join(ROOT, top));
  return out.sort();
}

const isStatedb = (file: string, specifier: string): boolean =>
  /^@sil\/statedb(?:\/|$)/.test(specifier) || (specifier.startsWith(".") && resolve(dirname(file), specifier).startsWith(STATEDB + "/"));

/** The test-only entry, which hands out the handle and the backend registry. */
const isTestingEntry = (file: string, specifier: string): boolean =>
  /^@sil\/statedb\/testing$/.test(specifier) ||
  (specifier.startsWith(".") && resolve(dirname(file), specifier).replace(/\.ts$/, "") === join(STATEDB, "src", "testing"));

/** Whether code (not a comment) names openState, as an identifier or a
 * string. The TypeScript scanner tells comments from strings. */
function codeNamesHandle(text: string): boolean {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    if (HANDLE.test(scanner.getTokenValue() ?? scanner.getTokenText())) return true;
  }
  return false;
}

/** Why `text` (the content of `file`) takes the raw handle from statedb, or null. */
function handleImport(file: string, text: string): string | null {
  for (const m of text.matchAll(/\b(?:import|export)\s+([^;]*?)\s+from\s+["']([^"']+)["']/gs)) {
    const clause = m[1] ?? "";
    if (!isStatedb(file, m[2] ?? "")) continue;
    if (HANDLE.test(clause)) return `imports ${HANDLE.exec(clause)?.[0]} from ${m[2]}`;
    if (isTestingEntry(file, m[2] ?? "")) return `imports the test-only entry ${m[2]}`;
    // A bare star re-export hands openState to every importer of this file.
    if (/^export$/.test(m[0].split(/\s/)[0] ?? "") && /^\*$/.test(clause.trim())) return `re-exports * from ${m[2]}`;
    const ns = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause)?.[1];
    if (ns !== undefined && new RegExp(`\\b${ns}\\s*(?:\\.\\s*openState|\\[\\s*["'\`]openState)|\\{[^}]*\\bopenState\\b[^}]*\\}\\s*=\\s*${ns}\\b`).test(text)) {
      return `uses ${ns}.openState from ${m[2]}`;
    }
    // The namespace can be passed on under another name before use.
    if (ns !== undefined && codeNamesHandle(text)) return `uses a namespace of ${m[2]} and names openState`;
  }
  for (const m of text.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)) {
    if (isTestingEntry(file, m[1] ?? "")) return `requires the test-only entry ${m[1]}`;
    if (isStatedb(file, m[1] ?? "") && HANDLE.test(text)) return `requires ${m[1]} and names openState`;
  }
  for (const m of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    if (isTestingEntry(file, m[1] ?? "")) return `dynamically imports the test-only entry ${m[1]}`;
    if (isStatedb(file, m[1] ?? "") && HANDLE.test(text)) return `dynamically imports ${m[1]} and names openState`;
  }
  // A side-effect import or a re-export of the whole entry has no named clause.
  for (const m of text.matchAll(/\b(?:import|export)\s*(?:\*\s*)?(?:from\s*)?["']([^"']+)["']/g)) {
    if (isTestingEntry(file, m[1] ?? "")) return `imports the test-only entry ${m[1]}`;
  }
  return null;
}

describe("loop-state handle closure", () => {
  test("the detector flags each way of taking the handle, beside a clean control", () => {
    const file = join(ROOT, "packages", "feedback", "src", "x.ts");
    expect(handleImport(file, 'import { appendRecord, readRecords } from "@sil/statedb";\n// openState() is statedb-only\n')).toBeNull();
    expect(handleImport(file, 'import {\n  appendRecord,\n  openState,\n} from "@sil/statedb";\n')).toBe("imports openState from @sil/statedb");
    expect(handleImport(file, 'export { openState } from "@sil/statedb";\n')).toBe("imports openState from @sil/statedb");
    expect(handleImport(file, 'import { openStateReporting } from "../../statedb/src/open.ts";\n')).toBe("imports openStateReporting from ../../statedb/src/open.ts");
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\nsdb.openState();\n')).toBe("uses sdb.openState from @sil/statedb");
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\nsdb["openState"]();\n')).toBe("uses sdb.openState from @sil/statedb");
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\nconst { openState: o } = sdb;\n')).toBe("uses sdb.openState from @sil/statedb");
    expect(handleImport(file, 'export * from "@sil/statedb";\n')).toBe("re-exports * from @sil/statedb");
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\nsdb.appendRecord();\n')).toBeNull();
    expect(handleImport(file, 'const m = await import("@sil/statedb");\nm.openState();\n')).toBe("dynamically imports @sil/statedb and names openState");
    expect(handleImport(file, 'import { openState } from "@sil/statedb/testing";\n')).toBe("imports openState from @sil/statedb/testing");
    expect(handleImport(file, 'import { stateBackend } from "@sil/statedb/testing";\n')).toBe("imports the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'import * as t from "@sil/statedb/testing";\n')).toBe("imports the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'export * from "@sil/statedb/testing";\n')).toBe("imports the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'import "@sil/statedb/testing";\n')).toBe("imports the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'const t = await import("@sil/statedb/testing");\n')).toBe("dynamically imports the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'import { registeredBackends } from "../../statedb/src/testing.ts";\n')).toBe(
      "imports the test-only entry ../../statedb/src/testing.ts",
    );
    expect(handleImport(file, 'import { appendRecord } from "@sil/statedb/testing-notes";\n')).toBeNull();
    expect(handleImport(file, 'const { openState } = require("@sil/statedb/testing");\n')).toBe("requires the test-only entry @sil/statedb/testing");
    expect(handleImport(file, 'const o = require("@sil/statedb").openState;\n')).toBe("requires @sil/statedb and names openState");
    expect(handleImport(file, 'const { appendRecord } = require("@sil/statedb");\n')).toBeNull();
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\n// openState() is statedb-only\nsdb.appendRecord();\n')).toBeNull();
    expect(handleImport(file, 'import * as sdb from "@sil/statedb";\nconst m = sdb; const u = "a//b"; m.openState();\n')).toBe(
      "uses a namespace of @sil/statedb and names openState",
    );
    expect(handleImport(file, 'import * as sdb from "../../statedb/src/open.ts";\nconst m = sdb;\nm.openState();\n')).toBe(
      "uses a namespace of ../../statedb/src/open.ts and names openState",
    );
  });

  test("the public barrel does not hand out the handle or the backend registry", async () => {
    const barrel = await import("../src/index.ts");
    for (const name of ["openState", "openStateReporting", "stateBackend", "registeredBackends"]) {
      expect([name, Object.hasOwn(barrel, name)]).toEqual([name, false]);
    }
    // The fixtures' way in stays where the tests expect it.
    const pkg = JSON.parse(readFileSync(join(STATEDB, "package.json"), "utf8")) as { exports: Record<string, string> };
    expect(pkg.exports["./testing"]).toBe("./src/testing.ts");
    expect(pkg.exports["."]).toBe("./src/index.ts");
    expect(Object.hasOwn(await import("../src/testing.ts"), "openState")).toBe(true);
  });

  test("no non-test source outside packages/statedb takes the handle from openState", () => {
    const files = sourceFiles();
    // The scan reaches the packages that use statedb, so an empty walk cannot pass.
    expect(files).toContain(join(ROOT, "packages", "feedback", "src", "index.ts"));
    expect(files).toContain(join(ROOT, "apps", "cli", "src", "commands", "state.ts"));
    expect(files.some((f) => f.startsWith(STATEDB + "/"))).toBe(false);
    const offenders = files.flatMap((f) => {
      const why = handleImport(f, readFileSync(f, "utf8"));
      return why === null ? [] : [`${relative(ROOT, f)}: ${why}`];
    });
    expect(offenders).toEqual([]);
  });
});
