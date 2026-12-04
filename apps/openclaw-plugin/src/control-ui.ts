// Native Control UI page: the review queue with accept and reject. Runs in
// the Control UI origin with the signed-in operator's gateway scopes; every
// call is a plugins.sessionAction the gateway checks against those scopes.
import { type ActionId, PLUGIN_ID, type ReviewDetail, type ReviewDiff, type ReviewItem } from "./contract.ts";

const PAGE_ID = "review";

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

export default {
  id: PLUGIN_ID,
  activate(host: Host) {
    const page = host.ui.registerPage({
      id: PAGE_ID,
      label: "Self-improvement",
      mount: (container, context) => ({ dispose: mountReview(host, container, context.signal) }),
    });
    const nav = host.ui.registerNavigation({ id: PAGE_ID, label: "Self-improvement", page: { id: PAGE_ID }, icon: "fileText" });
    return () => {
      nav();
      page();
    };
  },
};
