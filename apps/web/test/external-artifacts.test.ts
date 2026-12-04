import { describe, expect, test } from "bun:test";
import { ARTIFACT_REF_RE } from "@sil/core";
import { canVoteExternal, externalSources, filterExternal, type ExternalRow } from "../src/lib/external-artifacts.ts";

const row = (ref: string, source: string, path = `/x/${ref}`): ExternalRow => ({
  ref,
  artifact_type: ref.slice(0, ref.indexOf(":")) as ExternalRow["artifact_type"],
  name: ref.slice(ref.indexOf(":") + 1),
  source,
  path,
  uses_30d: null,
});

describe("canVoteExternal", () => {
  test("allows a plain skill, agent or hook ref", () => {
    expect(canVoteExternal({ ref: "skill:my-skill" })).toBe(true);
    expect(canVoteExternal({ ref: "agent:helper" })).toBe(true);
  });

  test("hides the vote where feedback.add would refuse the ref", () => {
    for (const ref of ["rules:CLAUDE.md", "rules:AGENTS.md", "skill:kit:fresh", "hook:PreToolUse:Bash", "hook:Stop", "skill:Upper"]) {
      expect(canVoteExternal({ ref })).toBe(false);
      expect(ARTIFACT_REF_RE.test(ref)).toBe(false);
    }
  });

  test("agrees with the core ARTIFACT_REF_RE on every case", () => {
    for (const ref of ["skill:a", "rule:x-y", "hook:a-b-c", "agent:z9", "skill:-a", "skill:a--b", "skills:a", "skill:a_b", ""]) {
      expect(canVoteExternal({ ref })).toBe(ARTIFACT_REF_RE.test(ref));
    }
  });
});

describe("filterExternal", () => {
  const rows = [row("skill:alpha", "claude:skills"), row("skill:kit:beta", "plugin:kit"), row("rules:CLAUDE.md", "claude", "/home/.claude/CLAUDE.md")];

  test("an empty query and no source keeps every row", () => {
    expect(filterExternal(rows, "  ", "")).toHaveLength(3);
  });

  test("matches name, ref or path, case-insensitive", () => {
    expect(filterExternal(rows, "BETA", "").map((r) => r.ref)).toEqual(["skill:kit:beta"]);
    expect(filterExternal(rows, ".claude/", "").map((r) => r.ref)).toEqual(["rules:CLAUDE.md"]);
  });

  test("a source filter is exact and combines with the query", () => {
    expect(filterExternal(rows, "", "plugin:kit").map((r) => r.ref)).toEqual(["skill:kit:beta"]);
    expect(filterExternal(rows, "alpha", "plugin:kit")).toEqual([]);
  });

  test("externalSources lists each source once, sorted", () => {
    expect(externalSources(rows)).toEqual(["claude", "claude:skills", "plugin:kit"]);
  });
});
