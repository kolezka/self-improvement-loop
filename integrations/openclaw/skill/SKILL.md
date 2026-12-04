---
name: self-improvement-loop
description: Use when working with the self-improvement loop from OpenClaw - checking what sil delivers into your context, queueing sessions for reflection, listing reflections or lessons, or rating a staged artifact with good/bad feedback.
---

# self-improvement-loop (OpenClaw)

Background reflection on sessions. It promotes a lesson seen three times into
an artifact (skill, hook, rule or agent), tracks whether that artifact gets
used, and feeds the result into the next promotion decision. The engine is the
`sil` CLI; OpenClaw is one of its hosts, Claude Code is the other.

## What runs by itself

- Before each prompt, the plugin reads the world's delivery cache (a JSON file
  under the sil state dir that `sil openclaw deliver` writes on a timer). Rules
  go into the system context, pending lessons in front of the prompt. No file
  in your workspace is written, and nothing here calls a model.
- A lesson counts as delivered once per session, on the first turn. The plugin
  records that itself.
- At session end, the plugin runs `sil openclaw enqueue --ended` for the
  session that just finished. A worker pass picks it up later. A scheduled
  scan also catches sessions that never ended.
- When you read a `skills/<name>/SKILL.md` file, the plugin records one usage
  event for that skill. That is how skill usage is counted here: there is no
  Skill tool in OpenClaw.

Nothing in that path blocks a turn.

## Commands to run with `exec`

- `sil openclaw status` shows the install state, session and queue counts per
  agent store.
- `sil openclaw scan --agents <ids> --max-age-hours 24 --world <world>` queues
  recent sessions from the agents' SQLite stores. `--agents` is required: the
  comma-separated agent ids whose sessions to read. Use it when the plugin is
  not enabled, or after the gateway was restarted mid session.
- `sil lessons` lists pending lessons, `sil reflections list` lists
  reflections, `sil review list` lists staged artifacts.
- `sil feedback add skill:<name> good|bad --note "..."` rates an artifact.
  Use it when an artifact helped or got in the way.
- `sil worker --once` runs one reflection pass now. It calls a model, so it is
  slow. Do not run it in a hot loop.

## Rules for the agent

- Do not run `sil openclaw delivered` or `sil openclaw deliver` yourself. The
  plugin and the timer own delivery, and a manual `delivered` spends a lesson.
- Report what a command printed. Do not claim a reflection was written: the
  worker decides that, not the queueing step.
