# Multi-machine Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Several machines of one operator share one target repo: reviewed artifacts on the default branch, raw evidence on an orphan `sil-data` branch, and one curator per world that promotes from the combined evidence.

**Architecture:** A new `@sil/sync` package owns git work on `sil-data` (bootstrap, batch export, interval push and fetch, sync state). Low-level readers of foreign evidence live in `@sil/store` so `@sil/feedback` and `@sil/curriculum` can use them without a dependency cycle. `@sil/review` gains the default-branch pull with link reconciliation, the curator gate and a published reject. The worker and CLI wire it together.

**Tech Stack:** Bun, TypeScript, zod, bun:sqlite, git CLI via `@sil/curriculum` `git` helpers, commander.

**Spec:** `docs/superpowers/specs/2026-12-08-multi-machine-sync-design.md`

## Global Constraints

- No em or en dashes anywhere (`bun run lint:dashes`).
- Hooks never touch the network or git (design rule 1). Nothing in this plan changes `apps/hook` or `apps/hook-module`.
- Fail loud (rule 7): every sync failure is recorded per world and surfaced; never a silent empty result.
- Worlds stay separate (rule 6): filter by world before anything else.
- Use `Object.hasOwn`, never `x in obj`, for lookups keyed by machine ids, stream names or patterns.
- Never default a path to `""`.
- Tests are hermetic: `silEnv()` from `packages/curriculum/test/fixtures.ts` (or the package's equivalent), a local bare repo as `origin`, no network. Spawned processes get `env` built from tmp dirs. Disable `worker.auto_kick` after `sil init` in worker tests.
- Synced streams, exactly: `usage_events`, `nudge_fires`, `critic`, `human`, `reflect_runs`, `openclaw_rule_deliveries`.
- Data branch name: `sil-data`. Data worktree: `<dataDir>/worlds/<world>/sync/`. Layout: `machines/<id>/MACHINE.json`, `machines/<id>/reflections/<reflection-id>.md`, `machines/<id>/events/<stream>/<seq>.jsonl` with `<seq>` zero-padded to 8 digits.
- Each exported event line: the stored record body plus `_src: { machine: string, row: number }`.
- Default `push_interval_minutes: 30`.
- Every bug-class test must fail on the unguarded code: run it red before the fix.

## Review Focus

1. A second machine enabling sync against a target cloned from `origin`, then both exporting in the same minute: neither loses a batch, `sil-data` has both directories. Test in Task 4.
2. A crash between writing a batch file and committing it: the next export rewrites the same `<seq>` and no row appears twice in the combined reader. Test in Task 4.
3. The curator reading a peer reflection whose id equals a local one: both count, review sources list both. Test in Task 2.
4. A follower whose operator has a feature branch checked out in the target: pull changes nothing and `sil sync status` names the reason. Test in Task 6.
5. A peer batch with one malformed line: strict scorecards of that world fail naming the machine, other worlds are unaffected. Test in Task 3.

---

### Task 1: Config schema and paths

**Files:**
- Modify: `packages/core/src/schemas.ts` (World, Config superRefine)
- Modify: `packages/core/src/paths.ts`
- Create: `packages/core/src/sync-config.ts`
- Test: `packages/core/test/sync-config.test.ts`

**Interfaces:**
- Produces:
  - `World.sync?: { enabled: boolean; machine_id: string | null; push_interval_minutes: number; curator: boolean }` (optional, so existing World literals stay valid).
  - `paths.syncDir(world: string): string` returning `<dataDir>/worlds/<world>/sync`.
  - `syncOn(world: World): boolean` and `isSyncCurator(world: World): boolean` in `sync-config.ts`, re-exported from `@sil/core`.
  - `SYNC_STREAMS: readonly Stream[]` is NOT here (core has no Stream type); it goes in Task 2.

- [ ] **Step 1: Write failing tests**

```ts
test("sync block defaults off and is optional", () => {
  expect(World.parse({ name: "w" }).sync).toBeUndefined();
  expect(World.parse({ name: "w", sync: {} }).sync).toEqual({ enabled: false, machine_id: null, push_interval_minutes: 30, curator: false });
});
test("enabled sync needs a slug machine_id", () => {
  expect(() => Config.parse({ worlds: [{ name: "w", sync: { enabled: true } }] })).toThrow(/machine_id/);
  expect(() => Config.parse({ worlds: [{ name: "w", sync: { enabled: true, machine_id: "Bad Id" } }] })).toThrow(/machine_id/);
});
test("a curator needs remote push or pr", () => {
  expect(() => Config.parse({ worlds: [{ name: "w", remote: "none", sync: { enabled: true, machine_id: "mac", curator: true } }] })).toThrow(/curator.*remote/);
  expect(Config.parse({ worlds: [{ name: "w", remote: "push", sync: { enabled: true, machine_id: "mac", curator: true } }] }).worlds[0]!.sync!.curator).toBe(true);
});
test("two synced worlds may not share a target", () => {
  const w = (name: string) => ({ name, target: "~/t", remote: "push", sync: { enabled: true, machine_id: "mac" } });
  expect(() => Config.parse({ worlds: [w("a"), w("b")] })).toThrow(/share.*target/);
});
test("syncDir sits under the world's data dir", () => {
  expect(paths.syncDir("w")).toBe(join(paths.dataDir(), "worlds", "w", "sync"));
});
```

- [ ] **Step 2: Run red.** `bun test packages/core/test/sync-config.test.ts`, expect failures on missing `sync` and `syncDir`.
- [ ] **Step 3: Implement.** Add the `Sync` zod object to `World`; add checks to `Config.superRefine` (machine_id slug via existing `slug`, curator requires `remote !== "none"`, unique `targetRoot` among synced worlds, built-in `null` targets compared by resolved path). Add `syncDir`, `syncOn`, `isSyncCurator`.
- [ ] **Step 4: Run green**, plus `bun test packages/core`.
- [ ] **Step 5: Commit** `feat(core): add per-world sync config`.

---

### Task 2: Foreign evidence readers in `@sil/store`

**Files:**
- Modify: `packages/store/src/reflections.ts`, `packages/store/src/reflection-heads.ts`
- Create: `packages/store/src/sync-evidence.ts`
- Test: `packages/store/test/sync-evidence.test.ts`

**Interfaces:**
- Consumes: `paths.syncDir`, `Stream` from `@sil/statedb`.
- Produces:
  - `type ExtraDir = string | { dir: string; machine: string }`. All `extraDirs` parameters in reflections.ts and reflection-heads.ts widen to `ExtraDir[]`. A reflection from a `{ dir, machine }` entry gets `id = "<machine>/<id>"`, `session_id = "<machine>/<session_id>"` (null stays null), and keeps `path` pointing at the real file.
  - `SYNC_STREAMS: readonly Stream[]` (the six from Global Constraints).
  - `peerReflectionDirs(world: string, self: string): { dir: string; machine: string }[]`, one per `machines/<id>/reflections` under `syncDir(world)` except `self`, sorted by machine.
  - `readPeerEvents(world: string, stream: Stream, self: string, mode: "strict" | "tolerant"): { records: Record<string, unknown>[]; bad: { machine: string; file: string; line: number }[] }`. Reads every peer batch in machine then seq order, keeps records whose `world` equals `world`, dedups on `_src.machine` + `_src.row`, rewrites `session_id` to `"<machine>/<session_id>"`, strips `_src`. Strict mode throws `StateReadError` naming machine and file when `bad` is non-empty. Never writes to the store or its quarantine.

- [ ] **Step 1: Write failing tests**: `peer reflection with a colliding id counts twice with distinct qualified ids`; `peer session ids are qualified`; `own machine dir is never read as a peer`; `duplicate _src rows are read once`; `records of another world are skipped`; `malformed peer line: tolerant returns the good rows and reports bad; strict throws naming the machine`; `a missing sync dir reads as empty, an unreadable one throws` (separate cases, per the malformed-vs-missing rule).
- [ ] **Step 2: Run red.**
- [ ] **Step 3: Implement** in `sync-evidence.ts`; widen `ExtraDir` in the two readers, qualifying at the single place each reader builds a row.
- [ ] **Step 4: Run green** plus `bun run test:changed`.
- [ ] **Step 5: Commit** `feat(store): read peer evidence from the sync tree`.

---

### Task 3: Curator reads the combined evidence

**Files:**
- Modify: `packages/curriculum/src/plan.ts:60-100` (the four `reflections*` wrappers)
- Modify: `packages/feedback/src/index.ts` (`buildScorecards`)
- Modify: `packages/ops/src/handlers/reflections.ts` (`reflectionsGet` resolves `<machine>/<id>`)
- Test: `packages/curriculum/test/sync-evidence.test.ts`, `packages/feedback/test/sync-evidence.test.ts`

**Interfaces:**
- Consumes: Task 1 `isSyncCurator`, `World.sync.machine_id`; Task 2 `peerReflectionDirs`, `readPeerEvents`, `ExtraDir`.
- Produces: `evidenceDirs(world: World, extra?: ExtraDir[]): ExtraDir[]` exported from `@sil/curriculum`, returning `extra` plus peer dirs when `isSyncCurator(world)`. The four wrappers call it, so every caller of them (run, plan, review, refine, register, verify) sees peer reflections with no call-site change. Recovery code that calls `@sil/store` directly stays local.

- [ ] **Step 1: Write failing tests**:
  - curriculum: three reflections of one pattern split across self and two peers reach `threshold: 3` on the curator and stage; the same tree on a non-curator does not stage.
  - curriculum: reject watermark (`packages/review/src/index.ts:842`) counts peer reflections: after reject, one new peer reflection does not clear the watermark below the count recorded at reject.
  - feedback: a pattern seen in 2 of 4 peer sessions and 0 of 4 local sessions has a recurrence rate of 2/8, not 0/8 (hits and denominator both include peers).
  - feedback: a peer `human` bad vote on a ref counts in that ref's scorecard.
  - feedback: strict scorecards with one malformed peer line throw naming the machine; a second world's strict scorecards still pass.
  - ops: `reflectionsGet({ id: "<machine>/<id>" })` returns the peer reflection.
- [ ] **Step 2: Run red.**
- [ ] **Step 3: Implement.** In `buildScorecards`, when `isSyncCurator(world)`: read reflection heads with `evidenceDirs(world)`, and concat `readPeerEvents(world.name, stream, self, mode)` onto each `readStream(stream)` result for the synced streams.
- [ ] **Step 4: Run green**, `bun run test:changed`.
- [ ] **Step 5: Commit** `feat: count peer evidence on the sync curator`.

---

### Task 4: `@sil/sync`: data worktree, bootstrap, export, push

**Files:**
- Create: `packages/sync/package.json` (deps `@sil/core`, `@sil/statedb`, `@sil/store`, `@sil/curriculum`), `packages/sync/src/index.ts`, `src/tree.ts`, `src/export.ts`, `src/state.ts`
- Modify: `packages/statedb/src/stores.ts` (`DocName` adds `"sync_state"`, per world), `packages/statedb/src/streams.ts`
- Modify: root `tsconfig.json` and `package.json` workspaces if they list packages explicitly
- Test: `packages/sync/test/sync.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2; `git.git`, `git.defaultBranch`, `git.ensureIdentity` from `@sil/curriculum`.
- Produces:
  - statedb: `readRowsAfter(stream: Stream, afterId: number, limit: number): { id: number; body: string }[]`.
  - `interface SyncState { last_export: string | null; last_push: string | null; last_fetch: string | null; last_pull: string | null; exported: Record<string, number>; worldless: Record<string, number>; error: string | null; pull_error: string | null }`, `readSyncState(world: string): SyncState`, `writeSyncState(world: string, s: SyncState): void` (doc `sync_state`). `exported[stream]` mirrors the highest committed row id, for the trim floor in Task 5.
  - `ensureDataTree(world: World): string` returns `syncDir`. Creates the git worktree of the target on `sil-data`: tracks `origin/sil-data` if `git ls-remote` shows it, else creates an orphan branch. Writes and commits `MACHINE.json` on first use; throws `SyncError` if `MACHINE.json` exists with another hostname.
  - `exportNew(world: World): { reflections: number; rows: Record<string, number> }`: derives the floor per stream from the newest committed batch (`git ls-files` plus the last line's `_src.row`), writes one batch per stream with new rows of this world (rows without `world` counted in `worldless`, not exported), copies missing reflections, commits once. Re-running after a crash before commit overwrites the same `<seq>`.
  - `pushIfDue(world: World, now: Date, force?: boolean): "pushed" | "not-due" | "nothing"`: fetch, merge `origin/sil-data` (on unrelated histories from a lost creation race: rebase own commits onto the remote branch), push, one retry after refetch on rejection.
  - `fetchData(world: World): void`: fetch and merge `origin/sil-data` into the data worktree without pushing; the curator calls it every pass so peer evidence is current.
  - `class SyncError extends Error`.

- [ ] **Step 1: Write failing tests** against a bare `origin` with two simulated machines (two data dirs and two clones of the target in one tmp root):
  - `first machine creates sil-data and MACHINE.json`;
  - `second machine tracks the existing branch`;
  - `both machines create sil-data concurrently: after both push, origin has both machine dirs` (Review Focus 1);
  - `export writes only own-world rows and counts worldless ones`;
  - `crash after batch write before commit: re-export reuses the seq and no _src repeats` (Review Focus 2; simulate by writing the file and skipping commit via an injected hook);
  - `a claimed machine_id with another hostname throws SyncError`;
  - `pushIfDue respects push_interval_minutes and force`.
- [ ] **Step 2: Run red.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run green**, `bun run typecheck`.
- [ ] **Step 5: Commit** `feat(sync): export evidence to the sil-data branch`.

---

### Task 5: Unexported rows survive trim and compaction

**Files:**
- Modify: `packages/feedback/src/index.ts` (`trimStreams`, `compactUsageEvents`)
- Test: `packages/feedback/test/sync-trim.test.ts`

**Interfaces:**
- Consumes: Task 4 `readSyncState` (read via `@sil/statedb` doc to avoid a feedback to sync dependency: `readDoc("sync_state", world, "tolerant")`).
- Produces: no new exports. For each synced world, rows of a synced stream with `id >` that world's `exported[stream]` are never deleted.

- [ ] **Step 1: Failing test**: with `nudge_fires` bound lowered to 5 via a test seam, 10 unexported rows of a synced world survive `trimStreams()`; after `exported.nudge_fires` reaches the max id, the oldest are trimmed. Same for `compactUsageEvents`.
- [ ] **Step 2: Run red. Step 3: Implement** by adding `AND id <= ?floor` scoped per synced world, or skipping a world's unexported range. **Step 4: Green. Step 5: Commit** `fix(feedback): keep unexported sync rows through trim`.

---

### Task 6: Default-branch pull and link reconciliation

**Files:**
- Modify: `packages/review/src/index.ts` (new `pullDefault`, link reconcile beside `relinkWorld`)
- Test: `packages/review/test/sync-pull.test.ts`

**Interfaces:**
- Consumes: Task 1; `git` helpers; ledger loaders.
- Produces: `pullDefault(world: World, cfg: Config): { pulled: boolean; from: string; to: string; reason: string | null; links: RelinkWorldResult | null; removed: string[] }`. Caller holds the worker lock. Reads the default ref from `origin` HEAD. Fast-forwards only on the default branch with a clean tree; otherwise `pulled: false` and `reason` set. After a move, diffs old and new ledgers: runs `relinkWorld`, and removes links of patterns whose row became retired, rehomed or missing, only when the link resolves into this world's target.

- [ ] **Step 1: Failing tests**: `follower fast-forwards and links a newly accepted skill`; `retired skill link is removed`; `a link pointing outside the target is kept and reported`; `feature branch checked out: nothing moves, reason names the branch` (Review Focus 4); `dirty tree: nothing moves`; `diverged: nothing moves, reason says diverged`; `a scratch worktree alone does not block`.
- [ ] **Step 2: Red. Step 3: Implement. Step 4: Green. Step 5: Commit** `feat(review): pull the default branch and reconcile links`.

---

### Task 7: Curator gate, published reject, no auto-merge

**Files:**
- Modify: `packages/review/src/index.ts` (accept, reject, rehome, retire entry points), `packages/review/src/requests.ts`, `packages/review/src/remote.ts`
- Modify: `packages/curriculum/src/run.ts` (apply and `autoMergeBranch`)
- Modify: `apps/cli/src/commands/curriculum.ts`, ops handlers that stage or decide
- Test: `packages/review/test/sync-curator.test.ts`, `packages/curriculum/test/sync-curator.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4 (`SyncError`, MACHINE.json for the curator's id), 6 (`pullDefault`).
- Produces: `requireCurator(world: World, action: string): void` in `@sil/review`, throwing `ReviewError("<action> runs on the sync curator <id>; this machine is <self>")`. Called at the single entry of curriculum apply, accept, reject, rehome, retire and request drain. Curator id is read from the newest `MACHINE.json` with `curator: true`, which Task 8's `sil sync enable --curator` writes; unknown reads as "unknown".

- [ ] **Step 1: Failing tests**: each entry point refuses on a non-curator with the message; `run(apply)` on a synced curator never auto-merges even with `promotion.auto_merge: true`; `reject on the curator publishes its watermark commit and origin's default branch contains it`; `accept after a reject publishes` (the blocker from review); `accept pulls before building the snapshot`; `a base that moved after preview refuses with the existing digest error`.
- [ ] **Step 2: Red. Step 3: Implement.** Reject calls the same `publish` with the reject commit; add a `rejecting` flag so the PR title reads `chore(curriculum): reject <pattern>`. **Step 4: Green. Step 5: Commit** `feat(review): gate staging and decisions on the sync curator`.

---

### Task 8: Worker, CLI, status, docs

**Files:**
- Modify: `packages/worker/src/index.ts` (pass inside `withLock`), `packages/worker/package.json` (dep `@sil/sync`)
- Create: `apps/cli/src/commands/sync.ts`; Modify: `apps/cli/src/main.ts`, `apps/cli/src/commands/status.ts`
- Modify: `docs/ARCHITECTURE.md` (rule 4 exception, new section), `docs/OPERATIONS.md` (setup for first and later machines, curator switch), `.claude/CLAUDE.md` layout list
- Test: `apps/cli/test/sync.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - Worker pass order per synced world, inside the existing lock: `exportNew`, `pushIfDue`, `fetchData` (curator only), `pullDefault`, then reflection and curriculum as today (curriculum only when `isSyncCurator`). Each step's error goes into `SyncState.error` or `pull_error` and the run summary; later steps still run.
  - CLI: `sil sync status [--world] [--json]`, `sil sync now [--world]` (takes the lock, `force` push), `sil sync enable --world <w> [--curator] [--machine-id <id>]`, `sil sync disable --world <w>`. `enable --curator` refuses when another machine's `MACHINE.json` says curator and that machine has pending proposal branches on origin.
  - `sil status` shows one sync line per synced world.

- [ ] **Step 1: Failing tests**: CLI round trip on two tmp machines with a bare origin; `status --json` shape; `enable` fills machine_id from hostname slug; `enable` on an unrelated-history target refuses with "clone".
- [ ] **Step 2: Red. Step 3: Implement. Step 4: Green. Step 5: Commit** `feat(cli): add sil sync`.

---

### Task 9: End to end through the real modules

**Files:**
- Test: `tests/sync-e2e.test.ts`

- [ ] **Step 1: Write the test**: three machines (one curator, two followers) in one tmp root sharing a bare origin. Each writes one reflection of pattern `p` and one usage event via the real store APIs; run the real worker pass (`runOnce` with `chat` stubbed) on followers, then the curator. Assert: the curator stages `p`; `accept` with the reviewed digest merges and pushes; a follower's next pass fast-forwards and links the skill; the curator's scorecard for `p` counts all three sessions.
- [ ] **Step 2: Run it.** It must pass with no source changes beyond Tasks 1 to 8. If it fails, fix in the owning task's module and add the missing unit test there.
- [ ] **Step 3: Full gate**, once: `bun install && git diff --exit-code -- bun.lock && bun run lint:dashes && bun run typecheck && bun run check:web && bun run build && bun test`.
- [ ] **Step 4: Commit** `test: end to end multi-machine sync`.
