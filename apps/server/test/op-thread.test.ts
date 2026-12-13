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

  test("a request with no reply by its deadline fails as outcome unknown, with every other request on that thread, and the next one gets a fresh thread", async () => {
    const thread = new OpThread(FAILING, { deadlineMs: 300 });
    const settle = (p: Promise<Response>) => p.then(() => null, (error: unknown) => error);
    const [first, second] = await Promise.all([
      settle(thread.run(new Request("http://127.0.0.1/api/x?fail=drop"))),
      settle(thread.run(new Request("http://127.0.0.1/api/x?fail=drop"))),
    ]);
    for (const error of [first, second]) {
      expect(error).toBeInstanceOf(OpThreadError);
      expect((error as Error).message).toMatch(/^outcome unknown: no reply from the op thread within 0\.3 s/);
    }
    const again = await thread.run(new Request("http://127.0.0.1/api/x"));
    expect({ status: again.status, body: await again.text() }).toEqual({ status: 200, body: "echo" });
  }, 3000);

  test("a send that throws fails that request and leaves nothing pending", async () => {
    const refusing = { postMessage: () => { throw new DOMException("could not clone", "DataCloneError"); }, addEventListener: () => {}, terminate: () => {}, unref: () => {} };
    const thread = new OpThread(FAILING, { createWorker: () => refusing as unknown as Worker });
    const failed = await thread.run(new Request("http://127.0.0.1/api/x")).then(() => null, (error: unknown) => error);
    expect(failed).toBeInstanceOf(OpThreadError);
    expect(thread.pendingCount).toBe(0);
  });

  test("the thread sees process.env as it is when the thread starts, not the env the process was launched with", async () => {
    process.env["SIL_OPTHREAD_PROBE"] = "set-after-launch";
    try {
      const thread = new OpThread(FAILING);
      const got = await thread.run(new Request("http://127.0.0.1/api/x?fail=env"));
      expect(await got.text()).toBe("set-after-launch");
    } finally {
      delete process.env["SIL_OPTHREAD_PROBE"];
    }
  });
});
