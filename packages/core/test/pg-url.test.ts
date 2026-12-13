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

  test("keeps a parameter that only contains the word password", () => {
    const dsn = "postgres://u@h/db?password_hint=visible1";
    expect(scrubDsn("hint visible1", dsn)).toBe("hint visible1");
  });

  test("leaves a message without secrets alone", () => {
    expect(scrubDsn("connection refused", "postgres://u@h/db?sslmode=require")).toBe("connection refused");
  });
});
