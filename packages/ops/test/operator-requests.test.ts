// Operator requests through the real op registry: a refine or retire is
// persisted before it is acknowledged, even while the worker holds its lock,
// and is bound to the live_state digest the caller displayed.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { ledgerPath, paths, ReviewError, saveConfig, type PromotionEntry, type World } from "@sil/core";
import { branchName, git } from "@sil/curriculum";
import * as worker from "@sil/worker";
import { relinquishRequestWake } from "../../worker/src/requests.ts";
import { saveLedger } from "@sil/store";
import { invoke, setDeps, type Deps } from "../src/index.ts";
import { addReflections, cleanupEnv, commitFile, FakeChat, initTarget, makeCfg, makeWorld, skillBody, skillDraft, silEnv, type TestEnv } from "../../curriculum/test/fixtures.ts";

const PATTERN = "verify-callsites";

let env: TestEnv;
let spawned: string[][];
let restoreSpawn: () => void;
beforeEach(() => {
  env = silEnv();
  spawned = [];
  restoreSpawn = setDeps({
    spawn: ((cmd: string, args: readonly string[]) => {
      spawned.push([cmd, ...args]);
      return { pid: process.pid, unref: () => {} };
    }) as unknown as Deps["spawn"],
  });
});
afterEach(() => {
  restoreSpawn();
  cleanupEnv(env);
});

function entry(fields: Partial<PromotionEntry> & { pattern: string }): PromotionEntry {
  return {
    promoted_at_count: 0,
    rejected_at_count: 0,
    status: "promoted",
    artifact_type: "skill",
    served_by: { type: "skill", path: `skills/${fields.pattern}/SKILL.md` },
    last_updated: "2026-09-01T00:00:00Z",
    promoted_at: "2026-09-01T00:00:00Z",
    revised_at: null,
    revisions: 0,
    commit: null,
    feedback: null,
    ...fields,
  };
}

function seedLiveSkill(world: World): string {
  const repo = initTarget(world);
  commitFile(repo, `skills/${PATTERN}/SKILL.md`, skillBody(PATTERN), "chore: seed skill");
  saveLedger(ledgerPath(world), { version: 1, entries: { [PATTERN]: entry({ pattern: PATTERN }) } });
  commitFile(repo, "promotions.json", readFileSync(ledgerPath(world), "utf8"), "chore: ledger");
  return repo;
}

async function liveState(world: World): Promise<string> {
  const rows = (await invoke("router.inventory", { world: world.name })) as { pattern: string; live_state?: string }[];
  const row = rows.find((r) => r.pattern === PATTERN);
  expect(row?.live_state).toMatch(/^[0-9a-f]{64}$/);
  return row!.live_state!;
}

function holdWorkerLock(): () => void {
  const lock = new worker.Lock();
  lock.acquire();
  return () => lock.release();
}

const RID = "11111111-2222-4333-8444-555555555555";

describe("requests.* while the worker holds its lock", () => {
  test("baseline control: the synchronous router.retire is refused under the held lock", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const release = holdWorkerLock();
    try {
      await expect(invoke("router.retire", { world: world.name, pattern: PATTERN, confirm: true })).rejects.toThrow(ReviewError);
    } finally {
      release();
    }
  });

  test("requests.retire is persisted as queued before the lock is released", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    const release = holdWorkerLock();
    try {
      const out = (await invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: state, confirm: true })) as {
        request: { id: string; state: string; kind: string; live_state: string };
        duplicate: boolean;
        kicked: boolean;
      };
      expect(out.request).toMatchObject({ id: RID, state: "queued", kind: "retire", live_state: state });
      expect(out.duplicate).toBe(false);
      // A worker can hold the lock after its last drain, so a waiter is still needed.
      expect(out.kicked).toBe(true);
      expect(spawned[0]).toContain("--requests-only");
      // Still under the lock: a fresh read sees the same queued request.
      const listed = (await invoke("requests.list", { world: world.name })) as { requests: { id: string; state: string }[] };
      expect(listed.requests.map((r) => [r.id, r.state])).toEqual([[RID, "queued"]]);
    } finally {
      release();
    }
  });

  test("requests.refine is persisted with its instruction, and kicks a worker when none runs", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    const out = (await invoke("requests.refine", { world: world.name, request_id: RID, pattern: PATTERN, live_state: state, instruction: "tighten it" })) as {
      request: { state: string; kind: string; instruction?: string };
      kicked: boolean;
    };
    expect(out.request).toMatchObject({ state: "queued", kind: "refine", instruction: "tighten it" });
    expect(out.kicked).toBe(true);
    expect(spawned).toHaveLength(1);
    expect(spawned[0]).toContain("--once");
  });
});

describe("requests.* worker execution", () => {
  test("concurrent submissions share one detached waiter across worlds", async () => {
    const worlds = [makeWorld(), makeWorld({ name: "other" })];
    saveConfig(makeCfg({ worlds }));
    for (const world of worlds) seedLiveSkill(world);
    const states = await Promise.all(worlds.map(liveState));
    expect(states[0]).not.toBe(states[1]);
    const cli = fileURLToPath(new URL("../../../apps/cli/src/main.ts", import.meta.url));
    const exits: Promise<unknown[]>[] = [];
    const restore = setDeps({ spawn: ((_: string, args: readonly string[]) => {
      const child = spawn(process.execPath, [cli, ...args.slice(args.indexOf("worker"))], { env: { ...process.env }, stdio: "ignore" });
      exits.push(once(child, "exit"));
      return child;
    }) as Deps["spawn"] });
    const release = holdWorkerLock();
    try {
      const submissions = await Promise.all(worlds.map((world, i) => invoke("requests.retire", {
        world: world.name, pattern: PATTERN, request_id: RID, confirm: true, live_state: states[i],
      }))) as { kicked: boolean; request: { state: string } }[];
      expect(submissions.map((r) => [r.kicked, r.request.state])).toEqual([[true, "queued"], [false, "queued"]]);
      expect(exits).toHaveLength(1);
    } finally {
      release();
      restore();
      expect(await Promise.all(exits)).toEqual([[0, null]]);
    }
    for (const world of worlds) {
      expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done", world: world.name }] });
    }
    expect(existsSync(join(paths.stateDir(), "requests", ".wake.pid"))).toBe(false);
  });

  test("a submission between the idle check and waiter relinquish survives shutdown", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    expect(worker.wakeOperatorRequests(() => process.pid)).toBe(true);
    expect(worker.listOperatorRequests(world.name)).toEqual([]);
    const pending = await invoke("requests.retire", { world: world.name, pattern: PATTERN, request_id: RID, confirm: true, live_state: state });
    expect(pending).toMatchObject({ kicked: false, request: { state: "queued" } });
    expect(relinquishRequestWake(() => worker.listOperatorRequests(world.name).some((row) => row.state === "queued"))).toBe(false);
    await worker.runOnce(undefined, { requestsOnly: true });
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done" }] });
    expect(existsSync(join(paths.stateDir(), "requests", ".wake.pid"))).toBe(false);
  });

  test("same request UUID in shared repo history does not acknowledge another world", async () => {
    const repo = join(env.tmp, "shared");
    const worlds = [makeWorld({ target: repo }), makeWorld({ name: "other", target: repo })];
    saveConfig(makeCfg({ worlds }));
    const [first, second] = worlds as [World, World];
    seedLiveSkill(first);
    const submit = async (world: World) => invoke("requests.retire", { world: world.name, pattern: PATTERN, request_id: RID, confirm: true, live_state: await liveState(world) });
    await submit(first);
    await submit(second);
    await worker.runOnce(undefined, { worldName: first.name, requestsOnly: true });
    await invoke("skill.accept", { world: first.name, pattern: PATTERN,
      reviewed_state: (await invoke("review.detail", { world: first.name, pattern: PATTERN }) as { reviewed_state: string }).reviewed_state });
    const path = join(paths.stateDir(), "requests", second.name, `${RID}.json`);
    const queued = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify({ ...queued, state: "running", attempts: 1 }));
    await worker.runOnce(undefined, { worldName: second.name, requestsOnly: true });
    expect(await invoke("requests.list", { world: first.name })).toMatchObject({ requests: [{ id: RID, state: "done" }] });
    expect(await invoke("requests.list", { world: second.name })).toMatchObject({ requests: [{ id: RID, state: "stale" }] });
  });

  test("request storage rejects malformed path arguments before touching disk", () => {
    const root = join(paths.stateDir(), "requests");
    expect(worker.listOperatorRequests("default")).toEqual([]);
    expect(() => worker.listOperatorRequests("../invalid")).toThrow();
    expect(() => worker.cancelOperatorRequest("default", "../invalid")).toThrow();
    expect(existsSync(root)).toBe(false);
  });
  test("stages retirement without changing what is live", async () => {
    const world = makeWorld();
    const repo = seedLiveSkill(world);
    const base = git.git(repo, ["rev-parse", "HEAD"]);
    const release = holdWorkerLock();
    try {
      await invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: await liveState(world), confirm: true });
    } finally {
      release();
    }
    await worker.runOnce(undefined, { reflect: false, curriculum: false });
    const branch = branchName(world.name, PATTERN);
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done", result: { pattern: PATTERN, branch } }] });
    expect(git.git(repo, ["rev-parse", "HEAD"])).toBe(base);
    expect(git.git(repo, ["log", "-1", "--format=%B", branch])).toContain(`Sil-Request: ${RID}`);
    expect(git.git(repo, ["diff", "--name-status", base, branch])).toContain(`D\tskills/${PATTERN}/SKILL.md`);
  });

  test("a queued refine stages the requested draft even with auto-merge configured", async () => {
    const world = makeWorld();
    const repo = seedLiveSkill(world);
    const base = git.git(repo, ["rev-parse", "HEAD"]);
    addReflections(world, PATTERN, 3);
    const instruction = "Mention the graphify inventory explicitly before shipping.";
    const quote = "run `rg` across every call site and read the graphify inventory before shipping";
    const chat = new FakeChat({ draft: skillDraft(PATTERN, quote) });
    await invoke("requests.refine", { world: world.name, request_id: RID, pattern: PATTERN, live_state: await liveState(world), instruction });
    await worker.runOnce(makeCfg({ auto_merge: true }), { requestsOnly: true, chat: chat.fn });
    const branch = branchName(world.name, PATTERN);
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done", result: { pattern: PATTERN, branch } }] });
    expect(git.git(repo, ["rev-parse", "HEAD"])).toBe(base);
    expect(git.git(repo, ["log", "-1", "--format=%B", branch])).toContain(`Sil-Request: ${RID}`);
    expect(git.git(repo, ["show", `${branch}:skills/${PATTERN}/SKILL.md`])).toContain(quote);
  });

  test("a replacement process acknowledges an already staged request without a second commit", async () => {
    const world = makeWorld();
    const repo = seedLiveSkill(world);
    await invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: await liveState(world), confirm: true });
    await worker.runOnce(undefined, { requestsOnly: true });
    const branch = branchName(world.name, PATTERN);
    const staged = git.git(repo, ["rev-parse", branch]);
    const path = join(paths.stateDir(), "requests", world.name, `${RID}.json`);
    const { result: _result, ...row } = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify({ ...row, state: "running" }));

    const cli = fileURLToPath(new URL("../../../apps/cli/src/main.ts", import.meta.url));
    const replacement = Bun.spawnSync([process.execPath, cli, "worker", "--once", "--requests-only", "--world", world.name], {
      env: { ...process.env }, stdout: "pipe", stderr: "pipe", timeout: 5000,
    });
    expect({ exit: replacement.exitCode, stderr: replacement.stderr.toString() }).toEqual({ exit: 0, stderr: "" });
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done", attempts: 2, result: { pattern: PATTERN, branch } }] });
    expect(git.git(repo, ["rev-parse", branch])).toBe(staged);
    await invoke("skill.accept", { world: world.name, pattern: PATTERN,
      reviewed_state: (await invoke("review.detail", { world: world.name, pattern: PATTERN }) as { reviewed_state: string }).reviewed_state });
    writeFileSync(path, JSON.stringify({ ...row, state: "running" }));
    await worker.runOnce(undefined, { requestsOnly: true });
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ state: "done", result: { disposition: "merged", commit: staged } }] });
  });

  test("the requests-only CLI waits for a lock held after the last drain", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const release = holdWorkerLock();
    let child: ReturnType<typeof Bun.spawn> | undefined;
    try {
      await invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: await liveState(world), confirm: true });
      const cli = fileURLToPath(new URL("../../../apps/cli/src/main.ts", import.meta.url));
      child = Bun.spawn([process.execPath, cli, "worker", "--once", "--requests-only", "--world", world.name], {
        env: { ...process.env }, stdout: "ignore", stderr: "inherit", timeout: 5000,
      });
      const result = await Promise.race([child.exited, Bun.sleep(800).then(() => "waiting")]);
      expect(result).toBe("waiting");
      expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "queued" }] });
    } finally {
      release();
    }
    expect(await child!.exited).toBe(0);
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "done" }] });
  });

  test("a changed body makes the queued retirement stale", async () => {
    const world = makeWorld();
    const repo = seedLiveSkill(world);
    await invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: await liveState(world), confirm: true });
    commitFile(repo, `skills/${PATTERN}/SKILL.md`, `${skillBody(PATTERN)}\nUpdated revision.\n`, "chore: replace live skill");
    await worker.runOnce(undefined, { reflect: false, curriculum: false });
    expect(await invoke("requests.list", { world: world.name })).toMatchObject({ requests: [{ id: RID, state: "stale" }] });
    expect(await invoke("review.queue", { world: world.name })).toEqual([]);
  });
});

describe("requests.* validation and idempotence", () => {
  test("live_state is required: the server never guesses the version", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    await expect(invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, confirm: true })).rejects.toThrow();
    await expect(invoke("requests.refine", { world: world.name, request_id: RID, pattern: PATTERN })).rejects.toThrow();
    const listed = (await invoke("requests.list", { world: world.name })) as { requests: unknown[] };
    expect(listed.requests).toEqual([]);
  });

  test("retire still needs confirm: true", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    await expect(invoke("requests.retire", { world: world.name, request_id: RID, pattern: PATTERN, live_state: state })).rejects.toThrow();
  });

  test("same id and body returns the existing request; same id, other body is refused", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    const body = { world: world.name, request_id: RID, pattern: PATTERN, live_state: state, instruction: "a" };
    await invoke("requests.refine", body);
    const again = (await invoke("requests.refine", body)) as { duplicate: boolean; kicked: boolean; request: { id: string } };
    expect(again).toMatchObject({ duplicate: true, kicked: false, request: { id: RID } });
    expect(spawned).toHaveLength(1);
    await expect(invoke("requests.refine", { ...body, instruction: "b" })).rejects.toThrow(/request id .* already used/);
    const listed = (await invoke("requests.list", { world: world.name })) as { requests: unknown[] };
    expect(listed.requests).toHaveLength(1);
  });

  test("cancel works from queued only", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    await invoke("requests.refine", { world: world.name, request_id: RID, pattern: PATTERN, live_state: state });
    const cancelled = (await invoke("requests.cancel", { world: world.name, request_id: RID })) as { request: { state: string } };
    expect(cancelled.request.state).toBe("cancelled");
    await expect(invoke("requests.cancel", { world: world.name, request_id: RID })).rejects.toThrow(/not queued/);
  });

  test("a malformed request file is a read error, never an empty or partial list", async () => {
    const world = makeWorld();
    seedLiveSkill(world);
    const state = await liveState(world);
    await invoke("requests.refine", { world: world.name, request_id: RID, pattern: PATTERN, live_state: state });
    // Positive control: the valid file lists.
    expect(((await invoke("requests.list", { world: world.name })) as { requests: unknown[] }).requests).toHaveLength(1);
    const dir = join(paths.stateDir(), "requests", world.name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "99999999-2222-4333-8444-555555555555.json"), "{not json", "utf8");
    await expect(invoke("requests.list", { world: world.name })).rejects.toThrow(/operator request/);
  });
});
