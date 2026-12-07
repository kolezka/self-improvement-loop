import { createHash } from "node:crypto";
import { join } from "node:path";
import { fsx, RULE_END, RULE_START, servedType, targetRoot, type Ledger, type World } from "@sil/core";

export function managedRuleText(world: World): string {
  if (!world.rules_inject) return "";
  const text = fsx.readTextIfPresent(join(targetRoot(world), world.layout.rules_file)) ?? "";
  const start = text.indexOf(RULE_START);
  const end = text.indexOf(RULE_END);
  return start === -1 || end < start ? "" : text.slice(start + RULE_START.length, end).trim();
}

/** An exact managed bullet and the acceptance that made it live. Duplicate
 * tags make the attribution ambiguous, so neither bullet gets a revision. */
export function managedRuleRevisions(rules: string, entries: Ledger["entries"]): Map<string, { line: string; token: string; acceptedAt: string }> {
  const revisions = new Map<string, { line: string; token: string; acceptedAt: string }>();
  const seen = new Set<string>();
  for (const line of rules.split("\n")) {
    const pattern = /^\s*-\s+.+\s<!--rule:([a-z0-9][a-z0-9-]{0,127})-->\s*$/.exec(line)?.[1];
    if (!pattern || !Object.hasOwn(entries, pattern)) continue;
    if (seen.has(pattern)) {
      revisions.delete(pattern);
      continue;
    }
    seen.add(pattern);
    const entry = entries[pattern]!;
    const acceptedAt = entry.revised_at ?? entry.promoted_at;
    if (entry.status !== "promoted" || entry.origin === "inline" || servedType(entry) !== "rule" || !acceptedAt) continue;
    const digest = createHash("sha256").update(JSON.stringify([acceptedAt, line])).digest("hex");
    revisions.set(pattern, { line, token: `${pattern}:${digest}`, acceptedAt });
  }
  return revisions;
}
