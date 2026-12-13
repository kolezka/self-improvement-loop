// Postgres DSN handling shared by the OpenClaw session reader and the
// loop-state backend: the URL Bun.SQL gets, its TLS option, and the scrub
// that keeps a DSN and its password out of every message.

import { readFileSync } from "node:fs";

/** URL query parameters that only node-pg understands. Bun.SQL sends unknown
 * parameters to the server at startup, which refuses them, so OpenClaw's own
 * DSN (`uselibpqcompat=true`) could not connect. */
export const CLIENT_ONLY_PARAMS = ["uselibpqcompat"] as const;

/** The DSN Bun.SQL gets: the same URL without node-pg-only parameters. */
export function driverUrl(dsn: string): string {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return dsn;
  }
  let changed = false;
  for (const name of CLIENT_ONLY_PARAMS) {
    if (url.searchParams.has(name)) {
      url.searchParams.delete(name);
      changed = true;
    }
  }
  return changed ? url.toString() : dsn;
}

/** A query key as a driver reads it: percent-decoded, lower case. */
function decodedKey(raw: string): string {
  const spaced = raw.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced).toLowerCase();
  } catch {
    return spaced.toLowerCase();
  }
}

/** Every form a DSN's password can take in a message: the userinfo password
 * and each query parameter whose key decodes to `password` in any case,
 * both as written and decoded. */
function passwordsOf(dsn: string): string[] {
  const out = new Set<string>();
  const add = (value: string): void => {
    if (!value) return;
    out.add(value);
    try {
      out.add(decodeURIComponent(value));
    } catch {
      // a malformed escape: the raw form above is all there is
    }
  };
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return [];
  }
  add(url.password);
  // Drivers read the key decoded and in any case (Bun takes Password and
  // %50assword), so the match does too.
  for (const pair of url.search.replace(/^\?/, "").split("&")) {
    const eq = pair.indexOf("=");
    if (eq > 0 && decodedKey(pair.slice(0, eq)) === "password") {
      const value = pair.slice(eq + 1);
      add(value);
      add(value.replace(/\+/g, " "));
    }
  }
  // Longest first, so a password that contains another is replaced whole.
  return [...out].sort((a, b) => b.length - a.length);
}

/** Remove the DSN and every password in it from a driver message before it travels. */
export function scrubDsn(message: string, dsn: string): string {
  let out = dsn ? message.split(dsn).join("<dsn>") : message;
  for (const p of passwordsOf(dsn)) out = out.split(p).join("<redacted>");
  return out;
}

export type PgTls = false | "require" | { rejectUnauthorized: true; ca?: string };

export interface PgTlsInputs {
  /** Names the DSN's variable in a message, never its value. */
  dsnName: string;
  /** Encrypt without verifying the server certificate (libpq sslmode=require). */
  insecure: boolean;
  /** PEM file with the CA that signed the server certificate, when set. */
  caFile: string | undefined;
  /** Names the CA file's variable in a message. */
  caFileName: string;
  /** The error a caller's layer throws for a bad DSN or CA file. */
  fail(message: string): Error;
}

/** TLS for Bun.SQL. A mode in the `tls` option beats the URL's sslmode, so
 * a DSN with sslmode=require (encrypt, never verify) is verified unless the
 * caller opts out. sslmode=disable is honoured: no TLS at all. */
export function tlsOption(dsn: string, inputs: PgTlsInputs): PgTls {
  let sslmode: string | null = null;
  try {
    sslmode = new URL(dsn).searchParams.get("sslmode");
  } catch {
    throw inputs.fail(`${inputs.dsnName} is not a postgres:// URL`);
  }
  if (inputs.insecure) return "require";
  const caFile = inputs.caFile?.trim();
  if (caFile) {
    let ca: string;
    try {
      ca = readFileSync(caFile, "utf8");
    } catch (err) {
      throw inputs.fail(`${inputs.caFileName}: cannot read ${caFile}: ${(err as Error).message}`);
    }
    return { rejectUnauthorized: true, ca };
  }
  if (sslmode === "disable") return false;
  return { rejectUnauthorized: true };
}
