import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadConfig, saveConfig, RULE_START, RULE_END, StateReadError, type Scorecard } from "@sil/core";
import { load as loadScorecards, rebuild } from "@sil/feedback";
import { agentStoreFile, buildDeliveryCache } from "@sil/openclaw";
import { invoke } from "@sil/ops";
import { appendRecord, closeState, readRecords } from "@sil/statedb";
import { listLessons, loadEntry, putLesson } from "@sil/store";
import { buildStore, sampleEvents } from "../../../packages/openclaw/test/fixtures/store.ts";
import { run } from "../src/main.ts";

const REPO_ROOT = resolve(import.meta.dir, "..", "..", "..");
const ENV_KEYS = ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR", "OPENCLAW_CONFIG_DIR", "OPENCLAW_WORKSPACE_DIR", "CLAUDE_PLUGIN_ROOT"];

let tmp: string;
let ocDir: string;
let out: string[];
const saved: Record<string, string | undefined> = {};
const realLog = console.log;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-cli-openclaw-"));
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  // CLAUDE_CONFIG_DIR: a fresh init imports the learned rules into the
  // CLAUDE.md Claude Code loads, and homedir() ignores HOME.
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) process.env[k] = join(tmp, k.toLowerCase());
  process.env["CLAUDE_PLUGIN_ROOT"] = REPO_ROOT;
  delete process.env["OPENCLAW_WORKSPACE_DIR"];
  ocDir = join(tmp, "openclaw");
  process.env["OPENCLAW_CONFIG_DIR"] = ocDir;

  out = [];
  console.log = (...args: unknown[]) => {
    out.push(args.map(String).join(" "));
  };
});

afterEach(() => {
  closeState();
  console.log = realLog;
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

function installOpenclaw(): void {
  mkdirSync(join(ocDir, "agents", "main", "sessions"), { recursive: true });
  writeFileSync(join(ocDir, "openclaw.json"), JSON.stringify({ agents: { defaults: { workspace: join(tmp, "ws") } } }), "utf8");
}

function writeSession(sessionId: string): void {
  const dir = join(ocDir, "agents", "main", "sessions");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${sessionId}.jsonl`),
    `${JSON.stringify({ type: "session", id: sessionId, cwd: tmp })}\n${JSON.stringify({ type: "message", message: { role: "user", content: "hi" } })}\n`,
    "utf8",
  );
}

test("OpenClaw rule receipts count distinct sessions for the current revision without counting use", async () => {
  expect(await run(["init"])).toBe(0);
  const cfg = loadConfig();
  const world = cfg.worlds[0]!;
  const target = join(tmp, "managed");
  mkdirSync(target);
  world.target = target;
  world.rules_inject = true;
  saveConfig(cfg);
  const pattern = "check-callers";
  const oldAt = "2026-09-01T08:00:00.000Z";
  const revisedAt = "2026-09-01T12:00:00.000Z";
  const snapshot = (body: string, acceptedAt: string) => {
    writeFileSync(join(target, world.layout.rules_file), `${RULE_START}\n- ${body} <!--rule:${pattern}-->\n${RULE_END}\n`);
    writeFileSync(join(target, world.layout.ledger), JSON.stringify({ version: 1, entries: {
      [pattern]: { pattern, status: "promoted", artifact_type: "rule", promoted_at: oldAt, revised_at: acceptedAt },
    } }));
    return buildDeliveryCache(world).rule_revisions![0]!;
  };
  const card = async () => {
    const rows = await invoke("router.inventory", { world: world.name }) as { pattern: string; scorecard: Scorecard }[];
    return rows.find((row) => row.pattern === pattern)!.scorecard;
  };
  const oldToken = snapshot("Read every caller.", oldAt);
  expect((await card()).confirmed_delivery_since_revision).toBeNull();
  const receipt = (session: string, token: string, at: string) => run([
    "openclaw", "rule-delivered", "--world", world.name, "--session", session, "--revisions", token, "--at", at,
  ]);
  expect(await receipt("older-only", oldToken, oldAt)).toBe(0);
  expect(await receipt("both", oldToken, oldAt)).toBe(0);
  const newToken = snapshot("Read every affected caller.", revisedAt);
  expect(await receipt("old-prompt-late-record", newToken, oldAt)).toBe(0);
  expect(await receipt("both", newToken, revisedAt)).toBe(0);
  expect(await receipt("both", newToken, revisedAt)).toBe(0);
  expect(await card()).toMatchObject({
    confirmed_delivery_since_revision: { sessions: 1 }, uses_30d: 0, injected_30d: 0,
  });
  rebuild(world, cfg);
  expect(loadScorecards(world, cfg).find((row) => row.name === pattern)?.confirmed_delivery_since_revision).toEqual({ sessions: 1 });
  appendRecord("openclaw_rule_deliveries", { world: world.name, session_id: "invalid", ts: revisedAt, revisions: false });
  await expect(card()).rejects.toThrow(StateReadError);
});

describe("sil openclaw status", () => {
  test("reports a missing install instead of failing", async () => {
    const code = await run(["openclaw", "status", "--json"]);
    expect(code).toBe(0);
    const status = JSON.parse(out.join("\n")) as Record<string, unknown>;
    expect(status["installed"]).toBe(false);
    expect(status["sessions"]).toBe(0);
  });

  test("counts sessions once OpenClaw is there", async () => {
    installOpenclaw();
    writeSession("s1");
    expect(await run(["openclaw", "status", "--json"])).toBe(0);
    const status = JSON.parse(out.join("\n")) as Record<string, unknown>;
    expect(status["installed"]).toBe(true);
    expect(status["sessions"]).toBe(1);
    expect(status["plugin_installed"]).toBe(false);
  });
});

describe("sil openclaw install", () => {
  test("installs the plugin and the skill, and status then sees them", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);

    out = [];
    expect(await run(["openclaw", "install"])).toBe(0);
    expect(existsSync(join(ocDir, "extensions", "self-improvement-loop", "dist", "index.js"))).toBe(true);
    expect(existsSync(join(tmp, "ws", "skills", "self-improvement-loop", "SKILL.md"))).toBe(true);

    out = [];
    expect(await run(["openclaw", "status", "--json"])).toBe(0);
    const status = JSON.parse(out.join("\n")) as Record<string, unknown>;
    expect(status["plugin_installed"]).toBe(true);
    expect(status["skill_installed"]).toBe(true);
    expect(status["plugin_enabled"]).toBe(false);
  });

  test("writes the configured port and agents to the installed plugin config", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    const cfg = loadConfig();
    cfg.web.port = 9182;
    saveConfig(cfg);
    expect(await run(["openclaw", "install", "--agents", "first", "second"])).toBe(0);
    expect(JSON.parse(readFileSync(join(ocDir, "extensions", "self-improvement-loop", "sil-config.json"), "utf8"))).toEqual({
      agents: ["first", "second"],
      cacheFile: join(tmp, "sil_state_dir", "openclaw", "delivery-default.json"),
      sil: join(REPO_ROOT, "scripts", "sil"),
      state_dir: join(tmp, "sil_state_dir"),
      tokenFile: join(tmp, "sil_state_dir", "web-token"),
      webPort: 9182,
      world: "default",
    });
  });

  test("warns that hooks are disabled when no agents were selected", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    const err = spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await run(["openclaw", "install"])).toBe(0);
      expect(err).toHaveBeenCalledWith(expect.stringContaining("no agents configured"));
      expect(JSON.parse(readFileSync(join(ocDir, "extensions", "self-improvement-loop", "sil-config.json"), "utf8"))).toMatchObject({ agents: [] });
    } finally {
      err.mockRestore();
    }
  });

  test("--enable flips the flag in openclaw.json", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "install", "--enable"])).toBe(0);

    const cfg = JSON.parse(readFileSync(join(ocDir, "openclaw.json"), "utf8")) as Record<string, Record<string, Record<string, Record<string, unknown>>>>;
    expect(cfg["plugins"]!["entries"]!["self-improvement-loop"]!["enabled"]).toBe(true);
  });

  test("install and status report the same world's skill symlink grant", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    const previous = readFileSync(join(ocDir, "openclaw.json"), "utf8");
    const cfg = join(process.env["SIL_CONFIG_DIR"]!, "config.yaml");
    const repo = join(tmp, "target");
    mkdirSync(repo);
    writeFileSync(cfg, `worlds:\n  - name: default\n    target: ${repo}\n    skills_link_dir: ${join(ocDir, "skills-live")}\n`);
    const target = join(realpathSync(repo), "skills");
    const status = async () => {
      out = [];
      expect(await run(["openclaw", "status", "--json"])).toBe(0);
      return (JSON.parse(out.join("\n")) as Record<string, unknown>)["skill_targets"];
    };
    expect(await status()).toEqual([{ world: "default", target, listed: false }]);
    out = [];
    expect(await run(["openclaw", "install", "--enable"])).toBe(0);
    expect(out).toContain(`skill symlink target ${target}: listed`);
    expect(await status()).toEqual([{ world: "default", target, listed: true }]);
    expect(readFileSync(join(ocDir, "openclaw.json.sil-bak"), "utf8")).toBe(previous);
  });

  test("no OpenClaw install is a ConfigError, exit 2", async () => {
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "install"])).toBe(2);
  });
});

describe("sil openclaw scan and enqueue", () => {
  test("scan queues a session, enqueue marks it ended", async () => {
    installOpenclaw();
    writeSession("s1");
    expect(await run(["init"])).toBe(0);

    out = [];
    expect(await run(["openclaw", "scan", "--json"])).toBe(0);
    expect((JSON.parse(out.join("\n")) as Array<Record<string, unknown>>)[0]!["status"]).toBe("queued");

    out = [];
    expect(await run(["openclaw", "enqueue", "--session", "s1", "--ended", "--json"])).toBe(0);
    const result = (JSON.parse(out.join("\n")) as Array<Record<string, unknown>>)[0]!;
    expect(result["status"]).toBe("updated");
    expect(result["reason"]).toBe("ended");
  });

  test("an unknown session id exits 1", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "enqueue", "--session", "nope"])).toBe(1);
  });
});

describe("sil openclaw scan and enqueue from the SQLite store", () => {
  function storeFor(agentId: string, ids: string[], events = true): void {
    const file = agentStoreFile(agentId, { OPENCLAW_CONFIG_DIR: ocDir });
    mkdirSync(join(file, ".."), { recursive: true });
    const now = Date.now();
    buildStore(file, ids.map((id, i) => ({ id, key: `agent:${agentId}:${id}`, events: events ? sampleEvents(id, tmp) : [], updatedAt: now - i * 1000 })));
  }

  test("scan --agents queues only the listed agents' sessions", async () => {
    installOpenclaw();
    storeFor("software-factory", ["sf1"]);
    storeFor("inkitt", ["ik1"]);
    expect(await run(["init"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "scan", "--agents", "software-factory", "--max-age-hours", "24", "--json"])).toBe(0);
    const results = JSON.parse(out.join("\n")) as Array<Record<string, unknown>>;
    expect(results.map((r) => [r["session_id"], r["status"]])).toEqual([["sf1", "queued"]]);
    expect(loadEntry("pending", "ik1")).toBeNull();
  });

  test("scan --agents with an agent that has no store prints an error line and exits 1", async () => {
    installOpenclaw();
    storeFor("software-factory", ["sf1"]);
    expect(await run(["init"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "scan", "--agents", "software-factory,ghost"])).toBe(1);
    expect(out.some((l) => l.startsWith("error") && l.includes(agentStoreFile("ghost", { OPENCLAW_CONFIG_DIR: ocDir })))).toBe(true);
    expect(loadEntry("pending", "sf1")).not.toBeNull();
  });

  test("scan --agents skips a locked session, queues the other and exits 0", async () => {
    installOpenclaw();
    storeFor("software-factory", ["busy", "free"]);
    expect(await run(["init"])).toBe(0);
    const lock = join(process.env["SIL_STATE_DIR"]!, "sessions", "busy", "lock.lockdir");
    mkdirSync(lock, { recursive: true });
    writeFileSync(join(lock, "pid"), `${process.pid}\n`);
    out = [];
    let code: number;
    try {
      code = await run(["openclaw", "scan", "--agents", "software-factory", "--json"]);
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
    expect(code).toBe(0);
    const results = JSON.parse(out.join("\n")) as Array<Record<string, unknown>>;
    const byId = Object.fromEntries(results.map((r) => [r["session_id"], r]));
    expect(byId["busy"]).toMatchObject({ status: "skipped", reason: "session locked by another writer, retried next scan" });
    expect(byId["free"]!["status"]).toBe("queued");
  });

  test("enqueue --ended exits 0 for a session the store no longer has, so the plugin logs nothing", async () => {
    installOpenclaw();
    storeFor("software-factory", ["s1"]);
    expect(await run(["init"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "enqueue", "--session", "gone", "--agent", "software-factory", "--ended", "--json"])).toBe(0);
    const result = (JSON.parse(out.join("\n")) as Array<Record<string, unknown>>)[0]!;
    expect(result["status"]).toBe("skipped");
    expect(loadEntry("pending", "gone")).toBeNull();
  });

  test("enqueue --agent reads the store and --ended marks the entry", async () => {
    installOpenclaw();
    storeFor("software-factory", ["s1"]);
    expect(await run(["init"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "enqueue", "--session", "s1", "--agent", "software-factory", "--ended", "--json"])).toBe(0);
    const result = (JSON.parse(out.join("\n")) as Array<Record<string, unknown>>)[0]!;
    expect(result["status"]).toBe("queued");
    expect(loadEntry("pending", "s1")?.ended).toBe(true);
  });

  test("status counts store sessions and their queue entries", async () => {
    installOpenclaw();
    storeFor("software-factory", ["s1", "s2"]);
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "enqueue", "--session", "s1", "--agent", "software-factory"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "status", "--json"])).toBe(0);
    const status = JSON.parse(out.join("\n")) as { stores: unknown[] };
    expect(status.stores).toEqual([{ agent: "software-factory", engine: "sqlite", sessions: 2, queued: 1 }]);
  });

  test("status exits 1 and names the store that cannot be read", async () => {
    installOpenclaw();
    const file = agentStoreFile("broken", { OPENCLAW_CONFIG_DIR: ocDir });
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, "not a database");
    expect(await run(["init"])).toBe(0);
    out = [];
    expect(await run(["openclaw", "status"])).toBe(1);
    expect(out.some((l) => l.startsWith("store broken") && l.includes("error"))).toBe(true);
  });

  test("enqueue exits 1 when the session cannot be decoded, so the plugin logs it", async () => {
    installOpenclaw();
    const file = agentStoreFile("software-factory", { OPENCLAW_CONFIG_DIR: ocDir });
    mkdirSync(join(file, ".."), { recursive: true });
    buildStore(file, [{ id: "s1", key: "agent:software-factory:s1", events: [{ type: "message", message: { role: "user", content: "hi" } }], updatedAt: Date.now() }]);
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "enqueue", "--session", "s1", "--agent", "software-factory", "--ended"])).toBe(1);
    expect(loadEntry("failed", "s1")).not.toBeNull();
  });

  test("enqueue --unavailable records the reason when the store has no events", async () => {
    installOpenclaw();
    storeFor("software-factory", ["s1"], false);
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "enqueue", "--session", "s1", "--agent", "software-factory", "--ended", "--unavailable", "incognito"])).toBe(0);
    expect(loadEntry("done", "s1")?.result).toBe("skipped: transcript unavailable: incognito");
  });
});

describe("sil openclaw delivery verbs", () => {
  test("deliver writes a cache without requiring a local OpenClaw install", async () => {
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "deliver", "--world", "default"])).toBe(0);
    const path = join(tmp, "sil_state_dir", "openclaw", "delivery-default.json");
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ version: 1, world: "default" });
  });

  test("delivered counts CSV lesson ids once per session", async () => {
    expect(await run(["init"])).toBe(0);
    for (const id of ["one", "two"]) {
      putLesson({ id, world: "default", pattern: "check-output", text: id, created: "2026-10-01T00:00:00Z", deliveries: 0, reflection_id: null, repo: null });
    }
    const args = ["openclaw", "delivered", "--world", "default", "--session", "s1", "--lessons", "one,two"];
    expect(await run(args)).toBe(0);
    expect(await run(args)).toBe(0);
    expect(listLessons("default").map(({ deliveries }) => deliveries)).toEqual([1, 1]);
  });

  test("usage records a skill event through loop state", async () => {
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "usage", "--world", "default", "--session", "s1", "--skill", "verify-results"])).toBe(0);
    expect(readRecords("usage_events", "strict", "default").records).toEqual([
      {
        ts: expect.any(String),
        session_id: "s1",
        world: "default",
        kind: "skill",
        ref: "skill:verify-results",
        detail: {},
      },
    ]);
  });
});

describe("sil openclaw sync", () => {
  test("a modern config gets a deprecation reminder on stderr while sync still writes", async () => {
    installOpenclaw();
    writeFileSync(join(ocDir, "openclaw.json"), JSON.stringify({ meta: { lastTouchedVersion: "2026.10.8" } }));
    expect(await run(["init"])).toBe(0);
    const original = console.error;
    const errors: string[] = [];
    console.error = (...args: unknown[]) => errors.push(args.map(String).join(" "));
    try {
      expect(await run(["openclaw", "sync", "--workspace", join(tmp, "ws")])).toBe(0);
    } finally {
      console.error = original;
    }
    expect(errors.join("\n")).toMatch(/deprecated.*sil openclaw deliver/);
    expect(readFileSync(join(tmp, "ws", "AGENTS.md"), "utf8")).toContain("<!--sil:end-->");
  });
  test("--dry-run prints the block and writes nothing", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);

    out = [];
    expect(await run(["openclaw", "sync", "--dry-run"])).toBe(0);
    expect(out.join("\n")).toContain("<!--sil:start-->");
    expect(existsSync(join(tmp, "ws", "AGENTS.md"))).toBe(false);
  });

  test("writes the block into the workspace file", async () => {
    installOpenclaw();
    expect(await run(["init"])).toBe(0);
    expect(await run(["openclaw", "sync"])).toBe(0);
    expect(readFileSync(join(tmp, "ws", "AGENTS.md"), "utf8")).toContain("<!--sil:end-->");
  });
});
