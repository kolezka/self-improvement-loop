# OpenClaw integration

The loop runs for a whole OpenClaw agent, not only for Claude Code. Sessions
that run on the gateway go into the same queue, the same reflections and the
same review UI. Accepted rules and lessons reach the agent on every turn, and
accepted skills land in a skill dir the gateway loads.

The native Control UI page was tested on OpenClaw 2026.11.5. The SQLite
session store and plugin hooks date from OpenClaw 2026.9.4. For earlier
versions, see "Legacy path" for JSONL transcripts and the managed block in
`AGENTS.md`.

## The pieces

| Job | Where it runs | What it does |
| --- | --- | --- |
| Reflections | `session_end` hook, `sil openclaw scan` timer | queues the session from the agent's SQLite store |
| Rules and lessons | `before_prompt_build` hook | reads one cache file written by `sil openclaw deliver` |
| Skills | `sil review` accept | links the skill into `skills_link_dir` |
| Review | Control UI and standalone `sil web` | view, accept, or reject staged skills |
| Privacy | critic | redacts the evidence pack before it reaches the model |

## Install

```
sil openclaw install --world <world> --agents software-factory --enable
sil openclaw status
```

`install` copies the built plugin to
`~/.openclaw/extensions/self-improvement-loop/` and adds `sil-config.json`.
Release bundles include the plugin. From a source checkout, run `bun run build`
first. The config sets `sil`, `world`, `agents`, `cacheFile`, `webPort` (from
`web.port` in the sil config), and `tokenFile`. With `--enable` the same values
also go into `plugins.entries.self-improvement-loop.config` in `openclaw.json`,
because `openclaw plugins install` replaces the plugin dir and drops
`sil-config.json`. Entry config wins over the file. Only keys the plugin
manifest's `configSchema` defines are kept: the schema rejects any other key,
so legacy keys such as `reflect`, `sync`, `bootstrapFile` and `stateDir` are
dropped on upgrade.

- `--agents` is the hook allowlist. When empty, the plugin injects nothing and
  spawns nothing. The review page does not depend on this list.
- `--enable` sets `plugins.entries."self-improvement-loop".enabled`, its
  `config`, `hooks.allowConversationAccess: true` and, for a
  world with `skills_link_dir`, adds that dir's real path to
  `skills.load.allowSymlinkTargets`. Both edits go in one write with one backup,
  `openclaw.json.sil-bak`. The backup is written only when none exists, so it
  stays the config from before the first sil install; delete it to take a new
  one. Both files keep the permission bits of the original `openclaw.json`.
  `openclaw.json` is written before the plugin is copied, so a refused write
  leaves no plugin copy. Nothing else in `openclaw.json` is touched, in
  particular not `skills.load.extraDirs`.

The plugin needs conversation access (`hooks.allowConversationAccess: true` on
its entry, set by `--enable`) for `session_end` and `before_prompt_build`, and
prompt injection left on. Restart the gateway after install. When
upgrading the plugin, remove the old gateway origin override from its
`openclaw.json` config before restarting.

## Schedule

```
sil schedule install --systemd --web \
  --openclaw-agents software-factory --openclaw-world <world>
```

On top of the worker timer and the web service this writes:

- `sil-openclaw-scan.timer`: every 10 minutes,
  `sil openclaw scan --agents <ids> --max-age-hours 24 --world <world>`, so
  gateway sessions land in the gateway world, not the catch-all. A session that never
  ends still gets reflected.
- `sil-deliver.timer`: every 2 minutes, `sil openclaw deliver --world <world>`.
  The worker service also runs it after each pass (`ExecStartPost`), so an
  accepted lesson reaches the agent within minutes.

The web service writes its stdout to the web log, so `sil web` prints the
token in the URL only when stdout is a terminal. Under a supervisor it prints
the URL without the `#<token>` fragment and names the token file. `logs.tail`
and the console log stream also blank a token-shaped URL fragment. Releases
before this change printed the token into the web log, where any console
reader (read-only gateway operators included) could see it. On an existing
install, rotate it: delete `web-token` in the sil state dir and restart the web
service.

Every unit reads `EnvironmentFile=%h/.config/sil/env` (mode 600). Put
`LITELLM_API_KEY` and `SIL_REDACTION_PATTERNS` there. A missing file fails the
unit instead of running without a model key or without redaction.

## Sessions in, reflections out

`session_end` runs `sil openclaw enqueue --session <id> --agent <id> --ended`,
detached, with `--unavailable <reason>` when the gateway reports that the ended
transcript is not available. `enqueue` reads the session from
`<state-dir>/agents/<agent>/agent/openclaw-agent.sqlite`, checks the table
layout first, decodes every event and writes a queue entry. A row that does not
decode sends the session to the failed bucket with the reason.

OpenClaw's store is the only copy of the transcript. The entry holds
`openclaw://<agent>/<session>` as its `transcript_path` and the store's update
time, and the worker and the queue view read the store when they need the
transcript. A session OpenClaw deleted in the meantime (it deletes subagent and
cron sessions when they end) is read from OpenClaw's own archive,
`session_transcript_archives`, for as long as `session.maintenance` keeps it
(`resetArchiveRetention`). After that the session is retired as `done` with the
reason, so the worker has to keep up with the queue. A store that cannot be read
leaves its sessions pending and uses up none of their attempts.

Up to 1.12.7 sil wrote each session to
`<sil state dir>/openclaw/transcripts/<agent>/<session>.jsonl`. Nothing reads
or writes that directory now, and entries that name a file in it are read from
the store. Delete the directory once no older sil runs on the host.

OpenClaw moves the events of a session that was idle for
`session.maintenance.coldStorage.afterDays` to cold storage and leaves empty
rows behind. sil reads such a session from its archives, either
`agents/<agent>/sessions/cold/<sha256>.jsonl.zst` or the store itself, and
checks their size and checksum first. With files, sil has to run on the gateway
host as a user that may read that directory.

A session the gateway reports as unavailable is retired as `done` with the
reason. It carries the agent workspace as its `cwd`
and the world that owns it. A session that is unavailable now but later shows
events is queued again by the next scan.

### Postgres session store

OpenClaw 2026.11 can keep agent sessions in Postgres
(`storage: { engine: "postgres" }` in `openclaw.json`). Each agent then gets a
schema `openclaw_agent_<hex>` with the same tables as the SQLite store, and the
file at `agents/<agent>/agent/openclaw-agent.sqlite` shrinks to a stub whose
`openclaw_engine_anchor` table names that schema. sil opens the file first:
an anchor with engine `postgres` sends `scan`, `enqueue` and `status` to the
schema it names; any other file is read as SQLite, as before. The schema name
must match `openclaw_agent_<lowercase hex>` or the store is refused.

OpenClaw can leave an older schema of the same agent behind, so before reading
sil also checks that the schema belongs to the anchor: its `schema_meta`
`primary` row must name the agent, and its `openclaw_schema_meta` `agent` row
must carry the anchor's `store_id`. A schema that fails either check is an
error for that agent ("records store ..., but the anchor names ..."), never a
quiet empty store.

| Variable | Meaning |
| --- | --- |
| `OPENCLAW_DATABASE_DSN` | the `postgres://` URL, the same variable the gateway reads |
| `SIL_OPENCLAW_PG_DSN_ENV` | read the DSN from this variable instead |
| `SIL_OPENCLAW_PG_CA_FILE` | PEM file of the CA that signed the server certificate |
| `SIL_OPENCLAW_PG_TLS_INSECURE=1` | encrypt, but do not verify the server certificate |

Without a DSN a Postgres-anchored agent is an error in `status` and `scan`
(exit 1), and `enqueue` exits 2. It is never reported as an empty store. The
DSN is never printed: driver errors are passed on with it and its password
removed.

TLS: sil verifies the server certificate and host name by default, even when
the DSN says `sslmode=require`, which in libpq means "encrypt, never verify".
A managed Postgres with a private CA needs `SIL_OPENCLAW_PG_CA_FILE`. Use
`SIL_OPENCLAW_PG_TLS_INSECURE=1` only if the CA cannot be obtained; it accepts
any certificate, so anyone on the path can read the transcripts. A DSN with
`sslmode=disable` connects without TLS.

sil only reads. The connection starts with
`default_transaction_read_only=on`, sets `SET SESSION CHARACTERISTICS AS
TRANSACTION READ ONLY`, and reads each session in one `READ ONLY REPEATABLE
READ` transaction. Give it its own login that cannot write anyway:

```sql
CREATE ROLE sil_reader LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE openclaw TO sil_reader;
-- once per agent schema:
GRANT USAGE ON SCHEMA openclaw_agent_416b4a95c3474bd6 TO sil_reader;
GRANT SELECT ON openclaw_agent_416b4a95c3474bd6.transcript_events,
  openclaw_agent_416b4a95c3474bd6.session_windows,
  openclaw_agent_416b4a95c3474bd6.session_transcript_active_events,
  openclaw_agent_416b4a95c3474bd6.session_transcript_cold_archives,
  openclaw_agent_416b4a95c3474bd6.session_transcript_cold_archive_chunks,
  openclaw_agent_416b4a95c3474bd6.session_transcript_archives,
  openclaw_agent_416b4a95c3474bd6.schema_meta,
  openclaw_agent_416b4a95c3474bd6.openclaw_schema_meta
  TO sil_reader;
```

`schema_meta` and `openclaw_schema_meta` are read for the identity check above.
A role granted only the transcript tables makes that agent an error
("... has no SELECT grant on it") until both grants are added. No session is
marked failed, so the first scan after the grant reads them. The same goes for
`session_transcript_archives` and `session_transcript_cold_archive_chunks` when
those tables exist.

A role without `USAGE` on the schema sees no columns, and `status` reports the
schema as missing or not granted. A schema OpenClaw adds for a new agent needs
its own grants.

## Rules and lessons in

`sil openclaw deliver --world <w>` writes
`<sil state dir>/openclaw/delivery-<w>.json`:

```
{ "version": 1, "world": "<w>", "generated_at": "...", "rules": "...",
  "lessons": [{ "id": "...", "text": "..." }] }
```

`before_prompt_build` reads that one file and nothing else: no network, no
model. Rules go into `appendSystemContext` and lessons into `prependContext`.
The gateway caps each system contribution at a quarter of the model window, so
the cache uses the same budget as the legacy block (4000 characters, rules
first, `(rules trimmed by sil)` when rules alone do not fit). A missing cache
logs once; a malformed one logs every time. Either way the turn goes on without
sil context.

A lesson counts as delivered once per session, not once per turn. The first
turn of a session spawns `sil openclaw delivered`, which keeps a receipt per
session under `<sil state dir>/openclaw/delivered/`. The receipt is written
before the counter, so a crash between the two can only miss a count, never
count twice. Five deliveries archive a lesson, as on Claude Code.

For promoted managed rules, the cache also lists revisions of complete bullets
that fit the budget. The prompt hook records which revisions it supplied, at the
turn's timestamp. Artifacts counts distinct sessions with receipts for the
currently accepted revision. A receipt does not prove that the model used the
rule or that the model request finished. Missing receipts are unavailable, not
zero; old caches and legacy workspace injection do not record them.

The recurrence rate windows count distinct reflected sessions with session IDs,
including recorded no-hit runs in the denominator. The separate 30-day Recurred
count keeps legacy reflections without session IDs as individual observations;
they do not enter the rate windows. Neither metric requires a delivery receipt.

Rule receipts are in the loop state database. `sil state export --legacy-paths`
can export them to `<sil state dir>/openclaw/rule-deliveries.jsonl` for
`sil state migrate` to reimport. The `sil export` migration bundle does not carry
the receipt stream; copying only that bundle cannot rebuild delivery counts.

## Skills

A world gets two config keys in `config.yaml`:

```
worlds:
  - name: synergy
    skills_link_dir: ~/.openclaw/skills-live
    skill_inventory_dirs:
      - ~/.openclaw/skills-live
      - ~/.openclaw/agents/software-factory/agent/workshop-skills
```

- `skills_link_dir`: an accepted skill is symlinked here instead of into the
  Claude config dir. Retire removes the link, `sil artifacts relink` repairs it,
  and a real directory already at that path is refused. Worlds may share one
  link dir: a link there that resolves into another world's skills is never
  replaced on accept or removed on retire, the accept is refused instead. The dir should be one
  of the gateway's `skills.load.extraDirs`. The gateway skips a symlinked skill
  that resolves outside its root unless the real target is in
  `skills.load.allowSymlinkTargets`, which is what `install --enable` adds.
- `skill_inventory_dirs`: read only. Every `<dir>/<name>/SKILL.md` counts as an
  installed skill, so the critic suggests changing an existing skill instead of
  drafting a duplicate. sil never writes there. Workshop learned skills stay
  owned by Workshop.

The gateway's skill watcher picks a new link up on the next turn.

### What the host already has

The Artifacts pane has a second panel, "Already on this host". It lists skills
the gateway loads that sil did not promote, read only. On a gateway world
(`skills_link_dir` set) the sources are `skill_inventory_dirs`, the
`skills.load.extraDirs` in `openclaw.json` (minus `skills_link_dir`, which is
sil's), `<workspace>/skills`, `<openclaw dir>/plugin-skills`, and the
workspace `AGENTS.md` as one rules row. A gateway world never reads
`~/.claude`. Rows already in the ledger are left out. A dir that is missing
adds nothing; one that exists but cannot be read is an error, not an empty
list. The list stops at 2000 rows and says so. Uses in 30 days come from the
`sil openclaw usage --skill` records the gateway hook writes. Preview takes a ref from the current list,
never a path. Votes go through `feedback.add`; refine, retire and delete are
not offered, because sil does not own these files.

### Skill patches

A skill the host already has can still get a proposed fix, as a
`skill-patch`, when it comes from a git repo the world names:

```yaml
patch_repo:              # optional; absent means the feature is off
  path: ~/synergy-brain  # checkout sil reads; never fetched, checked out or written
  label: synergy-brain
  root: skills/          # default
```

`sil skill-patch stage --world <w> --target skills/<name>/SKILL.md --file
<revised file> --rationale <text>` takes the full revised file. sil reads the
target at the repo's HEAD, refuses a copy in `skill_inventory_dirs` that no
longer matches it (a stale mirror), computes the unified diff and stages it as
a JSON record on `curriculum/<world>/patch-<name>`. A drafter hook that stages
patches from votes and critic findings is not built yet.

`sil review show <pattern> --world <w> --json` prints:

```json
{
  "pattern": "patch-qa-bounce", "type": "skill-patch", "reviewed_state": "<sha256>",
  "patch": {"repo": "synergy-brain", "target_path": "skills/qa-bounce/SKILL.md",
            "base_commit": "<sha>", "base_blob": "<blob id>", "diff": "<unified diff>"},
  "rationale": "...", "evidence": [], "world": "...", "branch": "...", "status": "staged", "staged_at": "..."
}
```

`--diff` prints only the unified diff. Stage, show and accept all check the
same rules: the target is a normalized path under `root` that exists at
`base_commit`; `base_blob` is its blob there; the diff edits that one file in
place (no rename, mode change, binary hunk or /dev/null side) and applies
cleanly. `reviewed_state` covers `base_blob` and the diff, so a restaged patch
needs a fresh review.

sil never opens the pull request and holds no GitHub token. A separate tool
(on Synergy, `synergy-maint sil apply`) reads the JSON, applies the diff in its own checkout and opens the PR. After a
human merges it, that tool runs `sil review accept`, which only records the
patch as promoted in the ledger. It writes nothing to `skills_link_dir` and
nothing in the patch repo. `sil review reject` works as for any proposal.

## Console

In the OpenClaw Control UI, open **Pages > Self-improvement**. The page runs
the whole sil web console, with every view: overview, queue, reflections, logs,
review, artifacts, loop, models and worlds. It renders inside a shadow root, so
its styles and the Control UI's styles do not mix.

Every console request goes through `plugins.sessionAction` on the gateway,
which checks the caller's scopes before the plugin forwards it to `sil web`.
The plugin registers four actions:

| Session action | Required scope | Carries |
| --- | --- | --- |
| `sil.get` | `operator.read` | ops whose tier is `read`, as GET with a query |
| `sil.post` | `operator.write` | every other op that is not installation-wide, as POST JSON |
| `sil.adminGet` | `operator.admin` | installation-wide reads, as GET with a query |
| `sil.admin` | `operator.admin` | installation-wide writes, as POST JSON |

The plugin reads the tier of each op from `/api/ops` and refuses an op sent
through the wrong action, so a read-only caller cannot reach a write by
picking a different action.

Every op also has an entry in a world policy table (`OP_POLICY` in
`apps/openclaw-plugin/src/contract.ts`); an op without one is refused:

| Policy | Ops | Rule |
| --- | --- | --- |
| world | review, router, reflections, aliases, artifacts, curriculum, lessons browse/list/projects/context, console pages, `loop.run`, `llm.status`, `history.series`, `feedback.add` | `world` must be present and equal the plugin's `world` |
| filtered | `worlds.list`, `config.get`, `queue.list` | forwarded, then the reply keeps only the plugin's world |
| session | `queue.detail`, `queue.skip` | the session's queue entry must belong to the plugin's world; `queue.skip` checks it with `queue.detail` first |
| lessonKey | `lessons.get`, `lessons.locate`, `lessons.history`, `lessons.receipt` | the world inside the encoded lesson key must match |
| mutation | `lessons.capture`, `lessons.edit`, `lessons.setImportant`, `lessons.acknowledgeSource`, `lessons.purge` | the envelope's key and scope world must match |
| installation | `health.*`, `logs.tail`, `worker.status`, `queue.clear`, `queue.unclear`, `config.set`, `llm.*` except `llm.status`, `lessons.store`, `console.bootstrap` | `operator.admin` only |

Any `world` field, at any depth, that names another world is refused, and so
are arguments nested more than 32 levels deep. A refused request never
reaches `sil web`.

Without `operator.admin` the console shows a gateway error where it needs an
installation-wide op: the overview's health, the worker status, the live log,
the models and worlds editors, clearing the queue and the curated lessons
store.

A write that times out after 180 seconds reports that sil web did not answer
and that the write may have been applied. Check the state before retrying.

With read access only, the console runs read-only and disables its write
buttons. Accept still carries the reviewed state digest, so a proposal that
changed since it was opened must be reviewed again.

The live log tail polls `logs.tail` every two seconds instead of holding a
stream open, because a session action returns one reply. Every poll asks for
the same 2000 lines, so each tail overlaps the last; the first shows the last
200.

`config.get` returns `config.yaml` to anyone with `operator.read`, with its
`worlds` list cut down to the plugin's world. The other settings are
installation-wide paths and settings, not keys. Editing it needs
`operator.admin` and goes through `sil.admin`. The saved config must hold
exactly one world, the plugin's own. The plugin reads `config.yaml` again,
swaps in that one world entry, keeps every other world as it is, and replies
with the saved config cut down to the plugin's world. The top-level settings
(`promotion`, `worker`, `alias_semantic`) apply to every world. The `web`
section cannot change through the gateway, because it is how the plugin
reaches `sil web`; change it with standalone `sil web` or the sil CLI.

Screenshots of the console mounted in a Control UI stand-in, on a real local
`sil web`:

![Console overview](images/openclaw/console-overview.png)
![Console review](images/openclaw/console-review.png)

Run `sil web --token` on the gateway host. The scheduled web service uses
`--token` when installed with `--openclaw-agents`. The gateway plugin calls
`sil web` on `127.0.0.1:<webPort>` and reads `tokenFile` for each request. If
`tokenFile` is not set or the file cannot be read, the request fails without
contacting `sil web`. Errors from `sil web` appear in the console.

## Redaction

`SIL_REDACTION_PATTERNS=<file>` points at a JSON list of
`[name, source, flags]` entries. Flags must include `g`, and a source is at
most 512 characters. When set, every string in the evidence pack is redacted
to `<REDACTED:name>` before the critic model sees it, followed by sil's
built in secret detector. An unloadable file fails the reflection instead of
sending the pack unredacted.

The patterns are trusted operator config, but the text they run over is not. A
pattern with catastrophic backtracking can stall a reflection on crafted input:
keep them anchored and free of nested quantifiers.

## Transcripts

Nothing in the worker or the critic knows about OpenClaw. `@sil/transcript`
detects the format from the first record of the file and translates OpenClaw
records into the Claude Code shape:

- `message.role` `user` / `assistant` / `toolResult` become `user` / `assistant`
  records with `text`, `tool_use` and `tool_result` blocks.
- `exec` is renamed to `Bash`, so bash and test-command detection keeps working.
- A `read` of any `<dir>/<name>/SKILL.md` (`skills/`, `skills-live/`, Workshop) is renamed to a `Skill` tool call, so
  skill usage is counted. The call is renamed, not duplicated: one tool call
  stays one tool call in the evidence counts.
- `thinking` blocks, `model_change`, `thinking_level_change` and `custom`
  records are dropped. They carry no evidence.

## Worlds

A session maps to a world by its `cwd`, taken from the transcript header, using
the same longest-prefix match as Claude Code. A session with no header (or an
agent that never left the workspace) falls back to the workspace dir, which
normally lands in the catch-all world. `--world <name>` forces one instead.

A forced world is checked once, at enqueue: `sil openclaw scan --world <name>`
or `sil openclaw enqueue --world <name>` with a name that is not in
`config.yaml` is refused there with `unknown world: "<name>"`, and nothing is
queued. The queue entry then carries `world_forced: true`, and the worker
honors that world without re-checking that it owns the session `cwd`. A world
removed from the config after enqueue still fails the entry at reflect time
(`failed: unknown world`).

## Commands

| Command | What it does |
| --- | --- |
| `sil openclaw install [--world] [--agents] [--enable] [--sil <path>]` | copy the plugin, write its config, optionally enable it; `--sil` sets the absolute command the plugin runs (for example a wrapper that loads `~/.config/sil/env`, since `session_end` runs sil in the gateway's environment) |
| `sil openclaw status [--json]` | install state, skill grant, session and queue counts per agent store; exit 1 if a store cannot be read |
| `sil openclaw scan --agents <ids> [--max-age-hours n]` | queue sessions from the agent stores (SQLite or Postgres) |
| `sil openclaw enqueue --session <id> --agent <id> [--ended] [--unavailable <reason>]` | queue one session |
| `sil openclaw deliver --world <w>` | write the plugin's delivery cache |
| `sil openclaw delivered --world <w> --session <id> --lessons <a,b>` | count a delivery once per session |
| `sil openclaw usage --world <w> --session <id> --skill <name>` | record one skill read |

`OPENCLAW_CONFIG_DIR` (or `OPENCLAW_HOME`) moves the OpenClaw dir;
`OPENCLAW_WORKSPACE_DIR` overrides the workspace.

## Limits

- The review does not record which gateway user accepted.
- Lessons do not cross hosts: a Mac world and the gateway world keep separate
  lessons.
- No chat widget in v1.

## Legacy path (OpenClaw before 2026.9.4)

Older gateways keep JSONL transcripts and have no `before_prompt_build`.
`sil openclaw scan` without `--agents` reads the JSONL files, and
`sil openclaw sync` writes rules and lessons into a managed block in
`<workspace>/AGENTS.md` between `<!--sil:start-->` and `<!--sil:end-->`. On
2026.9.4 or later `sync` still works but prints a deprecation line: the per
turn hook replaces it, and writing into `AGENTS.md` bypasses review of the
agent's own files.

## Screenshots

The console on a real OpenClaw 2026.11.5 gateway (lab container, world `pilot`,
commit 552d949). The Control UI around it is in Polish.

| View | Screenshot |
| --- | --- |
| Control UI nav with **Self-improvement** | ![nav](images/openclaw/gateway/01-control-ui-nav-self-improvement.png) |
| Overview | ![overview](images/openclaw/gateway/02-overview.png) |
| Queue | ![queue](images/openclaw/gateway/03-queue.png) |
| Reflections | ![reflections](images/openclaw/gateway/04-reflections.png) |
| Reflection detail | ![reflection detail](images/openclaw/gateway/04b-reflection-detail.png) |
| Logs, live tail | ![logs](images/openclaw/gateway/05-logs.png) |
| Review, nothing staged | ![review](images/openclaw/gateway/06-review.png) |
| Artifacts | ![artifacts](images/openclaw/gateway/08-artifacts.png) |
| Artifact scorecard columns | ![scorecard](images/openclaw/gateway/09a-artifact-scorecard-columns.png) |
| Artifact preview | ![preview](images/openclaw/gateway/09b-artifact-preview.png) |
| Loop | ![loop](images/openclaw/gateway/10-loop.png) |
| Models (endpoint unreachable from the lab container) | ![models](images/openclaw/gateway/11-models.png) |
| Worlds | ![worlds](images/openclaw/gateway/12-worlds.png) |
| Overview, light theme | ![light theme](images/openclaw/gateway/13-overview-light-theme.png) |
