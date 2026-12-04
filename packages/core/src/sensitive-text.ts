// Coarse credential check for human-reviewed text. A guard, not a guarantee.
// Pure, so the native console can screen a field before it enters state.

import { redactCredentials } from "./samples.ts";

// Coarse secret sniff. High-signal tokens only. Moved unchanged from
// curriculum/lint.ts, which re-exports it.
export const SECRET_RE =
  /(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(api[_-]?key|secret|token|password)\s*[:=]\s*['"]?[A-Za-z0-9/+_-]{16,})/i;

// A whole PEM private key block, global. Redact with this, never with the
// SECRET_RE marker match: a stripped BEGIN line hides the body from later scrubbers.
// An unterminated block loses everything up to the next non key body character.
export const PEM_BLOCK_RE =
  /-----BEGIN ([A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----(?:[\s\S]*?-----END ([A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----|[A-Za-z0-9+/=\s\\:-]*)/g;

export function containsSensitiveText(text: string): boolean {
  return SECRET_RE.test(text) || redactCredentials(text) !== text;
}
