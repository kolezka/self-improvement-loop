// sil worker: run the worker once or on a loop.

import { loadConfig, ValidationError } from "@sil/core";
import { defaultDeps, type Deps } from "../deps.ts";

export interface WorkerOptions {
  once?: boolean;
  loop?: boolean;
  intervalS?: number;
  world?: string;
  noCurriculum?: boolean;
  requestsOnly?: boolean;
}

export async function cmdWorker(opts: WorkerOptions, deps: Deps = defaultDeps): Promise<number> {
  if (!opts.once && !opts.loop) throw new ValidationError("sil worker needs --once or --loop");
  if (opts.once && opts.loop) throw new ValidationError("sil worker takes only one of --once or --loop");
  if (opts.requestsOnly && !opts.once) throw new ValidationError("--requests-only requires --once");

  // Read once here so a broken config fails before any work; each tick reads
  // it again under the worker lock, so a loop sees sync and curator changes.
  loadConfig();
  if (opts.loop) {
    await deps.worker.loop(undefined, opts.intervalS ?? 300);
    return 0;
  }
  const result = await deps.worker.runOnce(undefined, {
    worldName: opts.world,
    reflect: true,
    curriculum: !opts.noCurriculum,
    ...(opts.requestsOnly ? { requestsOnly: true } : {}),
  });
  console.log(JSON.stringify(result, null, 2));
  return 0;
}
