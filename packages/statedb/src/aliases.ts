// Alias maps in the aliases table, one row per pair and world. replaceAliases
// is the single place an alias write checks the one-hop rule.

import type { Database } from "bun:sqlite";
import { assertOneHop, isSlug, StateWriteError, ValidationError } from "@sil/core";
import { type DocMode, readStore, storeRef } from "./docs.ts";
import { ensureImported, reasonOf } from "./import.ts";
import { openState } from "./open.ts";
import { STORES } from "./stores.ts";

/** A world's aliases sorted by alias; {} when it has none (or on any failure in tolerant mode). */
export function readAliases(world: string, mode: DocMode): Record<string, string> {
  const ref = storeRef("aliases", world);
  return readStore<Record<string, string>>(ref, mode, {}, (db) => readAliasesOn(db, ref.world));
}

/** What readAliases reads, on `db` inside the caller's transaction. `world` is NFC. */
export function readAliasesOn(db: Database, world: string | null): Record<string, string> {
  const rows = db.query("SELECT alias, canonical FROM aliases WHERE world = ? ORDER BY alias").all(world) as {
    alias: string;
    canonical: string;
  }[];
  // fromEntries defines own keys, so a "__proto__" row is not lost to the setter.
  return Object.fromEntries(rows.map((row) => [row.alias, row.canonical]));
}

/** Replace every alias of a world. Every key and value must be a pattern
 * name. A chain throws the core ValidationError unchanged; any other failure
 * throws StateWriteError starting with the label. */
export function replaceAliases(world: string, aliases: Record<string, string>): void {
  const ref = storeRef("aliases", world);
  const label = STORES.aliases.label(ref.world);
  try {
    const notNames = new StateWriteError(`${label} cannot be written (not a map of names)`);
    if (aliases === null || typeof aliases !== "object" || Array.isArray(aliases)) throw notNames;
    for (const [alias, canonical] of Object.entries(aliases)) {
      if (typeof canonical !== "string" || !isSlug(alias) || !isSlug(canonical)) throw notNames;
    }
    assertOneHop(aliases);
    // A legacy file still waiting at the old path is older than this write.
    ensureImported(ref);
    const db = openState();
    db.run("BEGIN IMMEDIATE");
    try {
      db.query("DELETE FROM aliases WHERE world = ?").run(ref.world);
      const insert = db.query("INSERT INTO aliases (world, alias, canonical) VALUES (?, ?, ?)");
      for (const [alias, canonical] of Object.entries(aliases)) insert.run(ref.world, alias, canonical);
      db.run("COMMIT");
    } finally {
      if (db.inTransaction) db.run("ROLLBACK");
    }
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    if (error instanceof StateWriteError && error.message.startsWith(label)) throw error;
    throw new StateWriteError(`${label} cannot be written (${reasonOf(error)})`);
  }
}
