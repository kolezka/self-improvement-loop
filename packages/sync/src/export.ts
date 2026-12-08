// Export of this machine's evidence into its own dir on sil-data. The branch
// is the progress record: the floor per stream is the last row of the newest
// committed batch, so a crash before commit rewrites the same batch.

import { type Dirent, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fsx, paths, type World } from "@sil/core";
import { countQuarantined, readRowsAfter } from "@sil/statedb";
import { readReflectionStrict, splitFrontMatter, SYNC_STREAMS } from "@sil/store";
import { readSyncState, writeSyncState } from "./state.ts";
import { catBlobs, g } from "./run.ts";
import { atomicPut, commitStaged, ensureDataTree, recorded, refreshClaim, selfId, stagePaths, SyncError, tempFile } from "./tree.ts";

const PAGE = 1000;
const SEQ_WIDTH = 8;
const BATCH_RE = /^(\d{8})\.jsonl$/;

export type ExportPoint = "written" | "staged" | "committed";

export interface ExportOptions {
  /** Called at each point of the run; a throw there is a crash at that point. For tests. */
  interrupt?: (point: ExportPoint) => void;
}

export interface ExportResult {
  reflections: number;
  /** Local reflection files not copied: another world's, or not a valid reflection. */
  reflections_skipped: number;
  rows: Record<string, number>;
}

/** The next batch seq and the row floor of one stream, from the committed
 * batches as blobs (never the checkout, which filters and links can change).
 * Each must be a plain 100644 blob named with 8 digits, seqs must run 1..n
 * and row ids must strictly increase across them; any other history throws
 * SyncError rather than skip or repeat rows. */
function committedProgress(dir: string, self: string, stream: string): { seq: number; floor: number } {
  const prefix = `machines/${self}/events/${stream}/`;
  const batches: { seq: number; path: string; id: string }[] = [];
  for (const entry of g(dir, ["ls-tree", "-r", "-z", "HEAD", "--", prefix]).split("\0").filter(Boolean)) {
    const tab = entry.indexOf("\t");
    const [mode, type, id] = entry.slice(0, tab).split(" ");
    const path = entry.slice(tab + 1);
    const m = BATCH_RE.exec(path.slice(prefix.length));
    if (!m) throw new SyncError(`unexpected file ${path} in the own batches on sil-data`);
    if (mode !== "100644" || type !== "blob" || !id) throw new SyncError(`${path} on sil-data is a ${type} with mode ${mode}, not a plain file`);
    batches.push({ seq: Number(m[1]), path, id });
  }
  batches.sort((a, b) => a.seq - b.seq);
  const blobs = catBlobs(dir, batches.map((b) => b.id));
  let floor = 0;
  for (const [i, b] of batches.entries()) {
    if (b.seq !== i + 1) throw new SyncError(`${b.path} on sil-data breaks the batch sequence (expected seq ${i + 1})`);
    const lines = blobs[i]!.toString("utf8").split("\n").filter((l) => l.trim() !== "");
    if (lines.length === 0) throw new SyncError(`${b.path} on sil-data is empty`);
    for (const line of lines) {
      let src: unknown;
      try {
        src = (JSON.parse(line) as Record<string, unknown>)["_src"];
      } catch {
        src = null;
      }
      const s = src as { machine?: unknown; row?: unknown } | null;
      if (s === null || typeof s !== "object" || s.machine !== self || !Number.isSafeInteger(s.row)) {
        throw new SyncError(`${b.path} on sil-data has a line without a _src of machine ${JSON.stringify(self)}`);
      }
      if ((s.row as number) <= floor) throw new SyncError(`${b.path} on sil-data has row ${s.row as number} after row ${floor}; rows must increase`);
      floor = s.row as number;
    }
  }
  return { seq: batches.length + 1, floor };
}

/** Whether `bytes` (also at `tmp`) are a valid reflection declaring
 * `world`. The declared world is read first; any parse failure means no. */
function isWorldReflection(tmp: string, bytes: Buffer, world: string, label: string): boolean {
  try {
    if (splitFrontMatter(bytes.toString("utf8"))[0]["world"] !== world) return false;
    return readReflectionStrict(tmp, world, label) !== null;
  } catch (err) {
    if (err instanceof Error) return false;
    throw err;
  }
}

/** Whether HEAD of the data tree holds `rel` as a regular blob (executable or not) that is a valid
 * reflection of `world`. The blob is judged, never its checkout, which
 * line-ending conversion or a stray edit can change. */
function committedCopyIsValid(dir: string, world: string, rel: string, label: string): boolean {
  for (const entry of g(dir, ["ls-tree", "-z", "HEAD", "--", rel]).split("\0").filter(Boolean)) {
    const tab = entry.indexOf("\t");
    const [mode, type, id] = entry.slice(0, tab).split(" ");
    if (entry.slice(tab + 1) !== rel || (mode !== "100644" && mode !== "100755") || type !== "blob" || !id) continue;
    const blob = catBlobs(dir, [id])[0]!;
    const tmp = tempFile(world, blob);
    try {
      return isWorldReflection(tmp, blob, world, label);
    } finally {
      unlinkSync(tmp);
    }
  }
  return false;
}

/** Copy this world's valid reflection files whose copy is missing or differs.
 * Symlinks and non-files are ignored; other worlds' and invalid files are
 * never copied, and a copy of one already in the tree is removed. */
function copyReflections(world: string, dir: string, self: string): { copied: number; skipped: number } {
  const destRel = `machines/${self}/reflections`;
  const dest = join(dir, destRel);
  const src = paths.reflectionsDir(world);
  try {
    if (!lstatSync(src).isDirectory()) throw new SyncError(`${src} is a symlink or not a directory; reflections are not exported through it`);
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return { copied: 0, skipped: 0 };
    throw err;
  }
  const entries: Dirent[] = readdirSync(src, { withFileTypes: true });
  let copied = 0;
  let skipped = 0;
  for (const e of entries) {
    if (!e.isFile() || e.name.startsWith(".") || !e.name.endsWith(".md")) continue;
    const bytes = readFileSync(join(src, e.name));
    const to = join(dest, e.name);
    let present: Buffer | null = null;
    try {
      if (!lstatSync(to).isFile()) throw new SyncError(`${to} is not a regular file`);
      present = readFileSync(to);
    } catch (err) {
      if (fsx.errnoCode(err) !== "ENOENT") throw err;
    }
    // Validated before the equality check, as the exact bytes that land in the tree.
    const tmp = tempFile(world, bytes);
    if (!isWorldReflection(tmp, bytes, world, e.name)) {
      unlinkSync(tmp);
      const rel = `${destRel}/${e.name}`;
      if (committedCopyIsValid(dir, world, rel, e.name)) {
        // A valid committed copy stays, and its checkout goes back to those bytes.
        g(dir, ["--literal-pathspecs", "checkout", "-q", "HEAD", "--", rel]);
      } else if (present !== null && (present.equals(bytes) || !isWorldReflection(to, present, world, e.name))) {
        // An uncommitted copy goes only when it is this same invalid file or invalid itself.
        unlinkSync(to);
      }
      skipped += 1;
      continue;
    }
    if (present !== null && present.equals(bytes)) {
      unlinkSync(tmp);
      continue;
    }
    mkdirSync(dest, { recursive: true });
    renameSync(tmp, to);
    copied += 1;
  }
  return { copied, skipped };
}

/** Write this world's new rows of every synced stream as one batch each, copy
 * missing reflections, refresh MACHINE.json, and commit once on sil-data. */
export function exportNew(world: World, opts: ExportOptions = {}): ExportResult {
  return recorded(world.name, "export", () => {
    const dir = ensureDataTree(world);
    const self = selfId(world);
    const prev = readSyncState(world.name);
    const exported = { ...prev.exported };
    const worldless = { ...prev.worldless };
    const scanned = { ...prev.worldless_scanned };
    const quarantined = { ...prev.quarantined };
    const rows: Record<string, number> = {};

    // Leftovers of a run that died before its commit are rewritten below,
    // never added beside it; committed batches are read as committed.
    const events = `machines/${self}/events`;
    g(dir, ["reset", "-q", "--", events]);
    g(dir, ["clean", "-fdqx", "--", events]);
    const changed = g(dir, ["diff", "--name-only", "HEAD", "--", events]).split("\n").filter(Boolean);
    if (changed.length > 0) g(dir, ["checkout", "-q", "HEAD", "--", ...changed]);

    for (const stream of SYNC_STREAMS) {
      const { seq, floor } = committedProgress(dir, self, stream);
      // Its own cursor: a crash after the commit leaves it behind the floor,
      // and the rows between are counted on the next run.
      const counted = scanned[stream] ?? 0;
      const lines: string[] = [];
      let last = floor;
      let after = Math.min(floor, counted);
      let newWorldless = 0;
      for (;;) {
        const page = readRowsAfter(stream, after, PAGE);
        if (page.length === 0) break;
        for (const row of page) {
          after = row.id;
          const rec = JSON.parse(row.body) as Record<string, unknown>;
          if (typeof rec["world"] !== "string") {
            if (row.id > counted) newWorldless += 1;
            continue;
          }
          if (row.id <= floor || rec["world"] !== world.name) continue;
          lines.push(JSON.stringify({ ...rec, _src: { machine: self, row: row.id } }));
          last = row.id;
        }
      }
      worldless[stream] = (worldless[stream] ?? 0) + newWorldless;
      scanned[stream] = Math.max(counted, after);
      quarantined[stream] = countQuarantined(stream);
      rows[stream] = lines.length;
      exported[stream] = last;
      if (lines.length === 0) continue;
      atomicPut(world.name, join(dir, events, stream, `${String(seq).padStart(SEQ_WIDTH, "0")}.jsonl`), `${lines.join("\n")}\n`);
    }

    const refl = copyReflections(world.name, dir, self);
    refreshClaim(world, dir, self);
    opts.interrupt?.("written");
    const own = [`machines/${self}`];
    const staged = stagePaths(dir, own);
    opts.interrupt?.("staged");
    if (staged) commitStaged(world.name, dir, own, `chore(sync): export from ${self}`);
    opts.interrupt?.("committed");
    const s = readSyncState(world.name);
    writeSyncState(world.name, {
      ...s,
      last_export: new Date().toISOString(),
      exported,
      worldless,
      worldless_scanned: scanned,
      quarantined,
      errors: { ...s.errors, export: null },
    });
    return { reflections: refl.copied, reflections_skipped: refl.skipped, rows };
  });
}
