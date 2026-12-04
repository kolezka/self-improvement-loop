// sil schedule install|uninstall|show: wires apps/cli/src/schedule.ts to argv.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as schedule from "../schedule.ts";

export interface ScheduleInstallOptions {
  systemd?: boolean;
  launchd?: boolean;
  web?: boolean;
  intervalMin?: number;
  /** Comma separated OpenClaw agent ids; adds the scan and deliver jobs. */
  openclawAgents?: string;
  /** The world the plugin's delivery cache is written for. */
  openclawWorld?: string;
}

export function cmdScheduleInstall(opts: ScheduleInstallOptions, run: schedule.Runner = schedule.realRunner): number {
  let kind: "systemd" | "launchd";
  try {
    kind = schedule.resolveKind(opts);
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    return 2;
  }
  let openclaw: schedule.OpenclawSchedule | undefined;
  if (opts.openclawAgents !== undefined || opts.openclawWorld !== undefined) {
    if (opts.openclawAgents === undefined || opts.openclawWorld === undefined) {
      console.error("error: --openclaw-agents and --openclaw-world go together");
      return 2;
    }
    openclaw = { agents: opts.openclawAgents.split(",").map((a) => a.trim()).filter(Boolean), world: opts.openclawWorld };
    try {
      schedule.validateOpenclawSchedule(openclaw);
    } catch (e) {
      console.error(`error: ${(e as Error).message}`);
      return 2;
    }
  }
  const { written, resolvedBins, failed } = schedule.install(kind, opts.intervalMin ?? 60, opts.web ?? false, run, process.env["PATH"] ?? "", openclaw);
  for (const p of written) console.log(`wrote ${p}`);
  for (const [bin, dir] of Object.entries(resolvedBins)) {
    if (dir === null) {
      console.warn(`warning: ${bin} not found on PATH; the scheduled worker will fail every reflection until you reinstall from a shell that has it`);
    }
  }
  if (failed.length > 0) {
    console.error(`error: units written, but the supervisor refused them:\n  ${failed.join("\n  ")}`);
    return 1;
  }
  return 0;
}

export function cmdScheduleUninstall(): number {
  const removed = [...schedule.uninstall("systemd"), ...schedule.uninstall("launchd")];
  if (removed.length === 0) {
    console.log("nothing installed");
    return 0;
  }
  for (const p of removed) console.log(`removed ${p}`);
  return 0;
}

export function cmdScheduleShow(): number {
  const info = schedule.show();
  const dirs: Record<"systemd" | "launchd", string> = { systemd: schedule.systemdDir(), launchd: schedule.launchdDir() };
  for (const [kind, names] of Object.entries(info) as [keyof typeof dirs, string[]][]) {
    console.log(`${kind}:`);
    if (names.length === 0) console.log("  (none installed)");
    for (const name of names) {
      const content = readFileSync(join(dirs[kind], name), "utf8");
      const path = schedule.unitPath(kind, content);
      console.log(`  ${name}${path ? ` (PATH=${path})` : ""}`);
    }
  }
  return 0;
}
