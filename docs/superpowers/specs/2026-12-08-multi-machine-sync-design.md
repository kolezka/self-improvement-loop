# Multi-machine sync through the target repo

Date: 2026-12-08. Status: approved by the operator in session, revised after
an independent design review (GPT Astra) whose findings were checked in code.

## Intent

The operator runs SIL on several of their own machines. Today each machine
learns alone: reflections, usage, nudge fires and votes stay in its local
store, and the target repo only receives accepted artifacts, with no pull.
The goal is that the machines work as one loop: the promotion threshold and
the scorecards count evidence from every machine, and an artifact accepted on
one machine reaches the others without a manual `git pull`.

## Goals

- Every machine pulls the target's default branch and reconciles skill and
  agent links.
- Reflections and feedback events from every machine count toward the
  curriculum and the scorecards on the curator machine.
- One repo per world: the existing `target`.

## Non-goals

- Syncing the queue, sessions, transcripts, the inbox, aliases or
  `loop-state.sqlite` itself.
- More than one curator per world at a time, and a curator handoff that
  transfers pending proposals (a later change; see Curator).
- Any network call from a hook.

## Anti-goals

- A data commit on the default branch. Accept's publish check
  (`checkedRemoteBase`, `packages/review/src/remote.ts`) requires
  `origin/<default>` to be an ancestor of the accepted commit.
- A merge conflict in normal operation. Each machine writes only its own
  directory.
- Foreign evidence in the local operational store. Recovery checks (critic,
  worker reflect runs), retention trims and quarantine read that store; peer
  rows there would satisfy local recovery, evict local rows and break strict
  reads of unrelated worlds.
- Double counting or loss of a record across a crash, a retry or a re-read.

## Decisions taken with the operator

- Approach B, one repo. Considered: A, a separate data repo (more setup, same
  mechanics); C, a synced filesystem for the whole data dir (SQLite in WAL on a
  synced disk corrupts). The operator chose B.
- Data lives on an orphan branch `sil-data` of the target repo, because of the
  first anti-goal. Proposed by Claude, not objected to.
- Pushes are batched on an interval, not one per commit.
- No secret scanning or redaction before push. All machines and the repo
  belong to the operator; reflections quoting session transcripts reach the
  private remote as written. This is a recorded exception to design rule 4
  ("nothing reaches a shared remote without a human") for `sil-data` only.
  The default branch keeps the human gate.
- The revisions from the design review below were approved by the operator.

## Design

### Config (per world)

```yaml
sync:
  enabled: false              # opt-in per world
  machine_id: null            # required when enabled; slug, stable per machine
  push_interval_minutes: 30
  curator: false              # true on exactly one machine: stages, accepts, rejects
```

Validation, loud on failure:

- `machine_id` is a slug and required when enabled.
- The target has an `origin` remote.
- `curator: true` requires `remote: push` or `pr`, and forces
  `promotion.auto_merge` off for that world. An unpublished local commit on
  the default branch is what breaks every later publish.
- Two enabled worlds may not share one target repo.

`sil sync enable --world <w> [--curator]` fills `machine_id` from the
hostname slug and runs the bootstrap below.

### Bootstrap

- First machine: the existing target (built-in `learned/` or external) gets
  an `origin` and pushes its default branch. The default branch name is read
  from `origin`'s HEAD, never guessed.
- Every later machine clones the repo into the target path. Enabling sync on
  a target whose history is unrelated to `origin`'s default branch is refused
  with a message to clone instead.
- `sil-data` is created on first export only if `origin` has none
  (`git ls-remote`). A machine that loses the race to create it fetches the
  winner's branch and re-commits its own batches on top. Its own directory is
  disjoint, so this is always clean.
- A `machines/<id>/MACHINE.json` already claimed by a different machine key
  refuses enable, export and push until the operator changes `machine_id`.
  The key is random, made once per machine and kept in the state dir
  (`machine-key`), never in `config.yaml`. The hostname in the claim is only
  informational and follows a renamed host. A claim from before keys is
  adopted when its hostname matches.

### Repo layout

- Default branch: unchanged (artifacts, `RULES.md`, ledger).
- `sil-data`:
  - `machines/<id>/MACHINE.json`: id, machine key, hostname, created time.
  - `machines/<id>/reflections/<reflection-id>.md`: a byte copy.
  - `machines/<id>/events/<stream>/<seq>.jsonl`: immutable batches.
    `<seq>` is a zero-padded counter per machine and stream. Each line carries
    the record as stored plus `_src: { machine, row }`, where `row` is the
    local store's row id.

Synced streams: `usage_events`, `nudge_fires`, `critic`, `human`,
`reflect_runs`, `openclaw_rule_deliveries`. Only rows whose `world` equals the
synced world are exported; rows without a `world` are not exported and are
counted in `sil sync status`.

The branch is checked out in a second worktree of the target at
`<dataDir>/worlds/<world>/sync/`, never in the operator's main checkout.

### Export (every machine, every worker pass)

1. Read the highest exported local row id per stream from the newest
   committed batch in `machines/<self>/events/<stream>/` (the repo is the
   progress record, so a crash between write and commit just rewrites the
   same uncommitted batch).
2. Write rows past it as a new batch, copy reflections not yet present, commit
   on `sil-data`.
3. Rows not yet exported are protected from retention trim (the trim floor is
   the exported row id for synced streams).

### Push and fetch (interval)

When `push_interval_minutes` has elapsed: fetch `origin/sil-data`, merge it
(disjoint directories), push. A rejected push refetches and retries once, then
records the error. Fetch also runs on the curator at the start of each
curriculum tick.

### Pull of the default branch

Runs under the worker lock, the same lock accept and reject take, acquired
once per pass: fetch, then `merge --ff-only` only when the target is on the
default branch with a clean tree. Divergence, a dirty tree or another branch
checked out changes nothing and records the reason. A scratch worktree or a
staging branch alone is not a reason to refuse.

After a pull, links are reconciled from the old and new ledger: live skills
and agents are linked, and links of patterns that became retired, rehomed or
missing are removed only when they point at this world's target. Per-item
refusals are reported.

### Evidence on the curator

Foreign evidence never enters the local store. The curator reads one combined
evidence set, used by both the curriculum planner and the scorecards:

- Reflections: local ones plus `sync/machines/<other>/reflections/`. Each
  reflection's identity is `(machine, id)`; local ones use the own
  `machine_id`. Review lookup, the summary cache and source lists key on that
  pair.
- Events: local rows from the store plus lines from other machines' batches,
  deduplicated on `_src`. Session ids are qualified by machine before any
  session-level dedup or rate math.
- Scorecards take pattern hits from the same combined reflection set that
  feeds the denominator (`reflect_runs`), so remote sessions count on both
  sides of the rate.
- Rejection watermarks compare against the combined evidence set, so a
  proposal earned by remote evidence does not instantly clear its local
  rejection.

Malformed remote lines are quarantined per machine and per world in a
sync-owned record, never in the global store quarantine, and counted in
`sil sync status`. Strict readers fail on them for that world only.

Recovery paths (critic crash recovery, worker reflect-run recovery) keep
reading local data only.

### Curator

Every staging and decision path checks the curator role for synced worlds:
the worker's scheduled curriculum, `sil curriculum` apply, queued refine,
rehome and retire requests, `sil review accept` and `reject`, and the
matching console and ops handlers. A non-curator refuses with a message naming
the curator's `machine_id` (read from `sil-data`).

Reject publishes its watermark commit through the same `publish` path as
accept.

Accept and reject pull the default branch (rules above) before building the
review snapshot. If the base moves between preview and accept, accept refuses
as today (the digest includes `base_sha`) and the operator reviews again; the
token is never regenerated on their behalf.

Switching `curator` on while the old curator still has pending proposal
branches is refused. Moving pending proposals between machines is out of
scope.

### Commands

- `sil sync status [--world]`: per machine last export, push, fetch, pull,
  exported and imported counts, quarantined lines, rows without a world, last
  error.
- `sil sync now [--world]`: export, push, fetch and pull immediately, under
  the worker lock.
- `sil sync enable|disable --world <w> [--curator]`.

## Constraints

- Hooks stay network free and under budget (rule 1).
- Worlds stay separate (rule 6): every export and read filters by world
  first.
- Fail loud (rule 7): every sync failure is recorded per world and shown in
  `sil status`, `sil sync status` and the console. A sync failure never stops
  reflection or curriculum on the data already present, and is never reported
  as success.
- Tests use tmp dirs and a local bare repo as `origin`; no network.

## Risks

- Repo growth: about 9 MB of reflections today plus events. Trim is out of
  scope.
- Clock skew between machines affects time-windowed scorecards; records keep
  their own timestamps.
- Changing `machine_id` on a machine orphans its old directory; documented,
  not handled.
- Aliases stay local to the curator; a new curator starts without them.

## Left to the builder

- Where the sync state (push and fetch times, errors, per-machine quarantine)
  is stored.
- Exact git plumbing for the data worktree and the orphan bootstrap.
- How the combined evidence reader is threaded into `@sil/curriculum` and
  `@sil/feedback` (the existing `extraDirs` parameter covers reflection
  reading, not identity).
- Console placement of the sync status.
