// sil skill-patch stage, then sil review show --json / --diff and accept: the
// contract the pull-request tool reads.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { loadConfig, saveConfig } from "@sil/core";
import { git } from "@sil/curriculum";
import { closeState } from "@sil/statedb";
import { run } from "../src/main.ts";

const CLI = join(import.meta.dir, "..", "src", "main.ts");

const TARGET = "skills/qa-bounce/SKILL.md";
const BASE = "# QA bounce\n\nStep one.\nStep two.\n";
const REVISED = "# QA bounce\n\nStep one.\nStep two, after checking the ticket.\n";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-skill-patch-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  closeState();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

async function capture(argv: string[]): Promise<{ code: number; out: string }> {
  const chunks: string[] = [];
  const origWrite = process.stdout.write.bind(process.stdout);
  const origLog = console.log;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(chunk.toString());
    return true;
  }) as typeof process.stdout.write;
  console.log = (...args: unknown[]) => chunks.push(args.map(String).join(" ") + "\n");
  try {
    const code = await run(argv);
    return { code, out: chunks.join("") };
  } finally {
    process.stdout.write = origWrite;
    console.log = origLog;
  }
}

function setup(): { brain: string; links: string } {
  const brain = join(tmp, "synergy-brain");
  git.ensureRepo(brain);
  const full = join(brain, TARGET);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, BASE);
  git.git(brain, ["add", "--", TARGET]);
  git.git(brain, ["commit", "-q", "-m", "chore: fixture"]);
  const links = join(tmp, "links");
  mkdirSync(links, { recursive: true });
  const cfg = loadConfig();
  cfg.worlds = cfg.worlds.map((w) =>
    w.name === "default" ? { ...w, skills_link_dir: links, patch_repo: { path: brain, label: "synergy-brain", root: "skills/" } } : w,
  );
  saveConfig(cfg);
  return { brain, links };
}

describe("sil skill-patch", () => {
  test("stage, show --json, show --diff, list, accept records only", async () => {
    expect(await run(["init"])).toBe(0);
    const { brain, links } = setup();
    const brainHead = git.git(brain, ["rev-parse", "HEAD"]);
    const revised = join(tmp, "revised.md");
    writeFileSync(revised, REVISED);

    const staged = await capture(["skill-patch", "stage", "--world", "default", "--target", TARGET, "--file", revised, "--rationale", "step two skips the ticket"]);
    expect(staged.code).toBe(0);

    const shown = await capture(["review", "show", "patch-qa-bounce", "--world", "default", "--json"]);
    expect(shown.code).toBe(0);
    const view = JSON.parse(shown.out);
    expect(view).toMatchObject({ pattern: "patch-qa-bounce", type: "skill-patch", rationale: "step two skips the ticket", evidence: [] });
    expect(view.reviewed_state).toMatch(/^[0-9a-f]{64}$/);
    expect(view.patch).toMatchObject({ repo: "synergy-brain", target_path: TARGET, base_commit: brainHead, base_blob: git.git(brain, ["rev-parse", `HEAD:${TARGET}`]) });

    const diff = await capture(["review", "show", "patch-qa-bounce", "--world", "default", "--diff"]);
    expect(diff.code).toBe(0);
    expect(diff.out).toBe(view.patch.diff);
    expect(diff.out.startsWith(`diff --git a/${TARGET} b/${TARGET}\n`)).toBe(true);

    const listed = await capture(["review", "list", "--world", "default"]);
    expect(listed.out).toContain(`patch=synergy-brain:${TARGET}`);

    const accepted = await capture(["review", "accept", "patch-qa-bounce", "--world", "default", "--reviewed-state", view.reviewed_state]);
    expect(accepted.code).toBe(0);
    expect(accepted.out).toContain("recorded the accepted skill-patch");
    expect(readdirSync(links)).toEqual([]);
    expect(git.git(brain, ["rev-parse", "HEAD"])).toBe(brainHead);
    expect(git.git(brain, ["status", "--porcelain"])).toBe("");
  });

  test("show --diff on a non-tty prints the raw diff: no ESC byte, final newline", async () => {
    expect(await run(["init"])).toBe(0);
    setup();
    const revised = join(tmp, "revised.md");
    writeFileSync(revised, REVISED);
    const staged = await capture(["skill-patch", "stage", "--world", "default", "--target", TARGET, "--file", revised, "--rationale", "step two skips the ticket"]);
    expect(staged.code).toBe(0);
    closeState();
    // A real child process with piped stdout, so nothing can treat it as a tty.
    const p = Bun.spawnSync(["bun", CLI, "review", "show", "patch-qa-bounce", "--world", "default", "--diff"], {
      env: { ...process.env, FORCE_COLOR: "1", CLICOLOR_FORCE: "1" },
      cwd: tmp,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(p.exitCode).toBe(0);
    const out = p.stdout.toString();
    expect(out.startsWith(`diff --git a/${TARGET} b/${TARGET}\n`)).toBe(true);
    expect(out.includes("\x1b")).toBe(false);
    expect(out.endsWith("\n")).toBe(true);
    expect(out.endsWith("\n\n")).toBe(false);
  });
});
