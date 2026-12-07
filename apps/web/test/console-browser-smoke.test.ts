import { describe, expect, test } from "bun:test";
import { smokeConsole } from "./support/console-browser-smoke.ts";

describe("production console presentation smoke", () => {
  test("pages filtered artifact lists independently and submits version-bound requests on phone width", async () => {
    const result = await smokeConsole();
    expect(result.activeRows).toEqual(["active-1", "active-2", "active-3", "active-4", "active-5"]);
    expect(result.promotedSecondPage).toEqual(["active-6", "active-7", "active-8", "active-9", "active-10"]);
    expect(result.hostSecondPage).toEqual(["host-06", "host-07", "host-08", "host-09", "host-10"]);
    expect(result.hostFilterReset).toEqual(["host-01", "host-02", "host-03", "host-04", "host-05"]);
    expect(result.hostPagerAfterFilter).toContain("1 to 5 of 12");
    expect(result.phoneScrollWidth).toBeLessThanOrEqual(result.phoneClientWidth);
    expect(result.queuedRequest).toMatchObject({ state: "queued", live_state: "a".repeat(64) });
  }, 90_000);
});
