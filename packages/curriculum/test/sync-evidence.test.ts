// On a world's sync curator, curriculum counts other machines' reflections as
// evidence; a non-curator counts only its own.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ledgerPath, paths, type PromotionEntry, RULE_END, RULE_START, ruleTag, Scorecard, type World } from "@sil/core";
import { branchName, evidenceDirs, git, plan, reflectionHeads, reflections, run, type RunOptions } from "@sil/curriculum";
import { managedRuleRevisions, managedRuleText, saveLedger, writeReflection } from "@sil/store";
import { detail, reject } from "../../review/src/index.ts";
import {
  cleanupEnv,
  commitFile,
  FakeChat,
  fakeGateRunner,
  syncedTarget,
  installFakeNudge,
  makeCfg,
  makeWorld,
  reflectionBody,
  ruleBody,
  silEnv,
  skillDraft,
  type TestEnv,
  uninstallFakeNudge,
  writeSessionReflection,
} from "./fixtures.ts";

const PATTERN = "verify-callsites";
const QUOTE = "run `rg` over every call site of the changed symbol and read the graphify inventory";

let env: TestEnv;
beforeEach(() => {
  env = silEnv();
  installFakeNudge();
});
afterEach(() => {
  uninstallFakeNudge();
  cleanupEnv(env);
});

const opts = (extra: Partial<RunOptions> & { apply: boolean }): RunOptions => ({ gateRunner: fakeGateRunner, ...extra });

const syncWorld = (curator: boolean): World => makeWorld({ sync: { enabled: true, machine_id: "desktop", push_interval_minutes: 30, curator } });

function peerReflection(world: World, machine: string, day: string, sid: string): void {
  const dir = join(paths.syncDir(world.name), "machines", machine, "reflections");
  mkdirSync(dir, { recursive: true });
  const id = `${day}-${PATTERN}-${sid}`;
  writeFileSync(join(dir, `${id}.md`), `---\nid: ${id}\nworld: ${world.name}\ncreated: ${day}\nsession_id: ${sid}\n---\n${reflectionBody(PATTERN, day)}`);
}

/** One reflection of PATTERN on this machine and one on each of two peers. */
function splitEvidence(world: World): void {
  writeSessionReflection(world, PATTERN, "2026-09-01", "s-local");
  peerReflection(world, "laptop", "2026-09-02", "s-a");
  peerReflection(world, "tablet", "2026-09-03", "s-b");
}

describe("evidence on the sync curator", () => {
  test("evidenceDirs adds every peer's reflections dir on the curator only", () => {
    const curator = syncWorld(true);
    splitEvidence(curator);
    const peers = (dir: string) => ({ dir: join(paths.syncDir(curator.name), "machines", dir, "reflections"), machine: dir });
    expect(evidenceDirs(curator, ["/extra"])).toEqual(["/extra", peers("laptop"), peers("tablet")]);
    expect(evidenceDirs(syncWorld(false), ["/extra"])).toEqual(["/extra"]);
  });

  test("reflections split across self and two peers reach the threshold and stage on the curator", async () => {
    const world = syncWorld(true);
    splitEvidence(world);
    const repo = syncedTarget(world);

    const report = await run(world, makeCfg({ threshold: 3 }), opts({ apply: true, chat: new FakeChat({ draft: skillDraft(PATTERN, QUOTE) }).fn }));

    expect(report.staged).toEqual([PATTERN]);
    expect(git.refExists(repo, `refs/heads/${branchName(world.name, PATTERN)}`)).toBe(true);
    const action = plan(world, makeCfg({ threshold: 3 })).actions.find((a) => a.pattern === PATTERN)!;
    expect(action.count).toBe(3);
    expect([...action.sources].sort()).toEqual([`laptop/2026-09-02-${PATTERN}-s-a`, `tablet/2026-09-03-${PATTERN}-s-b`, `2026-09-01-${PATTERN}-s-local`].sort());
  });

  test("the same tree on a non-curator does not stage", async () => {
    const world = syncWorld(false);
    splitEvidence(world);
    const repo = syncedTarget(world);

    await expect(run(world, makeCfg({ threshold: 3 }), opts({ apply: true, chat: new FakeChat({ draft: skillDraft(PATTERN, QUOTE) }).fn }))).rejects.toThrow(
      "curriculum apply runs on the sync curator unknown; this machine is desktop",
    );

    expect(git.refExists(repo, `refs/heads/${branchName(world.name, PATTERN)}`)).toBe(false);
    expect(plan(world, makeCfg({ threshold: 3 })).actions.find((a) => a.pattern === PATTERN)!.count).toBe(1);
  });

  test("the reject watermark counts peer reflections, so one new peer reflection does not clear it", async () => {
    // A curator publishes, and reject pulls origin first.
    const world = { ...syncWorld(true), remote: "push" as const };
    splitEvidence(world);
    const repo = syncedTarget(world);
    const origin = join(env.tmp, "origin.git");
    mkdirSync(origin, { recursive: true });
    git.git(origin, ["init", "-q", "--bare", "-b", "main"]);
    git.git(repo, ["remote", "add", "origin", origin]);
    git.git(repo, ["push", "-q", "origin", "main"]);
    const cfg = makeCfg({ threshold: 3 });
    await run(world, cfg, opts({ apply: true, chat: new FakeChat({ draft: skillDraft(PATTERN, QUOTE) }).fn }));

    const out = reject(world, cfg, PATTERN, { reviewedState: detail(world, cfg, PATTERN).reviewed_state });
    expect(out.rejected_at_count).toBe(3);

    peerReflection(world, "laptop", "2026-09-04", "s-c");
    const action = plan(world, cfg).actions.find((a) => a.pattern === PATTERN)!;
    expect(action.count).toBe(4);
    expect(action.watermark).toBe(3);
    expect(action.action).not.toBe("promote");
  });

  test("the run report names peer reflections the curator skipped, and a non-curator reports none", async () => {
    const curator = syncWorld(true);
    splitEvidence(curator);
    const bad = join(paths.syncDir(curator.name), "machines", "laptop", "reflections", "broken.md");
    writeFileSync(bad, "---\nid: broken\nPattern: verify-callsites\n");
    syncedTarget(curator);

    const report = await run(curator, makeCfg({ threshold: 3 }), opts({ apply: false }));
    expect(report.peer_problems).toEqual(["laptop/broken.md"]);

    const other = await run(syncWorld(false), makeCfg({ threshold: 3 }), opts({ apply: false }));
    expect(other.peer_problems).toEqual([]);
  });
});

const syncLine = (machine: string, row: number, body: Record<string, unknown>): string => JSON.stringify({ ...body, _src: { machine, row } });

function peerBatch(world: World, machine: string, stream: string, lines: string[]): string {
  const dir = join(paths.syncDir(world.name), "machines", machine, "events", stream);
  mkdirSync(dir, { recursive: true });
  const p = join(dir, "00000001.jsonl");
  writeFileSync(p, lines.map((l) => `${l}\n`).join(""));
  return p;
}

describe("a scorecard refine on the sync curator", () => {
  const REF = `rule:${PATTERN}`;
  const card = () => Scorecard.parse({ ref: REF, type: "rule", name: PATTERN, misfired: 1, human_bad: 1, helpful: 0, proposal: "refine", reason: "misfires" });

  /** A live managed rule. With `promotedAt` it has a dated revision, so the
   * scorecard needs delivery receipts; without one it has none to confirm. */
  function seedLive(world: World, promotedAt: string | null = null): string {
    const repo = syncedTarget(world);
    commitFile(repo, "RULES.md", `# Rules\n\n${RULE_START}\n- Run \`rg\` over the changed symbol before calling the change safe. ${ruleTag(PATTERN)}\n${RULE_END}\n`, "chore: rules");
    saveLedger(ledgerPath(world), {
      version: 1,
      entries: {
        [PATTERN]: { pattern: PATTERN, promoted_at_count: 17, rejected_at_count: 20, status: "promoted", artifact_type: "rule", served_by: { type: "rule", path: "RULES.md" }, last_updated: "2026-09-01T00:00:00Z", promoted_at: promotedAt, revised_at: null, revisions: 0, commit: null, feedback: null },
      },
    });
    commitFile(repo, "promotions.json", readFileSync(ledgerPath(world), "utf8"), "chore: ledger");
    return repo;
  }

  test("two peer complaints and no local ones ground the refine", async () => {
    const world = syncWorld(true);
    seedLive(world);
    const misfire = "It let me call the change safe before I ran rg over the changed symbol.";
    const note = "It skipped the graphify inventory on a wrapped consumer.";
    peerBatch(world, "laptop", "critic", [syncLine("laptop", 1, { ts: "2026-09-20T00:00:00Z", world: world.name, ref: REF, verdict: "misfired", reason: misfire, reflection_id: "r1" })]);
    peerBatch(world, "tablet", "human", [syncLine("tablet", 1, { ts: "2026-09-21T00:00:00Z", world: world.name, ref: REF, vote: "bad", note, session_id: null })]);
    const chat = new FakeChat({ draft: { artifact: ruleBody() } });

    const report = await run(world, makeCfg(), opts({ apply: true, chat: chat.fn, cards: [card()] }));

    expect(report.gated_out[PATTERN]).toBeUndefined();
    expect(chat.promptsFor("drafter")[0]).toContain(misfire);
    expect(chat.promptsFor("drafter")[0]).toContain(note);
  });

  test.skipIf(process.getuid?.() === 0)("an unreadable peer batch is a recorded scorecard error, not an empty scorecard set", async () => {
    const world = syncWorld(true);
    splitEvidence(world);
    syncedTarget(world);
    const batch = peerBatch(world, "laptop", "human", [syncLine("laptop", 1, { ts: "2026-09-21T00:00:00Z", world: world.name, ref: "rule:x", vote: "bad", note: "", session_id: null })]);
    chmodSync(batch, 0o000);
    try {
      const report = await run(world, makeCfg({ threshold: 3 }), opts({ apply: false }));
      expect(report.scorecard_error).toMatch(/peer batch events\/human\/00000001\.jsonl of machine "laptop" in world "default" cannot be read/);
      // The run still plans from reflections, as a local scorecard failure always did.
      expect(report.staged).toEqual([PATTERN]);

      const local = await run(syncWorld(false), makeCfg({ threshold: 3 }), opts({ apply: false }));
      expect(local.scorecard_error).toBeNull();
    } finally {
      chmodSync(batch, 0o644);
    }
  });

  /** A peer receipt batch holding one schema-valid receipt, made unreadable. */
  function unreadableReceipts(world: World): string {
    const ledger = JSON.parse(readFileSync(ledgerPath(world), "utf8")) as { entries: Record<string, PromotionEntry> };
    const token = managedRuleRevisions(managedRuleText(world), ledger.entries).get(PATTERN)?.token ?? `${PATTERN}:${"0".repeat(64)}`;
    const batch = peerBatch(world, "laptop", "openclaw_rule_deliveries", [syncLine("laptop", 1, { ts: "2026-09-21T00:00:00Z", world: world.name, session_id: "s1", revisions: [token] })]);
    chmodSync(batch, 0o000);
    return batch;
  }

  test.skipIf(process.getuid?.() === 0)("an unreadable peer receipt batch reaches the run report when a live revision needs receipts", async () => {
    const world = syncWorld(true);
    seedLive(world, "2026-09-01T00:00:00Z");
    expect(managedRuleRevisions(managedRuleText(world), (JSON.parse(readFileSync(ledgerPath(world), "utf8")) as { entries: Record<string, PromotionEntry> }).entries).size).toBe(1);
    const batch = unreadableReceipts(world);
    try {
      const report = await run(world, makeCfg(), opts({ apply: false }));
      expect(report.scorecard_error).toMatch(/peer batch events\/openclaw_rule_deliveries\/00000001\.jsonl of machine "laptop" in world "default" cannot be read/);

      const local = await run(syncWorld(false), makeCfg(), opts({ apply: false }));
      expect(local.scorecard_error).toBeNull();
    } finally {
      chmodSync(batch, 0o644);
    }
  });

  test.skipIf(process.getuid?.() === 0)("with no live revision the same unreadable receipt batch is never read", async () => {
    const world = syncWorld(true);
    seedLive(world);
    const batch = unreadableReceipts(world);
    try {
      const report = await run(world, makeCfg(), opts({ apply: false }));
      expect(report.scorecard_error).toBeNull();
    } finally {
      chmodSync(batch, 0o644);
    }
  });
});

describe("the tolerant wrappers resolve aliases by own key", () => {
  test("a pattern named constructor keeps its name with no aliases file", () => {
    const world = makeWorld();
    writeReflection(world.name, { id: "r-constructor", created: "2026-09-01" }, reflectionBody("constructor", "2026-09-01"));
    expect(reflections(world).map((r) => r.pattern)).toEqual(["constructor"]);
    expect(reflectionHeads(world).map((r) => r.pattern)).toEqual(["constructor"]);
  });
});
