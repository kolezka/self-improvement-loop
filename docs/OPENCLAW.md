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
`sil-config.json`. Entry config wins over the file. Keys you added to the entry
config yourself are kept.

- `--agents` is the hook allowlist. When empty, the plugin injects nothing and
  spawns nothing. The review page does not depend on this list.
- `--enable` sets `plugins.entries."self-improvement-loop".enabled`, its
  `config`, `hooks.allowConversationAccess: true` and, for a
  world with `skills_link_dir`, adds that dir's real path to
  `skills.load.allowSymlinkTargets`. Both edits go in one write with one backup,
  `openclaw.json.sil-bak`. Nothing else in `openclaw.json` is touched, in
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
  `sil openclaw scan --agents <ids> --max-age-hours 24`. A session that never
  ends still gets reflected.
- `sil-deliver.timer`: every 2 minutes, `sil openclaw deliver --world <world>`.
  The worker service also runs it after each pass (`ExecStartPost`), so an
  accepted lesson reaches the agent within minutes.

Every unit reads `EnvironmentFile=%h/.config/sil/env` (mode 600). Put
`LITELLM_API_KEY` and `SIL_REDACTION_PATTERNS` there. A missing file fails the
unit instead of running without a model key or without redaction.

## Sessions in, reflections out

`session_end` runs `sil openclaw enqueue --session <id> --agent <id> --ended`,
detached, with `--unavailable <reason>` when the gateway reports that the ended
transcript is not available. `enqueue` reads the session from
`<state-dir>/agents/<agent>/agent/openclaw-agent.sqlite`, checks the table
layout first, decodes every event and writes a JSONL transcript the worker
reads like any other. A row that does not decode sends the session to the
failed bucket with the reason, and nothing half written is left behind.

A cold-archived session, or one the gateway reports as unavailable, is
retired as `done` with the reason. It carries the agent workspace as its `cwd`
and the world that owns it. A session that is unavailable now but later shows
events is queued again by the next scan.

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
  and a real directory already at that path is refused. The dir should be one
  of the gateway's `skills.load.extraDirs`. The gateway skips a symlinked skill
  that resolves outside its root unless the real target is in
  `skills.load.allowSymlinkTargets`, which is what `install --enable` adds.
- `skill_inventory_dirs`: read only. Every `<dir>/<name>/SKILL.md` counts as an
  installed skill, so the critic suggests changing an existing skill instead of
  drafting a duplicate. sil never writes there. Workshop learned skills stay
  owned by Workshop.

The gateway's skill watcher picks a new link up on the next turn.

## Review

In the OpenClaw Control UI, open **Pages > Self-improvement** to view the
queue, inspect a proposal and its diff, and accept or reject a staged skill.
The page calls `plugins.sessionAction` on the gateway, which checks the
caller's scopes before running the action.

| Session action | Required scope | sil operation |
| --- | --- | --- |
| `review.queue` | `operator.read` | `review.queue` |
| `review.detail` | `operator.read` | `review.detail` |
| `review.diff` | `operator.read` | `review.diff` |
| `review.accept` | `operator.write` | `skill.accept` |
| `review.reject` | `operator.write` | `skill.reject` |

Accept includes the reviewed state digest, so a proposal that changed since
it was opened must be reviewed again. With read access only, the page disables
accept and reject.

Screenshots from a sandbox pilot on OpenClaw 2026.11.5: the queue, a staged
rule with its diff, and the page after accept.

![Review queue](images/openclaw/review-page.png)
![Proposal detail and diff](images/openclaw/review-detail.png)
![Queue after accept](images/openclaw/review-accepted.png)

Run `sil web --token` on the gateway host. The scheduled web service uses
`--token` when installed with `--openclaw-agents`. The gateway plugin calls
`sil web` on `127.0.0.1:<webPort>` and reads `tokenFile` for each action. If
`tokenFile` is not set or the file cannot be read, the action fails without
contacting `sil web`. Errors from `sil web` appear in the page.

### Skills and rules

**Pages > Skills and rules** lists every artifact the loop serves to the
agent, with the scorecard the worker keeps for each one: uses in the last 30
days, the critic's helpful and misfired verdicts on the agent's sessions, human
votes, how often the failure came back, and the failure rate before promotion,
since promotion and since the last revision. From those numbers the scorecard
proposes `keep`, `refine` or `retire-candidate` with a reason. Flagged rows
come first.

For a live artifact the page can:

- record your own good or bad vote, with a note;
- draft a refine proposal, optionally with an instruction for the drafter;
- stage its retirement.

Refine and retire only stage a proposal. It then waits on the Self-improvement
page like any other, and nothing changes until someone accepts it there.
**Rebuild scores** recomputes the scorecards now instead of after the next
worker pass.

| Session action | Required scope | sil operation |
| --- | --- | --- |
| `artifacts.list` | `operator.read` | `router.inventory` |
| `artifacts.preview` | `operator.read` | `artifacts.preview` |
| `artifacts.vote` | `operator.write` | `feedback.add` |
| `artifacts.refine` | `operator.write` | `artifacts.refine` |
| `artifacts.retire` | `operator.write` | `router.retire` (the plugin adds `confirm: true` after the page's confirm dialog) |
| `artifacts.rebuild` | `operator.write` | `artifacts.rebuild` |

Use standalone `sil web` for the remaining console views (reflections, queue,
logs, models).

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
| `sil openclaw install [--world] [--agents] [--enable]` | copy the plugin, write its config, optionally enable it |
| `sil openclaw status [--json]` | install state, skill grant, session and queue counts per agent store; exit 1 if a store cannot be read |
| `sil openclaw scan --agents <ids> [--max-age-hours n]` | queue sessions from the SQLite stores |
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
