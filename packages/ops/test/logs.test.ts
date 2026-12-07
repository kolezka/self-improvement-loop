// logs.tail: correctness of the reverse chunked reader, and proof it does not
// load a large file into memory. Bytes actually read are counted through a
// wrapped io seam rather than mocking node:fs globally.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOG_TAIL_MAX_BYTES, REAL_TAIL_IO, tailLines, type TailIo } from "../src/handlers/logs.ts";
import "../src/index.ts";
import { invoke } from "../src/registry.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-ops-logs-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

describe("tailLines", () => {
  test("returns an empty array for a missing file", () => {
    expect(tailLines(join(tmp, "nope.log"), 10)).toEqual([]);
  });

  test("returns the last n lines of a small file", () => {
    const path = join(tmp, "small.log");
    writeFileSync(path, ["a", "b", "c", "d", "e"].join("\n") + "\n");
    expect(tailLines(path, 2)).toEqual(["d", "e"]);
  });

  test("returns every line when the file has fewer than n lines", () => {
    const path = join(tmp, "short.log");
    writeFileSync(path, "only-one-line\n");
    expect(tailLines(path, 10)).toEqual(["only-one-line"]);
  });

  test("reads only a small slice of a 5 MB file, not the whole thing", () => {
    const path = join(tmp, "big.log");
    const lineCount = 100_000;
    const lines: string[] = [];
    for (let i = 0; i < lineCount; i++) lines.push(`line-${String(i).padStart(6, "0")}-${"x".repeat(40)}`);
    const content = lines.join("\n") + "\n";
    writeFileSync(path, content);
    expect(statSync(path).size).toBeGreaterThan(4_000_000);

    let bytesRead = 0;
    const countingIo: TailIo = {
      ...REAL_TAIL_IO,
      readSync: (fd, buffer, offset, length, position) => {
        const n = readSync(fd, buffer, offset, length, position);
        bytesRead += n;
        return n;
      },
    };

    const result = tailLines(path, 10, countingIo);
    expect(result).toEqual(lines.slice(-10));
    // Well under the 5 MB file size: proves the reader seeks from the end
    // instead of reading the file from the start.
    expect(bytesRead).toBeLessThan(200_000);
  });

  test("skips its own statSync when the caller already knows the size", () => {
    const path = join(tmp, "known-size.log");
    writeFileSync(path, ["x", "y"].join("\n") + "\n");
    let statCalls = 0;
    const countingStatIo: TailIo = {
      ...REAL_TAIL_IO,
      statSync: (p) => {
        statCalls++;
        return statSync(p);
      },
    };
    const size = statSync(path).size;
    const result = tailLines(path, 10, countingStatIo, size);
    expect(result).toEqual(["x", "y"]);
    expect(statCalls).toBe(0);
  });
});

describe("logs.tail op", () => {
  test("refuses a log name outside LOG_NAMES", () => {
    expect(invoke("logs.tail", { name: "not-a-real-log" })).rejects.toThrow();
  });

  test("returns lines for a known log name with no file yet", async () => {
    const result = (await invoke("logs.tail", { name: "worker" })) as {
      name: string;
      path: string;
      exists: boolean;
      size: number;
      lines: string[];
    };
    expect(result.name).toBe("worker");
    expect(result.exists).toBe(false);
    expect(result.size).toBe(0);
    expect(result.lines).toEqual([]);
  });

  test("tails an existing log file written under SIL_STATE_DIR", async () => {
    const dir = join(tmp, "sil_state_dir", "logs");
    mkdirSync(dir, { recursive: true });
    const content = ["l1", "l2", "l3"].join("\n") + "\n";
    writeFileSync(join(dir, "worker.log"), content);
    const result = (await invoke("logs.tail", { name: "worker", lines: 2 })) as { exists: boolean; size: number; lines: string[] };
    expect(result.exists).toBe(true);
    expect(result.size).toBe(Buffer.byteLength(content));
    expect(result.lines).toEqual(["l2", "l3"]);
  });
  test("keeps a 2000-line tail of JSON worker lines under OpenClaw's 262144-byte result cap", async () => {
    // Synergy host, 2026-12-06: 2000 worker lines made a 275217-byte body and the console showed
    // "Could not load recent runs". The reply crosses two JSON encodings before the cap applies.
    const dir = join(tmp, "sil_state_dir", "logs");
    mkdirSync(dir, { recursive: true });
    const line = (i: number) => JSON.stringify({ ts: `2026-12-06T23:${String(i % 60).padStart(2, "0")}:00Z`, action: "reflect", session: `s-${i}`, failed: [], note: "x".repeat(60) });
    const all = Array.from({ length: 2000 }, (_, i) => line(i));
    writeFileSync(join(dir, "worker.log"), all.join("\n") + "\n");
    const result = (await invoke("logs.tail", { name: "worker", lines: 2000 })) as { lines: string[]; truncated: boolean };
    const body = JSON.stringify(result);
    const envelope = JSON.stringify({ ok: true, result: { status: 200, body } });
    expect(Buffer.byteLength(envelope, "utf8")).toBeLessThanOrEqual(262_144);
    expect(result.truncated).toBe(true);
    expect(result.lines.length).toBeGreaterThan(500);
    expect(result.lines).toEqual(all.slice(-result.lines.length));
  });

  test("returns every requested line and truncated false when they fit", async () => {
    const dir = join(tmp, "sil_state_dir", "logs");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "worker.log"), ["l1", "l2", "l3"].join("\n") + "\n");
    const result = (await invoke("logs.tail", { name: "worker", lines: 3 })) as { lines: string[]; truncated: boolean };
    expect(result).toMatchObject({ lines: ["l1", "l2", "l3"], truncated: false });
    expect(LOG_TAIL_MAX_BYTES).toBeLessThan(262_144);
  });

  test("blanks a web token carried in a URL fragment (web log from an older release)", async () => {
    const dir = join(tmp, "sil_state_dir", "logs");
    mkdirSync(dir, { recursive: true });
    const sentinel = "NOTATOKENSENTINEL_abcdefghijklmnopqrstuvwxyz0123";
    writeFileSync(join(dir, "web.log"), [`http://127.0.0.1:8766/#${sentinel}`, "http://10.0.0.5:8766/#short", "plain line"].join("\n") + "\n");
    const result = (await invoke("logs.tail", { name: "web", lines: 10 })) as { lines: string[] };
    expect(result.lines.join("\n")).not.toContain(sentinel);
    expect(result.lines[0]).toBe("http://127.0.0.1:8766/#<redacted>");
    expect(result.lines.slice(1)).toEqual(["http://10.0.0.5:8766/#short", "plain line"]);
  });
});
