import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

const MAX_BYTES = 64 * 1024;
const LESSON_ID = /^[A-Za-z0-9._-]{1,128}$/;

export interface Delivery {
  appendSystemContext?: string;
  prependContext?: string;
  lessonIds: string[];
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
export function createDeliveryReader(log: (message: string) => void) {
  let warnedMissing = false;
  return (file: string, world: string): Delivery => {
    try {
      const cache = JSON.parse(readSmallFile(file));
      if (cache?.version !== 1) throw new Error("expected version 1");
      if (cache.world !== world) throw new Error("unexpected world");
      if (typeof cache.generated_at !== "string" || !Number.isFinite(Date.parse(cache.generated_at)) ||
          typeof cache.rules !== "string" || !Array.isArray(cache.lessons) || !cache.lessons.every(validLesson)) {
        throw new Error("invalid cache fields");
      }
      const lessons: Lesson[] = cache.lessons;
      return {
        ...(cache.rules && { appendSystemContext: cache.rules as string }),
        ...(lessons.length > 0 && { prependContext: lessons.map(({ text }) => `- ${text}`).join("\n") }),
        lessonIds: lessons.map(({ id }) => id),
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
      return { lessonIds: [] };
    }
  };
}
