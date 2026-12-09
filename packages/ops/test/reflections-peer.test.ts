// reflections.get on a sync curator: "<machine>/<id>" names a peer's
// reflection and resolves only inside that machine's reflections dir.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, paths, saveConfig, ValidationError } from "@sil/core";
import { closeState } from "@sil/statedb";
import { writeReflection } from "@sil/store";
import { reflectionsGet } from "../src/handlers/reflections.ts";
import { invoke } from "../src/index.ts";

let tmp: string;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "sil-ops-reflections-peer-"));
  for (const k of ["SIL_CONFIG_DIR", "SIL_STATE_DIR", "SIL_DATA_DIR", "CLAUDE_PLUGIN_ROOT"]) {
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

const W = "default";

function configure(curator: boolean): void {
  saveConfig(Config.parse({ worlds: [{ name: W, remote: "push", sync: { enabled: true, machine_id: "desktop", curator } }] }));
}

function peerReflection(machine: string, id: string, lesson: string): void {
  const dir = join(paths.syncDir(W), "machines", machine, "reflections");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.md`), `---\nid: ${id}\nworld: ${W}\ncreated: 2026-12-01\nsession_id: s1\n---\nPattern: shared-pattern\n\n## Reusable lesson\n${lesson}\n`);
}

function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
}

describe("reflections.get with a peer id", () => {
  test("returns the peer's reflection, qualified, on the curator", async () => {
    configure(true);
    peerReflection("laptop", "r1", "from the laptop");
    peerReflection("tablet", "r1", "from the tablet");
    writeReflection(W, { id: "r1" }, "Pattern: shared-pattern\n\n## Reusable lesson\nfrom here\n");

    const r = (await invoke("reflections.get", { world: W, id: "laptop/r1" })) as { id: string; session_id: string; lesson: string };
    expect(r.id).toBe("laptop/r1");
    expect(r.session_id).toBe("laptop/s1");
    expect(r.lesson).toBe("from the laptop");
    expect(((await invoke("reflections.get", { world: W, id: "r1" })) as { lesson: string }).lesson).toBe("from here");
  });

  test("rejects traversal and extra slashes with ValidationError", () => {
    configure(true);
    peerReflection("laptop", "r1", "x");
    for (const id of ["../r1", "laptop/../r1", "laptop/..", "laptop/r1/x", "laptop//r1", "/r1", "laptop/", "laptop/sub/r1"]) {
      expect(thrown(() => reflectionsGet({ world: W, id }))).toBeInstanceOf(ValidationError);
    }
  });

  test("an unknown machine, this machine's own id and a non-curator have no peer reflection", () => {
    configure(true);
    peerReflection("laptop", "r1", "x");
    mkdirSync(join(paths.syncDir(W), "machines", "desktop", "reflections"), { recursive: true });
    writeFileSync(join(paths.syncDir(W), "machines", "desktop", "reflections", "r1.md"), `---\nid: r1\nworld: ${W}\n---\nPattern: shared-pattern\n`);
    expect(thrown(() => reflectionsGet({ world: W, id: "phone/r1" }))).toBeInstanceOf(ValidationError);
    expect(thrown(() => reflectionsGet({ world: W, id: "desktop/r1" }))).toBeInstanceOf(ValidationError);
    configure(false);
    expect(thrown(() => reflectionsGet({ world: W, id: "laptop/r1" }))).toBeInstanceOf(ValidationError);
  });
});
