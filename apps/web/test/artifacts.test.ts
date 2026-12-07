// The artifact tables have no rendering harness (no Svelte/DOM test runner in
// this repo), so this checks the markup as text. Both tables, promoted and
// already on the host, must render the one shared column list, and every row
// variant must render as many cells as that list has columns, or the Actions
// column silently shifts under whatever header sits one short. A row without
// a scorecard used to render one placeholder cell fewer than a row with one,
// and the host table used to show 6 columns of the promoted table's 16.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARTIFACT_COLUMNS } from "../src/lib/artifact-columns.ts";

const SRC = readFileSync(join(import.meta.dir, "../src/panes/Artifacts.svelte"), "utf8");

function countCells(tag: "th" | "td", text: string): number {
  return (text.match(new RegExp(`<${tag}[\\s>]`, "g")) ?? []).length;
}

function block(re: RegExp, what: string): string {
  const m = SRC.match(re);
  if (!m) throw new Error(`${what} not found in Artifacts.svelte`);
  return m[0];
}

/** The cells one statCells render produces, the same in both of its branches. */
function statCellCount(): number {
  const body = block(/\{#snippet statCells\([\s\S]*?\{\/snippet\}/, "the statCells snippet");
  const ifStart = body.indexOf("{#if card}");
  const elseAt = body.indexOf("{:else}", ifStart);
  const ifEnd = body.indexOf("{/if}", elseAt);
  expect(ifStart).toBeGreaterThan(-1);
  expect(elseAt).toBeGreaterThan(ifStart);
  expect(ifEnd).toBeGreaterThan(elseAt);
  const shared = countCells("td", body.slice(0, ifStart)) + countCells("td", body.slice(ifEnd));
  const withCard = shared + countCells("td", body.slice(ifStart, elseAt));
  const withoutCard = shared + countCells("td", body.slice(elseAt, ifEnd));
  expect(withCard).toBe(withoutCard);
  return withCard;
}

/** Cells of one {#each} row: its own <td> plus what statCells renders. */
function rowCellCount(each: string): number {
  const renders = (each.match(/\{@render statCells\(/g) ?? []).length;
  expect(renders).toBe(1);
  return countCells("td", each) + statCellCount();
}

describe("artifact table columns", () => {
  test("the shared list is the promoted table's 16 columns, in order", () => {
    expect(ARTIFACT_COLUMNS.map((c) => c.label)).toEqual([
      "Pattern",
      "Type",
      "Served by",
      "Status",
      "Reflections",
      "Uses, 30 days",
      "Helpful",
      "Misfired",
      "Human votes",
      "Recurred, 30 days",
      "Rate, baseline",
      "Rate, since promotion day (UTC)",
      "Rate, since revision",
      "Proposal",
      "Reason",
      "Actions",
    ]);
  });

  test("the header comes from the shared list and no table writes its own", () => {
    const heads = block(/\{#snippet columnHeads\(\)\}[\s\S]*?\{\/snippet\}/, "the columnHeads snippet");
    expect(heads).toContain("{#each ARTIFACT_COLUMNS as col");
    expect(countCells("th", heads)).toBe(1);
    const theads = [...SRC.matchAll(/<thead>([\s\S]*?)<\/thead>/g)].map((m) => m[1]!.trim());
    expect(theads).toEqual(["{@render columnHeads()}", "{@render columnHeads()}"]);
  });

  test("promoted rows render one cell per column, with or without a scorecard", () => {
    const each = block(/\{#each rows as row[\s\S]*?\{\/each\}/, "the promoted rows");
    expect(rowCellCount(each)).toBe(ARTIFACT_COLUMNS.length);
  });

  test("host rows render one cell per column, with or without a scorecard", () => {
    const each = block(/\{#each visibleExternal as row[\s\S]*?\{\/each\}/, "the host rows");
    expect(rowCellCount(each)).toBe(ARTIFACT_COLUMNS.length);
  });
});
