// sil sync on two simulated machines (each its own config, state and data dir
// and clone) against a local bare origin, plus the worker pass on a synced world.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { Config, GitError, loadConfig, paths, saveConfig } from "@sil/core";
import { git } from "@sil/curriculum";
import * as review from "@sil/review";
import { appendRecord, closeState } from "@sil/statedb";
import { readSyncState } from "@sil/sync";
import * as worker from "@sil/worker";
import { hostSlug } from "../src/commands/sync.ts";
import { run } from "../src/main.ts";

const W = "default";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM"];

interface Machine {
  id: string;
  root: string;
  target: string;
}

let tmp: string;
let origin: string;
let seed: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-cli-sync-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) process.env[k] = join(tmp, "no-machine", k.toLowerCase());
  delete process.env["CLAUDE_PLUGIN_ROOT"];
  const gitconfig = join(tmp, "gitconfig");
  writeFileSync(gitconfig, "[user]\n\tname = sync test\n\temail = sync@test.local\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n");
  process.env["GIT_CONFIG_GLOBAL"] = gitconfig;
  writeFileSync(join(tmp, "gitconfig-system"), "");
  process.env["GIT_CONFIG_SYSTEM"] = join(tmp, "gitconfig-system");

  origin = join(tmp, "origin.git");
  mkdirSync(origin);
  git.git(origin, ["init", "-q", "--bare", "-b", "main"]);
  seed = join(tmp, "seed");
  mkdirSync(seed);
  git.git(seed, ["init", "-q", "-b", "main"]);
  writeFileSync(join(seed, "RULES.md"), "# rules\n");
  git.git(seed, ["add", "RULES.md"]);
  git.git(seed, ["commit", "-q", "-m", "seed"]);
  git.git(seed, ["remote", "add", "origin", origin]);
  git.git(seed, ["push", "-q", "origin", "main"]);
});

afterEach(() => {
  review.setPullProbe(null);
  closeState();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

/** A machine with a clone of origin as the world's target and a config naming it. */
function machine(id: string, target?: string): Machine {
  const root = join(tmp, id);
  mkdirSync(root, { recursive: true });
  const m = { id, root, target: target ?? join(root, "target") };
  if (target === undefined) git.git(root, ["clone", "-q", origin, m.target]);
  use(m);
  const cfg = Config.parse({ worlds: [{ name: W, target: m.target, remote: "push" }] });
  cfg.worker.auto_kick = false;
  saveConfig(cfg);
  return m;
}

function use(m: Machine): void {
  closeState();
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) process.env[k] = join(m.root, k.toLowerCase());
}

interface Ran {
  code: number;
  out: string;
  err: string;
}

async function sil(args: string[]): Promise<Ran> {
  const out: string[] = [];
  const err: string[] = [];
  const log = console.log;
  const error = console.error;
  const write = process.stderr.write.bind(process.stderr);
  console.log = (...a: unknown[]) => void out.push(a.join(" "));
  console.error = (...a: unknown[]) => void err.push(a.join(" "));
  process.stderr.write = ((chunk: string | Uint8Array) => {
    err.push(chunk.toString());
    return true;
  }) as typeof process.stderr.write;
  try {
    const code = await run(args);
    return { code, out: out.join("\n"), err: err.join("\n") };
  } finally {
    console.log = log;
    console.error = error;
    process.stderr.write = write;
  }
}

const world = () => loadConfig().worlds.find((w) => w.name === W)!;

/** Push a new commit to origin's default branch from the seed clone. */
function advanceOrigin(rel: string): string {
  writeFileSync(join(seed, rel), `${rel}\n`);
  git.git(seed, ["add", rel]);
  git.git(seed, ["commit", "-q", "-m", `add ${rel}`]);
  git.git(seed, ["push", "-q", "origin", "main"]);
  return git.git(seed, ["rev-parse", "HEAD"]);
}

describe("sil sync enable", () => {
  test("fills machine_id from the host name slug and records origin's default branch", async () => {
    expect(hostSlug("Mariusz-MacBook-Pro.local")).toBe("mariusz-macbook-pro");
    expect(hostSlug("--Build_Box 7--")).toBe("build-box-7");
    const m = machine("laptop");
    const r = await sil(["sync", "enable", "--world", W]);
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(world().sync).toEqual({ enabled: true, machine_id: hostSlug(hostname()), push_interval_minutes: 30, curator: false });
    // A synced read needs the ready branch; enable's pull recorded it.
    expect(git.readOriginHead(m.target)).toBe("main");
    expect(readdirSync(join(paths.syncDir(W), "machines"))).toEqual([hostSlug(hostname())]);
  });

  test("refuses a target whose history is unrelated to origin's, naming clone, and leaves the config alone", async () => {
    const own = join(tmp, "own-target");
    mkdirSync(own);
    git.git(own, ["init", "-q", "-b", "main"]);
    writeFileSync(join(own, "RULES.md"), "# mine\n");
    git.git(own, ["add", "RULES.md"]);
    git.git(own, ["commit", "-q", "-m", "mine"]);
    git.git(own, ["remote", "add", "origin", origin]);
    machine("desk", own);
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "desk"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("unrelated to origin's main");
    expect(r.err).toContain("clone origin into");
    expect(world().sync).toBeUndefined();
  });

  test("--curator refuses while another machine is the curator with pending proposals", async () => {
    const a = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    git.git(a.target, ["branch", "curriculum/default/some-pattern"]);
    expect((await sil(["sync", "now"])).code).toBe(0);

    machine("b");
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "b", "--curator"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("machine a is the curator with pending proposals (curriculum/default/some-pattern)");
    expect(world().sync).toBeUndefined();
    // Not as curator, the same machine joins.
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
  });
});

describe("sil sync round trip", () => {
  test("two machines exchange data through origin and pull the default branch", async () => {
    const a = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    appendRecord("usage_events", { ts: "2026-12-08T10:00:00.000Z", world: W, session_id: "s1", artifact: "skill:x" });
    const pushed = await sil(["sync", "now", "--world", W]);
    expect(pushed.err).toBe("");
    expect(pushed.code).toBe(0);
    expect(pushed.out).toContain(`${W}: push: pushed`);
    expect(git.git(origin, ["ls-tree", "-r", "--name-only", "sil-data"])).toContain("machines/a/events/usage_events/00000001.jsonl");

    const b = machine("b");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    const tip = advanceOrigin("NEW.md");
    const now = await sil(["sync", "now"]);
    expect(now.code).toBe(0);
    expect(git.git(b.target, ["rev-parse", "HEAD"])).toBe(tip);
    expect(git.git(origin, ["ls-tree", "-r", "--name-only", "sil-data"])).toContain("machines/b/MACHINE.json");

    const status = JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] };
    const report = status.worlds[0]!;
    expect(report["machine_id"]).toBe("b");
    expect(report["peers"]).toEqual([expect.objectContaining({ id: "a", curator: true, pending_proposals: [], problem: null })]);
    expect(report["last_pull_result"]).toEqual(expect.objectContaining({ pulled: true, to: tip }));

    use(a);
    expect((await sil(["sync", "now"])).code).toBe(0);
    expect(readdirSync(join(paths.syncDir(W), "machines")).sort()).toEqual(["a", "b"]);
    expect(git.git(a.target, ["rev-parse", "HEAD"])).toBe(tip);
    const line = await sil(["status"]);
    expect(line.out).toContain("  sync: machine=a (curator)");
    expect(line.out).toContain("peers=1");
  });

  test("status --json has one report per synced world with every field", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    const r = await sil(["sync", "status", "--json"]);
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.out) as { worlds: Record<string, unknown>[] };
    expect(parsed.worlds).toHaveLength(1);
    expect(Object.keys(parsed.worlds[0]!).sort()).toEqual(
      [
        "curator", "enabled", "errors", "exported", "last_export", "last_fetch", "last_pull", "last_pull_result", "last_push",
        "machine_id", "peers", "pull_error", "quarantined", "world", "worldless",
      ].sort(),
    );
    expect(parsed.worlds[0]).toEqual(
      expect.objectContaining({
        world: W,
        enabled: true,
        machine_id: "a",
        curator: false,
        errors: { tree: null, export: null, push: null, fetch: null },
        pull_error: null,
        peers: [],
      }),
    );
    expect(parsed.worlds[0]!["last_pull_result"]).toEqual(expect.objectContaining({ pulled: false, reason: null, ready_error: null, kept: [] }));

    expect((await sil(["sync", "disable", "--world", W])).code).toBe(0);
    expect(JSON.parse((await sil(["sync", "status", "--json"])).out)).toEqual({ worlds: [] });
    expect(JSON.parse((await sil(["sync", "status", "--world", W, "--json"])).out)).toEqual({ worlds: [{ enabled: false, world: W }] });
  });
});

describe("worker pass on a synced world", () => {
  test("a non-curator syncs and skips curriculum without an error", async () => {
    machine("b");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    const summary = await worker.runOnce(loadConfig(), { reflect: false });
    expect(summary.sync?.[W]?.errors).toEqual({});
    expect(summary.sync?.[W]?.done.export).toBeDefined();
    expect(summary.curriculum).toEqual({});
  });

  test("a pull that throws GitError becomes pull_error and the steps after it still run", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    review.setPullProbe(() => {
      throw new GitError("probe broke the pull");
    });
    const summary = await worker.runOnce(loadConfig(), { reflect: false });
    expect(summary.sync?.[W]?.errors).toEqual({ pull: "probe broke the pull" });
    expect(summary.sync?.[W]?.done.push).toBeDefined();
    expect(readSyncState(W).pull_error).toBe("probe broke the pull");
    // The pass went on: it finished and recorded its run, sync result included.
    const status = worker.status(W);
    expect(status.last_run).not.toBeNull();
    expect(status.last_summary?.sync?.[W]?.errors).toEqual({ pull: "probe broke the pull" });
    expect((await sil(["sync", "status", "--json"])).out).toContain('"pull_error": "probe broke the pull"');
  });
});
