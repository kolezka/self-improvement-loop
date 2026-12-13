// The op thread's entry (op-thread.ts). Runs each op route it is handed
// through the server's own handleOp and posts the response back. Built as its
// own dist entry (dist/op-worker.js) and loaded by URL from next to the
// bundle that serves sil web.

import { parentPort } from "node:worker_threads";
import { closeState, withStatePin } from "@sil/statedb";
import type { OpReply, OpRequest } from "./op-thread.ts";
import { buildRoutes, handleOp } from "./routes.ts";

const routes = buildRoutes();

async function run(req: Extract<OpRequest, { kind: "op" }>): Promise<OpReply> {
  const url = new URL(req.url);
  const route = routes.get(url.pathname);
  if (route === undefined) return { id: req.id, ok: false, message: `the op thread has no route for ${url.pathname}` };
  const request = new Request(url, { method: req.method, headers: req.headers, body: req.body });
  // handleOp maps every op error to a response itself, as in the server thread.
  // One backend for the whole op, as in the server thread.
  const response = await withStatePin(() => handleOp(request, route, url));
  return { id: req.id, ok: true, status: response.status, headers: [...response.headers], body: await response.arrayBuffer() };
}

parentPort!.on("message", async (req: OpRequest) => {
  // config.yaml left postgres: end the session now, not at the idle release.
  if (req.kind === "release") {
    closeState();
    return;
  }
  let reply: OpReply;
  try {
    reply = await run(req);
  } catch (error) {
    reply = { id: req.id, ok: false, message: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
  parentPort!.postMessage(reply, reply.ok ? [reply.body] : []);
});
