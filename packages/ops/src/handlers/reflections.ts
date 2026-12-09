import { join } from "node:path";
import { paths, SLUG_RE, StateReadError, ValidationError } from "@sil/core";
import { dirEntry, evidenceDirs, listReflectionHeadsStrict, listReflectionsStrict, parseReflectionStrict, qualifyReflection, readReflectionStrict, walkEntry } from "@sil/store";
import type { ReflectionArgs, ReflectionListArgs, WorldArgs } from "../args.ts";
import { cfgWorld } from "../cfg-world.ts";

export function reflectionsList(args: ReflectionListArgs) {
  const [, world] = cfgWorld(args.world);
  let refs = listReflectionsStrict(world.name);
  if (args.pattern) refs = refs.filter((r) => r.pattern === args.pattern);
  if (args.limit) refs = refs.slice(0, args.limit);
  return refs.map((r) => ({
    id: r.id,
    pattern: r.pattern,
    created: r.created,
    created_at: r.created_at,
    lesson: r.lesson,
    artifacts_used: r.artifacts_used,
    artifacts_helpful: r.artifacts_helpful,
    artifacts_misfired: r.artifacts_misfired,
  }));
}

/** Total reflections in a world, unbounded by any list window. */
export function reflectionsCount(args: WorldArgs): { total: number } {
  const [, world] = cfgWorld(args.world);
  return { total: listReflectionHeadsStrict(world.name).length };
}

export function reflectionsGet(args: ReflectionArgs) {
  const [, world] = cfgWorld(args.world);
  const parts = args.id.split("/");
  if (parts.length > 2 || !parts.every((p) => SLUG_RE.test(p) && p.length <= 128)) {
    throw new ValidationError(`reflection id ${JSON.stringify(args.id)} is not a slug or <machine>/<slug>`);
  }
  const missing = () => new ValidationError(`no reflection ${JSON.stringify(args.id)} in world ${JSON.stringify(args.world)}`);
  if (parts.length === 1) {
    const r = parseReflectionStrict(join(paths.reflectionsDir(world.name), `${args.id}.md`), world.name);
    if (r === null) throw missing();
    return r;
  }
  const [machine, id] = parts as [string, string];
  // Only a dir the curator reads as evidence, so a non-curator or an unknown machine has no peer reflections.
  const entry = evidenceDirs(world).find((d) => typeof d !== "string" && d.machine === machine);
  if (entry === undefined) throw missing();
  // The walk applies the peer tree's symlink rules; a file it does not yield is not served.
  const e = dirEntry(world.name, entry);
  const target = join(e.dir, `${id}.md`);
  const problems: string[] = [];
  for (const { path } of walkEntry(e, new Set(), problems, true)) {
    if (path !== target) continue;
    const r = readReflectionStrict(path, world.name, e.label(path), true);
    if (r === null || r.world !== world.name) throw missing();
    return qualifyReflection(r, machine);
  }
  if (problems.includes(e.label(target)) || problems.includes(e.label(e.dir))) {
    throw new StateReadError(`reflection ${JSON.stringify(args.id)} in world ${JSON.stringify(args.world)} cannot be read`);
  }
  throw missing();
}
