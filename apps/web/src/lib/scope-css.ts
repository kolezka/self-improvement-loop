// app.css is written for a whole document: tokens on :root, the dark theme on
// [data-theme="dark"], base type on body. Inside a shadow root those selectors
// match nothing, so they are moved onto the shadow host and a wrapper element.

const ROOT = /:root(?![\w-])/g;
const DARK = /\[data-theme=(["']?)dark\1\]/g;
const BODY = /(^|[}\s;])body(?=\s*\{)/g;

export function scopeCss(css: string, wrapper: string): string {
  return css.replace(DARK, ':host([data-theme="dark"])').replace(ROOT, ":host").replace(BODY, `$1.${wrapper}`);
}
