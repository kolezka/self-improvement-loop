# OpenClaw integration

The loop runs for a whole OpenClaw agent, not only for Claude Code. Sessions
that run on the gateway go into the same queue, the same reflections and the
same review UI. Accepted rules and lessons reach the agent on every turn, and
accepted skills land in a skill dir the gateway loads.

This page covers OpenClaw 2026.9.4 and later (the SQLite session store and the
plugin SDK hooks). The older file based path, with JSONL transcripts and a
managed block in `AGENTS.md`, is described under "Legacy path" at the end.

Not yet verified on a live gateway: plugin loading, the Control UI tab
(`registerControlUiDescriptor` is not in the public docs, so the plugin skips
the tab with one log line when the gateway lacks it), the request scope
accessor, and the store's `meta` table. Check these before a pilot.

## The pieces

| Job | Where it runs | What it does |
| --- | --- | --- |
| Reflections | `session_end` hook, `sil openclaw scan` timer | queues the session from the agent's SQLite store |
| Rules and lessons | `before_prompt_build` hook | reads one cache file written by `sil openclaw deliver` |
| Skills | `sil review` accept | links the skill into `skills_link_dir` |
| Review | Control UI tab, standalone `sil web` | the tab is read only; accept and reject on the standalone page |
| Privacy | critic | redacts the evidence pack before it reaches the model |

## Install

```
sil openclaw install --world <world> --agents software-factory \
  --gateway-origin https://gateway.example --enable
sil openclaw status
```

`install` copies the plugin to `~/.openclaw/extensions/self-improvement-loop/`
with a `sil-config.json` that records `sil`, `world`, `agents`, `cacheFile`,
`webPort` (from `web.port` in the sil config), `tokenFile` and
`gatewayOrigin`. Plugin config in `plugins.entries.self-improvement-loop.config`
overrides any of them.

- `--agents` is the allowlist. It defaults to none, and with none the plugin
  injects nothing and spawns nothing. Install says so.
- `--gateway-origin` is the gateway's own origin. Without it every write
  through the gateway is refused with 403.
- `--enable` sets `plugins.entries."self-improvement-loop".enabled` and, for a
  world with `skills_link_dir`, adds that dir's real path to
  `skills.load.allowSymlinkTargets`. Both edits go in one write with one backup,
  `openclaw.json.sil-bak`. Nothing else in `openclaw.json` is touched, in
  particular not `skills.load.extraDirs`.

The plugin needs conversation access for `session_end` to carry the ended
transcript (`allowConversationAccess: true` on its entry) and prompt injection
left on for `before_prompt_build`. Restart the gateway after install.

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

The plugin serves the console under `/plugins/self-improvement-loop/` with
gateway auth and proxies it to `sil web` on `127.0.0.1:<webPort>`, adding the
web token from `tokenFile`. A missing token file is a 503 with the reason.
`sil schedule install --openclaw-agents ...` starts `sil web --token` so the
file exists; a hand-started loopback `sil web` without `--token` mints none.

Inside the Control UI tab the console is read only: every write in the console
refuses before it sends, and the accept, reject, retire and curation controls
are hidden. The header links to the standalone review page.

The proxy itself allows GET and HEAD. Any other method passes only when all of
these hold, else it is a 403 with the reason:

- `gatewayOrigin` is configured and the request's `Origin` matches it exactly.
- The request is not from a frame (`Sec-Fetch-Dest: iframe` is refused) and the
  body is `application/json`.
- The gateway confirms `operator.write` for the caller through its request
  scope accessor. The raw `x-openclaw-scopes` header is never trusted. A
  gateway without the accessor refuses every write and logs that once.

Until the accessor is confirmed on the pilot gateway, accept and reject from a
local `sil web`.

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
| `sil openclaw install [--world] [--agents] [--gateway-origin] [--enable]` | copy the plugin, write its config, optionally enable it |
| `sil openclaw status [--json]` | install state, skill grant, session and queue counts per agent store; exit 1 if a store cannot be read |
| `sil openclaw scan --agents <ids> [--max-age-hours n]` | queue sessions from the SQLite stores |
| `sil openclaw enqueue --session <id> --agent <id> [--ended] [--unavailable <reason>]` | queue one session |
| `sil openclaw deliver --world <w>` | write the plugin's delivery cache |
| `sil openclaw delivered --world <w> --session <id> --lessons <a,b>` | count a delivery once per session |
| `sil openclaw usage --world <w> --session <id> --skill <name>` | record one skill read |

`OPENCLAW_CONFIG_DIR` (or `OPENCLAW_HOME`) moves the OpenClaw dir;
`OPENCLAW_WORKSPACE_DIR` overrides the workspace.

## Limits

- The review tab cannot accept or reject until the scope accessor is verified.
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
