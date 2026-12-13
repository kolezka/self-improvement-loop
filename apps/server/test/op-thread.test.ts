// The op thread fails loud: a thread that throws or exits rejects the
// requests in flight with OpThreadError, and the next request gets a fresh
// thread. The postgres routing itself is covered end to end in
// tests/web-pg-async.test.ts.

import { describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paths } from "@sil/core";
import { Lock } from "@sil/core/worker-lock";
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

  test("a request past its deadline fails alone as outcome unknown: the thread, and the review lock another op holds, are left alone", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "sil-op-thread-"));
    const saved = process.env["SIL_STATE_DIR"];
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    try {
      const thread = new OpThread(FAILING, { deadlineMs: 450 });
      const settle = (p: Promise<Response>) => p.then(async (r) => ({ status: r.status, body: await r.text() }), (error: unknown) => error);
      // The late request expires at 450 ms, while the holder has the lock (300 to 700 ms).
      const lateRun = settle(thread.run(new Request("http://127.0.0.1/api/x?fail=late")));
      await Bun.sleep(300);
      const holder = settle(thread.run(new Request("http://127.0.0.1/api/x?fail=lock")));
      const late = await lateRun;
      expect(late).toBeInstanceOf(OpThreadError);
      expect((late as Error).message).toMatch(/^outcome unknown: no reply from the op thread within 0\.45 s/);
      // The op holding the lock finishes on the same thread and releases it.
      expect(await holder).toEqual({ status: 200, body: "locked" });
      const lock = new Lock(paths.workerLockFile());
      expect(() => lock.acquire()).not.toThrow();
      lock.release();
      // The late reply (at 900 ms) is dropped and logged, never delivered to anyone.
      await Bun.sleep(300);
      expect(existsSync(paths.logFile("web")) ? readFileSync(paths.logFile("web"), "utf8") : "(no web.log)").toMatch(/WARN the op thread replied to request \d+ after its deadline; reply dropped/);
      const again = await thread.run(new Request("http://127.0.0.1/api/x"));
      expect({ status: again.status, body: await again.text() }).toEqual({ status: 200, body: "echo" });
    } finally {
      if (saved === undefined) delete process.env["SIL_STATE_DIR"];
      else process.env["SIL_STATE_DIR"] = saved;
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 5000);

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

  /** A stand-in thread that answers ops and can refuse either kind of send. */
  function fakeWorker(refuse: { op?: boolean; release?: boolean }) {
    const sent: string[] = [];
    let onMessage: ((event: MessageEvent) => void) | null = null;
    const worker = {
      postMessage(message: { kind: string; id?: number }) {
        if (refuse[message.kind as "op" | "release"]) throw new DOMException("could not clone", "DataCloneError");
        sent.push(message.kind);
        if (message.kind === "op") {
          const body = new TextEncoder().encode("echo").buffer;
          queueMicrotask(() => onMessage?.({ data: { id: message.id, ok: true, status: 200, headers: [], body } } as MessageEvent));
        }
      },
      addEventListener(type: string, fn: (event: MessageEvent) => void) {
        if (type === "message") onMessage = fn;
      },
      terminate() {},
      unref() {},
    };
    const emit = (data: unknown): void => onMessage?.({ data } as MessageEvent);
    return { worker: worker as unknown as Worker, sent, emit };
  }

  test("a release the thread cannot be sent is logged, never thrown, and tried again next time", async () => {
    const fake = fakeWorker({ release: true });
    const thread = new OpThread(FAILING, { createWorker: () => fake.worker });
    expect((await thread.run(new Request("http://127.0.0.1/api/x"))).status).toBe(200);
    expect(() => thread.releaseState()).not.toThrow();
    expect(() => thread.releaseState()).not.toThrow();
    expect(thread.releaseAttempts).toBe(2);
  });

  test("an op that was never sent does not mark the thread as holding state", async () => {
    const fake = fakeWorker({ op: true });
    const thread = new OpThread(FAILING, { createWorker: () => fake.worker });
    await thread.run(new Request("http://127.0.0.1/api/x")).catch(() => undefined);
    thread.releaseState();
    expect({ sent: fake.sent, attempts: thread.releaseAttempts }).toEqual({ sent: [], attempts: 0 });
  });

  test("a warning web.log cannot take goes to stderr, and neither the release nor a late reply throws", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "sil-op-thread-log-"));
    const saved = process.env["SIL_STATE_DIR"];
    process.env["SIL_STATE_DIR"] = join(tmp, "state");
    // web.log replaced by a directory: every append fails with EISDIR.
    mkdirSync(paths.logFile("web"), { recursive: true });
    const written: string[] = [];
    const original = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      written.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    try {
      const fake = fakeWorker({ release: true });
      const thread = new OpThread(FAILING, { createWorker: () => fake.worker });
      expect((await thread.run(new Request("http://127.0.0.1/api/x"))).status).toBe(200);
      expect(() => thread.releaseState()).not.toThrow();
      expect(() => fake.emit({ id: 999, ok: true, status: 200, headers: [], body: new ArrayBuffer(0) })).not.toThrow();
      const text = written.join("");
      expect({ release: text.includes("cannot ask the op thread to close its state"), late: text.includes("replied to request 999 after its deadline") }).toEqual({ release: true, late: true });
    } finally {
      process.stderr.write = original;
      if (saved === undefined) delete process.env["SIL_STATE_DIR"];
      else process.env["SIL_STATE_DIR"] = saved;
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
