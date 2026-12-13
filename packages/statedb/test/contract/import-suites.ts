// The legacy and spill import protocol (design D5, D6) as a contract: every
// claim file, crash point, finalize race and quarantine rule, on every
// backend that declares "import" or "status". Rows are read and faults are
// injected through probe.ts, so each test states one contract for both.

import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync, writeSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fsx, paths, StateReadError } from "@sil/core";
import {
  appendRecord,
  closeState,
  exportLegacy,
  importAll,
  type ImportIo,
  migrateLegacy,
  readRecords,
  replaceAliases,
  saveDoc,
  setImportIoForTest,
  stateStatus,
  STREAMS,
} from "../../src/index.ts";
import type { ContractSuite } from "./harness.ts";
import { probe } from "./probe.ts";

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
const critic = (): string => STREAMS.critic.legacyPath(null);
const claimOf = (path: string): string => `${path}.importing`;
const spillDirOf = (path: string): string => `${path}.spill`;

const seedRaw = (path: string, text: string): void => {
  fsx.ensureDir(dirname(path));
  writeFileSync(path, text);
};

const backups = (path: string): string[] =>
  readdirSync(dirname(path))
    .filter((name) => name.startsWith(`${basename(path)}.imported-`))
    .map((name) => join(dirname(path), name));

const caught = (fn: () => unknown): unknown => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return null;
};

/** Touch the state, so the first-access import has run and a backend file or schema is in use. */
const touch = (): void => {
  expect(readRecords("human", "strict").records).toEqual([]);
};

/** A completed import of two lines, then the backup renamed back to the claim
 * name: the state a crash between COMMIT and the backup rename leaves. */
function crashAfterCommit(): { claim: string; backup: string; seeded: Buffer } {
  const p = critic();
  fsx.appendJsonl(p, { n: 1 });
  fsx.appendJsonl(p, { n: 2 });
  const seeded = readFileSync(p);
  expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
  const [backup] = backups(p);
  renameSync(backup!, claimOf(p));
  expect(probe().importRows("critic")[0]!.backup_path).toBe(backup!);
  return { claim: claimOf(p), backup: backup!, seeded };
}

/** A sil process on the same state and backend, running `code` after the
 * import io and statedb are loaded. Its output starts with a control line
 * proving it saw the tmp dirs. */
function child(code: string, extraEnv: Record<string, string> = {}): { exit: number; output: string; error: string } {
  const env: Record<string, string> = {
    PATH: process.env["PATH"] ?? "",
    HOME: join(process.env["SIL_STATE_DIR"]!, "..", "home"),
    SIL_STATE_DIR: process.env["SIL_STATE_DIR"]!,
    SIL_DATA_DIR: process.env["SIL_DATA_DIR"]!,
    SIL_CONFIG_DIR: process.env["SIL_CONFIG_DIR"]!,
    ...probe().childEnv(),
    ...extraEnv,
  };
  const src = join(import.meta.dir, "..", "..", "src", "index.ts");
  const program = `import { paths } from "@sil/core"; import { readRecords, setImportIoForTest } from ${JSON.stringify(src)};
    import { readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
    if (paths.stateDir() !== process.env.SIL_STATE_DIR || paths.dataDir() !== process.env.SIL_DATA_DIR || paths.configDir() !== process.env.SIL_CONFIG_DIR) throw Error("fixture escaped");
    console.log("CONTROL " + paths.stateDir()); ${code}`;
  const result = Bun.spawnSync([process.execPath, "-e", program], { env, cwd: join(import.meta.dir, "..", ".."), stdout: "pipe", stderr: "pipe" });
  return { exit: result.exitCode ?? -1, output: result.stdout.toString(), error: result.stderr.toString() };
}

/** Child code: count every import io call on the critic log's files and
 * exit 17 at call CRASH_AT, before it runs or, with CRASH_WHEN=after, once it
 * returned or threw. Calls on other stores' paths are pending checks that find
 * nothing, and are not counted. */
const CRASHING_IO = `let calls = 0; const at = Number(process.env.CRASH_AT); const after = process.env.CRASH_WHEN === "after";
  const mine = (p) => p.startsWith(paths.criticFeedbackFile());
  const step = (p, fn) => { if (!mine(p)) return fn(); calls++; if (!after && calls === at) process.exit(17);
    try { return fn(); } finally { if (after && calls === at) process.exit(17); } };
  setImportIoForTest({ stat: (p) => step(p, () => statSync(p)), rename: (a, b) => step(a, () => renameSync(a, b)), readFile: (p) => step(p, () => readFileSync(p)) });
  readRecords("critic", "strict"); console.log("CALLS " + calls);`;

const protocol: ContractSuite = {
  capability: "import",
  name: "import protocol",
  define() {
    test("good, bad, blank and a newline-less last line import in file order with a byte-identical backup", () => {
      const p = critic();
      const text = '{"n":1}\n{"n":2}\nnot json\n\n{"n":3}\n{"n":4}';
      seedRaw(p, text);
      expect(readRecords("critic", "counted")).toEqual({ records: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }], quarantined: 1 });
      expect(existsSync(p)).toBe(false);
      const list = backups(p);
      expect(list).toHaveLength(1);
      expect(sha256(readFileSync(list[0]!))).toBe(sha256(Buffer.from(text)));
      const [row] = probe().importRows("critic");
      expect(row).toMatchObject({
        state: "verified",
        backup_path: list[0],
        lines_imported: 4,
        lines_quarantined: 1,
        lines_blank: 1,
        sha256: sha256(Buffer.from(text)),
        size: Buffer.byteLength(text),
      });
      expect(probe().quarantineRows()).toEqual([{ store: "critic", world: null, line_no: 3, raw: "not json", import_id: row!.id, reason: "not JSON" }]);
      // A second read imports nothing and returns the same rows.
      expect(readRecords("critic", "counted")).toEqual({ records: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }], quarantined: 1 });
      expect(probe().rowCount("critic")).toBe(4);
      expect(backups(p)).toHaveLength(1);
      expect(probe().importRows("critic")).toHaveLength(1);
    });

    test("the first operation of a process imports every pending store, not only the one it touches", () => {
      seedRaw(critic(), '{"c":1}\n');
      seedRaw(STREAMS.proposal_events.legacyPath(null), '{"p":1}\n');
      expect(readRecords("human", "strict").records).toEqual([]);
      expect(existsSync(critic())).toBe(false);
      expect(existsSync(STREAMS.proposal_events.legacyPath(null))).toBe(false);
      expect(probe().importRows().map((r) => [r.store, r.state]).sort()).toEqual([["critic", "verified"], ["proposal_events", "verified"]]);
      expect(probe().rowCount("critic")).toBe(1);
    });

    test("one line the database refuses is quarantined alone; the rest of the file imports in order", () => {
      touch();
      probe().rejectBodies("poison");
      const p = critic();
      seedRaw(p, '{"n":1}\n{"n":2,"x":"poison"}\nnot json\n{"n":3}\n');
      expect(readRecords("critic", "counted")).toEqual({ records: [{ n: 1 }, { n: 3 }], quarantined: 2 });
      const [row] = probe().importRows("critic");
      expect(row).toMatchObject({ state: "verified", lines_imported: 2, lines_quarantined: 2, lines_blank: 0 });
      expect(probe().quarantineRows()).toEqual([
        { store: "critic", world: null, line_no: 2, raw: '{"n":2,"x":"poison"}', import_id: row!.id, reason: "rejected by the database" },
        { store: "critic", world: null, line_no: 3, raw: "not json", import_id: row!.id, reason: "not JSON" },
      ]);
      expect(existsSync(p)).toBe(false);
      expect(backups(p)).toHaveLength(1);
    });

    test("any other database error fails the whole file: nothing from it is committed and the claim stays", () => {
      touch();
      probe().failBodies("boom");
      const p = critic();
      seedRaw(p, '{"n":1}\n{"n":2,"x":"boom"}\n{"n":3}\n');
      const error = caught(() => readRecords("critic", "strict"));
      expect(error).toBeInstanceOf(StateReadError);
      expect((error as Error).message).toStartWith("the critic feedback log cannot be read (");
      expect(probe().rowCount("critic")).toBe(0);
      expect(probe().quarantineRows()).toEqual([]);
      expect(probe().importRows("critic").map((r) => r.state)).toEqual(["failed"]);
      expect(existsSync(claimOf(p))).toBe(true);
      expect(backups(p)).toEqual([]);
    });

    test("a line the database skips without an error fails the file: the ledger never counts rows it does not have", () => {
      touch();
      probe().skipBodies("skipme");
      const p = critic();
      seedRaw(p, '{"n":1}\n{"n":2,"x":"skipme"}\n{"n":3}\n');
      const error = caught(() => readRecords("critic", "strict"));
      expect(error).toBeInstanceOf(StateReadError);
      expect((error as Error).message).toBe("the critic feedback log cannot be read (the database stored 2 of 3 rows)");
      expect(probe().rowCount("critic")).toBe(0);
      expect(probe().importRows("critic").map((r) => [r.state, r.failure])).toEqual([["failed", "the database stored 2 of 3 rows"]]);
      expect(existsSync(claimOf(p))).toBe(true);
    });

    test("the same check holds when a refused line sends the file through the row-by-row path", () => {
      touch();
      probe().rejectBodies("poison");
      probe().skipBodies("skipme");
      const p = critic();
      seedRaw(p, '{"n":1}\n{"n":2,"x":"poison"}\n{"n":3,"x":"skipme"}\n');
      const error = caught(() => readRecords("critic", "strict"));
      expect(error).toBeInstanceOf(StateReadError);
      expect((error as Error).message).toBe("the critic feedback log cannot be read (the database stored 1 of 2 rows)");
      expect(probe().rowCount("critic")).toBe(0);
      expect(probe().quarantineRows()).toEqual([]);
      expect(existsSync(claimOf(p))).toBe(true);
    });

    test("a crash after the claim rename leaves P.importing, imported once on the next read", () => {
      touch();
      const claim = claimOf(critic());
      seedRaw(claim, '{"n":1}\n{"n":2}\n');
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      expect(existsSync(claim)).toBe(false);
      expect(backups(critic())).toHaveLength(1);
      expect(probe().rowCount("critic")).toBe(2);
    });

    test("a crash after commit before the backup rename: nothing new is imported and the claim becomes the backup", () => {
      const { claim, backup, seeded } = crashAfterCommit();
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      expect(probe().rowCount("critic")).toBe(2);
      expect(existsSync(claim)).toBe(false);
      expect(sha256(readFileSync(backup))).toBe(sha256(seeded));
      expect(probe().importRows("critic")).toHaveLength(1);
    });

    test("a late append to the committed claim imports only the extra lines and grows the row size", () => {
      const { claim, backup } = crashAfterCommit();
      appendFileSync(claim, '{"n":3}\n{"n":4}\n');
      const grown = statSync(claim).size;
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }]);
      expect(probe().rowCount("critic")).toBe(4);
      const [row] = probe().importRows("critic");
      expect(row).toMatchObject({ state: "verified", size: grown, lines_imported: 4, sha256: sha256(readFileSync(backup)) });
      expect(existsSync(claim)).toBe(false);
    });

    test("a claimed file whose bytes changed under the same inode records failed and imports nothing", () => {
      const { claim } = crashAfterCommit();
      const ino = statSync(claim).ino;
      writeFileSync(claim, '{"n":9}\n{"n":8}\n{"n":7}\n');
      expect(statSync(claim).ino).toBe(ino);
      const error = caught(() => readRecords("critic", "counted"));
      expect(error).toBeInstanceOf(StateReadError);
      expect((error as Error).message).toBe("the critic feedback log cannot be read (claimed file changed after import)");
      const failed = probe().importRows("critic").filter((r) => r.state === "failed");
      expect(failed.length).toBeGreaterThanOrEqual(1);
      expect(failed.every((r) => r.failure === "claimed file changed after import" && r.ino === ino)).toBe(true);
      expect(probe().rowCount("critic")).toBe(2);
      expect(existsSync(claim)).toBe(true);
      // Tolerant still returns what the database has.
      expect(readRecords("critic", "tolerant").records).toEqual([{ n: 1 }, { n: 2 }]);
    });

    test("an append that lands just before the finalize stat is imported, not left in the backup", () => {
      const p = critic();
      const claim = claimOf(p);
      fsx.appendJsonl(p, { n: 1 });
      let claimRead = false;
      let appended = false;
      const lateAppend = (): void => {
        if (!claimRead || appended) return;
        appended = true;
        appendFileSync(claim, '{"n":2}\n{"n":3}\n');
      };
      const io: ImportIo = {
        stat: (path) => {
          if (path === claim) lateAppend();
          return statSync(path);
        },
        rename: (from, to) => {
          if (from === claim) lateAppend();
          renameSync(from, to);
        },
        readFile: (path) => {
          if (path === claim) claimRead = true;
          return readFileSync(path);
        },
      };
      setImportIoForTest(io);
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
      expect(appended).toBe(true);
      const [row] = probe().importRows("critic");
      expect(row).toMatchObject({ state: "verified", lines_imported: 3 });
      expect(row!.size).toBe(statSync(row!.backup_path!).size);
    });

    test("a failed import fails only that read; a successful retry reads despite the failed row", () => {
      touch();
      const claim = claimOf(critic());
      seedRaw(claim, '{"n":1}\n');
      chmodSync(claim, 0o000);
      try {
        const error = caught(() => readRecords("critic", "strict"));
        expect(error).toBeInstanceOf(StateReadError);
        expect((error as Error).message).toBe("the critic feedback log cannot be read (EACCES)");
        expect(probe().importRows("critic").some((r) => r.state === "failed" && r.failure === "EACCES")).toBe(true);
      } finally {
        chmodSync(claim, 0o644);
      }
      expect(readRecords("critic", "strict")).toEqual({ records: [{ n: 1 }], quarantined: 0 });
      expect(probe().importRows("critic").map((r) => r.state)).toEqual(["failed", "verified"]);
    });

    test(
      "busy: strict says the log is being imported within about 2.5 s, tolerant returns current rows",
      async () => {
        appendRecord("critic", { n: 1 });
        const release = await probe().holdWriterLock();
        try {
          fsx.appendJsonl(critic(), { n: 2 });
          const started = performance.now();
          const error = caught(() => readRecords("critic", "strict"));
          const elapsed = performance.now() - started;
          expect(error).toBeInstanceOf(StateReadError);
          expect((error as Error).message).toBe("the critic feedback log is being imported");
          expect(elapsed).toBeLessThan(2500);
          expect(readRecords("critic", "tolerant")).toEqual({ records: [{ n: 1 }], quarantined: 0 });
        } finally {
          await release();
        }
        expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      },
      15_000,
    );

    test(
      "a crash before or after any filesystem step of an import leaves state the next read imports exactly once",
      () => {
        const base = process.env["SIL_STATE_DIR"]!;
        const fresh = (label: string): void => {
          // New state and data dirs per crash point; the postgres schema is emptied.
          closeState();
          probe().reset();
          process.env["SIL_STATE_DIR"] = join(base, "..", `crash-${label}`, "state");
          process.env["SIL_DATA_DIR"] = join(base, "..", `crash-${label}`, "data");
          seedRaw(critic(), '{"n":1}\n{"n":2}\n');
        };
        fresh("control");
        // The control run counts the steps of one clean import.
        const control = child(CRASHING_IO, { CRASH_AT: "0" });
        expect(control.error).toBe("");
        expect(control.exit).toBe(0);
        const calls = Number(/CALLS (\d+)/.exec(control.output)?.[1]);
        expect(calls).toBeGreaterThanOrEqual(8);
        expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
        const seen: string[] = [];
        for (let at = 1; at <= calls; at++) {
          for (const when of ["before", "after"]) {
            fresh(`${at}-${when}`);
            const crashed = child(CRASHING_IO, { CRASH_AT: String(at), CRASH_WHEN: when });
            expect([at, when, crashed.exit, crashed.error]).toEqual([at, when, 17, ""]);
            expect(crashed.output).toContain(`CONTROL ${process.env["SIL_STATE_DIR"]}\n`);
            expect([at, when, readRecords("critic", "strict").records]).toEqual([at, when, [{ n: 1 }, { n: 2 }]]);
            expect([at, when, readRecords("critic", "strict").records.length, probe().rowCount("critic")]).toEqual([at, when, 2, 2]);
            const verified = probe().importRows("critic").filter((r) => r.state === "verified");
            expect([at, when, verified.length, verified[0]?.lines_imported]).toEqual([at, when, 1, 2]);
            expect([at, when, existsSync(critic()), existsSync(claimOf(critic())), backups(critic()).length]).toEqual([at, when, false, false, 1]);
            seen.push(`${at}-${when}`);
          }
        }
        expect(seen).toHaveLength(calls * 2);
      },
      120_000,
    );
  },
};

const spill: ContractSuite = {
  capability: "import",
  name: "spill import",
  define() {
    test("sealed segments import oldest first, then the hook's open spill file, then P", () => {
      touch();
      const p = STREAMS.usage_events.legacyPath(null);
      const dir = spillDirOf(p);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "20261026T000000000Z-1-0.jsonl"), '{"s":1}\n');
      writeFileSync(join(dir, "20261026T000001000Z-1-1.jsonl"), '{"s":2}\n');
      writeFileSync(join(dir, "current.jsonl"), '{"s":3}\n');
      seedRaw(p, '{"s":4}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ s: 1 }, { s: 2 }, { s: 3 }, { s: 4 }]);
      expect(readdirSync(dir).filter((n) => n.endsWith(".jsonl") || n.endsWith(".importing"))).toEqual([]);
      const rows = probe().importRows("usage_events");
      expect(rows.map((r) => basename(r.original_path))).toEqual(["20261026T000000000Z-1-0.jsonl", "20261026T000001000Z-1-1.jsonl", "current.jsonl", basename(p)]);
      expect(rows.every((r) => r.state === "verified" && r.backup_path !== null && existsSync(r.backup_path))).toBe(true);
      // Backups sit next to P, never inside the spill dir.
      expect(rows.every((r) => dirname(r.backup_path!) === dirname(p))).toBe(true);
    });

    test("full D5 order: P's leftover claim, the spill dir's claims, a segment, the open file, then P", () => {
      touch();
      const p = STREAMS.hook_runs.legacyPath(null);
      const dir = spillDirOf(p);
      mkdirSync(dir, { recursive: true });
      seedRaw(claimOf(p), '{"o":1}\n');
      writeFileSync(join(dir, "20261026T000000000Z-1-0.jsonl.importing"), '{"o":2}\n');
      writeFileSync(join(dir, "current.jsonl.importing"), '{"o":3}\n');
      writeFileSync(join(dir, "20261026T000002000Z-1-1.jsonl"), '{"o":4}\n');
      writeFileSync(join(dir, "current.jsonl"), '{"o":5}\n');
      seedRaw(p, '{"o":6}\n');
      expect(readRecords("hook_runs", "strict").records).toEqual([1, 2, 3, 4, 5, 6].map((o) => ({ o })));
      expect(probe().importRows("hook_runs").map((r) => r.state)).toEqual(Array(6).fill("verified"));
    });

    test("a hook appending to the open file after its claim: the line imports on the next read, once", () => {
      touch();
      const p = STREAMS.usage_events.legacyPath(null);
      const open = join(spillDirOf(p), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      let appended = false;
      setImportIoForTest({
        stat: (path) => statSync(path),
        readFile: (path) => {
          if (path === claimOf(open) && !appended) {
            appended = true;
            // A hook that opened the file before the claim rename writes after it.
            appendFileSync(path, '{"h":2}\n');
          }
          return readFileSync(path);
        },
        rename: (from, to) => renameSync(from, to),
      });
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
      setImportIoForTest(null);
      appendFileSync(open, '{"h":3}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }, { h: 3 }]);
      expect(readRecords("usage_events", "strict").records).toHaveLength(3);
    });

    // A hook's appendFileSync opens the open spill file, then writes: a
    // writer that opened it before the claim rename writes into the claimed
    // inode, which the finalize renames to the backup. None of its bytes
    // may stay there unimported.
    const lateWriter = (when: "before rename" | "after rename"): void => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      let wrote = false;
      setImportIoForTest({
        stat: (path) => statSync(path),
        readFile: (path) => readFileSync(path),
        rename: (from, to) => {
          const toBackup = from === claimOf(open) && to.includes(".imported-");
          if (toBackup && !wrote && when === "before rename") {
            wrote = true;
            appendFileSync(from, '{"h":2}\n');
          }
          renameSync(from, to);
          if (toBackup && !wrote && when === "after rename") {
            wrote = true;
            appendFileSync(to, '{"h":2}\n');
          }
        },
      });
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
      expect(wrote).toBe(true);
      setImportIoForTest(null);
      const [row] = probe().importRows("usage_events");
      expect(row).toMatchObject({ state: "verified", lines_imported: 2 });
      expect(row!.size).toBe(statSync(row!.backup_path!).size);
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
    };

    test("a spill append landing between the final claim stat and the backup rename is imported", () => lateWriter("before rename"));

    test("a spill append landing in the backup right after the rename, before the commit, is imported", () => lateWriter("after rename"));

    test("a spill append landing in a backup after the import committed is imported by the next pass, once", () => {
      touch();
      const p = STREAMS.usage_events.legacyPath(null);
      const open = join(spillDirOf(p), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }]);
      const [row] = probe().importRows("usage_events");
      // The stalled writer finally writes, into the inode that is now the backup.
      appendFileSync(row!.backup_path!, '{"h":2}\n');
      // The next hook write makes the stream pending again.
      seedRaw(open, '{"h":3}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }, { h: 3 }]);
      expect(readRecords("usage_events", "strict").records).toHaveLength(3);
      const rows = probe().importRows("usage_events");
      expect(rows.map((r) => [r.state, r.lines_imported])).toEqual([["verified", 2], ["verified", 1]]);
      expect(rows.every((r) => r.size === statSync(r.backup_path!).size)).toBe(true);
      expect(stateStatus().imports.every((i) => i.backupCheck === "ok")).toBe(true);
    });

    test("an explicit importAll imports a backup's late tail with nothing pending", () => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }]);
      const [row] = probe().importRows("usage_events");
      appendFileSync(row!.backup_path!, '{"h":2}\n');
      const result = importAll();
      expect(result.failures).toEqual([]);
      expect(result.outcomes.map((o) => `${o.store}:${o.imported}:${o.backupPath}`)).toEqual([`usage_events:1:${row!.backup_path}`]);
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
      expect(importAll()).toEqual({ outcomes: [], failures: [] });
    });

    test("the first access of a new process imports a backup's late tail with nothing pending", () => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }]);
      const [row] = probe().importRows("usage_events");
      appendFileSync(row!.backup_path!, '{"h":2}\n');
      closeState();
      // Any operation on any store is the first access.
      expect(readRecords("human", "strict").records).toEqual([]);
      expect(probe().rowCount("usage_events")).toBe(2);
    });

    test("a crash right after the backup rename, with a tail in the backup: an explicit importAll recovers it", () => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      const crashed = child(`setImportIoForTest({ stat: statSync, readFile: readFileSync, rename: (from, to) => {
          if (from.endsWith("current.jsonl.importing") && to.includes(".imported-")) {
            writeFileSync(from, '{"h":2}\\n', { flag: "a" });
            renameSync(from, to);
            process.exit(17);
          }
          renameSync(from, to);
        }});
        readRecords("usage_events", "strict");`);
      expect([crashed.exit, crashed.error]).toEqual([17, ""]);
      expect(existsSync(claimOf(open))).toBe(false);
      const result = importAll();
      expect(result.failures).toEqual([]);
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
    });

    test("a steady writer on a pre-opened descriptor: each locked pass reads the backup at most once, and later passes import every record once", () => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"w":0}\n');
      // Opened before any claim: every write lands in the inode the import renames to its backup.
      const fd = openSync(open, "a");
      const total = 20;
      let written = 1;
      const write = (): void => {
        if (written >= total) return;
        writeSync(fd, `{"w":${written}}\n`);
        written += 1;
      };
      let reads = 0;
      setImportIoForTest({
        stat: (path) => {
          if (path.includes(".imported-")) write();
          return statSync(path);
        },
        readFile: (path) => {
          if (path.includes(".imported-")) {
            reads += 1;
            write();
          }
          return readFileSync(path);
        },
        rename: (from, to) => renameSync(from, to),
      });
      const perPass: number[] = [];
      try {
        readRecords("usage_events", "strict");
        perPass.push(reads);
        // The writer keeps writing on every look at its file; explicit passes take the rest.
        for (let pass = 0; pass < 3 * total; pass++) {
          reads = 0;
          const result = importAll();
          perPass.push(reads);
          if (written >= total && result.outcomes.length === 0) break;
        }
      } finally {
        setImportIoForTest(null);
        closeSync(fd);
      }
      expect(written).toBe(total);
      // The bound on work under the lock: one restat and at most one tail read per pass.
      expect(Math.max(...perPass)).toBeLessThanOrEqual(1);
      expect(readRecords("usage_events", "strict").records).toEqual(Array.from({ length: total }, (_, w) => ({ w })));
    });

    test("a backup recheck that fails reports nothing it rolled back", () => {
      touch();
      const open = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "current.jsonl");
      seedRaw(open, '{"h":1}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }]);
      seedRaw(open, '{"h":2}\n');
      expect(readRecords("usage_events", "strict").records).toEqual([{ h: 1 }, { h: 2 }]);
      const [older, newer] = probe().importRows("usage_events");
      // Both backups grow; the older one's ledger update will fail, after the newer one's tail went in.
      appendFileSync(older!.backup_path!, '{"h":3}\n');
      appendFileSync(newer!.backup_path!, '{"h":4}\n');
      probe().failImportUpdate(older!.id);
      seedRaw(open, '{"h":5}\n');
      const result = importAll();
      expect(result.outcomes).toEqual([]);
      expect(result.failures.map((f) => f.store)).toEqual(["usage_events"]);
      expect(probe().rowCount("usage_events")).toBe(2);
    });

    test("a per-world spill imports under its world and only that world", () => {
      touch();
      const p = STREAMS.payload_samples.legacyPath("alpha");
      seedRaw(join(spillDirOf(p), "current.jsonl"), '{"tool":"Bash"}\nnot json\n');
      expect(readRecords("payload_samples", "counted", "alpha")).toEqual({ records: [{ tool: "Bash" }], quarantined: 1 });
      expect(readRecords("payload_samples", "counted", "beta")).toEqual({ records: [], quarantined: 0 });
      expect(probe().quarantineRows().map((q) => [q.store, q.world, q.line_no, q.reason])).toEqual([["payload_samples", "alpha", 2, "not JSON"]]);
    });
  },
};

/** Run our own import of a one-line critic file, and right after its first
 * COMMIT (rows in, backup rename not yet done) let a second process act. */
function interleave(newClaim: boolean): { backup: string; original: string; next: string } {
  touch();
  const path = critic();
  const claim = claimOf(path);
  const original = '{"n":1}\n';
  const next = '{"n":2}\n';
  seedRaw(path, original);
  let triggered = false;
  const undo = probe().onCommit(() => {
    if (triggered || !existsSync(claim) || probe().rowCount("critic") !== 1) return;
    triggered = true;
    const script = newClaim
      ? `console.log(JSON.stringify(readRecords("critic", "strict").records)); const path = paths.criticFeedbackFile();
         writeFileSync(path, ${JSON.stringify(next)});
         setImportIoForTest({ stat: statSync, readFile: readFileSync, rename: (from, to) => {
           renameSync(from, to); if (from === path) process.exit(17);
         }});
         readRecords("critic", "strict");`
      : `console.log(JSON.stringify(readRecords("critic", "strict").records));`;
    const response = child(script);
    expect(response.error).toBe("");
    expect(response.output).toContain(`CONTROL ${process.env["SIL_STATE_DIR"]}\n`);
    expect(response.output).toContain('[{"n":1}]');
    expect(response.exit).toBe(newClaim ? 17 : 0);
  });
  let error: unknown = null;
  try {
    readRecords("critic", "strict");
  } catch (e) {
    error = e;
  } finally {
    undo();
  }
  expect(triggered).toBe(true);
  expect(error).toBeNull();
  const verified = probe().importRows("critic").filter((r) => r.state === "verified");
  return { backup: verified[0]!.backup_path!, original, next };
}

const finalizeRace: ContractSuite = {
  capability: "status",
  name: "finalize race",
  define() {
    test("another importer finalizes our claim before we resume, without a failed row", () => {
      const { backup, original } = interleave(false);
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }]);
      expect(readFileSync(backup, "utf8")).toBe(original);
      expect(stateStatus().imports.filter((row) => row.state === "failed")).toEqual([]);
      expect(stateStatus().imports.find((row) => row.backupPath === backup)?.backupCheck).toBe("ok");
    });

    test("a new claim at the same path and size cannot replace the first backup", () => {
      const { backup, original, next } = interleave(true);
      expect(readFileSync(backup, "utf8")).toBe(original);
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }, { n: 2 }]);
      const verified = stateStatus().imports.filter((row) => row.state === "verified" && row.store === "critic");
      expect(verified).toHaveLength(2);
      expect(verified.map((row) => readFileSync(row.backupPath!, "utf8"))).toEqual([original, next]);
      expect(verified.map((row) => row.backupCheck)).toEqual(["ok", "ok"]);
      expect(stateStatus().imports.filter((row) => row.state === "failed")).toEqual([]);
    });
  },
};

const statusSuite: ContractSuite = {
  capability: "status",
  name: "status, export and migrate",
  define() {
    test("a failed import is listed until the same file imports, then only the verified row with an ok backup", () => {
      touch();
      const claim = claimOf(critic());
      seedRaw(claim, '{"n":1}\n');
      chmodSync(claim, 0o000);
      try {
        caught(() => readRecords("critic", "strict"));
        expect(stateStatus().imports.map((i) => [i.store, i.state, i.failure])).toEqual([["critic", "failed", "EACCES"]]);
      } finally {
        chmodSync(claim, 0o644);
      }
      expect(readRecords("critic", "strict").records).toEqual([{ n: 1 }]);
      const imports = stateStatus().imports;
      expect(imports.map((i) => [i.store, i.state, i.lines, i.backupCheck])).toEqual([["critic", "verified", 1, "ok"]]);
    });

    test("status counts streams, payload worlds and documents, and shows a waiting spill segment as pending", () => {
      appendRecord("critic", { a: 1 });
      appendRecord("payload_samples", { tool: "Bash" }, "alpha");
      saveDoc("worker_status", null, { state: "idle" });
      replaceAliases("alpha", { a: "b", c: "d" });
      const segment = join(spillDirOf(STREAMS.usage_events.legacyPath(null)), "20261026T000000000Z-1-0.jsonl");
      seedRaw(segment, '{"e":1}\n');
      const s = stateStatus();
      expect(s.streams.critic).toEqual({ rows: 1, quarantined: 0, pending: false });
      expect(s.streams.usage_events).toEqual({ rows: 0, quarantined: 0, pending: true });
      expect(s.worldStreams).toEqual([{ store: "payload_samples", world: "alpha", rows: 1, quarantined: 0, pending: false }]);
      expect(s.docs).toContainEqual({ store: "worker_status", world: null, rows: 1, quarantined: 0, pending: false });
      expect(s.docs).toContainEqual({ store: "aliases", world: "alpha", rows: 2, quarantined: 0, pending: false });
      expect(s.suspended).toBeNull();
      expect(typeof s.schemaVersion).toBe("number");
      // The next read imports it.
      expect(readRecords("usage_events", "strict").records).toEqual([{ e: 1 }]);
      expect(stateStatus().streams.usage_events).toEqual({ rows: 1, quarantined: 0, pending: false });
    });

    test("export writes every store back and suspends imports; migrate resumes them and imports nothing twice", () => {
      appendRecord("critic", { a: 1 });
      appendRecord("critic", { a: 2 });
      saveDoc("queue_cleared", null, { default: "2026-10-25T00:00:00Z" });
      replaceAliases("alpha", { zeta: "z", beta: "b" });
      const exported = exportLegacy(false);
      expect(exported.failures).toEqual([]);
      expect(exported.refused).toEqual([]);
      expect(exported.written.sort()).toEqual([critic(), paths.queueClearedFile(), paths.aliasesFile("alpha")].sort());
      expect(readFileSync(critic(), "utf8")).toBe('{"a":1}\n{"a":2}\n');
      expect(readFileSync(paths.aliasesFile("alpha"), "utf8")).toBe(`${JSON.stringify({ beta: "b", zeta: "z" }, null, 2)}\n`);
      const exportRows = probe().importRows().filter((r) => r.origin === "export");
      expect(exportRows.map((r) => [r.store, r.world, r.backup_path]).sort()).toEqual(
        [["aliases", "alpha", null], ["critic", null, null], ["queue_cleared", null, null]].sort(),
      );
      const suspended = stateStatus().suspended;
      expect(typeof suspended).toBe("string");
      // While suspended the exported files stay put.
      expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }, { a: 2 }]);
      expect(existsSync(critic())).toBe(true);
      // A second export without force refuses the recorded file.
      expect(exportLegacy(false).refused.map((r) => r.path)).toContain(critic());

      const migrated = migrateLegacy();
      expect(migrated.resumed).toBe(suspended);
      expect(migrated.failures).toEqual([]);
      expect(migrated.outcomes.map((o) => `${o.store}:${o.imported}`).sort()).toEqual(["aliases:0", "critic:0", "queue_cleared:0"]);
      expect(existsSync(critic())).toBe(false);
      expect(readRecords("critic", "strict").records).toEqual([{ a: 1 }, { a: 2 }]);
      expect(probe().rowCount("critic")).toBe(2);
      expect(stateStatus().suspended).toBeNull();
      expect(stateStatus().imports.filter((i) => i.state === "verified").every((i) => i.backupCheck === "ok")).toBe(true);
    });

    test("export refuses a quarantined stream and still writes the others", () => {
      appendRecord("human", { h: 1 });
      seedRaw(critic(), '{"n":1}\nbad\n');
      expect(readRecords("critic", "counted").quarantined).toBe(1);
      const exported = exportLegacy(false);
      expect(exported.written).toEqual([STREAMS.human.legacyPath(null)]);
      expect(exported.failures).toEqual([{ store: "critic", world: null, message: "the critic feedback log has 1 quarantined line; see sil state quarantine" }]);
    });
  },
};

export const IMPORT_SUITES: readonly ContractSuite[] = [protocol, spill, finalizeRace, statusSuite];
