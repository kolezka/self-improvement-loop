import { readFileSync } from "node:fs";
import { ValidationError } from "@sil/core";
import { qualifyHarness } from "@sil/curriculum/harness";
import { scoreHarness } from "@sil/curriculum/harness-score";

function readInput(path: string, label: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path));
  } catch {
    throw new ValidationError(`cannot read ${label} as UTF-8`);
  }
}

export function cmdHarnessQualify(path: string): number {
  const { digest, diagnoses } = qualifyHarness(readInput(path, "manifest"));
  console.log(JSON.stringify({ digest, diagnoses }, null, 2));
  return 0;
}

export function cmdHarnessScore(path: string, results: string, opts: { digest: string; smoke?: string }): number {
  const raw = readInput(path, "manifest");
  const input = readInput(results, "results");
  let rows: unknown;
  try {
    rows = JSON.parse(input);
  } catch {
    throw new ValidationError("invalid results JSON");
  }
  console.log(JSON.stringify(scoreHarness(raw, rows, opts.digest, opts.smoke), null, 2));
  return 0;
}
