// OpenClaw Control UI module: the whole sil console as one plugin page. The
// app mounts into a shadow root so its design tokens and the Control UI's own
// styles cannot leak into each other.

import { mount, unmount } from "svelte";
import { PLUGIN_ID } from "../../../openclaw-plugin/src/contract.ts";
import appCss from "../app.css?inline";
import App from "../App.svelte";
import { setReadOnly } from "../lib/embed.ts";
import { configureRuntime } from "../lib/runtime.ts";
import { scopeCss } from "../lib/scope-css.ts";
import { applyTheme, loadThemeMode } from "../lib/theme.ts";
import { createGatewayFetch, GATEWAY_BASE, type GatewayRequest } from "./transport.ts";

export const PAGE_ID = "sil-console";
const WRAPPER = "sil-gateway";

interface Host {
  pluginId: string;
  connection: { connected: boolean; canWrite: boolean };
  request: GatewayRequest;
  ui: {
    registerPage: (page: { id: string; label: string; mount: (container: HTMLElement, context: { signal: AbortSignal }) => { dispose: () => void } }) => () => void;
    registerNavigation: (item: { id: string; label: string; page: { id: string }; icon?: string }) => () => void;
  };
}

// The standalone console owns the viewport. Inside a Control UI page it fills
// the page's box instead.
const FIT = `
.${WRAPPER} { height: 100%; overflow: auto; position: relative; }
.${WRAPPER} .app { min-height: 100%; }
.${WRAPPER} .rail { height: auto; max-height: 100%; }
`;

export function mountConsole(host: Host, container: HTMLElement): () => void {
  const shell = document.createElement("div");
  shell.style.display = "block";
  shell.style.height = "100%";
  container.appendChild(shell);
  const shadow = shell.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = scopeCss(appCss, WRAPPER) + FIT;
  const wrapper = document.createElement("div");
  wrapper.className = WRAPPER;
  const target = document.createElement("div");
  const overlay = document.createElement("div");
  wrapper.append(target, overlay);
  shadow.append(style, wrapper);

  configureRuntime({
    gateway: true,
    fetch: createGatewayFetch((method, params) => host.request(method, params)),
    base: () => GATEWAY_BASE,
    overlayRoot: () => overlay,
    themeRoot: () => shell,
  });
  setReadOnly(!host.connection.canWrite);
  applyTheme(loadThemeMode());
  const app = mount(App, { target });
  return () => {
    void unmount(app);
    shell.remove();
  };
}

export default {
  id: PLUGIN_ID,
  activate(host: Host) {
    const page = host.ui.registerPage({
      id: PAGE_ID,
      label: "Self-improvement",
      mount: (container) => ({ dispose: mountConsole(host, container) }),
    });
    const nav = host.ui.registerNavigation({ id: PAGE_ID, label: "Self-improvement", page: { id: PAGE_ID }, icon: "fileText" });
    return () => {
      nav();
      page();
    };
  },
};
