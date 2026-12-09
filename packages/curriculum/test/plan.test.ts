// Clustering, watermark arithmetic and the feedback-aware plan.
// Covers INVARIANT 2 (promotion and rejection cost the same watermark).

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  fsx,
  type Ledger,
  ledgerPath,
  paths,
  type PlanAction,
  type PlanReport,
  type PromotionEntry,
  type Scorecard,
  Scorecard as ScorecardSchema,
  targetRoot,
  type World,
  worldNamed,
} from "@sil/core";
import {
  artifactRel,
  branchName,
  cluster,
  draftingTexts,
  draftMessages,
  EARLIER_EVIDENCE_CHARS,
  EARLIER_EVIDENCE_HEADER,
  git,
  lessonTexts,
  loadPayloadCorpus,
  MAX_SAMPLED_PAYLOADS,
  placeholderBody,
  plan,
  RECENT_LESSONS,
  reflections,
  scorecardByPattern,
  scorecards,
  sourcesText,
  substantiveQuote,
  watermark,
  withoutSections,
  workedSections,
} from "@sil/curriculum";
import * as feedback from "@sil/feedback";
import { appendRecord } from "@sil/statedb";
import { loadLedger, saveAliases, saveLedger, writeReflection } from "@sil/store";
import { redraftPolicy } from "../src/plan.ts";
import {
  addReflections,
  agentBody,
  cleanupEnv,
  commitFile,
  initTarget,
  LESSON,
  makeCfg,
  makeWorld,
  reflectionBody,
  silEnv,
  type TestEnv,
  writeFillerSessions,
  writeSessionReflection,
} from "./fixtures.ts";

const PATTERN = "verify-callsites";

let env: TestEnv;
let world: World;

beforeEach(() => {
  env = silEnv();
  world = makeWorld();
});
afterEach(() => {
  cleanupEnv(env);
});

function actions(report: PlanReport): Record<string, PlanAction> {
  return Object.fromEntries(report.actions.map((a) => [a.pattern, a]));
}

function entry(fields: Partial<PromotionEntry> & { pattern: string }): PromotionEntry {
  return {
    promoted_at_count: 0,
    rejected_at_count: 0,
    status: "staged",
    artifact_type: "none",
    served_by: null,
    last_updated: "2026-09-01T00:00:00Z",
    promoted_at: null,
    revised_at: null,
    revisions: 0,
    commit: null,
    feedback: null,
    ...fields,
  };
}

function writeLedger(w: World, entries: PromotionEntry[]): string {
  const ledger: Ledger = { version: 1, entries: Object.fromEntries(entries.map((e) => [e.pattern, e])) };
  const path = ledgerPath(w);
  mkdirSync(dirname(path), { recursive: true });
  saveLedger(path, ledger);
  return path;
}

/** Scorecard rows for `plan()`'s `cards` override: `plan()` decides live, so a
 * test that wants to hand it a specific proposal passes rows straight
 * through rather than writing a scorecards.json nothing reads any more. */
function cardRows(rows: Partial<Scorecard>[]): Scorecard[] {
  return rows.map((r) => ScorecardSchema.parse(r));
}

describe("scorecardByPattern", () => {
  // A worldless nudge fire can give any world a hook:<name> row. The card the
  // planner reads must be the one of the type the ledger promoted, not
  // whichever sorts first.
  test("picks the card whose type the ledger entry records, not the first by name", () => {
    const cards = cardRows([
      { ref: "hook:foo", type: "hook", name: "foo", proposal: "keep" },
      { ref: "skill:foo", type: "skill", name: "foo", proposal: "refine" },
    ]);
    const entries = { foo: { artifact_type: "skill" } } as unknown as Record<string, PromotionEntry>;
    expect(scorecardByPattern(cards, entries).get("foo")?.ref).toBe("skill:foo");
  });

  test("a served_by row decides the type, not artifact_type", () => {
    const cards = cardRows([
      { ref: "hook:foo", type: "hook", name: "foo", proposal: "keep" },
      { ref: "skill:foo", type: "skill", name: "foo", proposal: "refine" },
    ]);
    const entries = { foo: { artifact_type: "none", served_by: { type: "skill", path: null } } } as unknown as Record<string, PromotionEntry>;
    expect(scorecardByPattern(cards, entries).get("foo")?.ref).toBe("skill:foo");
  });

  test("a served_by of none falls back to artifact_type, never a none: card", () => {
    const cards = cardRows([
      { ref: "hook:foo", type: "hook", name: "foo", proposal: "keep" },
      { ref: "none:foo", type: "none", name: "foo", proposal: "keep" },
      { ref: "skill:foo", type: "skill", name: "foo", proposal: "refine" },
    ]);
    const entries = { foo: { artifact_type: "skill", served_by: { type: "none", path: null } } } as unknown as Record<string, PromotionEntry>;
    expect(scorecardByPattern(cards, entries).get("foo")?.ref).toBe("skill:foo");
  });

  test("a none: card is never selected, it describes no artifact", () => {
    const cards = cardRows([{ ref: "none:foo", type: "none", name: "foo", proposal: "refine" }]);
    const entries = { foo: { artifact_type: "none", served_by: { type: "none", path: null } } } as unknown as Record<string, PromotionEntry>;
    expect(scorecardByPattern(cards, entries).has("foo")).toBe(false);
  });

  test("without a ledger entry it keeps the first card by name", () => {
    const cards = cardRows([{ ref: "hook:bar", type: "hook", name: "bar", proposal: "keep" }]);
    expect(scorecardByPattern(cards, {}).get("bar")?.ref).toBe("hook:bar");
  });
});

describe("clustering and aliases", () => {
  test("reflections are clustered by pattern, oldest first", () => {
    addReflections(world, PATTERN, 3);
    addReflections(world, "other-pattern", 1);
    const groups = cluster(reflections(world));
    expect(groups.map((g) => g.pattern)).toEqual(["other-pattern", PATTERN]);
    const mine = groups.find((g) => g.pattern === PATTERN)!;
    expect(mine.items.length).toBe(3);
    // Oldest first, because the drafter's window is filled from the newest end.
    expect(mine.items.map((r) => r.created)).toEqual([...mine.items.map((r) => r.created)].sort());
  });

  test("aliases are resolved after the world filter", () => {
    addReflections(world, PATTERN, 2);
    addReflections(world, "verify-call-sites", 1, { startDay: 20 });
    saveAliases(world.name, { "verify-call-sites": PATTERN });
    const groups = cluster(reflections(world));
    expect(groups.map((g) => g.pattern)).toEqual([PATTERN]);
    expect(groups[0]!.items.length).toBe(3);
  });

  test("a same-day cluster orders by write time, and the newest lesson reaches the drafter prompt", () => {
    // RECENT_LESSONS + 1 same-day reflections. Ids are zero-padded 00..12 in
    // ascending order, but created_at runs the OTHER way: id "00" is the
    // most recently written (23:00) and id "12" the oldest (11:00). A fix
    // that still tiebreaks on id instead of created_at would hand the
    // drafter the wrong end of the window: id "00" (the true newest lesson)
    // would be the one left out, exactly the incident this guards.
    const day = "2026-09-10";
    const count = RECENT_LESSONS + 1;
    for (let k = 0; k < count; k++) {
      const id = `${day}-${PATTERN}-${String(k).padStart(2, "0")}`;
      const createdAt = `${day}T${String(23 - k).padStart(2, "0")}:00:00.000Z`;
      const lesson = `${LESSON} Marker UNIQUE_SAMEDAY_LESSON_${k}.`;
      writeReflection(world.name, { id, created: day, created_at: createdAt }, reflectionBody(PATTERN, day, lesson));
    }

    const groups = cluster(reflections(world));
    const items = groups.find((g) => g.pattern === PATTERN)!.items;
    expect(items.length).toBe(count);
    // Oldest to newest by created_at: k=12 (11:00) first, k=0 (23:00) last.
    expect(items.map((r) => r.created_at)).toEqual([...items.map((r) => r.created_at)].sort());
    expect(items[0]!.lesson).toContain("UNIQUE_SAMEDAY_LESSON_12");
    expect(items[count - 1]!.lesson).toContain("UNIQUE_SAMEDAY_LESSON_0");

    // The real path: lessonTexts -> draftMessages, with a summary present so
    // the prompt quotes only the newest RECENT_LESSONS.
    const lessons = lessonTexts(items);
    const messages = draftMessages(PATTERN, lessons, null, null, { summary: "Earlier lessons, summarised." });
    const prompt = messages.map((m) => m.content).join("\n");
    expect(prompt).toContain("UNIQUE_SAMEDAY_LESSON_0");
    // The true oldest lesson is the one correctly left out of the quoted window.
    expect(prompt).not.toContain("UNIQUE_SAMEDAY_LESSON_12");
  });
});

describe("the watermark", () => {
  test("a fresh pattern promotes at the threshold", () => {
    addReflections(world, PATTERN, 3);
    const action = actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect([action.count, action.watermark]).toEqual([3, 0]);
    expect(action.sources).toEqual([...action.sources].sort());
  });

  test("below the threshold is reported, not dropped silently", () => {
    addReflections(world, PATTERN, 2);
    const action = actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!;
    expect(action.action).toBe("below-threshold");
    expect(action.count).toBe(2);
  });

  test("the threshold comes from config, not a constant", () => {
    addReflections(world, PATTERN, 2);
    expect(actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!.action).toBe("below-threshold");
    expect(actions(plan(world, makeCfg({ threshold: 2 })))[PATTERN]!.action).toBe("promote");
  });

  test("a promoted pattern waits for threshold new reflections", () => {
    addReflections(world, PATTERN, 5);
    writeLedger(world, [entry({ pattern: PATTERN, promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    // Pinned near the fixture's last_updated: with no promoted_at, that is the
    // retire clock's basis, and the unpinned real clock eventually reads this
    // promoted, never-used row as stale and proposes retire-candidate instead
    // of keep, flipping this to retire-candidate instead of done.
    const now = new Date("2026-09-05T00:00:00Z");
    expect(actions(plan(world, makeCfg({ threshold: 3 }), { now }))[PATTERN]!.action).toBe("done");

    addReflections(world, PATTERN, 2, { startDay: 20 });
    // Past observe_min_sessions: this test is about the watermark, not the
    // new redraft policy (covered in its own describe block below).
    const cards = cardRows([{ ref: `skill:${PATTERN}`, type: "skill", name: PATTERN, rate_since_revision: { sessions: 999, hits: 0, rate: 0 }, rate_since_promotion: { sessions: 999, hits: 0, rate: 0 } }]);
    const action = actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect([action.count, action.watermark]).toEqual([7, 4]);
  });

  test("a rejection costs the same watermark as a promotion", () => {
    // The V1 treadmill: rejecting moved no watermark at all, so three artifacts
    // refused at 13:00 were re-staged byte-identical by 15:05.
    addReflections(world, PATTERN, 5);
    writeLedger(world, [
      entry({ pattern: PATTERN, promoted_at_count: 0, rejected_at_count: 5, status: "rejected", artifact_type: "skill" }),
    ]);
    expect(actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!.action).toBe("done");

    addReflections(world, PATTERN, 2, { startDay: 20 });
    expect(actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!.action).toBe("done");

    addReflections(world, PATTERN, 1, { startDay: 30 });
    const action = actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect([action.count, action.watermark]).toEqual([8, 5]);
  });

  test("the higher of the two watermarks wins", () => {
    addReflections(world, PATTERN, 9);
    writeLedger(world, [
      entry({ pattern: PATTERN, promoted_at_count: 3, rejected_at_count: 7, status: "rejected", artifact_type: "skill" }),
    ]);
    const action = actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!;
    expect(action.watermark).toBe(7);
    expect(action.action).toBe("done");
    expect(watermark(loadLedger(ledgerPath(world)), PATTERN)).toBe(7);
  });
});

describe("the per-run cap", () => {
  test("the cap is spent in sorted order and the rest is reported", () => {
    for (const name of ["aaa-pattern", "bbb-pattern", "ccc-pattern"]) addReflections(world, name, 3);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 2 })));
    expect(a["aaa-pattern"]!.action).toBe("promote");
    expect(a["bbb-pattern"]!.action).toBe("promote");
    expect(a["ccc-pattern"]!.action).toBe("over-cap");
    expect(a["ccc-pattern"]!.reason).toContain("cap of 2");
  });

  test("a below-threshold pattern never spends cap", () => {
    addReflections(world, "aaa-pattern", 1);
    addReflections(world, "bbb-pattern", 3);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 1 })));
    expect(a["aaa-pattern"]!.action).toBe("below-threshold");
    expect(a["bbb-pattern"]!.action).toBe("promote");
  });
});

describe("scorecards", () => {
  test("a misfiring promoted artifact comes back as refine", () => {
    addReflections(world, PATTERN, 4);
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        promoted_at_count: 4,
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: `skills/${PATTERN}/SKILL.md` },
      }),
    ]);
    const cards = cardRows([
      {
        ref: `skill:${PATTERN}`,
        type: "skill",
        name: PATTERN,
        helpful: 1,
        misfired: 4,
        proposal: "refine",
        reason: "4 misfires against 1 helpful vote in 30 days",
      },
    ]);
    const action = actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!;
    expect(action.action).toBe("refine");
    expect(action.reason).toContain("misfires");
  });

  test("an unused promoted artifact comes back as a retire-candidate", () => {
    addReflections(world, PATTERN, 4);
    writeLedger(world, [entry({ pattern: PATTERN, promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    const cards = cardRows([
      { ref: `skill:${PATTERN}`, type: "skill", name: PATTERN, uses_30d: 0, proposal: "retire-candidate", reason: "no use in 45 days" },
    ]);
    const action = actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!;
    expect(action.action).toBe("retire-candidate");
    expect(action.reason).toContain("45 days");
  });

  test("a measured long-bad retire-candidate is reported with its rates and spends no cap", () => {
    addReflections(world, "aaa-pattern", 4);
    addReflections(world, "bbb-pattern", 3);
    writeLedger(world, [entry({ pattern: "aaa-pattern", promoted_at_count: 4, status: "promoted", artifact_type: "rule" })]);
    const reason = "recurs in 379 per 1000 reflected sessions since promotion (38/100), against 11 per 1000 before it (2/180), promoted over 45d ago";
    const cards = cardRows([{ ref: "rule:aaa-pattern", type: "rule", name: "aaa-pattern", proposal: "retire-candidate", reason }]);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 1 }), { cards }));
    expect(a["aaa-pattern"]).toMatchObject({ action: "retire-candidate", reason });
    expect(a["bbb-pattern"]!.action).toBe("promote");
  });

  test("a retire-candidate never spends cap", () => {
    addReflections(world, "aaa-pattern", 4);
    addReflections(world, "bbb-pattern", 3);
    writeLedger(world, [entry({ pattern: "aaa-pattern", promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    const cards = cardRows([{ ref: "skill:aaa-pattern", type: "skill", name: "aaa-pattern", proposal: "retire-candidate" }]);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 1 }), { cards }));
    expect(a["aaa-pattern"]!.action).toBe("retire-candidate");
    expect(a["bbb-pattern"]!.action).toBe("promote");
  });

  test("a keep scorecard leaves a settled pattern done", () => {
    addReflections(world, PATTERN, 4);
    writeLedger(world, [entry({ pattern: PATTERN, promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    const cards = cardRows([{ ref: `skill:${PATTERN}`, type: "skill", name: PATTERN, proposal: "keep" }]);
    expect(actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!.action).toBe("done");
  });

  test("a ledger row with no other signal computes a live keep card", () => {
    // Scorecards are always computed live now (Finding 1): there is no longer
    // an "empty scorecards file" state that skips the row entirely.
    addReflections(world, PATTERN, 4);
    writeLedger(world, [entry({ pattern: PATTERN, promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    // Pinned near last_updated, see the watermark test above for why.
    const now = new Date("2026-09-05T00:00:00Z");
    const cards = scorecards(world, makeCfg({ threshold: 3 }), { now });
    expect(cards.map((c) => c.ref)).toEqual([`skill:${PATTERN}`]);
    expect(cards[0]!.proposal).toBe("keep");
    expect(actions(plan(world, makeCfg({ threshold: 3 }), { now }))[PATTERN]!.action).toBe("done");
  });

  test("the planner sees an event appended after the cache went stale, without an explicit rebuild", () => {
    addReflections(world, PATTERN, 4);
    writeLedger(world, [entry({ pattern: PATTERN, promoted_at_count: 4, status: "promoted", artifact_type: "skill" })]);
    const cfg = makeCfg({ threshold: 3 });
    feedback.rebuild(world, cfg);
    // Backdate the cache so the usage event appended below counts as newer.
    utimesSync(paths.scorecardsFile(world.name), new Date(0), new Date(0));
    fsx.appendJsonl(paths.usageEventsFile(), { ts: new Date().toISOString(), session_id: "s1", world: world.name, kind: "skill", ref: `skill:${PATTERN}` });

    const cards = scorecards(world, cfg);
    expect(cards.find((c) => c.ref === `skill:${PATTERN}`)!.uses_30d).toBe(1);
  });
});

describe("scorecard proposals for rows with no reflections", () => {
  // V1 rows were migrated without their reflections, so a scorecard is the only
  // signal that can ever reach them. The plan used to iterate reflections only.
  const promoted = (pattern: string, count: number) =>
    entry({
      pattern,
      promoted_at_count: count,
      status: "promoted",
      artifact_type: "skill",
      served_by: { type: "skill", path: `skills/${pattern}/SKILL.md` },
    });
  // rate_since_revision/rate_since_promotion past observe_min_sessions, so a
  // promote here is not read as "too few sessions on the live text yet"
  // (`observing`): this describe block is about proposal handling, not the
  // new redraft policy (covered in its own describe block below).
  const card = (pattern: string, proposal: Scorecard["proposal"], reason = "") =>
    ({
      ref: `skill:${pattern}`,
      type: "skill",
      name: pattern,
      proposal,
      reason,
      rate_since_revision: { sessions: 999, hits: 0, rate: 0 },
      rate_since_promotion: { sessions: 999, hits: 0, rate: 0 },
    }) as Partial<Scorecard>;

  test("a promoted row with no reflections and a refine card comes back as refine", () => {
    writeLedger(world, [promoted(PATTERN, 17)]);
    const cards = cardRows([card(PATTERN, "refine", "misfired+human_bad=4 exceeds helpful+human_good=1")]);
    const action = actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!;
    expect(action.action).toBe("refine");
    expect(action.count).toBe(17);
    expect(action.watermark).toBe(17);
    expect(action.sources).toEqual([]);
    expect(action.feedback).toBe("misfired+human_bad=4 exceeds helpful+human_good=1");
  });

  test("new evidence promotes and still carries the refine complaint", () => {
    addReflections(world, PATTERN, 4);
    writeLedger(world, [promoted(PATTERN, 0)]);
    const cards = cardRows([card(PATTERN, "refine", "4 misfires")]);
    const action = actions(plan(world, makeCfg({ threshold: 3 }), { cards }))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect(action.feedback).toBe("4 misfires");
  });

  test("a cluster promote takes the only cap slot before a ledger refine", () => {
    // "zzz" sorts after the ledger pattern, so only the append order can put it first.
    addReflections(world, "zzz-pattern", 3);
    writeLedger(world, [promoted("aaa-pattern", 9)]);
    const cards = cardRows([card("aaa-pattern", "refine", "misfires")]);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 1 }), { cards }));
    expect(a["zzz-pattern"]!.action).toBe("promote");
    expect(a["aaa-pattern"]!.action).toBe("over-cap");
  });

  test("a promoted row with no reflections and a retire card is a retire-candidate that spends no cap", () => {
    addReflections(world, "zzz-pattern", 3);
    writeLedger(world, [promoted("aaa-pattern", 9)]);
    const cards = cardRows([card("aaa-pattern", "retire-candidate", "no use in 60 days")]);
    const a = actions(plan(world, makeCfg({ threshold: 3, per_run_cap: 1 }), { cards }));
    expect(a["aaa-pattern"]!.action).toBe("retire-candidate");
    expect(a["aaa-pattern"]!.sources).toEqual([]);
    expect(a["zzz-pattern"]!.action).toBe("promote");
  });

  test("a keep card on a row with no reflections adds no row", () => {
    writeLedger(world, [promoted(PATTERN, 9)]);
    const cards = cardRows([card(PATTERN, "keep")]);
    expect(plan(world, makeCfg({ threshold: 3 }), { cards }).actions).toEqual([]);
  });
});

describe("a scorecard refine by recurrence", () => {
  test("a promoted row below its watermark refines from its recurring reflections", () => {
    // Live shape: a row marked at 181 with fewer files on disk, used daily, and
    // its failure still reflected. Promote never fires below the mark.
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        promoted_at_count: 181,
        status: "promoted",
        artifact_type: "rule",
        served_by: { type: "rule", path: "RULES.md" },
        last_updated: day(20),
        promoted_at: day(20),
      }),
    ]);
    const ids = [25, 4, 3, 2].map((n, i) => {
      const id = `recur-${i}`;
      writeReflection(world.name, { id, created: day(n) }, reflectionBody(PATTERN, day(n).slice(0, 10)));
      return id;
    });
    const cfg = makeCfg({ threshold: 3 });
    for (let i = 0; i < 5; i++) {
      fsx.appendJsonl(paths.usageEventsFile(), { ts: day(i), session_id: `s${i}`, world: world.name, kind: "rule", ref: `rule:${PATTERN}` });
    }
    feedback.rebuild(world, cfg);

    const action = actions(plan(world, cfg))[PATTERN]!;
    expect(action.action).toBe("refine");
    expect(action.count).toBe(4);
    expect(action.watermark).toBe(181);
    expect([...action.sources].sort()).toEqual([...ids].sort());
    expect(action.reason).toBe("served 5 times, failure reflected 3 times since promotion");
  });

  test("a new reflection with no artifact-ref events still updates recurrence the planner sees", () => {
    // A reflection alone touches no usage, critic or human event file, so a
    // staleness check keyed on those files' mtimes never notices it. The
    // planner must still see the new recurrence in the same pass.
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        promoted_at_count: 181,
        status: "promoted",
        artifact_type: "rule",
        served_by: { type: "rule", path: "RULES.md" },
        last_updated: day(20),
        promoted_at: day(20),
      }),
    ]);
    const cfg = makeCfg({ threshold: 3 });
    for (let i = 0; i < 5; i++) {
      fsx.appendJsonl(paths.usageEventsFile(), { ts: day(i), session_id: `s${i}`, world: world.name, kind: "rule", ref: `rule:${PATTERN}` });
    }
    feedback.rebuild(world, cfg);
    // A "keep" proposal on a row with no reflections surfaces no action at all.
    expect(actions(plan(world, cfg))[PATTERN]).toBeUndefined();

    // New reflections only: no event file changes, so an mtime-based cache
    // would still look fresh.
    const ids = [4, 3, 2].map((n, i) => {
      const id = `recur-${i}`;
      writeReflection(world.name, { id, created: day(n) }, reflectionBody(PATTERN, day(n).slice(0, 10)));
      return id;
    });

    const action = actions(plan(world, cfg))[PATTERN]!;
    expect(action.action).toBe("refine");
    expect([...action.sources].sort()).toEqual([...ids].sort());
  });
});

describe("the payload corpus", () => {
  test("a target's own payloads add to the corpus", () => {
    const extra = `${targetRoot(world)}/tests/fixtures/hook-payloads`;
    mkdirSync(extra, { recursive: true });
    writeFileSync(`${extra}/custom.json`, JSON.stringify({ hook_event_name: "Custom" }), "utf8");
    expect(loadPayloadCorpus(world)).toContainEqual({ hook_event_name: "Custom" });
  });

  test("an unreadable payload names the file", () => {
    const extra = `${targetRoot(world)}/tests/fixtures/hook-payloads`;
    mkdirSync(extra, { recursive: true });
    writeFileSync(`${extra}/broken.json`, "{ not json", "utf8");
    expect(() => loadPayloadCorpus(world)).toThrow(/broken\.json/);
  });

  function sample(command: string, session = "s1"): Record<string, unknown> {
    return {
      ts: "2026-09-19T10:00:00.000Z",
      session_id: session,
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
    };
  }

  /** The samples file exactly as the hook leaves it: one JSON object per line. */
  function writeSamples(text: string): void {
    const path = paths.payloadSamplesFile(world.name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, "utf8");
  }

  function writeSampleLines(records: Record<string, unknown>[]): void {
    writeSamples(records.map((r) => JSON.stringify(r)).join("\n") + "\n");
  }

  test("the world's recorded payloads add to the corpus", () => {
    // The point of the whole file: a gate on a real flag has nothing to match
    // in the synthetic fixtures, so every hook the drafter proposed became a rule.
    const recorded = sample("git push --no-verify");
    writeSampleLines([recorded]);
    expect(loadPayloadCorpus(world)).toContainEqual(recorded);
  });

  test("a torn trailing line is skipped rather than thrown on", () => {
    // Append only, and the hook may be mid-write. Unlike a fixture file, a half
    // written sample must cost one record and not the run.
    const good = sample("rm -rf build");
    writeSamples(JSON.stringify(good) + '\n{"ts": "2026-09-19T10:00:01.000Z", "tool_na');
    const corpus = loadPayloadCorpus(world);
    expect(corpus).toContainEqual(good);
  });

  test("identical samples are counted once", () => {
    const first = sample("git status", "s1");
    const second = sample("git status", "s2");
    writeSampleLines([first, second]);
    const commands = loadPayloadCorpus(world).filter(
      (p) => (p["tool_input"] as Record<string, unknown> | undefined)?.["command"] === "git status",
    );
    expect(commands.length).toBe(1);
  });

  test("only the newest MAX_SAMPLED_PAYLOADS records are kept", () => {
    const records = Array.from({ length: MAX_SAMPLED_PAYLOADS + 5 }, (_, i) => sample(`sample-cmd-${i}`));
    writeSampleLines(records);
    const corpus = loadPayloadCorpus(world);
    const commands = new Set(
      corpus.map((p) => (p["tool_input"] as Record<string, unknown> | undefined)?.["command"]).filter((c) => typeof c === "string"),
    );
    for (let i = 0; i < 5; i++) expect(commands.has(`sample-cmd-${i}`)).toBe(false);
    expect(commands.has("sample-cmd-5")).toBe(true);
    expect(commands.has(`sample-cmd-${MAX_SAMPLED_PAYLOADS + 4}`)).toBe(true);
  });

  test("a world named in NFD finds the samples the hook stored under the NFC key", () => {
    const recorded = sample("git push --no-verify");
    appendRecord("payload_samples", recorded, "koleżka");
    // Built by hand: the config schema refuses a decomposed name, a path or a caller may not.
    const nfd = "koleżka".normalize("NFD");
    const cfg = makeCfg({ worlds: [makeWorld()] });
    cfg.worlds.push({ ...makeWorld({ name: "koleżka" }), name: nfd });
    expect(loadPayloadCorpus(worldNamed(cfg, nfd))).toContainEqual(recorded);
  });

  test("a legacy samples file of 2001 distinct shapes yields the newest 2000", () => {
    expect(MAX_SAMPLED_PAYLOADS).toBe(2000);
    writeSampleLines(Array.from({ length: 2001 }, (_, i) => sample(`legacy-cmd-${i}`)));
    const commands = loadPayloadCorpus(world)
      .map((p) => (p["tool_input"] as Record<string, unknown> | undefined)?.["command"])
      .filter((c): c is string => typeof c === "string" && c.startsWith("legacy-cmd-"));
    expect(commands.length).toBe(2000);
    expect(commands[0]).toBe("legacy-cmd-1");
    expect(commands.at(-1)).toBe("legacy-cmd-2000");
  });

  test("a record with no tool_name is dropped", () => {
    writeSampleLines([{ ts: "2026-09-19T10:00:00.000Z", hook_event_name: "PreToolUse", tool_input: { command: "nameless" } }]);
    const corpus = loadPayloadCorpus(world);
    expect(corpus.some((p) => (p["tool_input"] as Record<string, unknown> | undefined)?.["command"] === "nameless")).toBe(false);
  });
});

describe("the drafter's view of a reflection", () => {
  // The fixture body's "Not verified" section, verbatim.
  const NOT_VERIFIED = "Whether the graphify extraction covers wrapped call sites.";

  test("it is what worked, what failed, the lesson and the verification, not the lesson line alone", () => {
    // The lesson line is one imperative under 300 characters by the critic's
    // own contract, which is a rule by construction. The procedure and the
    // investigation that would justify a skill or an agent live in the other
    // sections, so the drafter has to see them.
    addReflections(world, PATTERN, 1);
    const [text] = draftingTexts(reflections(world));
    expect(text).toContain(LESSON);
    expect(text).toContain("## What failed & why");
    expect(text).toContain("## Verification");
    expect(text).not.toContain("## Not verified");
    expect(text).not.toContain(NOT_VERIFIED);
  });

  test("it keeps What worked, because the router accepts a quote from it", () => {
    // The drafter was never shown this section while the router took quotes
    // from it, so a procedure named only here could not be quoted at all.
    addReflections(world, PATTERN, 1);
    const items = reflections(world);
    const [text] = draftingTexts(items);
    const worked = "Reading the promotions ledger before touching the branch.";
    expect(text).toContain("## What worked");
    expect(text).toContain(worked);
    expect(sourcesText(items)).toContain(worked);
    expect(workedSections(items)).toEqual([worked]);
  });

  test("the judge still reads the lesson line", () => {
    addReflections(world, PATTERN, 1);
    expect(lessonTexts(reflections(world))).toEqual([LESSON]);
  });

  test("a claim the critic refused to stand behind can buy nothing", () => {
    // "Not verified" is in the body, so a quote from it was verbatim in the
    // sources and cleared every bar the router sets. It is cut from the
    // haystack, so the same quote now fails as it should.
    addReflections(world, PATTERN, 1);
    const items = reflections(world);
    expect(substantiveQuote(NOT_VERIFIED, items.map((r) => r.body).join("\n\n"))).toBe(true);
    expect(substantiveQuote(NOT_VERIFIED, sourcesText(items))).toBe(false);
    expect(substantiveQuote(LESSON, sourcesText(items))).toBe(true);
  });

  test("older reflections' What worked reaches the drafter verbatim beside the summary", () => {
    // 14 reflections, so the prompt quotes the newest 12 and the oldest two
    // reached the drafter only through the paraphrasing summary.
    const procedure =
      "Ran `bun run build` before `bun test tests/dist.test.ts`, then compared `dist/hook.js` with the release tag.";
    const oneSpan = "Checked `git status` and moved on, nothing else to report from that session.";
    const count = RECENT_LESSONS + 2;
    for (let i = 0; i < count; i++) {
      const day = `2026-09-${String(i + 1).padStart(2, "0")}`;
      const worked = i === 0 ? procedure : i === 1 ? oneSpan : "Reading the promotions ledger before touching the branch.";
      const body = reflectionBody(PATTERN, day).replace("Reading the promotions ledger before touching the branch.", worked);
      writeReflection(world.name, { id: `${day}-${PATTERN}`, created: day }, body);
    }
    const items = cluster(reflections(world)).find((g) => g.pattern === PATTERN)!.items;
    const build = (sections: string[]) =>
      draftMessages(PATTERN, draftingTexts(items), null, null, { summary: "Earlier lessons, summarised.", workedSections: sections })
        .at(-1)!.content;

    const prompt = build(workedSections(items));
    expect(prompt).toContain(EARLIER_EVIDENCE_HEADER);
    expect(prompt).toContain(procedure);
    // One code span is narration, not a procedure.
    expect(prompt).not.toContain(oneSpan);
    expect(prompt).not.toContain(NOT_VERIFIED);
    // Same input, same prompt: the block moves only when reflections arrive.
    expect(build(workedSections(items))).toBe(prompt);
    // The forced prompt carries it too.
    const forced = draftMessages(PATTERN, draftingTexts(items), null, "rule", {
      summary: "Earlier lessons, summarised.",
      workedSections: workedSections(items),
      wantRouteAnswer: true,
    }).at(-1)!.content;
    expect(forced).toContain(procedure);

    // The budget holds: an oversized newer excerpt is skipped, not cut, and the
    // short older procedure behind it still gets in.
    const huge = `${"`a` `b` ".repeat(EARLIER_EVIDENCE_CHARS / 4)}`;
    const sections = workedSections(items);
    sections[1] = huge;
    const bounded = build(sections);
    expect(bounded).not.toContain(huge.trim());
    expect(bounded).toContain(EARLIER_EVIDENCE_HEADER);
    expect(bounded).toContain(procedure);

    // Without a summary every reflection is quoted in full, so there is no block.
    const plain = draftMessages(PATTERN, draftingTexts(items), null, null, { workedSections: workedSections(items) }).at(-1)!
      .content;
    expect(plain).not.toContain(EARLIER_EVIDENCE_HEADER);
    expect(plain).toContain(procedure);
  });

  test("withoutSections cuts heading to next heading, first or last section alike", () => {
    const body = "## A\none\n\n## B\ntwo\n\n## C\nthree\n";
    expect(withoutSections(body, ["## B"])).toBe("## A\none\n\n## C\nthree");
    expect(withoutSections(body, ["## A"])).toBe("## B\ntwo\n\n## C\nthree");
    expect(withoutSections(body, ["## C"])).toBe("## A\none\n\n## B\ntwo");
    expect(withoutSections(body, ["## Z"])).toBe(body.trim());
  });
});

describe("a re-homed pattern", () => {
  // What `rehome` really leaves behind: the live ledger still says the old type
  // is promoted, and the branch alone carries the stub and the `staged` row.
  // Built by hand, because the plan must read it without the review package.
  const OLD_REL = "claude/skills/verify-callsites/SKILL.md";
  const LEDGER_REL = () => world.layout.ledger.replace(/^\/+|\/+$/g, "");

  function ledgerText(row: Partial<PromotionEntry>): string {
    return JSON.stringify({ version: 1, entries: { [PATTERN]: entry({ pattern: PATTERN, ...row }) } });
  }

  /** The live row a re-home never touches: the old type, still promoted. */
  function liveLedger(repo: string): void {
    const text = ledgerText({
      promoted_at_count: 3,
      status: "promoted",
      artifact_type: "skill",
      served_by: { type: "skill", path: OLD_REL },
    });
    commitFile(repo, LEDGER_REL(), text, "chore: promote the skill");
  }

  /** What `rehome` commits: the stub plus the staged row, on the branch only. */
  function stageBranch(repo: string, body: string): string {
    const rel = artifactRel(world, "agent", PATTERN);
    const base = git.defaultBranch(repo);
    git.git(repo, ["checkout", "-q", "-b", branchName(world.name, PATTERN)]);
    const text = ledgerText({
      promoted_at_count: 3,
      status: "staged",
      artifact_type: "agent",
      served_by: { type: "agent", path: rel },
    });
    writeFileSync(join(repo, LEDGER_REL()), text, "utf8");
    git.git(repo, ["add", "--", LEDGER_REL()]);
    commitFile(repo, rel, body, `feat(agent): re-home ${PATTERN}`);
    git.git(repo, ["checkout", "-q", base]);
    return rel;
  }

  test("whose branch holds only the stub comes back as promote, not done", () => {
    // The old artifact keeps serving until the branch is accepted, and the
    // branch is a stub nobody may accept. Waiting for `threshold` new
    // reflections leaves the world on the artifact the operator re-homed away.
    const repo = initTarget(world);
    addReflections(world, PATTERN, 3);
    liveLedger(repo);
    stageBranch(repo, String(placeholderBody(PATTERN, "agent", "skill")));

    const action = actions(plan(world, makeCfg({ threshold: 3 })))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect(action.reason).toContain("placeholder");
  });

  test("that escalated still drafts into the stub, not escalate again", () => {
    // Escalate asks a human to change the type, and rehome is that answer. If
    // escalate wins over the stub, the stub can never be drafted or accepted.
    const repo = initTarget(world);
    const REVISED = "2026-08-01T00:00:00Z";
    commitFile(
      repo,
      LEDGER_REL(),
      ledgerText({
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: OLD_REL },
        promoted_at: REVISED,
        revised_at: REVISED,
        revisions: 2,
      }),
      "chore: promote the skill",
    );
    writeSessionReflection(world, PATTERN, "2026-08-02", "hit-1");
    writeSessionReflection(world, PATTERN, "2026-08-03", "hit-2");
    writeSessionReflection(world, PATTERN, "2026-08-04", "hit-3");
    writeFillerSessions(world, "2026-08-05", 17, 0);
    const cfg = makeCfg({ threshold: 3 });
    const cards = feedback.scorecards(world, cfg);
    // Control: without the stub this pattern escalates.
    expect(actions(plan(world, cfg, { cards }))[PATTERN]!.action).toBe("escalate");

    stageBranch(repo, String(placeholderBody(PATTERN, "agent", "skill")));
    const action = actions(plan(world, cfg, { cards }))[PATTERN]!;
    expect(action.action).toBe("promote");
    expect(action.reason).toContain("placeholder");
  });

  test("whose branch holds a real draft stays done", () => {
    // Every staged proposal waiting for review is also `status: "staged"`.
    // Redrafting one would move the diff under the reviewer.
    const repo = initTarget(world);
    addReflections(world, PATTERN, 3);
    liveLedger(repo);
    stageBranch(repo, agentBody(PATTERN));

    // Pinned near last_updated, see "the watermark" describe block for why.
    const now = new Date("2026-09-05T00:00:00Z");
    expect(actions(plan(world, makeCfg({ threshold: 3 }), { now }))[PATTERN]!.action).toBe("done");
  });
});

describe("an unborn target", () => {
  test("sync off: plan() lists no placeholders and does not throw", () => {
    const repo = targetRoot(world);
    mkdirSync(repo, { recursive: true });
    git.git(repo, ["init", "-q", "-b", "main"]);
    addReflections(world, PATTERN, 3);
    expect(() => plan(world, makeCfg({ threshold: 3 }))).not.toThrow();
  });

  test("synced: the failed listing still throws", () => {
    const synced = makeWorld({ remote: "push", sync: { enabled: true, machine_id: "desk", push_interval_minutes: 30, curator: true } });
    const repo = targetRoot(synced);
    mkdirSync(repo, { recursive: true });
    git.git(repo, ["init", "-q", "-b", "main"]);
    git.recordOriginHead(repo, "main");
    addReflections(synced, PATTERN, 3);
    expect(() => plan(synced, makeCfg({ threshold: 3, worlds: [synced] }))).toThrow("malformed object name main");
  });
});

describe("the ledger", () => {
  test("a corrupt ledger names the file it could not read", () => {
    // Several call sites read several ledger paths. A raw parse error names an
    // offset and no file, so the operator is told a ledger is broken without
    // being told which one.
    const path = ledgerPath(world);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "{ not json at all", "utf8");
    expect(() => loadLedger(path)).toThrow(path);
    expect(() => plan(world, makeCfg())).toThrow(/unreadable ledger/);
  });
});

// --- the redraft policy, end to end: real scorecards() feeding real plan() --
//
// writeSessionReflection and writeFillerSessions moved to fixtures.ts (both
// exported there now): a reflection of `pattern` tied to a real session id
// counts toward both the rate denominator (any reflected session) and this
// pattern's hits (`buildScorecards` only counts a reflection as a hit when it
// carries a session_id; plain `addReflections` rows do not, by design, since
// most of this file is not about the rate), and `n` filler sessions on a day
// pad the rate denominator via the reflect-runs log without adding more
// reflection files than the scenario needs.

describe("observing and escalate", () => {
  test("too few reflected sessions since the live text keeps a redraft observing, not refined", () => {
    // Promoted long ago, revised recently; the 3 new reflections below carry
    // no session_id (same as the rest of this file), so the live text has
    // seen 0 reflected sessions, well under observe_min_sessions (20).
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: `skills/${PATTERN}/SKILL.md` },
        promoted_at: "2026-08-01T00:00:00Z",
        revised_at: "2026-09-01T00:00:00Z",
        revisions: 1,
      }),
    ]);
    addReflections(world, PATTERN, 3, { startDay: 20 });

    const cards = feedback.scorecards(world, makeCfg({ threshold: 3 }));
    const card = cards.find((c) => c.name === PATTERN);
    expect(card?.rate_since_revision).toEqual({ sessions: 0, hits: 0, rate: null });

    // Pinned close to revised_at: this test is about the session count, not
    // the separate low-traffic stall timeout (observe_max_days).
    const report = plan(world, makeCfg({ threshold: 3 }), { cards, now: new Date("2026-09-05T00:00:00Z") });
    expect(actions(report)[PATTERN]).toMatchObject({ action: "observing" });
    expect(actions(report)[PATTERN]!.reason).toContain("0/20");
  });

  test("a redraft that spent its budget and is still recurring almost as often escalates", () => {
    // promoted_at equals revised_at here on purpose: with no session between
    // them, rate_since_promotion and rate_since_revision cover the exact same
    // data, so their rates are equal, which is "no rate drop" by construction
    // rather than by coincidence.
    const REVISED = "2026-08-01T00:00:00Z";
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: `skills/${PATTERN}/SKILL.md` },
        promoted_at: REVISED,
        revised_at: REVISED,
        revisions: 2,
      }),
    ]);
    // 3 real hits on the pattern, past the watermark of 0 (threshold 3), each
    // its own reflected session.
    writeSessionReflection(world, PATTERN, "2026-08-02", "hit-1");
    writeSessionReflection(world, PATTERN, "2026-08-03", "hit-2");
    writeSessionReflection(world, PATTERN, "2026-08-04", "hit-3");
    // 17 more reflected sessions, no pattern of theirs, to bring the total to
    // observe_min_sessions (20) without adding another hit.
    writeFillerSessions(world, "2026-08-05", 17, 0);

    const cfg = makeCfg({ threshold: 3 });
    const cards = feedback.scorecards(world, cfg);
    const card = cards.find((c) => c.name === PATTERN);
    expect(card?.rate_since_revision).toEqual({ sessions: 20, hits: 3, rate: 3 / 20 });
    expect(card?.rate_since_promotion).toEqual(card?.rate_since_revision);

    const report = plan(world, cfg, { cards });
    expect(actions(report)[PATTERN]).toMatchObject({ action: "escalate" });
    expect(actions(report)[PATTERN]!.reason).toContain("revised 2 time(s)");
  });

  test("no recurrence at all, before or after the revision, does not escalate", () => {
    // The bug: 0 hits since promotion and 0 hits since the revision read as
    // "still recurring just as often" (0 >= escalate_ratio * 0), escalating a
    // pattern that has never once recurred.
    const REVISED = "2026-08-01T00:00:00Z";
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: `skills/${PATTERN}/SKILL.md` },
        promoted_at: REVISED,
        revised_at: REVISED,
        revisions: 2,
      }),
    ]);
    // New evidence past the watermark, but none of it tied to a session, so
    // it never counts as a "hit" in the rate windows below.
    addReflections(world, PATTERN, 3, { startDay: 20 });
    // 20 reflected sessions padding the denominator to observe_min_sessions,
    // none of them this pattern's.
    writeFillerSessions(world, "2026-08-02", 20, 0);

    const cfg = makeCfg({ threshold: 3 });
    const cards = feedback.scorecards(world, cfg);
    const card = cards.find((c) => c.name === PATTERN);
    expect(card?.rate_since_revision).toEqual({ sessions: 20, hits: 0, rate: 0 });
    expect(card?.rate_since_promotion).toEqual({ sessions: 20, hits: 0, rate: 0 });

    const report = plan(world, cfg, { cards });
    expect(actions(report)[PATTERN]!.action).not.toBe("escalate");
    expect(actions(report)[PATTERN]!.action).toBe("promote");
  });

  test("observing keeps a scorecard refine complaint visible instead of dropping it", () => {
    writeLedger(world, [
      entry({
        pattern: PATTERN,
        status: "promoted",
        artifact_type: "skill",
        served_by: { type: "skill", path: `skills/${PATTERN}/SKILL.md` },
        promoted_at: "2026-08-01T00:00:00Z",
        revised_at: "2026-09-01T00:00:00Z",
        revisions: 1,
      }),
    ]);
    addReflections(world, PATTERN, 3, { startDay: 20 });
    const cards = cardRows([
      {
        ref: `skill:${PATTERN}`,
        type: "skill",
        name: PATTERN,
        proposal: "refine",
        reason: "misfired twice this week",
        rate_since_revision: { sessions: 0, hits: 0, rate: null },
      },
    ]);

    const report = plan(world, makeCfg({ threshold: 3 }), { cards, now: new Date("2026-09-05T00:00:00Z") });
    const action = actions(report)[PATTERN]!;
    expect(action.action).toBe("observing");
    expect(action.reason).toContain("0/20");
    expect(action.reason).toContain("misfired twice this week");
    expect(action.feedback).toBe("misfired twice this week");
  });

  describe("low-traffic stall (observe_max_days)", () => {
    const NOW = new Date("2026-09-29T00:00:00Z");
    const zeroSessionCard = (): Scorecard => ScorecardSchema.parse({ ref: `skill:${PATTERN}`, type: "skill", name: PATTERN, rate_since_revision: { sessions: 0, hits: 0, rate: null } });

    test("still within observe_max_days (14 days) stays observing", () => {
      const e = entry({
        pattern: PATTERN,
        status: "promoted",
        promoted_at: "2026-01-01T00:00:00Z",
        revised_at: new Date(NOW.getTime() - 14 * 86_400_000).toISOString(),
      });
      expect(redraftPolicy(e, zeroSessionCard(), makeCfg(), NOW)).toMatchObject({ action: "observing" });
    });

    test("past observe_max_days (15 days) falls through to a normal redraft instead of observing", () => {
      const e = entry({
        pattern: PATTERN,
        status: "promoted",
        promoted_at: "2026-01-01T00:00:00Z",
        revised_at: new Date(NOW.getTime() - 15 * 86_400_000).toISOString(),
      });
      expect(redraftPolicy(e, zeroSessionCard(), makeCfg(), NOW)).toBeNull();
    });

    test("a promoted row with no dates at all (V1, never repaired) never observes forever", () => {
      const e = entry({ pattern: PATTERN, status: "promoted", promoted_at: null, revised_at: null });
      expect(redraftPolicy(e, zeroSessionCard(), makeCfg(), NOW)).toBeNull();
    });
  });

  test("escalate_ratio 0 with no hits since the revision does not escalate", () => {
    const cfg = makeCfg();
    cfg.promotion.escalate_ratio = 0;
    const card = ScorecardSchema.parse({
      ref: `skill:${PATTERN}`,
      type: "skill",
      name: PATTERN,
      rate_since_promotion: { sessions: 40, hits: 10, rate: 0.25 },
      rate_since_revision: { sessions: 20, hits: 0, rate: 0 },
    });
    const e = entry({ pattern: PATTERN, status: "promoted", promoted_at: "2026-09-01T00:00:00Z", revised_at: "2026-09-20T00:00:00Z", revisions: 2 });
    expect(redraftPolicy(e, card, cfg, new Date("2026-09-29T00:00:00Z"))).toBeNull();
  });
});
