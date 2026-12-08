// On a world's sync curator, curriculum counts other machines' reflections as
// evidence; a non-curator counts only its own.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { paths, type World } from "@sil/core";
import { branchName, evidenceDirs, git, plan, run, type RunOptions } from "@sil/curriculum";
import { reject } from "../../review/src/index.ts";
import {
  cleanupEnv,
  FakeChat,
  fakeGateRunner,
  initTarget,
  installFakeNudge,
  makeCfg,
  makeWorld,
  reflectionBody,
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
    const repo = initTarget(world);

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
    const repo = initTarget(world);

    const report = await run(world, makeCfg({ threshold: 3 }), opts({ apply: true, chat: new FakeChat({ draft: skillDraft(PATTERN, QUOTE) }).fn }));

    expect(report.staged).toEqual([]);
    expect(git.refExists(repo, `refs/heads/${branchName(world.name, PATTERN)}`)).toBe(false);
    expect(plan(world, makeCfg({ threshold: 3 })).actions.find((a) => a.pattern === PATTERN)!.count).toBe(1);
  });

  test("the reject watermark counts peer reflections, so one new peer reflection does not clear it", async () => {
    const world = syncWorld(true);
    splitEvidence(world);
    initTarget(world);
    const cfg = makeCfg({ threshold: 3 });
    await run(world, cfg, opts({ apply: true, chat: new FakeChat({ draft: skillDraft(PATTERN, QUOTE) }).fn }));

    const out = reject(world, cfg, PATTERN);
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
    initTarget(curator);

    const report = await run(curator, makeCfg({ threshold: 3 }), opts({ apply: false }));
    expect(report.peer_problems).toEqual(["laptop/broken.md"]);

    const other = await run(syncWorld(false), makeCfg({ threshold: 3 }), opts({ apply: false }));
    expect(other.peer_problems).toEqual([]);
  });
});
