// An op thread that fails on demand: "throw" raises an uncaught error,
// "exit" ends the thread, anything else gets a 200 echo.

import { parentPort } from "node:worker_threads";
import type { OpRequest } from "../../src/op-thread.ts";

parentPort!.on("message", (req: OpRequest) => {
  const how = new URL(req.url).searchParams.get("fail");
  if (how === "throw") setTimeout(() => { throw new Error("boom"); });
  else if (how === "exit") process.exit(3);
  else parentPort!.postMessage({ id: req.id, ok: true, status: 200, headers: [["content-type", "text/plain"]], body: new TextEncoder().encode("echo").buffer });
});
