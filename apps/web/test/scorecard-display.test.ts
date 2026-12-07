import { describe, expect, test } from "bun:test";
import { formatOptionalCount } from "../src/lib/scorecard-display.ts";

describe("formatOptionalCount", () => {
  test("shows an explicit zero rather than treating it as missing", () => {
    expect(formatOptionalCount(0)).toBe("0");
  });

  test("distinguishes an unavailable count from measured zero", () => {
    expect(formatOptionalCount(null)).toBe("unavailable");
    expect(formatOptionalCount(undefined)).toBe("unavailable");
  });
});
