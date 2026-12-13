// The op thread fails loud: a thread that throws or exits rejects the
// requests in flight with OpThreadError, and the next request gets a fresh
// thread. The postgres routing itself is covered end to end in
// tests/web-pg-async.test.ts.

import { describe, expect, test } from "bun:test";
import { OpThread, OpThreadError, opWorkerUrl } from "../src/op-thread.ts";

const FAILING = new URL("./fixtures/failing-op-worker.ts", import.meta.url);

describe("OpThread", () => {
  test.each([
    ["throw", /^the op thread failed: [^]*boom/],
    ["exit", /^the op thread exited$/],
  ])("a thread that fails by %s rejects with OpThreadError, then a fresh thread answers", async (how, message) => {
    const thread = new OpThread(FAILING);
    const failed = await thread.run(new Request(`http://127.0.0.1/api/x?fail=${how}`)).then(
      () => null,
      (error: unknown) => error,
    );
    expect(failed).toBeInstanceOf(OpThreadError);
    expect((failed as Error).message).toMatch(message);
    const again = await thread.run(new Request("http://127.0.0.1/api/x"));
    expect({ status: again.status, body: await again.text() }).toEqual({ status: 200, body: "echo" });
  });

  test("a source run loads op-worker.ts, a bundle op-worker.js next to itself", () => {
    expect(opWorkerUrl("file:///p/apps/server/src/op-thread.ts").href).toBe("file:///p/apps/server/src/op-worker.ts");
    expect(opWorkerUrl("file:///p/dist/cli.js").href).toBe("file:///p/dist/op-worker.js");
  });
});
