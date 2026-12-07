import { Database } from "bun:sqlite";
import { dirname, join } from "node:path";
import { fsx, ledgerPath, paths, StateReadError, ValidationError, type World } from "@sil/core";
import { listLessonsStrict, loadLedger, managedRuleRevisions, markDelivered } from "@sil/store";
import { DEFAULT_LESSON_LIMIT, fitRules, MAX_BLOCK_CHARS, renderBlock, rulesText } from "./workspace.ts";

export interface DeliveryCache {
  version: 1;
  world: string;
  generated_at: string;
  rules: string;
  lessons: Array<{ id: string; text: string }>;
  rule_revisions?: string[];
}

export function deliveryCacheFile(world: string): string {
  return join(paths.stateDir(), "openclaw", `delivery-${paths.safeComponent(world)}.json`);
}

export function buildDeliveryCache(world: World, limit = DEFAULT_LESSON_LIMIT): DeliveryCache {
  const fullRules = rulesText(world);
  const rules = fitRules(world.name, fullRules, MAX_BLOCK_CHARS);
  const ruleRevisions = [];
  if (rules.includes("<!--rule:")) {
    const deliveredLines = new Set(rules.split("\n"));
    for (const revision of managedRuleRevisions(fullRules, loadLedger(ledgerPath(world)).entries).values()) {
      if (deliveredLines.has(revision.line)) ruleRevisions.push(revision.token);
    }
  }
  const lessons: DeliveryCache["lessons"] = [];
  const lines: string[] = [];
  // Strict: a tolerant read would turn one unreadable lesson into an empty
  // list and overwrite a good cache with it.
  const candidates = world.lessons?.delivery === "off" ? [] : listLessonsStrict(world.name).slice(0, limit);
  for (const { id, text } of candidates) {
    const next = `- ${text}`;
    if (renderBlock(world.name, rules, [...lines, next]).length > MAX_BLOCK_CHARS) break;
    lines.push(next);
    lessons.push({ id, text });
  }
  return { version: 1, world: world.name, generated_at: fsx.nowIso(), rules, lessons, ...(ruleRevisions.length && { rule_revisions: ruleRevisions }) };
}

export function writeDeliveryCache(world: World, limit?: number): string {
  const path = deliveryCacheFile(world.name);
  fsx.writeJson(path, buildDeliveryCache(world, limit));
  return path;
}

function readReceipt(path: string): Record<string, string[]> {
  try {
    const text = fsx.readTextIfPresent(path);
    if (text === null) return {};
    const raw: unknown = JSON.parse(text);
    if (raw && typeof raw === "object" && !Array.isArray(raw) && Object.values(raw).every(
      (ids: unknown) => Array.isArray(ids) && ids.every((id: unknown) => typeof id === "string"),
    )) return raw as Record<string, string[]>;
    throw new Error("expected a map of worlds to lesson ids");
  } catch (err) {
    throw new StateReadError(`cannot read delivery receipt ${path}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function recordSessionDelivery(worldName: string, sessionId: string, lessonIds: string[]): string[] {
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(sessionId) || sessionId === "." || sessionId === "..") {
    throw new ValidationError("invalid OpenClaw session id");
  }
  const dir = join(paths.stateDir(), "openclaw", "delivered");
  const path = join(dir, `${sessionId}.json`);
  fsx.ensureDir(dir);

  // The inbox increment is a file read-modify-write, so different sessions
  // also need serialization. SQLite releases this lock on process exit.
  const lock = new Database(join(dirname(dir), "delivery-lock.sqlite"));
  try {
    lock.exec("PRAGMA busy_timeout = 5000");
    return lock.transaction(() => {
      const receipt = readReceipt(path);
      const seen = new Set(Object.hasOwn(receipt, worldName) ? receipt[worldName] : []);
      const counted: string[] = [];
      for (const id of new Set(lessonIds)) {
        if (seen.has(id)) continue;
        // Persist the receipt first so a process crash can undercount, but a retry cannot double count.
        seen.add(id);
        fsx.writeJson(path, { ...receipt, [worldName]: [...seen] });
        if (markDelivered(worldName, id) === null) {
          seen.delete(id);
          fsx.writeJson(path, { ...receipt, [worldName]: [...seen] });
        } else {
          counted.push(id);
        }
      }
      return counted;
    }).immediate();
  } finally {
    lock.close();
  }
}
