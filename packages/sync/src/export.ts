// Export of this machine's evidence into its own dir on sil-data. The branch
// is the progress record: the floor per stream is the last row of the newest
// committed batch, so a crash before commit rewrites the same batch.

import { copyFileSync, type Dirent, lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fsx, paths, type World } from "@sil/core";
import { git } from "@sil/curriculum";
import { readRowsAfter } from "@sil/statedb";
import { SYNC_STREAMS } from "@sil/store";
import { readSyncState, writeSyncState } from "./state.ts";
import { commitPath, ensureDataTree, recorded, refreshClaim, selfId, SyncError } from "./tree.ts";

const PAGE = 1000;
const SEQ_WIDTH = 8;
const BATCH_RE = /^(\d{8,})\.jsonl$/;

export interface ExportOptions {
  /** Runs after the batches and copies are written, before the commit. Tests use it to simulate a crash. */
  afterWrite?: () => void;
}

export interface ExportResult {
  reflections: number;
  rows: Record<string, number>;
}

/** The next batch seq and the row floor of one stream, from HEAD. */
function committedProgress(dir: string, self: string, stream: string): { seq: number; floor: number } {
  const prefix = `machines/${self}/events/${stream}/`;
  let newest: { seq: number; path: string } | null = null;
  for (const path of git.git(dir, ["ls-tree", "-r", "--name-only", "HEAD", "--", prefix]).split("\n").filter(Boolean)) {
    const m = BATCH_RE.exec(path.slice(prefix.length));
    if (!m) throw new SyncError(`unexpected file ${path} in the own batches on sil-data`);
    const seq = Number(m[1]);
    if (newest === null || seq > newest.seq) newest = { seq, path };
  }
  if (newest === null) return { seq: 1, floor: 0 };
  const lines = git.git(dir, ["show", `HEAD:${newest.path}`]).split("\n").filter((l) => l.trim() !== "");
  let src: unknown;
  try {
    src = (JSON.parse(lines[lines.length - 1] ?? "") as Record<string, unknown>)["_src"];
  } catch {
    src = null;
  }
  const s = src as { machine?: unknown; row?: unknown } | null;
  if (s === null || typeof s !== "object" || s.machine !== self || !Number.isSafeInteger(s.row)) {
    throw new SyncError(`the last line of ${newest.path} on sil-data has no _src of machine ${JSON.stringify(self)}`);
  }
  return { seq: newest.seq + 1, floor: s.row as number };
}

/** Copy reflection files not yet in the own dir. Symlinks and non-files are skipped. */
function copyReflections(world: string, dest: string): number {
  let entries: Dirent[];
  try {
    entries = readdirSync(paths.reflectionsDir(world), { withFileTypes: true });
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return 0;
    throw err;
  }
  mkdirSync(dest, { recursive: true });
  let copied = 0;
  for (const e of entries) {
    if (!e.isFile() || e.name.startsWith(".") || !e.name.endsWith(".md")) continue;
    const to = join(dest, e.name);
    try {
      lstatSync(to);
      continue;
    } catch (err) {
      if (fsx.errnoCode(err) !== "ENOENT") throw err;
    }
    copyFileSync(join(paths.reflectionsDir(world), e.name), to);
    copied += 1;
  }
  return copied;
}

/** Write this world's new rows of every synced stream as one batch each, copy
 * missing reflections, refresh MACHINE.json, and commit once on sil-data. */
export function exportNew(world: World, opts: ExportOptions = {}): ExportResult {
  return recorded(world.name, () => {
    const dir = ensureDataTree(world);
    const self = selfId(world);
    const prev = readSyncState(world.name);
    const exported = { ...prev.exported };
    const worldless = { ...prev.worldless };
    const scanned = { ...prev.worldless_scanned };
    const rows: Record<string, number> = {};

    // Leftovers of a run that died before its commit are rewritten below, never added beside it.
    const events = `machines/${self}/events`;
    git.git(dir, ["reset", "-q", "--", events]);
    git.git(dir, ["clean", "-fdqx", "--", events]);

    for (const stream of SYNC_STREAMS) {
      const { seq, floor } = committedProgress(dir, self, stream);
      const counted = scanned[stream] ?? 0;
      const lines: string[] = [];
      let last = floor;
      let after = floor;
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
          if (rec["world"] !== world.name) continue;
          lines.push(JSON.stringify({ ...rec, _src: { machine: self, row: row.id } }));
          last = row.id;
        }
      }
      worldless[stream] = (worldless[stream] ?? 0) + newWorldless;
      scanned[stream] = Math.max(counted, after);
      rows[stream] = lines.length;
      exported[stream] = last;
      if (lines.length === 0) continue;
      const file = join(dir, events, stream, `${String(seq).padStart(SEQ_WIDTH, "0")}.jsonl`);
      mkdirSync(join(dir, events, stream), { recursive: true });
      writeFileSync(file, `${lines.join("\n")}\n`);
    }

    const reflections = copyReflections(world.name, join(dir, "machines", self, "reflections"));
    refreshClaim(world, dir, self);
    opts.afterWrite?.();
    commitPath(world.name, dir, `machines/${self}`, `chore(sync): export from ${self}`);
    writeSyncState(world.name, {
      ...readSyncState(world.name),
      last_export: new Date().toISOString(),
      exported,
      worldless,
      worldless_scanned: scanned,
    });
    return { reflections, rows };
  });
}
