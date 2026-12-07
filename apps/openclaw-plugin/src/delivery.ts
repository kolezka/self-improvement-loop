import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

const MAX_BYTES = 64 * 1024;
/** A cache older than this means the deliver timer stopped: its rules may be
 * retired ones, so the hook injects nothing. The timer runs well inside it. */
export const DELIVERY_MAX_AGE_MS = 24 * 3_600_000;
const LESSON_ID = /^[A-Za-z0-9._-]{1,128}$/;
const RULE_REVISION = /^[a-z0-9][a-z0-9-]{0,127}:[0-9a-f]{64}$/;

export interface Delivery {
  appendSystemContext?: string;
  prependContext?: string;
  lessonIds: string[];
  ruleRevisions: string[];
}

interface Lesson {
  id: string;
  text: string;
}

function validLesson(item: unknown): item is Lesson {
  const lesson = item as Partial<Lesson> | null;
  return typeof lesson?.id === "string" && LESSON_ID.test(lesson.id) && typeof lesson.text === "string" && lesson.text.trim() !== "";
}

function readSmallFile(file: string): string {
  let fd: number | undefined;
  try {
    // Inspect the open inode, not the path: the writer can rename over it.
    fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error("expected a regular file of at most 64 KiB");
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (n === 0) break;
      size += n;
    }
    if (size !== stat.size) throw new Error("size changed while reading");
    return bytes.toString("utf8", 0, size);
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** Reads the delivery cache `sil openclaw deliver` writes. Never throws: a
 * bad cache disables delivery for this turn and says why. */
export function createDeliveryReader(log: (message: string) => void, now: () => number = Date.now) {
  let warnedMissing = false;
  let warnedStale = false;
  return (file: string, world: string): Delivery => {
    try {
      const cache = JSON.parse(readSmallFile(file));
      if (cache?.version !== 1) throw new Error("expected version 1");
      if (cache.world !== world) throw new Error("unexpected world");
      if (typeof cache.generated_at !== "string" || !Number.isFinite(Date.parse(cache.generated_at)) ||
          typeof cache.rules !== "string" || !Array.isArray(cache.lessons) || !cache.lessons.every(validLesson) ||
          (cache.rule_revisions !== undefined && (!cache.rules || !Array.isArray(cache.rule_revisions) ||
            !cache.rule_revisions.every((item: unknown) => typeof item === "string" && RULE_REVISION.test(item))))) {
        throw new Error("invalid cache fields");
      }
      if (now() - Date.parse(cache.generated_at) > DELIVERY_MAX_AGE_MS) {
        if (!warnedStale) log(`sil delivery cache is stale (generated ${cache.generated_at}): is the sil deliver timer running?`);
        warnedStale = true;
        return { lessonIds: [], ruleRevisions: [] };
      }
      warnedStale = false;
      const lessons: Lesson[] = cache.lessons;
      return {
        ...(cache.rules && { appendSystemContext: cache.rules as string }),
        ...(lessons.length > 0 && { prependContext: lessons.map(({ text }) => `- ${text}`).join("\n") }),
        lessonIds: lessons.map(({ id }) => id),
        ruleRevisions: cache.rule_revisions ?? [],
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        if (!warnedMissing) log(`sil delivery cache is missing: ${file}`);
        warnedMissing = true;
      } else {
        // JSON errors can include fragments of the rules or lessons.
        const reason = err instanceof SyntaxError ? "invalid JSON" : code ?? (err as Error).message;
        log(`sil delivery cache could not be read: ${reason}`);
      }
      return { lessonIds: [], ruleRevisions: [] };
    }
  };
}
