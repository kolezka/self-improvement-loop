import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cmdReviewAccept, cmdReviewReject } from "../src/commands/review.ts";
import { Config, saveConfig } from "@sil/core";
import type { Deps } from "../src/deps.ts";
import { run } from "../src/main.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-review-"));
  // CLAUDE_CONFIG_DIR: a fresh init imports the learned rules into the
  // CLAUDE.md Claude Code loads, and homedir() ignores HOME.
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_CONFIG_DIR"]) {
    saved[k] = process.env[k];
    process.env[k] = join(tmp, k.toLowerCase());
  }
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tmp, { recursive: true, force: true });
});

function captureStderr(fn: () => Promise<number>): Promise<{ code: number; stderr: string }> {
  const chunks: string[] = [];
  const origWrite = process.stderr.write.bind(process.stderr);
  process.stderr.write = ((chunk: string | Uint8Array) => {
    chunks.push(chunk.toString());
    return true;
  }) as typeof process.stderr.write;
  return fn()
    .then((code) => ({ code, stderr: chunks.join("") }))
    .finally(() => {
      process.stderr.write = origWrite;
    });
}

describe("sil review accept", () => {
  test("requires --reviewed-state: commander rejects before the handler runs", async () => {
    const initCode = await run(["init"]);
    expect(initCode).toBe(0);

    const { code, stderr } = await captureStderr(() => run(["review", "accept", "some-pattern", "--world", "default"]));

    expect(code).not.toBe(0);
    expect(stderr).toContain("--reviewed-state");
  });

  test("requires --world too", async () => {
    const initCode = await run(["init"]);
    expect(initCode).toBe(0);

    const { code, stderr } = await captureStderr(() => run(["review", "accept", "some-pattern", "--reviewed-state", "abc123"]));

    expect(code).not.toBe(0);
    expect(stderr).toContain("--world");
  });
});

describe("sil review rehome", () => {
  // `--type none` deletes the artifact, which is what `sil review retire`
  // does, and that one has needed --yes from the start.
  test("re-homing to none needs --yes", async () => {
    expect(await run(["init"])).toBe(0);

    const { code } = await captureStderr(() => run(["review", "rehome", "some-pattern", "--world", "default", "--type", "none"]));

    expect(code).toBe(2);
  });
});

describe("sil review delete", () => {
  test("needs --yes", async () => {
    expect(await run(["init"])).toBe(0);

    const { code } = await captureStderr(() => run(["review", "delete", "some-pattern", "--world", "default"]));

    expect(code).toBe(2);
  });
});

describe("sil review accept remote warning", () => {
  test("prints the remote refusal and its commit list, keeping the local success", async () => {
    const { cmdReviewAccept } = await import("../src/commands/review.ts");
    const { defaultDeps } = await import("../src/deps.ts");
    expect(await run(["init"])).toBe(0);
    const remoteError = "merged locally, not published: these commits are not in the reviewed range\nabc1234 feat: unreviewed";
    const deps = {
      ...defaultDeps,
      review: { ...defaultDeps.review, accept: () => ({ status: "accepted", remote_error: remoteError }) },
    } as unknown as typeof defaultDeps;
    const logs: string[] = [];
    const origLog = console.log;
    console.log = (...a: unknown[]) => void logs.push(a.join(" "));
    try {
      const { code, stderr } = await captureStderr(async () => cmdReviewAccept("p", { world: "default", reviewedState: "d" }, deps));
      expect(code).toBe(0);
      expect(logs.join("\n")).toContain("accepted p in world default");
      expect(stderr).toContain("abc1234 feat: unreviewed");
    } finally {
      console.log = origLog;
    }
  });
});

describe("sil review reject", () => {
  test("passes --reviewed-state through and prints a failed publish as a warning", async () => {
    expect(await run(["init"])).toBe(0);
    const seen: (string | undefined)[] = [];
    const deps = {
      review: {
        reject: (_w: unknown, _c: unknown, pattern: string, opts?: { reviewedState?: string }) => {
          seen.push(opts?.reviewedState);
          return { pattern, deleted: "b", sha: "s", rejected_at_count: 1, commit: "c", remote_error: "merged locally, not pushed: network down" };
        },
      },
    } as unknown as Deps;
    const digest = "c".repeat(64);
    const out: string[] = [];
    const origLog = console.log;
    console.log = (...args: unknown[]) => out.push(args.map(String).join(" "));
    let r: { code: number; stderr: string };
    try {
      r = await captureStderr(async () => cmdReviewReject("some-pattern", { world: "default", reviewedState: digest }, deps));
    } finally {
      console.log = origLog;
    }
    // Same convention as accept: the local decision stands, so exit 0, and the
    // publish failure is the one line the operator reads.
    expect(r.code).toBe(0);
    expect(seen).toEqual([digest]);
    expect(r.stderr).toBe("rejected some-pattern locally in world default; publish failed: merged locally, not pushed: network down\n");
    expect(out).toEqual([]);
  });
});

describe("link and ready-tip failures after a decision", () => {
  test("accept prints link_error and ready_tip_error, reject prints ready_tip_error", async () => {
    // The config alone: the review calls are stubs, so init's side effects add only noise.
    saveConfig(Config.parse({ worlds: [{ name: "default" }] }));
    const deps = {
      review: {
        accept: () => ({ status: "promoted", artifact_type: "skill", link_error: "skills dir not writable", ready_tip_error: "could not move refs/sil/ready-tip" }),
        reject: (_w: unknown, _c: unknown, pattern: string) => ({ pattern, deleted: "b", sha: "s", rejected_at_count: 1, commit: "c", ready_tip_error: "could not move refs/sil/ready-tip" }),
      },
    } as unknown as Deps;
    const origLog = console.log;
    console.log = () => {};
    try {
      const accepted = await captureStderr(async () => cmdReviewAccept("p", { world: "default", reviewedState: "d" }, deps));
      expect(accepted.code).toBe(0);
      expect(accepted.stderr).toBe("warning: link: skills dir not writable\nwarning: could not move refs/sil/ready-tip\n");
      const rejected = await captureStderr(async () => cmdReviewReject("p", { world: "default", reviewedState: "d" }, deps));
      expect(rejected.code).toBe(0);
      expect(rejected.stderr).toBe("warning: could not move refs/sil/ready-tip\n");
    } finally {
      console.log = origLog;
    }
  });
});
