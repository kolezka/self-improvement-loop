// Registers the ops the web UI and CLI invoke. Every handler validates its
// own payload via args.ts before touching disk, git or a spawned process.
// Same names, tiers and gates as the Python port (sil/ops.py).

import * as Args from "./args.ts";
import * as aliases from "./handlers/aliases.ts";
import * as artifacts from "./handlers/artifacts.ts";
import * as consoleOps from "./handlers/console.ts";
import * as curriculum from "./handlers/curriculum.ts";
import * as external from "./handlers/external.ts";
import * as health from "./handlers/health.ts";
import * as history from "./handlers/history.ts";
import * as llm from "./handlers/llm.ts";
import * as logs from "./handlers/logs.ts";
import * as lessons from "./handlers/lessons.ts";
import * as queue from "./handlers/queue.ts";
import * as reflections from "./handlers/reflections.ts";
import * as review from "./handlers/review.ts";
import * as requests from "./handlers/requests.ts";
import * as worlds from "./handlers/worlds.ts";
import { ValidationError } from "@sil/core";
import { register } from "./registry.ts";

register({ name: "health.report", tier: "read", gate: "none", args: Args.NoArgs, fn: health.healthReport, doc: "Config paths, per-world provider status, worker status, versions." });
register({ name: "health.build", tier: "read", gate: "none", args: Args.NoArgs, fn: health.buildInfo, doc: "Build hash on disk, and whether the running server predates it." });
register({ name: "worlds.list", tier: "read", gate: "none", args: Args.NoArgs, fn: worlds.worldsList, doc: "List configured worlds." });
register({ name: "config.get", tier: "read", gate: "none", args: Args.NoArgs, fn: worlds.configGet, doc: "Read config.yaml." });
register({ name: "config.set", tier: "local", gate: "none", args: Args.ConfigArgs, fn: worlds.configSet, doc: "Validate and write config.yaml; refresh the hook snapshot." });
register({ name: "llm.get", tier: "read", gate: "none", args: Args.NoArgs, fn: llm.llmGet, doc: "Read llm.yaml. Never includes secret values, only env var names." });
register({ name: "llm.set", tier: "local", gate: "none", args: Args.LlmArgs, fn: llm.llmSet, doc: "Validate and write llm.yaml." });
register({ name: "llm.status", tier: "read", gate: "none", args: Args.WorldArgs, fn: llm.llmStatus, doc: "Provider reachability for a world, per endpoint." });
register({ name: "llm.use", tier: "local", gate: "none", args: Args.LlmUseArgs, fn: llm.llmUse, doc: "Switch the active endpoint, or route one role to an endpoint." });
register({ name: "queue.list", tier: "read", gate: "none", args: Args.QueueListArgs, fn: queue.queueList, doc: "Pending, done and failed queue entries; done/failed hide what queue.clear cut off. With world, only that world, cut before the cap." });
register({ name: "queue.skip", tier: "local", gate: "none", args: Args.SessionArgs, fn: queue.queueSkip, doc: "Skip a pending session." });
// web console: history and queue ops
register({ name: "queue.clear", tier: "local", gate: "none", args: Args.ClearArgs, fn: queue.queueClear, doc: "Hide done or failed sessions up to now; reversible with queue.unclear." });
register({ name: "queue.unclear", tier: "local", gate: "none", args: Args.ClearArgs, fn: queue.queueUnclear, doc: "Show the sessions queue.clear hid for one bucket." });
register({ name: "history.series", tier: "read", gate: "none", args: Args.HistoryArgs, fn: history.historySeries, doc: "Per-day activity counts across sessions, reflections, feedback and proposals." });
register({ name: "queue.detail", tier: "read", gate: "none", args: Args.SessionArgs, fn: queue.queueDetail, doc: "One queue entry with its reflections and a transcript excerpt." });
// end: web console: history and queue ops
register({ name: "worker.status", tier: "read", gate: "none", args: Args.WorldFilterArgs, fn: queue.workerStatus, doc: "Worker lock/last-run status. With world, counts, last run and summary for that world only." });
register({ name: "loop.run", tier: "local", gate: "none", args: Args.WorldArgs, fn: queue.loopRun, doc: "Spawn a detached worker --once run." });
register({ name: "curriculum.plan", tier: "read", gate: "none", args: Args.WorldArgs, fn: curriculum.curriculumPlan, doc: "Dry-run curriculum plan for a world." });
register({ name: "curriculum.run", tier: "local", gate: "none", args: Args.WorldArgs, fn: curriculum.curriculumRun, doc: "Spawn a detached curriculum run --apply for a world." });
register({ name: "reflections.list", tier: "read", gate: "none", args: Args.ReflectionListArgs, fn: reflections.reflectionsList, doc: "List reflections, newest first, filterable by pattern." });
register({ name: "reflections.get", tier: "read", gate: "none", args: Args.ReflectionArgs, fn: reflections.reflectionsGet, doc: "Full body of one reflection." });
register({ name: "reflections.count", tier: "read", gate: "none", args: Args.WorldArgs, fn: reflections.reflectionsCount, doc: "Total reflections in a world, not capped like reflections.list." });
register({ name: "aliases.get", tier: "read", gate: "none", args: Args.WorldArgs, fn: aliases.aliasesGet, doc: "Pattern alias map for a world." });
register({ name: "aliases.set", tier: "local", gate: "none", args: Args.AliasArgs, fn: aliases.aliasesSet, doc: "Replace the alias map for a world." });
register({ name: "aliases.suggest", tier: "read", gate: "none", args: Args.WorldArgs, fn: aliases.aliasesSuggest, doc: "Deterministic near-duplicate pattern slug suggestions for a world." });
register({ name: "review.queue", tier: "read", gate: "none", args: Args.WorldArgs, fn: review.reviewQueue, doc: "Staged proposals waiting for review." });
register({ name: "review.detail", tier: "read", gate: "none", args: Args.PatternArgs, fn: review.reviewDetail, doc: "Body and reviewed_state of one proposal." });
register({ name: "review.diff", tier: "read", gate: "none", args: Args.PatternArgs, fn: review.reviewDiff, doc: "Diff of one staged proposal." });
register({ name: "skill.accept", tier: "remote", gate: "reviewed_state", args: Args.AcceptArgs, fn: review.skillAccept, doc: "Accept a staged proposal; reviewed_state must match exactly what was reviewed." });
register({ name: "skill.reject", tier: "remote", gate: "reviewed_state", args: Args.RejectArgs, fn: review.skillReject, doc: "Reject a staged proposal; delete its branch. On a synced world it publishes the rejection and reviewed_state is required; whenever given it must match exactly what was reviewed." });
register({ name: "router.rehome", tier: "local", gate: "confirm", args: Args.RehomeArgs, fn: review.routerRehome, doc: "Re-route a pattern to a different artifact type; artifact_type \"none\" removes it and requires confirm: true." });
register({ name: "router.retire", tier: "local", gate: "confirm", args: Args.RetireArgs, fn: review.routerRetire, doc: "Retire an artifact; requires confirm: true." });
register({ name: "router.delete", tier: "local", gate: "confirm", args: Args.DeleteArgs, fn: review.routerDelete, doc: "Delete a retired, rejected, inline or never-accepted pattern; keeps a hidden tombstone. Requires confirm: true." });
register({ name: "router.inventory", tier: "read", gate: "none", args: Args.WorldArgs, fn: review.routerInventory, doc: "Router state joined with scorecards." });
register({ name: "artifacts.scorecards", tier: "read", gate: "none", args: Args.WorldArgs, fn: artifacts.artifactsScorecards, doc: "Per-artifact usage scorecards." });
register({ name: "artifacts.rebuild", tier: "local", gate: "none", args: Args.WorldArgs, fn: artifacts.artifactsRebuild, doc: "Recompute scorecards for a world." });
register({ name: "artifacts.external", tier: "read", gate: "none", args: Args.WorldArgs, fn: external.artifactsExternal, doc: "Skills, agents, hooks and rules files already on the host that are not in the world's ledger; capped, with truncated." });
register({ name: "artifacts.externalPreview", tier: "read", gate: "none", args: Args.ExternalPreviewArgs, fn: external.artifactsExternalPreview, doc: "The body of one artifacts.external row, looked up by ref in the current list; never takes a path." });
register({ name: "feedback.add", tier: "local", gate: "none", args: Args.FeedbackArgs, fn: artifacts.feedbackAdd, doc: "Record a human good/bad vote on an artifact." });
register({ name: "lessons.list", tier: "read", gate: "none", args: Args.WorldArgs, fn: artifacts.lessonsList, doc: "Inbox lessons for a world." });
register({ name: "lessons.inbox", tier: "read", gate: "none", args: Args.WorldArgs, fn: artifacts.lessonsInbox, doc: "The web console's inbox: total, and the newest lessons' pattern and text that fit 200 KiB, with omitted." });
register({ name: "logs.tail", tier: "read", gate: "none", args: Args.LogArgs, fn: logs.logsTail, doc: "Last N lines of one engine log." });

// web console: live logs and revise
export { redactLogLine, tailLines } from "./handlers/logs.ts";
register({ name: "review.revise", tier: "local", gate: "reviewed_state", args: Args.ReviseArgs, fn: review.reviewRevise, doc: "Ask the drafter to revise a staged proposal from a human instruction; reviewed_state must match." });

// web console: preview and verify
register({ name: "artifacts.preview", tier: "read", gate: "none", args: Args.PatternArgs, fn: artifacts.artifactsPreview, doc: "The artifact's body on the target repo's checked-out working tree, not a staged branch; errors on a retired or missing artifact." });
register({ name: "artifacts.verify", tier: "local", gate: "none", args: Args.PatternArgs, fn: artifacts.artifactsVerify, doc: "Offline checks plus one drafter re-route probe for the artifact a pattern already serves. Writes nothing." });

// web console: refine and escalated review
register({ name: "artifacts.refine", tier: "local", gate: "none", args: Args.RefineArgs, fn: artifacts.artifactsRefine, doc: "Draft (or open an existing) staged proposal to refine a live artifact from an optional human instruction and/or an escalation reason; never auto-merges, always waits for review." });

register({ name: "requests.refine", tier: "local", gate: "none", args: Args.RefineRequestArgs, fn: artifacts.requestsRefine, doc: "Queue a refinement proposal for the exact live_state shown to the operator." });
register({ name: "requests.retire", tier: "local", gate: "confirm", args: Args.RetireRequestArgs, fn: review.requestsRetire, doc: "Queue a retirement proposal for the exact live_state shown; confirm: true required." });
register({ name: "requests.list", tier: "read", gate: "none", args: Args.WorldArgs, fn: requests.requestsList, doc: "Durable operator request statuses for one world." });
register({ name: "requests.cancel", tier: "local", gate: "none", args: Args.CancelRequestArgs, fn: requests.requestsCancel, doc: "Cancel an operator request before the worker claims it." });

// lesson capture: curated lessons. Reads run through invoke and control reads;
// mutations run only through the mutation dispatcher (mutation.ts), so their
// registry entries refuse a direct invoke.
const refuseDirect = (): never => {
  throw new ValidationError("curation mutations run only through the mutation dispatcher");
};
register({ name: "lessons.projects", tier: "read", gate: "none", args: Args.LessonsProjectsArgs, fn: lessons.lessonsProjects, doc: "Project choices for one world: configured roots, validated source repos and stored scopes." });
register({ name: "lessons.context", tier: "read", gate: "none", args: Args.LessonsContextArgs, fn: lessons.lessonsContext, doc: "Resolve a working directory to a curation scope, or the explicit choice it needs." });
register({ name: "lessons.browse", tier: "read", gate: "none", args: Args.LessonsBrowseArgs, fn: lessons.lessonsBrowse, doc: "One page of curated and inbox lessons in a scope, with the store that answered." });
register({ name: "lessons.get", tier: "read", gate: "none", args: Args.LessonsRecordArgs, fn: lessons.lessonsGet, doc: "One curated lesson by exact key and scope, with provenance." });
register({ name: "lessons.locate", tier: "read", gate: "none", args: Args.LessonsLocateArgs, fn: lessons.lessonsLocate, doc: "Scope of one lesson by exact key, from its record or its source. No content." });
register({ name: "lessons.history", tier: "read", gate: "none", args: Args.LessonsHistoryArgs, fn: lessons.lessonsHistory, doc: "Revision history of one curated lesson, newest first." });
register({ name: "lessons.receipt", tier: "read", gate: "none", args: Args.LessonsReceiptArgs, fn: lessons.lessonsReceipt, doc: "Receipt of one curation request: committed, purged or unknown." });
register({ name: "lessons.store", tier: "read", gate: "none", args: Args.LessonsStoreArgs, fn: lessons.lessonsStore, doc: "Curation store state and installation identity. Never creates the store." });
register({ name: "lessons.capture", tier: "local", gate: "none", args: Args.CurationMutationOpArgs, fn: refuseDirect, doc: "Save a reviewed capture. Mutation dispatcher only." });
register({ name: "lessons.edit", tier: "local", gate: "none", args: Args.CurationMutationOpArgs, fn: refuseDirect, doc: "Replace a lesson's curated wording. Mutation dispatcher only." });
register({ name: "lessons.setImportant", tier: "local", gate: "none", args: Args.CurationMutationOpArgs, fn: refuseDirect, doc: "Set or clear the Important bookmark. Mutation dispatcher only." });
register({ name: "lessons.acknowledgeSource", tier: "local", gate: "none", args: Args.CurationMutationOpArgs, fn: refuseDirect, doc: "Accept a changed inbox source as the new baseline. Mutation dispatcher only." });
register({ name: "lessons.purge", tier: "local", gate: "confirm", args: Args.CurationMutationOpArgs, fn: refuseDirect, doc: "Clear a lesson's curated content and history; requires explicit confirmation. Mutation dispatcher only." });

// native console
register({ name: "console.bootstrap", tier: "read", gate: "none", args: Args.ConsoleBootstrapArgs, fn: consoleOps.consoleBootstrap, doc: "Configured worlds and the one that owns a cwd; reports a missing config without creating it." });
register({ name: "console.page", tier: "read", gate: "none", args: Args.ConsolePageArgs, fn: consoleOps.consolePage, doc: "One page of a world's proposals, artifacts, reflections or lessons; total counted before the slice." });
register({ name: "console.proposalPage", tier: "read", gate: "none", args: Args.ConsoleProposalPageArgs, fn: consoleOps.consoleProposalPage, doc: "Whole lines of a staged proposal's body or diff under 65536 bytes, bound to its reviewed_state." });

export * from "./registry.ts";
export * as opsArgs from "./args.ts";
export { deps, setDeps, type Deps } from "./deps.ts";
export { cfgWorld } from "./cfg-world.ts";
export { spawnCli, type SpawnResult } from "./spawn.ts";
