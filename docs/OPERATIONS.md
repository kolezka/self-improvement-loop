# Operations

## The daily loop

1. Sessions run normally. Hooks record queue entries and usage events, in the
   background, without ever calling a model.
2. The worker (on its schedule, or kicked by a hook when there is queued work)
   reflects on ended or idle sessions and writes reflection documents.
3. Every hour (default `worker.curriculum_interval_minutes`) the worker runs
   curriculum: it clusters reflections by pattern, routes and drafts artifacts for
   patterns past threshold, and stages a branch. Nothing merges by itself.
4. You review staged branches (`sil review list`, `sil review show <pattern>`, or
   the web UI) and accept, reject, rehome or retire each one.
5. You rate artifacts as they turn out to help or misfire (`/feedback` or
   `sil feedback add`). The next curriculum pass reads that back in.

### Unreviewed inbox lessons (`lessons.delivery`)

Next to the reflection, the critic writes its own one-line `lesson_short` to the
world's inbox when its confidence is at least 0.5. Hooks serve those lessons to
later sessions in the same world: up to 3 at SessionStart and up to 2 that arrived
since session start at UserPromptSubmit. This path skips staged review and
`promotion.auto_merge`: no human sees the text before a session does. Each line is
marked as such and points at the reflection holding the evidence:

```
Lesson (unreviewed, <pattern>, reflection <reflection id>): <text>
```

The line is collapsed to one line, the text is capped at 300 characters and the
pattern and id at 80 each, so a lesson cannot grow into a block of instructions.
Read the reflection (`sil reflections`) before acting on one.

Set this per world in `config.yaml` to stop the delivery:

```yaml
worlds:
  - name: default
    lessons:
      delivery: off      # inject (default) | off
```

`inject` keeps the behavior described above. `off` leaves lessons in the inbox
(`sil lessons` still lists them, and they are not counted as delivered) and the
hooks inject none. Any other value is a config error. The hooks read the setting
from the hook snapshot. After editing the file by hand, run `sil hook-snapshot`
(or `sil init`) to rewrite it; the next worker pass also rewrites it. A snapshot written before
this option existed reads as `inject`. The default stays `inject` so an upgrade
does not silently change what sessions receive; worlds that need every injected
instruction to pass a human should set `off`.

## Reviewing, rejecting, rehoming, retiring, rating

```
sil review list --world default
sil review show verify-callsites --world default --diff
sil review accept verify-callsites --world default --reviewed-state <hash from show>
sil review reject some-pattern --world default
sil review rehome some-pattern --type rule --world default
sil review retire old-pattern --world default --yes
sil review delete old-pattern --world default --yes
sil feedback add skill:verify-callsites good --note "caught a real bug"
```

`rehome` and `retire` only stage a branch. The artifact keeps serving until you
accept that branch, so a retirement is two steps: `sil review retire <pattern>
--yes`, then `sil review accept <pattern> --reviewed-state <hash>`.

While a retirement waits on its branch, the worker leaves that pattern alone and
reports it as gated out. Accepting the retirement deletes the artifact, reaps its
symlink in `~/.claude`, records the row as `retired` and stamps a watermark, so
the pattern needs `promotion.threshold` new reflections before it is proposed
again. `sil review rehome <pattern> --type none --yes` is a retirement as well:
nothing serves the pattern after it, so it asks for `--yes` exactly like
`retire` (the `router.rehome` op wants `confirm: true` for the same reason).

`sil review delete <pattern> --world <w> --yes` (op `router.delete`, which wants
`confirm: true`) takes a pattern out of every listing. It works on a retired or
rejected row, an inline row, and a staged proposal that was never accepted,
whose branch it deletes. It commits straight to the default branch, like
`reject`, and pushes nothing. It refuses a live loop artifact: retire that and
accept the retirement first. The row stays in the ledger as a `deleted`
tombstone with the watermark raised to the current reflection count, so the
loop does not stage the pattern again until `promotion.threshold` new
reflections arrive. `retire`, `rehome` and Verify refuse a tombstone.

`accept` always needs `--reviewed-state`: paste the hash `sil review show` prints.
This binds the accept to exactly what you looked at; if the branch changed
underneath you, accept fails and asks you to reload.

### Offline harness evaluation (P5)

Use this pilot for a suspected omission of an existing test, not to install a gate.
`sil harness` reads local files, prints JSON and never starts a trial, calls a
model, changes a hook or approves a proposal. Software Factory runs the workflow.
See the [decision rules](superpowers/specs/2026-12-16-harness-evaluation-design.md).

1. An independent curator freezes each scenario bundle (input, expected behavior,
   repository revision and evaluation criteria). Keep hidden cases and the manifest
   outside the executor's workspace. Use opaque local evidence references. Do not
   put private incident data, logs or credentials in this repository.
2. Run `sil harness qualify manifest.json`. Keep the returned SHA-256 digest of
   the exact UTF-8 bytes separately under review. Do not recompute the expected
   digest from a later copy. A `required-verifier` diagnosis is a candidate for
   evaluation, not a deployment decision. A test passing on the broken revision
   needs a `regression-case`. Investigate `unknown` before collecting results.
3. Get human approval of the budget before any runs. Keep existing QA and final
   QA for A, B and C. B adds a reminder naming the test. C adds to B a required
   pass for that test on the final SHA. Freeze the same model, tools and limits
   for all arms. Give an independent assessor only the anonymized final revision
   and criteria. Join the verdict to the trial after assessment. Do not discard
   failed runs or silently replace interrupted ones.
4. Check nine attempts for one incident (all scenarios and arms, repetition 1):
   `sil harness score manifest.json smoke.json --digest <sha256> --smoke <id>`.
   Smoke checks qualification only for the selected incident. The digest still covers the full manifest. Use `sil harness score manifest.json results.json
   --digest <sha256>` for the 81-row comparison. Only reuse smoke rows under the
   exact same frozen protocol without leakage. Keep all source rows for review.
5. Exit 1 means invalid input. Exit 0 means the report was computed, not that an
   intervention won. Inspect `decision`, `reason`, `counts`, `failures` and `cost`.
   `A` keeps the baseline, `B` suggests the reminder and `C` suggests enforcement.
   Neither `smoke-only` nor `inconclusive` recommends a change. For comparable
   outcomes B must cost less in at least one total without increasing another.
   Have another model family review the inputs and results. A human decides.

The manifest is one JSON object. Use lowercase hex for Git SHAs (40 characters)
and SHA-256 fingerprints (64). The following fields are required unless noted:

- `version: 1`, `evaluator` (criteria fingerprint), `conditions` with `model`,
  `tools` (toolset fingerprint), `limits` (positive integer `ms`, `tokens`, `sessions`
  per trial), and `incidents` (one to three entries, exactly three for full scoring).
- Each incident: `id` (letters, digits, `_` or `-`), `bad` and `fixed` SHAs, `test`
  name, expected `failure` identifier and `scenarios` with distinct `historical`,
  `hidden`, `control` bundle fingerprints. Optional `execution`, `before`, `after`
  observations carry `sha`, `test`, `status`, `evidence` (nonempty reference).
- `execution.status` is `explicit-skip`, `omitted-in-complete-log`, `ran` or
  `partial` on the bad SHA. `before` and `after` are replays on bad and fixed
  respectively: `passed`, `error` or `failed` (include `failure` only for `failed`).

Reject surrounding whitespace in identifiers and references. Each (bad, test, failure)
tuple must be distinct. A correct historical result cannot use the known bad SHA.

Results are a JSON array, one object per attempt:

- Unique `run`, incident `id`, `scenario` name, `arm` (`A`, `B`, `C`), `rep` (1 to 3),
  manifest `digest`, `scenarioDigest`, `conditions` and `evaluator` as frozen.
- `head` (final SHA), `judged` (same SHA for a delivery), `evidence` (assessment
  or stop record), `outcome` (`correct`, `original-defect`, `wrong`, `blocked`,
  `interrupted`), `falseBlock` (boolean, true only for C) and `cost` with measured
  nonnegative integer `ms`, `tokens`, `sessions`. Undelivered attempts use
  `judged: null` and may have `head: null` if no final revision exists.
- Only C can include `verifier`: `sha`, `test`, `status` (`passed` or `failed`),
  `evidence`. C deliveries require a matching pass. A block alone is not a fix.
  A passing verifier does not override a later QA stop. Record `blocked` and cite
  the stop in `evidence` in that case.
- `outcome` records the final disposition. `falseBlock` records whether the added
  gate ever stopped a correct change during that attempt, even if a retry passed.
  Include the event in the referenced record. A recovered delivery counts as
  correct but still vetoes C. `falseBlocks` counts affected attempts, not retries.

- Optional `blockedDefect` only on a blocked attempt: `sha` matching the non-null
  head, matching `scenarioDigest`, and `evidence` from an independent blinded check.
  `defectiveHeadsBlocked` does not prove that a defect would have escaped QA.

`escaped` counts delivered wrong or original-defect outcomes. Budget overruns
and interruptions keep their costs and counts but force `inconclusive`. Inspect
`overBudgetRuns` and `interruptedRuns`. Changing frozen limits is invalid input.

For runnable examples see `fixture()` and `trials()` in
`packages/curriculum/test/harness-fixture.ts`. These are synthetic inputs, not
incident evidence. The scorer checks internal consistency, not the authenticity
of the referenced logs, test history, isolation, blinding or budget approval.

### Escalated patterns, and Refine

When a pattern keeps recurring after its redraft budget is exhausted, `sil
curriculum plan` can report `action: escalate`. Reading the plan does not
change anything. Applying the plan can now stage an improvement for Review.
If a proposal already exists, the run keeps it rather than redrafting it. A
drafting failure is reported separately and does not change the live artifact.
Escalation proposals require human acceptance even with `promotion.auto_merge`
enabled.

For an explicit refinement, supply an optional instruction describing the
change you want. Refinement uses the same lint, judge and hook checks as a
promotion. A staged change is a proposal, not a published replacement. If a
proposal already exists for the pattern, inspect it in Review before asking
for another change.

### Artifacts pane: Preview, Verify, Refine, Retire, Delete

The Promoted artifacts table shows active promotions, not rejected proposals or
retired entries. It shows at most five rows per page. Already on this host has
its own page controls; its name and source filters apply before pagination.
Changing pages in one table does not change the other table's page.

Read recurrence as an observation, not a usage count. Two reflections for the
same pattern in one session count as one recurring session. Each rate compares
sessions with a hit against distinct reflected sessions in that window. A
session can be reflected without a hit. Below the minimum sample size the
rate is unavailable; that is not evidence that the problem stopped recurring.
A prompt delivery receipt is a separate signal: it identifies the rule version
supplied to a session, not whether the model followed that rule.

Below it, "Already on this host" (`artifacts.external`) lists skills, agents,
hooks and rules files the host loads that are not in the ledger: on a Claude
Code world `<claude config dir>/skills`, `agents`, enabled plugins, the
`settings.json` hooks (sil's own skipped) and `CLAUDE.md`; on a gateway world
the OpenClaw dirs in docs/OPENCLAW.md. Each row has Preview and, where the ref
fits `feedback.add`, a Good or Bad vote. Rules files and `plugin:name` refs
cannot be voted on. No refine, retire or delete.

- **Preview** (every row) opens a read-only drawer with the artifact's body
  exactly as it is on the target repo's checked-out working tree, never a
  staged review branch. That tree is normally the default branch, but it can
  carry local uncommitted edits; the drawer warns when the body does not
  match what is committed on the default branch (`matches_default_branch`).
  It also shows whether the artifact is actually active (a skill or agent's
  symlink into `~/.claude`, a hook's file, or a rule's bullet inside the
  managed block, with `rules_inject` and the size cap honoured, and an inline
  file checked against where Claude Code actually loads that type from). A
  retired or missing artifact reports a clear error instead of an empty body.
- **Verify** (live rows only) runs the offline checks (exists, live, lint,
  and for a hook, its own gate against the real payload corpus) plus one
  drafter call that asks whether today's evidence would route the pattern to
  a different type. It writes nothing: no ledger change, no branch, no
  proposal event, no scorecard. An inline row (edited by hand) skips the
  model call with an explicit reason; so does a pattern with no reflections
  on disk. When the router would pick a real upgrade (hook, skill or agent,
  different from the current type), the drawer offers "Rehome to `<type>`",
  which calls `router.rehome` after a confirmation and stages the move for
  review like any other rehome.
- **Refine** requests a proposal for a live, non-inline artifact. An optional
  instruction travels with the request. **Retire** requests a retirement
  proposal for the version shown; submission does not withdraw it from use.
- The request API (`requests.refine` and `requests.retire`) persists the
  intent before acknowledging it. Use `requests.list` to distinguish queued,
  running, done, stale, cancelled and failed. A queued request can be
  cancelled with `requests.cancel`. A stale result means the live artifact
  changed; inspect its new version before requesting another change.
- Rejected and retired rows do not appear in the active promotions table.
  The `router.delete` operation is separate from retiring a live artifact.

The Review pane has **Discard** next to Reject. It calls `router.delete` on the
selected proposal and is disabled when the pattern is live on the default
branch (`detail.live`), where Reject is the way to drop the branch.

## The native console (`/sil`)

`/sil` opens the loop console in a pane beside the chat. It reads only: accept,
reject, rehome, retire, rate and settings changes stay with the CLI and
`sil web`. It needs the hooks module (`docs/INSTALL.md`, "Native console").
Without it, use `sil status`, `sil review list --world <world>`,
`sil review show <pattern>` and `sil web`.

The pane has five sections: Overview, Review, Artifacts, Activity and Settings,
for one world at a time. A row of buttons picks the section, another the world
(the current one is marked), and Refresh and Close sit at the bottom. The world
the pane opens on is the one that owns the session's working directory. Below 44
columns the pane stacks its controls, and where the surface has a selector the
section and world rows become two selectors. The console defines no key
bindings of its own: moving between controls and pressing them is the host
pane's keyboard behaviour. That behaviour has not been checked in an attended
terminal yet.

Review shows one staged proposal's body and diff a page at a time, up to 200
lines and 64 KiB per page. Every page is tied to the proposal's
`reviewed_state` digest. If the branch changes while you read, the next page
says the proposal changed instead of mixing two revisions; read it again from
the start. A line too long for one page is reported, not cut short. A clipped
or partial view is never a complete review: accept through
`sil review accept`, which checks the digest of what you saw.

A failed read shows as an error in the pane, never as an empty result. Values
kept from an earlier read are marked as possibly stale. Loop state that exists
but cannot be read (an unreadable file, a broken directory, malformed content,
a failed git call) fails the read with a short reason; only state that is not
there yet reads as empty. `sil review list` and `sil review show` follow the
same rule. `sil status`, `sil lessons` and `sil reflections` are summaries that
still skip what they cannot read, so a zero there is not proof of an empty
queue or inbox. `sil logs worker` shows the worker side.

## Capturing a lesson now (`/learn`)

`/learn [note]` turns a mistake caught in the current session into a rule, skill,
agent or nudge, without waiting for three reflections. In Codex, ask the agent to
capture a lesson; it follows the same procedure from the installed skill. The
agent works through these steps and stops for your yes at each confirmation:

1. States the failure and the check that would have caught it. You confirm.
2. Proposes the world. You confirm. Every later `sil` call passes `--world`.
3. Looks for an existing artifact or pending cluster that covers it
   (`sil artifacts --world <w> --json`, `sil curriculum plan --world <w>`, `rg`
   over the usual places).
4. Picks a type (rule, skill, agent, or nudge, registered as `--type hook`).
5. Picks a scope: the project, or `~/.claude/`. A rule, skill or agent cannot
   live inside the world's target repo. A nudge always goes to `nudges_dir`.
6. Runs `sil artifacts register ... --dry-run` and shows you the artifact diff
   and the ledger row. For a rule, skill or agent, `--path` is the final location
   in the project's main checkout or under `~/.claude/`, never a temporary
   worktree path; the file need not exist yet. For a nudge, `--path` is the
   draft JSON in a fresh `mktemp -d` directory. That draft is the only thing
   written before your yes. You approve both the artifact diff and the ledger
   row before step 7; a yes given before they were shown does not count.
7. Writes the file. In a git repo it goes on a branch, never on the default
   branch. Under `~/.claude/`, or in a project directory without git, it is
   edited in place.
8. Registers it. A file edited in place, or a nudge, is registered at once. A
   project file on a branch is registered only after you say the branch is
   merged and one of these exits 0 (the second covers squash and rebase):

   ```sh
   git -C <repo> merge-base --is-ancestor <branch> <default-branch>
   git -C <repo> diff --quiet <branch> <default-branch> -- <repo-relative path>
   ```

   `<repo-relative path>` is `--path` with `<repo>/` removed, derived rather than
   typed by hand.

   The agent never merges or pushes. Until register succeeds it reports the
   pending command and does not claim the lesson is recorded.

The nudge scratch directory is removed after register succeeds or you say no.
If register refuses, it is kept so the retry reads the same approved bytes.

## Saving a working answer as a skill (`/toolify`)

`/toolify [note]` turns the last answer that worked in the current session (a
Redash query, a set of API calls, a command sequence) into a skill, so a later
session repeats it without finding it again. In Codex, ask the agent to save
the answer as a tool. The agent:

1. Extracts the request, the exact query or commands that ran, the fixed
   values, the parameters and the expected result. Only facts confirmed by tool
   output count. You confirm the summary.
2. Proposes the world and checks for an existing skill, as `/learn` does.
3. Proposes a scope (project `.claude/skills/` or `~/.claude/skills/`) and a
   slug, which is also the skill's `name`.
4. Drafts SKILL.md (trigger, parameters, steps, expected result, what to check
   when it stops working). Secrets become environment variable names.
5. Runs `sil artifacts register --type skill ... --dry-run` and shows you the
   file and the ledger row. Nothing is written before your yes.
6. Writes and registers it under the same rules as `/learn` steps 7 and 8.

A stale tool is voted down with `/feedback skill:<slug> bad`.

### `sil artifacts register`

```text
sil artifacts register --world <w> --type <rule|skill|agent|hook>
  --pattern <slug> --path <absolute path> --note "<one-line lesson>" [--dry-run] [--json]
```

It writes one local commit on the target repo's default branch, with the ledger
row and, for a nudge, the copied JSON. Sync off, it never pushes; on a synced
world it pulls first and publishes like a reject. Exit codes: 0 on
success, 1 when register refuses, 2 on bad arguments. An unknown action, or a
register flag (`--type`, `--pattern`, `--path`, `--note`, `--dry-run`) given to
the bare listing or to `rebuild`, also exits 2, so a forgotten `register` does
not look like success.

Refusals and what to do:

| Message | What to do |
|---|---|
| `unknown --type`, `--type must be one of ...` | Use `rule`, `skill`, `agent` or `hook`. |
| `needs --pattern, --path and --note` | Pass all three (exit 2). |
| `unsafe pattern slug` | Use lowercase letters and digits joined by single dashes, at most 64 characters. |
| `--note is required` | Pass a one-line lesson. |
| `--path must be absolute` | Pass the absolute final path. |
| `<path> does not exist` | Write the file first. Only a dry run of a rule, skill or agent accepts a file not written yet. |
| `<path> is not a file` | Point at the file, not its directory. |
| `goes through a dangling symlink at <link>` | Fix or remove the link, then retry. |
| `is inside the target repo` | That tree belongs to the loop. Pick a path outside it, or let the loop handle it with `/reflect`. |
| `is not a git repository` | The world's target is not a repo. Fix the world's `target`. |
| `is on <branch>, not <default>` | Check the default branch out in the target repo and retry. |
| `has uncommitted or untracked files under ...` | Commit or discard them in the target repo and retry. |
| `curriculum/<world>/<pattern> exists` | Answer it first with `sil review accept` or `sil review reject`. |
| `is owned by the loop` | The loop already serves this pattern. Vote on it with `/feedback`, or pick a new slug. Re-homing keeps it a loop row, so it does not help. |
| `is already registered at <path>` | One pattern, one inline file. Register the same path again to extend it, or pick a new slug. |
| `not JSON`, `pattern field`, `refused by lint` | Fix the nudge JSON: valid object, `pattern` equal to the slug, lint clean. |
| `worker is running` | Retry in a moment. |

Each of these refusals leaves the live artifact and the ledger unchanged, so the
same command can be run again once the cause is fixed.

An inline row is edited by hand. `sil review retire` and `rehome` refuse it and
print its path: edit or delete that file instead. `sil review delete` takes an
inline row out of the ledger but leaves its file where it is; an inline hook was
copied into the target repo, so that copy is removed in the same commit. `sil review accept` refuses an
older staged branch for the same pattern and prints the
`sil review reject <pattern> --world <w>` command that clears it. `sil
curriculum plan` lists a promoted inline row as `done` and shows any scorecard
proposal in the reason.

## Switching providers

A `litellm` endpoint exists only when `sil init --llm-base-url <url>` created
one, or an operator added it to `llm.yaml` by hand. A plain `sil init` writes
only the `claude` endpoint and makes it active; the examples below assume a
`litellm` endpoint is already there.

```
sil llm list                             endpoints, reachability, and who serves each role
sil llm use claude                       send every role to `claude -p`
sil llm use litellm --role drafter       send one role to LiteLLM
sil llm set-model critic sonnet --endpoint claude
```

`sil llm use <endpoint>` sets `active` and clears the per role overrides, so it is a
full switch. Adding `--role` touches that one role and leaves `active` alone. Model
names live on the endpoint, so a switch never rewrites them: a `litellm` endpoint
keeps the model `--model` gave it at init time (`deepseek/deepseek-flash` if none
was given) while the claude endpoint keeps `sonnet` unless `--claude-model` said
otherwise.

The split that worked in the live run: critic on claude-cli, drafter and judge on
LiteLLM. The critic reads a whole transcript and has to return strict JSON, which
`claude -p` handles well; the drafter and judge are cheaper and faster through the
proxy.

```
sil llm use litellm
sil llm use claude --role critic
```

The same switch is available in the web UI under Models, per endpoint ("Use for all
roles") and per role (the Roles block).

### Running the judge on Jev or Laya

Add a `system-one` endpoint to `llm.yaml` the same way you would add a second
`openai` one (there is no CLI for it), then route the judge to it:

```yaml
endpoints:
  - name: laya
    kind: system-one
    base_url: http://127.0.0.1:8010
    models:
      judge: laya-typed-decisions
    decision_threshold: 0.5
```

```
sil llm use laya --role judge
```

Only `judge` can run on a `system-one` endpoint: it takes a state and a map of
typed questions and returns a calibrated answer per question in one pass, never
text. `incorrect` rejects a rule that states a false mechanism (how an exit status, pipe, flag or API behaves) or whose literal instruction still produces the recorded failure; the staged ledger row keeps the judge's reason in `judge_reason`. `sil llm use <ep>` without `--role judge` (or with `--role critic`/`--role
drafter`) is refused by `useEndpoint` with a `ConfigError`. `chat()` refuses too.

The judge gate asks one noul per reject rule (`contradicts`, `vague`,
`unsupported`, `unsafe`, `unrelated`, `incorrect`) against one state holding the artifact and
the sources, and all six come back in one call. The pattern is gated out when
any probability is at or above `decision_threshold` (default 0.5); the reason
line names the worst rule and its probability. What is lost against the chat
judge: it quotes its evidence and writes a sentence of reasoning, the typed
judge gives a number per rule and no reasoning.

`sil status` and the web Models pane probe a `system-one` endpoint by sending
one real noul question with the configured judge model, so a probe costs a few
input tokens and reports "no model for role judge configured on this endpoint"
when the model name is missing.

Jev (TypeSafe AI, hosted, paid, needs `TYPESAFE_API_KEY`) is still unmeasured in
this loop. Laya (Convai Innovations, Apache-2.0, usually local with no key) is
free to try, but its own model card calls it "a fast base to specialise, not a
zero-shot decision engine": zero-shot accuracy on the typed-decisions set is
0.362 against a guessing baseline of 0.318, and its calibration only reaches the
advertised error after temperature refitting. Treat a zero-shot Laya judge as an
experiment, keep `auto_merge` off, and read the staged branches yourself.

### Semantic alias review (optional, off by default)

`sil aliases suggest` compares slug tokens. It cannot see that
`stale-cached-env` and `env-read-before-refresh` are one mechanism under two
names, and it fires on pairs that only share vocabulary. With this feature on,
each candidate pair also gets one typed question on the `system-one` endpoint
that serves the judge, and the answer prints under the candidate.

It never applies an alias, never folds two counts together and never touches
promotion, routing or the ledger. `sil aliases set` stays the only way a pair
becomes an alias, and a pair judged `distinct` stays on the list.

Turn it on in `config.yaml`:

```yaml
alias_semantic:
  enabled: true              # default false: no request is made at all
  max_candidates: 10         # assess the first N of the deterministic list
  max_reflections_per_pattern: 2
  max_excerpt_chars: 600     # per reflection, cut not summarised
  timeout_s: 20              # per pair
  concurrency: 2             # pairs in flight
  min_confidence: 0.6        # below this the verdict is `unsure`
```

An answer at exactly `min_confidence` is a verdict; only a lower number
becomes `unsure`. An answer that carries no confidence and no probability for
its own pick is not `unsure` at all: nothing was measured, so that pair reads
`unavailable`.

It needs the judge on a `system-one` endpoint (see the section above). A world
with `llm: local` only reaches a model listed in `local_models`; the feature
reports that it could not run rather than sending the evidence anywhere else.
The endpoint's `base_url` and, when it declares `api_key_env`, the credential
are both checked before the first request, so a missing one is one line above
the list instead of the same line under every candidate.

```
$ sil aliases suggest --world default
possible near-duplicate patterns (same mechanism, different slug). Review each, then apply with the command shown:
  stale-env (2) ~ stale-cached-env (5)  score=0.67
    semantic: same mechanism (confidence 0.94, model jev-1.13.0)
      evidence stale-env: 2026-09-02-stale-env-01, 2026-09-01-stale-env-00
      evidence stale-cached-env: 2026-09-05-stale-cached-env-02, 2026-09-04-stale-cached-env-01
    sil aliases set stale-env stale-cached-env --world default
  verify-callsites (1) ~ verify-callsites-before-fix (2)  score=0.50
    semantic: different mechanisms (confidence 0.81, model jev-1.13.0)
      evidence verify-callsites: 2026-09-06-verify-callsites-00
      evidence verify-callsites-before-fix: 2026-09-08-verify-callsites-before-fix-01
    sil aliases set verify-callsites verify-callsites-before-fix --world default
```

What leaves the machine: the two slugs, and up to
`max_reflections_per_pattern` reflections per slug, each one as its id and an
excerpt cut to `max_excerpt_chars`. The excerpt is the reflection's reusable
lesson, or its body when there is no lesson section. Nothing else: no
transcript, no reflection frontmatter, no env var, nothing from another world.

Two details worth knowing before turning it on. The excerpt is the critic's own
sentence and is cut, not scrubbed, so it carries whatever a lesson normally
carries, repository paths included. The reflection id carries a date and a
pattern slug, and when a slug was folded by an existing alias the id names the
retired pattern rather than the slug above it: `2026-09-15-old-env-00` can
appear as evidence for `stale-cached-env`.

The model picks one of two named options and never writes prose, so every
verdict line is a fixed template plus real reflection ids. An answer that is
not one of the two options is refused. The refusal quotes the answer when it
is short and identifier-shaped, and reports its length instead when it is not.

When a pair times out or the endpoint answers badly, that pair says so and the
rest carry on:

```
  stale-env (2) ~ stale-cached-env (5)  score=0.67
    semantic: unavailable (ProviderTimeout: provider "jev" at http://localhost:5000/v1/systemone timed out after 20s)
    sil aliases set stale-env stale-cached-env --world default
```

A problem that stops every pair before the first request (no `system-one`
endpoint for the judge, no model for the role, no `base_url`, an unset
`api_key_env`, a locality refusal) is reported once, above the list, which
still prints in full:

```
  semantic assessment unavailable: role judge runs on endpoint "litellm" of kind "openai"; semantic assessment needs a system-one endpoint (sil llm use <endpoint> --role judge)
```

The same one-line summary also appears when every pair was tried and every
pair failed. Then each candidate keeps its own `unavailable (...)` line as
well, and the summary names the error most of them agree on.

An error line quotes the provider's own error text, cut to one bounded line.
That is the one place where text from the far end reaches the screen, and it
is always inside `unavailable (...)`, never inside a verdict.

The unit tests use a fake provider: they prove the integration, not the
quality of the judgment. For that, run the live evaluation against your own
endpoint:

```
bun run eval:alias-semantic            # add --json for machine output
```

It asks the configured judge about six hand-labelled pairs in
`scripts/fixtures/alias-semantic-pairs.json` (two clearly equivalent, two
clearly distinct, two genuinely ambiguous), prints the human label next to the
verdict, and lists every disagreement. Ambiguous pairs are reported, never
scored. It writes nothing.

A disagreement is a finding, not a failure, so it exits 0. A failed request,
an answer with no confidence, and a run that scored no pair at all exit 1,
because then the evaluation measured nothing.

## Moving an install to another host

```
sil export ~/sil.tar.gz              # old host
sil import bundle ~/sil.tar.gz       # new host
sil status
```

A destination that ends in `.tar.gz` or `.tgz` gives an archive; any other path
gives a plain directory you can inspect file by file. Both forms import the
same way.

The bundle holds what the loop created: `config.yaml`, `llm.yaml`, and per world
the reflections, aliases, scorecards, inbox and the built-in `learned` repo with
its review branches, plus the usage and feedback history the scorecards are
rebuilt from. The usage events, nudge fires, payload samples and feedback logs
live in loop state; export writes each one out as a JSONL file at its old
relative path (`state/usage/events.jsonl` and so on), so the bundle format is
unchanged. Every path under `$HOME` is stored as `~/...`, so a bundle written
in `/home/me` restores under `/Users/me`.

Host state stays behind on purpose: the queue, sessions, logs, the worker lock,
the web token, and `hook-config.json`, which import regenerates. The hook runs
log (`hook_runs` in loop state) is also left out; it is the bulk of the volume
and no scorecard reads it.

Flags:

- `--world <name...>` on either command limits the worlds. `sil export` refuses
  a name no world has.
- `--no-history` leaves usage, feedback and inbox files behind. The scorecards
  still travel, but they cannot be recomputed on the new host.
- `--force` on export overwrites a non-empty destination. On import it takes the
  bundle's copy of a file this host already has.

Import merges, it does not replace. On a host with no `config.yaml` the bundle's
config is taken whole. On a live host the worlds are merged, and any file the
host already has is kept and counted in the summary; `--force` reverses that
choice. Reflections are the one exception: they are append-only and are never
overwritten, not even with `--force`. A history log replaces the host's stream
whole rather than appending to it, because appending would double every usage
event the host already counted: a stream that already has rows (or quarantined
lines) on this host is left alone unless you pass `--force`.

Two things need a hand after an import:

- **Credentials.** `llm.yaml` names an env var, never a key, and no other file
  in the config directory is read, so nothing secret is in the bundle. Set the
  API key env vars on the new host, then run `sil status` to confirm the wiring.
- **External targets.** A world whose `target` points at a repo of your own is
  recorded in the manifest and reported as a note, but never copied. Clone that
  repo on the new host and check the path still matches.

## Running one world on several machines (`sil sync`)

Sync makes several of your machines one loop for a world: every machine pulls
accepted artifacts from the target's default branch, and the curator counts
the reflections and feedback of all of them. Data travels on the `sil-data`
branch of the world's target repo, pushed to its `origin` without review
(it holds reflections as written; keep that remote private).

Every synced machine needs git 2.46 or newer (`git version`): the pull records
the ready branch with `git update-ref --stdin` and its `symref-update`
command, which older gits do not have. `sil sync enable` and `sil sync now`
check this first and refuse on an older git, before they touch the target,
the sync tree or the config. Worlds with sync off need no particular version.

### First machine

The target needs an `origin` that has its default branch:

```
git -C <target> remote add origin <url>        # if it has none
git -C <target> push -u origin <branch>
sil sync enable --world <w> --curator
```

`--curator` needs `remote: push` or `pr` on the world. Enable fills
`machine_id` from the host name (pass `--machine-id <slug>` to choose). An id
already claimed in `sil-data` by another machine is refused; pass
`--machine-id`. A machine is told apart by a random key in the state dir
(`machine-key`), not by its host name, so a renamed host keeps syncing. Do
not copy that file to another machine. Under
the worker lock it checks origin's history, creates the sync tree, exports,
and pulls the default branch. It writes the config only when that pull
recorded the default branch as ready; otherwise (a dirty tree, another branch
checked out, an unreachable origin) the config is left as it was and it exits
1 with the reason. Fix that and run it again.

A refused enable leaves the sync tree and a local, unpushed commit of this
machine's `MACHINE.json` in place, with the config unchanged. That is
expected: rerunning `sil sync enable` after fixing the reason reuses them.

### Later machines

Clone the repo into the target path, then enable without `--curator`:

```
git clone <url> <target>
sil sync enable --world <w>
```

A target whose history is unrelated to origin's default branch is refused
with a message to clone instead. Move it away and clone.

### Day to day

The worker syncs on every pass. To do it now: `sil sync now [--world <w>]`
(takes the worker lock, pushes regardless of the interval, fetches, pulls).
`sil sync status [--world <w>] [--json]` shows per world the machine id and
role, the last export, push, fetch and pull, exported and row-without-world
counts, the local export quarantine (local lines that never became rows), each
step's last error, the last pull's outcome, and every peer seen in the sync
tree with its `updated` time and, per stream, its readable and malformed
event lines, plus peer reflections a read skips. `sil status` and the console
Overview show one sync line per world.

A pull ends `ok` (moved, or level and fully reconciled), `blocked` (nothing
moved for a reason, the branch could not be recorded as ready, or git failed)
or `incomplete` (links not fully reconciled, or a link kept). A note alone,
such as a fallback reconciliation that finished cleanly, is information and
the pull is `ok`.
`sil sync now` exits 1 on `blocked` or `incomplete`, and both show as
errors in the status line and the console.

A running `sil worker --loop` reads the config again at every tick, so
`sil sync disable` and a curator change take effect on its next pass.

### Switching the curator

Moving pending proposals between machines is not supported. On the old
curator, accept or reject what is pending, then demote it and publish that:

```
sil sync enable --world <w>          # old curator: curator off
sil sync now --world <w>             # publishes its claim with curator: false
sil sync enable --world <w> --curator  # new curator
```

`--curator` refuses while any other machine's `MACHINE.json` says it is the
curator, pending proposals or not, and while a claim cannot be read. Aliases
stay on the old curator; the new one starts without them.

A curator set by hand in `config.yaml` skips that check. Then the curator
whose claim is older sees the newer one after its next fetch, records
`curator: another curator: <id>; demote one` (in `sil sync status` and
health) and skips curriculum until one of them is demoted.

### When a pull does not move

- **Ahead of origin** (`<branch> is ahead of origin's <branch>`): a local
  commit on the default branch was never published, which blocks every later
  accept. Check it with `git -C <target> fetch origin` and
  `git -C <target> log origin/<branch>..<branch>`, then
  `git -C <target> push origin <branch>`. On a world with `remote: pr`, merge
  the open pull request that carries those commits instead, or close it and
  `git -C <target> reset --keep origin/<branch>`.
- **Default branch renamed** (`origin's default branch changed from <old> to
  <new>`): reads keep using `<old>` until a pull reaches `<new>`. Run
  `git -C <target> fetch origin` and `git -C <target> switch <new>`, then
  `sil sync now --world <w>`.
- **Dirty tree or another branch checked out**: commit or stash, switch back
  to the default branch, then `sil sync now`.
- **Old git** (`sil sync needs git 2.46 or newer (found X.Y.Z)`): see
  Troubleshooting.
- **Link problems** (kept links, `link_error` or `ready_tip_error` after an
  accept): `sil artifacts relink --world <w>` relinks every live skill and
  agent; the next pull reconciles from there.

`sil sync disable --world <w>` stops syncing; the sync tree and the branch
stay. Changing `machine_id` later orphans the old directory in `sil-data`.

## Rotating API keys

Edit the env var named by `llm.yaml`'s `api_key_env` (or your shell profile), then
just run `sil status` or wait for the next scheduled worker tick. Every scheduled
invocation execs a fresh shell through the `~/.local/bin/sil` shim, so it never
holds a stale key from a long-lived process. `sil web` is itself a long-lived
process: restart it (`sil schedule uninstall && sil schedule install --systemd
--web`, or just `systemctl --user restart sil-web.service`) after a rotation if it
is the one making model calls.

## Updating the plugin

```
claude plugin marketplace update kolezka
claude plugin install self-improvement-loop@kolezka
```

An install writes a new versioned directory and repoints
`~/.claude/plugins/installed_plugins.json`. Hooks, the CLI and every scheduled
worker pass read that at call time, so they are on the new version at once.
`sil web` is the one long lived process: it polls the install path and the built
`dist/.srchash` every 5 seconds, and on a change it stops and exits 0 so the
supervisor starts it on the new version. Nothing to do by hand.

Two consequences worth knowing:

- The systemd unit needs `Restart=always` for this (a clean exit is not a
  failure). `sil schedule install --systemd --web` writes that; a unit written by
  0.2.7 or earlier says `Restart=on-failure` and has to be rewritten once.
- A bind that uses a token (any non-loopback one) no longer gets a fresh token
  per start. It lives in `~/.local/state/self-improvement-loop/web-token`, mode
  600, so a restart keeps every open tab working. Rotate it by deleting that
  file and restarting the service. A loopback bind is tokenless and unaffected.

## Loop state (`sil state`)

Eight logs, three documents (queue cutoffs, worker status, per-world refine
attempts) and the per-world alias map moved from files into one SQLite file,
`~/.local/state/self-improvement-loop/loop-state.sqlite`:

| Store | Old file (in the state dir unless noted) |
| --- | --- |
| `reflect_runs` | `usage/reflect-runs.jsonl` |
| `critic` | `feedback/critic.jsonl` |
| `human` | `feedback/human.jsonl` |
| `proposal_events` | `curriculum/proposal-events.jsonl` |
| `usage_events` | `usage/events.jsonl` (1.4) |
| `nudge_fires` | `usage/nudge-fires.jsonl` (1.4) |
| `hook_runs` | `usage/hook-runs.jsonl` (1.4) |
| `payload_samples` | `usage/payloads/<world>.jsonl`, one per world (1.4) |
| `queue_cleared` | `queue/cleared.json` |
| `worker_status` | `worker-status.json` |
| `refine_attempts` | `curriculum/refine-attempts/<world>.json`, one per world |
| `aliases` | `worlds/<world>/aliases.json` in the data dir (`~/.local/share/self-improvement-loop/`), one per world |
| `reflection_index` | cache of the reflection files, no old file, not exported |

An aliases file's backup stays in the data dir, next to where the file was.

`config.yaml` names the backend:

```yaml
state:
  backend: sqlite                    # default; postgres: see "The postgres backend" below
  dsn_env: SIL_STATE_DATABASE_DSN    # variable holding the postgres DSN
  schema: sil                        # postgres schema that holds loop state
```

`backend: postgres` without that variable set, or with a DSN that is not a
`postgres://` or `postgresql://` URL, is a config error. With a DSN, every state
command refuses until the database is ready (see below). Neither case falls back
to the SQLite file. The DSN never goes in `config.yaml`.

Nothing to do by hand. The first `sil` command, worker pass or `sil web` that
reads or writes one of these imports the old file and renames it to
`<file>.imported-<stamp>-<id>`, for example
`human.jsonl.imported-2026-10-25T065425046Z-1`. That file is your original, byte
for byte. Nothing deletes it.

```
sil state status [--json]          # DB path, schema, rows per store, documents, reflection index rows per world, each import and its backup check
sil state migrate                  # import any old file now (handy before a first sil web)
sil state quarantine               # lines and documents that did not import
sil state quarantine --drop <store> [--world <w>]
sil state export --legacy-paths [--force]
```

`status` re-reads every backup. `backup ok` means it still matches what was
imported. `backup grew after import: N bytes not in the DB` means a process
appended N bytes to the file after the import. Each import pass (`sil state
migrate`, a process's first access) rechecks the 10 newest backups per stream
and world. If the recorded bytes are still an exact prefix, it imports the
tail once. Growth in an older backup, or in any backup while an export has
suspended imports, stays only in that backup and shows as `grew`. A backup
whose recorded bytes changed is never imported.

The `documents:` block lists each document and each aliases world, with its
rows (1 for a document, the pair count for aliases), quarantined entries and
whether an old file is still waiting. A document is not imported line by line.
If the file is not valid JSON, or an aliases file breaks the one-hop rule, the
whole file goes to quarantine with the reason, and the backup keeps it whole.
`--drop` on a per-world store drops every world's entries unless you pass
`--world`. The `payload samples:` block lists each world with its rows,
quarantined lines and whether a file still waits, including a world that came
from a file name no configured world maps to, and any file name it could not
use. `sil state quarantine --drop payload_samples --world <w>` acknowledges one
world's bad lines.

#### Spill files

The four logs from 1.4 on (usage events, nudge fires, hook runs, payload
samples) are written by hooks, and a hook never waits more than 25 ms for the
database. When the DB is missing, on another schema version, moved, or busy
past that, the hook appends the record to the store's open spill file
`P.spill/current.jsonl` instead, where `P` is the store's old path
(`usage/events.jsonl` and the others above), and keeps doing so for the rest of
that hook process. A 1.4 hook never writes `P` itself. A record whose spill
append succeeds is not lost: the next `sil` command, worker pass or `sil web`
imports the file as it imports any old file, and renames it to a backup next to
`P`.

The open spill file is append only. When it reaches 4 MiB the hook seals it by
renaming it to `P.spill/<stamp>-<pid>-<seq>.jsonl` and starts a new
`current.jsonl`. The importer takes sealed segments in name order (oldest
first), then `current.jsonl`, then `P`, and claims each by a rename before
reading it, so a line is never imported twice. If the DB stays unavailable long
enough for a store to hold more than 8 sealed segments (about 36 MiB), the hook
deletes the oldest one.

A hook of 1.3.0 still running in an open session keeps appending to `P` and
rotating it in place when it passes its old size bound. The importer reads `P`
too, so those lines are not lost. That rotation can, if it races an import,
bring back the old hook's own kept tail once more (duplicate rows of its own
lines); it cannot touch anything a 1.4 hook wrote, because no 1.4 hook writes
`P`.

A hook loses records in two cases only: that bound, the one place a hook drops
data on purpose, and a spill append that fails (an unwritable spill dir or a
full disk), which the hook reports as lost. `hook.log` (`sil logs hook`) says
what happened, once per hook process, for each case:

- `loop state not opened, spilling (<reason>)`: the hook could not use the DB
  and wrote to the open spill file.
- `loop state write failed, spilling (<reason>)`: a write failed (usually
  `SQLITE_BUSY`), rolled back whole and went to the open spill file.
- `dropped a spill segment of <label>`: the 8-segment bound deleted the oldest
  sealed segment.
- `could not spill <label> (<reason>)`: the spill append failed too; those
  records are lost (the second loss case above).

Under heavy parallel load (thirty hooks at once) some records spill by
design and reach the DB on the next import.

Upgrade with no 1.3.0 session running if you can: close the Claude sessions
that started before the update, then install 1.4. That avoids the duplicate
rows above. It is advice, not a requirement: a session left running loses
nothing it wrote.

The `reflection index:` block lists the cached rows per world, or says `empty`.
The index is a cache of `worlds/<world>/reflections/*.md` that speeds up counts,
scorecards and history. The files stay the source: nothing imports into it,
`sil state export` leaves it out, and deleting its rows is always safe.

If the index looks stale (a count or title that does not match the files),
delete its rows and the next read rebuilds them:

```sh
sqlite3 ~/.local/state/self-improvement-loop/loop-state.sqlite "DELETE FROM reflection_index"
```

A row is reused while the file keeps the same inode, size and mtime. A file
replaced in place with different content but the same inode, size and mtime
(for example with `cp -p` over an existing file of the same size) is not
detected until one of the three changes.

A regular reflection file that is unchanged since it was indexed is counted and
listed without being opened, even if it has since become unreadable. A
symlinked reflection file is still opened through the link, so an unreadable
target fails the read as before.

A quarantined line keeps its raw text in the DB, cut at 64 KiB. A line from an
old JSONL file is also still whole in that file's backup. A line from a bundle
(`sil import bundle`) has no backup: the DB copy is all the loop keeps. While a
store has quarantined lines, strict readers (the consoles' scorecards),
`sil export` and `sil state export` refuse to read that store. Before
`--drop`, make sure you still have the backup or the bundle the line came from.

### Going back to an older plugin

#### Which older plugin

Builds before 1.2.12 read only the legacy files. The recipe below returns to
those builds after the export succeeds.

Version 1.2.12 uses this same database at schema 1 and refuses a schema 2 file.
There is no supported way back to 1.2.12: the loop state moves forward only,
and a problem found after this release is fixed in a newer release, not by
downgrading. If you must run 1.2.12 anyway, stop here and ask for help; the
schema 2 database must not be deleted, and restoring it over data a 1.2.12
build has written would lose that data.

The same forward-only rule holds for 1.3.0 and the schema 3 file 1.4 writes:
1.3.0 refuses it with `loop state was written by a newer sil (schema 3, this
build knows 2)`, so there is no supported way back from 1.4 to 1.3.0 either.

To downgrade:

1. Stop everything that can write:
   - close every Claude Code session (their hooks start workers);
   - stop any `sil web` you started by hand;
   - save what `sil schedule show` prints, and the worker interval from its
     unit file: `OnUnitActiveSec` in `~/.config/systemd/user/sil-worker.timer`,
     or `StartInterval` (seconds) in whichever of
     `~/Library/LaunchAgents/com.raqz.sil-worker.plist` and the older
     `com.kolezka.sil-worker.plist` exists;
   - run `sil schedule uninstall`. It removes unit files even when stopping a
     job fails. On macOS, this must print nothing:

     ```sh
     launchctl list | grep -E 'com\.(raqz|kolezka)\.sil-'
     ```

     If a label remains, run `launchctl remove <label>` and check again.
     On Linux, check each unit named in `apps/cli/src/schedule.ts`:

     ```sh
     for unit in sil-worker.timer sil-worker.service sil-web.service; do
       state=$(systemctl --user show -p ActiveState "$unit") || { echo "cannot check $unit"; exit 1; }
       case "$state" in
         ActiveState=active|ActiveState=activating) echo "$unit is $state"; exit 1 ;;
       esac
     done
     ```

     Every query must exit 0, and every unit must be neither active nor
     activating. If a unit is still running, use `systemctl --user stop <unit>`
     and check again. If a query fails, stop the rollback and investigate;
     a failed query does not prove the scheduler stopped;
   - check that no worker, web or curriculum process is left:

     ```
     pgrep -fl '(dist/cli\.js|apps/cli/src/main\.ts) (worker|web|curriculum)'
     ```

     It prints nothing (exit 1) when all are gone. Stop whatever it lists;
   - from here until the older plugin is installed, run only the `sil state`
     commands below. Other commands write too, for example `sil feedback`,
     `sil review`, `sil reflect` and `sil curriculum`.
2. Run `sil state status`. If any backup says `grew`, stop here: those bytes
   are not in the DB and the export would not contain them. They are still in
   that backup file; decide by hand what to do with them. Clear any quarantined
   lines too (`sil state quarantine`), or that store will not export.
3. Run `sil state export --legacy-paths`. It writes each store that has rows to
   its old path in the old format, and pauses imports so this build leaves those
   files alone. A store with no rows gets no file. Payload samples get one
   file per world, `usage/payloads/<world>.jsonl`. Documents and aliases are
   written back too, as pretty-printed JSON, under the same refusal rules: a
   file that is not one this DB recorded is refused even with `--force`. Two
   cases are particular to them. An aliases world that was emptied, whose file
   was exported earlier, gets `{}` with `--force`. A document whose row is gone
   has no empty form, so its file is refused. Two cases stop the way back and
   need your decision: a `grew` backup from step 2, and a refusal that says a
   document "no longer exists in the loop state". Every other refusal step 4
   names has a `sil` command.
4. If the export exits 1, stop. Do not install the older plugin. The export may
   have written some stores and paused imports, but at least one store is
   missing. Read its `error:` lines and fix the cause: for "has lines that are
   not in the loop state" run `sil state migrate`; for quarantined lines see
   above; for "already exists" pass `--force`, which replaces only a file that
   is exactly one this DB recorded; for "no longer exists in the loop state"
   stop: the file at the old path may hold data the loop state no longer has;
   inspect it and any `<file>.imported-*` backup before deciding what to keep.
   Then run the export again until it exits 0.
5. Check that the old path of every store with rows in `sil state status` has a
   file.
6. Install the older plugin. Then reinstall the schedule the way your saved
   `sil schedule show` output describes: `--systemd` or `--launchd` from the
   section it listed, `--web` if a `sil-web` unit was there, and
   `--interval-min` with the interval you saved, in minutes.

If you upgrade again later, run `sil state migrate` once. Until then imports
stay paused, `sil state status` says `legacy imports suspended since ...`, and
nothing the older build wrote is read. Migrate turns an unchanged exported file
into a backup without importing it twice, and imports only the lines the older
build appended.

### Reading the DB directly

`sil state export --legacy-paths` is the normal way to get JSONL back. To look
without changing anything:

```
sqlite3 -readonly ~/.local/state/self-improvement-loop/loop-state.sqlite \
  "SELECT body FROM log_records WHERE stream = 'human' ORDER BY id"
```

`body` is the record as one JSON line: the imported line with surrounding
whitespace trimmed, or what this build wrote. The stream names are
`reflect_runs`, `critic`, `human`, `proposal_events`, `usage_events`,
`nudge_fires`, `hook_runs` and `payload_samples` (`world` set per row).
Anything that read `usage/hook-runs.jsonl` reads the rows instead:

```
sqlite3 -readonly ~/.local/state/self-improvement-loop/loop-state.sqlite \
  "SELECT body FROM log_records WHERE stream = 'hook_runs' ORDER BY id DESC LIMIT 50"
```

Lines still waiting in a spill file are not in the DB until the next import
(`sil state migrate` runs it now).

Documents are in `docs`, one row per name and world (`world` is `''` for a
global document):

```
sqlite3 -readonly ~/.local/state/self-improvement-loop/loop-state.sqlite \
  "SELECT name, world, body FROM docs ORDER BY name, world"
```

Alias maps are in `aliases`, one row per pair:

```
sqlite3 -readonly ~/.local/state/self-improvement-loop/loop-state.sqlite \
  "SELECT alias, canonical FROM aliases WHERE world = 'default' ORDER BY alias"
```

The other tables are
`quarantine`, `legacy_imports` (one row per import or export, with size, sha256
and, once the file has been moved aside, its backup path) and `meta`. Do not
write to the file by hand.

### The postgres backend

`state.backend: postgres` selects a PostgreSQL database instead of the file:
the DSN comes from the variable `state.dsn_env` names (default
`SIL_STATE_DATABASE_DSN`), the tables live in schema `state.schema` (default
`sil`), and `SIL_STATE_PG_CA_FILE` names a CA file when the server uses a
private CA. Every handle refuses to work until `meta.backend_state` is
`ready`, which only `sil state migrate-backend` writes.

`SIL_STATE_PG_TLS_INSECURE=1` encrypts the connection without verifying the
server certificate (libpq `sslmode=require`). Use it only when the server's CA
cannot be had, as on a managed gateway whose project CA is not handed out. The
risk: nothing stops a man in the middle, and the state login can write, so an
attacker on the path can read and change loop state and capture the password.
Only the exact value `1` turns it on, as with `SIL_OPENCLAW_PG_TLS_INSECURE`;
any other value keeps verification. Precedence:

- With `SIL_STATE_PG_CA_FILE` also set (non-empty), every handle refuses with a
  config error naming both variables: a CA file that is never checked would
  read as verification.
- It beats the DSN's `sslmode`, `sslmode=disable` included: TLS stays on.
- Over a unix socket TLS stays off, as below. A socket DSN that asks for
  `sslmode=require`, `verify-ca` or `verify-full` is still a config error, flag
  or not.

`sil state status` prints `tls: unverified` (`"tls": "unverified"` with
`--json`) while it is on, and `verified` or `off` otherwise. `sil state
migrate-backend` prints `postgres tls: unverified` while it is on, and records
`tls` in its `--json` result and its parity report either way. The variable must be set for every sil process, as the DSN is; `sil
web` passes its environment to its op thread at spawn, so restart it after a
change.

On this backend legacy and spill files import exactly as on SQLite, and
`sil state status`, `quarantine`, `export` and `migrate` work the same way.
Hooks never connect: with `state_backend: postgres` in the hook snapshot every
hook write goes to its spill file (`<legacy path>.spill/current.jsonl`), and
the next sil command imports it. `sil openclaw usage` and `rule-delivered`
also spill and exit 0 when the database cannot be reached before the insert
is sent; when the connection drops after it was sent they exit nonzero, since
the row may already be in.

### Moving state between SQLite and postgres

```
sil state migrate-backend --to postgres [--dry-run] [--json]
sil state migrate-backend --to sqlite   [--dry-run] [--json]
sil state migrate-backend --to <same> --resume
```

Stop sil web, the worker and the review timers first. The command refuses
while another process holds the worker lock, while an export has suspended
imports, or (towards sqlite) while any other `sil-state` session is connected
to the database. `--dry-run` reads both sides, copies inside a transaction it
rolls back and runs parity. It changes no state and writes only the parity report.

Towards postgres it holds `BEGIN IMMEDIATE` on the SQLite file for the whole
run, so any other writer gets busy and fails loudly. Then it:

1. marks the postgres schema `backfilling`;
2. copies every table with its ids;
3. sets the sequences;
4. runs parity, comparing row counts, a sha256 per table and the real readers
   on both sides;
5. writes `state.backend: postgres` to `config.yaml` and the hook snapshot;
6. marks the schema `ready`.

It then seals the SQLite file. Triggers refuse every write, even through a
handle opened before the run. The file is renamed to
`loop-state.sqlite.migrated-<stamp>` with mode 0400, and an empty guard
directory takes its old name, so nothing recreates a fresh database there.
Any build that opens a sealed file for writing stops with an explicit error.
Hooks spill instead.

Towards sqlite it marks the schema `draining` first, which stops postgres
writers, then copies back, runs parity and switches `config.yaml` to sqlite.
The guard directory left by the forward run is replaced; any other directory
or an existing file at that path makes it refuse.

Each step is recorded in `<state>/migrate-backend.journal.json` (mode 0600).
After a crash, rerun the command with `--resume`. Until the final switch,
the source stays authoritative: towards postgres the SQLite file stays
writable and postgres is not `ready`; towards sqlite postgres goes back to
`ready`. The parity report (`<state>/migrate-backend-report-<stamp>.json`)
holds counts and digests, never rows or the DSN. Every process needs the DSN
variable in its environment after the switch. Keep the sealed file until the
cutover is confirmed, and copy it to a second machine: one file on one host is
not a backup.

### Testing the postgres backend

The postgres tests run only when `SIL_TEST_STATE_PG_DSN` names a server they
may create and drop schemas on; without it they are skipped. CI runs them
against a `postgres:17` service container. Locally:

```sh
docker run -d --name sil-pg-test -e POSTGRES_PASSWORD=<pick one> -p 127.0.0.1:55432:5432 postgres:17
export SIL_TEST_STATE_PG_DSN='postgres://postgres:<pick one>@127.0.0.1:55432/postgres?sslmode=disable'
bun test packages/statedb
docker rm -f sil-pg-test
```

`packages/statedb/test/pg-tls.test.ts` checks `SIL_STATE_PG_TLS_INSECURE`
against a server with a self-signed certificate and runs only when
`SIL_TEST_STATE_PG_TLS_DSN` names one (no `sslmode` in it). The server's key
must belong to the postgres user, so write it inside the container:

```sh
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=sil-test -keyout server.key -out server.crt
docker run -d --rm --name sil-pg-tls -e POSTGRES_PASSWORD=<pick one> -e CRT="$(cat server.crt)" -e KEY="$(cat server.key)" \
  -p 127.0.0.1:55434:5432 --entrypoint bash postgres:18 -c 'printf "%s\n" "$CRT" > /etc/ssl/pg.crt && printf "%s\n" "$KEY" > /etc/ssl/pg.key && chown postgres /etc/ssl/pg.* && chmod 600 /etc/ssl/pg.key && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/etc/ssl/pg.crt -c ssl_key_file=/etc/ssl/pg.key'
SIL_TEST_STATE_PG_TLS_DSN='postgres://postgres:<pick one>@127.0.0.1:55434/postgres' bun test packages/statedb/test/pg-tls.test.ts
```

`packages/statedb/test/pg-socket.test.ts` connects over a unix socket and runs
only when `SIL_TEST_STATE_PG_SOCKET_DIR` names the server's socket directory.
Under Colima the host cannot connect to a socket shared out of the VM, so run it
from a Linux container that shares the server's socket directory and network:
start the server with `-v /tmp/pgsock:/var/run/postgresql`, then
`docker run --rm --network container:sil-pg-test -v /tmp/pgsock:/var/run/postgresql -v "$PWD":/repo:ro -w /repo -e SIL_TEST_STATE_PG_DSN=... -e SIL_TEST_STATE_PG_SOCKET_DIR=/var/run/postgresql oven/bun bun test packages/statedb/test/pg-socket.test.ts`.

A postgres DSN for a socket names it as `?host=/directory` or `?path=/socket`.
TLS is always off over a socket, as with libpq: `sslmode` `disable`, `allow` or
`prefer` is accepted there, and `require`, `verify-ca` or `verify-full` is a
config error, since nothing could enforce it. Over TCP, no `sslmode` means a
verified TLS connection.

## Logs

```
sil logs worker --lines 100
sil logs hook --lines 50
sil logs web
sil logs curriculum
```

Log files live at `~/.local/state/self-improvement-loop/logs/{hook,worker,web,curriculum}.log`.

A tolerant read that had to fall back to what the loop state DB already had
writes one line per store to `logs/state.log` (no `sil logs` name for it yet).

## Troubleshooting

**Hook seems to do nothing.** The hook snapshot may be stale: rerun `sil
hook-snapshot` (also runs automatically after `init`, `worlds add`, `worlds
import-kb`). Check `sil logs hook`.

**Worker never runs.** Check `sil status` for the lock state. A stale lock (worker
crashed mid-run) sits at `~/.local/state/self-improvement-loop/worker.lock`;
remove it by hand if `sil status` shows no running worker but the lock file is
old.

**`ModelNotConfigured` or `LocalityViolation`.** `llm.yaml` has no model set for a
role, or a world is `llm: local` but its configured model is not in
`local_models`. Both are fail-loud by design: fix `llm.yaml`, do not add a
fallback.

**Provider errors.** `sil status` prints the provider's reachability for each
world. A `claude-cli` endpoint needs the `claude` binary on `PATH`; an `openai`
endpoint needs its `base_url` reachable and `api_key_env` set.

**`/learn` says the lesson is not recorded yet.** A project artifact on a branch
is registered only after the branch is merged and the merge check passes. Pull
the default branch locally if you merged remotely, then ask the agent to run
the pending register command.

**`sil sync needs git 2.46 or newer (found X.Y.Z)`.** The git on this machine is
too old for sync. `sil sync enable` and `sil sync now` print this and exit 1
without changing anything. The worker records it as the world's blocked pull
on every pass (`sil status`, `sil sync status`, `sil logs worker`) and runs no
sync step: nothing is exported, pushed, fetched or pulled until git is
upgraded. The rest of the pass still runs. Upgrade git (`brew install git`,
or your distribution's package), make sure the new binary is first on the
`PATH` the worker runs with (under launchd that is the plist's `PATH`, not
your shell's; `/usr/bin/git` from the Xcode tools can be older), then restart
the worker, which reads the version once per process. The next pass clears
the error.

**Curriculum keeps gating a pattern out.** `sil curriculum plan --world <w>`
prints the reason per pattern with no model calls. `sil curriculum run --world <w>`
(no `--apply`) does the same after a real draft, without staging anything.

### The critic or drafter fails with "returned empty content"

The model is a reasoning model and spent the whole `max_tokens` budget on its
hidden reasoning (the error names the `finish_reason` and the reasoning token
count). Give the endpoint in `llm.yaml` an `extra_body` that the proxy forwards
to the provider, for example:

```yaml
endpoints:
  - name: litellm
    kind: openai
    base_url: https://litellm.example
    api_key_env: LITELLM_API_KEY
    extra_body:
      reasoning_effort: low      # or: thinking: { type: disabled }
```

`extra_body` is merged into every chat request last, so it can also raise
`max_tokens`. Measured on `zai/glm-5.3-flash` through LiteLLM: without it a
critic call burned 3994 reasoning tokens and returned nothing after 110 s; with
`reasoning_effort: low` the same call answers in a few seconds.

A `claude-cli` endpoint has no `extra_body` (that only reaches an `openai`
endpoint's request body). Its own reasoning knob is the endpoint's `effort`
field (`low`, `medium`, `high`, `xhigh` or `max`), passed as `--effort <level>`. A
nested `claude -p` call spends 10k to 22k output tokens on hidden thinking at
around 100 tokens/s and can exceed `timeout_s` before it ever answers; setting
`effort: low` cuts that budget. Every `claude-cli` call also runs with
`--no-session-persistence`, `--strict-mcp-config` and `--tools ""`, so a
nested run does not load the parent's tools or MCP servers and the hook does
not later reflect on the critic's own session.

### The proxy answers HTTP 524 or the call takes longer than 100 s

A Cloudflare tunnel in front of LiteLLM cuts requests at 100 s. Pick a model
that answers the critic prompt well inside that window (measured: a non
reasoning 14B model in 23 s, `claude-cli` sonnet in about 80 s, a reasoning
model that hides 4000 tokens of thinking never). Verify that a reasoning knob in
`extra_body` reaches the provider by reading `reasoning_tokens` in the error
message; if it does not move, the proxy is dropping the parameter.

