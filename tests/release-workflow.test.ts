import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Claude Code installs a plugin's packages only from a bun.lock whose sole
// workspace is the plugin. This repo's lock lists every workspace, so a
// release tree that keeps it gets a "packages were not installed" warning.
const ROOT = join(import.meta.dir, "..");

type Workflow = { jobs: Record<string, { steps?: { run?: string }[] }> };

test("the release commit drops the workspace bun.lock before it is committed", () => {
  const workflow = Bun.YAML.parse(readFileSync(join(ROOT, ".github/workflows/release.yml"), "utf8")) as Workflow;
  const runs = Object.values(workflow.jobs).flatMap((job) => job.steps ?? []).map((step) => step.run ?? "");
  const release = runs.find((run) => run.includes("HEAD:refs/heads/release"));
  expect(release).toBeDefined();
  const drop = release!.search(/\bgit rm --cached\b[^\n]*\sbun\.lock\b/);
  expect(drop).toBeGreaterThanOrEqual(0);
  expect(drop).toBeLessThan(release!.search(/\bgit commit\b/));
});
