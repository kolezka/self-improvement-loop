// Inside the OpenClaw Control UI the page, its URL fragment, its
// sessionStorage and its history belong to the host. The console must not
// read a token from them or rewrite them.

import { afterEach, expect, test } from "bun:test";
import { authHeaders, captureToken, dropReloadParam } from "../src/lib/api.ts";
import { configureRuntime, runtime } from "../src/lib/runtime.ts";

const g = globalThis as unknown as Record<string, unknown>;
const wasGateway = runtime.gateway;

function stubHost(href: string) {
  const url = new URL(href);
  const stored: [string, string][] = [];
  const replaced: string[] = [];
  g["window"] = { location: { href, hash: url.hash, pathname: url.pathname, search: url.search } };
  g["history"] = { replaceState: (_s: unknown, _t: string, u: string) => replaced.push(u) };
  g["sessionStorage"] = { setItem: (k: string, v: string) => stored.push([k, v]), getItem: () => null };
  return { stored, replaced };
}

afterEach(() => {
  configureRuntime({ gateway: wasGateway });
  for (const key of ["window", "history", "sessionStorage"]) delete g[key];
});

test("gateway mode never captures a token from the host page or edits its history", () => {
  configureRuntime({ gateway: true });
  const host = stubHost("https://gateway.example/control/?r=1#host-fragment-value");
  const headers = authHeaders();
  captureToken();
  dropReloadParam();
  expect(host.stored).toEqual([]);
  expect(host.replaced).toEqual([]);
  expect(headers["X-SIL-Local"]).toBe("1");
});

// Browser-mode capture, the positive control, is covered in api.test.ts; running
// it here would leave the module's token set for that file.
