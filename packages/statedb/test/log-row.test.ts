// Every SQLite writer of log_records stores ref and kind as JSON.parse reads
// the stored body: the last value of a duplicated key, null when not a string.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendRecord, closeState, readRecords, replaceStream, STREAMS } from "../src/index.ts";
import { closeHookDb, hookWrite } from "../src/hook.ts";
import { deriveColumns } from "../src/log-row.ts";
import { openState } from "../src/testing.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-statedb-log-row-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  try {
    closeHookDb();
    closeState();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(tmp, { recursive: true, force: true });
  }
});

interface Row {
  stream: string;
  ref: string | null;
  kind: string | null;
  body: string;
}

test("legacy import, spill import, append, replace and the hook all derive ref and kind from the last key", () => {
  const legacy = STREAMS.usage_events.legacyPath(null);
  mkdirSync(join(`${legacy}.spill`), { recursive: true });
  writeFileSync(legacy, '{"ref":"legacy:a","ref":"legacy:b","kind":"skill"}\n');
  writeFileSync(join(`${legacy}.spill`, "0001.jsonl"), '{"ref":"spill:a","ref":"spill:b","kind":"x","kind":"hook_run"}\n');
  // The first open imports both, the sealed spill segment first.
  expect(readRecords("usage_events", "strict").records).toHaveLength(2);

  appendRecord("usage_events", { ref: 7, kind: "skill" });
  replaceStream("critic", '{"ref":"replace:a","ref":"replace:b","kind":{"k":1}}\n', "bundle", true);
  expect(hookWrite("usage_events", [{ ref: "hook:a", kind: "hook_run" }])).toBe("db");

  const rows = openState().query("SELECT stream, ref, kind, body FROM log_records ORDER BY id").all() as Row[];
  expect(rows.map(({ stream, ref, kind }) => ({ stream, ref, kind }))).toEqual([
    { stream: "usage_events", ref: "spill:b", kind: "hook_run" },
    { stream: "usage_events", ref: "legacy:b", kind: "skill" },
    { stream: "usage_events", ref: null, kind: "skill" },
    { stream: "critic", ref: "replace:b", kind: null },
    { stream: "usage_events", ref: "hook:a", kind: "hook_run" },
  ]);
  // The invariant itself, for every row whatever wrote it.
  for (const row of rows) {
    const d = deriveColumns(JSON.parse(row.body) as Record<string, unknown>, null);
    expect({ ref: row.ref, kind: row.kind }).toEqual({ ref: d.ref, kind: d.kind });
  }
});
