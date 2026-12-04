import { constants, closeSync, fstatSync, openSync, readSync } from "node:fs";
import { request } from "node:http";
import { pipeline } from "node:stream/promises";

export const PREFIX = "/plugins/self-improvement-loop";
const HOST = "127.0.0.1";
const isRead = (method) => method === "GET" || method === "HEAD";

export function checkRequest(req, gatewayOrigin, getWriteScope) {
  const raw = req.url ?? "";
  const queryAt = raw.indexOf("?");
  const pathname = queryAt < 0 ? raw : raw.slice(0, queryAt);
  const query = queryAt < 0 ? "" : raw.slice(queryAt);
  if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) {
    return { ok: false, status: 400, reason: "expected plugin route prefix" };
  }
  const path = pathname.slice(PREFIX.length) || "/";
  try {
    for (const segment of path.slice(1).split("/")) {
      const decoded = decodeURIComponent(segment);
      if (decoded === "." || decoded === ".." || /[\\/%?#\x00-\x20\x7f]/.test(decoded)) throw new Error();
    }
    if (path.startsWith("//") || /[#\x00-\x20\x7f]/.test(query)) throw new Error();
  } catch {
    return { ok: false, status: 400, reason: "invalid plugin route path" };
  }

  if (!isRead(req.method)) {
    if (!gatewayOrigin) return { ok: false, status: 403, reason: "gatewayOrigin not configured" };
    const { headers } = req;
    if (headers["sec-fetch-dest"]?.toString().trim().toLowerCase() === "iframe") {
      return { ok: false, status: 403, reason: "embedded console is read only" };
    }
    if (headers.origin !== gatewayOrigin) {
      return { ok: false, status: 403, reason: "expected configured gateway Origin" };
    }
    if (typeof headers["content-type"] !== "string" || headers["content-type"].split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return { ok: false, status: 415, reason: "expected application/json" };
    }
    const canWrite = getWriteScope?.();
    if (canWrite !== true) {
      return { ok: false, status: 403, reason: canWrite === false
        ? "operator.write scope required"
        : "write scope cannot be verified on this gateway" };
    }
  }
  return { ok: true, path: path + query };
}

const REQUEST_HEADERS = ["accept", "content-type", "content-length", "if-modified-since", "if-none-match", "last-event-id", "range"];
const RESPONSE_HEADERS = ["cache-control", "content-length", "content-type", "content-encoding", "etag", "last-modified", "vary", "x-content-type-options"];

export async function forward(req, res, { port, token, path }) {
  const headers = { host: `${HOST}:${port}`, "x-sil-local": "1", "x-sil-token": token };
  for (const key of REQUEST_HEADERS) {
    if (req.headers[key] !== undefined) headers[key] = req.headers[key];
  }
  const upstream = request({ hostname: HOST, port, path, method: req.method, headers });
  const abort = () => upstream.destroy();
  res.once("close", abort);
  try {
    const response = await new Promise((resolve, reject) => {
      upstream.once("response", resolve);
      upstream.once("error", reject);
      req.once("error", reject);
      req.pipe(upstream);
    });
    const reply = {};
    for (const key of RESPONSE_HEADERS) {
      if (response.headers[key] !== undefined) reply[key] = response.headers[key];
    }
    res.writeHead(response.statusCode ?? 502, reply);
    await pipeline(response, res);
  } finally {
    res.removeListener("close", abort);
    upstream.destroy();
  }
}

function readToken(file) {
  if (!file) throw new Error("file not configured");
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 4096) throw new Error("expected a small regular file");
    const bytes = Buffer.alloc(stat.size + 1);
    const n = readSync(fd, bytes, 0, bytes.length, null);
    if (n !== stat.size) throw new Error("size changed while reading");
    const token = bytes.toString("utf8", 0, n).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(token)) throw new Error("empty or invalid token");
    return token;
  } finally {
    closeSync(fd);
  }
}

function sendError(res, status, detail) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify({ detail }));
}

export function makeRoute({ webPort, tokenFile, gatewayOrigin }, warn, loadRuntime) {
  let warnedUnavailable = false;
  let warnedInsufficient = false;
  const unavailable = (reason) => {
    if (warnedUnavailable) return;
    warnedUnavailable = true;
    warn(`sil web write scope cannot be verified on this gateway: ${reason}`);
  };
  const insufficient = () => {
    if (warnedInsufficient) return;
    warnedInsufficient = true;
    warn("sil web write denied: operator.write scope required");
  };
  const loadScope = gatewayOrigin && Promise.resolve().then(loadRuntime).then((runtime) => {
    const readScope = runtime?.getPluginRuntimeGatewayRequestScope;
    if (typeof readScope !== "function") throw new Error("getPluginRuntimeGatewayRequestScope is unavailable");
    return () => {
      try {
        const scopes = readScope()?.client?.connect?.scopes;
        if (!Array.isArray(scopes)) return unavailable("request scope is unavailable");
        if (scopes.includes("operator.write")) return true;
        insufficient();
        return false;
      } catch (err) {
        unavailable(err instanceof Error ? err.message : String(err));
      }
    };
  }).catch((err) => () => unavailable(err instanceof Error ? err.message : String(err)));

  return async (req, res) => {
    const getWriteScope = !isRead(req.method) && loadScope ? await loadScope : undefined;
    const result = checkRequest(req, gatewayOrigin, getWriteScope);
    if (!result.ok) {
      sendError(res, result.status, result.reason);
      return true;
    }
    if (isRead(req.method) && /^\/plugins\/self-improvement-loop(?:\?|$)/.test(req.url)) {
      // Relative bundle and API URLs need a directory URL at the route root.
      res.writeHead(308, { location: `${PREFIX}${result.path}` });
      res.end();
      return true;
    }
    if (!Number.isInteger(webPort) || webPort < 1 || webPort > 65535) {
      sendError(res, 503, "sil web port is not configured");
      return true;
    }
    let token;
    try {
      token = readToken(tokenFile);
    } catch (err) {
      const reason = err?.code ?? err.message;
      sendError(res, 503, `sil web token unavailable: ${reason}`);
      return true;
    }
    try {
      await forward(req, res, { port: webPort, token, path: result.path });
    } catch (err) {
      if (!res.destroyed) {
        warn(`sil web proxy failed: ${err?.code ?? err.message}`);
        if (res.headersSent) res.destroy();
        else sendError(res, 502, "sil web upstream request failed");
      }
    }
    return true;
  };
}
