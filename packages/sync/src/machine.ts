// This machine's identity in sil-data: a random key made once and kept in the
// state dir. The hostname is not one: two machines can share it, and macOS
// renames a host to `<name>-2.local` on a clash.

import { randomBytes } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname } from "node:path";
import { fsx, paths } from "@sil/core";
import { SyncError } from "./run.ts";

export const MACHINE_KEY_RE = /^[0-9a-f]{32}$/;

function readKey(file: string): string | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    if (fsx.errnoCode(err) === "ENOENT") return null;
    throw new SyncError(`the machine key ${file} cannot be read (${fsx.errnoCode(err) || (err as Error).message})`);
  }
  const key = text.trim();
  if (!MACHINE_KEY_RE.test(key)) {
    throw new SyncError(
      `the machine key ${file} is not 32 hex digits; restore it from a backup, or delete it and enable sync again with a new --machine-id`,
    );
  }
  return key;
}

/** This machine's key, created on first use. A key that exists but does not
 * read as one throws: a new one would no longer match this machine's claim. */
export function machineKey(): string {
  const file = paths.machineKeyFile();
  const existing = readKey(file);
  if (existing !== null) return existing;
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, `${randomBytes(16).toString("hex")}\n`, { mode: 0o600 });
  try {
    // A link never replaces: of two first uses at once, one key wins and both read it.
    linkSync(tmp, file);
  } catch (err) {
    if (fsx.errnoCode(err) !== "EEXIST") throw err;
  } finally {
    rmSync(tmp, { force: true });
  }
  const key = readKey(file);
  if (key === null) throw new SyncError(`the machine key ${file} vanished right after it was written`);
  return key;
}

let hostProbe: (() => string) | null = null;

/** For tests: answer in place of os.hostname(). Null restores it. */
export function setHostnameProbe(fn: (() => string) | null): void {
  hostProbe = fn;
}

export function currentHostname(): string {
  return hostProbe !== null ? hostProbe() : hostname();
}
