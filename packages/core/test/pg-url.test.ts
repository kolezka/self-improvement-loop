// DSN scrubbing shared by the OpenClaw reader and the loop-state backend.

import { describe, expect, test } from "bun:test";
import { scrubDsn } from "../src/pg-url.ts";

describe("scrubDsn", () => {
  test("redacts the userinfo password, raw and decoded", () => {
    const dsn = "postgres://u:p%3Fw0rd@h:5432/db";
    expect(scrubDsn("auth p?w0rd and p%3Fw0rd failed", dsn)).toBe("auth <redacted> and <redacted> failed");
  });

  test("redacts a password given as a query parameter, raw and decoded", () => {
    const dsn = "postgres://u@h:5432/db?sslmode=disable&password=s%3Fcr3t%21x";
    const out = scrubDsn("database s?cr3t!x, or s%3Fcr3t%21x, does not exist", dsn);
    expect(out).not.toContain("cr3t");
    expect(out).toBe("database <redacted>, or <redacted>, does not exist");
  });

  test("redacts every password parameter and the whole DSN", () => {
    const dsn = "postgresql://u@h/db?password=first1&password=second2";
    expect(scrubDsn(`${dsn} first1 second2`, dsn)).toBe("<dsn> <redacted> <redacted>");
  });

  test.each(["Password", "PASSWORD", "PaSsWoRd", "%50assword", "pass%77ord", "%70%61%73%73%77%6F%72%64"])("redacts a password whose key is spelled %s", (key) => {
    const dsn = `postgres://u@h:5432/db?sslmode=disable&${key}=s%3Fcr3t%21x`;
    const out = scrubDsn("database s?cr3t!x, or s%3Fcr3t%21x, does not exist", dsn);
    expect(out).not.toContain("cr3t");
    expect(out).toBe("database <redacted>, or <redacted>, does not exist");
  });

  // Bun decodes a query value the WHATWG way: invalid UTF-8 becomes U+FFFD,
  // where decodeURIComponent throws. Each form a driver could send is redacted.
  test.each(["%FF", "%C3%28", "%", "ab%zz", "%E2%82"])("redacts the value %s as written and as the URL parser decodes it", (encoded) => {
    const value = `k7${encoded}q9`;
    const dsn = `postgres://u@h/db?PassWord=${value}`;
    const decoded = new URL(dsn).searchParams.get("PassWord")!;
    const out = scrubDsn(`sent ${decoded} from ${value}`, dsn);
    expect(out).not.toContain(decoded);
    expect(out).not.toContain(value);
    expect(out).toBe("sent <redacted> from <redacted>");
  });

  test.each(["%FF", "%C3%28", "%"])("redacts a userinfo password %s as written and as decoded with U+FFFD", (encoded) => {
    const dsn = `postgres://u:k7${encoded}q9@h/db`;
    const raw = new URL(dsn).password;
    const decoded = new TextDecoder().decode(Buffer.from(raw.replace(/%([0-9A-Fa-f]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1"));
    const out = scrubDsn(`sent ${decoded} from ${raw}`, dsn);
    expect(out).toBe("sent <redacted> from <redacted>");
  });

  // Not a list of spellings: any byte string, percent-encoded as the query
  // password, is gone from a message carrying what the URL parser decodes.
  test("property: a random byte string as the query password never survives in its decoded form", () => {
    const keys = ["password", "Password", "%50assword", "PASSWORD"];
    const runs = 2000;
    const seen = new Set<string>();
    for (let i = 0; i < runs; i++) {
      // 6 to 16 bytes: at least 6, so a decoded value cannot be a piece of "<redacted>" itself.
      const raw = crypto.getRandomValues(new Uint8Array(17));
      const bytes = [...raw.subarray(1, 7 + (raw[0]! % 11))];
      const encoded = bytes.map((b) => `%${b.toString(16).padStart(2, "0")}`).join("");
      seen.add(encoded);
      const key = keys[i % keys.length]!;
      const dsn = `postgres://u@h/db?sslmode=disable&${key}=${encoded}`;
      const decoded = new URL(dsn).searchParams.get(decodeURIComponent(key))!;
      const out = scrubDsn(`server said: ${decoded} end`, dsn);
      if (out.includes(decoded)) throw new Error(`bytes ${encoded} under ${key} survived: ${JSON.stringify(out)}`);
    }
    // The generator must not repeat itself: each run is a new byte string.
    expect(seen.size).toBeGreaterThanOrEqual(runs - 2);
  });

  test("keeps a parameter that only contains the word password", () => {
    const dsn = "postgres://u@h/db?password_hint=visible1";
    expect(scrubDsn("hint visible1", dsn)).toBe("hint visible1");
  });

  test("leaves a message without secrets alone", () => {
    expect(scrubDsn("connection refused", "postgres://u@h/db?sslmode=require")).toBe("connection refused");
  });
});
