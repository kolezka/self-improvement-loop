import { describe, expect, test } from "bun:test";
import { assertWritable, isEmbedded, ReadOnlyError, reviewHref } from "../src/lib/embed.ts";

function fakeWindow(embedded: boolean): Window {
  const win: Record<string, unknown> = {};
  win.self = win;
  win.top = embedded ? {} : win;
  return win as unknown as Window;
}

describe("embedded console", () => {
  test("detects frames, including a blocked top access", () => {
    expect(isEmbedded(fakeWindow(false))).toBe(false);
    expect(isEmbedded(fakeWindow(true))).toBe(true);
    const blocked = { self: {}, get top(): never { throw new Error("denied"); } } as unknown as Window;
    expect(isEmbedded(blocked)).toBe(true);
  });

  test("allows reads and rejects every other method only in a frame", () => {
    const framed = fakeWindow(true);
    expect(() => assertWritable("GET", framed)).not.toThrow();
    expect(() => assertWritable("HEAD", framed)).not.toThrow();
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(() => assertWritable(method, framed)).toThrow(ReadOnlyError);
      expect(() => assertWritable(method, fakeWindow(false))).not.toThrow();
    }
  });

  test("review link removes query and fragment, including token fragments", () => {
    const loc = new URL("https://example.test/plugins/self-improvement-loop/?theme=dark#secret-token") as unknown as Location;
    expect(reviewHref(loc)).toBe("https://example.test/plugins/self-improvement-loop/#/review");
  });
});
