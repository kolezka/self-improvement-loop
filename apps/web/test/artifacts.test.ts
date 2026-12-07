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
  test("the shared compact column list is the promoted table's 10 columns, in order", () => {
    expect(ARTIFACT_COLUMNS.map((c) => c.label)).toEqual([
      "Pattern",
      "Type",
      "Served by",
      "Status",
      "Reflections",
      "Activity",
      "Feedback",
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
    const each = block(/\{#each promotedPageView\.items as row[\s\S]*?\{\/each\}/, "the promoted rows");
    expect(rowCellCount(each)).toBe(ARTIFACT_COLUMNS.length);
  });

  test("host rows render one cell per column, with or without a scorecard", () => {
    const each = block(/\{#each hostPageView\.items as row[\s\S]*?\{\/each\}/, "the host rows");
    expect(rowCellCount(each)).toBe(ARTIFACT_COLUMNS.length);
  });

  test("keeps exact activity and feedback metrics in expandable details", () => {
    const stats = block(/\{#snippet statCells\([\s\S]*?\{\/snippet\}/, "the statCells snippet");
    expect(stats.match(/<details>/g)?.length).toBe(2);
    expect(stats).toContain("Uses, 30 days");
    expect(stats).toContain("Helpful");
    expect(stats).toContain("Misfired");
    expect(stats).toContain("Human votes");
    expect(stats).toContain("Recurred, 30 days");
    expect(stats).toContain("Rate, baseline");
    expect(stats).toContain("Rate, since promotion day (UTC)");
    expect(stats).toContain("Rate, since revision");
    expect(stats).toContain("Confirmed delivery");
    expect(stats).toContain("formatOptionalCount(card.recurrence_30d)");
    expect(stats).toContain("formatOptionalCount(confirmedDelivery?.sessions)");
    expect(stats).toContain("Split recurrence since {card.split_recurrence.parent}");
    expect(stats).not.toContain("recurrence_30d ?? 0");
    expect(stats).not.toContain("recurrence_30d ?? 0");
  });

  test("uses independent page helpers after filtering and resets host page on filter changes", () => {
    expect(SRC).toContain("pageItems(promoted, promotedPage, pageSize)");
    expect(SRC).toContain("pageItems(visibleExternal, hostPage, pageSize)");
    expect(SRC).toContain("oninput={() => hostPage = 0}");
    expect(SRC).toContain("onchange={() => hostPage = 0}");
    expect(SRC).toContain('pagination("Promoted artifacts pages"');
    expect(SRC).toContain('pagination("Host artifacts pages"');
  });

  test("queues version-bound actions and displays request outcomes", () => {
    expect(SRC).toContain('call(`requests.${kind}`');
    expect(SRC).toContain("request_id: uuid()");
    expect(SRC).toContain("live_state: row.live_state");
    expect(SRC).toContain('call("requests.list"');
    expect(SRC).toContain('call("requests.cancel"');
    expect(SRC).toContain("result.request.state");
    expect(SRC).toContain('request.result?.disposition === "staged"');
    expect(SRC).toContain('request.result?.disposition === "merged"');
    expect(SRC).toContain("request.error");
    expect(SRC).toContain("requestStateLabel(request.state)");
    expect(SRC).toContain("requestStateTone(request.state)");
    expect(SRC).toContain("request.state === \"queued\"");
    expect(SRC).toContain("Queue refine");
    expect(SRC).toContain("Queue retire");
  });
});
