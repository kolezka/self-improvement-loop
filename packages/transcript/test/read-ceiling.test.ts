import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { iterEvidenceRecords, iterRecords, readEvidenceRecordsStrict } from "../src/index.ts";

// The 50 MB ceiling used to be checked only after readFileSync had pulled the
// whole file into memory. These tests count the bytes the transcript reader
// takes from node:fs and require it to stay at the ceiling.

const CEILING = 64;
const LINE = '{"type":"user","n":0}\n'; // 22 bytes
const HEAD_RECORDS = Math.floor(CEILING / LINE.length); // 2 lines fit

let dir: string;
let bytesRead: number;
let spies: Array<{ mockRestore(): void }>;

function writeBig(): string {
  const p = join(dir, "big.jsonl");
  fs.writeFileSync(p, LINE.repeat(10_000)); // ~220 KB, far past CEILING
  return p;
}

beforeEach(() => {
  dir = fs.mkdtempSync(join(tmpdir(), "sil-ceiling-"));
  bytesRead = 0;
  const realReadFileSync = fs.readFileSync;
  const realReadSync = fs.readSync;
  spies = [
    spyOn(fs, "readFileSync").mockImplementation(((...args: Parameters<typeof fs.readFileSync>) => {
      const out = realReadFileSync(...args);
      bytesRead += typeof out === "string" ? Buffer.byteLength(out) : out.length;
      return out;
    }) as typeof fs.readFileSync),
    spyOn(fs, "readSync").mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
      const n = (realReadSync as (...a: unknown[]) => number)(...args);
      bytesRead += n;
      return n;
    }) as typeof fs.readSync),
  ];
});

afterEach(() => {
  for (const s of spies) s.mockRestore();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("transcript read ceiling", () => {
  test("iterRecords reads at most maxBytes from an oversized file", () => {
    const p = writeBig();
    const recs = [...iterRecords(p, CEILING)];
    expect(recs).toHaveLength(HEAD_RECORDS);
    expect(bytesRead).toBeGreaterThan(0); // positive control: the spy sees the read
    expect(bytesRead).toBeLessThanOrEqual(CEILING);
  });

  test("iterEvidenceRecords reads at most maxBytes from an oversized file", () => {
    const p = writeBig();
    expect([...iterEvidenceRecords(p, CEILING)]).toHaveLength(HEAD_RECORDS);
    expect(bytesRead).toBeGreaterThan(0);
    expect(bytesRead).toBeLessThanOrEqual(CEILING);
  });

  test("readEvidenceRecordsStrict reads at most maxBytes and keeps the head records", () => {
    const p = writeBig();
    const read = readEvidenceRecordsStrict(p, CEILING);
    expect(read).toEqual({ ok: true, records: Array.from({ length: HEAD_RECORDS }, () => ({ type: "user", n: 0 })) });
    expect(bytesRead).toBeGreaterThan(0);
    expect(bytesRead).toBeLessThanOrEqual(CEILING);
  });

  test("a line cut by the ceiling is dropped, not parsed as malformed", () => {
    const p = join(dir, "cut.jsonl");
    // Second line straddles byte 64: the head read ends mid-line.
    fs.writeFileSync(p, `${LINE}${'{"type":"assistant","pad":"' + "x".repeat(80) + '"}'}\n`);
    expect(readEvidenceRecordsStrict(p, CEILING)).toEqual({ ok: true, records: [{ type: "user", n: 0 }] });
  });

  test("a small file is read whole and missing stays 'not persisted'", () => {
    const p = join(dir, "small.jsonl");
    fs.writeFileSync(p, LINE + LINE + LINE);
    expect([...iterRecords(p)]).toHaveLength(3);
    expect(readEvidenceRecordsStrict(join(dir, "nope.jsonl"))).toEqual({ ok: false, reason: "transcript not persisted" });
    expect([...iterRecords(join(dir, "nope.jsonl"))]).toEqual([]);
  });

  test("a directory is unreadable with its error code", () => {
    expect(readEvidenceRecordsStrict(dir)).toEqual({ ok: false, reason: "transcript unreadable: EISDIR" });
  });
});
