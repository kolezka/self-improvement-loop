// The config descriptor's docs must cover exactly the fields of the zod Config
// schema, with the schema's defaults, and map a cursor offset to the right field.

import { describe, expect, test } from "bun:test";
import { Config, World } from "@sil/core";
import { FIELD_DOCS, SECTIONS, codeRuns, docFor, normalizePath, offsetOfPath, pathAtOffset, sectionOf, shortPath, valueAt } from "../src/lib/config-docs.ts";

type Def = { type: string; innerType?: unknown; element?: unknown; shape?: Record<string, unknown> };
const defOf = (s: unknown): Def => (s as { _zod: { def: Def } })._zod.def;

function unwrap(s: unknown): unknown {
  let cur = s;
  for (;;) {
    const d = defOf(cur);
    if (d.type === "default" || d.type === "optional" || d.type === "nullable" || d.type === "prefault") cur = d.innerType;
    else return cur;
  }
}

/** Every field path in the schema. An array of objects documents its fields
 * under `name[].`, an array of scalars is one field. */
function schemaPaths(schema: unknown, prefix = ""): string[] {
  const inner = unwrap(schema);
  const d = defOf(inner);
  const out: string[] = prefix ? [prefix] : [];
  if (d.type === "object") {
    for (const [k, v] of Object.entries(d.shape ?? {})) out.push(...schemaPaths(v, prefix ? `${prefix}.${k}` : k));
  } else if (d.type === "array" && defOf(unwrap(d.element)).type === "object") {
    out.push(...schemaPaths(d.element, `${prefix}[]`).filter((p) => p !== `${prefix}[]`));
  }
  return out;
}

describe("config docs cover the schema", () => {
  const schema = schemaPaths(Config).sort();
  const documented = FIELD_DOCS.map((d) => d.path).sort();

  test("the walker sees the schema (positive control)", () => {
    expect(schema).toContain("worker.auto_kick");
    expect(schema).toContain("worlds[].layout.ledger");
    expect(schema).toContain("worlds[].patch_repo.root");
    expect(schema.length).toBeGreaterThan(50);
  });

  test("every schema field has a doc, and no doc names a field the schema lacks", () => {
    expect(documented).toEqual(schema);
  });

  test("paths are unique and each top-level section is listed", () => {
    expect(new Set(documented).size).toBe(documented.length);
    const sections = new Set(SECTIONS.map((s) => s.key));
    for (const p of documented) expect(sections.has(sectionOf(p)), p).toBe(true);
  });

  test("documented defaults match the schema's defaults", () => {
    const cfg = Config.parse({});
    const bare = World.parse({ name: "w" });
    // Optional and nullable sub-objects are absent on a bare world; their own
    // fields' defaults show only once the object is there.
    const filled = World.parse({ name: "w", lessons: {}, sync: {}, outline: { base_url: "u", collection_id: "c" }, patch_repo: { path: "/r", label: "l" } });
    for (const doc of FIELD_DOCS) {
      if (!("defaultValue" in doc)) continue;
      const rel = doc.path.slice("worlds[].".length);
      const actual = !doc.path.startsWith("worlds[].")
        ? valueAt(cfg, doc.path)
        : rel.includes(".")
          ? valueAt(filled, rel)
          : valueAt(bare, rel);
      if (doc.path === "worlds") {
        expect(cfg.worlds.map((w) => w.name), doc.path).toEqual(["default"]);
        continue;
      }
      expect(actual, doc.path).toEqual(doc.defaultValue);
    }
  });
});

describe("cursor to field", () => {
  const text = JSON.stringify(
    { version: 1, worlds: [{ name: "a", layout: { ledger: "p.json" } }, { name: "b", repos: ["/x"] }], worker: { auto_kick: true } },
    null,
    2,
  );
  const at = (needle: string, delta = 1) => text.indexOf(needle) + delta;

  test("a key and its value map to the key's path", () => {
    expect(pathAtOffset(text, at('"auto_kick"'))).toBe("worker.auto_kick");
    expect(pathAtOffset(text, at("true", 0))).toBe("worker.auto_kick");
    expect(pathAtOffset(text, at('"ledger"'))).toBe("worlds[0].layout.ledger");
  });

  test("array indices follow the element the cursor is in", () => {
    expect(pathAtOffset(text, at('"repos"'))).toBe("worlds[1].repos");
    expect(pathAtOffset(text, at('"/x"'))).toBe("worlds[1].repos[0]");
  });

  test("an unfinished tail still resolves the path so far", () => {
    const partial = '{\n  "promotion": {\n    "threshold": 4,\n    "auto_me';
    expect(pathAtOffset(partial, partial.length)).toBe("promotion.auto_me");
  });

  test("jumping prefers the world the cursor is in", () => {
    const off = offsetOfPath(text, "worlds[].name", "worlds[1].repos");
    expect(off).toBe(text.indexOf('"name": "b"') + 1);
    expect(offsetOfPath(text, "worlds[].name")).toBe(text.indexOf('"name": "a"') + 1);
    expect(offsetOfPath(text, "web.port")).toBeNull();
  });

  test("a jump lands where the caret reads back the same field, for every field", () => {
    const full = JSON.stringify(
      Config.parse({ worlds: [{ name: "a", lessons: {}, sync: {}, closed_patterns: [], outline: { base_url: "u", collection_id: "c" }, patch_repo: { path: "/r", label: "l" } }] }),
      null,
      2,
    );
    for (const doc of FIELD_DOCS) {
      const off = offsetOfPath(full, doc.path);
      expect(off, doc.path).not.toBeNull();
      expect(normalizePath(pathAtOffset(full, off!)), doc.path).toBe(doc.path);
    }
  });

  test("code runs and short paths", () => {
    expect(codeRuns("run `sil web` now")).toEqual([
      { code: false, text: "run " },
      { code: true, text: "sil web" },
      { code: false, text: " now" },
    ]);
    expect(shortPath("worlds[].layout.ledger")).toBe("layout.ledger");
    expect(shortPath("worker.auto_kick")).toBe("auto_kick");
    expect(shortPath("worlds")).toBe("worlds");
  });

  test("docFor falls back to the nearest documented ancestor", () => {
    expect(docFor("worlds[1].repos[0]")).toMatchObject({ doc: { path: "worlds[].repos" }, exact: true });
    expect(docFor("worlds[0]")).toMatchObject({ doc: { path: "worlds" }, exact: true });
    expect(docFor("promotion.auto_me")).toMatchObject({ doc: { path: "promotion" }, exact: false });
    expect(docFor("nope").doc).toBeNull();
  });
});
