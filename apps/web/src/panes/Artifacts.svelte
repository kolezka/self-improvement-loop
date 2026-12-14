<script lang="ts">
  import { onMount } from "svelte";
  import { call } from "../lib/api.ts";
  import Drawer from "../components/Drawer.svelte";
  import CuratedLessons from "../components/CuratedLessons.svelte";
  import { canDelete, canRefine, canRetire, LIVE_STATUSES } from "../lib/artifact-actions.ts";
  import { filterLessons, groupByPattern } from "../lib/lessons.ts";
  import { plural } from "../lib/format.ts";
  import { appState, toast } from "../lib/state.svelte.ts";
  import { isCurrentVerifyPattern } from "../lib/verify-guard.ts";
  import { ARTIFACT_COLUMNS } from "../lib/artifact-columns.ts";
  import { pageItems } from "../lib/artifact-pagination.ts";
  import { formatOptionalCount } from "../lib/scorecard-display.ts";
  import { requestStateLabel, requestStateTone, type OperatorRequestState } from "../lib/operator-requests.ts";
  import { uuid } from "../lib/uuid.ts";
  import {
    canVoteExternal,
    externalSources,
    filterExternal,
    type ExternalList,
    type ExternalPreview,
    type ExternalRow,
  } from "../lib/external-artifacts.ts";
  import type { PreviewResult, RefineResult, VerifyResult } from "../lib/api-types.ts";

  interface RateWindow {
    sessions: number;
    hits: number;
    rate: number | null;
  }

  interface Scorecard {
    uses_30d: number;
    helpful: number;
    misfired: number;
    recurrence_30d?: number | null;
    split_recurrence?: RateWindow & { parent: string };
    human_good: number;
    human_bad: number;
    proposal: string;
    reason: string;
    rate_baseline?: RateWindow | null;
    rate_since_promotion?: RateWindow | null;
    rate_since_revision?: RateWindow | null;
    confirmed_delivery_since_revision?: { sessions: number } | null;
  }

  interface InventoryRow {
    pattern: string;
    artifact_type: string;
    served_by: string | null;
    status: string;
    reflections: number;
    scorecard: Scorecard | null;
    origin?: string;
    live_state?: string;
  }

  interface OperatorRequest {
    id: string;
    kind: "refine" | "retire";
    pattern: string;
    state: OperatorRequestState;
    submitted_at: string;
    updated_at: string;
    live_state: string;
    instruction?: string;
    result?: { pattern: string; branch: string; commit: string; disposition: "staged" | "merged" };
    error?: string;
  }

  interface Lesson {
    pattern: string;
    text: string;
  }

  let rows = $state<InventoryRow[]>([]);
  let operatorRequests = $state<OperatorRequest[]>([]);
  let requestError = $state<string | null>(null);
  let requestBusy = $state<Set<string>>(new Set());
  let lessons = $state<Lesson[]>([]);
  // From lessons.inbox: every lesson queued, and how many older ones it left out.
  let lessonTotal = $state(0);
  let lessonsOmitted = $state(0);
  // The world the lessons were read for, named in the CLI hint.
  let lessonWorld = $state("");
  let loaded = $state(false);
  let refInput = $state("");
  let noteInput = $state("");
  let vote = $state<"good" | "bad">("good");
  let lessonQuery = $state("");
  let allLessonsOpen = $state(false);

  const pageSize = 5;
  let promotedPage = $state(0);
  let hostPage = $state(0);
  const promoted = $derived(rows.filter((row) => LIVE_STATUSES.includes(row.status)));
  const liveCount = $derived(promoted.length);
  const promotedPageView = $derived(pageItems(promoted, promotedPage, pageSize));
  const promotedStart = $derived(promotedPageView.start);
  const filteredLessons = $derived(filterLessons(lessons, lessonQuery));
  const lessonGroups = $derived(groupByPattern(filteredLessons));
  const visibleLessonGroups = $derived(lessonGroups.slice(0, 8));

  function statusChipClass(status: string): string {
    if (LIVE_STATUSES.includes(status)) return "chip ok";
    if (status === "staged") return "chip accent";
    return "chip";
  }

  function votesText(card: Scorecard): string {
    return `${card.human_good} good, ${card.human_bad} bad`;
  }

  // "12/34 (35%)", or "n/a (<sessions> sessions)" below observe_min_sessions,
  // where rate is null. Missing altogether reads the same as zero sessions.
  function formatRate(w: RateWindow | null | undefined): string {
    if (!w) return "n/a (0 sessions)";
    if (w.rate === null) return `n/a (${w.sessions} sessions)`;
    return `${w.hits}/${w.sessions} (${Math.round(w.rate * 100)}%)`;
  }

  async function loadInventory() {
    try {
      rows = (await call("router.inventory", { world: appState.world })) as InventoryRow[];
    } catch (e) {
      toast(`Could not load the inventory: ${(e as Error).message}`);
      return;
    } finally {
      loaded = true;
    }
    try {
      const inbox = (await call("lessons.inbox", { world: appState.world })) as { total: number; omitted: number; lessons: Lesson[] };
      lessons = inbox.lessons;
      lessonTotal = inbox.total;
      lessonsOmitted = inbox.omitted;
      lessonWorld = appState.world;
    } catch (e) {
      toast(`Could not load lessons: ${(e as Error).message}`);
    }
    await loadRequests();
  }

  async function loadRequests() {
    requestError = null;
    try {
      const result = (await call("requests.list", { world: appState.world })) as { requests: OperatorRequest[] };
      operatorRequests = result.requests;
    } catch (e) {
      requestError = (e as Error).message;
    }
  }

  async function submitOperatorAction(row: InventoryRow, kind: "refine" | "retire", instruction?: string) {
    if (!row.live_state) {
      toast(`${row.pattern}: the live revision is unavailable; refresh before submitting.`);
      return;
    }
    const busy = new Set(requestBusy).add(row.pattern);
    requestBusy = busy;
    try {
      const result = (await call(`requests.${kind}`, {
        world: appState.world,
        request_id: uuid(),
        pattern: row.pattern,
        live_state: row.live_state,
        ...(kind === "retire" ? { confirm: true } : {}),
        ...(instruction ? { instruction } : {}),
      })) as { request: OperatorRequest };
      operatorRequests = [result.request, ...operatorRequests.filter((request) => request.id !== result.request.id)];
      toast(`${row.pattern}: request ${requestStateLabel(result.request.state).toLowerCase()}.`, "ok");
      await loadRequests();
    } catch (e) {
      toast(`Could not queue ${kind} for ${row.pattern}: ${(e as Error).message}`);
    } finally {
      const next = new Set(requestBusy);
      next.delete(row.pattern);
      requestBusy = next;
    }
  }

  async function cancelOperatorAction(request: OperatorRequest) {
    try {
      const result = (await call("requests.cancel", { world: appState.world, request_id: request.id })) as { request: OperatorRequest };
      operatorRequests = operatorRequests.map((row) => row.id === request.id ? result.request : row);
    } catch (e) {
      toast(`Could not cancel request for ${request.pattern}: ${(e as Error).message}`);
    }
  }

  const visibleOperatorRequests = $derived([...operatorRequests].reverse().slice(0, 10));

  async function rebuild() {
    try {
      const res = (await call("artifacts.rebuild", { world: appState.world })) as { path: string };
      toast(`Scorecards rebuilt: ${res.path}`, "ok");
      await loadInventory();
    } catch (e) {
      toast(`Could not rebuild the scorecards: ${(e as Error).message}`);
    }
  }

  async function retire(row: InventoryRow) {
    if (!window.confirm(`Queue retirement of ${row.pattern}? The artifact stays live until a proposal is reviewed and accepted.`)) return;
    await submitOperatorAction(row, "retire");
  }

  async function remove(pattern: string, inline: boolean) {
    const file = inline ? " The file it points at stays where it is." : "";
    if (!window.confirm(`Delete ${pattern}? It disappears from this list and any staged branch is discarded.${file}`)) return;
    try {
      const res = (await call("router.delete", { world: appState.world, pattern, confirm: true })) as { kept: string | null };
      toast(res.kept ? `${pattern} deleted. ${res.kept} was left in place.` : `${pattern} deleted.`, "ok");
      await loadInventory();
    } catch (e) {
      toast(`Could not delete ${pattern}: ${(e as Error).message}`);
    }
  }

  let previewOpen = $state(false);
  let previewLoading = $state(false);
  let previewData = $state<PreviewResult | null>(null);
  let previewError = $state<string | null>(null);

  async function openPreview(pattern: string) {
    previewOpen = true;
    previewLoading = true;
    previewData = null;
    previewError = null;
    try {
      previewData = (await call("artifacts.preview", { world: appState.world, pattern })) as PreviewResult;
    } catch (e) {
      previewError = (e as Error).message;
    } finally {
      previewLoading = false;
    }
  }

  let verifyOpen = $state(false);
  let verifyLoading = $state(false);
  let verifyData = $state<VerifyResult | null>(null);
  let verifyError = $state<string | null>(null);
  // The pattern the latest Verify click selected, set synchronously before
  // the request goes out. Used only to drop a response that is no longer
  // current (see isCurrentVerifyPattern); Rehome reads the pattern from
  // verifyData itself, never from this.
  let verifyPattern = $state<string | null>(null);

  async function openVerify(pattern: string) {
    verifyOpen = true;
    verifyLoading = true;
    verifyData = null;
    verifyError = null;
    verifyPattern = pattern;
    try {
      const result = (await call("artifacts.verify", { world: appState.world, pattern })) as VerifyResult;
      // Verify on another row can have been clicked while this request was
      // in flight; a late response for the row no longer selected must never
      // land under whatever row is open now.
      if (!isCurrentVerifyPattern(pattern, verifyPattern)) return;
      verifyData = result;
      verifyLoading = false;
    } catch (e) {
      if (!isCurrentVerifyPattern(pattern, verifyPattern)) return;
      verifyError = (e as Error).message;
      verifyLoading = false;
    }
  }

  const MAX_REFINE_INSTRUCTION = 4000;
  let refineOpen = $state(false);
  let refineRow = $state<InventoryRow | null>(null);
  let refineInstruction = $state("");

  function openRefine(row: InventoryRow) {
    refineRow = row;
    refineInstruction = "";
    refineOpen = true;
  }

  function cancelRefine() {
    refineOpen = false;
    refineRow = null;
  }

  async function submitRefine() {
    if (!refineRow) return;
    await submitOperatorAction(refineRow, "refine", refineInstruction.trim() || undefined);
    refineOpen = false;
    refineRow = null;
  }

  const verifyUpgradeType = $derived.by((): string | null => {
    const tc = verifyData?.type_check;
    return tc && "upgrade" in tc && tc.upgrade ? tc.router_type : null;
  });

  async function rehomeFromVerify() {
    // From the result actually shown, never from verifyPattern: that guards
    // against showing the wrong result, not against acting on it, and
    // verifyData is what the operator is looking at.
    const pattern = verifyData?.pattern ?? null;
    const toType = verifyUpgradeType;
    if (!pattern || !toType) return;
    if (!window.confirm(`Re-home ${pattern} to ${toType}? The move is staged for review, not applied yet.`)) return;
    try {
      await call("router.rehome", { world: appState.world, pattern, artifact_type: toType, confirm: toType === "none" });
      toast(`${pattern}: re-home to ${toType} staged. Accept it in Review to apply the move.`, "ok");
      verifyOpen = false;
      await loadInventory();
    } catch (e) {
      toast(`Could not re-home ${pattern}: ${(e as Error).message}`);
    }
  }

  async function recordFeedback() {
    try {
      await call("feedback.add", { world: appState.world, ref: refInput.trim(), vote, note: noteInput });
      toast("Feedback recorded", "ok");
      refInput = "";
      noteInput = "";
      await loadInventory();
    } catch (e) {
      toast(`Could not record feedback: ${(e as Error).message}`);
    }
  }

  let external = $state<ExternalRow[]>([]);
  let externalTruncated = $state(false);
  let externalLoaded = $state(false);
  let externalError = $state<string | null>(null);
  let externalQuery = $state("");
  let externalSource = $state("");
  const externalSourceList = $derived(externalSources(external));
  const visibleExternal = $derived(filterExternal(external, externalQuery, externalSource));
  const hostPageView = $derived(pageItems(visibleExternal, hostPage, pageSize));
  const hostStart = $derived(hostPageView.start);

  async function loadExternal() {
    externalError = null;
    try {
      const res = (await call("artifacts.external", { world: appState.world })) as ExternalList;
      external = res.rows;
      externalTruncated = res.truncated;
    } catch (e) {
      // Shown in the panel, not as an empty list: an unreadable dir must not
      // read as "nothing on this host".
      external = [];
      externalTruncated = false;
      externalError = (e as Error).message;
    } finally {
      externalLoaded = true;
    }
  }

  let externalPreviewOpen = $state(false);
  let externalPreviewLoading = $state(false);
  let externalPreviewData = $state<ExternalPreview | null>(null);
  let externalPreviewError = $state<string | null>(null);

  async function openExternalPreview(ref: string) {
    externalPreviewOpen = true;
    externalPreviewLoading = true;
    externalPreviewData = null;
    externalPreviewError = null;
    try {
      externalPreviewData = (await call("artifacts.externalPreview", { world: appState.world, ref })) as ExternalPreview;
    } catch (e) {
      externalPreviewError = (e as Error).message;
    } finally {
      externalPreviewLoading = false;
    }
  }

  async function voteExternal(ref: string, v: "good" | "bad") {
    try {
      await call("feedback.add", { world: appState.world, ref, vote: v, note: "" });
      toast(`${ref}: ${v} vote recorded`, "ok");
    } catch (e) {
      toast(`Could not record the vote on ${ref}: ${(e as Error).message}`);
    }
  }

  function refreshAll() {
    void loadInventory();
    void loadExternal();
  }

  onMount(refreshAll);
</script>

{#snippet columnHeads()}
  <tr>
    {#each ARTIFACT_COLUMNS as col (col.label)}
      <th scope="col" class={col.num ? "num" : undefined}>{col.label}</th>
    {/each}
  </tr>
{/snippet}

<!-- Compact table cells keep full scorecard metrics available in disclosures. -->
{#snippet statCells(reflections: number, card: Scorecard | null, confirmedDelivery?: { sessions: number } | null)}
  <td class="num">{reflections}</td>
  {#if card}
    <td>
      <details>
        <summary>Activity</summary>
        <dl class="compact-stats">
          <dt>Uses, 30 days</dt><dd>{card.uses_30d}</dd>
          <dt>Recurred, 30 days</dt><dd>{formatOptionalCount(card.recurrence_30d)}</dd>
          <dt>Rate, baseline</dt><dd>{formatRate(card.rate_baseline)}</dd>
          <dt>Rate, since promotion day (UTC)</dt><dd>{formatRate(card.rate_since_promotion)}</dd>
          <dt>Rate, since revision</dt><dd>{formatRate(card.rate_since_revision)}</dd>
          <dt>Confirmed delivery</dt><dd>{formatOptionalCount(confirmedDelivery?.sessions)}</dd>
          {#if card.split_recurrence}
            <dt>Split recurrence since {card.split_recurrence.parent}</dt>
            <dd>{formatRate(card.split_recurrence)}</dd>
          {/if}
        </dl>
      </details>
    </td>
    <td>
      <details>
        <summary>Feedback</summary>
        <dl class="compact-stats">
          <dt>Helpful</dt><dd>{card.helpful}</dd>
          <dt>Misfired</dt><dd>{card.misfired}</dd>
          <dt>Human votes</dt><dd>{votesText(card)}</dd>
        </dl>
      </details>
    </td>
    <td>{card.proposal}</td>
    <td>{card.reason}</td>
  {:else}
    <td class="muted">-</td>
    <td class="muted">-</td>
    <td class="muted">-</td>
    <td class="muted">-</td>
  {/if}
{/snippet}

<div class="toolbar">
  <button onclick={refreshAll}>Refresh</button>
  <button onclick={rebuild}>Rebuild scorecards</button>
</div>

{#snippet pagination(label: string, start: number, total: number, go: (page: number) => void)}
  {#if total > pageSize}
    <nav class="toolbar" aria-label={label}>
      <button class="small" disabled={start === 0} onclick={() => go(start / pageSize - 1)}>Previous</button>
      <span>{start + 1} to {Math.min(start + pageSize, total)} of {total}</span>
      <button class="small" disabled={start + pageSize >= total} onclick={() => go(start / pageSize + 1)}>Next</button>
    </nav>
  {/if}
{/snippet}

<div class="panel">
  <div class="panel__head">
    <h3>Promoted artifacts</h3>
    {#if loaded}
      {@render pagination("Promoted artifacts pages", promotedStart, liveCount, (page) => promotedPage = page)}
      <span class="chip ok"><strong>{liveCount}</strong> serving</span>
    {/if}
  </div>
  <div class="panel__body">
    {#if !loaded}
      <p class="muted">Loading the inventory for {appState.world}.</p>
    {:else if liveCount === 0}
      <div class="empty">
        <strong>No active promoted artifacts.</strong>
        Accept a proposal in Review and it appears here with its scorecard.
      </div>
    {:else}
      <div class="table-wrap">
        <table>
          <thead>{@render columnHeads()}</thead>
          <tbody>
            {#each promotedPageView.items as row (row.pattern)}
              <tr>
                <td class="mono">{row.pattern}</td>
                <td>{row.artifact_type}</td>
                <td>
                  {#if row.served_by}
                    <span class="mono">{row.served_by}</span>
                  {:else}
                    <span class="muted">no file yet</span>
                  {/if}
                </td>
                <td><span class={statusChipClass(row.status)}>{row.status}</span></td>
                {@render statCells(row.reflections, row.scorecard, row.scorecard?.confirmed_delivery_since_revision)}
                <td>
                  <div class="row-actions">
                    <button class="small" onclick={() => openPreview(row.pattern)}>Preview</button>
                    {#if LIVE_STATUSES.includes(row.status)}
                      <button class="small" onclick={() => openVerify(row.pattern)}>Verify</button>
                    {/if}
                    {#if canRefine(row)}
                      <button class="small" disabled={requestBusy.has(row.pattern)} onclick={() => openRefine(row)}>Queue refine</button>
                    {/if}
                    {#if canRetire(row)}
                      <button class="small danger" disabled={requestBusy.has(row.pattern)} onclick={() => retire(row)}>Queue retire</button>
                    {/if}
                    {#if canDelete(row)}
                      <button class="small danger" onclick={() => remove(row.pattern, row.origin === "inline")}>Delete</button>
                    {/if}
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<div class="panel">
  <div class="panel__head">
    <h3>Already on this host</h3>
    {#if externalLoaded && !externalError}
      <span class="chip"><strong>{external.length}</strong> found</span>
      {#if externalTruncated}
        <span class="chip warn">truncated: the list stopped at its cap</span>
      {/if}
    {/if}
  </div>
  <div class="panel__body">
    <p class="muted">Skills, agents, hooks and rules files the host already loads that sil did not promote. sil does not own them, so there is no refine, retire or delete here.</p>
    {#if !externalLoaded}
      <p class="muted">Scanning the host for {appState.world}.</p>
    {:else if externalError}
      <div class="notice error">Could not list what is on this host: {externalError}</div>
    {:else if external.length === 0}
      <div class="empty"><strong>Nothing else found.</strong> No skills, agents, hooks or rules files outside the ledger.</div>
    {:else}
      <div class="toolbar">
        <div class="field">
          <label for="external-filter">Filter</label>
          <input id="external-filter" type="search" placeholder="Name, ref or path" bind:value={externalQuery} oninput={() => hostPage = 0} />
        </div>
        <div class="field">
          <label for="external-source">Source</label>
          <select id="external-source" bind:value={externalSource} onchange={() => hostPage = 0}>
            <option value="">All sources</option>
            {#each externalSourceList as src (src)}
              <option value={src}>{src}</option>
            {/each}
          </select>
        </div>
      </div>
      {@render pagination("Host artifacts pages", hostStart, visibleExternal.length, (page) => hostPage = page)}
      {#if visibleExternal.length === 0}
        <p class="muted">No row matches the filter.</p>
      {:else}
        <div class="table-wrap">
          <table>
            <thead>{@render columnHeads()}</thead>
            <tbody>
              {#each hostPageView.items as row (row.ref)}
                <tr>
                  <td class="mono">{row.name}</td>
                  <td>{row.artifact_type}</td>
                  <td><span class="mono">{row.served_by}</span> <span class="muted">from {row.source}</span></td>
                  <td><span class={statusChipClass(row.status)} title={`Not in the ledger; found in ${row.source}`}>{row.status}</span></td>
                  {@render statCells(row.reflections, row.scorecard)}
                  <td>
                    <div class="row-actions">
                      <button class="small" onclick={() => openExternalPreview(row.ref)}>Preview</button>
                      {#if canVoteExternal(row)}
                        <button class="small" onclick={() => voteExternal(row.ref, "good")}>Good</button>
                        <button class="small" onclick={() => voteExternal(row.ref, "bad")}>Bad</button>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/if}
  </div>
</div>

<div class="panel">
  <div class="panel__head">
    <h3>Lessons waiting for delivery</h3>
    <span class="chip"><strong>{lessonTotal}</strong> queued</span>
  </div>
  <div class="panel__body lessons-card__body">
    {#if lessonTotal === 0}
      <div class="empty">
        <strong>Nothing waiting.</strong>
        A lesson is queued here when a pattern has advice for you, and it clears once your next session picks it up.
      </div>
    {:else if lessons.length === 0}
      <p class="muted">No lesson fits the console's reply limit; {plural(lessonTotal, "lesson")} queued. <code>sil lessons --world {lessonWorld}</code> lists them all.</p>
    {:else}
      {@render omittedNotice()}
      <div class="field lessons-search">
        <label for="lesson-search">Search lessons</label>
        <input id="lesson-search" type="search" placeholder="Pattern or lesson text" bind:value={lessonQuery} />
      </div>
      {#if lessonGroups.length === 0}
        <p class="muted">No lesson matches "{lessonQuery.trim()}".</p>
      {:else}
        <ul class="list">
          {#each visibleLessonGroups as group (group.pattern)}
            <li>
              <div class="row__title">
                <span class="mono">{group.pattern}</span>
                <span class="muted">· {plural(group.items.length, "lesson")}</span>
              </div>
              <p class="lesson-text lesson-text--clamped">{group.items[0]!.text}</p>
            </li>
          {/each}
        </ul>
        {#if lessonGroups.length > visibleLessonGroups.length}
          <div class="actions lessons-actions">
            <button onclick={() => (allLessonsOpen = true)}>Show all {lessonGroups.length}</button>
          </div>
        {/if}
      {/if}
    {/if}
  </div>
</div>

<div class="panel">
  <div class="panel__head">
    <h3>Operator requests</h3>
    <button class="small" onclick={loadRequests}>Refresh status</button>
  </div>
  <div class="panel__body">
    {#if requestError}
      <div class="notice error">Could not load operator requests: {requestError}</div>
    {:else if visibleOperatorRequests.length === 0}
      <p class="muted">No operator requests yet.</p>
    {:else}
      <ul class="list" aria-label="Operator requests">
        {#each visibleOperatorRequests as request (request.id)}
          <li>
            <div class="row__title">
              <span class="mono grow">{request.pattern}</span>
              <span class="chip {requestStateTone(request.state)}">{requestStateLabel(request.state)}</span>
            </div>
            <div class="meta">
              <span>{request.kind === "refine" ? "Refinement" : "Retirement"}</span>
              <span>{new Date(request.updated_at).toLocaleString()}</span>
              {#if request.result?.disposition === "staged"}
                <a href="#/review" onclick={() => (appState.openReviewPattern = request.result!.pattern)}>Open staged proposal</a>
              {:else if request.result?.disposition === "merged"}
                <span>Already merged: <code>{request.result.commit.slice(0, 12)}</code></span>
              {/if}
              {#if request.error}<span class="notice error">{request.error}</span>{/if}
              {#if request.state === "queued"}
                <button class="small" onclick={() => cancelOperatorAction(request)}>Cancel request</button>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<CuratedLessons />

{#snippet omittedNotice()}
  {#if lessonsOmitted > 0}
    <p class="muted">Showing the newest {lessons.length}. {plural(lessonsOmitted, "older lesson")} left out to fit the console's reply limit; <code>sil lessons --world {lessonWorld}</code> lists them all.</p>
  {/if}
{/snippet}

<Drawer bind:open={allLessonsOpen} title="Lessons waiting for delivery">
  {@render omittedNotice()}
  <div class="field lessons-search">
    <label for="all-lesson-search">Search lessons</label>
    <input id="all-lesson-search" type="search" placeholder="Pattern or lesson text" bind:value={lessonQuery} />
  </div>
  {#if lessonGroups.length === 0}
    <p class="muted">No lesson matches "{lessonQuery.trim()}".</p>
  {:else}
    <ul class="list">
      {#each lessonGroups as group (group.pattern)}
        <li>
          <div class="row__title">
            <span class="mono">{group.pattern}</span>
            <span class="muted">· {plural(group.items.length, "lesson")}</span>
          </div>
          {#each group.items as lesson}
            <p class="lesson-text">{lesson.text}</p>
          {/each}
        </li>
      {/each}
    </ul>
  {/if}
</Drawer>

<Drawer bind:open={previewOpen} title="Preview">
  {#if previewLoading}
    <p class="muted">Loading the live artifact.</p>
  {:else if previewError}
    <div class="notice error">Could not load the preview: {previewError}</div>
  {:else if previewData}
    <div class="preview-meta">
      <span class="chip">{previewData.artifact_type}</span>
      <span class="badge mono">{previewData.path}</span>
      <span class={previewData.live ? "chip ok" : "chip warn"}>{previewData.live ? "live" : "not active"}</span>
    </div>
    {#if !previewData.matches_default_branch}
      <div class="notice warn">
        Uncommitted local changes: this is what is served right now, but it was never accepted in review.
      </div>
    {/if}
    <pre class="file">{previewData.body}</pre>
  {/if}
</Drawer>

<Drawer bind:open={externalPreviewOpen} title="Preview">
  {#if externalPreviewLoading}
    <p class="muted">Loading the file.</p>
  {:else if externalPreviewError}
    <div class="notice error">Could not load the preview: {externalPreviewError}</div>
  {:else if externalPreviewData}
    <div class="preview-meta">
      <span class="chip">{externalPreviewData.ref}</span>
      <span class="badge mono">{externalPreviewData.path}</span>
      {#if externalPreviewData.truncated}
        <span class="chip warn">cut at 256 KB</span>
      {/if}
    </div>
    <pre class="file">{externalPreviewData.body}</pre>
  {/if}
</Drawer>

<Drawer bind:open={refineOpen} title="Queue refinement">
  {#if refineRow}
    <p class="muted">
      Queue a version-bound request for <strong class="mono">{refineRow.pattern}</strong>. The worker stages a proposal; it does not change the live artifact. Review the result before accepting it.
    </p>
    <div class="field">
      <label for="refine-instruction">Instruction, optional</label>
      <textarea
        id="refine-instruction"
        maxlength={MAX_REFINE_INSTRUCTION}
        placeholder="Describe what should change. Leave blank to let the drafter redraft on its own judgment."
        bind:value={refineInstruction}
        disabled={requestBusy.has(refineRow.pattern)}
      ></textarea>
      <span class="hint">{refineInstruction.length} / {MAX_REFINE_INSTRUCTION}</span>
    </div>
    <div class="toolbar">
      {#if requestBusy.has(refineRow.pattern)}
        <span class="muted">Saving request...</span>
      {:else}
        <button onclick={cancelRefine}>Cancel</button>
        <button class="primary" onclick={submitRefine}>Queue request</button>
      {/if}
    </div>
  {/if}
</Drawer>

<Drawer bind:open={verifyOpen} title="Verify">
  {#if verifyLoading}
    <p class="muted">Running the offline checks and the router probe.</p>
  {:else if verifyError}
    <div class="notice error">Could not verify: {verifyError}</div>
  {:else if verifyData}
    <ul class="check-list">
      <li>
        <span class={verifyData.offline.exists ? "chip ok" : "chip err"}>{verifyData.offline.exists ? "pass" : "fail"}</span>
        <span>Artifact exists</span>
      </li>
      <li>
        <span class={verifyData.offline.live.live ? "chip ok" : "chip err"}>{verifyData.offline.live.live ? "pass" : "fail"}</span>
        <span>Live: {verifyData.offline.live.detail}</span>
      </li>
      <li>
        <span class={verifyData.offline.lint.length === 0 ? "chip ok" : "chip err"}>{verifyData.offline.lint.length === 0 ? "pass" : "fail"}</span>
        <span>Lint: {verifyData.offline.lint.length === 0 ? "clean" : verifyData.offline.lint.join("; ")}</span>
      </li>
      {#if verifyData.offline.gate}
        <li>
          <span class={verifyData.offline.gate.fires ? "chip ok" : "chip err"}>{verifyData.offline.gate.fires ? "pass" : "fail"}</span>
          <span>Gate: {verifyData.offline.gate.verdict}</span>
        </li>
      {/if}
    </ul>
    <div class="panel__head">
      <h3>Router verdict</h3>
    </div>
    {#if "error" in verifyData.type_check}
      <div class="notice error">Type check failed: {verifyData.type_check.error}</div>
    {:else if "skipped" in verifyData.type_check}
      <p class="muted">Skipped: {verifyData.type_check.skipped}</p>
    {:else}
      <p>
        Currently <strong>{verifyData.type_check.current_type}</strong>; the router would pick
        <strong>{verifyData.type_check.router_type}</strong>.
      </p>
      <p class="muted">{verifyData.type_check.reason}</p>
      {#if verifyUpgradeType}
        <div class="toolbar">
          <button class="primary" onclick={rehomeFromVerify}>Rehome to {verifyUpgradeType}</button>
        </div>
      {/if}
    {/if}
  {/if}
</Drawer>

<div class="panel">
  <div class="panel__head">
    <h3>Record your own verdict</h3>
    <span class="spacer"></span>
    <span class="muted">Counts towards the scorecard for {appState.world}</span>
  </div>
  <div class="panel__body">
    <div class="field">
      <label for="feedback-ref">Artifact reference</label>
      <input id="feedback-ref" bind:value={refInput} />
      <span class="hint">for example skill:verify-callsites</span>
    </div>
    <div class="field verdict">
      <label for="feedback-vote">Verdict</label>
      <select id="feedback-vote" bind:value={vote}>
        <option value="good">Good, it helped</option>
        <option value="bad">Bad, it misfired</option>
      </select>
    </div>
    <div class="field">
      <label for="feedback-note">Note, optional</label>
      <input id="feedback-note" bind:value={noteInput} />
      <span class="hint">What happened, in one line. Stored with the vote.</span>
    </div>
    <div class="toolbar">
      <button class="primary" onclick={recordFeedback}>Record feedback</button>
    </div>
  </div>
</div>

<style>
  .verdict {
    max-width: 16rem;
  }

  .row-actions {
    display: flex;
    flex-wrap: nowrap;
    white-space: nowrap;
    gap: 0.4rem;
  }

  .preview-meta {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }

  .file {
    max-height: 26rem;
    margin: 0;
    overflow: auto;
    padding: 0.75rem 0.85rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    line-height: 1.55;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .check-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
  }

  .check-list li {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
</style>
