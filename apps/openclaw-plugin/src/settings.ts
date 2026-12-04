import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";

export interface Settings {
  sil?: string;
  world?: string;
  agents: Set<string>;
  cacheFile?: string;
  webPort?: number;
  tokenFile?: string;
}

/** sil-config.json written by `sil openclaw install`, overridden key by key
 * by the plugin entry's config in openclaw.json. */
export function loadSettings(configFile: URL | string, pluginConfig: unknown, warn: (message: string) => void): Settings {
  let installed: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(readFileSync(configFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid config shape");
    installed = parsed;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== "ENOENT") warn(`sil install config could not be read: ${code ?? "invalid config"}`);
  }
  const override = pluginConfig && typeof pluginConfig === "object" && !Array.isArray(pluginConfig) ? pluginConfig : {};
  const configured: Record<string, unknown> = { ...installed, ...override };
  const text = (key: string) => {
    const value = configured[key];
    return typeof value === "string" && value.trim() ? value : undefined;
  };
  const absolute = (key: string) => {
    const value = text(key);
    return value && isAbsolute(value) ? value : undefined;
  };
  const port = configured["webPort"];
  const agents = configured["agents"];
  return {
    sil: text("sil"),
    world: text("world"),
    agents: new Set(Array.isArray(agents) ? agents.filter((v): v is string => typeof v === "string" && v.trim() !== "") : []),
    cacheFile: absolute("cacheFile"),
    webPort: typeof port === "number" && Number.isInteger(port) && port > 0 && port < 65536 ? port : undefined,
    tokenFile: absolute("tokenFile"),
  };
}
