// Secret redaction for text that leaves the machine (prompts to a model).
//
// Values are replaced with `<redacted>` and the key name or token prefix is
// kept, so a reader still sees which credential was there. Most input is a
// JSON.stringify'd prompt, so newlines arrive as a literal `\n` and quotes as
// `\"`: every value class stops at a backslash and every quote may be escaped.
// Matchers are linear: no nested quantifiers, bounded key prefixes.
// Pure and dependency free.

const R = "<redacted>";

// Word start: `@` in a pattern source. Also matches right after an escaped
// `\n`, `\r` or `\t` in JSON text, where a plain `\b` sees the `n` glued to the
// key that follows.
const re = (src: string, flags = "g"): RegExp =>
  new RegExp(src.replaceAll("@", String.raw`(?:(?<![A-Za-z0-9_])|(?<=\\[nrt]))`), flags);

// A whole PEM private key block. An unterminated block (truncated evidence)
// loses everything up to the next character that cannot be key body.
const PEM_RE =
  /(-----BEGIN ([A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----)(?:[\s\S]*?(-----END ([A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----)|[A-Za-z0-9+/=\s\\:-]+)/g;

// scheme://user:password@host keeps the user.
const URL_CRED_RE = re(String.raw`@([a-z][a-z0-9+.-]{0,20}:\/\/[^\s:\x40/'"\\]{1,256}:)[^\s\x40/'"\\]{1,256}\x40`, "gi");

// Authorization header, plain, quoted or as JSON. Without a scheme word the
// value must look like a token (a digit, 8+ chars), so "Authorization: required"
// in prose survives.
const AUTH_HEADER_RE = re(
  String.raw`@((?:proxy-)?authorization\\?["']?[ \t]*[:=][ \t]*\\?["']?)(?:((?:bearer|basic|token|digest)[ \t]+)[^\s'"\\,;}<]+|(?=[^\s'"\\,;}<]*\d)[^\s'"\\,;}<]{8,})`,
  "gi",
);

// A bare `Bearer <token>` outside a header line. Needs a digit and 16+ chars
// so "the bearer of bad news" survives.
const BEARER_RE = re(String.raw`@(bearer[ \t]+)(?=[A-Za-z0-9._~+/=-]*\d)[A-Za-z0-9._~+/=-]{16,}`, "gi");

// KEY=value, export KEY="value", api_key: value, "apiKey": "value". The key
// must END in a credential word, so `tokenizer`, `passwordField` and
// `secretSanta` never match.
const ASSIGN_RE = re(
  String.raw`@([A-Za-z0-9_.-]{0,64}?(?:api[_-]?key|access[_-]?key|secret[_-]?key|private[_-]?key|auth[_-]?key|` +
    String.raw`token|secret|password|passwd|passphrase|pwd|credentials?))\b` +
    String.raw`(\\?["'])?([ \t]*[:=][ \t]*)(?![=>])(\\?["'])?` +
    String.raw`([^\s'"\\,;(){}\[\]<>&=][^\s'"\\,;(){}\[\]<>&]*)`,
  "gi",
);
const ENV_KEY_RE = /^[A-Z0-9_.-]+$/;

// Bare tokens with a recognisable vendor prefix. The prefix stays.
const TOKEN_RES: readonly RegExp[] = [
  // Anthropic / OpenAI style. A digit is required so `sk-learn-...` survives.
  re(String.raw`@(sk-(?:ant-|proj-|live-|test-)?)(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}`),
  re(String.raw`@(gh[pousr]_)[A-Za-z0-9]{30,}`),
  re(String.raw`@(github_pat_)[A-Za-z0-9_]{30,}`),
  re(String.raw`@((?:AKIA|ASIA))[0-9A-Z]{16}\b`),
  re(String.raw`@(xox[abpr]-)[A-Za-z0-9-]{10,}`),
  // JWT: three base64url segments, the first a JSON header.
  re(String.raw`@(eyJ)[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}`),
];

function redactAssignment(
  match: string,
  key: string,
  q1: string | undefined,
  sep: string,
  q2: string | undefined,
  value: string,
  offset: number,
  text: string,
): string {
  const next = text[offset + match.length];
  // A call or index (`token = getToken()`, `os.environ["X"]`) is code, not a value.
  if (next === "(" || next === "[") return match;
  // A variable reference names where the secret lives, not the secret.
  if (value.startsWith("$")) return match;
  const quoted = q2 !== undefined;
  const envStyle = ENV_KEY_RE.test(key) || sep === "=";
  // `token: TokenResponse` or `password = form.value` in code: an unquoted value
  // on a camel or lower case key counts only when it looks generated.
  if (!quoted && !envStyle && (value.length < 8 || !/\d/.test(value))) return match;
  return `${key}${q1 ?? ""}${sep}${q2 ?? ""}${R}`;
}

/** Blank the usual credential shapes in free text, keeping key names and
 * token prefixes. Idempotent. */
export function redactSecrets(text: string): string {
  let out = text.replace(PEM_RE, (_m, begin: string, _b, end: string | undefined) => `${begin}${R}${end ?? ""}`);
  out = out.replace(URL_CRED_RE, `$1${R}@`);
  out = out.replace(AUTH_HEADER_RE, (_m, head: string, scheme: string | undefined) => `${head}${scheme ?? ""}${R}`);
  out = out.replace(BEARER_RE, `$1${R}`);
  out = out.replace(ASSIGN_RE, redactAssignment as (substring: string, ...args: unknown[]) => string);
  for (const re of TOKEN_RES) out = out.replace(re, `$1${R}`);
  return out;
}

/** `redactSecrets` applied to every string inside a JSON-shaped value. Returns
 * a copy; the input is not touched. */
export function redactSecretsDeep<T>(value: T): T {
  if (typeof value === "string") return redactSecrets(value) as T;
  if (Array.isArray(value)) return value.map((v) => redactSecretsDeep(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redactSecretsDeep(v);
    return out as T;
  }
  return value;
}
