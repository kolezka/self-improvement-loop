// Unit tests for the Loop pane's pure helper: deciding whether a worker run
// actually happened since a "run once" was triggered.

import { describe, expect, test } from "bun:test";
import { noRunHeadline, runAdvanced, worldsBlurb } from "../src/lib/loop.ts";

describe("runAdvanced", () => {
  test("a run appears where there was none before", () => {
    expect(runAdvanced(null, "2026-09-29T10:00:00Z")).toBe(true);
  });

  test("no run recorded yet stays false", () => {
    expect(runAdvanced(null, null)).toBe(false);
    expect(runAdvanced("2026-09-29T10:00:00Z", null)).toBe(false);
  });

  test("the same run timestamp is not an advance", () => {
    expect(runAdvanced("2026-09-29T10:00:00Z", "2026-09-29T10:00:00Z")).toBe(false);
  });

  test("the same instant in a different string form is not an advance", () => {
    expect(runAdvanced("2026-09-29T10:00:00Z", "2026-09-29T10:00:00.000Z")).toBe(false);
  });

  test("a later timestamp is an advance", () => {
    expect(runAdvanced("2026-09-29T10:00:00Z", "2026-09-29T10:00:05Z")).toBe(true);
  });

  test("an earlier or equal timestamp is not an advance", () => {
    expect(runAdvanced("2026-09-29T10:00:05Z", "2026-09-29T10:00:00Z")).toBe(false);
  });
});

describe("noRunHeadline", () => {
  test("a gateway world with finished sessions but no run of its own says so", () => {
    expect(noRunHeadline(true, 3)).toBe("No run recorded for this world yet.");
  });

  test("otherwise the worker has not run", () => {
    expect(noRunHeadline(true, 0)).toBe("The worker has not run yet.");
    expect(noRunHeadline(false, 3)).toBe("The worker has not run yet.");
  });
});

describe("worldsBlurb", () => {
  test("the gateway says config.yaml is read only and aliases stay editable", () => {
    expect(worldsBlurb(true)).toBe("config.yaml is read only here. The pattern aliases for this world can still be edited.");
    expect(worldsBlurb(false)).toBe("Edit config.yaml and the pattern aliases for this world.");
  });
});
