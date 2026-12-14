// consoleInbox: the web console's bounded view of the lessons inbox. The
// end-to-end cap check on a real inbox is tests/console-lessons-cap.test.ts.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeState } from "@sil/statedb";
import { putLesson } from "@sil/store";
import { consoleInbox, INBOX_MAX_BYTES } from "../src/handlers/artifacts.ts";
import { invoke } from "../src/index.ts";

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

// Through the registered op on a real inbox. The pane's branch for this case
// (no lesson fits) has no runnable UI harness here: no Svelte DOM runner, and
// the browser smokes need Chrome.
describe("lessons.inbox", () => {
  let tmp: string;
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "sil-ops-lessons-inbox-"));
    for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
      saved[k] = process.env[k];
      process.env[k] = join(tmp, k.toLowerCase());
    }
  });

  afterEach(() => {
    closeState();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  });

  test("a newest lesson alone over INBOX_MAX_BYTES sends no lessons and counts both", async () => {
    const base = { world: "default", reflection_id: null, repo: null, deliveries: 0 };
    putLesson({ ...base, id: "old", pattern: "small", text: "a short older lesson", created: "2026-12-01T00:00:00.000Z" });
    putLesson({ ...base, id: "new", pattern: "huge", text: "y".repeat(INBOX_MAX_BYTES + 1), created: "2026-12-02T00:00:00.000Z" });

    const reply = await invoke("lessons.inbox", { world: "default" });

    expect(reply).toEqual({ world: "default", total: 2, omitted: 2, lessons: [] });
  });
});
