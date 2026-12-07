import { describe, expect, test } from "bun:test";
import { requestStateLabel, requestStateTone } from "../src/lib/operator-requests.ts";

describe("operator request status presentation", () => {
  test("distinguishes queued, running, successful, stale, failed, and cancelled requests", () => {
    expect(["queued", "running", "done", "stale", "failed", "cancelled"].map(requestStateLabel)).toEqual([
      "Queued", "In progress", "Completed", "Stale", "Failed", "Cancelled",
    ]);
    expect(["queued", "running", "done", "stale", "failed", "cancelled"].map(requestStateTone)).toEqual([
      "accent", "accent", "ok", "warn", "err", "muted",
    ]);
  });
});
