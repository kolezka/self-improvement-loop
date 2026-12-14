import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";

type OperatorRequest = {
  id: string;
  kind: "refine" | "retire";
  pattern: string;
  state: "queued" | "running" | "done" | "stale" | "failed" | "cancelled";
  live_state: string;
  submitted_at: string;
  updated_at: string;
};

export interface ConsoleSmokeResult {
  activeRows: string[];
  promotedSecondPage: string[];
  hostSecondPage: string[];
  hostFilterReset: string[];
  hostPagerAfterFilter: string;
  phoneScrollWidth: number;
  phoneClientWidth: number;
  queuedRequest: OperatorRequest;
}

export interface ReviewEscalationSmokeResult {
  requestCalls: number;
  openedPattern: string | null;
}

const LIVE_STATE = "a".repeat(64);
const inventory = Array.from({ length: 12 }, (_, index) => ({
  pattern: index < 10 ? `active-${index + 1}` : `inactive-${index + 1}`,
  artifact_type: "skill",
  served_by: `skills/row-${index + 1}`,
  status: index < 10 ? "promoted" : "retired",
  reflections: index,
  scorecard: {
    uses_30d: index,
    helpful: 1,
    misfired: 0,
    human_good: 1,
    human_bad: 0,
    recurrence_30d: index === 0 ? null : index,
    proposal: "keep",
    reason: "fixture",
    rate_baseline: null,
    rate_since_promotion: null,
    rate_since_revision: null,
    confirmed_delivery_since_revision: null,
  },
  live_state: LIVE_STATE,
}));
const hostRows = Array.from({ length: 12 }, (_, index) => ({
  ref: `skill:host-${String(index + 1).padStart(2, "0")}`,
  artifact_type: "skill",
  name: `host-${String(index + 1).padStart(2, "0")}`,
  source: "fixture",
  path: `skills/host-${String(index + 1).padStart(2, "0")}/SKILL.md`,
  uses_30d: 0,
  served_by: `skills/host-${String(index + 1).padStart(2, "0")}`,
  status: "external",
  reflections: 0,
  scorecard: null,
}));

function ops(names: string[]) {
  return Response.json(names.map((name) => ({
    name,
    tier: ["worlds.list", "worker.status", "review.queue", "curriculum.plan", "health.build", "router.inventory", "lessons.inbox", "requests.list", "artifacts.external", "artifacts.preview", "review.detail", "review.diff"].includes(name) ? "read" : "local",
    gate: name === "requests.retire" ? "confirm" : "none",
    doc: "fixture",
  })));
}

async function withBrowser<T>(fetch: (req: Request, pathname: string) => Promise<Response> | Response, run: (page: import("playwright-core").Page, port: number) => Promise<T>): Promise<T> {
  const profileDir = mkdtempSync(join(tmpdir(), "sil-console-smoke-profile-"));
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/api/ops") return ops(["worlds.list", "worker.status", "review.queue", "curriculum.plan", "health.build", "router.inventory", "lessons.inbox", "requests.list", "requests.refine", "requests.retire", "requests.cancel", "artifacts.external", "artifacts.rebuild", "artifacts.preview", "artifacts.verify", "router.delete", "feedback.add", "artifacts.externalPreview", "review.detail", "review.diff", "skill.accept", "skill.reject"]);
    if (url.pathname.startsWith("/api/")) return await fetch(req, url.pathname);
    if (url.pathname.startsWith("/assets/")) return new Response(Bun.file(join(import.meta.dir, "../../../../dist/web", url.pathname.slice(1))));
    if (url.pathname === "/" || url.pathname === "/index.html") return new Response(Bun.file(join(import.meta.dir, "../../../../dist/web/index.html")));
    return new Response("not found", { status: 404 });
  } });
  const context = await chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: true, viewport: { width: 390, height: 844 } });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    return await run(page, server.port);
  } finally {
    await context.close();
    server.stop(true);
    rmSync(profileDir, { recursive: true, force: true });
  }
}

export async function smokeReviewEscalation(existingProposal: boolean): Promise<ReviewEscalationSmokeResult> {
  const displayedPattern = "queue-on-lock";
  const liveRows = [{ pattern: displayedPattern, artifact_type: "skill", served_by: "skills/queue-on-lock", status: "promoted", reflections: 3, scorecard: null, live_state: LIVE_STATE }];
  const actions = [{ pattern: displayedPattern, count: 3, watermark: 0, action: "escalate", sources: ["reflection-a"], source_count: 1, reason: "still recurs", feedback: null }];
  const proposal = { world: "default", pattern: displayedPattern, branch: "proposal-branch", artifact_type: "skill", status: "staged", artifact_path: null, count: 1, staged_at: "2026-12-01T00:00:00.000Z", commit: null, body: "# proposal", sources: [], reviewed_state: LIVE_STATE, accept_blocked: null, live: false };
  let requestCalls = 0;
  let openedPattern: string | null = null;
  return withBrowser((req, path) => {
    if (path === "/api/worlds/list") return Response.json([{ name: "default" }]);
    if (path === "/api/worker/status") return Response.json({ lock_held: false, lock_pid: null, pending: 0, done: 0, failed: 0, last_run: null, last_summary: null, last_curriculum: {} });
    if (path === "/api/review/queue") return Response.json(existingProposal ? [{ pattern: displayedPattern, artifact_type: "skill", status: "promoted", staged_at: "2026-12-01T00:00:00.000Z", count: 1 }] : []);
    if (path === "/api/curriculum/plan") return Response.json({ actions });
    if (path === "/api/router/inventory") return Response.json(liveRows);
    if (path === "/api/review/detail") return Response.json(proposal);
    if (path === "/api/review/diff") return Response.json({ reviewed_state: LIVE_STATE, diff: "diff --git a/b b/b" });
    if (path === "/api/requests/refine" && req.method === "POST") return req.json().then(() => {
      requestCalls++;
      return Response.json({ request: { state: "queued" }, duplicate: false, kicked: true });
    });
    return new Response("not found", { status: 404 });
  }, async (page, port) => {
    await page.goto(`http://127.0.0.1:${port}/#/review`);
    const action = page.getByRole("button", { name: existingProposal ? "Open proposal" : "Create proposal" });
    await action.waitFor({ timeout: 3000 });
    await action.click({ timeout: 3000 });
    if (existingProposal) {
      await page.getByRole("heading", { name: displayedPattern }).waitFor({ timeout: 3000 });
      openedPattern = displayedPattern;
    } else {
      await page.getByText(`${displayedPattern}: request queued.`, { exact: true }).waitFor({ timeout: 3000 });
    }
    return { requestCalls, openedPattern };
  });
}

export async function smokeConsole(): Promise<ConsoleSmokeResult> {
  const serverRequest: { current: OperatorRequest | null } = { current: null };
  return withBrowser((req, path) => {
    if (path === "/api/worlds/list") return Response.json([{ name: "default" }]);
    if (path === "/api/worker/status") return Response.json({ lock_held: false, lock_pid: null, pending: 0, done: 0, failed: 0, last_run: null, last_summary: null, last_curriculum: {} });
    if (path === "/api/review/queue") return Response.json([]);
    if (path === "/api/curriculum/plan") return Response.json({ actions: [] });
    if (path === "/api/health/build") return Response.json({ build: "fixture", server_stale: false });
    if (path === "/api/router/inventory") return Response.json(inventory);
    if (path === "/api/lessons/inbox") return Response.json({ world: "default", total: 0, omitted: 0, lessons: [] });
    if (path === "/api/requests/list") return Response.json({ requests: serverRequest.current ? [serverRequest.current] : [] });
    if (path === "/api/artifacts/external") return Response.json({ rows: hostRows, truncated: false });
    if (path === "/api/artifacts/rebuild") return Response.json({ path: "fixture" });
    if (path === "/api/requests/refine" && req.method === "POST") return req.json().then((payload: Record<string, unknown>) => {
      const now = new Date().toISOString();
      serverRequest.current = { id: payload.request_id as string, kind: "refine", pattern: payload.pattern as string, state: "queued", live_state: payload.live_state as string, submitted_at: now, updated_at: now };
      return Response.json({ request: serverRequest.current, duplicate: false, kicked: true });
    });
    if (path === "/api/requests/cancel") return Response.json({ request: serverRequest.current });
    if (path === "/api/router/delete") return Response.json({ kept: null });
    if (path === "/api/feedback/add") return Response.json({ ok: true });
    return new Response("not found", { status: 404 });
  }, async (page, port) => {
    await page.goto(`http://127.0.0.1:${port}/#/artifacts`);
    await page.getByRole("link", { name: "Artifacts" }).waitFor({ timeout: 3000 });
    const requestRows = page.getByRole("table").first().locator("tbody tr");
    await requestRows.first().waitFor({ timeout: 3000 });
    const activeRows = await requestRows.locator("td:first-child").allTextContents();
    await page.getByRole("navigation", { name: "Promoted artifacts pages" }).getByRole("button", { name: "Next" }).click({ timeout: 3000 });
    const promotedSecondPage = await page.getByRole("table").first().locator("tbody tr td:first-child").allTextContents();
    await page.getByRole("navigation", { name: "Host artifacts pages" }).getByRole("button", { name: "Next" }).click({ timeout: 3000 });
    const hostSecondPage = await page.getByRole("table").nth(1).locator("tbody tr td:first-child").allTextContents();
    await page.getByLabel("Filter").fill("host-", { timeout: 3000 });
    const hostFilterReset = await page.getByRole("table").nth(1).locator("tbody tr td:first-child").allTextContents();
    const hostPagerAfterFilter = await page.getByRole("navigation", { name: "Host artifacts pages" }).innerText();
    await page.getByRole("button", { name: "Queue refine" }).first().click({ timeout: 3000 });
    await page.getByLabel("Instruction, optional").fill("Use the exact displayed revision", { timeout: 3000 });
    await page.getByRole("button", { name: "Queue request" }).click({ timeout: 3000 });
    await page.getByText("Queued", { exact: true }).last().waitFor({ timeout: 3000 });
    const phoneClientWidth = await page.evaluate(() => document.documentElement.clientWidth);
    const phoneScrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    if (!serverRequest.current) throw new Error("fixture request endpoint was not called");
    return { activeRows, promotedSecondPage, hostSecondPage, hostFilterReset, hostPagerAfterFilter, phoneScrollWidth, phoneClientWidth, queuedRequest: serverRequest.current };
  });
}
