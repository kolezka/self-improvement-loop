// Sync needs git 2.46: the ready refs are recorded in one `update-ref --stdin`
// transaction that uses `symref-update`, which older gits do not know.

import { run, SyncError } from "./run.ts";

const MIN_MAJOR = 2;
const MIN_MINOR = 46;

interface VersionAnswer {
  code: number | null;
  stdout: string;
}

let probe: (() => VersionAnswer) | null = null;
// The refusal, or null when git is new enough; undefined until asked.
let verdict: string | null | undefined;

/** For tests: answer in place of `git version`; a string is an exit 0. Null restores the real git.
 * Either way the next check asks again. */
export function setGitVersionProbe(fn: (() => string | VersionAnswer) | null): void {
  probe =
    fn === null
      ? null
      : () => {
          const answer = fn();
          return typeof answer === "string" ? { code: 0, stdout: answer } : answer;
        };
  verdict = undefined;
}

function ask(): string {
  let answer: VersionAnswer;
  if (probe !== null) answer = probe();
  else {
    const res = run(process.cwd(), ["version"]);
    answer = { code: res.code, stdout: res.stdout.toString() };
  }
  // A git that failed says nothing about its version, whatever it printed.
  if (answer.code !== 0) throw new SyncError(`git version exited ${answer.code}`);
  return answer.stdout;
}

function judge(): string | null {
  const needs = `sil sync needs git ${MIN_MAJOR}.${MIN_MINOR} or newer`;
  let text: string;
  try {
    text = ask();
  } catch (e) {
    return `${needs} (${(e as Error).message})`;
  }
  // The third number may be missing or a word: 2.46.0-rc1, 2.50.GIT, 2.47.1.windows.1.
  const m = /^git version (\d+)\.(\d+)(?:\.(\d+))?/.exec(text);
  if (!m) return `${needs} (could not read a version from ${JSON.stringify(text.trim().slice(0, 80))})`;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  if (major > MIN_MAJOR || (major === MIN_MAJOR && minor >= MIN_MINOR)) return null;
  return `${needs} (found ${m[0].slice("git version ".length)})`;
}

/** Throws SyncError when the installed git is older than sync needs. Git is
 * asked once per process. Call it before the first sync side effect. */
export function requireSyncGit(): void {
  if (verdict === undefined) verdict = judge();
  if (verdict !== null) throw new SyncError(verdict);
}
