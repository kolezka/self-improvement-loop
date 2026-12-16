// sil CLI entry. Builds one commander program from every command group and
// maps errors to exit codes.
//
// Every command function returns its own exit code (or throws a domain
// error). `wire()` runs one, marks that a command actually ran, and records
// the code. `run()` parses argv, maps whatever comes out of that into a
// process exit code, and never leaves a domain error as a raw stack trace.

import { Command, CommanderError } from "commander";
import { ValidationError } from "@sil/core";
import { mapKnownError } from "./common.ts";
import { defaultDeps, type Deps } from "./deps.ts";
import { cmdAliasesList, cmdAliasesRm, cmdAliasesSet, cmdAliasesSuggest } from "./commands/aliases.ts";
import { cmdArtifacts } from "./commands/artifacts.ts";
import { cmdExport, cmdImportBundle } from "./commands/bundle.ts";
import { cmdCodexInstall } from "./commands/codex.ts";
import { cmdCurriculumPlan, cmdCurriculumRepairPromotedAt, cmdCurriculumRun } from "./commands/curriculum.ts";
import { cmdFeedbackAdd, cmdFeedbackList } from "./commands/feedback.ts";
import { cmdHarnessQualify, cmdHarnessScore } from "./commands/harness.ts";
import { cmdHookSnapshot } from "./commands/hookSnapshot.ts";
import { cmdImportLedger, cmdImportPayloads, cmdImportReflections } from "./commands/import.ts";
import { cmdInit } from "./commands/init.ts";
import { cmdLessons } from "./commands/lessons.ts";
import { cmdLlmList, cmdLlmSetModel, cmdLlmUse } from "./commands/llm.ts";
import { cmdLogs } from "./commands/logs.ts";
import { cmdOps } from "./commands/ops.ts";
import { cmdOpenclawEnqueue, cmdOpenclawInstall, cmdOpenclawScan, cmdOpenclawStatus, cmdOpenclawSync } from "./commands/openclaw.ts";
import { cmdOpenclawDeliver, cmdOpenclawDelivered, cmdOpenclawRuleDelivered, cmdOpenclawUsage } from "./commands/openclaw.ts";
import { cmdQueueRequeue } from "./commands/queue.ts";
import { cmdReflect } from "./commands/reflect.ts";
import { cmdReflectionsList, cmdReflectionsShow } from "./commands/reflections.ts";
import {
  cmdReviewAccept,
  cmdReviewDelete,
  cmdReviewList,
  cmdReviewRehome,
  cmdReviewReject,
  cmdReviewRetire,
  cmdReviewShow,
  cmdSkillPatchStage,
} from "./commands/review.ts";
import { cmdRulesLink } from "./commands/rules.ts";
import { cmdScheduleInstall, cmdScheduleShow, cmdScheduleUninstall } from "./commands/schedule.ts";
import { cmdStateExport, cmdStateMigrate, cmdStateMigrateBackend, cmdStateQuarantine, cmdStateStatus } from "./commands/state.ts";
import { cmdStatus } from "./commands/status.ts";
import { cmdSyncDisable, cmdSyncEnable, cmdSyncNow, cmdSyncStatus } from "./commands/sync.ts";
import { cmdWeb } from "./commands/web.ts";
import { cmdWorker } from "./commands/worker.ts";
import { cmdWorldsAdd, cmdWorldsImportKb, cmdWorldsList } from "./commands/worlds.ts";

const intOption = (v: string) => parseInt(v, 10);

function buildProgram(deps: Deps, onExit: (code: number) => void, onRun: () => void): Command {
  const program = new Command();
  program.name("sil").description("self-improvement-loop engine").exitOverride();

  const wire = <A extends unknown[]>(fn: (...args: A) => number | Promise<number>) => {
    return async (...args: A) => {
      onRun();
      onExit(await fn(...args));
    };
  };

  program
    .command("init")
    .option("--world <name>")
    .option("--target <path>")
    .option("--llm-base-url <url>")
    .option("--api-key-env <name>")
    .option("--model <name>")
    .option("--claude-model <name>")
    .action(wire((opts) => cmdInit(opts)));

  program
    .command("status")
    .option("--json")
    .action(wire((opts) => cmdStatus(opts, deps)));

  program
    .command("reflect")
    .option("--session <id>")
    .option("--cwd <path>")
    .option("--now")
    .action(wire((opts) => cmdReflect(opts, deps)));

  program
    .command("worker")
    .option("--once")
    .option("--loop")
    .option("--interval-s <n>", "seconds between loop passes", intOption)
    .option("--world <name>")
    .option("--no-curriculum")
    .option("--requests-only", "wait for the worker lock and execute queued operator requests")
    .action(
      wire((opts) => {
        const { curriculum, ...rest } = opts as { curriculum?: boolean; once?: boolean; loop?: boolean; intervalS?: number; world?: string; requestsOnly?: boolean };
        return cmdWorker({ ...rest, noCurriculum: curriculum === false }, deps);
      }),
    );

  const harness = program.command("harness").description("Evaluate frozen Software Factory trials offline");
  harness
    .command("qualify <manifest>")
    .description("Diagnose omitted or ineffective tests and fingerprint the inputs")
    .action(wire((path: string) => cmdHarnessQualify(path)));
  harness
    .command("score <manifest> <results>")
    .description("Compare delivered outcomes against a reviewed manifest")
    .requiredOption("--digest <sha256>", "manifest digest frozen before collection")
    .option("--smoke <incident>", "check nine attempts without recommending an arm")
    .action(wire((path: string, results: string, opts) => cmdHarnessScore(path, results, opts)));

  const curriculum = program.command("curriculum");
  curriculum
    .command("plan")
    .option("--world <name>")
    .option("--json")
    .action(wire((opts) => cmdCurriculumPlan(opts, deps)));
  curriculum
    .command("run")
    .option("--world <name>")
    .option("--apply")
    .option("--json")
    .action(wire((opts) => cmdCurriculumRun(opts, deps)));
  curriculum
    .command("repair-promoted-at")
    .option("--world <name>")
    .option("--apply")
    .option("--json")
    .action(wire((opts) => cmdCurriculumRepairPromotedAt(opts, deps)));

  const review = program.command("review");
  review
    .command("list")
    .option("--world <name>")
    .action(wire((opts) => cmdReviewList(opts, deps)));
  review
    .command("show")
    .argument("<pattern>")
    .option("--world <name>")
    .option("--diff")
    .option("--json")
    .action(wire((pattern: string, opts) => cmdReviewShow(pattern, opts, deps)));
  review
    .command("accept")
    .argument("<pattern>")
    .requiredOption("--world <name>")
    .requiredOption("--reviewed-state <hash>")
    .action(wire((pattern: string, opts) => cmdReviewAccept(pattern, opts, deps)));
  review
    .command("reject")
    .argument("<pattern>")
    .requiredOption("--world <name>")
    .option("--reviewed-state <hash>", "required on a synced world, where a reject publishes; checked whenever given")
    .action(wire((pattern: string, opts) => cmdReviewReject(pattern, opts, deps)));
  review
    .command("rehome")
    .argument("<pattern>")
    .requiredOption("--type <type>")
    .requiredOption("--world <name>")
    .option("--yes")
    .action(wire((pattern: string, opts) => cmdReviewRehome(pattern, opts, deps)));
  review
    .command("retire")
    .argument("<pattern>")
    .requiredOption("--world <name>")
    .option("--yes")
    .action(wire((pattern: string, opts) => cmdReviewRetire(pattern, opts, deps)));
  review
    .command("delete")
    .argument("<pattern>")
    .requiredOption("--world <name>")
    .option("--yes")
    .action(wire((pattern: string, opts) => cmdReviewDelete(pattern, opts, deps)));

  const sync = program.command("sync").description("share a world's evidence across machines through its target's sil-data branch");
  sync
    .command("status")
    .option("--world <name>")
    .option("--json")
    .action(wire((opts) => cmdSyncStatus(opts, deps)));
  sync
    .command("now")
    .description("export, push, fetch and pull now, under the worker lock")
    .option("--world <name>")
    .action(wire((opts) => cmdSyncNow(opts, deps)));
  sync
    .command("enable")
    .requiredOption("--world <name>")
    .option("--curator", "this machine stages, accepts and rejects for the world")
    .option("--machine-id <id>", "defaults to a slug of the host name")
    .action(wire((opts) => cmdSyncEnable(opts, deps)));
  sync
    .command("disable")
    .requiredOption("--world <name>")
    .action(wire((opts) => cmdSyncDisable(opts)));

  const skillPatch = program.command("skill-patch");
  skillPatch
    .command("stage")
    .description("stage a diff to a skill in the world's patch_repo; never opens a pull request")
    .requiredOption("--world <name>")
    .requiredOption("--target <path>", "repo-relative file under patch_repo.root, e.g. skills/<name>/SKILL.md")
    .requiredOption("--file <path>", "the full revised file")
    .requiredOption("--rationale <text>")
    .option("--pattern <slug>", "defaults to patch-<skill dir>")
    .option("--evidence <id>", "reflection or vote id; repeatable", (v: string, prev: string[] = []) => [...prev, v])
    .option("--json")
    .action(wire((opts) => cmdSkillPatchStage(opts, deps)));

  const queue = program.command("queue");
  queue
    .command("requeue")
    .option("--failed", "requeue the sessions the worker parked in failed")
    .option("--world <name>")
    .option("--dry-run")
    .action(wire((opts) => cmdQueueRequeue(opts)));

  const reflections = program.command("reflections");
  reflections
    .command("list")
    .option("--world <name>")
    .option("--pattern <pattern>")
    .option("--limit <n>", "", intOption)
    .action(wire((opts) => cmdReflectionsList(opts)));
  reflections
    .command("show")
    .argument("<id>")
    .requiredOption("--world <name>")
    .action(wire((id: string, opts) => cmdReflectionsShow(id, opts)));

  const aliases = program.command("aliases");
  aliases
    .command("list")
    .option("--world <name>")
    .action(wire((opts) => cmdAliasesList(opts)));
  aliases
    .command("set")
    .argument("<alias>")
    .argument("<canonical>")
    .option("--world <name>")
    .action(wire((alias: string, canonical: string, opts) => cmdAliasesSet(alias, canonical, opts)));
  aliases
    .command("rm")
    .argument("<alias>")
    .option("--world <name>")
    .action(wire((alias: string, opts) => cmdAliasesRm(alias, opts)));
  aliases
    .command("suggest")
    .option("--world <name>")
    .action(wire((opts) => cmdAliasesSuggest(opts)));

  program
    .command("artifacts")
    .argument("[action]")
    .option("--world <name>")
    .option("--json")
    .option("--type <type>")
    .option("--pattern <slug>")
    .option("--path <abs>")
    .option("--note <text>")
    .option("--dry-run")
    .action(
      wire((action: string | undefined, opts) => {
        if (action !== undefined && action !== "rebuild" && action !== "register" && action !== "relink") {
          console.error(`error: unknown action ${JSON.stringify(action)}; expected rebuild, register or relink`);
          return 2;
        }
        return cmdArtifacts({ ...opts, action }, deps);
      }),
    );

  const feedback = program.command("feedback");
  feedback
    .command("add")
    .argument("<ref>")
    .argument("<vote>")
    .option("--note <text>")
    .option("--world <name>")
    .action(
      wire((ref: string, vote: string, opts) => {
        if (vote !== "good" && vote !== "bad") throw new ValidationError("vote must be good or bad");
        return cmdFeedbackAdd(ref, vote, opts, deps);
      }),
    );
  feedback.command("list").action(wire(() => cmdFeedbackList(deps)));

  program
    .command("lessons")
    .option("--world <name>")
    .action(wire((opts) => cmdLessons(opts)));

  program
    .command("rules")
    .command("link")
    .option("--world <name>")
    .option("--dry-run")
    .action(wire((opts) => cmdRulesLink(opts)));

  const llm = program.command("llm");
  llm
    .command("list")
    .option("--json")
    .option("--world <name>")
    .action(wire((opts) => cmdLlmList(opts, deps)));
  llm
    .command("use")
    .argument("<endpoint>")
    .option("--role <role>", "critic, drafter or judge; omit to switch every role")
    .action(wire((endpoint: string, opts) => cmdLlmUse(endpoint, opts)));
  llm
    .command("set-model")
    .argument("<role>")
    .argument("<model>")
    .option("--endpoint <name>", "defaults to the endpoint that currently serves the role")
    .action(wire((role: string, model: string, opts) => cmdLlmSetModel(role, model, opts)));

  program
    .command("web")
    .option("--port <n>", "", intOption)
    .option("--token", "force a URL token (default: on only for non-loopback binds)")
    .option("--no-token", "force tokenless (loopback only)")
    .option("--open")
    .option("--host <host>", "bind address; defaults to config web.host (127.0.0.1). Use a LAN or tailscale address, or 0.0.0.0, to reach it from another machine")
    .option("--no-watch", "keep running after a plugin update instead of exiting for the supervisor to restart")
    .action(wire((opts) => cmdWeb(opts)));

  const worlds = program.command("worlds");
  worlds.command("list").action(wire(() => cmdWorldsList()));
  worlds
    .command("add")
    .argument("<name>")
    .option("--repos <repos...>")
    .option("--target <path>")
    .option("--llm <llm>")
    .option("--layout <layout>", "", "default")
    .option("--claude-config-dir <path>", "Claude config dir this world's skills and agents link into")
    .action(wire((name: string, opts) => cmdWorldsAdd(name, opts)));
  worlds
    .command("import-kb")
    .argument("<path>")
    .action(wire((path: string) => cmdWorldsImportKb(path)));

  const openclaw = program.command("openclaw").description("run the loop against an OpenClaw install");
  openclaw
    .command("install")
    .option("--world <name>")
    .option("--workspace <path>", "OpenClaw agent workspace; defaults to the one in openclaw.json")
    .option("--agents <id...>", "allowlist for OpenClaw hooks; defaults to no agents")
    .option("--enable", "also set plugins.entries enabled in openclaw.json")
    .option("--sil <path>", "absolute command the plugin runs as sil, e.g. a wrapper that loads an env file")
    .action(wire((opts) => cmdOpenclawInstall(opts)));
  openclaw
    .command("sync")
    .description("write rules and pending lessons into the workspace bootstrap file")
    .option("--world <name>")
    .option("--workspace <path>")
    .option("--file <name>", "bootstrap file inside the workspace", "AGENTS.md")
    .option("--limit <n>", "", intOption)
    .option("--dry-run")
    .action(wire((opts) => cmdOpenclawSync(opts)));
  openclaw
    .command("scan")
    .description("queue OpenClaw session transcripts for reflection")
    .option("--world <name>", "force a world instead of resolving one per session cwd")
    .option("--agents <ids>", "comma separated agent ids whose stores (SQLite or Postgres) are scanned")
    .option("--max-age-hours <n>", "", intOption)
    .option("--json")
    .action(wire((opts) => cmdOpenclawScan(opts)));
  openclaw
    .command("enqueue")
    .requiredOption("--session <id>")
    .option("--agent <id>")
    .option("--ended", "the session is over: do not wait for the idle window")
    .option("--world <name>")
    .option("--unavailable <reason>", "OpenClaw reported the transcript unavailable; recorded when the store has no events")
    .option("--json")
    .action(wire((opts) => cmdOpenclawEnqueue(opts)));
  openclaw
    .command("status")
    .option("--json")
    .action(wire((opts) => cmdOpenclawStatus(opts)));

  openclaw
    .command("deliver")
    .description("write the plugin's rules and lessons cache")
    .requiredOption("--world <name>")
    .action(wire((opts) => cmdOpenclawDeliver(opts)));
  openclaw
    .command("delivered")
    .description("count a plugin delivery once per OpenClaw session")
    .requiredOption("--world <name>")
    .requiredOption("--session <id>")
    .requiredOption("--lessons <a,b>")
    .action(wire((opts) => cmdOpenclawDelivered(opts)));
  openclaw
    .command("rule-delivered")
    .description("record the rule revisions supplied by an OpenClaw prompt hook")
    .requiredOption("--world <name>")
    .requiredOption("--session <id>")
    .requiredOption("--revisions <a,b>")
    .requiredOption("--at <timestamp>")
    .action(wire((opts) => cmdOpenclawRuleDelivered(opts)));
  openclaw
    .command("usage")
    .description("record an OpenClaw skill read")
    .requiredOption("--world <name>")
    .requiredOption("--session <id>")
    .requiredOption("--skill <name>")
    .action(wire((opts) => cmdOpenclawUsage(opts)));

  const codex = program.command("codex").description("let a Codex agent operate the loop");
  codex
    .command("install")
    .description("copy the loop skill into ~/.agents/skills and install the sil shim")
    .action(wire(() => cmdCodexInstall()));

  program
    .command("export")
    .description("write a migration bundle: config, worlds, reflections, learned repos and history")
    .argument("<path>", "destination directory, or a .tar.gz / .tgz archive")
    .option("--world <name...>", "worlds to export; defaults to every world")
    .option("--no-history", "leave usage, feedback and inbox files behind")
    .option("--force", "overwrite an existing destination")
    .action(wire((path: string, opts) => cmdExport(path, opts)));

  const imp = program.command("import");
  imp
    .command("bundle")
    .description("restore a migration bundle written by sil export")
    .argument("<path>", "bundle directory or .tar.gz / .tgz archive")
    .option("--world <name...>", "worlds to restore; defaults to every world in the bundle")
    .option("--force", "overwrite files this host already has")
    .action(wire((path: string, opts) => cmdImportBundle(path, opts)));
  imp
    .command("reflections")
    .argument("<dir>")
    .requiredOption("--world <name>")
    .action(wire((dir: string, opts) => cmdImportReflections(dir, opts)));
  imp
    .command("ledger")
    .argument("<file>")
    .requiredOption("--world <name>")
    .action(wire((file: string, opts) => cmdImportLedger(file, opts)));
  imp
    .command("payloads")
    .option("--days <n>", "how far back to read session transcripts (default 30)", intOption)
    .action(wire((opts) => cmdImportPayloads(opts)));

  const sched = program.command("schedule");
  sched
    .command("install")
    .option("--systemd")
    .option("--launchd")
    .option("--web")
    .option("--interval-min <n>", "", intOption)
    .option("--openclaw-agents <ids>", "comma separated OpenClaw agent ids: adds the store scan and plugin delivery jobs")
    .option("--openclaw-world <name>", "world the OpenClaw plugin's delivery cache is written for")
    .action(wire((opts) => cmdScheduleInstall(opts)));
  sched.command("uninstall").action(wire(() => cmdScheduleUninstall()));
  sched.command("show").action(wire(() => cmdScheduleShow()));

  program
    .command("logs")
    .argument("<name>")
    .option("--lines <n>", "", intOption)
    .action(wire((name: string, opts) => cmdLogs(name, opts)));

  const state = program.command("state").description("the loop-state database: status, migrate, export, quarantine, migrate-backend");
  state
    .command("status")
    .option("--json")
    .action(wire((opts) => cmdStateStatus(opts)));
  state
    .command("migrate")
    .description("import every legacy log file now")
    .action(wire(() => cmdStateMigrate()));
  state
    .command("export")
    .description("write every store back to its legacy file path")
    .option("--legacy-paths", "write to the original JSONL paths")
    .option("--force", "overwrite a file that already exists")
    .action(wire((opts) => cmdStateExport(opts)));
  state
    .command("migrate-backend")
    .description("move loop state between SQLite and postgres, with a parity check before the switch")
    .requiredOption("--to <backend>", "postgres or sqlite")
    .option("--dry-run", "copy and check parity, then roll back; nothing is switched")
    .option("--resume", "continue a migration the journal shows as interrupted")
    .option("--json")
    .action(wire((opts) => cmdStateMigrateBackend(opts)));
  state
    .command("quarantine")
    .description("list lines that could not be imported")
    .option("--drop <store>", "delete a store's quarantined lines")
    .option("--world <name>", "with --drop: only this world of a per-world store")
    .action(wire((opts) => cmdStateQuarantine(opts)));

  program.command("hook-snapshot").action(wire(() => cmdHookSnapshot()));

  program
    .command("ops")
    .description("read one bounded control request on stdin, write one response")
    .action(wire(() => cmdOps()));

  return program;
}

/** Parse argv and run the matched command. Returns the process exit code,
 * never throws for a known domain error (`ConfigError`, `ReviewError`,
 * `GitError`, `ProviderError`, `ValidationError`, `LockHeld`). */
export async function run(argv: string[], deps: Deps = defaultDeps): Promise<number> {
  let exitCode = 0;
  let ran = false;
  const program = buildProgram(
    deps,
    (n) => {
      exitCode = n;
    },
    () => {
      ran = true;
    },
  );

  try {
    await program.parseAsync(argv, { from: "user" });
  } catch (err) {
    if (err instanceof CommanderError) {
      // Commander's own parsing errors (help, version, missing required
      // option, unknown command) already printed their own message.
      return err.exitCode;
    }
    const mapped = mapKnownError(err);
    if (mapped !== null) return mapped;
    // Unexpected error: fail loud, keep the trace, still return a code.
    console.error(err instanceof Error ? (err.stack ?? err.message) : String(err));
    return 1;
  }

  if (!ran) {
    program.outputHelp();
    return 1;
  }
  return exitCode;
}

/** Resolve once stdout and stderr have handed everything queued to the OS, or after
 * `timeoutMs`. Bun drops output still queued on a pipe when `process.exit` runs: sil-wake
 * read 96 KiB of a 125 KiB `sil review show --json` and failed to parse it. */
export function endStdio(timeoutMs = 5000): Promise<void> {
  const end = (stream: NodeJS.WriteStream) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      stream.end(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  return Promise.all([end(process.stdout), end(process.stderr)]).then(() => undefined);
}

if (import.meta.main) {
  const code = await run(process.argv.slice(2));
  await endStdio();
  process.exit(code);
}
