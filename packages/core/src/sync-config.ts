import type { World } from "./schemas.ts";

export function syncOn(world: World): boolean {
  return world.sync?.enabled === true;
}

export function isSyncCurator(world: World): boolean {
  return syncOn(world) && world.sync?.curator === true;
}
