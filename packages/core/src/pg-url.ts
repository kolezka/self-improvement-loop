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

/** WHATWG percent-decoding, as URLSearchParams and Bun do it: escapes to
 * bytes, then UTF-8 with U+FFFD for invalid sequences. Never throws, where
 * decodeURIComponent throws on %FF or a lone %. */
function lenientDecode(raw: string): string {
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (let i = 0; i < raw.length; ) {
    const hex = raw.slice(i + 1, i + 3);
    if (raw[i] === "%" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 3;
      continue;
    }
    const cp = raw.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    bytes.push(...encoder.encode(ch));
    i += ch.length;
  }
  return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
}

/** Every decoding of `raw` a driver might use. */
function decodings(raw: string): string[] {
  const out = [raw, lenientDecode(raw)];
  try {
    out.push(decodeURIComponent(raw));
  } catch {
    // invalid escapes: the lenient form above is what a WHATWG parser sends
  }
  return out;
}

/** A query key as a driver reads it: decoded, lower case. */
const decodedKey = (raw: string): string => lenientDecode(raw.replace(/\+/g, " ")).toLowerCase();

/** Every form a DSN's password can take in a message: the userinfo password
 * and each query parameter whose key decodes to `password` in any case, each
 * as written, WHATWG-decoded and decodeURIComponent-decoded. */
function passwordsOf(dsn: string): string[] {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return [];
  }
  const out = new Set<string>(decodings(url.password));
  for (const pair of url.search.replace(/^\?/, "").split("&")) {
    const eq = pair.indexOf("=");
    if (eq > 0 && decodedKey(pair.slice(0, eq)) === "password") {
      const value = pair.slice(eq + 1);
      for (const form of [...decodings(value), ...decodings(value.replace(/\+/g, " "))]) out.add(form);
    }
  }
  // What URLSearchParams itself hands a driver, for every key that decodes to password.
  for (const [key, value] of url.searchParams) if (key.toLowerCase() === "password") out.add(value);
  out.delete("");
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
