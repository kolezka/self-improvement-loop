// Native Control UI page: the review queue with accept and reject. Runs in
// the Control UI origin with the signed-in operator's gateway scopes; every
// call is a plugins.sessionAction the gateway checks against those scopes.
import {
  type ActionId,
  type ArtifactPreview,
  type InventoryRow,
  PLUGIN_ID,
  type RateWindow,
  type RefineResult,
  type ReviewDetail,
  type ReviewDiff,
  type ReviewItem,
} from "./contract.ts";

const PAGE_ID = "review";
const ARTIFACTS_PAGE_ID = "artifacts";

interface Host {
  pluginId: string;
  connection: { connected: boolean; canWrite: boolean };
  request: <T>(method: string, params?: Record<string, unknown>) => Promise<T>;
  subscribe: (listener: () => void) => () => void;
  ui: {
    registerPage: (page: { id: string; label: string; mount: (container: HTMLElement, context: { signal: AbortSignal }) => { dispose: () => void } }) => () => void;
    registerNavigation: (item: { id: string; label: string; page: { id: string }; icon?: string }) => () => void;
  };
}

type Reply<T> = { ok?: boolean; result?: T; error?: string };

export async function invoke<T>(host: Pick<Host, "request">, actionId: ActionId, payload: Record<string, unknown> = {}): Promise<T> {
  const reply = await host.request<Reply<T>>("plugins.sessionAction", { pluginId: PLUGIN_ID, actionId, payload });
  if (reply?.ok !== true) throw new Error(typeof reply?.error === "string" ? reply.error : "sil returned an invalid response");
  return reply.result as T;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function mountReview(host: Host, container: HTMLElement, signal: AbortSignal): () => void {
  const root = el("section", "sil-review");
  const header = el("header", "sil-header");
  const title = el("h2", undefined, "Self-improvement review");
  const refresh = el("button", "sil-button", "Refresh");
  const status = el("p", "sil-status");
  header.append(title, refresh);
  const body = el("div", "sil-body");
  const list = el("ul", "sil-list");
  const detail = el("div", "sil-detail");
  body.append(list, detail);
  root.append(header, status, body);
  container.append(root);

  let selected: string | null = null;
  let busy = false;

  const setStatus = (text: string, kind: "info" | "error" = "info") => {
    status.textContent = text;
    status.dataset["kind"] = kind;
  };

  const renderDetail = (item: ReviewDetail, diff: ReviewDiff | null) => {
    detail.replaceChildren();
    const heading = el("h3", undefined, item.pattern);
    const meta = el("p", "sil-meta", `${item.artifact_type} · ${item.status === "retired" ? "retirement" : "promotion"} · seen ${item.count}× · ${item.branch}`);
    detail.append(heading, meta);
    if (item.sources.length > 0) {
      detail.append(el("h4", undefined, "Sources"));
      const sources = el("ul", "sil-sources");
      for (const source of item.sources) sources.append(el("li", undefined, source));
      detail.append(sources);
    }
    detail.append(el("h4", undefined, item.status === "retired" ? "Artifact to retire" : "Proposed artifact"), el("pre", "sil-pre", item.body || "(empty)"));
    if (diff) detail.append(el("h4", undefined, "Diff"), el("pre", "sil-pre sil-diff", diff.diff || "(no changes)"));

    const actions = el("div", "sil-actions");
    const accept = el("button", "sil-button sil-primary", item.status === "retired" ? "Accept retirement" : "Accept");
    const reject = el("button", "sil-button sil-danger", "Reject");
    const stale = diff !== null && diff.reviewed_state !== item.reviewed_state;
    const blocked = item.accept_blocked ?? (stale ? "the proposal changed while loading; refresh" : null);
    const canWrite = host.connection.canWrite;
    accept.disabled = !canWrite || blocked !== null;
    reject.disabled = !canWrite;
    actions.append(accept, reject);
    if (!canWrite) actions.append(el("span", "sil-note", "Read-only connection: accept and reject need operator.write."));
    else if (blocked) actions.append(el("span", "sil-note", `Accept blocked: ${blocked}`));
    detail.append(actions);

    const act = async (actionId: ActionId, payload: Record<string, unknown>, verb: string) => {
      if (busy) return;
      if (!window.confirm(`${verb} ${item.pattern}?`)) return;
      busy = true;
      accept.disabled = reject.disabled = true;
      setStatus(`${verb} ${item.pattern}…`);
      try {
        await invoke(host, actionId, payload);
        setStatus(`${verb} ${item.pattern}: done.`);
        selected = null;
        detail.replaceChildren();
        await loadQueue();
      } catch (err) {
        setStatus(`${verb} ${item.pattern} failed: ${errorText(err)}`, "error");
        accept.disabled = !canWrite || blocked !== null;
        reject.disabled = !canWrite;
      } finally {
        busy = false;
      }
    };
    // The digest of what this page rendered: sil refuses the accept if the
    // branch moved since.
    accept.addEventListener("click", () => void act("review.accept", { pattern: item.pattern, reviewed_state: item.reviewed_state }, "Accept"));
    reject.addEventListener("click", () => void act("review.reject", { pattern: item.pattern }, "Reject"));
  };

  const select = async (pattern: string) => {
    selected = pattern;
    for (const row of list.querySelectorAll("button")) row.toggleAttribute("aria-current", row.dataset["pattern"] === pattern);
    detail.replaceChildren(el("p", "sil-note", "Loading…"));
    try {
      const item = await invoke<ReviewDetail>(host, "review.detail", { pattern });
      const diff = await invoke<ReviewDiff>(host, "review.diff", { pattern }).catch(() => null);
      if (signal.aborted || selected !== pattern) return;
      renderDetail(item, diff);
    } catch (err) {
      if (selected === pattern) detail.replaceChildren(el("p", "sil-error", errorText(err)));
    }
  };

  const loadQueue = async () => {
    setStatus("Loading…");
    try {
      const items = await invoke<ReviewItem[]>(host, "review.queue");
      if (signal.aborted) return;
      list.replaceChildren();
      for (const item of items) {
        const row = el("button", "sil-row");
        row.dataset["pattern"] = item.pattern;
        row.append(el("strong", undefined, item.pattern), el("span", "sil-meta", `${item.artifact_type}${item.status === "retired" ? " · retire" : ""} · ${item.count}×`));
        row.addEventListener("click", () => void select(item.pattern));
        const li = el("li");
        li.append(row);
        list.append(li);
      }
      setStatus(items.length === 0 ? "Nothing waiting for review." : `${items.length} waiting for review.`);
      if (selected && items.some((item) => item.pattern === selected)) await select(selected);
    } catch (err) {
      setStatus(errorText(err), "error");
    }
  };

  refresh.addEventListener("click", () => void loadQueue());
  const unsubscribe = host.subscribe(() => {
    if (!host.connection.canWrite) for (const button of detail.querySelectorAll<HTMLButtonElement>(".sil-actions button")) button.disabled = true;
  });
  void loadQueue();
  return () => {
    unsubscribe();
    root.remove();
  };
}

// Same eligibility as apps/web/src/lib/artifact-actions.ts: sil refuses refine
// and retire on a row that is not live or that a human owns inline.
const LIVE_STATUSES = ["promoted", "active", "live"];

export function canChange(row: Pick<InventoryRow, "status" | "origin">): boolean {
  return LIVE_STATUSES.includes(row.status) && row.origin !== "inline";
}

// "12/34 (35%)", or "n/a (N sessions)" below the observation floor.
export function formatRate(w: RateWindow | null | undefined): string {
  if (!w) return "n/a (0 sessions)";
  if (w.rate === null) return `n/a (${w.sessions} sessions)`;
  return `${w.hits}/${w.sessions} (${Math.round(w.rate * 100)}%)`;
}

const PROPOSAL_ORDER: Record<string, number> = { "retire-candidate": 0, refine: 1 };

/** Rows the AI verdict flags first (retire, then refine), then live rows, then
 * the rest; alphabetical within each group. */
export function sortForReview(rows: InventoryRow[]): InventoryRow[] {
  const rank = (row: InventoryRow) => {
    const proposal = row.scorecard?.proposal;
    if (proposal !== undefined && Object.hasOwn(PROPOSAL_ORDER, proposal)) return PROPOSAL_ORDER[proposal]!;
    return LIVE_STATUSES.includes(row.status) ? 2 : 3;
  };
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.pattern.localeCompare(b.pattern));
}

function mountArtifacts(host: Host, container: HTMLElement, signal: AbortSignal): () => void {
  const root = el("section", "sil-review");
  const header = el("header", "sil-header");
  const title = el("h2", undefined, "Self-improvement artifacts");
  const tools = el("div", "sil-actions sil-tools");
  const rebuild = el("button", "sil-button", "Rebuild scores");
  const refresh = el("button", "sil-button", "Refresh");
  tools.append(rebuild, refresh);
  header.append(title, tools);
  const status = el("p", "sil-status");
  const body = el("div", "sil-body");
  const list = el("ul", "sil-list");
  const detail = el("div", "sil-detail");
  body.append(list, detail);
  root.append(header, status, body);
  container.append(root);

  let rows: InventoryRow[] = [];
  let selected: string | null = null;
  let busy = false;

  const setStatus = (text: string, kind: "info" | "error" = "info") => {
    status.textContent = text;
    status.dataset["kind"] = kind;
  };

  const run = async (verb: string, pattern: string, actionId: ActionId, payload: Record<string, unknown>, done: string, buttons: HTMLButtonElement[]) => {
    if (busy) return;
    busy = true;
    for (const b of buttons) b.disabled = true;
    setStatus(`${verb} ${pattern}…`);
    try {
      const result = await invoke<RefineResult | unknown>(host, actionId, payload);
      const opened = actionId === "artifacts.refine" && (result as RefineResult | null)?.created === false;
      setStatus(opened ? `${pattern}: a refine proposal already waits in Self-improvement review.` : done);
      await loadList();
    } catch (err) {
      setStatus(`${verb} ${pattern} failed: ${errorText(err)}`, "error");
      for (const b of buttons) b.disabled = !host.connection.canWrite;
    } finally {
      busy = false;
    }
  };

  const renderDetail = (row: InventoryRow, preview: ArtifactPreview | null) => {
    detail.replaceChildren();
    const card = row.scorecard;
    detail.append(el("h3", undefined, row.pattern), el("p", "sil-meta", `${row.artifact_type} · ${row.status}${row.served_by ? ` · served by ${row.served_by}` : ""} · ${row.reflections} reflections`));
    if (card) {
      detail.append(el("h4", undefined, `AI verdict: ${card.proposal}`), el("p", "sil-note", card.reason || "no reason given"));
      const stats = el("dl", "sil-stats");
      const stat = (label: string, value: string) => stats.append(el("dt", undefined, label), el("dd", undefined, value));
      stat("Uses, 30 days", String(card.uses_30d));
      stat("Helpful (critic)", String(card.helpful));
      stat("Misfired (critic)", String(card.misfired));
      stat("Human votes", `${card.human_good} good, ${card.human_bad} bad`);
      stat("Failure recurred, 30 days", String(card.recurrence_30d ?? 0));
      stat("Rate before promotion", formatRate(card.rate_baseline));
      stat("Rate since promotion", formatRate(card.rate_since_promotion));
      stat("Rate since last revision", formatRate(card.rate_since_revision));
      detail.append(stats);
    } else {
      detail.append(el("p", "sil-note", "No scorecard yet. Rebuild scores after the next worker pass."));
    }
    if (preview) detail.append(el("h4", undefined, preview.path), el("pre", "sil-pre", preview.body || "(empty)"));

    const canWrite = host.connection.canWrite;
    const ref = `${row.artifact_type}:${row.pattern}`;
    const voteBox = el("div", "sil-actions");
    const note = el("input", "sil-input");
    note.placeholder = "Note for your vote (optional)";
    note.maxLength = 2000;
    const good = el("button", "sil-button sil-primary", "Vote good");
    const bad = el("button", "sil-button sil-danger", "Vote bad");
    voteBox.append(note, good, bad);
    const buttons: HTMLButtonElement[] = [good, bad];
    const voteable = /^(skill|hook|rule|agent)$/.test(row.artifact_type);
    good.disabled = bad.disabled = !canWrite || !voteable;
    const vote = (v: "good" | "bad") =>
      void run("Vote", row.pattern, "artifacts.vote", { ref, vote: v, ...(note.value.trim() ? { note: note.value.trim() } : {}) }, `Recorded a ${v} vote on ${row.pattern}.`, buttons);
    good.addEventListener("click", () => vote("good"));
    bad.addEventListener("click", () => vote("bad"));
    detail.append(el("h4", undefined, "Your verdict"), voteBox);

    if (canChange(row)) {
      const instruction = el("textarea", "sil-input");
      instruction.rows = 3;
      instruction.maxLength = 4000;
      instruction.placeholder = "What should change? Optional; without it the drafter works from the scorecard.";
      const changeBox = el("div", "sil-actions");
      const refine = el("button", "sil-button sil-primary", "Refine");
      const retire = el("button", "sil-button sil-danger", "Retire");
      changeBox.append(refine, retire);
      buttons.push(refine, retire);
      refine.disabled = retire.disabled = !canWrite;
      refine.addEventListener("click", () => {
        const text = instruction.value.trim();
        void run("Refine", row.pattern, "artifacts.refine", { pattern: row.pattern, ...(text ? { instruction: text } : {}) },
          `Drafted a refine proposal for ${row.pattern}. Accept or reject it in Self-improvement review.`, buttons);
      });
      retire.addEventListener("click", () => {
        if (!window.confirm(`Stage the retirement of ${row.pattern}?`)) return;
        void run("Retire", row.pattern, "artifacts.retire", { pattern: row.pattern },
          `Staged the retirement of ${row.pattern}. Accept or reject it in Self-improvement review.`, buttons);
      });
      detail.append(el("h4", undefined, "Change it"), instruction, changeBox);
    }
    if (!canWrite) detail.append(el("p", "sil-note", "Read-only connection: votes, refine and retire need operator.write."));
  };

  const select = async (pattern: string) => {
    selected = pattern;
    for (const b of list.querySelectorAll("button")) b.toggleAttribute("aria-current", b.dataset["pattern"] === pattern);
    const row = rows.find((r) => r.pattern === pattern);
    if (!row) return;
    renderDetail(row, null);
    if (!LIVE_STATUSES.includes(row.status)) return;
    // Preview errors on a retired or missing artifact; the scorecard still shows.
    const preview = await invoke<ArtifactPreview>(host, "artifacts.preview", { pattern }).catch(() => null);
    if (signal.aborted || selected !== pattern || !preview) return;
    renderDetail(row, preview);
  };

  const loadList = async () => {
    try {
      const fresh = await invoke<InventoryRow[]>(host, "artifacts.list");
      if (signal.aborted) return;
      rows = sortForReview(fresh);
      list.replaceChildren();
      for (const row of rows) {
        const b = el("button", "sil-row");
        b.dataset["pattern"] = row.pattern;
        const card = row.scorecard;
        const verdict = card && card.proposal !== "keep" ? ` · ${card.proposal}` : "";
        b.append(el("strong", undefined, row.pattern), el("span", "sil-meta", `${row.artifact_type} · ${row.status} · ${card?.uses_30d ?? 0} uses${verdict}`));
        b.dataset["proposal"] = card?.proposal ?? "none";
        b.addEventListener("click", () => void select(row.pattern));
        const li = el("li");
        li.append(b);
        list.append(li);
      }
      if (selected && rows.some((r) => r.pattern === selected)) await select(selected);
      else detail.replaceChildren();
    } catch (err) {
      setStatus(errorText(err), "error");
      throw err;
    }
  };

  const reload = async () => {
    setStatus("Loading…");
    try {
      await loadList();
      const live = rows.filter((r) => LIVE_STATUSES.includes(r.status)).length;
      const flagged = rows.filter((r) => r.scorecard && r.scorecard.proposal !== "keep").length;
      setStatus(rows.length === 0 ? "No artifacts yet." : `${live} live, ${rows.length} total, ${flagged} flagged by the AI verdict.`);
    } catch {
      // loadList already showed the error.
    }
  };

  refresh.addEventListener("click", () => void reload());
  rebuild.disabled = !host.connection.canWrite;
  rebuild.addEventListener("click", () => void (async () => {
    if (busy) return;
    busy = true;
    rebuild.disabled = true;
    setStatus("Rebuilding scores…");
    try {
      await invoke(host, "artifacts.rebuild");
      await reload();
    } catch (err) {
      setStatus(`Rebuild failed: ${errorText(err)}`, "error");
    } finally {
      busy = false;
      rebuild.disabled = !host.connection.canWrite;
    }
  })());
  const unsubscribe = host.subscribe(() => {
    if (host.connection.canWrite) return;
    rebuild.disabled = true;
    for (const b of detail.querySelectorAll<HTMLButtonElement>(".sil-actions button")) b.disabled = true;
  });
  void reload();
  return () => {
    unsubscribe();
    root.remove();
  };
}

export default {
  id: PLUGIN_ID,
  activate(host: Host) {
    const page = host.ui.registerPage({
      id: PAGE_ID,
      label: "Self-improvement",
      mount: (container, context) => ({ dispose: mountReview(host, container, context.signal) }),
    });
    const nav = host.ui.registerNavigation({ id: PAGE_ID, label: "Self-improvement", page: { id: PAGE_ID }, icon: "fileText" });
    const artifacts = host.ui.registerPage({
      id: ARTIFACTS_PAGE_ID,
      label: "Self-improvement artifacts",
      mount: (container, context) => ({ dispose: mountArtifacts(host, container, context.signal) }),
    });
    const artifactsNav = host.ui.registerNavigation({ id: ARTIFACTS_PAGE_ID, label: "Skills and rules", page: { id: ARTIFACTS_PAGE_ID }, icon: "fileText" });
    return () => {
      artifactsNav();
      artifacts();
      nav();
      page();
    };
  },
};
