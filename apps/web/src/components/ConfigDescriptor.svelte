<script lang="ts">
  import {
    FIELD_DOCS,
    SECTIONS,
    codeRuns,
    docFor,
    normalizePath,
    offsetOfPath,
    pathAtOffset,
    sameValue,
    sectionOf,
    shortPath,
    valueAt,
    type FieldDoc,
  } from "../lib/config-docs.ts";

  interface Props {
    /** The editor's JSON text. */
    text: string;
    /** Caret offset in `text`. */
    cursor: number;
    /** Move the editor caret to this offset. */
    onjump: (offset: number) => void;
  }

  let { text, cursor, onjump }: Props = $props();

  let filter = $state("");
  // A field picked from the index stays shown even where the editor lacks it.
  let pinned = $state<string | null>(null);
  let lastCursor = -1;

  const parsed = $derived.by((): { ok: true; value: unknown } | { ok: false } => {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      return { ok: false };
    }
  });

  const cursorPath = $derived(pathAtOffset(text, cursor));

  $effect(() => {
    // Moving the caret hands focus back to the editor.
    if (cursor !== lastCursor) {
      lastCursor = cursor;
      pinned = null;
    }
  });

  const focusPath = $derived(pinned ?? cursorPath);
  const focus = $derived(docFor(focusPath));
  // Keys the schema does not know are dropped on save, so call them out.
  const unknownKey = $derived(pinned === null && cursorPath !== "" && !focus.exact);

  function current(doc: FieldDoc, concrete: string): { shown: boolean; value: unknown; changed: boolean } {
    if (!parsed.ok) return { shown: false, value: undefined, changed: false };
    const path = normalizePath(concrete) === doc.path ? concrete : concreteFor(doc.path);
    if (path === null) return { shown: false, value: undefined, changed: false };
    const value = valueAt(parsed.value, path);
    const changed = "defaultValue" in doc && value !== undefined && !sameValue(value, doc.defaultValue);
    return { shown: value !== undefined, value, changed };
  }

  /** A concrete path for a doc path, inside the world the caret is in. */
  function concreteFor(path: string): string | null {
    if (!path.includes("[]")) return path;
    const world = cursorPath.match(/^worlds\[(\d+)\]/)?.[1] ?? "0";
    return path.replace("worlds[]", `worlds[${world}]`);
  }

  function show(v: unknown): string {
    if (v === undefined) return "not set";
    const s = JSON.stringify(v);
    return s.length > 80 ? `${s.slice(0, 77)}...` : s;
  }

  function pick(path: string) {
    pinned = path;
    const off = offsetOfPath(text, path, cursorPath);
    if (off !== null) onjump(off);
  }

  const groups = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    return SECTIONS.map((s) => ({
      ...s,
      fields: FIELD_DOCS.filter(
        (d) => sectionOf(d.path) === s.key && (!q || d.path.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q)),
      ),
    })).filter((g) => g.fields.length > 0);
  });

  const focusValue = $derived(focus.doc ? current(focus.doc, focusPath) : null);
</script>

{#snippet prose(s: string)}{#each codeRuns(s) as run, i (i)}{#if run.code}<code>{run.text}</code>{:else}{run.text}{/if}{/each}{/snippet}

<div class="descriptor">
  <section class="focus" aria-live="polite">
    {#if unknownKey}
      <p class="crumb mono">{cursorPath}</p>
      <div class="notice warn">
        <strong>Not a config.yaml field.</strong>
        The schema does not know this key, so saving drops it without an error. Check the spelling against the list below.
      </div>
      {#if focus.doc}
        <p class="muted">Inside <button class="link mono" onclick={() => pick(focus.doc!.path)}>{focus.doc.path}</button>: {focus.doc.summary}</p>
      {/if}
    {:else if focus.doc}
      {@const doc = focus.doc}
      <p class="crumb mono">{focusPath || doc.path}</p>
      <h4>{@render prose(doc.summary)}</h4>
      <p>{@render prose(doc.detail)}</p>
      <dl>
        <dt>Type</dt>
        <dd class="mono">{doc.type}</dd>
        {#if "defaultValue" in doc}
          <dt>Default</dt>
          <dd class="mono">{show(doc.defaultValue)}</dd>
        {/if}
        {#if focusValue?.shown}
          <dt>Now</dt>
          <dd class="mono">
            {show(focusValue.value)}
            {#if focusValue.changed}<span class="chip changed">changed</span>{/if}
          </dd>
        {/if}
        {#if doc.readBy}
          <dt>Read by</dt>
          <dd>{doc.readBy}</dd>
        {/if}
      </dl>
      {#if doc.caution}
        <div class="notice warn">{@render prose(doc.caution)}</div>
      {/if}
    {:else}
      <h4>Put the caret on a field</h4>
      <p class="muted">Click any key or value in the editor, or pick a field below, to see what it controls, its default and what reads it.</p>
    {/if}
    {#if !parsed.ok}
      <p class="hint">The JSON does not parse right now, so current values are hidden. Field lookup still works.</p>
    {/if}
  </section>

  <section class="index">
    <input type="search" placeholder="Filter fields" aria-label="Filter config fields" bind:value={filter} />
    {#each groups as group (group.key)}
      <details open={filter.trim() !== "" || sectionOf(normalizePath(focusPath)) === group.key}>
        <summary><strong>{group.title}</strong> <span class="muted">{@render prose(group.blurb)}</span></summary>
        <ul>
          {#each group.fields as doc (doc.path)}
            {@const now = current(doc, focusPath)}
            <li>
              <button class="row" class:active={focus.doc?.path === doc.path} onclick={() => pick(doc.path)}>
                <span class="mono">{shortPath(doc.path)}</span>
                {#if now.changed}<span class="chip changed">changed</span>{/if}
                <span class="muted">{@render prose(doc.summary)}</span>
              </button>
            </li>
          {/each}
        </ul>
      </details>
    {/each}
  </section>
</div>

<style>
  .descriptor {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-height: 0;
  }

  .focus {
    padding: 0.85rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--surface);
  }

  .focus h4 {
    margin: 0.2rem 0 0.4rem;
    font-size: var(--fs-md);
  }

  .focus p {
    margin: 0 0 0.6rem;
    color: var(--fg-soft);
    line-height: 1.5;
  }

  .crumb {
    font-size: var(--fs-xs);
    color: var(--accent) !important;
    margin-bottom: 0.25rem !important;
    word-break: break-all;
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.3rem 0.8rem;
    margin: 0 0 0.6rem;
    font-size: var(--fs-sm);
  }

  dt {
    color: var(--muted);
  }

  dd {
    margin: 0;
    word-break: break-word;
  }

  .chip.changed {
    margin-left: 0.4rem;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: var(--fs-xs);
  }

  .notice.warn {
    padding: 0.5rem 0.7rem;
    border-radius: var(--r-sm);
    background: var(--warn-soft);
    color: var(--fg);
    font-size: var(--fs-sm);
    margin-bottom: 0.6rem;
  }

  .index input {
    width: 100%;
    margin-bottom: 0.5rem;
  }

  .index {
    overflow: auto;
    max-height: 28rem;
  }

  details {
    border-top: 1px solid var(--border);
    padding: 0.4rem 0;
  }

  summary {
    cursor: pointer;
    font-size: var(--fs-sm);
  }

  summary .muted {
    margin-left: 0.3rem;
  }

  ul {
    list-style: none;
    margin: 0.3rem 0 0;
    padding: 0;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: flex-start;
    gap: 0.2rem 0.5rem;
    width: 100%;
    height: auto;
    padding: 0.3rem 0.5rem;
    border: 0;
    border-radius: var(--r-sm);
    background: transparent;
    text-align: left;
    font-size: var(--fs-sm);
    cursor: pointer;
  }

  .row:hover {
    background: var(--hover);
  }

  .row.active {
    background: var(--accent-soft);
  }

  .row .muted {
    flex-basis: 100%;
    font-size: var(--fs-xs);
  }

  .link {
    border: 0;
    background: none;
    padding: 0;
    height: auto;
    color: var(--accent);
    cursor: pointer;
    text-decoration: underline;
  }
</style>
