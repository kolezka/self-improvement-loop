import { cancelOperatorRequest, listOperatorRequests, submitOperatorRequest, wakeOperatorRequests } from "@sil/worker";
import type { CancelRequestArgs, RefineRequestArgs, RetireRequestArgs, WorldArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";
import { spawnCli } from "../spawn.ts";

export function submitRequest(kind: "refine" | "retire", args: RefineRequestArgs | RetireRequestArgs) {
  const [, world] = cfgWorld(args.world);
  const { request, duplicate } = submitOperatorRequest({ ...args, kind, id: args.request_id, world: world.name });
  if (request.state !== "queued" && request.state !== "running") return { request, duplicate, kicked: false };
  // A current worker may have finished its final drain or be serving another world.
  try {
    const kicked = wakeOperatorRequests(() => spawnCli(["worker", "--once", "--requests-only"], "worker").pid);
    return { request, duplicate, kicked };
  } catch (err) {
    return { request, duplicate, kicked: false, wake_error: (err as Error).message };
  }
}

export function requestsList(args: WorldArgs) {
  const [, world] = cfgWorld(args.world);
  return { requests: listOperatorRequests(world.name) };
}

export function requestsCancel(args: CancelRequestArgs) {
  const [, world] = cfgWorld(args.world);
  return { request: cancelOperatorRequest(world.name, args.request_id) };
}
