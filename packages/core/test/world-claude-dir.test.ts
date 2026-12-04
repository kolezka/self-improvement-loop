// worldClaudeConfigDir: where a world's skills and agents are linked. A world
// that names its own Claude config dir must not depend on the env of whichever
// process happens to accept the artifact.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";
import { Config, World, worldClaudeConfigDir, worldSkillsLinkDir } from "../src/index.ts";

let saved: string | undefined;
beforeEach(() => {
  saved = process.env["CLAUDE_CONFIG_DIR"];
});
afterEach(() => {
  if (saved === undefined) delete process.env["CLAUDE_CONFIG_DIR"];
  else process.env["CLAUDE_CONFIG_DIR"] = saved;
});

describe("worldClaudeConfigDir", () => {
  test("a world's own dir wins over CLAUDE_CONFIG_DIR", () => {
    process.env["CLAUDE_CONFIG_DIR"] = "/tmp/some-other-world/.claude";
    const world = World.parse({ name: "default", claude_config_dir: "/opt/claude-a" });
    expect(worldClaudeConfigDir(world)).toBe("/opt/claude-a");
  });

  test("~ is expanded", () => {
    const world = World.parse({ name: "default", claude_config_dir: "~/.claude" });
    expect(worldClaudeConfigDir(world)).toBe(join(homedir(), ".claude"));
  });

  test("null keeps the env behaviour", () => {
    process.env["CLAUDE_CONFIG_DIR"] = "/tmp/env-claude";
    const world = World.parse({ name: "default" });
    expect(world.claude_config_dir).toBeNull();
    expect(worldClaudeConfigDir(world)).toBe("/tmp/env-claude");
    delete process.env["CLAUDE_CONFIG_DIR"];
    expect(worldClaudeConfigDir(world)).toBe(join(homedir(), ".claude"));
  });

  test.each(["", "relative/.claude", "./x"])("a path that would resolve against cwd is refused (%p)", (bad) => {
    expect(World.safeParse({ name: "default", claude_config_dir: bad }).success).toBe(false);
  });

  test("an existing config without the field still loads", () => {
    const cfg = Config.parse({ worlds: [{ name: "default" }, { name: "inkitt", repos: ["/x"] }] });
    expect(cfg.worlds.map((w) => w.claude_config_dir)).toEqual([null, null]);
  });
});

describe("worldSkillsLinkDir", () => {
  test("defaults to <claude config dir>/skills", () => {
    const world = World.parse({ name: "default", claude_config_dir: "/opt/claude-a" });
    expect(worldSkillsLinkDir(world)).toBe("/opt/claude-a/skills");
  });

  test("skills_link_dir wins and ~ is expanded", () => {
    const world = World.parse({ name: "default", claude_config_dir: "/opt/claude-a", skills_link_dir: "~/.openclaw/skills-live" });
    expect(worldSkillsLinkDir(world)).toBe(join(homedir(), ".openclaw", "skills-live"));
  });

  test.each(["", "relative/skills", "./x"])("a relative skills_link_dir is refused (%p)", (bad) => {
    expect(World.safeParse({ name: "default", skills_link_dir: bad }).success).toBe(false);
  });

  test.each(["", "relative/skills"])("a relative skill_inventory_dirs item is refused (%p)", (bad) => {
    expect(World.safeParse({ name: "default", skill_inventory_dirs: ["/abs", bad] }).success).toBe(false);
  });

  test("an existing config without the fields still loads", () => {
    const world = World.parse({ name: "default" });
    expect(world.skills_link_dir).toBeNull();
    expect(world.skill_inventory_dirs).toEqual([]);
  });
});
