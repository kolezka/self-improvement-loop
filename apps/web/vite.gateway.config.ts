import { readFileSync } from "node:fs";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// The OpenClaw Control UI module: one ES module, no separate stylesheet.
// Component styles are injected at mount, which lands them in the shadow root
// the console mounts into (Svelte appends to the target's root node).
const rootPackage = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  plugins: [svelte({ compilerOptions: { css: "injected" }, emitCss: false })],
  define: {
    __SIL_VERSION__: JSON.stringify(rootPackage.version),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    outDir: process.env.SIL_GATEWAY_OUT ?? "../../dist/openclaw-console",
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: { entry: "src/gateway/entry.ts", formats: ["es"], fileName: () => "index.js" },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
