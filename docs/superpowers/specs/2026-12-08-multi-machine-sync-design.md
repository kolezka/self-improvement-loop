# Multi-machine sync through the target repo

Date: 2026-12-08. Status: approved by the operator in session.

## Intent

The operator runs SIL on several of their own machines. Today each machine
learns alone: reflections, usage, nudge fires and votes stay in its local
store, and the target repo only receives accepted artifacts, with no pull.
The goal is that the machines work as one loop: the promotion threshold and
the scorecards count evidence from every machine, and an artifact accepted on
one machine reaches the others without a manual `git pull`.

## Goals

- Every machine pulls accepted artifacts from the target's default branch and
  relinks skills.
- Reflections and feedback events (usage, nudge fires, critic and human votes,
  reflect runs) from every machine are visible to the curriculum and the
  scorecards on the curator machine.
- One repo per world: the existing `target`.

## Non-goals

- Syncing the queue, sessions, transcripts, the inbox or `loop-state.sqlite`
  itself.
- More than one curator per world at a time.
- Any network call from a hook.

## Anti-goals

- A data commit that lands on the default branch. Accept's publish check
  (`checkedRemoteBase`, `packages/review/src/remote.ts`) requires
  `origin/<default>` to be an ancestor of the accepted commit; unreviewed data
  commits there would make every publish refuse.
- A merge conflict in normal operation. Each machine writes only its own
  directory.
- Double counting: a record imported from another machine must never be
  exported again, and a re-import must not duplicate rows.

## Decisions taken with the operator

- Approach B, one repo. Considered: A, a separate data repo (more setup, same
  mechanics); C, a synced filesystem for the whole data dir (SQLite in WAL on a
  synced disk corrupts). The operator chose B.
- Data lives on a separate branch of the target repo, `sil-data`, not under
  `data/` on the default branch, because of the anti-goal above. Proposed by
  Claude, not objected to.
- Pushes are batched on an interval, not one per commit.
- No secret scanning or redaction before push. All machines and the repo
  belong to the operator; reflections quoting session transcripts reach the
  private remote as written. This is a recorded exception to design rule 4
  ("nothing reaches a shared remote without a human") for `sil-data` only.
  Artifacts on the default branch keep the human gate.

## Design

### Config (per world)

```yaml
sync:
  enabled: false              # opt-in per world
  machine_id: null            # required when enabled; slug, stable per machine
  push_interval_minutes: 30
  curator: false              # true on exactly one machine: runs curriculum and accept
```

`sil init` and a new `sil sync enable --world <w> [--curator]` fill
`machine_id` from the hostname slug. Enabling sync on a world with
`target: null` is allowed: the built-in `learned/` repo is a git repo and only
needs an `origin`. Enabled without an `origin` remote is a loud config error.

### Repo layout

- Default branch: unchanged (artifacts, `RULES.md`, ledger).
- `sil-data` (orphan branch):
  - `machines/<machine_id>/reflections/<id>.md`, a copy of each reflection.
  - `machines/<machine_id>/events/<stream>.jsonl`, append-only, one record per
    line, for `usage_events`, `nudge_fires`, `critic`, `human`, `reflect_runs`.
  - `machines/<machine_id>/MACHINE.json`: id, hostname, last export time.

The branch is checked out in a second worktree of the target at
`<dataDir>/worlds/<world>/sync/`, never in the operator's main checkout.

### Worker pass (sync step, before curriculum)

1. Export: copy new local reflections of the world and append new local
   stream records into `machines/<self>/`, commit on `sil-data`. Only records
   that originated on this machine are exported.
2. If `push_interval_minutes` has elapsed since the last push: fetch
   `origin/sil-data`, merge it (disjoint directories, so a clean merge), push.
   A rejected push retries once after a fresh fetch, then records the error.
3. Import: for every other machine directory, read event lines past the
   per-machine, per-stream watermark and insert them into the local store
   tagged with that machine id.
4. Pull the default branch: `fetch`, then `merge --ff-only` only when the
   target is on the default branch with a clean tree. Then relink skills
   (`relinkWorld`). Divergence, a dirty tree or another branch checked out:
   change nothing, record the reason.

Every failure is recorded per world and shown in `sil status`, `sil sync
status` and the console. A sync failure never stops reflection or curriculum
on local data, and is never reported as success.

### Readers

- Reflections: curriculum reads other machines' reflections through the
  existing `extraDirs` parameter of `listReflections` and friends
  (`packages/curriculum/src/plan.ts`), pointing at
  `sync/machines/<other>/reflections`. Own reflections are read from the
  normal dir only, so they are not counted twice.
- Events: imported rows live in the same store and are read by the existing
  `readRecords`, so `@sil/feedback` scorecards need no change. The store must
  keep the origin machine per row so export skips imported rows.

### Curator

Curriculum staging and accept run only where `sync.curator: true` for that
world (or where sync is disabled, unchanged behaviour). On a non-curator
machine the worker skips curriculum and `sil review accept` refuses with a
message naming the curator. Accept on the curator pulls the default branch
first (same rules as step 4) so it publishes onto the current remote head.

### Commands

- `sil sync status [--world]`: per machine last export, last push, last
  pull, imported counts, last error.
- `sil sync now [--world]`: run export, push, import and pull immediately,
  ignoring the interval.
- `sil sync enable|disable --world <w> [--curator]`.

## Constraints

- Hooks stay network free and under budget (rule 1).
- Worlds stay separate (rule 6): export filters by world before anything
  else. A stream without a world field on its records (`nudge_fires`) exports
  only records whose artifact ref belongs to this world.
- Fail loud (rule 7): no silent skip of a corrupt remote line; it is
  quarantined with the machine id and counted in `sil sync status`.
- Tests that spawn git or the CLI use tmp dirs and a local bare repo as
  `origin`; no network.

## Risks

- Repo growth: about 9 MB of reflections today plus events. Acceptable; trim
  is out of scope.
- Clock skew between machines affects time-windowed scorecards; records keep
  their own timestamps.
- Changing `machine_id` on a machine orphans its old directory; documented,
  not handled.

## Left to the builder

- Schema change for the origin machine column (or a separate table), with a
  migration in `@sil/statedb`.
- Watermark storage for import and export.
- Exact git plumbing for the data worktree.
- Console placement of the sync status.
