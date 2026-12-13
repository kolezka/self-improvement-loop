import { describe, expect, test } from "bun:test";
import {
  DEFAULT_WORKER,
  SESSION_START_ACTIVE_LINE,
  SESSION_START_ACTIVE_LINE_DSH,
  coerceSnapshot,
  cwdUnder,
  defaultWorldFor,
  notInitializedLine,
  ownerWorld,
  resolveWorld,
  sessionStartStatusLine,
  snapshotFromText,
  unownedReason,
} from "../src/hook-snapshot.ts";
import type { HookSnapshot, HookWorld } from "../src/hook-snapshot.ts";

const DEFAULTS = { defaultWorld: defaultWorldFor("/data/worlds/default/learned"), pluginRoot: "/plugin" };

// Stands in for realpathSync: no symlinks, just an absolute normalised path.
const identity = (p: string): string => p;

function world(name: string, repos: string[]): HookWorld {
  return { name, repos, nudges_dir: "", rules_file: "", rules_inject: false };
}

function snapshot(worlds: HookWorld[]): HookSnapshot {
  return { version: 1, worlds, worker: { ...DEFAULT_WORKER }, plugin_root: "/plugin", state_backend: "sqlite" };
}

describe("defaultWorldFor", () => {
  test("hangs nudges and rules off the given target", () => {
    expect(defaultWorldFor("/d/learned")).toEqual({
      name: "default",
      repos: [],
      nudges_dir: "/d/learned/nudges",
      rules_file: "/d/learned/RULES.md",
      rules_inject: true,
    });
  });
});

describe("coerceSnapshot", () => {
  test("a non-object yields the all-defaults snapshot", () => {
    for (const bad of [undefined, null, 5, "a string", ["a", "list"]]) {
      const snap = coerceSnapshot(bad, DEFAULTS);
      expect(snap.version).toBe(1);
      expect(snap.worlds).toEqual([DEFAULTS.defaultWorld]);
      expect(snap.worker).toEqual(DEFAULT_WORKER);
      expect(snap.plugin_root).toBe("/plugin");
    }
  });

  test("a partial record keeps what is there and defaults the rest", () => {
    const snap = coerceSnapshot({ version: 2, worker: { idle_minutes: 3 } }, DEFAULTS);
    expect(snap.version).toBe(2);
    expect(snap.worlds).toEqual([DEFAULTS.defaultWorld]);
    expect(snap.worker).toEqual({ ...DEFAULT_WORKER, idle_minutes: 3 });
    expect(snap.plugin_root).toBe("/plugin");
  });

  test('"worlds": 5 never reaches resolveWorld as a number', () => {
    // A hand-edited or half-written snapshot used to cost the whole
    // SessionStart injection here.
    const snap = coerceSnapshot({ worlds: 5 }, DEFAULTS);
    expect(Array.isArray(snap.worlds)).toBe(true);
    expect(snap.malformed).toBe("hook snapshot has no worlds list");
    // Fail closed: worlds that could not be read own nothing, so the session
    // is left alone rather than routed to the default world.
    expect(resolveWorld(snap, "/anywhere", identity)).toBeNull();
  });

  test("one bad key costs one key, but a damaged world marks the snapshot malformed", () => {
    const snap = coerceSnapshot(
      {
        version: "not a number",
        worlds: [{ name: "w", repos: ["/r", 7], nudges_dir: 9 }, { repos: [] }, "junk"],
        worker: { idle_minutes: "x", auto_kick: false, min_tool_uses: 1 },
        plugin_root: "",
      },
      DEFAULTS,
    );
    expect(snap.version).toBe(1);
    expect(snap.worlds).toEqual([{ name: "w", repos: ["/r"], nudges_dir: "", rules_file: "", rules_inject: true, lessons_delivery: "inject" }]);
    expect(snap.worker).toEqual({ ...DEFAULT_WORKER, auto_kick: false, min_tool_uses: 1 });
    expect(snap.plugin_root).toBe("/plugin");
    expect(snap.malformed).toBe('world "w" has a non-string repo');
    expect(resolveWorld(snap, "/r", identity)).toBeNull();
  });

  test("a written snapshot with well-formed worlds is not malformed", () => {
    const snap = coerceSnapshot({ worlds: [{ name: "w", repos: ["/r"] }], worker: { idle_minutes: "x" } }, DEFAULTS);
    expect(snap.malformed).toBeUndefined();
    expect(resolveWorld(snap, "/r/sub", identity)?.name).toBe("w");
  });

  test("no file is the pre-init default; a present non-object is malformed", () => {
    expect(coerceSnapshot(undefined, DEFAULTS).malformed).toBeUndefined();
    expect(resolveWorld(coerceSnapshot(undefined, DEFAULTS), "/x", identity)?.name).toBe("default");
    for (const bad of [null, 5, "s", ["a"]]) expect(coerceSnapshot(bad, DEFAULTS).malformed).toBe("hook snapshot is not a JSON object");
  });

  test("a world missing its repos list is malformed, not a catch-all", () => {
    const snap = coerceSnapshot({ worlds: [{ name: "w", repos: ["/r"] }, { name: "lost" }] }, DEFAULTS);
    expect(snap.malformed).toBe('world "lost" has no repos list');
    expect(resolveWorld(snap, "/elsewhere", identity)).toBeNull();
  });

  test("snapshotFromText: null is no file, unparseable text is malformed", () => {
    expect(snapshotFromText(null, DEFAULTS).malformed).toBeUndefined();
    expect(snapshotFromText("{ torn", DEFAULTS).malformed).toBe("hook snapshot is not valid JSON");
    expect(snapshotFromText('{"worlds":[{"name":"w","repos":[]}]}', DEFAULTS).malformed).toBeUndefined();
  });

  test("rules_inject is on unless it is exactly false", () => {
    const snap = coerceSnapshot({ worlds: [{ name: "a", repos: [], rules_inject: false }, { name: "b", repos: [], rules_inject: "no" }] }, DEFAULTS);
    expect(snap.worlds.map((w) => w.rules_inject)).toEqual([false, true]);
  });

  test("lessons_delivery is inject when absent, off when off, and off for any unknown value", () => {
    const snap = coerceSnapshot(
      { worlds: [{ name: "a" }, { name: "b", lessons_delivery: "off" }, { name: "c", lessons_delivery: "nope" }, { name: "d", lessons_delivery: "inject" }] },
      DEFAULTS,
    );
    expect(snap.worlds.map((w) => w.lessons_delivery)).toEqual(["inject", "off", "off", "inject"]);
  });

  test("an opted-out default world that does not own cwd delivers nothing: there is no built-in fallback", () => {
    const identity = (p: string) => p;
    const snap = coerceSnapshot(
      { worlds: [{ name: "default", repos: ["/owned"], lessons_delivery: "off" }] },
      DEFAULTS,
    );
    expect(resolveWorld(snap, "/elsewhere", identity)).toBeNull();
    expect(resolveWorld(snap, "/owned", identity)?.lessons_delivery).toBe("off");
  });

  test("a non-finite version falls back", () => {
    expect(coerceSnapshot({ version: Number.NaN }, DEFAULTS).version).toBe(1);
  });

  test("an empty string in repos is kept, so a lone one is not the catch-all", () => {
    // ownerWorld never matches "" (see the ownerWorld tests below).
    const snap = coerceSnapshot({ worlds: [{ name: "w", repos: ["/r", ""] }] }, DEFAULTS);
    expect(snap.worlds).toEqual([{ name: "w", repos: ["/r", ""], nudges_dir: "", rules_file: "", rules_inject: true, lessons_delivery: "inject" }]);
  });
});

describe("resolveWorld", () => {
  test("longest repos prefix wins", () => {
    const snap = snapshot([world("outer", ["/a"]), world("inner", ["/a/b/c"]), world("middle", ["/a/b"])]);
    expect(resolveWorld(snap, "/a/b/c/d", identity)?.name).toBe("inner");
    expect(resolveWorld(snap, "/a/b/x", identity)?.name).toBe("middle");
    expect(resolveWorld(snap, "/a/x", identity)?.name).toBe("outer");
  });

  test("a shared name prefix does not match", () => {
    const snap = snapshot([world("b-world", ["/a/b"])]);
    expect(resolveWorld(snap, "/a/bc", identity)).toBeNull();
  });

  test("the first world with empty repos is the catch-all", () => {
    const snap = snapshot([world("specific", ["/other"]), world("catch-all", []), world("second-catch-all", [])]);
    expect(resolveWorld(snap, "/elsewhere", identity)?.name).toBe("catch-all");
  });

  test("a repo match beats the catch-all", () => {
    const snap = snapshot([world("catch-all", []), world("specific", ["/a"])]);
    expect(resolveWorld(snap, "/a/b", identity)?.name).toBe("specific");
  });

  test("no match and no catch-all owns nothing: null, never a default world", () => {
    // The engine's worldForCwd throws here; the hook used to fall back to the
    // built-in default world and queue the session for default's model.
    const snap = snapshot([world("specific", ["/other"])]);
    expect(resolveWorld(snap, "/elsewhere", identity)).toBeNull();
    expect(unownedReason(snap)).toBe("no world owns cwd and no catch-all world exists");
  });

  test("a malformed snapshot owns nothing, even a cwd its worlds match", () => {
    const snap = { ...snapshot([world("specific", ["/a"]), world("catch-all", [])]), malformed: "torn" };
    expect(resolveWorld(snap, "/a/b", identity)).toBeNull();
    expect(unownedReason(snap)).toBe("torn");
  });

  test("realpath is applied to the cwd and to every repo", () => {
    const seen: string[] = [];
    const realpath = (p: string): string => {
      seen.push(p);
      return p === "/link" ? "/a/b" : p;
    };
    const snap = snapshot([world("target", ["/a"])]);
    expect(resolveWorld(snap, "/link", realpath)?.name).toBe("target");
    expect(seen).toEqual(["/link", "/a"]);
  });

  test("a malformed world entry is skipped, not thrown on", () => {
    const snap = snapshot([null as unknown as HookWorld, { name: "ok" } as HookWorld, world("hit", ["/a"])]);
    expect(resolveWorld(snap, "/a/b", identity)?.name).toBe("hit");
  });
});

describe("cwdUnder", () => {
  test("the repo itself and anything below it", () => {
    expect(cwdUnder("/a/b", "/a/b", identity)).toBe(true);
    expect(cwdUnder("/a/b/c", "/a/b", identity)).toBe(true);
  });

  test("a sibling with a shared prefix is not under", () => {
    expect(cwdUnder("/a/bc", "/a/b", identity)).toBe(false);
  });

  test("an empty repo is never a match, even when realpath maps it to cwd", () => {
    const toCwd = (p: string): string => (p === "" ? "/a/b" : p);
    expect(cwdUnder("/a/b", "", toCwd)).toBe(false);
    expect(cwdUnder("/a/b", "/a/b", toCwd)).toBe(true);
  });

  test("a realpath that throws is not-under, never an exception", () => {
    const boom = (): string => {
      throw new Error("no such path");
    };
    expect(cwdUnder("/a", "/a", boom)).toBe(false);
  });
});

describe("sessionStartStatusLine", () => {
  test("is the active line once the snapshot exists", () => {
    expect(sessionStartStatusLine(true, "/plugin")).toBe(SESSION_START_ACTIVE_LINE);
    expect(sessionStartStatusLine(true, null)).toBe(SESSION_START_ACTIVE_LINE);
    expect(sessionStartStatusLine(true, "/plugin", "claude")).toBe(SESSION_START_ACTIVE_LINE);
  });

  test("names the DSH slash commands when the harness is dsh", () => {
    const text = sessionStartStatusLine(true, "/plugin", "dsh");
    expect(text).toBe(SESSION_START_ACTIVE_LINE_DSH);
    expect(text).toContain("/sil-reflect");
    expect(text).toContain("/sil-loop");
    expect(text).toContain("/sil-feedback");
    expect(text).not.toContain("/reflect ");
    expect(text).not.toContain("/loop ");
  });

  test("hints at init, naming the exact command, before the snapshot exists", () => {
    const text = sessionStartStatusLine(false, "/opt/sil-plugin");
    expect(text).toBe(notInitializedLine("/opt/sil-plugin"));
    expect(text).toContain('"/opt/sil-plugin/scripts/sil" init');
    expect(text).not.toContain(SESSION_START_ACTIVE_LINE);
  });

  test("keeps the literal CLAUDE_PLUGIN_ROOT when no real path is known", () => {
    const text = notInitializedLine(null);
    expect(text).toContain('"${CLAUDE_PLUGIN_ROOT}/scripts/sil" init');
  });
});

describe("ownerWorld", () => {
  test("is the rule config.ts's worldForCwd applies: same answers, null where it throws", () => {
    const worlds = [world("outer", ["/a"]), world("inner", ["/a/b"])];
    expect(ownerWorld(worlds, "/a/b/c", identity)?.name).toBe("inner");
    expect(ownerWorld(worlds, "/z", identity)).toBeNull();
    expect(ownerWorld([...worlds, world("all", [])], "/z", identity)?.name).toBe("all");
  });

  // An empty repo path resolves to the process cwd (the worker runs from "/"
  // under launchd), and a world whose only repo is "" read as the catch-all
  // once the "" was dropped. Either way it claimed every cwd.
  test("an empty repo path never matches and does not make its world the catch-all", () => {
    const fromRoot = (p: string): string => (p === "" ? "/" : p);
    expect(ownerWorld([world("empty", [""])], "/anywhere", fromRoot)).toBeNull();
    expect(ownerWorld([world("empty", [""]), world("work", ["/work"])], "/work/x", fromRoot)?.name).toBe("work");
    const snap = coerceSnapshot({ worlds: [{ name: "empty", repos: [""] }] }, DEFAULTS);
    expect(resolveWorld(snap, "/anywhere", identity)).toBeNull();
  });

  test("the more specific repo wins over / whatever the world order", () => {
    const a = [world("root", ["/"]), world("users", ["/Users"])];
    expect(ownerWorld(a, "/Users/me", identity)?.name).toBe("users");
    expect(ownerWorld([...a].reverse(), "/Users/me", identity)?.name).toBe("users");
    expect(ownerWorld(a, "/etc", identity)?.name).toBe("root");
  });

  test("a snapshot with two worlds of the same name is malformed and owns nothing", () => {
    const snap = coerceSnapshot({ worlds: [{ name: "w", repos: ["/a"] }, { name: "w", repos: ["/b"] }] }, DEFAULTS);
    expect(snap.malformed).toBe('world name "w" appears more than once');
    expect(resolveWorld(snap, "/a/x", identity)).toBeNull();
  });

  test("a snapshot listing one repo in two worlds is malformed and owns nothing", () => {
    const snap = coerceSnapshot({ worlds: [{ name: "a", repos: ["/r"] }, { name: "b", repos: ["/r/"] }] }, DEFAULTS);
    expect(snap.malformed).toBe('repo "/r" is listed by both world "a" and world "b"');
    expect(resolveWorld(snap, "/r/x", identity)).toBeNull();
    // Positive control: nested repos in different worlds stay legal.
    const nested = coerceSnapshot({ worlds: [{ name: "a", repos: ["/r"] }, { name: "b", repos: ["/r/x"] }] }, DEFAULTS);
    expect(nested.malformed).toBeUndefined();
    expect(resolveWorld(nested, "/r/x/y", identity)?.name).toBe("b");
  });
});
