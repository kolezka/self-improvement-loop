import { describe, expect, test } from "bun:test";
import { smokeReviewEscalation } from "./support/console-browser-smoke.ts";

describe("Review escalation browser presentation smoke", () => {
  test("queues new refinement against displayed live state", async () => {
    expect(await smokeReviewEscalation(false)).toEqual({ requestCalls: 1, openedPattern: null });
  }, 30_000);

  test("opens an existing staged proposal without submitting another request", async () => {
    expect(await smokeReviewEscalation(true)).toEqual({ requestCalls: 0, openedPattern: "queue-on-lock" });
  }, 30_000);
});
