import { readFileSync } from "node:fs";
import { PEM_BLOCK_RE, SECRET_RE } from "@sil/core/sensitive-text";
import type { EvidencePack } from "./index.ts";

export class RedactionConfigError extends Error {
  override name = "RedactionConfigError";
}

export interface RedactionPattern { name: string; re: RegExp }

export function loadRedactionPatterns(file: string): RedactionPattern[] {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new RedactionConfigError(`Cannot load redaction patterns: ${String(error)}`);
  }
  if (!Array.isArray(value)) throw new RedactionConfigError("Redaction patterns must be an array");
  return value.map((entry: unknown, index: number) => {
    if (!Array.isArray(entry) || entry.length !== 3 || typeof entry[0] !== "string" ||
        typeof entry[1] !== "string" || typeof entry[2] !== "string" ||
        entry[1].length > 512 || !entry[2].includes("g")) {
      throw new RedactionConfigError(`Invalid redaction pattern at index ${index}`);
    }
    try {
      return { name: entry[0], re: new RegExp(entry[1], entry[2]) };
    } catch {
      throw new RedactionConfigError(`Invalid redaction pattern at index ${index}`);
    }
  });
}

export function redactText(text: string, patterns: RedactionPattern[]): string {
  // Key blocks go first and whole: a custom pattern or SECRET_RE that eats only
  // the BEGIN marker would leave the body unrecognizable to the provider scrubber.
  let result = text.replace(PEM_BLOCK_RE, "<REDACTED:private-key>");
  for (const { name, re } of patterns) result = result.replace(re, () => `<REDACTED:${name}>`);
  return result.replace(new RegExp(SECRET_RE.source, `${SECRET_RE.flags}g`), "<REDACTED:secret>");
}

export function redactEvidencePack(pack: EvidencePack, patterns: RedactionPattern[]): EvidencePack {
  function redact(value: unknown): unknown {
    if (typeof value === "string") return redactText(value, patterns);
    if (Array.isArray(value)) return value.map(redact);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
    }
    return value;
  }
  return redact(pack) as EvidencePack;
}
