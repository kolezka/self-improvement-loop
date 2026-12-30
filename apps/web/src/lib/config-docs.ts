// Plain-language docs for every config.yaml field, and the cursor-to-field
// mapping the console's config descriptor uses. A test walks the zod Config
// schema and fails when a field here is missing, extra, or has a stale default.

export interface FieldDoc {
  /** Normalized path: array indices become `[]`, e.g. `worlds[].layout.ledger`. */
  path: string;
  type: string;
  /** The schema default, as JSON. Absent for fields without one. */
  defaultValue?: unknown;
  summary: string;
  detail: string;
  /** Which part of the loop reads the value. */
  readBy?: string;
  caution?: string;
}

export interface FieldSection {
  key: string;
  title: string;
  blurb: string;
}

export const SECTIONS: FieldSection[] = [
  { key: "version", title: "Version", blurb: "File format marker." },
  { key: "worlds", title: "Worlds", blurb: "Separate learning spaces: which repos belong where, and where their artifacts go." },
  { key: "promotion", title: "Promotion", blurb: "When a recurring lesson becomes a rule, skill or hook, and when it is redrafted or retired." },
  { key: "worker", title: "Worker", blurb: "The background process that reflects on sessions and runs the curriculum." },
  { key: "web", title: "Web console", blurb: "Where `sil web` listens." },
  { key: "alias_semantic", title: "Alias second opinion", blurb: "Optional model check on suggested pattern aliases." },
  { key: "state", title: "Loop state", blurb: "Where logs, documents and the alias map are stored." },
];

const PATH_RULE = "Absolute or starting with ~/; a relative path is refused.";

export const FIELD_DOCS: FieldDoc[] = [
  {
    path: "version",
    type: "integer",
    defaultValue: 1,
    summary: "Format version of config.yaml.",
    detail: "Written by `sil init`. Nothing branches on it today; leave it at 1.",
  },

  // --- worlds -----------------------------------------------------------
  {
    path: "worlds",
    type: "list of worlds",
    defaultValue: [{ name: "default" }],
    summary: "The learning spaces. Each session is filed under exactly one world.",
    detail:
      "A world owns a set of repos, its own reflections, ledger, rules and artifacts. Worlds never share lessons. " +
      "The session's working directory picks the world: the longest matching `repos` prefix wins, and the first world with empty `repos` catches everything else.",
    readBy: "hooks (world for a session), worker, curriculum, review",
    caution: "Names must be unique and no repo may appear in two worlds; save refuses both.",
  },
  {
    path: "worlds[].name",
    type: "string: letters, digits, . _ -",
    summary: "The world's name.",
    detail: "Keys the queue, the hook snapshot, the data directory (`worlds/<name>/`) and the world picker in this console.",
  },
  {
    path: "worlds[].llm",
    type: "\"cloud\" | \"local\"",
    defaultValue: "cloud",
    summary: "Whether this world may use cloud models.",
    detail:
      "`local` makes every model role check its model against `local_models` in llm.yaml and refuse anything else, " +
      "so the world's transcripts never leave the machine. It also disables `promotion.auto_merge` for this world.",
    readBy: "model role resolution, curriculum",
  },
  {
    path: "worlds[].repos",
    type: "list of paths",
    defaultValue: [],
    summary: "Directory prefixes whose sessions belong to this world.",
    detail:
      "Matched against the session's working directory after resolving symlinks. Longest prefix wins. " +
      "Empty makes the world the catch-all; only the first catch-all counts.",
    readBy: "hooks, `sil` commands that infer the world from cwd",
  },
  {
    path: "worlds[].target",
    type: "path or null",
    defaultValue: null,
    summary: "Git repo where accepted artifacts are written.",
    detail:
      "Null uses the built-in repo at `~/.local/share/self-improvement-loop/worlds/<name>/learned`. " +
      "Point it at another checkout (for example a dotfiles repo) to have skills, nudges, agents and rules land there; pair it with `layout`.",
    readBy: "curriculum, review accept, rules injection",
  },
  {
    path: "worlds[].layout",
    type: "object",
    summary: "Where each artifact type lives inside `target`.",
    detail: "Repo-relative paths. The defaults fit the built-in repo; a V1 dotfiles layout uses `claude/skills`, `claude/hooks/nudges`, `claude/agents`, `global.CLAUDE.md`.",
  },
  {
    path: "worlds[].layout.skills_dir",
    type: "repo-relative path",
    defaultValue: "skills",
    summary: "Directory for promoted skills.",
    detail: "Each accepted skill is a folder here; it is also linked into the Claude skills dir so sessions can load it.",
  },
  {
    path: "worlds[].layout.nudges_dir",
    type: "repo-relative path",
    defaultValue: "nudges",
    summary: "Directory for promoted nudges (hook-delivered hints).",
    detail: "The hooks dispatch nudges from here as `additionalContext`. They never block a tool call.",
  },
  {
    path: "worlds[].layout.agents_dir",
    type: "repo-relative path",
    defaultValue: "agents",
    summary: "Directory for promoted subagent definitions.",
    detail: "Accepted agents are linked into the world's Claude config dir.",
  },
  {
    path: "worlds[].layout.rules_file",
    type: "repo-relative path",
    defaultValue: "RULES.md",
    summary: "Markdown file holding promoted rules.",
    detail: "The loop manages one marked block in it. With `rules_inject` on, the hooks serve that file at session start.",
  },
  {
    path: "worlds[].layout.ledger",
    type: "repo-relative path",
    defaultValue: "promotions.json",
    summary: "The promotion ledger.",
    detail: "One row per pattern: status (staged, promoted, rejected, retired), counts, timestamps, revisions. The planner reads it to decide what to do next.",
    caution: "Hand edits can make the planner redo or skip work. Prefer `sil` commands.",
  },
  {
    path: "worlds[].remote",
    type: "\"none\" | \"push\" | \"pr\"",
    defaultValue: "none",
    summary: "What happens after an accept merges into `target`.",
    detail:
      "`none` keeps the merge local. `push` pushes the default branch to origin with --force-with-lease. " +
      "`pr` pushes a branch and opens a pull request with `gh` (gh must be on PATH).",
    readBy: "review accept",
  },
  {
    path: "worlds[].rules_inject",
    type: "boolean",
    defaultValue: true,
    summary: "Serve the world's rules file to sessions.",
    detail: "On: the hooks put the rules block into the session context, and `sil rules` can import it into CLAUDE.md. Off: rules are still written, nothing serves them.",
    readBy: "SessionStart hook, `sil rules`",
  },
  {
    path: "worlds[].lessons",
    type: "object, optional",
    summary: "How unreviewed lessons reach sessions.",
    detail: "Absent behaves like `{ delivery: inject }`.",
  },
  {
    path: "worlds[].lessons.delivery",
    type: "\"inject\" | \"off\"",
    defaultValue: "inject",
    summary: "Serve the critic's fresh, unreviewed lessons.",
    detail: "`inject`: hooks add inbox lessons at SessionStart and UserPromptSubmit, before any human reviews them. `off`: they stay in the inbox until promoted.",
    readBy: "SessionStart and UserPromptSubmit hooks, OpenClaw delivery",
  },
  {
    path: "worlds[].closed_patterns",
    type: "list of pattern slugs, optional",
    summary: "Pattern names the critic may not file lessons under in this world.",
    detail: "Added to the built-in closed list. Use it for catch-all names that keep absorbing unrelated lessons. Absent means none.",
    readBy: "critic",
  },
  {
    path: "worlds[].sync",
    type: "object, optional",
    summary: "Share this world's evidence with other machines through its target repo.",
    detail: "Absent behaves like `{ enabled: false }`. Each machine exports its own reflections and event batches to the `sil-data` branch; only the curator stages and decides.",
  },
  {
    path: "worlds[].sync.enabled",
    type: "boolean",
    defaultValue: false,
    summary: "Turn sync on for this world.",
    detail: "Opt-in per world. Two enabled worlds may not share one target repo.",
  },
  {
    path: "worlds[].sync.machine_id",
    type: "slug or null",
    defaultValue: null,
    summary: "This machine's id in the sync tree.",
    detail: "Required when sync is enabled. Keep it stable: another machine's evidence is keyed by it, and changing it orphans this machine's old directory.",
  },
  {
    path: "worlds[].sync.push_interval_minutes",
    type: "positive integer",
    defaultValue: 30,
    summary: "Minutes between exchanges with the remote.",
    detail: "When this much time has passed, the machine fetches the `sil-data` branch, merges it and pushes its own batches.",
  },
  {
    path: "worlds[].sync.curator",
    type: "boolean",
    defaultValue: false,
    summary: "This machine stages, accepts and rejects for the world.",
    detail: "True on exactly one machine. The curator counts every machine's reflections and events as evidence; the others only export.",
    caution: "Requires `remote: push` or `pr`.",
  },
  {
    path: "worlds[].outline",
    type: "object or null",
    defaultValue: null,
    summary: "Optional export of reflections to an Outline wiki.",
    detail: "Write only. The loop never reads Outline. Null turns the export off.",
    readBy: "worker",
  },
  {
    path: "worlds[].outline.base_url",
    type: "URL",
    summary: "Outline server address.",
    detail: "Base URL of the Outline API host.",
  },
  {
    path: "worlds[].outline.api_key_env",
    type: "env var name",
    defaultValue: "OUTLINE_API_KEY",
    summary: "Name of the environment variable holding the API key.",
    detail: "Only the name is stored. The worker reads the key from its own environment; an unset variable is reported as an export error.",
    caution: "Never put the key itself here.",
  },
  {
    path: "worlds[].outline.collection_id",
    type: "string",
    summary: "Outline collection that receives the documents.",
    detail: "One document per reflection, titled with the reflection id.",
  },
  {
    path: "worlds[].outline.parent_document_id",
    type: "string or null",
    defaultValue: null,
    summary: "Optional parent document to nest the exports under.",
    detail: "Null puts them at the collection root.",
  },
  {
    path: "worlds[].llm_config",
    type: "path or null",
    defaultValue: null,
    summary: "A separate llm.yaml for this world.",
    detail: "Null uses the shared `~/.config/self-improvement-loop/llm.yaml`. Set it when one world must use other endpoints or models.",
    readBy: "critic, drafter, judge",
  },
  {
    path: "worlds[].claude_config_dir",
    type: "path or null",
    defaultValue: null,
    summary: "Claude config dir where this world's agents and skills are linked.",
    detail: `Null follows CLAUDE_CONFIG_DIR, else ~/.claude, of whichever process does the linking. ${PATH_RULE}`,
  },
  {
    path: "worlds[].skills_link_dir",
    type: "path or null",
    defaultValue: null,
    summary: "Override where accepted skills are linked.",
    detail: `Null links into \`<claude config dir>/skills\`. Set it for a shared skill dir, for example an OpenClaw gateway's. ${PATH_RULE}`,
  },
  {
    path: "worlds[].skill_inventory_dirs",
    type: "list of paths",
    defaultValue: [],
    summary: "Existing skill dirs the critic reads before drafting.",
    detail: `Lets the critic refine a skill you already have instead of drafting a duplicate. Read only; never written or linked. ${PATH_RULE}`,
    readBy: "critic, skill-patch",
  },
  {
    path: "worlds[].patch_repo",
    type: "object, optional",
    summary: "A checkout of externally owned skills sil may propose diffs to.",
    detail: "Enables skill-patch proposals. Read only: sil runs rev-parse, ls-tree and cat-file there, never fetch, checkout or any write. Absent means no skill-patch.",
    readBy: "review (skill-patch)",
  },
  {
    path: "worlds[].patch_repo.path",
    type: "path",
    summary: "Where the checkout is.",
    detail: PATH_RULE,
  },
  {
    path: "worlds[].patch_repo.label",
    type: "string",
    summary: "Repo name shown in the proposal.",
    detail: "Display only, for example the repo's GitHub name.",
  },
  {
    path: "worlds[].patch_repo.root",
    type: "repo-relative path",
    defaultValue: "skills/",
    summary: "Only files under this dir may be patched.",
    detail: "A proposal touching anything outside it is refused.",
  },

  // --- promotion --------------------------------------------------------
  {
    path: "promotion",
    type: "object",
    summary: "Rules for turning recurring lessons into artifacts.",
    detail: "Shared by every world. The curriculum planner reads these on each run.",
  },
  {
    path: "promotion.threshold",
    type: "integer, min 1",
    defaultValue: 3,
    summary: "Reflections needed before a pattern is proposed for promotion.",
    detail:
      "Below it the planner reports `below-threshold`. It is also the minimum growth in failures before a served artifact is proposed for a refine.",
    readBy: "curriculum planner, scorecards",
  },
  {
    path: "promotion.per_run_cap",
    type: "integer, min 1",
    defaultValue: 3,
    summary: "Most patterns drafted in one curriculum run.",
    detail: "The rest wait as `over-cap` for the next run. Each draft costs drafter and judge calls.",
    readBy: "curriculum planner and run",
  },
  {
    path: "promotion.max_rule_chars",
    type: "integer, min 100",
    defaultValue: 500,
    summary: "Longest single rule bullet, its rule tag included.",
    detail: "A longer draft fails the lint and is gated out.",
    readBy: "curriculum lint",
  },
  {
    path: "promotion.max_total_rule_chars",
    type: "integer, min 0",
    defaultValue: 12000,
    summary: "Size budget for the whole managed rules block.",
    detail: "The block is injected at every session start, so this caps what rules cost in context. A draft that would push the block over is refused before the judge runs. 0 disables the budget.",
    readBy: "curriculum",
    caution: "Lowering it below the current block trims nothing. New rules and redrafts that grow the block are refused until it fits.",
  },
  {
    path: "promotion.auto_merge",
    type: "boolean",
    defaultValue: false,
    summary: "Merge judge-approved drafts without human review.",
    detail:
      "On: a draft that passes the judge lands on the target's default branch directly. Off: it is staged as a branch for you to accept in Review. " +
      "Ignored for `llm: local` worlds, for type re-routes and for refines you request by hand.",
    readBy: "curriculum run",
    caution: "Skips the human check. An auto-merge stays local: `remote` applies only to accepts in Review.",
  },
  {
    path: "promotion.retire_after_days",
    type: "integer, min 1, days",
    defaultValue: 45,
    summary: "Window after which a promoted artifact can be proposed for retirement.",
    detail:
      "A promoted artifact that was never served in this window, or still recurs at least as often as before, is marked `retire-candidate`. A human decides; nothing is retired automatically. Logs are kept a little longer than this.",
    readBy: "scorecards, planner, log compaction",
  },
  {
    path: "promotion.observe_min_sessions",
    type: "integer, min 1",
    defaultValue: 20,
    summary: "Sessions needed on the live text before its recurrence rate is trusted.",
    detail: "Counted since the last promotion or revision. Below it the planner reports `observing` instead of redrafting on thin evidence.",
    readBy: "planner, scorecards",
  },
  {
    path: "promotion.observe_max_days",
    type: "integer, min 1, days",
    defaultValue: 14,
    summary: "Longest a pattern may stay `observing`.",
    detail: "Low-traffic patterns may never reach `observe_min_sessions`. After this many days the planner redrafts anyway instead of holding new evidence back.",
    readBy: "planner",
  },
  {
    path: "promotion.max_rewords",
    type: "integer, min 0",
    defaultValue: 2,
    summary: "Redrafts of a promoted artifact before it escalates.",
    detail: "Once used up, a pattern still recurring at a high rate is reported `escalate` for a human instead of being reworded again.",
    readBy: "planner",
  },
  {
    path: "promotion.escalate_ratio",
    type: "number 0 to 1",
    defaultValue: 0.9,
    summary: "How little a revision must help before escalation.",
    detail: "With rewords used up, the pattern escalates when its rate after the last revision is at least this fraction of its rate before it. 0.9 means less than a 10% drop counts as not helping.",
    readBy: "planner",
  },

  // --- worker -----------------------------------------------------------
  {
    path: "worker",
    type: "object",
    summary: "Background worker settings.",
    detail: "The worker reflects on queued sessions (critic) and runs the curriculum (drafter and judge). Hooks start it; `sil worker` runs it by hand.",
  },
  {
    path: "worker.idle_minutes",
    type: "integer, min 0, minutes",
    defaultValue: 10,
    summary: "How long a transcript must sit untouched before it is reflected on.",
    detail: "A session that ended is eligible at once; one still open waits this long so the critic does not read half a session.",
    readBy: "worker",
  },
  {
    path: "worker.curriculum_interval_minutes",
    type: "integer, min 1, minutes",
    defaultValue: 60,
    summary: "How often the curriculum runs per world.",
    detail: "Hooks kick the worker when any world's last curriculum run is older than this.",
    readBy: "hooks (kick), worker",
  },
  {
    path: "worker.curriculum_max_patterns",
    type: "integer, min 0",
    defaultValue: 6,
    summary: "Most patterns one curriculum tick handles.",
    detail: "Stops the queue early so a tick fits its slot. 0 means no limit.",
    readBy: "worker",
  },
  {
    path: "worker.curriculum_max_minutes",
    type: "integer, min 0, minutes",
    defaultValue: 15,
    summary: "Time budget for one curriculum tick.",
    detail: "Provider calls can take minutes each, so this is the bound that matters. Unfinished patterns wait for the next tick. 0 means no limit.",
    readBy: "worker",
  },
  {
    path: "worker.reflect_max_sessions",
    type: "integer, min 0",
    defaultValue: 8,
    summary: "Most sessions reflected in one pass.",
    detail: "Entries past the budget stay pending, untouched. Keeps a large backlog from holding the worker lock for hours. 0 means no limit.",
    readBy: "worker",
  },
  {
    path: "worker.reflect_max_minutes",
    type: "integer, min 0, minutes",
    defaultValue: 20,
    summary: "Time budget for one reflection pass.",
    detail: "Same idea as `reflect_max_sessions`, by time. 0 means no limit.",
    readBy: "worker",
  },
  {
    path: "worker.reflect_max_age_days",
    type: "integer, min 0, days",
    defaultValue: 0,
    summary: "Close pending sessions with no activity for longer than this, without reflecting on them.",
    detail: "A pass takes the newest sessions first, so a backlog larger than the budget would leave the oldest waiting for ever. Also applies to sessions put back with `sil queue requeue`. 0 means never.",
    readBy: "worker",
  },
  {
    path: "worker.min_tool_uses",
    type: "integer, min 0",
    defaultValue: 6,
    summary: "Fewest tool calls a session needs to be worth reflecting on.",
    detail: "Shorter sessions wait while they can still grow, then are retired as `skipped: below min_tool_uses` once ended or untouched for 7 days. Saves critic calls on chat-only sessions.",
    readBy: "worker, OpenClaw queue",
  },
  {
    path: "worker.auto_kick",
    type: "boolean",
    defaultValue: true,
    summary: "Let hooks start the worker in the background.",
    detail: "On: a hook runs `sil worker --once` when work is pending and no worker is running, throttled. Off: run the worker yourself (launchd, cron or `sil worker`).",
    readBy: "hooks",
  },

  // --- web --------------------------------------------------------------
  {
    path: "web",
    type: "object",
    summary: "Settings for this console's server.",
    detail: "Read when `sil web` starts. Changes need a restart.",
  },
  {
    path: "web.port",
    type: "integer",
    defaultValue: 8766,
    summary: "Port `sil web` listens on.",
    detail: "`sil web --port <n>` overrides it for one run.",
    readBy: "sil web",
  },
  {
    path: "web.host",
    type: "address",
    defaultValue: "127.0.0.1",
    summary: "Interface `sil web` binds to.",
    detail: "Loopback by default. A LAN or tailscale address, or 0.0.0.0, makes the console reachable from other machines; the URL token still guards every operation.",
    readBy: "sil web",
    caution: "A non-loopback bind without a token is refused.",
  },
  {
    path: "web.allowed_hosts",
    type: "list of host:port",
    defaultValue: [],
    summary: "Extra Host header values the server accepts.",
    detail: "For names the private address check cannot recognise, such as a tailscale MagicDNS name or a reverse proxy.",
    readBy: "sil web",
  },

  // --- alias_semantic ---------------------------------------------------
  {
    path: "alias_semantic",
    type: "object",
    summary: "Optional model second opinion on alias suggestions.",
    detail: "The deterministic alias suggestions always run. This adds a verdict per candidate from the System One endpoint serving the judge. It never writes an alias, changes a count or touches promotion.",
  },
  {
    path: "alias_semantic.enabled",
    type: "boolean",
    defaultValue: false,
    summary: "Turn the second opinion on.",
    detail: "Sends bounded reflection excerpts to the judge's System One endpoint.",
    readBy: "curriculum (aliases), `sil aliases`",
    caution: "Excerpts leave the machine if that endpoint is remote.",
  },
  {
    path: "alias_semantic.max_candidates",
    type: "integer 1 to 100",
    defaultValue: 10,
    summary: "How many suggestions get a verdict.",
    detail: "Taken in suggestion order. The rest stay listed, unassessed.",
  },
  {
    path: "alias_semantic.max_reflections_per_pattern",
    type: "integer 1 to 10",
    defaultValue: 2,
    summary: "Reflections quoted per pattern in a request.",
    detail: "More gives the model more context and costs more tokens.",
  },
  {
    path: "alias_semantic.max_excerpt_chars",
    type: "integer 80 to 4000",
    defaultValue: 600,
    summary: "Longest excerpt per reflection.",
    detail: "Caps how much text is sent.",
  },
  {
    path: "alias_semantic.timeout_s",
    type: "integer 1 to 120, seconds",
    defaultValue: 20,
    summary: "Timeout for one verdict request.",
    detail: "A timed out candidate stays unassessed.",
  },
  {
    path: "alias_semantic.concurrency",
    type: "integer 1 to 8",
    defaultValue: 2,
    summary: "Parallel verdict requests.",
    detail: "Raise for speed, lower for a rate-limited endpoint.",
  },
  {
    path: "alias_semantic.min_confidence",
    type: "number 0 to 1",
    defaultValue: 0.6,
    summary: "Confidence below which a verdict reads `unsure`.",
    detail: "Whatever the model picked, a lower confidence is reported as unsure.",
  },

  // --- state ------------------------------------------------------------
  {
    path: "state",
    type: "object",
    summary: "The loop-state storage backend.",
    detail: "Every sil process reads this before it touches loop state. The hook snapshot carries a copy for the hooks.",
  },
  {
    path: "state.backend",
    type: "sqlite | postgres",
    defaultValue: "sqlite",
    summary: "Where loop state lives.",
    detail: "sqlite is the local loop-state.sqlite file. postgres is the database named by state.dsn_env, in schema state.schema; it refuses to work until sil state migrate-backend has prepared it, and nothing falls back to SQLite.",
    readBy: "every sil command, the worker, sil web",
    caution: "Changing it does not move any data.",
  },
  {
    path: "state.dsn_env",
    type: "environment variable name",
    defaultValue: "SIL_STATE_DATABASE_DSN",
    summary: "The variable that holds the postgres DSN.",
    detail: "The DSN itself never goes in config.yaml. With backend postgres and this variable unset, loading state is a config error.",
    readBy: "every sil command, the worker, sil web",
  },
  {
    path: "state.schema",
    type: "SQL identifier",
    defaultValue: "sil",
    summary: "The postgres schema that holds loop state.",
    detail: "Only used with backend postgres. Lower case letters, digits and underscores, starting with a letter or underscore.",
    readBy: "every sil command, the worker, sil web",
  },
];

const BY_PATH = new Map(FIELD_DOCS.map((d) => [d.path, d]));

/** `worlds[2].layout` -> `worlds[].layout`. */
export function normalizePath(path: string): string {
  return path.replace(/\[\d+\]/g, "[]");
}

/** The doc for a path, or for its nearest documented ancestor. `exact` is false
 * when the path itself is not a schema field (a typo, or an array element). */
export function docFor(path: string): { doc: FieldDoc | null; exact: boolean } {
  const norm = normalizePath(path);
  const direct = BY_PATH.get(norm);
  if (direct) return { doc: direct, exact: true };
  let p = norm;
  while (p) {
    p = p.endsWith("[]") ? p.slice(0, -2) : p.includes(".") ? p.slice(0, p.lastIndexOf(".")) : "";
    const hit = BY_PATH.get(p);
    if (hit) return { doc: hit, exact: norm === `${p}[]` };
  }
  return { doc: null, exact: false };
}

export function sectionOf(path: string): string {
  return path.split(/[.[]/, 1)[0] ?? "";
}

type Frame = { kind: "obj"; key: string | null; expectKey: boolean } | { kind: "arr"; index: number };

function pathOf(stack: Frame[]): string {
  let out = "";
  for (const f of stack) {
    if (f.kind === "arr") out += `[${f.index}]`;
    else if (f.key !== null) out += out ? `.${f.key}` : f.key;
    else break;
  }
  return out;
}

/** Walk JSON text up to `stop`, tolerating an invalid or unfinished tail, and
 * call `onKey` with the concrete path and offset of every object key passed. */
function walk(text: string, stop: number, onKey?: (path: string, offset: number) => void): Frame[] {
  const stack: Frame[] = [];
  let i = 0;
  while (i < stop && i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      let s = "";
      while (j < text.length && text[j] !== '"' && text[j] !== "\n") {
        if (text[j] === "\\") {
          s += text[j + 1] ?? "";
          j += 2;
          continue;
        }
        s += text[j];
        j++;
      }
      const top = stack.at(-1);
      if (top?.kind === "obj" && top.expectKey) {
        top.key = s;
        top.expectKey = false;
        onKey?.(pathOf(stack), i);
      }
      i = j + 1;
      continue;
    }
    if (ch === "{") stack.push({ kind: "obj", key: null, expectKey: true });
    else if (ch === "[") stack.push({ kind: "arr", index: 0 });
    else if (ch === "}" || ch === "]") stack.pop();
    else if (ch === ",") {
      const top = stack.at(-1);
      if (top?.kind === "obj") {
        top.key = null;
        top.expectKey = true;
      } else if (top?.kind === "arr") top.index++;
    }
    i++;
  }
  return stack;
}

/** Concrete path (`worlds[0].layout.ledger`) of the field the cursor is on.
 * Empty at the top level, between members it is the enclosing object. */
export function pathAtOffset(text: string, offset: number): string {
  return pathOf(walk(text, offset));
}

/** Offset just inside the key's opening quote for a normalized path, so
 * `pathAtOffset` there names the key itself. Prefers the array indices of
 * `near` (the cursor's current path), so a jump stays in the same world. */
export function offsetOfPath(text: string, path: string, near = ""): number | null {
  const hits: Array<{ concrete: string; offset: number }> = [];
  walk(text, text.length, (concrete, offset) => {
    if (normalizePath(concrete) === path) hits.push({ concrete, offset });
  });
  if (hits.length === 0) return null;
  const nearIdx = near.match(/^\w+\[\d+\]/)?.[0];
  const preferred = nearIdx ? hits.find((h) => h.concrete.startsWith(nearIdx)) : undefined;
  return (preferred ?? hits[0]!).offset + 1;
}

/** Split text on backticks into plain and code runs. */
export function codeRuns(s: string): Array<{ code: boolean; text: string }> {
  return s.split("`").map((text, i) => ({ code: i % 2 === 1, text })).filter((r) => r.text !== "");
}

/** A field path relative to its section, for the index rows. */
export function shortPath(path: string): string {
  return path.replace(/^[^.]+\./, "");
}

/** Value at a concrete path in parsed JSON, or `undefined` when absent. */
export function valueAt(root: unknown, path: string): unknown {
  if (!path) return root;
  let cur: unknown = root;
  for (const part of path.match(/[^.[\]]+/g) ?? []) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (Array.isArray(cur)) cur = /^\d+$/.test(part) ? cur[Number(part)] : undefined;
    else cur = Object.hasOwn(cur, part) ? (cur as Record<string, unknown>)[part] : undefined;
  }
  return cur;
}

export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
