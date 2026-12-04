// Render and install systemd user units / launchd agents for the worker and
// web UI.
//
// Every unit's ExecStart points at the shim `~/.local/bin/sil` (scripts/sil,
// installed here), never at a path inside one plugin version. A plugin
// upgrade changes `${CLAUDE_PLUGIN_ROOT}`; the shim resolves the current
// install at call time, so an installed schedule never goes stale.

import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { paths } from "@sil/core";

export const SYSTEMD_WORKER_UNITS = ["sil-worker.service", "sil-worker.timer"] as const;
export const SYSTEMD_WEB_UNIT = "sil-web.service";
export const SYSTEMD_OPENCLAW_UNITS = ["sil-openclaw-scan.service", "sil-openclaw-scan.timer", "sil-deliver.service", "sil-deliver.timer"] as const;
export const SYSTEMD_OPENCLAW_TIMERS = ["sil-openclaw-scan.timer", "sil-deliver.timer"] as const;
export const LAUNCHD_OPENCLAW_PLISTS = ["com.raqz.sil-openclaw-scan.plist", "com.raqz.sil-deliver.plist"] as const;
/** Holds LITELLM_API_KEY and SIL_REDACTION_PATTERNS on a gateway host. */
export const OPENCLAW_ENV_FILE = "%h/.config/sil/env";
export const OPENCLAW_SCAN_MIN = 10;
export const OPENCLAW_DELIVER_MIN = 2;
export const OPENCLAW_SCAN_MAX_AGE_HOURS = 24;

/** The gateway jobs: scan the agents' stores, refresh the plugin's cache. */
export interface OpenclawSchedule {
  agents: string[];
  world: string;
}

export function validateOpenclawSchedule(oc: OpenclawSchedule): void {
  if (oc.agents.length === 0) throw new Error("--openclaw-agents needs at least one agent id");
  for (const id of oc.agents) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id)) throw new Error(`invalid OpenClaw agent id ${JSON.stringify(id)}`);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(oc.world)) throw new Error(`invalid world name ${JSON.stringify(oc.world)}`);
}
export const LAUNCHD_WORKER_PLIST = "com.raqz.sil-worker.plist";
export const LAUNCHD_WEB_PLIST = "com.raqz.sil-web.plist";
/** Labels written by earlier releases; uninstall still removes them. */
export const LEGACY_LAUNCHD_PLISTS = ["com.kolezka.sil-worker.plist", "com.kolezka.sil-web.plist"] as const;
const LAUNCHD_PREFIXES = ["com.raqz.sil-", "com.kolezka.sil-"] as const;

/** Runs a command and never throws; tests inject a fake so no real
 * systemctl/launchctl is ever invoked. */
/** Exit code, null when the binary is missing; void counts as success. */
export type Runner = (cmd: string[]) => number | null | void;

/** Run the commands that activate the schedule; one line per failure. */
function activate(run: Runner, cmds: string[][]): string[] {
  const failed: string[] = [];
  for (const cmd of cmds) {
    const code = run(cmd);
    if (code === null) failed.push(`${cmd.join(" ")}: ${cmd[0]} not found`);
    else if (typeof code === "number" && code !== 0) failed.push(`${cmd.join(" ")}: exit ${code}`);
  }
  return failed;
}

export const realRunner: Runner = (cmd) => {
  // Bun.spawnSync throws when the binary is missing, which is the normal case
  // for systemctl on macOS and launchctl on Linux. Uninstall runs both kinds.
  try {
    return Bun.spawnSync(cmd, { stdout: "ignore", stderr: "ignore" }).exitCode;
  } catch {
    // A missing tool: uninstall runs both kinds and ignores it, install reports it.
    return null;
  }
};

// Bun's homedir() does not follow a HOME change made after startup, so a test
// that points HOME at a temp dir would still write into the real LaunchAgents.
export function home(): string {
  return process.env["HOME"] || homedir();
}

export function shimPath(): string {
  return join(home(), ".local", "bin", "sil");
}

export function systemdDir(): string {
  return join(home(), ".config", "systemd", "user");
}

export function launchdDir(): string {
  return join(home(), "Library", "LaunchAgents");
}

// launchd and systemd both start a job with this minimal PATH (verified on
// macOS): no bun, no claude, whatever else a login shell's profile adds.
// Exported so status.ts can probe a pre-PR-48 unit (one with no baked PATH)
// under the same PATH the OS actually gives it, instead of duplicating this.
export const MINIMAL_PATH = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

// Binaries MINIMAL_PATH does not carry; git already lives in /usr/bin. Each
// install resolves claude/bun's dir from whatever PATH ran it, not a guess.
export const WORKER_BINS = ["claude", "bun"] as const;

// Interpreters the user's hooks run under. The worker's claude fires those hooks,
// so a missing one fails them (exit 127). Optional: baked when found, never warned.
export const HOOK_BINS = ["node", "python3"] as const;

/** The directory on `envPath` holding an executable named `bin`, or null. */
export function resolveBinDir(bin: string, envPath: string): string | null {
  const resolved = Bun.which(bin, { PATH: envPath });
  return resolved ? dirname(resolved) : null;
}

/** Each WORKER_BINS entry resolved from `envPath`, or null where it could
 * not be. install() reports this so a miss is a loud warning, not a repeat
 * of the bug this file exists to fix. */
export function resolveWorkerBins(envPath: string): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const bin of WORKER_BINS) out[bin] = resolveBinDir(bin, envPath);
  return out;
}

/** The PATH to bake into the installed unit: resolved WORKER_BINS dirs ahead
 * of MINIMAL_PATH, then resolved HOOK_BINS dirs last so they never shadow a
 * system tool. An unresolved bin is left out here, never an error;
 * resolveWorkerBins is where a caller checks for a miss. */
export function workerPath(envPath: string): string {
  const dirs: string[] = [];
  const add = (dir: string | null) => {
    if (dir && !dirs.includes(dir)) dirs.push(dir);
  };
  for (const dir of Object.values(resolveWorkerBins(envPath))) add(dir);
  for (const dir of MINIMAL_PATH) add(dir);
  for (const bin of HOOK_BINS) add(resolveBinDir(bin, envPath));
  return dirs.join(":");
}

// systemd expands a bare % as a specifier, so a literal one needs doubling;
// quoting the assignment also protects a space in a resolved bin dir.
function systemdPathLine(path: string): string {
  return `Environment="PATH=${path.replace(/%/g, "%%")}"`;
}

function systemdTimer(description: string, everyMin: number): string {
  return ["[Unit]", `Description=${description}`, "", "[Timer]", "OnBootSec=2min", `OnUnitActiveSec=${everyMin}min`, "", "[Install]", "WantedBy=timers.target", ""].join("\n");
}

export function renderSystemd(intervalMin: number, web: boolean, envPath: string, openclaw?: OpenclawSchedule): Record<string, string> {
  const shim = shimPath();
  // A missing env file fails the unit on purpose: without it the gateway
  // worker would reflect with no model key and no redaction patterns.
  const pathLine = systemdPathLine(workerPath(envPath)) + (openclaw ? `\nEnvironmentFile=${OPENCLAW_ENV_FILE}` : "");
  const deliver = openclaw ? `${shim} openclaw deliver --world ${openclaw.world}` : "";
  const units: Record<string, string> = {
    "sil-worker.service": [
      "[Unit]",
      "Description=self-improvement-loop worker, one pass",
      "",
      "[Service]",
      "Type=oneshot",
      pathLine,
      `ExecStart=${shim} worker --once`,
      // A lesson accepted or retired since the last pass reaches the gateway
      // without waiting for the deliver timer.
      ...(openclaw ? [`ExecStartPost=${deliver}`] : []),
      "",
    ].join("\n"),
    "sil-worker.timer": [
      "[Unit]",
      "Description=self-improvement-loop worker schedule",
      "",
      "[Timer]",
      "OnBootSec=5min",
      `OnUnitActiveSec=${intervalMin}min`,
      "",
      "[Install]",
      "WantedBy=timers.target",
      "",
    ].join("\n"),
  };
  if (web) {
    units[SYSTEMD_WEB_UNIT] = [
      "[Unit]",
      "Description=self-improvement-loop web UI",
      "",
      "[Service]",
      "Type=simple",
      pathLine,
      // The gateway proxy reads the token file even for GETs, and a loopback
      // `sil web` mints none unless asked.
      `ExecStart=${shim} web${openclaw ? " --token" : ""}`,
      // always, not on-failure: `sil web` exits 0 on a plugin update so the
      // restart picks up the new version.
      "Restart=always",
      "RestartSec=2",
      "",
      "[Install]",
      "WantedBy=default.target",
      "",
    ].join("\n");
  }
  if (openclaw) {
    units["sil-openclaw-scan.service"] = [
      "[Unit]",
      "Description=self-improvement-loop: queue finished OpenClaw sessions",
      "",
      "[Service]",
      "Type=oneshot",
      pathLine,
      `ExecStart=${shim} openclaw scan --agents ${openclaw.agents.join(",")} --max-age-hours ${OPENCLAW_SCAN_MAX_AGE_HOURS} --world ${openclaw.world}`,
      "",
    ].join("\n");
    units["sil-openclaw-scan.timer"] = systemdTimer("self-improvement-loop OpenClaw scan schedule", OPENCLAW_SCAN_MIN);
    units["sil-deliver.service"] = [
      "[Unit]",
      "Description=self-improvement-loop: refresh the OpenClaw plugin's lesson cache",
      "",
      "[Service]",
      "Type=oneshot",
      pathLine,
      `ExecStart=${deliver}`,
      "",
    ].join("\n");
    units["sil-deliver.timer"] = systemdTimer("self-improvement-loop OpenClaw delivery schedule", OPENCLAW_DELIVER_MIN);
  }
  return units;
}

/** The PATH a rendered unit declares, or null (a hand-edited or pre-fix
 * file might have none). Used by `sil schedule show` and by tests. */
export function unitPath(kind: "systemd" | "launchd", content: string): string | null {
  if (kind === "systemd") {
    const m = content.match(/^Environment="PATH=(.*)"$/m);
    return m ? m[1]!.replace(/%%/g, "%") : null;
  }
  // Parsed, not pattern-matched: plutil reflows the file, and comments or
  // CDATA can hold text that looks like a PATH key.
  const top = parsePlist(content);
  const env = isDict(top) && Object.hasOwn(top, "EnvironmentVariables") ? top["EnvironmentVariables"] : null;
  const path = isDict(env) && Object.hasOwn(env, "PATH") ? env["PATH"] : null;
  return typeof path === "string" ? path : null;
}

type PlistValue = string | boolean | PlistValue[] | PlistDict;
interface PlistDict {
  [key: string]: PlistValue;
}

function isDict(v: PlistValue | null | undefined): v is PlistDict {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// A worker plist is a few hundred bytes and three levels deep; anything past
// these limits is not ours, and refusing it keeps the parser from overflowing.
const MAX_PLIST_CHARS = 1_000_000;
const MAX_PLIST_DEPTH = 32;

/** The top-level value of an XML plist, or null when it is not one we can
 * read. One forward pass with indexOf, so the cost stays linear. */
function parsePlist(xml: string): PlistValue | null {
  if (xml.length > MAX_PLIST_CHARS) return null;
  let i = 0;

  // Skips whitespace, comments, the XML declaration and the doctype.
  const skipMisc = (): boolean => {
    for (;;) {
      while (i < xml.length && /\s/.test(xml[i]!)) i++;
      if (xml.startsWith("<!--", i)) {
        const end = xml.indexOf("-->", i + 4);
        if (end === -1) return false;
        i = end + 3;
      } else if (xml.startsWith("<?", i) || xml.startsWith("<!DOCTYPE", i)) {
        const end = xml.indexOf(">", i);
        if (end === -1) return false;
        i = end + 1;
      } else {
        return true;
      }
    }
  };

  // Character data up to `</tag>`, with CDATA kept as text and comments dropped.
  const readText = (tag: string): string | null => {
    let out = "";
    for (;;) {
      const lt = xml.indexOf("<", i);
      if (lt === -1) return null;
      out += xmlUnescape(xml.slice(i, lt));
      i = lt;
      if (xml.startsWith("<![CDATA[", i)) {
        const end = xml.indexOf("]]>", i + 9);
        if (end === -1) return null;
        out += xml.slice(i + 9, end);
        i = end + 3;
      } else if (xml.startsWith("<!--", i)) {
        const end = xml.indexOf("-->", i + 4);
        if (end === -1) return null;
        i = end + 3;
      } else if (xml.startsWith(`</${tag}>`, i)) {
        i += tag.length + 3;
        return out;
      } else {
        return null;
      }
    }
  };

  const readValue = (depth: number): PlistValue | null => {
    if (depth > MAX_PLIST_DEPTH || !skipMisc() || xml[i] !== "<") return null;
    const close = xml.indexOf(">", i);
    if (close === -1) return null;
    const raw = xml.slice(i + 1, close).trim();
    i = close + 1;
    if (raw.endsWith("/")) {
      const name = raw.slice(0, -1).trim();
      if (name === "true") return true;
      if (name === "false") return false;
      if (name === "dict") return Object.create(null) as PlistDict;
      if (name === "array") return [];
      return name === "string" ? "" : null;
    }
    const name = raw.split(/\s/, 1)[0]!;
    if (name === "dict") {
      const dict = Object.create(null) as PlistDict;
      for (;;) {
        if (!skipMisc()) return null;
        if (xml.startsWith("</dict>", i)) {
          i += 7;
          return dict;
        }
        if (!xml.startsWith("<key>", i)) return null;
        i += 5;
        const key = readText("key");
        if (key === null) return null;
        const value = readValue(depth + 1);
        if (value === null) return null;
        dict[key] = value;
      }
    }
    if (name === "array") {
      const items: PlistValue[] = [];
      for (;;) {
        if (!skipMisc()) return null;
        if (xml.startsWith("</array>", i)) {
          i += 8;
          return items;
        }
        const value = readValue(depth + 1);
        if (value === null) return null;
        items.push(value);
      }
    }
    // string, integer, real, date, data: all kept as their text.
    return readText(name);
  };

  // Exactly one <plist> root and nothing after it, the way plutil reads it.
  if (!skipMisc() || !(xml.startsWith("<plist>", i) || xml.startsWith("<plist ", i))) return null;
  const open = xml.indexOf(">", i);
  if (open === -1) return null;
  i = open + 1;
  const inner = readValue(1);
  if (inner === null || !skipMisc() || !xml.startsWith("</plist>", i)) return null;
  i += 8;
  return skipMisc() && i === xml.length ? inner : null;
}

// A path containing & < or > breaks plist XML (plutil -lint rejects it and
// launchd then refuses to load the agent), so every <string> value is escaped.
function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const NAMED_ENTITIES: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };

// One pass, so "&amp;lt;" stays "&lt;". Numeric references decode the way
// plutil does; one outside Unicode is left as written.
function xmlUnescape(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|quot|apos|amp);/g, (whole, ref: string) => {
    if (!ref.startsWith("#")) return NAMED_ENTITIES[ref]!;
    const code = ref[1] === "x" ? Number.parseInt(ref.slice(2), 16) : Number.parseInt(ref.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

// launchd drops stdout and stderr unless told where to put them. Both go to
// the same file `sil logs <name>` reads.
function launchdLogKeys(name: "worker" | "web"): string[] {
  const log = xmlEscape(paths.logFile(name));
  return [`  <key>StandardOutPath</key><string>${log}</string>`, `  <key>StandardErrorPath</key><string>${log}</string>`];
}

function launchdPathKeys(envPath: string): string[] {
  const path = xmlEscape(workerPath(envPath));
  return ["  <key>EnvironmentVariables</key><dict>", `    <key>PATH</key><string>${path}</string>`, "  </dict>"];
}

function launchdInterval(label: string, args: string[], everyMin: number, envPath: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    `  <key>Label</key><string>com.raqz.sil-${label}</string>`,
    "  <key>ProgramArguments</key><array>",
    ...[shimPath(), ...args].map((a) => `    <string>${xmlEscape(a)}</string>`),
    "  </array>",
    `  <key>StartInterval</key><integer>${everyMin * 60}</integer>`,
    "  <key>RunAtLoad</key><true/>",
    ...launchdPathKeys(envPath),
    ...launchdLogKeys("worker"),
    "</dict></plist>",
    "",
  ].join("\n");
}

export function renderLaunchd(intervalMin: number, web: boolean, envPath: string, openclaw?: OpenclawSchedule): Record<string, string> {
  const shim = xmlEscape(shimPath());
  const intervalS = intervalMin * 60;
  const units: Record<string, string> = {
    [LAUNCHD_WORKER_PLIST]: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0"><dict>',
      "  <key>Label</key><string>com.raqz.sil-worker</string>",
      "  <key>ProgramArguments</key><array>",
      `    <string>${shim}</string>`,
      "    <string>worker</string>",
      "    <string>--once</string>",
      "  </array>",
      `  <key>StartInterval</key><integer>${intervalS}</integer>`,
      "  <key>RunAtLoad</key><true/>",
      ...launchdPathKeys(envPath),
      ...launchdLogKeys("worker"),
      "</dict></plist>",
      "",
    ].join("\n"),
  };
  if (web) {
    units[LAUNCHD_WEB_PLIST] = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0"><dict>',
      "  <key>Label</key><string>com.raqz.sil-web</string>",
      "  <key>ProgramArguments</key><array>",
      `    <string>${shim}</string>`,
      "    <string>web</string>",
      ...(openclaw ? ["    <string>--token</string>"] : []),
      "  </array>",
      "  <key>KeepAlive</key><true/>",
      "  <key>RunAtLoad</key><true/>",
      ...launchdPathKeys(envPath),
      ...launchdLogKeys("web"),
      "</dict></plist>",
      "",
    ].join("\n");
  }
  if (openclaw) {
    units[LAUNCHD_OPENCLAW_PLISTS[0]] = launchdInterval(
      "openclaw-scan",
      ["openclaw", "scan", "--agents", openclaw.agents.join(","), "--max-age-hours", String(OPENCLAW_SCAN_MAX_AGE_HOURS), "--world", openclaw.world],
      OPENCLAW_SCAN_MIN,
      envPath,
    );
    units[LAUNCHD_OPENCLAW_PLISTS[1]] = launchdInterval("deliver", ["openclaw", "deliver", "--world", openclaw.world], OPENCLAW_DELIVER_MIN, envPath);
  }
  return units;
}

/** A symlink at an install destination is the user's own wiring. Copying onto
 * it would overwrite the file it points at, often a tracked file in a checkout. */
export function isSymlink(p: string): boolean {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw e;
  }
}

export function installShim(): string {
  const dest = shimPath();
  if (isSymlink(dest)) return dest;
  mkdirSync(dirname(dest), { recursive: true });
  const src = join(paths.pluginRoot(), "scripts", "sil");
  copyFileSync(src, dest);
  chmodSync(dest, 0o755);
  return dest;
}

/** Pick the supervisor: an explicit flag, else the one this platform has. */
export function resolveKind(opts: { systemd?: boolean; launchd?: boolean }, platform: string = process.platform): "systemd" | "launchd" {
  if (opts.systemd && opts.launchd) throw new Error("sil schedule install takes only one of --systemd or --launchd");
  if (opts.systemd) return "systemd";
  if (opts.launchd) return "launchd";
  if (platform === "darwin") return "launchd";
  if (platform === "linux") return "systemd";
  throw new Error(`no default supervisor on ${platform}, pass --systemd or --launchd`);
}

export interface InstallResult {
  written: string[];
  /** WORKER_BINS resolved at install time; a null means the scheduled job
   * will hit this file's bug for that bin until a reinstall finds it. */
  resolvedBins: Record<string, string | null>;
  /** Supervisor commands that failed, one line each; the units are written. */
  failed: string[];
}

/** Write the units for `kind` (systemd | launchd) and load them. Idempotent:
 * re-running overwrites the same files. `envPath` resolves WORKER_BINS; it
 * defaults to this process's own PATH, the interactive shell `sil schedule
 * install` normally runs under. */
export function install(
  kind: "systemd" | "launchd",
  intervalMin = 60,
  web = false,
  run: Runner = realRunner,
  envPath: string = process.env["PATH"] ?? "",
  openclaw?: OpenclawSchedule,
): InstallResult {
  if (openclaw) validateOpenclawSchedule(openclaw);
  installShim();
  const resolvedBins = resolveWorkerBins(envPath);
  if (kind === "systemd") {
    const d = systemdDir();
    mkdirSync(d, { recursive: true });
    const written: string[] = [];
    for (const [name, content] of Object.entries(renderSystemd(intervalMin, web, envPath, openclaw))) {
      const p = join(d, name);
      writeFileSync(p, content, "utf8");
      written.push(p);
    }
    const failed = activate(run, [
      ["systemctl", "--user", "daemon-reload"],
      ["systemctl", "--user", "enable", "--now", "sil-worker.timer"],
      ...(web ? [["systemctl", "--user", "enable", "--now", SYSTEMD_WEB_UNIT]] : []),
      ...(openclaw ? SYSTEMD_OPENCLAW_TIMERS.map((t) => ["systemctl", "--user", "enable", "--now", t]) : []),
    ]);
    return { written, resolvedBins, failed };
  }
  if (kind === "launchd") {
    const d = launchdDir();
    mkdirSync(d, { recursive: true });
    // launchd does not create the parent dir of StandardOutPath.
    mkdirSync(dirname(paths.logFile("worker")), { recursive: true });
    const written: string[] = [];
    const loads: string[][] = [];
    for (const [name, content] of Object.entries(renderLaunchd(intervalMin, web, envPath, openclaw))) {
      const p = join(d, name);
      writeFileSync(p, content, "utf8");
      written.push(p);
      // load refuses an agent that is already loaded, so a reinstall would
      // keep running the old settings. unload first; its failure when nothing
      // is loaded is expected, the load's is not.
      run(["launchctl", "unload", p]);
      loads.push(["launchctl", "load", p]);
    }
    return { written, resolvedBins, failed: activate(run, loads) };
  }
  throw new Error(`unknown schedule kind: ${JSON.stringify(kind)}, use systemd or launchd`);
}

/** Stop and remove whatever units of `kind` are installed. A no-op, not an
 * error, when nothing is installed. */
export function uninstall(kind: "systemd" | "launchd", run: Runner = realRunner): string[] {
  if (kind === "systemd") {
    const d = systemdDir();
    run(["systemctl", "--user", "disable", "--now", "sil-worker.timer"]);
    run(["systemctl", "--user", "disable", "--now", SYSTEMD_WEB_UNIT]);
    for (const t of SYSTEMD_OPENCLAW_TIMERS) run(["systemctl", "--user", "disable", "--now", t]);
    const removed: string[] = [];
    for (const name of [...SYSTEMD_WORKER_UNITS, SYSTEMD_WEB_UNIT, ...SYSTEMD_OPENCLAW_UNITS]) {
      const p = join(d, name);
      if (existsSync(p)) {
        rmSync(p);
        removed.push(p);
      }
    }
    run(["systemctl", "--user", "daemon-reload"]);
    return removed;
  }
  if (kind === "launchd") {
    const d = launchdDir();
    const removed: string[] = [];
    for (const name of [LAUNCHD_WORKER_PLIST, LAUNCHD_WEB_PLIST, ...LAUNCHD_OPENCLAW_PLISTS, ...LEGACY_LAUNCHD_PLISTS]) {
      const p = join(d, name);
      if (existsSync(p)) {
        run(["launchctl", "unload", p]);
        rmSync(p);
        removed.push(p);
      }
    }
    return removed;
  }
  throw new Error(`unknown schedule kind: ${JSON.stringify(kind)}, use systemd or launchd`);
}

/** What is currently installed, by kind. Reads the filesystem, runs nothing. */
export function show(): { systemd: string[]; launchd: string[] } {
  const d = systemdDir();
  const systemd = existsSync(d) ? readdirSync(d).filter((n) => n.startsWith("sil-")).sort() : [];
  const ld = launchdDir();
  const launchd = existsSync(ld) ? readdirSync(ld).filter((n) => LAUNCHD_PREFIXES.some((pre) => n.startsWith(pre)) && n.endsWith(".plist")).sort() : [];
  return { systemd, launchd };
}
