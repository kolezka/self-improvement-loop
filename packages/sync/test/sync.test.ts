// The sil-data branch: bootstrap, export, push and fetch, against a local bare
// origin and two simulated machines (each its own state dir, data dir and clone).

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { paths, redactRemote, StateReadError, World } from "@sil/core";
import { git } from "@sil/curriculum";
import { appendRecord, closeState, saveDoc } from "@sil/statedb";
import { openState } from "@sil/statedb/testing";
import { readPeerEvents, writeReflection } from "@sil/store";
import { emptySyncState, ensureDataTree, exportNew, fetchData, machineKey, pushIfDue, readSyncState, requireSyncGit, setGitVersionProbe, setHostnameProbe, SyncError, writeSyncState } from "../src/index.ts";
import { remoteFailure, type RunResult } from "../src/run.ts";

const W = "default";
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "CLAUDE_PLUGIN_ROOT", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_SYSTEM"];

interface Machine {
  id: string;
  state: string;
  data: string;
  target: string;
}

let tmp: string;
let origin: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-sync-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  process.env["SIL_CONFIG_DIR"] = join(tmp, "config");
  // Never the real state or data dir, even before a test picks its machine.
  process.env["SIL_STATE_DIR"] = join(tmp, "no-machine", "state");
  process.env["SIL_DATA_DIR"] = join(tmp, "no-machine", "data");
  process.env["CLAUDE_CONFIG_DIR"] = join(tmp, "claude");
  delete process.env["CLAUDE_PLUGIN_ROOT"];
  const gitconfig = join(tmp, "gitconfig");
  writeFileSync(gitconfig, "[user]\n\tname = sync test\n\temail = sync@test.local\n[init]\n\tdefaultBranch = main\n[commit]\n\tgpgsign = false\n");
  process.env["GIT_CONFIG_GLOBAL"] = gitconfig;
  const systemConfig = join(tmp, "gitconfig-system");
  writeFileSync(systemConfig, "");
  process.env["GIT_CONFIG_SYSTEM"] = systemConfig;

  origin = join(tmp, "origin.git");
  mkdirSync(origin);
  git.git(origin, ["init", "-q", "--bare", "-b", "main"]);
  const seed = join(tmp, "seed");
  mkdirSync(seed);
  git.git(seed, ["init", "-q", "-b", "main"]);
  writeFileSync(join(seed, "RULES.md"), "# rules\n");
  git.git(seed, ["add", "RULES.md"]);
  git.git(seed, ["commit", "-q", "-m", "seed"]);
  git.git(seed, ["remote", "add", "origin", origin]);
  git.git(seed, ["push", "-q", "origin", "main"]);
});

afterEach(() => {
  setHostnameProbe(null);
  closeState();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

function machine(id: string): Machine {
  const root = join(tmp, id);
  const m = { id, state: join(root, "state"), data: join(root, "data"), target: join(root, "target") };
  mkdirSync(root, { recursive: true });
  git.git(root, ["clone", "-q", origin, m.target]);
  return m;
}

/** Switch the process to `m`'s state and data dirs. */
function use(m: Machine): void {
  closeState();
  process.env["SIL_STATE_DIR"] = m.state;
  process.env["SIL_DATA_DIR"] = m.data;
}

function world(m: Machine, sync: Record<string, unknown> = {}): World {
  return World.parse({
    name: W,
    target: m.target,
    remote: "push",
    sync: { enabled: true, machine_id: m.id, push_interval_minutes: 30, curator: false, ...sync },
  });
}

const thrown = (fn: () => unknown): Error | undefined => {
  try {
    fn();
  } catch (err) {
    return err as Error;
  }
  return undefined;
};

const originFiles = (): string[] => git.git(origin, ["ls-tree", "-r", "--name-only", "sil-data"]).split("\n").filter(Boolean);
const headFiles = (dir: string): string[] => git.git(dir, ["ls-tree", "-r", "--name-only", "HEAD"]).split("\n").filter(Boolean);
const commitCount = (dir: string): number => Number(git.git(dir, ["rev-list", "--count", "HEAD"]));
const lastRowId = (): number => (openState().query("SELECT max(id) AS id FROM log_records").get() as { id: number }).id;
const batchLines = (dir: string, rel: string): Record<string, unknown>[] =>
  readFileSync(join(dir, rel), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
const usage = (session: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  ts: "2026-12-08T10:00:00.000Z",
  world: W,
  session_id: session,
  artifact: "skill:x",
  ...extra,
});

/** Commit `files` (path -> content, null deletes) on the data tree, bypassing export. */
function commitRaw(dir: string, files: Record<string, string | null>, message: string): void {
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) git.git(dir, ["rm", "-q", "--", rel]);
    else {
      mkdirSync(join(dir, rel, ".."), { recursive: true });
      writeFileSync(join(dir, rel), text);
      git.git(dir, ["add", "--", rel]);
    }
  }
  git.git(dir, ["commit", "-q", "-m", message]);
}

/** A clone standing in for another machine: each call commits `files` on sil-data and pushes; the new origin head. */
function peer(): (files: Record<string, string>) => string {
  const dir = join(tmp, "peer");
  git.git(tmp, ["clone", "-q", "-b", "sil-data", origin, dir]);
  return (files) => {
    commitRaw(dir, files, "peer commit");
    git.git(dir, ["push", "-q", "origin", "HEAD:refs/heads/sil-data"]);
    return git.git(dir, ["rev-parse", "HEAD"]);
  };
}

const REFLECTION = "Pattern: some-pattern\n\n## Reusable lesson\nlesson\n";
const BROKEN = "---\nid: broken\nworld: default\nPattern: some-pattern\n";

const interruptAt =
  (point: string) =>
  (at: string): void => {
    if (at === point) throw new Error(`interrupted at ${point}`);
  };

test("a GIT_CONFIG_GLOBAL set after startup reaches git", () => {
  writeFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[sil]\n\tprobe = late\n");
  expect(git.git(tmp, ["config", "--global", "--get", "sil.probe"])).toBe("late");
});

describe("ensureDataTree", () => {
  test("first machine creates sil-data and MACHINE.json", () => {
    const a = machine("laptop");
    use(a);
    const dir = ensureDataTree(world(a));
    expect(dir).toBe(paths.syncDir(W));
    expect(git.git(dir, ["symbolic-ref", "--short", "HEAD"])).toBe("sil-data");
    // The operator's checkout stays on its own branch.
    expect(git.git(a.target, ["symbolic-ref", "--short", "HEAD"])).toBe("main");
    expect(headFiles(dir)).toEqual(["machines/laptop/MACHINE.json"]);
    const claim = JSON.parse(git.git(dir, ["show", "HEAD:machines/laptop/MACHINE.json"])) as Record<string, unknown>;
    expect(claim).toMatchObject({ id: "laptop", hostname: hostname(), curator: false, pending_proposals: [] });
    expect(typeof claim["created"]).toBe("string");
    expect(claim["updated"]).toBe(claim["created"]);
    // Created locally on first use; origin gets it on the first push.
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");

    const commits = commitCount(dir);
    expect(ensureDataTree(world(a))).toBe(dir);
    expect(commitCount(dir)).toBe(commits);
  });

  test("second machine tracks the existing branch", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    const aHead = git.git(paths.syncDir(W), ["rev-parse", "HEAD"]);

    const b = machine("desktop");
    use(b);
    const dir = ensureDataTree(world(b));
    expect(git.isAncestor(dir, aHead, "HEAD")).toBe(true);
    expect(headFiles(dir)).toEqual(["machines/desktop/MACHINE.json", "machines/laptop/MACHINE.json"]);
    expect(git.git(dir, ["rev-parse", "--abbrev-ref", "sil-data@{upstream}"])).toBe("origin/sil-data");
  });

  test("a local sil-data branch that sync did not start is refused", () => {
    const a = machine("laptop");
    use(a);
    git.git(a.target, ["branch", "sil-data", "main"]);
    const err = thrown(() => ensureDataTree(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("not started by sync on this machine");
    expect(readSyncState(W).errors.tree).toContain("not started by sync on this machine");
    expect(existsSync(paths.syncDir(W))).toBe(false);
  });

  test("a bootstrap interrupted right after creating the branch resumes on the next run", () => {
    const a = machine("laptop");
    use(a);
    const err = thrown(() =>
      ensureDataTree(world(a), {
        interrupt: (point) => {
          if (point === "branch") throw new Error("interrupted at branch");
        },
      }),
    );
    expect(err?.message).toBe("interrupted at branch");
    expect(git.refExists(a.target, "refs/heads/sil-data")).toBe(true);
    const dir = ensureDataTree(world(a));
    expect(headFiles(dir)).toEqual(["machines/laptop/MACHINE.json"]);
  });

  test("an unrelated worktree whose directory is missing survives data tree creation, and a lost sync dir is checked out again", () => {
    const a = machine("laptop");
    use(a);
    const other = join(tmp, "laptop-feature");
    git.git(a.target, ["worktree", "add", "-q", "-b", "feature", other]);
    rmSync(other, { recursive: true, force: true });
    const registered = (): string[] =>
      git.git(a.target, ["worktree", "list", "--porcelain"]).split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice("worktree ".length));
    const isOther = (p: string): boolean => p.endsWith("/laptop-feature");

    const dir = ensureDataTree(world(a));
    expect(registered().some(isOther)).toBe(true);

    rmSync(dir, { recursive: true, force: true });
    expect(ensureDataTree(world(a))).toBe(dir);
    expect(git.git(dir, ["symbolic-ref", "--short", "HEAD"])).toBe("sil-data");
    expect(registered().some(isOther)).toBe(true);
  });

  test("a machine_id claimed by another machine key throws SyncError, even on the same hostname", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");

    // Same hostname (both run here), its own state dir and so its own key.
    const b = machine("laptop-two");
    use(b);
    const err = thrown(() => ensureDataTree(world(b, { machine_id: "laptop" })));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain(`machine_id "laptop" of world "default" is claimed in sil-data by another machine (host ${JSON.stringify(hostname())})`);
    expect(err?.message).toContain("--machine-id");
    // Export refuses through the same check and records why.
    expect(thrown(() => exportNew(world(b, { machine_id: "laptop" })))).toBeInstanceOf(SyncError);
    expect(readSyncState(W).errors.tree).toContain("claimed in sil-data by another machine");
    expect(readSyncState(W).errors.export).toContain("claimed in sil-data by another machine");
  });

  test("two machines that claimed one id before either pushed: the later push names the claim, not a merge failure", () => {
    const a = machine("laptop");
    const b = machine("laptop-two");
    use(a);
    ensureDataTree(world(a));
    use(b);
    ensureDataTree(world(b, { machine_id: "laptop" }));
    use(a);
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");

    use(b);
    const err = thrown(() => pushIfDue(world(b, { machine_id: "laptop" }), new Date(), true));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("is claimed in sil-data by another machine");
    expect(err?.message).toContain("--machine-id <slug>");
  });

  test("the claim records this machine's key, which stays the same across runs", () => {
    const a = machine("laptop");
    use(a);
    const dir = ensureDataTree(world(a));
    const key = machineKey();
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(machineKey()).toBe(key);
    const claim = JSON.parse(git.git(dir, ["show", "HEAD:machines/laptop/MACHINE.json"])) as Record<string, unknown>;
    expect(claim["machine_key"]).toBe(key);
  });

  test("a hostname change keeps syncing and refreshes the claim's hostname", () => {
    const a = machine("laptop");
    use(a);
    setHostnameProbe(() => "laptop.local");
    ensureDataTree(world(a));
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");

    setHostnameProbe(() => "laptop-2.local");
    const dir = ensureDataTree(world(a));
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    expect(readSyncState(W).errors).toEqual({ tree: null, export: null, push: null, fetch: null });
    const claim = JSON.parse(git.git(origin, ["show", "sil-data:machines/laptop/MACHINE.json"])) as Record<string, unknown>;
    expect(claim["hostname"]).toBe("laptop-2.local");
    expect(claim["machine_key"]).toBe(machineKey());
    expect(git.git(dir, ["status", "--porcelain"])).toBe("");
  });

  test("a claim without machine_key is adopted on its own hostname and gains the key; on another hostname it is refused", () => {
    const a = machine("laptop");
    use(a);
    setHostnameProbe(() => "laptop.local");
    const dir = ensureDataTree(world(a));
    const rel = join("machines", "laptop", "MACHINE.json");
    const body = JSON.parse(readFileSync(join(dir, rel), "utf8")) as Record<string, unknown>;
    delete body["machine_key"];
    writeFileSync(join(dir, rel), `${JSON.stringify(body)}\n`);
    git.git(dir, ["commit", "-q", "-am", "a claim from before machine keys"]);
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");

    const b = machine("desk");
    use(b);
    setHostnameProbe(() => "desk.local");
    const err = thrown(() => ensureDataTree(world(b, { machine_id: "laptop" })));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain('(host "laptop.local")');

    use(a);
    setHostnameProbe(() => "laptop.local");
    ensureDataTree(world(a));
    const adopted = JSON.parse(git.git(dir, ["show", "HEAD:machines/laptop/MACHINE.json"])) as Record<string, unknown>;
    expect(adopted["machine_key"]).toBe(machineKey());
    expect(adopted["created"]).toBe(body["created"]);
  });

  test("a machine key file that is not a key throws and is left as it is", () => {
    const a = machine("laptop");
    use(a);
    mkdirSync(a.state, { recursive: true });
    writeFileSync(join(a.state, "machine-key"), "not a key\n");
    const err = thrown(() => ensureDataTree(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("is not 32 hex digits");
    expect(readFileSync(join(a.state, "machine-key"), "utf8")).toBe("not a key\n");
  });
});

describe("exportNew", () => {
  test("export writes only own-world rows and counts worldless ones", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    const first = lastRowId();
    appendRecord("usage_events", usage("s-2", { world: "other" }));
    appendRecord("usage_events", { ts: "2026-12-08T10:00:00.000Z", session_id: "s-3", artifact: "skill:x" });
    appendRecord("usage_events", usage("s-4"));
    const fourth = lastRowId();
    appendRecord("critic", { ts: "2026-12-08T10:00:00.000Z", world: W, verdict: "good" });

    const out = exportNew(world(a));
    expect(out.rows["usage_events"]).toBe(2);
    expect(out.rows["critic"]).toBe(1);
    expect(out.rows["human"]).toBe(0);
    const dir = paths.syncDir(W);
    const lines = batchLines(dir, "machines/laptop/events/usage_events/00000001.jsonl");
    expect(lines.map((l) => l["session_id"])).toEqual(["s-1", "s-4"]);
    expect(lines.map((l) => l["_src"])).toEqual([
      { machine: "laptop", row: first },
      { machine: "laptop", row: fourth },
    ]);
    expect(headFiles(dir)).toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(headFiles(dir).some((f) => f.includes("/events/human/"))).toBe(false);
    let state = readSyncState(W);
    expect(state.worldless["usage_events"]).toBe(1);
    expect(state.exported["usage_events"]).toBe(fourth);
    expect(state.last_export).not.toBeNull();

    // Nothing new: no commit, and the worldless row is not counted twice.
    const commits = commitCount(dir);
    expect(exportNew(world(a)).rows["usage_events"]).toBe(0);
    expect(commitCount(dir)).toBe(commits);
    expect(readSyncState(W).worldless["usage_events"]).toBe(1);

    // A worldless row past the last exported one is rescanned by every export, and counted once.
    appendRecord("usage_events", { ts: "2026-12-08T11:00:00.000Z", artifact: "skill:y" });
    expect(exportNew(world(a)).rows["usage_events"]).toBe(0);
    expect(exportNew(world(a)).rows["usage_events"]).toBe(0);
    expect(readSyncState(W).worldless["usage_events"]).toBe(2);
    appendRecord("usage_events", usage("s-5"));
    expect(exportNew(world(a)).rows["usage_events"]).toBe(1);
    expect(batchLines(dir, "machines/laptop/events/usage_events/00000002.jsonl").map((l) => l["session_id"])).toEqual(["s-5"]);
    state = readSyncState(W);
    expect(state.worldless["usage_events"]).toBe(2);
    expect(state.exported["usage_events"]).toBe(lastRowId());
  });

  test("reflections are byte copied once and symlinks are never copied", () => {
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, "Pattern: some-pattern\n\n## Reusable lesson\nlesson\n");
    const outside = join(tmp, "outside.md");
    writeFileSync(outside, "secret\n");
    symlinkSync(outside, join(paths.reflectionsDir(W), "linked.md"));

    expect(exportNew(world(a)).reflections).toBe(1);
    const dir = paths.syncDir(W);
    const name = src.split("/").pop()!;
    expect(readFileSync(join(dir, "machines", "laptop", "reflections", name))).toEqual(readFileSync(src));
    expect(existsSync(join(dir, "machines", "laptop", "reflections", "linked.md"))).toBe(false);
    expect(headFiles(dir)).toContain(`machines/laptop/reflections/${name}`);
    expect(exportNew(world(a)).reflections).toBe(0);
  });

  test("crash after batch write before commit: re-export reuses the seq and no _src repeats", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    appendRecord("usage_events", usage("s-2"));
    const crash = thrown(() =>
      exportNew(world(a), { interrupt: interruptAt("written") }),
    );
    expect(crash?.message).toBe("interrupted at written");
    const dir = paths.syncDir(W);
    const rel = "machines/laptop/events/usage_events/00000001.jsonl";
    expect(existsSync(join(dir, rel))).toBe(true);
    expect(headFiles(dir)).not.toContain(rel);

    appendRecord("usage_events", usage("s-3"));
    expect(exportNew(world(a)).rows["usage_events"]).toBe(3);
    expect(readdirSync(join(dir, "machines/laptop/events/usage_events"))).toEqual(["00000001.jsonl"]);
    appendRecord("usage_events", usage("s-4"));
    expect(exportNew(world(a)).rows["usage_events"]).toBe(1);

    const rows = headFiles(dir)
      .filter((f) => f.startsWith("machines/laptop/events/usage_events/"))
      .flatMap((f) => batchLines(dir, f).map((l) => (l["_src"] as { row: number }).row));
    expect(rows).toHaveLength(4);
    expect(new Set(rows).size).toBe(4);
    expect(git.git(dir, ["status", "--porcelain"])).toBe("");
  });

  test("interrupted after staging: the next claim commit leaves the batch out and re-export reuses the seq", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    expect(thrown(() => exportNew(world(a), { interrupt: interruptAt("staged") }))?.message).toBe("interrupted at staged");
    const dir = paths.syncDir(W);
    const rel = "machines/laptop/events/usage_events/00000001.jsonl";
    expect(git.git(dir, ["diff", "--cached", "--name-only"])).toContain(rel);

    // A bootstrap that rewrites the claim commits only the claim.
    rmSync(join(dir, "machines/laptop/MACHINE.json"));
    const commits = commitCount(dir);
    ensureDataTree(world(a));
    expect(commitCount(dir)).toBe(commits + 1);
    expect(headFiles(dir)).not.toContain(rel);

    appendRecord("usage_events", usage("s-2"));
    expect(exportNew(world(a)).rows["usage_events"]).toBe(2);
    expect(headFiles(dir).filter((f) => f.includes("/events/"))).toEqual([rel]);
    expect(git.git(dir, ["status", "--porcelain"])).toBe("");
  });

  test("interrupted after commit, before the state write: worldless rows are counted once", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", { ts: "2026-12-08T10:00:00.000Z", artifact: "skill:x" });
    appendRecord("usage_events", usage("s-1"));
    expect(thrown(() => exportNew(world(a), { interrupt: interruptAt("committed") }))?.message).toBe("interrupted at committed");
    expect(headFiles(paths.syncDir(W))).toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(readSyncState(W).worldless["usage_events"]).toBeUndefined();

    expect(exportNew(world(a)).rows["usage_events"]).toBe(0);
    expect(readSyncState(W).worldless["usage_events"]).toBe(1);
    exportNew(world(a));
    expect(readSyncState(W).worldless["usage_events"]).toBe(1);
  });

  test("a malformed source never removes a valid committed copy; an invalid copy is removed", () => {
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, "Pattern: some-pattern\n\n## Reusable lesson\nlesson\n");
    const valid = readFileSync(src);
    expect(exportNew(world(a)).reflections).toBe(1);
    const dir = paths.syncDir(W);
    const rel = `machines/laptop/reflections/${src.split("/").pop()!}`;

    writeFileSync(src, "---\nid: broken\nworld: default\nPattern: some-pattern\n");
    const out = exportNew(world(a));
    expect(out.reflections_skipped).toBe(1);
    expect(readFileSync(join(dir, rel))).toEqual(valid);
    expect(headFiles(dir)).toContain(rel);

    // A copy that is itself invalid (and differs from the source) goes.
    writeFileSync(join(dir, rel), "not a reflection at all\n");
    git.git(dir, ["commit", "-q", "-am", "corrupt copy"]);
    exportNew(world(a));
    expect(existsSync(join(dir, rel))).toBe(false);
    expect(headFiles(dir)).not.toContain(rel);
  });

  test("sync's own checkouts keep committed bytes under the operator's core.autocrlf", () => {
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[core]\n\tautocrlf = true\n");
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, REFLECTION);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const rel = `machines/laptop/reflections/${src.split("/").pop()!}`;
    const batch = "machines/laptop/events/usage_events/00000001.jsonl";
    const committed = readFileSync(join(dir, batch));

    // The worktree is lost and sync checks it out again.
    rmSync(dir, { recursive: true, force: true });
    ensureDataTree(world(a));
    expect(readFileSync(join(dir, rel))).toEqual(readFileSync(src));
    expect(readFileSync(join(dir, batch))).toEqual(committed);
  });

  test("an invalid source keeps a valid committed copy whose checkout has other line endings", () => {
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, REFLECTION);
    const valid = readFileSync(src);
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const rel = `machines/laptop/reflections/${src.split("/").pop()!}`;

    // A checkout made outside sync, by a git that converts line endings.
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[core]\n\tautocrlf = true\n");
    rmSync(join(dir, rel));
    git.git(dir, ["checkout", "-q", "--", rel]);
    expect(readFileSync(join(dir, rel)).includes("\r\n")).toBe(true);

    writeFileSync(src, BROKEN);
    expect(exportNew(world(a)).reflections_skipped).toBe(1);
    expect(headFiles(dir)).toContain(rel);
    expect(Buffer.from(git.git(dir, ["show", `HEAD:${rel}`]) + "\n")).toEqual(valid);
    expect(readFileSync(join(dir, rel))).toEqual(valid);
  });

  test("an invalid source keeps a valid committed copy that is executable", () => {
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, REFLECTION);
    const valid = readFileSync(src);
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const rel = `machines/laptop/reflections/${src.split("/").pop()!}`;
    git.git(dir, ["update-index", "--chmod=+x", "--", rel]);
    git.git(dir, ["commit", "-q", "-m", "executable copy"]);
    expect(git.git(dir, ["ls-tree", "HEAD", "--", rel])).toStartWith("100755 blob");

    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[core]\n\tautocrlf = true\n");
    rmSync(join(dir, rel));
    git.git(dir, ["checkout", "-q", "--", rel]);
    expect(readFileSync(join(dir, rel)).includes("\r\n")).toBe(true);

    writeFileSync(src, BROKEN);
    expect(exportNew(world(a)).reflections_skipped).toBe(1);
    expect(headFiles(dir)).toContain(rel);
    expect(readFileSync(join(dir, rel))).toEqual(valid);
  });

  test("a reflection copy that differs from its source is copied again", () => {
    const a = machine("laptop");
    use(a);
    const src = writeReflection(W, { session_id: "s-1" }, "Pattern: some-pattern\n\n## Reusable lesson\nlesson\n");
    expect(thrown(() => exportNew(world(a), { interrupt: interruptAt("written") }))).toBeDefined();
    const dir = paths.syncDir(W);
    const rel = `machines/laptop/reflections/${src.split("/").pop()!}`;
    truncateSync(join(dir, rel), 10);

    expect(exportNew(world(a)).reflections).toBe(1);
    expect(Buffer.from(git.git(dir, ["show", `HEAD:${rel}`]) + "\n")).toEqual(readFileSync(src));
  });

  test("reflections of another world, unparsable ones and a linked reflections dir are never copied", () => {
    const a = machine("laptop");
    use(a);
    const own = writeReflection(W, { session_id: "s-1" }, "Pattern: some-pattern\n\n## Reusable lesson\nlesson\n");
    const rdir = paths.reflectionsDir(W);
    writeFileSync(join(rdir, "foreign.md"), "---\nid: foreign\nworld: other\ncreated: 2026-12-01\n---\nPattern: some-pattern\n");
    writeFileSync(join(rdir, "broken.md"), "---\nid: broken\nworld: default\nPattern: some-pattern\n");
    const out = exportNew(world(a));
    expect(out.reflections).toBe(1);
    expect(out.reflections_skipped).toBe(2);
    const files = headFiles(paths.syncDir(W)).filter((f) => f.includes("/reflections/"));
    expect(files).toEqual([`machines/laptop/reflections/${own.split("/").pop()!}`]);

    const moved = join(tmp, "real-reflections");
    renameSync(rdir, moved);
    symlinkSync(moved, rdir);
    const err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("symlink");
  });

  test("a reflection whose parse throws is skipped and counted, and an invalid leftover copy is removed", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    const rdir = paths.reflectionsDir(W);
    mkdirSync(rdir, { recursive: true });
    const badId = (w: string): string => `---\nid:\n  toString: 1\nworld: ${w}\ncreated: 2026-12-01\n---\nPattern: some-pattern\n`;
    writeFileSync(join(rdir, "foreign-bad-id.md"), badId("other"));
    writeFileSync(join(rdir, "own-bad-id.md"), badId(W));
    const broken = "---\nid: broken\nworld: default\nPattern: some-pattern\n";
    writeFileSync(join(rdir, "broken.md"), broken);
    const leftover = join(paths.syncDir(W), "machines", "laptop", "reflections", "broken.md");
    mkdirSync(join(leftover, ".."), { recursive: true });
    writeFileSync(leftover, broken);

    const out = exportNew(world(a));
    expect(out.reflections).toBe(0);
    expect(out.reflections_skipped).toBe(3);
    expect(existsSync(leftover)).toBe(false);
    const dir = paths.syncDir(W);
    expect(headFiles(dir).filter((f) => f.includes("/reflections/"))).toEqual([]);
    expect(git.git(dir, ["status", "--porcelain"])).toBe("");
  });

  test("operator git hooks never run from sync", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const hooks = join(tmp, "operator-hooks");
    const marker = join(tmp, "hook-ran");
    mkdirSync(hooks);
    for (const name of ["post-checkout", "pre-commit", "post-commit", "pre-push", "post-merge", "reference-transaction"]) {
      writeFileSync(join(hooks, name), `#!/bin/sh\necho ${name} >> "${marker}"\nexit 1\n`);
      chmodSync(join(hooks, name), 0o755);
    }
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, `[core]\n\thooksPath = ${hooks}\n`);
    // The receiving side of a file-path origin runs the remote's own hooks; those are the server's, not the operator's.
    mkdirSync(join(tmp, "origin-hooks"));
    git.git(origin, ["config", "--local", "core.hooksPath", join(tmp, "origin-hooks")]);
    // A committed batch changed on disk: recovery checks it out from HEAD.
    appendFileSync(join(dir, "machines/laptop/events/usage_events/00000001.jsonl"), "garbage\n");
    appendRecord("usage_events", usage("s-2"));
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    fetchData(world(a));
    expect(existsSync(marker) ? readFileSync(marker, "utf8") : "").toBe("");
    expect(git.git(dir, ["status", "--porcelain"])).toBe("");
  });

  test("an inconsistent batch history fails the export with SyncError", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const ev = "machines/laptop/events/usage_events";
    const one = readFileSync(join(dir, ev, "00000001.jsonl"), "utf8");

    // A gap: batches 1 and 3.
    commitRaw(dir, { [`${ev}/00000003.jsonl`]: one.replace(/"row":(\d+)/, (_m, n) => `"row":${Number(n) + 5}`) }, "gap");
    let err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("00000003.jsonl");
    // A push succeeding later does not clear the export failure.
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    expect(readSyncState(W).errors.export).toContain("00000003.jsonl");
    expect(readSyncState(W).errors.push).toBeNull();

    // Row ids that do not increase across batches.
    commitRaw(dir, { [`${ev}/00000003.jsonl`]: null, [`${ev}/00000002.jsonl`]: one }, "repeat");
    err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("00000002.jsonl");

    // A seq that is not exactly eight digits.
    // Rows valid and increasing, so only the name is wrong.
    commitRaw(dir, { [`${ev}/00000002.jsonl`]: null, [`${ev}/000000002.jsonl`]: one.replace(/"row":(\d+)/, (_m, n) => `"row":${Number(n) + 5}`) }, "nine digits");
    err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("000000002.jsonl");

    commitRaw(dir, { [`${ev}/000000002.jsonl`]: null }, "clean");

    // A committed symlink whose target reads as a valid batch is still not a batch.
    const next = join(tmp, "next.jsonl");
    writeFileSync(next, one.replace(/"row":(\d+)/, (_m, n) => `"row":${Number(n) + 5}`));
    symlinkSync(next, join(dir, ev, "00000002.jsonl"));
    git.git(dir, ["add", "--", `${ev}/00000002.jsonl`]);
    git.git(dir, ["commit", "-q", "-m", "link"]);
    err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("00000002.jsonl");
    git.git(dir, ["rm", "-q", "--", `${ev}/00000002.jsonl`]);
    git.git(dir, ["commit", "-q", "-m", "unlink"]);

    // An executable batch is not a plain blob either.
    commitRaw(dir, { [`${ev}/00000002.jsonl`]: readFileSync(next, "utf8") }, "exec");
    git.git(dir, ["update-index", "--chmod=+x", "--", `${ev}/00000002.jsonl`]);
    git.git(dir, ["commit", "-q", "-m", "chmod"]);
    err = thrown(() => exportNew(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("00000002.jsonl");
    commitRaw(dir, { [`${ev}/00000002.jsonl`]: null }, "drop exec");
    appendRecord("usage_events", usage("s-2"));
    expect(exportNew(world(a)).rows["usage_events"]).toBe(1);
    expect(readSyncState(W).errors.export).toBeNull();
  });

  test("quarantined rows of a synced stream are counted, not fatal", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    openState()
      .query("INSERT INTO quarantine (store, world, source, import_id, line_no, reason, raw, quarantined_at) VALUES ('usage_events', NULL, 'legacy', NULL, 1, 'not JSON', '{', ?)")
      .run(new Date().toISOString());
    expect(exportNew(world(a)).rows["usage_events"]).toBe(1);
    expect(readSyncState(W).quarantined["usage_events"]).toBe(1);
    expect(readSyncState(W).quarantined["critic"]).toBe(0);
  });

  test("MACHINE.json carries the curator flag and pending proposal branches", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    git.git(a.target, ["branch", "curriculum/default/zeta"]);
    git.git(a.target, ["branch", "curriculum/default/alpha"]);
    git.git(a.target, ["branch", "curriculum/other/beta"]);
    exportNew(world(a, { curator: true }));
    const dir = paths.syncDir(W);
    const claim = JSON.parse(git.git(dir, ["show", "HEAD:machines/laptop/MACHINE.json"])) as Record<string, unknown>;
    expect(claim).toMatchObject({ id: "laptop", curator: true, pending_proposals: ["curriculum/default/alpha", "curriculum/default/zeta"] });

    const commits = commitCount(dir);
    exportNew(world(a, { curator: true }));
    expect(commitCount(dir)).toBe(commits);
  });

  test("a peer reads the exported records through readPeerEvents", () => {
    const a = machine("laptop");
    use(a);
    appendRecord("usage_events", usage("s-1"));
    appendRecord("usage_events", usage("s-2", { world: "other" }));
    appendRecord("reflect_runs", { ts: "2026-12-08T10:00:00.000Z", world: W, session_id: "s-1", status: "ok" });
    exportNew(world(a));
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");

    const b = machine("desktop");
    use(b);
    fetchData(world(b));
    expect(readPeerEvents(W, "usage_events", "desktop", "strict")).toEqual({ records: [usage("laptop/s-1")], bad: [], by_machine: { laptop: 1 } });
    expect(readPeerEvents(W, "reflect_runs", "desktop", "strict").records).toEqual([
      { ts: "2026-12-08T10:00:00.000Z", world: W, session_id: "laptop/s-1", status: "ok" },
    ]);
    expect(readSyncState(W).last_fetch).not.toBeNull();
  });
});

describe("pushIfDue and fetchData", () => {
  test("both machines create sil-data concurrently: after both push, origin has both machine dirs", () => {
    const a = machine("laptop");
    const b = machine("desktop");
    use(a);
    appendRecord("usage_events", usage("a-1"));
    exportNew(world(a));
    use(b);
    appendRecord("usage_events", usage("b-1"));
    exportNew(world(b));

    use(a);
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    const winner = git.git(paths.syncDir(W), ["rev-parse", "HEAD"]);
    use(b);
    expect(pushIfDue(world(b), new Date(), true)).toBe("pushed");
    expect(git.isAncestor(origin, winner, "sil-data")).toBe(true);
    expect(originFiles()).toEqual([
      "machines/desktop/MACHINE.json",
      "machines/desktop/events/usage_events/00000001.jsonl",
      "machines/laptop/MACHINE.json",
      "machines/laptop/events/usage_events/00000001.jsonl",
    ]);

    use(a);
    fetchData(world(a));
    expect(readPeerEvents(W, "usage_events", "laptop", "strict").records).toEqual([usage("desktop/b-1")]);
    // B's rebased history still carries its export progress: nothing is exported twice.
    use(b);
    expect(exportNew(world(b)).rows["usage_events"]).toBe(0);
  });

  test("pushIfDue respects push_interval_minutes and force", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    const t0 = new Date("2026-12-08T10:00:00.000Z");
    expect(pushIfDue(world(a), t0)).toBe("pushed");
    expect(readSyncState(W).last_push).toBe(t0.toISOString());
    const later = new Date(t0.getTime() + 10 * 60_000);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    expect(pushIfDue(world(a), later)).toBe("not-due");
    expect(originFiles()).not.toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(pushIfDue(world(a), later, true)).toBe("pushed");
    expect(originFiles()).toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(pushIfDue(world(a), new Date(later.getTime() + 31 * 60_000))).toBe("nothing");
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(git.git(paths.syncDir(W), ["rev-parse", "HEAD"]));
  });

  test("a failed push throws SyncError and records the error", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    git.git(a.target, ["remote", "set-url", "origin", join(tmp, "gone.git")]);
    const err = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(err).toBeInstanceOf(SyncError);
    // The shared redactor names the URL origin, as pullDefault does.
    expect(readSyncState(W).errors.push).toContain("'origin' does not appear to be a git repository");
  });

  test("the race loser refuses to replay commits outside its own machine dir", () => {
    const a = machine("laptop");
    const b = machine("desktop");
    use(a);
    const dirA = ensureDataTree(world(a));
    commitRaw(dirA, { "machines/desktop/forged.json": "{}\n" }, "forge a peer file");
    const before = git.git(dirA, ["rev-parse", "HEAD"]);
    use(b);
    exportNew(world(b));
    expect(pushIfDue(world(b), new Date(), true)).toBe("pushed");
    const remote = git.git(origin, ["rev-parse", "sil-data"]);

    use(a);
    const err = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("machines/desktop/forged.json");
    expect(git.git(dirA, ["rev-parse", "HEAD"])).toBe(before);
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(remote);
    expect(readSyncState(W).errors.push).toContain("forged.json");
  });

  test("the race loser refuses a replay without its own bootstrap record", () => {
    const a = machine("laptop");
    const b = machine("desktop");
    use(a);
    ensureDataTree(world(a));
    const root = git.git(a.target, ["config", "--local", "--get", "sil.syncroot"]);
    git.git(a.target, ["config", "--unset", "sil.syncroot"]);
    // The same value in the global config is not this repo's bootstrap record.
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, `[sil]\n\tsyncroot = ${root}\n`);
    use(b);
    exportNew(world(b));
    pushIfDue(world(b), new Date(), true);
    use(a);
    const err = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("not started by sync on this machine");
  });

  test("a push rejected once is retried after a refetch; twice is recorded", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const other = join(tmp, "other");
    git.git(tmp, ["clone", "-q", "-b", "sil-data", origin, other]);
    let n = 0;
    const advance = (): void => {
      n += 1;
      git.git(other, ["pull", "-q", "--no-rebase", "--no-edit", "origin", "sil-data"]);
      commitRaw(other, { [`machines/zz/note-${n}.json`]: "{}\n" }, `advance ${n}`);
      git.git(other, ["push", "-q", "origin", "HEAD:refs/heads/sil-data"]);
    };

    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const local = git.git(paths.syncDir(W), ["rev-parse", "HEAD"]);
    const attempts: number[] = [];
    const out = pushIfDue(world(a), new Date(), true, {
      beforePush: (attempt) => {
        attempts.push(attempt);
        if (attempt === 1) advance();
      },
    });
    expect(out).toBe("pushed");
    expect(attempts).toEqual([1, 2]);
    const advanced = git.git(other, ["rev-parse", "HEAD"]);
    const mine = git.git(paths.syncDir(W), ["rev-parse", "HEAD"]);
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(mine);
    expect(git.isAncestor(origin, advanced, "sil-data")).toBe(true);
    expect(git.isAncestor(origin, local, "sil-data")).toBe(true);
    expect(originFiles()).toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(originFiles()).toContain("machines/zz/note-1.json");

    appendRecord("usage_events", usage("s-2"));
    exportNew(world(a));
    const err = thrown(() => pushIfDue(world(a), new Date(), true, { beforePush: advance }));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("git push");
    expect(readSyncState(W).errors.push).toContain("git push");
    expect(originFiles()).not.toContain("machines/laptop/events/usage_events/00000002.jsonl");
  });

  test("a branch deleted after the fetch and before the push is not recreated", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const err = thrown(() =>
      pushIfDue(world(a), new Date(), true, {
        beforePush: (attempt) => {
          if (attempt === 1) git.git(origin, ["branch", "-D", "sil-data"]);
        },
      }),
    );
    expect(err).toBeInstanceOf(SyncError);
    expect(readSyncState(W).errors.push).toContain("vanished");
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");
  });

  test("a vanished branch is not recreated when only the tracking ref remembers it", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    fetchData(world(a));
    expect(git.refExists(a.target, "refs/remotes/origin/sil-data")).toBe(true);
    git.git(origin, ["branch", "-D", "sil-data"]);
    writeSyncState(W, emptySyncState());
    const err = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("vanished");
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");
  });

  test("a vanished branch is not recreated when only an ancestor commit remembers a peer", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const b = machine("desktop");
    use(b);
    const dir = ensureDataTree(world(b));
    commitRaw(dir, { "machines/laptop/MACHINE.json": null }, "drop the peer dir");
    expect(headFiles(dir)).toEqual(["machines/desktop/MACHINE.json"]);
    git.git(origin, ["branch", "-D", "sil-data"]);
    git.git(b.target, ["fetch", "-q", "--prune", "origin"]);
    expect(git.refExists(b.target, "refs/remotes/origin/sil-data")).toBe(false);
    writeSyncState(W, emptySyncState());

    const fetchErr = thrown(() => fetchData(world(b)));
    expect(fetchErr).toBeInstanceOf(SyncError);
    expect(fetchErr?.message).toContain("vanished");
    expect(readSyncState(W).errors.fetch).toContain("machines/laptop");
    const pushErr = thrown(() => pushIfDue(world(b), new Date(), true));
    expect(pushErr).toBeInstanceOf(SyncError);
    expect(readSyncState(W).errors.push).toContain("vanished");
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");
  });

  test("a vanished branch is not recreated when only a merged side ancestor remembers a peer", () => {
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[log]\n\tdiffMerges = off\n[core]\n\tquotePath = true\n");
    const a = machine("laptop");
    use(a);
    const dir = ensureDataTree(world(a));
    // The peer dir comes and goes on a side branch, so the merge and its first parent never show it.
    git.git(dir, ["checkout", "-q", "-b", "side"]);
    commitRaw(dir, { "machines/desktop/MACHINE.json": "{}\n" }, "peer on the side");
    commitRaw(dir, { "machines/desktop/MACHINE.json": null }, "peer gone");
    git.git(dir, ["checkout", "-q", "sil-data"]);
    git.git(dir, ["merge", "-q", "--no-ff", "--no-edit", "side"]);
    expect(headFiles(dir)).toEqual(["machines/laptop/MACHINE.json"]);
    expect(readSyncState(W).remote_seen).toBeNull();
    expect(git.refExists(a.target, "refs/remotes/origin/sil-data")).toBe(false);

    const fetchErr = thrown(() => fetchData(world(a)));
    expect(fetchErr).toBeInstanceOf(SyncError);
    expect(fetchErr?.message).toContain("vanished");
    expect(readSyncState(W).errors.fetch).toContain("machines/desktop");
    const pushErr = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(pushErr).toBeInstanceOf(SyncError);
    expect(readSyncState(W).errors.push).toContain("vanished");
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");
  });

  test("the head ls-remote showed stays recorded when the fetch fails", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const listed = peer()({ "machines/zz/note.json": "{}\n" });
    expect(readSyncState(W).remote_seen).not.toBe(listed);

    const err = thrown(() =>
      fetchData(world(a), {
        interrupt: (point) => {
          if (point === "listed") git.git(a.target, ["remote", "set-url", "origin", join(tmp, "gone.git")]);
        },
      }),
    );
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("git fetch");
    expect(readSyncState(W).remote_seen).toBe(listed);
  });

  test("a newer head the fetch brought stays recorded when integration fails", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const dir = paths.syncDir(W);
    const advance = peer();
    commitRaw(dir, { "machines/laptop/clash.json": "local\n" }, "local side");
    const listed = git.git(origin, ["rev-parse", "sil-data"]);
    let newer = "";

    const err = thrown(() =>
      fetchData(world(a), {
        interrupt: (point) => {
          if (point === "listed") newer = advance({ "machines/laptop/clash.json": "peer\n" });
        },
      }),
    );
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("merging origin/sil-data failed");
    expect(newer).not.toBe(listed);
    expect(readSyncState(W).remote_seen).toBe(newer);
  });

  test("the operator's merge options cannot make a push drop peer commits", () => {
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, '[branch "sil-data"]\n\tmergeOptions = --no-commit\n');
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const advanced = peer()({ "machines/zz/note.json": "{}\n" });
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));

    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    expect(git.isAncestor(origin, advanced, "sil-data")).toBe(true);
    expect(originFiles()).toContain("machines/zz/note.json");
    expect(originFiles()).toContain("machines/laptop/events/usage_events/00000001.jsonl");
    expect(git.git(paths.syncDir(W), ["status", "--porcelain"])).toBe("");
  });

  test("a HEAD that does not contain the fetched remote head is never pushed", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const advanced = peer()({ "machines/zz/note.json": "{}\n" });
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const local = git.git(dir, ["rev-parse", "HEAD"]);

    // Integration that reported success and left HEAD behind the remote.
    const err = thrown(() =>
      pushIfDue(world(a), new Date(), true, { beforePush: () => void git.git(dir, ["reset", "-q", "--hard", local]) }),
    );
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("does not contain");
    expect(readSyncState(W).errors.push).toContain("does not contain");
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(advanced);
  });

  test("the operator's merge strategy cannot make a push drop a peer's files", () => {
    appendFileSync(process.env["GIT_CONFIG_GLOBAL"]!, "[pull]\n\ttwohead = ours\n");
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const advanced = peer()({ "machines/zz/note.json": "{}\n" });
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));

    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    expect(git.isAncestor(origin, advanced, "sil-data")).toBe(true);
    expect(git.git(origin, ["rev-parse", "sil-data:machines/zz"])).toBe(git.git(origin, ["rev-parse", `${advanced}:machines/zz`]));
    expect(originFiles()).toContain("machines/laptop/events/usage_events/00000001.jsonl");
  });

  test("a HEAD that changes a peer's dir is never pushed", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    const advanced = peer()({ "machines/zz/note.json": "{}\n" });
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);

    // Contains the remote head, with a peer's file rewritten on top.
    const err = thrown(() =>
      pushIfDue(world(a), new Date(), true, { beforePush: () => commitRaw(dir, { "machines/zz/note.json": "changed\n" }, "touch a peer") }),
    );
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("machines/zz");
    expect(readSyncState(W).errors.push).toContain("machines/zz");
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(advanced);
  });

  test("the push sends the commit that was checked, not a later HEAD", () => {
    const a = machine("laptop");
    use(a);
    exportNew(world(a));
    pushIfDue(world(a), new Date(), true);
    appendRecord("usage_events", usage("s-1"));
    exportNew(world(a));
    const dir = paths.syncDir(W);
    const checked = git.git(dir, ["rev-parse", "HEAD"]);
    let moved = false;

    const out = pushIfDue(world(a), new Date(), true, {
      afterCheck: () => {
        commitRaw(dir, { "machines/zz/late.json": "{}\n" }, "after the check");
        moved = true;
      },
    });
    expect(out).toBe("pushed");
    expect(moved).toBe(true);
    expect(git.git(origin, ["rev-parse", "sil-data"])).toBe(checked);
    expect(readSyncState(W).remote_seen).toBe(checked);
  });

  test("fetchData: a branch origin never had is fine, one that vanished is an error", () => {
    const a = machine("laptop");
    use(a);
    fetchData(world(a));
    expect(readSyncState(W).errors.fetch).toBeNull();
    pushIfDue(world(a), new Date(), true);
    fetchData(world(a));
    const fetched = readSyncState(W).last_fetch;

    git.git(origin, ["branch", "-D", "sil-data"]);
    const err = thrown(() => fetchData(world(a)));
    expect(err).toBeInstanceOf(SyncError);
    expect(err?.message).toContain("vanished");
    expect(readSyncState(W).errors.fetch).toContain("vanished");
    expect(readSyncState(W).last_fetch).toBe(fetched);

    // A pruning fetch drops the remote-tracking ref; the branch still counts as seen.
    git.git(a.target, ["fetch", "-q", "--prune", "origin"]);
    expect(git.refExists(a.target, "refs/remotes/origin/sil-data")).toBe(false);
    expect(thrown(() => fetchData(world(a)))?.message).toContain("vanished");
    const pushErr = thrown(() => pushIfDue(world(a), new Date(), true));
    expect(pushErr).toBeInstanceOf(SyncError);
    expect(readSyncState(W).errors.push).toContain("vanished");
    expect(git.git(origin, ["branch", "--list", "sil-data"])).toBe("");
  });
});

describe("sync state", () => {
  test("a missing document reads as the empty state and a written one reads back", () => {
    use(machine("laptop"));
    const empty = readSyncState(W);
    expect(empty).toEqual({
      last_export: null,
      last_push: null,
      last_fetch: null,
      last_pull: null,
      exported: {},
      worldless: {},
      worldless_scanned: {},
      quarantined: {},
      remote_seen: null,
      errors: { tree: null, export: null, push: null, fetch: null },
      pull_error: null,
      last_pull_result: null,
    });
    const s = { ...empty, last_push: "2026-12-08T10:00:00.000Z", exported: { usage_events: 4 } };
    writeSyncState(W, s);
    expect(readSyncState(W)).toEqual(s);
  });

  test("a malformed document throws instead of reading as empty", () => {
    use(machine("laptop"));
    const empty = readSyncState(W);
    saveDoc("sync_state", W, { ...empty, exported: { usage_events: "four" } });
    expect(thrown(() => readSyncState(W))).toBeInstanceOf(StateReadError);
    saveDoc("sync_state", W, { last_export: null });
    expect(thrown(() => readSyncState(W))).toBeInstanceOf(StateReadError);
    saveDoc("sync_state", W, { ...empty, errors: { tree: null, export: 3, push: null, fetch: null } });
    expect(thrown(() => readSyncState(W))).toBeInstanceOf(StateReadError);
  });

  test("the last pull result: absent reads as none, a valid one reads back, a malformed one throws", () => {
    use(machine("laptop"));
    const { last_pull_result: _, ...legacy } = emptySyncState();
    saveDoc("sync_state", W, legacy);
    expect(readSyncState(W).last_pull_result).toBeNull();
    const pull = { pulled: false, from: "a", to: "b", reason: "dirty", note: null, ready_error: null, removed: [], kept: [{ pattern: "p", link: "/l", reason: "r" }], problems: ["p1"] };
    writeSyncState(W, { ...emptySyncState(), last_pull_result: pull });
    expect(readSyncState(W).last_pull_result).toEqual(pull);
    // A record from before problems were split from the note has none.
    const { problems: _p, ...older } = pull;
    saveDoc("sync_state", W, { ...emptySyncState(), last_pull_result: older });
    expect(readSyncState(W).last_pull_result?.problems).toEqual([]);
    // A legacy failure note counts as a problem until the next pull overwrites it.
    saveDoc("sync_state", W, { ...emptySyncState(), last_pull_result: { ...older, note: "links not fully reconciled (cannot list /x: EACCES)" } });
    expect(readSyncState(W).last_pull_result?.problems).toEqual(["links not fully reconciled (cannot list /x: EACCES)"]);
    saveDoc("sync_state", W, { ...emptySyncState(), last_pull_result: { ...pull, problems: [3] } });
    expect(thrown(() => readSyncState(W))?.message).toContain("last_pull_result is not a pull record");
    saveDoc("sync_state", W, { ...emptySyncState(), last_pull_result: { ...pull, kept: [{ pattern: "p" }] } });
    expect(thrown(() => readSyncState(W))?.message).toContain("last_pull_result is not a pull record");
    saveDoc("sync_state", W, { ...emptySyncState(), last_pull_result: "pulled" });
    expect(thrown(() => readSyncState(W))).toBeInstanceOf(StateReadError);
  });
});

describe("origin's diagnostics", () => {
  /** A fake ssh that fails and echoes a URL with a password, and bare secrets, as a remote might. */
  function fakeSsh(): string {
    const ssh = join(tmp, "fake-ssh");
    writeFileSync(ssh, "#!/bin/sh\necho 'fatal: could not read from ssh://git:hunter2pass@example.invalid/repo.git' >&2\necho 'remote: tokens hunter2pass firstpush0ne secondpush2wo refused' >&2\nexit 128\n");
    chmodSync(ssh, 0o755);
    return ssh;
  }

  test("a failing ls-remote or fetch names no credential", () => {
    const a = machine("laptop");
    use(a);
    const saved = process.env["GIT_SSH_COMMAND"];
    process.env["GIT_SSH_COMMAND"] = fakeSsh();
    try {
      git.git(a.target, ["remote", "set-url", "origin", "ssh://git:hunter2pass@example.invalid/repo.git"]);
      const err = thrown(() => ensureDataTree(world(a)));
      expect(err).toBeInstanceOf(SyncError);
      expect(err?.message).toContain("git ls-remote");
      expect(err?.message).not.toContain("hunter2pass");
      expect(readSyncState(W).errors.tree).not.toContain("hunter2pass");
    } finally {
      if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
      else process.env["GIT_SSH_COMMAND"] = saved;
    }
    // The fetch itself failing, after ls-remote answered.
    git.git(a.target, ["remote", "set-url", "origin", origin]);
    expect(pushIfDue(world(a), new Date(), true)).toBe("pushed");
    const ssh = fakeSsh();
    const fetchErr = thrown(() =>
      fetchData(world(a), {
        interrupt: () => {
          process.env["GIT_SSH_COMMAND"] = ssh;
          git.git(a.target, ["remote", "set-url", "origin", "ssh://git:hunter2pass@example.invalid/repo.git"]);
        },
      }),
    );
    if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
    else process.env["GIT_SSH_COMMAND"] = saved;
    expect(fetchErr).toBeInstanceOf(SyncError);
    expect(fetchErr?.message).toContain("git fetch");
    expect(fetchErr?.message).not.toContain("hunter2pass");
    expect(readSyncState(W).errors.fetch).not.toContain("hunter2pass");
  });

  test("a failing push names no credential", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    const saved = process.env["GIT_SSH_COMMAND"];
    process.env["GIT_SSH_COMMAND"] = fakeSsh();
    try {
      git.git(a.target, ["remote", "set-url", "--push", "origin", "ssh://git:hunter2pass@example.invalid/repo.git"]);
      git.git(a.target, ["remote", "set-url", "--add", "--push", "origin", "ssh://git:firstpush0ne@one.invalid/repo.git"]);
      git.git(a.target, ["remote", "set-url", "--add", "--push", "origin", "ssh://git:secondpush2wo@two.invalid/repo.git"]);
      const err = thrown(() => pushIfDue(world(a), new Date(), true));
      expect(err).toBeInstanceOf(SyncError);
      expect(err?.message).toContain("git push");
      expect(err?.message).not.toContain("hunter2pass");
      expect(err?.message).not.toContain("firstpush0ne");
      expect(err?.message).not.toContain("secondpush2wo");
      expect(readSyncState(W).errors.push).not.toContain("hunter2pass");
    } finally {
      if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
      else process.env["GIT_SSH_COMMAND"] = saved;
    }
  });
});

describe("fix round 4: masking across every URL", () => {
  test("a secret that is a prefix of another URL's secret leaves no tail", () => {
    const shorter = "https://bot:syntheticCommon@one.invalid/repo.git";
    const longer = "https://bot:syntheticCommon-visibleTail@two.invalid/repo.git";
    const text = "remote: token syntheticCommon-visibleTail refused, then syntheticCommon refused";
    for (const urls of [[shorter, longer], [longer, shorter]]) {
      expect(redactRemote(text, urls)).toBe("remote: token *** refused, then *** refused");
    }
    // An https user name is a secret too, raw and percent-decoded.
    expect(redactRemote("denied for tokenAsUser-long%21 and tokenAsUser-long! and tokenAsUser", ["https://tokenAsUser@one.invalid/r.git", "https://tokenAsUser-long%21@two.invalid/r.git"])).toBe(
      "denied for *** and *** and ***",
    );
  });

  test("a failing push with a short and a long push credential shows neither, nor the tail", () => {
    const a = machine("laptop");
    use(a);
    ensureDataTree(world(a));
    const ssh = join(tmp, "fake-ssh-tail");
    writeFileSync(ssh, "#!/bin/sh\necho 'remote: syntheticCommon-visibleTail refused; syntheticCommon refused' >&2\nexit 128\n");
    chmodSync(ssh, 0o755);
    const saved = process.env["GIT_SSH_COMMAND"];
    process.env["GIT_SSH_COMMAND"] = ssh;
    try {
      git.git(a.target, ["remote", "set-url", "--push", "origin", "ssh://git:syntheticCommon@one.invalid/repo.git"]);
      git.git(a.target, ["remote", "set-url", "--add", "--push", "origin", "ssh://git:syntheticCommon-visibleTail@two.invalid/repo.git"]);
      const err = thrown(() => pushIfDue(world(a), new Date(), true));
      expect(err).toBeInstanceOf(SyncError);
      expect(err?.message).toContain("*** refused; *** refused");
      expect(err?.message).not.toContain("visibleTail");
      expect(err?.message).not.toContain("syntheticCommon");
      expect(readSyncState(W).errors.push).not.toContain("visibleTail");
    } finally {
      if (saved === undefined) delete process.env["GIT_SSH_COMMAND"];
      else process.env["GIT_SSH_COMMAND"] = saved;
    }
  });

  test("with no URL to look up, a URL in the text still loses its userinfo", () => {
    const notARepo = join(tmp, "not-a-repo");
    mkdirSync(notARepo);
    const res = { code: 128, stdout: Buffer.alloc(0), stderr: "fatal: unable to access 'https://bot:s3cretvalue@host.invalid/repo.git/': denied\n" };
    const err = remoteFailure(notARepo, ["fetch", "origin"], res);
    expect(err.message).toBe("git fetch origin: fatal: unable to access 'https://***@host.invalid/repo.git/': denied");
  });
});

describe("fix round 4: git version gate", () => {
  afterEach(() => setGitVersionProbe(null));

  const refusal = (text: string): string | undefined => {
    setGitVersionProbe(() => text);
    return thrown(() => requireSyncGit())?.message;
  };

  test("an older git is refused with the version found", () => {
    expect(refusal("git version 2.45.2\n")).toBe("sil sync needs git 2.46 or newer (found 2.45.2)");
    expect(refusal("git version 2.39.5 (Apple Git-154)\n")).toBe("sil sync needs git 2.46 or newer (found 2.39.5)");
    expect(refusal("git version 1.9.1\n")).toBe("sil sync needs git 2.46 or newer (found 1.9.1)");
    setGitVersionProbe(() => "git version 2.45.2\n");
    expect(thrown(() => requireSyncGit())).toBeInstanceOf(SyncError);
  });

  test("2.46 and newer pass, in every spelling git prints", () => {
    for (const ok of ["git version 2.46.0\n", "git version 2.54.0 (Apple Git-157)\n", "git version 2.47.1.windows.1\n", "git version 2.46.0-rc1\n", "git version 2.50.GIT\n", "git version 3.0.0\n", "git version 10.1.0\n"]) {
      expect(refusal(ok)).toBeUndefined();
    }
  });

  test("a version that cannot be read is refused, not assumed new enough", () => {
    expect(refusal("gti: command not found\n")).toBe('sil sync needs git 2.46 or newer (could not read a version from "gti: command not found")');
    expect(refusal("")).toBe('sil sync needs git 2.46 or newer (could not read a version from "")');
  });

  test("git is asked once per process", () => {
    let asked = 0;
    setGitVersionProbe(() => {
      asked++;
      return "git version 2.45.2\n";
    });
    expect(thrown(() => requireSyncGit())).toBeDefined();
    expect(thrown(() => requireSyncGit())).toBeDefined();
    expect(asked).toBe(1);
  });

  test("the installed git is read when nothing is stubbed", () => {
    setGitVersionProbe(null);
    const installed = /^git version (\d+)\.(\d+)/.exec(git.git(tmp, ["version"]))!;
    const newEnough = Number(installed[1]) > 2 || (Number(installed[1]) === 2 && Number(installed[2]) >= 46);
    expect(thrown(() => requireSyncGit()) === undefined).toBe(newEnough);
  });
});

describe("fix round 5", () => {
  afterEach(() => setGitVersionProbe(null));

  const failed = { code: 128, stdout: Buffer.alloc(0), stderr: "fatal: https://bot:s3cretvalue@host.invalid/repo.git refused; pushtok3nvalue and fetchtok3nvalue denied\n" };
  const listing = (urls: string): RunResult => ({ code: 0, stdout: Buffer.from(urls), stderr: "" });

  test("a URL lookup that throws does not lose the other lookup or the mask", () => {
    for (const thrower of [0, 1]) {
      let calls = 0;
      const lookup = (_repo: string, args: string[]): RunResult => {
        if (calls++ === thrower) throw new SyncError("git remote get-url could not start: spawn failed");
        return listing(args.includes("--push") ? "ssh://git:pushtok3nvalue@one.invalid/r.git\n" : "ssh://git:fetchtok3nvalue@two.invalid/r.git\n");
      };
      const err = remoteFailure(tmp, ["push", "origin"], failed, lookup);
      expect(calls).toBe(2);
      const [push, fetch] = thrower === 0 ? ["***", "fetchtok3nvalue"] : ["pushtok3nvalue", "***"];
      expect(err.message).toBe(`git push origin: fatal: https://***@host.invalid/repo.git refused; ${push} and ${fetch} denied`);
    }
  });

  test("with git unable to start for either lookup, the diagnostic is still masked and returned", () => {
    const err = thrown(() => remoteFailure(join(tmp, "no-such-dir"), ["fetch", "origin"], failed));
    expect(err).toBeUndefined();
    const out = remoteFailure(join(tmp, "no-such-dir"), ["fetch", "origin"], failed);
    expect(out.message).toBe("git fetch origin: fatal: https://***@host.invalid/repo.git refused; pushtok3nvalue and fetchtok3nvalue denied");
  });

  test("a git version that exits nonzero is refused whatever it printed", () => {
    setGitVersionProbe(() => ({ code: 1, stdout: "git version 2.54.0\n" }));
    expect(thrown(() => requireSyncGit())?.message).toBe("sil sync needs git 2.46 or newer (git version exited 1)");
    setGitVersionProbe(() => ({ code: 0, stdout: "git version 2.54.0\n" }));
    expect(thrown(() => requireSyncGit())).toBeUndefined();
  });
});
