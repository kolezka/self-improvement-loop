// An op thread that fails on demand: "throw" raises an uncaught error,
// "exit" ends the thread, "drop" never replies, "env" answers with the
// SIL_OPTHREAD_PROBE it sees; anything else gets a 200 echo.

import { parentPort } from "node:worker_threads";
import type { OpRequest } from "../../src/op-thread.ts";

const answer = (id: number, text: string): void =>
  parentPort!.postMessage({ id, ok: true, status: 200, headers: [["content-type", "text/plain"]], body: new TextEncoder().encode(text).buffer });

parentPort!.on("message", (req: OpRequest) => {
  if (req.kind !== "op") return;
  const how = new URL(req.url).searchParams.get("fail");
  if (how === "throw") setTimeout(() => { throw new Error("boom"); });
  else if (how === "exit") process.exit(3);
  else if (how === "drop") return;
  else if (how === "env") answer(req.id, process.env["SIL_OPTHREAD_PROBE"] ?? "unset");
  else answer(req.id, "echo");
});
