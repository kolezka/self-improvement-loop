import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fsx, paths, RULE_END, RULE_START, StateReadError, World } from "@sil/core";
import { listLessons, putLesson } from "@sil/store";
import * as store from "@sil/store";
import * as openclaw from "../src/index.ts";

let tmp: string;
let world: World;
let savedState: string | undefined;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-openclaw-delivery-"));
  savedState = process.env.SIL_STATE_DIR;
  process.env.SIL_STATE_DIR = tmp;
  world = World.parse({ name: "demo", target: tmp });
});

afterEach(() => {
  if (savedState === undefined) delete process.env.SIL_STATE_DIR;
  else process.env.SIL_STATE_DIR = savedState;
  rmSync(tmp, { recursive: true, force: true });
});

function writeRules(rules: string): void {
  writeFileSync(join(tmp, "RULES.md"), `# Outside the managed block\n${RULE_START}\n${rules}\n${RULE_END}\n`);
}

function lesson(id: string, text = "Check the original result.", date = 1): void {
  putLesson({ id, text, world: world.name, pattern: "check-result", created: `2026-10-0${date}T00:00:00Z`, reflection_id: null, repo: null, deliveries: 0 });
}

function cachePath(): string {
  return join(tmp, "openclaw", "delivery-demo.json");
}

test("writes versioned delivery JSON with the accepted rules verbatim", () => {
  const rules = "- Check all callers.\n  Keep indentation.";
  writeRules(rules);
  lesson("first");

  expect(openclaw.deliveryCacheFile("demo")).toBe(cachePath());
  expect(openclaw.writeDeliveryCache(world)).toBe(cachePath());
  expect(JSON.parse(readFileSync(cachePath(), "utf8"))).toEqual({
    version: 1,
    world: "demo",
    generated_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
    rules,
    lessons: [{ id: "first", text: "Check the original result." }],
  });
});

test("includes the first two lessons but leaves out the one beyond the character budget", () => {
  lesson("overflow", "c".repeat(3000), 1);
  lesson("second", "b".repeat(1000), 2);
  lesson("first", "a".repeat(1000), 3);
  expect(openclaw.buildDeliveryCache(world).lessons.map(({ id }) => id)).toEqual(["first", "second"]);
});

test("marks a trimmed rules block instead of publishing more than the budget", () => {
  writeRules(`- ${"x".repeat(4500)}`);
  const rules = openclaw.buildDeliveryCache(world).rules;
  expect(rules).toEndWith("\n(rules trimmed by sil)");
  expect(rules.length).toBeLessThan(4000);
});

test("the manifest omits a cut rule and changes identity when a complete rule changes", () => {
  const rule = "- Check the relevant callers. <!--rule:check-callers-->";
  const clipped = `- ${"x".repeat(4500)} <!--rule:clipped-->`;
  writeRules(`${rule}\n${clipped}`);
  writeFileSync(join(tmp, "promotions.json"), JSON.stringify({ version: 1, entries: {
    "check-callers": { pattern: "check-callers", status: "promoted", artifact_type: "rule", promoted_at: "2026-10-01T00:00:00.000Z" },
    clipped: { pattern: "clipped", status: "promoted", artifact_type: "rule", promoted_at: "2026-10-01T00:00:00.000Z" },
  } }));
  const first = openclaw.buildDeliveryCache(world) as { rules: string; rule_revisions?: string[] };
  expect(first.rules).toEndWith("\n(rules trimmed by sil)");
  expect(first.rule_revisions).toEqual([expect.stringMatching(/^check-callers:[0-9a-f]{64}$/)]);
  writeRules(rule.replace("relevant", "affected"));
  const next = openclaw.buildDeliveryCache(world) as { rule_revisions?: string[] };
  expect(next.rule_revisions).toEqual([expect.stringMatching(/^check-callers:[0-9a-f]{64}$/)]);
  expect(next.rule_revisions).not.toEqual(first.rule_revisions);
});

test("an unreadable lesson fails the write and keeps the last good cache", () => {
  lesson("good");
  const path = openclaw.writeDeliveryCache(world);
  const before = readFileSync(path, "utf8");
  writeFileSync(join(paths.inboxDir(world.name), "broken.json"), "{not json");
  expect(() => openclaw.writeDeliveryCache(world)).toThrow(StateReadError);
  expect(readFileSync(path, "utf8")).toBe(before);
});

test("building a cache neither spends deliveries nor writes a file", () => {
  lesson("first");
  expect(openclaw.buildDeliveryCache(world, 1).lessons.map(({ id }) => id)).toEqual(["first"]);
  expect(listLessons(world.name)[0]?.deliveries).toBe(0);
  expect(existsSync(cachePath())).toBe(false);
});

test("counting twice for one session counts once; a second session counts again", () => {
  lesson("first");
  expect(openclaw.recordSessionDelivery(world.name, "s1", ["first", "first", "gone"])).toEqual(["first"]);
  expect(openclaw.recordSessionDelivery(world.name, "s1", ["first"])).toEqual([]);
  expect(listLessons(world.name)[0]?.deliveries).toBe(1);
  expect(openclaw.recordSessionDelivery(world.name, "s2", ["first"])).toEqual(["first"]);
  expect(listLessons(world.name)[0]?.deliveries).toBe(2);
});

test("a failure after incrementing the count cannot increment it again on retry", () => {
  lesson("first");
  const increment = store.markDelivered;
  const count = spyOn(store, "markDelivered").mockImplementation((worldName, id) => {
    increment(worldName, id);
    throw new Error("fixture interrupted delivery");
  });
  try {
    expect(() => openclaw.recordSessionDelivery(world.name, "s1", ["first"])).toThrow("fixture interrupted delivery");
  } finally {
    count.mockRestore();
  }
  expect(openclaw.recordSessionDelivery(world.name, "s1", ["first"])).toEqual([]);
  expect(listLessons(world.name)[0]?.deliveries).toBe(1);
});

test("an absent lesson does not reserve its ID for later attempts", () => {
  expect(openclaw.recordSessionDelivery(world.name, "s1", ["first"])).toEqual([]);
  lesson("first");
  expect(openclaw.recordSessionDelivery(world.name, "s1", ["first"])).toEqual(["first"]);
});

test("two concurrent processes count the same session only once", async () => {
  lesson("first");
  const module = new URL("../src/delivery.ts", import.meta.url).href;
  const children = [0, 1].map((i) => Bun.spawn([process.execPath, "-e", `
    import { recordSessionDelivery } from ${JSON.stringify(module)};
    await Bun.write("ready-${i}", "ready");
    while (!(await Bun.file("release").exists())) await Bun.sleep(5);
    console.log(JSON.stringify(recordSessionDelivery("demo", "same", ["first"])));
  `], { cwd: tmp, env: { HOME: tmp, SIL_STATE_DIR: tmp, SIL_DATA_DIR: tmp, SIL_CONFIG_DIR: tmp }, stdout: "pipe", stderr: "pipe" }));
  try {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && ![0, 1].every((i) => existsSync(join(tmp, `ready-${i}`)))) await Bun.sleep(5);
    expect([0, 1].every((i) => existsSync(join(tmp, `ready-${i}`)))).toBe(true);
    writeFileSync(join(tmp, "release"), "");
    const results = await Promise.all(children.map(async (child) => ({
      code: await child.exited,
      output: await new Response(child.stdout).text(),
      error: await new Response(child.stderr).text(),
    })));
    for (const result of results) expect({ code: result.code, error: result.error }).toEqual({ code: 0, error: "" });
    expect(results.map(({ output }) => JSON.parse(output)).flat()).toEqual(["first"]);
    expect(listLessons(world.name)[0]?.deliveries).toBe(1);
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill();
    await Promise.all(children.map((child) => child.exited));
  }
});

test("five sessions archive a lesson instead of offering it again", () => {
  lesson("first");
  for (let i = 0; i < 4; i++) openclaw.recordSessionDelivery(world.name, `s${i}`, ["first"]);
  expect(listLessons(world.name)[0]?.deliveries).toBe(4);
  expect(openclaw.recordSessionDelivery(world.name, "s4", ["first"])).toEqual(["first"]);
  expect(listLessons(world.name)).toEqual([]);
  expect(fsx.readJson(join(tmp, "inbox", "demo", "archive", "first.json"))).toMatchObject({ deliveries: 5 });
});

test("a torn temporary file never replaces the cache, and the next write replaces the inode", () => {
  writeRules("- Before");
  expect(openclaw.writeDeliveryCache(world)).toBe(cachePath());
  const oldCache = openSync(cachePath(), "r");
  try {
    writeFileSync(join(tmp, "openclaw", ".tmp-interrupted"), '{"version":1,');
    expect(fsx.readJson(cachePath())).toMatchObject({ rules: "- Before" });
    writeRules("- After");
    openclaw.writeDeliveryCache(world);
    expect(JSON.parse(readFileSync(oldCache, "utf8"))).toMatchObject({ rules: "- Before" });
    expect(fsx.readJson(cachePath())).toMatchObject({ rules: "- After" });
  } finally {
    closeSync(oldCache);
  }
});

test("an unreadable RULES.md fails the run and leaves the previous cache intact", () => {
  writeRules("- Keep the original rule.");
  lesson("first");
  openclaw.writeDeliveryCache(world);
  const before = readFileSync(cachePath(), "utf8");
  rmSync(join(tmp, "RULES.md"));
  mkdirSync(join(tmp, "RULES.md"));
  expect(() => openclaw.writeDeliveryCache(world)).toThrow(/RULES\.md/);
  expect(readFileSync(cachePath(), "utf8")).toBe(before);
});

test("a missing RULES.md delivers no rules", () => {
  lesson("first");
  expect(openclaw.buildDeliveryCache(world).rules).toBe("");
});

test("workspace sync refuses to overwrite a bootstrap file it cannot read", () => {
  const workspace = join(tmp, "ws");
  mkdirSync(workspace);
  const agents = join(workspace, "AGENTS.md");
  writeFileSync(agents, "# The user's own instructions\n");
  chmodSync(agents, 0o000);
  try {
    expect(() => openclaw.syncWorkspace(world, { workspace })).toThrow(/AGENTS\.md/);
  } finally {
    chmodSync(agents, 0o600);
  }
  expect(readFileSync(agents, "utf8")).toBe("# The user's own instructions\n");
});
