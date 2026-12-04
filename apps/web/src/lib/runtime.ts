// Where the console runs. In a plain browser tab it talks to sil web over HTTP
// and owns the document. Inside the OpenClaw Control UI it lives in a shadow
// root and every API call goes through a gateway session action instead.

export interface Runtime {
  /** Inside the OpenClaw Control UI rather than served by `sil web`. */
  gateway: boolean;
  fetch: typeof fetch;
  /** What relative API paths resolve against. */
  base: () => string;
  /** Where overlays that must escape pane stacking contexts are attached. */
  overlayRoot: () => HTMLElement;
  /** The element that carries `data-theme`. */
  themeRoot: () => HTMLElement;
}

export const runtime: Runtime = {
  gateway: false,
  fetch: (input, init) => globalThis.fetch(input, init),
  base: () => window.location.href,
  overlayRoot: () => document.body,
  themeRoot: () => document.documentElement,
};

export function configureRuntime(patch: Partial<Runtime>): void {
  Object.assign(runtime, patch);
}
