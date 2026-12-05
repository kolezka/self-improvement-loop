// A copy of OpenClaw's check on a plugin session action result, from
// openclaw 2026.11.5 dist/host-hook-json-BdnpRWog.mjs (src/plugins/host-hook-json.ts).
// A result that fails it is rejected with "plugin session action result must be JSON-compatible".

export const PLUGIN_JSON_VALUE_LIMITS = {
  maxDepth: 32,
  maxNodes: 4096,
  maxObjectKeys: 512,
  maxStringLength: 65536,
  maxSerializedBytes: 262144,
} as const;

function withinLimits(value: unknown, state: { depth: number; nodes: number }): boolean {
  const limits = PLUGIN_JSON_VALUE_LIMITS;
  state.nodes += 1;
  if (state.nodes > limits.maxNodes || state.depth > limits.maxDepth) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return value.length <= limits.maxStringLength;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    state.depth += 1;
    const ok = value.every((inner) => withinLimits(inner, state));
    state.depth -= 1;
    return ok;
  }
  if (typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const keys = Object.keys(value);
  if (keys.length > limits.maxObjectKeys) return false;
  state.depth += 1;
  const ok = keys.every((key) => key.length <= limits.maxStringLength && withinLimits(Reflect.get(value, key), state));
  state.depth -= 1;
  return ok;
}

export function isPluginJsonValue(value: unknown): boolean {
  if (!withinLimits(value, { depth: 0, nodes: 0 })) return false;
  try {
    return Buffer.byteLength(JSON.stringify(value), "utf8") <= PLUGIN_JSON_VALUE_LIMITS.maxSerializedBytes;
  } catch {
    return false;
  }
}
