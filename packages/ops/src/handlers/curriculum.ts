import { requireCurator } from "@sil/core";
import type { WorldArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";
import { deps } from "../deps.ts";
import { spawnCli } from "../spawn.ts";

export function curriculumPlan(args: WorldArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return deps.curriculum.plan(world, cfg);
}

export function curriculumRun(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  // The run is detached; refused there, the caller would never see why.
  requireCurator(world, "curriculum apply");
  return spawnCli(["curriculum", "run", "--apply", "--world", world.name], "curriculum");
}
