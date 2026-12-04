import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

const MAX_BYTES = 64 * 1024;
const LESSON_ID = /^[A-Za-z0-9._-]{1,128}$/;
let warnedMissing = false;

export function readDelivery(file, log, world) {
  let fd;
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
    const cache = JSON.parse(bytes.toString("utf8", 0, size));
    if (cache?.version !== 1) throw new Error("expected version 1");
    if (typeof cache.world !== "string" || (world !== undefined && cache.world !== world)) throw new Error("unexpected world");
    if (typeof cache.generated_at !== "string" || !Number.isFinite(Date.parse(cache.generated_at)) ||
        typeof cache.rules !== "string" || !Array.isArray(cache.lessons) || cache.lessons.some((item) =>
          typeof item?.id !== "string" || !LESSON_ID.test(item.id) || typeof item.text !== "string" || !item.text.trim())) {
      throw new Error("invalid cache fields");
    }
    return {
      ...(cache.rules && { appendSystemContext: cache.rules }),
      ...(cache.lessons.length > 0 && { prependContext: cache.lessons.map(({ text }) => `- ${text}`).join("\n") }),
      lessonIds: cache.lessons.map(({ id }) => id),
    };
  } catch (err) {
    if (err?.code === "ENOENT") {
      if (!warnedMissing) log(`sil delivery cache is missing: ${file}`);
      warnedMissing = true;
    } else {
      // JSON errors can include fragments of the rules or lessons.
      const reason = err instanceof SyntaxError ? "invalid JSON" : err?.code ?? err.message;
      log(`sil delivery cache could not be read: ${reason}`);
    }
    return { lessonIds: [] };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
