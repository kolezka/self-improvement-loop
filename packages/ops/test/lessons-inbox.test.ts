// consoleInbox: the web console's bounded view of the lessons inbox. The
// end-to-end cap check on a real inbox is tests/console-lessons-cap.test.ts.

import { describe, expect, test } from "bun:test";
import { consoleInbox } from "../src/handlers/artifacts.ts";

const travelBytes = (value: unknown) => Buffer.byteLength(JSON.stringify(JSON.stringify(value)), "utf8");
const lesson = (i: number, size = 100) => ({ id: `l${i}`, pattern: `p-${i % 3}`, text: `${i} ${"x".repeat(size)}`, created: "2026-12-01T00:00:00Z" });

describe("consoleInbox", () => {
  test("an inbox that fits is sent whole, pattern and text only", () => {
    const all = [lesson(1), lesson(2)];
    expect(consoleInbox("w", all)).toEqual({ world: "w", total: 2, omitted: 0, lessons: all.map(({ pattern, text }) => ({ pattern, text })) });
    expect(consoleInbox("w", [])).toEqual({ world: "w", total: 0, omitted: 0, lessons: [] });
  });

  test("keeps the newest lessons that fit, as many as fit, and counts the rest", () => {
    const all = Array.from({ length: 50 }, (_, i) => lesson(i));
    const max = 2000;
    const inbox = consoleInbox("w", all, max);
    expect(travelBytes(inbox)).toBeLessThanOrEqual(max);
    expect(inbox.total).toBe(50);
    expect(inbox.lessons.length).toBeGreaterThan(0);
    expect(inbox.omitted).toBe(50 - inbox.lessons.length);
    expect(inbox.lessons.map((l) => l.text)).toEqual(all.slice(0, inbox.lessons.length).map((l) => l.text));
    // One more would not fit.
    const oneMore = { ...inbox, omitted: inbox.omitted - 1, lessons: all.slice(0, inbox.lessons.length + 1).map(({ pattern, text }) => ({ pattern, text })) };
    expect(travelBytes(oneMore)).toBeGreaterThan(max);
  });

  test("a newest lesson too big for the cap leaves none, never a cut text", () => {
    const inbox = consoleInbox("w", [lesson(1, 5000), lesson(2)], 1000);
    expect(inbox).toEqual({ world: "w", total: 2, omitted: 2, lessons: [] });
  });
});
