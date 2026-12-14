// The web console's lesson reads, run against a big inbox through the ops the
// panes actually call. In production the Artifacts pane's lessons.list reply
// was 1605529 bytes, over the 262144 bytes the OpenClaw plugin passes to the
// console, so it showed "Could not load lessons"; Overview counted the same
// reply. The op names come from the pane sources, so a pane that goes back to
// an unbounded read fails here.

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { invoke } from "@sil/ops";
import { closeState } from "@sil/statedb";
import { putLesson } from "@sil/store";
import * as inboxHandlers from "../packages/ops/src/handlers/artifacts.ts";

// OpenClaw's maxSerializedBytes; the plugin wraps sil web's body as a JSON string.
// The fixture must exceed it; the console's replies must stay within the op's
// own budget, INBOX_MAX_BYTES, which leaves room for the plugin's envelope.
const OPENCLAW_RESULT_BYTES = 262_144;
// Read at run time, not as a named import, so a tree without the bounded op
// still loads this file and fails at the size check instead of at import.
const INBOX_MAX_BYTES = ((inboxHandlers as Record<string, unknown>)["INBOX_MAX_BYTES"] as number | undefined) ?? OPENCLAW_RESULT_BYTES;
const WORLD = "default";
const LESSONS = 800;

const pane = (name: string) => readFileSync(join(import.meta.dir, "../apps/web/src/panes", name), "utf8");
const travelBytes = (value: unknown) => Buffer.byteLength(JSON.stringify(JSON.stringify(value)), "utf8");

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-console-lessons-cap-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
  for (let i = 0; i < LESSONS; i++) {
    const created = new Date(Date.UTC(2026, 11, 1) + i * 60_000).toISOString();
    putLesson({
      id: `lesson-${String(i).padStart(4, "0")}`,
      world: WORLD,
      pattern: `pattern-${i % 25}`,
      text: `Lesson ${i}: ${"check every call site before calling a change safe. ".repeat(8)}`,
      created,
      reflection_id: null,
      repo: null,
      deliveries: 0,
    });
  }
});

afterAll(() => {
  closeState();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

describe("the console's lesson reads on a big inbox", () => {
  test("the fixture inbox is over the OpenClaw cap in full", async () => {
    const all = (await invoke("lessons.list", { world: WORLD })) as unknown[];
    expect(all.length).toBe(LESSONS);
    expect(travelBytes(all)).toBeGreaterThan(OPENCLAW_RESULT_BYTES);
  });

  test("Artifacts: the lessons reply fits the cap and still names every queued lesson", async () => {
    const ops = [...pane("Artifacts.svelte").matchAll(/call\("(lessons\.\w+)", \{ world: appState\.world \}\)/g)].map((m) => m[1]!);
    expect(ops.length).toBe(1);
    const reply = await invoke(ops[0]!, { world: WORLD });

    expect(travelBytes(reply)).toBeLessThanOrEqual(INBOX_MAX_BYTES);
    const inbox = reply as { total: number; omitted: number; lessons: { pattern: string; text: string }[] };
    expect(inbox.total).toBe(LESSONS);
    expect(inbox.omitted).toBe(LESSONS - inbox.lessons.length);
    expect(inbox.omitted).toBeGreaterThan(0);
    // Newest first, as the inbox lists them.
    expect(inbox.lessons[0]!.text.startsWith(`Lesson ${LESSONS - 1}:`)).toBe(true);
    expect(Object.keys(inbox.lessons[0]!).sort()).toEqual(["pattern", "text"]);
  });

  test("Overview: the lessons tile's reply fits the cap and counts every lesson", async () => {
    const m = pane("Overview.svelte").match(/(countOf|totalOf)\("(lessons\.\w+)", \{ world \}\)/);
    expect(m).not.toBeNull();
    const [, helper, op] = m!;
    const reply = await invoke(op!, { world: WORLD });

    expect(travelBytes(reply)).toBeLessThanOrEqual(INBOX_MAX_BYTES);
    // The pane's own readers: countOf takes an array's length, totalOf reads total.
    const count = helper === "countOf" ? (Array.isArray(reply) ? reply.length : 0) : (reply as { total: number }).total;
    expect(count).toBe(LESSONS);
  });
});
