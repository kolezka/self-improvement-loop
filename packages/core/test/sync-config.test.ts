import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, World, paths } from "../src/index.ts";
import * as core from "../src/index.ts";

let tmp: string;
let previousDataDir: string | undefined;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-sync-config-"));
  previousDataDir = process.env["SIL_DATA_DIR"];
  process.env["SIL_DATA_DIR"] = tmp;
});
afterEach(() => {
  if (previousDataDir === undefined) delete process.env["SIL_DATA_DIR"];
  else process.env["SIL_DATA_DIR"] = previousDataDir;
  rmSync(tmp, { recursive: true, force: true });
});

test("sync block defaults off and is optional", () => {
  expect(World.parse({ name: "w" }).sync).toBeUndefined();
  expect(World.parse({ name: "w", sync: {} }).sync).toEqual({ enabled: false, machine_id: null, push_interval_minutes: 30, curator: false });
});

test("enabled sync needs a slug machine_id", () => {
  for (const machine_id of [undefined, "Bad Id", "x".repeat(65)]) {
    expect(() => Config.parse({ worlds: [{ name: "w", sync: { enabled: true, machine_id } }] })).toThrow(/machine_id/);
  }
  expect(Config.parse({ worlds: [{ name: "w", sync: { enabled: true, machine_id: "mac-1" } }] }).worlds[0]!.sync!.enabled).toBe(true);
});

test("a curator needs remote push or pr when sync is enabled", () => {
  expect(() => Config.parse({ worlds: [{ name: "w", remote: "none", sync: { enabled: true, machine_id: "mac", curator: true } }] })).toThrow(/curator.*remote/);
  for (const remote of ["push", "pr"]) {
    expect(Config.parse({ worlds: [{ name: "w", remote, sync: { enabled: true, machine_id: "mac", curator: true } }] }).worlds[0]!.sync!.curator).toBe(true);
  }
  expect(Config.parse({ worlds: [{ name: "w", sync: { curator: true } }] }).worlds[0]!.sync!.curator).toBe(true);
});

test("two synced worlds may not share a resolved target", () => {
  const w = (name: string, target: string | null, enabled = true) => ({ name, target, sync: { enabled, machine_id: "mac" } });
  expect(() => Config.parse({ worlds: [w("a", "~/t"), w("b", "~/t")] })).toThrow(/share.*target/);
  expect(() => Config.parse({ worlds: [w("a", join(tmp, "t")), w("b", join(tmp, "t"), false)] })).not.toThrow();
  expect(() => Config.parse({ worlds: [w("a", null), w("b", null)] })).not.toThrow();
  expect(() => Config.parse({ worlds: [w("a", null), w("b", join(tmp, "worlds", "a", "learned"))] })).toThrow(/share.*target/);
});

test("synced target comparison ignores trailing slashes", () => {
  const sync = { enabled: true, machine_id: "mac" };
  expect(() => Config.parse({ worlds: [{ name: "a", target: "~/t", sync }, { name: "b", target: "~/t/", sync }] })).toThrow(/share.*target/);
});

test("synced target comparison resolves parent segments", () => {
  const sync = { enabled: true, machine_id: "mac" };
  expect(() => Config.parse({ worlds: [{ name: "a", target: `${tmp}/x/t`, sync }, { name: "b", target: `${tmp}/x/../x/t`, sync }] })).toThrow(/share.*target/);
});

test.each([0, -5, 1.5])("push interval rejects %s", (push_interval_minutes) => {
  expect(() => Config.parse({ worlds: [{ name: "w", sync: { enabled: true, machine_id: "mac", push_interval_minutes } }] })).toThrow(/push_interval_minutes/);
});

test("push interval accepts positive integers", () => {
  expect(Config.parse({ worlds: [{ name: "w", sync: { enabled: true, machine_id: "mac", push_interval_minutes: 1 } }] }).worlds[0]!.sync!.push_interval_minutes).toBe(1);
});

test("syncDir sits under the world's data dir", () => {
  expect(paths.syncDir("w")).toBe(join(paths.dataDir(), "worlds", "w", "sync"));
  expect(paths.syncDir("../w")).toBe(join(paths.worldDir("../w"), "sync"));
});

test("sync helpers reflect enabled and curator flags", () => {
  for (const [enabled, curator] of [[false, false], [false, true], [true, false], [true, true]] as const) {
    const world = World.parse({ name: "w", sync: { enabled, curator } });
    expect(core.syncOn(world)).toBe(enabled);
    expect(core.isSyncCurator(world)).toBe(enabled && curator);
  }
  const world = World.parse({ name: "w" });
  expect(core.syncOn(world)).toBe(false);
  expect(core.isSyncCurator(world)).toBe(false);
});
