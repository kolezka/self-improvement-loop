import { type PlanAction, type PlanReport, requireCurator } from "@sil/core";
import type { WorldArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";
import { deps } from "../deps.ts";
import { spawnCli } from "../spawn.ts";

// Only these actions show their source ids in the console. The rest (mostly
// below-threshold and over-cap) carried every reflection id of every pattern,
// which pushed the reply past the 262144 bytes the OpenClaw plugin passes on.
const LISTS_SOURCES: ReadonlySet<PlanAction["action"]> = new Set(["promote", "refine", "escalate"]);

// The reply is JSON-encoded twice on its way to the console (sil web's body,
// then the plugin's result); leave room for the envelope, as logs.tail does.
export const PLAN_MAX_BYTES = 200 * 1024;

export type ConsolePlanAction = Omit<PlanAction, "sources"> & { sources?: string[]; source_count: number };
export type ConsolePlan = Omit<PlanReport, "actions"> & { actions: ConsolePlanAction[]; sources_omitted: boolean };

function travelBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(JSON.stringify(value)), "utf8");
}

/** The plan as the console reads it: every action keeps its source count, and
 * only actions a human decides on keep the ids themselves. If those still do
 * not fit maxBytes, the longest id lists go first and sources_omitted says so. */
export function consolePlan(report: PlanReport, maxBytes = PLAN_MAX_BYTES): ConsolePlan {
  const actions: ConsolePlanAction[] = report.actions.map(({ sources, ...rest }) => ({
    ...rest,
    ...(LISTS_SOURCES.has(rest.action) ? { sources } : {}),
    source_count: sources.length,
  }));
  const plan: ConsolePlan = { ...report, actions, sources_omitted: false };
  const longest = actions.filter((a) => a.sources?.length).sort((a, b) => b.source_count - a.source_count);
  for (const action of longest) {
    if (travelBytes(plan) <= maxBytes) break;
    delete action.sources;
    plan.sources_omitted = true;
  }
  return plan;
}

export function curriculumPlan(args: WorldArgs) {
  const [cfg, world] = cfgWorld(args.world);
  return consolePlan(deps.curriculum.plan(world, cfg));
}

export function curriculumRun(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  // The run is detached; refused there, the caller would never see why.
  requireCurator(world, "curriculum apply");
  return spawnCli(["curriculum", "run", "--apply", "--world", world.name], "curriculum");
}
