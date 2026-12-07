import { describe, expect, test } from "bun:test";
import { pageItems } from "../src/lib/artifact-pagination.ts";

describe("pageItems", () => {
  const rows = Array.from({ length: 12 }, (_, index) => `row-${index + 1}`);

  test("slices after callers filter and preserves the filtered total", () => {
    const filtered = rows.filter((row) => Number(row.slice(4)) % 2 === 0);
    expect(pageItems(filtered, 1, 5)).toEqual({ items: ["row-12"], page: 1, start: 5, total: 6 });
  });

  test("keeps independent lists on independent page windows", () => {
    expect(pageItems(rows, 1, 5).items).toEqual(["row-6", "row-7", "row-8", "row-9", "row-10"]);
    expect(pageItems(["host-1", "host-2", "host-3", "host-4", "host-5", "host-6"], 0, 5).items).toEqual([
      "host-1", "host-2", "host-3", "host-4", "host-5",
    ]);
  });

  test("clamps a page after filtering shrinks the result set", () => {
    expect(pageItems(rows.slice(0, 6), 3, 5)).toEqual({ items: ["row-6"], page: 1, start: 5, total: 6 });
  });

  test("returns an empty first page for no matching rows", () => {
    expect(pageItems([], 0, 5)).toEqual({ items: [], page: 0, start: 0, total: 0 });
  });
});
