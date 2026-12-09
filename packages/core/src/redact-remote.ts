// Masking a git remote's credentials in text git or the remote wrote. In core
// so @sil/review (pull, publish) and @sil/sync (the enable preflight) share it.

/** Percent decoding the way git reads a URL: a valid %XX becomes its byte,
 * a malformed escape and `%00` stay as written. */
function gitUrlDecode(v: string): string {
  const bytes: number[] = [];
  const raw = new TextEncoder().encode(v);
  for (let i = 0; i < raw.length; i++) {
    const hex = raw[i] === 0x25 ? String.fromCharCode(raw[i + 1] ?? 0, raw[i + 2] ?? 0) : "";
    if (/^[0-9a-f]{2}$/i.test(hex) && hex !== "00") {
      bytes.push(Number.parseInt(hex, 16));
      i += 2;
    } else {
      bytes.push(raw[i]!);
    }
  }
  // ignoreBOM keeps a leading BOM: dropped, the value would no longer match what git prints.
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(new Uint8Array(bytes));
}

/** Too short or pure URL punctuation: masking it by value would shred the
 * text, including the `scheme://` that the userinfo mask depends on. */
function maskable(v: string): boolean {
  return v.length >= 3 && !/^[:/?#[\]@!$&'()*+,;=._~%-]+$/.test(v);
}

/** The values of a remote URL to mask wherever they appear: the password,
 * and for http(s) the user name too, where a token is commonly put. An ssh
 * or scp-like user name (`git`) is not a secret and is never masked. Each
 * raw and decoded, longest first. */
function urlSecrets(url: string): string[] {
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/@]*)@/i.exec(url);
  if (!m) return [];
  const info = m[2]!;
  const cut = info.indexOf(":");
  const values = cut === -1 ? [] : [info.slice(cut + 1)];
  if (/^https?$/i.test(m[1]!)) values.push(cut === -1 ? info : info.slice(0, cut));
  const out = new Set<string>();
  for (const v of values) for (const form of [v, gitUrlDecode(v)]) if (maskable(form)) out.add(form);
  return [...out].sort((a, b) => b.length - a.length);
}

/** Every `scheme://userinfo@` in `text`, then the secrets of all `urls` by
 * value, the longest first: one that starts with another must go whole, or
 * its tail is left behind the shorter one's mask. */
function maskRemotes(text: string, urls: readonly string[]): string {
  let out = text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/gi, "$1***@");
  const secrets = [...new Set(urls.flatMap(urlSecrets))].sort((a, b) => b.length - a.length);
  for (const secret of secrets) out = out.split(secret).join("***");
  return out;
}

/** For text git or the remote wrote, never for words written here: any
 * `scheme://userinfo@` is masked first, with or without a URL to go by, then
 * the secrets of `url` (one remote URL or all of them) by value, then each
 * URL is named `origin`. */
export function redactRemote(text: string, url: string | readonly string[] = ""): string {
  const urls = (typeof url === "string" ? [url] : [...url]).filter((u) => u !== "");
  let out = maskRemotes(text, urls);
  const forms = [...new Set(urls.flatMap((u) => [u, maskRemotes(u, urls)]))].sort((a, b) => b.length - a.length);
  for (const form of forms) out = out.split(form).join("origin");
  return out;
}
