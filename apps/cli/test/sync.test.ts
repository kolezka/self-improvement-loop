// sil sync on two simulated machines (each its own config, state and data dir
// and clone) against a local bare origin, plus the worker pass on a synced world.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { Config, GitError, loadConfig, paths, saveConfig } from "@sil/core";
import { git } from "@sil/curriculum";
import * as review from "@sil/review";
import { appendRecord, closeState } from "@sil/statedb";
import { readSyncState, setGitVersionProbe } from "@sil/sync";
import * as worker from "@sil/worker";
import { hostSlug } from "../src/commands/sync.ts";
import { run } from "../src/main.ts";

const W = "default";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM", "GIT_SSH_COMMAND"];
const P = "verify-callsites";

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
  delete process.env["GIT_SSH_COMMAND"];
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
function advanceOrigin(rel: string, text = `${rel}\n`): string {
  mkdirSync(join(seed, rel, ".."), { recursive: true });
  writeFileSync(join(seed, rel), text);
  git.git(seed, ["add", rel]);
  git.git(seed, ["commit", "-q", "-m", `add ${rel}`]);
  git.git(seed, ["push", "-q", "origin", "main"]);
  return git.git(seed, ["rev-parse", "HEAD"]);
}

const ledger = (status: string): string => `${JSON.stringify({ version: 1, entries: { [P]: { pattern: P, status, artifact_type: "skill" } } }, null, 2)}\n`;
const skillLink = (m: Machine): string => join(m.root, "claude_config_dir", "skills", P);

/** Promote a skill on origin's default branch, as an accept on the curator would. */
function promoteOnOrigin(): void {
  advanceOrigin(`skills/${P}/SKILL.md`, `---\nname: ${P}\ndescription: Use when a change touches a shared symbol.\n---\n\nRun rg over every call site.\n`);
  advanceOrigin("promotions.json", ledger("promoted"));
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

  test("a second machine with the same hostname is refused at the default id, naming --machine-id, and joins with its own id", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W])).code).toBe(0);
    expect((await sil(["sync", "now"])).code).toBe(0);

    machine("b");
    const r = await sil(["sync", "enable", "--world", W]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`machine_id "${hostSlug(hostname())}" of world "${W}" is claimed in sil-data by another machine`);
    expect(r.err).toContain(`sil sync enable --world ${W} --machine-id <slug>`);
    expect(world().sync).toBeUndefined();
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    expect(world().sync?.machine_id).toBe("b");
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
        "curator", "curator_conflict", "enabled", "errors", "exported", "last_export", "last_fetch", "last_pull", "last_pull_result", "last_push",
        "local_export_quarantined", "machine_id", "peer_reflection_problems", "peers", "pull_detail", "pull_error", "pull_outcome",
        "world", "worldless",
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
        pull_outcome: "ok",
        pull_detail: null,
        peers: [],
        curator_conflict: null,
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

describe("a second curator set by hand", () => {
  test("the older curator records the problem, shows it in status, and skips curriculum for the pass; the newer one sees none", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    expect((await sil(["sync", "now"])).code).toBe(0);

    machine("b");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    // The operator edits config.yaml instead of demoting a first.
    const cfg = loadConfig();
    saveConfig(Config.parse({ ...cfg, worlds: cfg.worlds.map((w) => ({ ...w, sync: { ...w.sync!, curator: true } })) }));
    await new Promise((r) => setTimeout(r, 5));
    expect((await sil(["sync", "now"])).code).toBe(0);
    expect((await sil(["sync", "status", "--json"])).out).not.toContain("another curator");

    use({ id: "a", root: join(tmp, "a"), target: join(tmp, "a", "target") });
    const summary = await worker.runOnce(loadConfig(), { reflect: false });
    const problem = "another curator: b; demote one";
    expect(summary.sync?.[W]?.errors).toEqual({ curator: problem });
    expect(summary.curriculum).toEqual({ [W]: { skipped: problem } });
    const r = await sil(["sync", "status"]);
    expect(r.out).toContain(`error: curator: ${problem}`);
    expect((await sil(["status"])).out).toContain(`errors: curator: ${problem}`);
  });
});

describe("enable establishes readiness before it writes the config", () => {
  test("a dirty checkout leaves the config unchanged and exits 1", async () => {
    const m = machine("a");
    writeFileSync(join(m.target, "RULES.md"), "# edited\n");
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "a"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("sync not enabled for world default");
    expect(r.err).toContain("uncommitted changes in RULES.md");
    expect(world().sync).toBeUndefined();
    expect(git.readOriginHead(m.target)).toBeNull();
  });

  test("a ready ref left by an earlier enable does not make a refused one succeed", async () => {
    const m = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    expect((await sil(["sync", "disable", "--world", W])).code).toBe(0);
    expect(git.readOriginHead(m.target)).toBe("main");
    writeFileSync(join(m.target, "RULES.md"), "# edited\n");
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "a"]);
    expect(r.code).toBe(1);
    expect(world().sync?.enabled).toBe(false);
  });

  test("a fresh clone at origin's tip gets its promoted skills linked", async () => {
    promoteOnOrigin();
    const m = machine("a");
    expect(existsSync(skillLink(m))).toBe(false);
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "a"]);
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(lstatSync(skillLink(m)).isSymbolicLink()).toBe(true);
  });

  test("--curator refuses while another machine claims the curator role, even with nothing pending", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    expect((await sil(["sync", "now"])).code).toBe(0);
    machine("b");
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "b", "--curator"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("machine a is the curator; demote it first");
    expect(world().sync).toBeUndefined();
  });

  test("a credential in what origin writes is masked", async () => {
    const m = machine("a");
    const ssh = join(tmp, "fake-ssh");
    writeFileSync(ssh, "#!/bin/sh\necho 'fatal: could not read from ssh://git:hunter2pass@example.invalid/repo.git' >&2\nexit 128\n");
    chmodSync(ssh, 0o755);
    process.env["GIT_SSH_COMMAND"] = ssh;
    git.git(m.target, ["remote", "set-url", "origin", "ssh://git:hunter2pass@example.invalid/repo.git"]);
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "a"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("git ls-remote --symref origin HEAD: fatal: could not read from origin");
    expect(r.err).not.toContain("hunter2pass");
  });
});

describe("pull outcomes", () => {
  test("a blocked pull fails sync now and shows as blocked in status and the status line", async () => {
    const m = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    advanceOrigin("NEW.md");
    writeFileSync(join(m.target, "RULES.md"), "# edited\n");
    const r = await sil(["sync", "now"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("default: error: pull blocked: uncommitted changes in RULES.md");
    const report = (JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!;
    expect(report["pull_outcome"]).toBe("blocked");
    expect(report["pull_detail"]).toBe("uncommitted changes in RULES.md");
    expect((await sil(["status"])).out).toContain("errors: pull blocked: uncommitted changes in RULES.md");
  });

  test("an incomplete reconciliation fails sync now and shows as incomplete", async () => {
    promoteOnOrigin();
    const m = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    // A real dir where the link was: retiring the skill must leave it alone.
    rmSync(skillLink(m));
    mkdirSync(skillLink(m));
    rmSync(join(seed, "skills"), { recursive: true });
    git.git(seed, ["add", "-A", "skills"]);
    advanceOrigin("promotions.json", ledger("retired"));
    const r = await sil(["sync", "now"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("pull incomplete: ");
    expect(r.err).toContain("not a symlink; never removed");
    const report = (JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!;
    expect(report["pull_outcome"]).toBe("incomplete");
  });

  test("a clean pull is ok and sync now exits 0", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    advanceOrigin("NEW.md");
    const r = await sil(["sync", "now"]);
    expect(r.code).toBe(0);
    expect((JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!["pull_outcome"]).toBe("ok");
  });
});

describe("peer evidence and the sync tree root", () => {
  test("status reports each peer's readable and malformed lines apart from the local export quarantine", async () => {
    const a = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    machine("b");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    appendRecord("usage_events", { ts: "2026-12-08T10:00:00.000Z", world: W, session_id: "s1", artifact: "skill:x" });
    expect((await sil(["sync", "now"])).code).toBe(0);
    use(a);
    expect((await sil(["sync", "now"])).code).toBe(0);
    writeFileSync(join(paths.syncDir(W), "machines", "b", "events", "usage_events", "00000099.jsonl"), "not json\n");
    const report = (JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!;
    const peers = report["peers"] as Record<string, unknown>[];
    expect(peers.map((p) => p["id"])).toEqual(["b"]);
    expect((peers[0]!["events"] as Record<string, unknown>)["usage_events"]).toEqual({ readable: 1, bad: 1 });
    expect(Object.values(report["local_export_quarantined"] as Record<string, number>).every((n) => n === 0)).toBe(true);
    expect((await sil(["sync", "status"])).out).toContain("    usage_events: 1 readable, 1 malformed");
  });

  test("a linked sync dir or machines dir is refused, not followed", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    const dir = paths.syncDir(W);
    const moved = join(tmp, "moved-sync");
    renameSync(dir, moved);
    symlinkSync(moved, dir);
    const r = await sil(["sync", "status"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("the sync dir is a symlink");
    rmSync(dir);
    renameSync(moved, dir);
    const machines = join(dir, "machines");
    renameSync(machines, join(tmp, "moved-machines"));
    symlinkSync(join(tmp, "moved-machines"), machines);
    expect((await sil(["sync", "status"])).err).toContain("the sync machines dir is a symlink");
  });
});

describe("worker loop", () => {
  test("each tick reads the config again: a disable between ticks stops the sync pass", async () => {
    machine("b");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "b"])).code).toBe(0);
    const synced: boolean[] = [];
    await worker.loop(undefined, 0, {
      maxTicks: 2,
      afterTick: async (summary, tick) => {
        synced.push(summary.sync !== undefined && Object.hasOwn(summary.sync, W));
        if (tick === 0) expect((await sil(["sync", "disable", "--world", W])).code).toBe(0);
      },
    });
    expect(synced).toEqual([true, false]);
  });
});

describe("fix round 2", () => {
  test("a link dir that cannot be listed on the first pull: neither ready ref, config unchanged, exit 1", async () => {
    promoteOnOrigin();
    const m = machine("a");
    const dir = join(m.root, "claude_config_dir", "skills");
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o000);
    let r: Ran;
    try {
      r = await sil(["sync", "enable", "--world", W, "--machine-id", "a"]);
    } finally {
      chmodSync(dir, 0o755);
    }
    expect(r.code).toBe(1);
    expect(r.err).toContain("EACCES");
    expect(world().sync).toBeUndefined();
    expect(git.readOriginHead(m.target)).toBeNull();
    expect(git.readReadyTip(m.target)).toBeNull();
  });

  test("a fallback reconciliation that finishes cleanly is ok: sync now exits 0 and the stale link is gone", async () => {
    const m = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    // The remembered tip names a commit whose ledger cannot be parsed.
    writeFileSync(join(tmp, "broken-ledger"), "{ not json");
    const brokenBlob = git.git(m.target, ["hash-object", "-w", join(tmp, "broken-ledger")]);
    const idx = join(tmp, "broken-index");
    const env = { ...process.env, GIT_INDEX_FILE: idx };
    Bun.spawnSync(["git", "read-tree", "HEAD"], { cwd: m.target, env });
    Bun.spawnSync(["git", "update-index", "--add", "--cacheinfo", `100644,${brokenBlob},promotions.json`], { cwd: m.target, env });
    const t = Bun.spawnSync(["git", "write-tree"], { cwd: m.target, env }).stdout.toString().trim();
    const broken = git.git(m.target, ["commit-tree", t, "-p", "HEAD", "-m", "broken ledger"]);
    git.git(m.target, ["update-ref", git.READY_TIP_REF, broken]);
    // An owned link the new commit does not serve.
    mkdirSync(join(m.target, "skills", "stale-skill"), { recursive: true });
    const stale = join(m.root, "claude_config_dir", "skills", "stale-skill");
    mkdirSync(join(stale, ".."), { recursive: true });
    symlinkSync(join(m.target, "skills", "stale-skill"), stale);
    const tip = advanceOrigin("NEW.md");

    const r = await sil(["sync", "now"]);
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    expect(r.out).toContain("pull note: fallback reconciliation");
    expect(existsSync(stale)).toBe(false);
    expect(git.readReadyTip(m.target)).toBe(tip);
    expect((JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!["pull_outcome"]).toBe("ok");
  });

  test("a peer named constructor counts as a number, and a peer without a claim still shows its event counts", async () => {
    machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a", "--curator"])).code).toBe(0);
    const dir = join(paths.syncDir(W), "machines", "constructor", "events", "usage_events");
    mkdirSync(dir, { recursive: true });
    const line = { ts: "2026-12-08T10:00:00.000Z", world: W, session_id: "s1", artifact: "skill:x", _src: { machine: "constructor", row: 1 } };
    writeFileSync(join(dir, "00000001.jsonl"), `${JSON.stringify(line)}\n`);
    const report = (JSON.parse((await sil(["sync", "status", "--json"])).out) as { worlds: Record<string, unknown>[] }).worlds[0]!;
    const peer = (report["peers"] as Record<string, unknown>[]).find((p) => p["id"] === "constructor")!;
    expect(peer["problem"]).toContain("MACHINE.json cannot be read");
    expect((peer["events"] as Record<string, unknown>)["usage_events"]).toEqual({ readable: 1, bad: 0 });
    const text = (await sil(["sync", "status"])).out;
    expect(text).toContain("peer constructor: MACHINE.json cannot be read");
    expect(text).toContain("    usage_events: 1 readable");
  });
});

describe("fix round 3", () => {
  test("the worker logs a pull with problems even when it moved", async () => {
    const m = machine("a");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "a"])).code).toBe(0);
    // A skill promoted on origin that cannot be linked here: a problem, nothing kept.
    promoteOnOrigin();
    const dir = join(m.root, "claude_config_dir", "skills");
    mkdirSync(dir, { recursive: true });
    chmodSync(dir, 0o555);
    let summary: worker.RunSummary;
    try {
      summary = await worker.runOnce(loadConfig(), { reflect: false });
    } finally {
      chmodSync(dir, 0o755);
    }
    expect(summary.sync?.[W]?.pull?.pulled).toBe(true);
    expect(summary.sync?.[W]?.pull?.kept).toEqual([]);
    expect(summary.sync?.[W]?.pull?.problems.length).toBeGreaterThan(0);
    const lines = (await Bun.file(paths.logFile("worker")).text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
    const logged = lines.filter((l) => l["action"] === "sync_pull");
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged[0]!["result"])).toContain(P);
  });
});

describe("fix round 4: git older than 2.46", () => {
  const OLD = "git version 2.39.5 (Apple Git-154)\n";
  const NEEDS = "sil sync needs git 2.46 or newer (found 2.39.5)";
  afterEach(() => setGitVersionProbe(null));

  test("enable refuses before touching the target, the sync tree or the config", async () => {
    const m = machine("laptop");
    setGitVersionProbe(() => OLD);
    const r = await sil(["sync", "enable", "--world", W, "--machine-id", "laptop"]);
    expect(r.code).toBe(1);
    expect(r.err).toBe(`error: ${NEEDS}`);
    expect(world().sync).toBeUndefined();
    expect(existsSync(paths.syncDir(W))).toBe(false);
    expect(git.git(m.target, ["for-each-ref", "refs/sil", "refs/heads/sil-data"])).toBe("");
  });

  test("sync now refuses and leaves the sync state as it was", async () => {
    machine("laptop");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "laptop"])).code).toBe(0);
    const before = readSyncState(W);
    setGitVersionProbe(() => OLD);
    const r = await sil(["sync", "now"]);
    expect(r.code).toBe(1);
    expect(r.err).toBe(`error: ${NEEDS}`);
    expect(r.out).toBe("");
    expect(readSyncState(W)).toEqual(before);
  });

  test("the worker pass records the refusal, runs no sync step, and status shows it", async () => {
    const m = machine("laptop");
    expect((await sil(["sync", "enable", "--world", W, "--machine-id", "laptop"])).code).toBe(0);
    const before = readSyncState(W);
    const dataTip = git.git(paths.syncDir(W), ["rev-parse", "HEAD"]);
    advanceOrigin("later.md");
    const head = git.git(m.target, ["rev-parse", "HEAD"]);
    setGitVersionProbe(() => OLD);
    const summary = await worker.runOnce(loadConfig(), { reflect: false });
    expect(summary.sync?.[W]).toEqual({ done: {}, errors: { pull: NEEDS }, pull: null, pull_outcome: "blocked", pull_detail: NEEDS, curator_conflict: null });
    expect(readSyncState(W)).toEqual({ ...before, pull_error: NEEDS });
    expect(git.git(paths.syncDir(W), ["rev-parse", "HEAD"])).toBe(dataTip);
    expect(git.git(m.target, ["rev-parse", "HEAD"])).toBe(head);
    expect((await sil(["status"])).out).toContain(`pull blocked: ${NEEDS}`);

    // A git new enough again: the next pass syncs and clears the refusal.
    setGitVersionProbe(null);
    const next = await worker.runOnce(loadConfig(), { reflect: false });
    expect(next.sync?.[W]?.errors).toEqual({});
    expect(readSyncState(W).pull_error).toBeNull();
  });

  test("a world with sync off is not asked about git", async () => {
    machine("laptop");
    let asked = 0;
    setGitVersionProbe(() => {
      asked++;
      return OLD;
    });
    const summary = await worker.runOnce(loadConfig(), { reflect: false });
    expect(summary.sync).toBeUndefined();
    const now = await sil(["sync", "now"]);
    expect([now.code, now.out, now.err]).toEqual([0, "no world has sync enabled", ""]);
    expect((await sil(["sync", "status"])).code).toBe(0);
    expect((await sil(["status"])).code).toBe(0);
    expect(asked).toBe(0);
  });
});
