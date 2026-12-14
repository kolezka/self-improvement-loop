# Loop state in PostgreSQL: design

Status: proposal, 2026-12-11. Merged: Phases 1, 1b, 2, 3, 3b, 4, 5 and the SQLite last-wins change (#149, #148, #151, #152, #154, #155, #156, #153). Phase 6 ran on the first gateway host on 2026-12-14. Phase 7 is decided: the anchor read stays, with an identity check, and the curation store stays on SQLite.
Base: `origin/main` at `95c86e1` (1.11.0). The first gateway deployment this targets runs 1.10.1 [P].

## Evidence legend

Every claim carries one of these tags.

- **[V path:line]** read in this worktree at `95c86e1`.
- **[S]** measured in a local spike on 2026-12-11: Bun 1.4.4 on macOS arm64, PostgreSQL 17.12 in a local
  container, loopback. The scripts were throwaway and are not in the repo. Each one comes back as a committed
  test in the phase named next to it. `.bun-version` pins 1.4.2, so the pinned runtime is not what was measured.
- **[P]** known from the operator's private deployment repo or ops notes for the first target gateway.
  The details are left out of this public document on purpose. None of it was checked on the host.
- **[D id]** the Bun documentation as indexed locally.
- **[I]** inferred. **[U]** unknown, needs a check before the phase that depends on it.

No command was run on the gateway for this document.

## Summary

Recommended: option (a), a storage interface inside `@sil/statedb` with two backends chosen by config.
SQLite stays the default and is unchanged on developer machines. A gateway host whose policy is
"PostgreSQL only" sets `state.backend: postgres`.

Four decisions carry the design:

1. **The interface sits at the operation level, not the SQL level.** Each exported statedb function
   (`appendRecord`, `readRecords`, `saveDoc` ...) becomes one backend method. The two backends do not share
   SQL. At a 90 ms round trip an operation written as `BEGIN`, two statements, `COMMIT` costs 575 ms; the
   same operation as one statement costs 98 ms [S].
2. **The public API stays synchronous.** The PostgreSQL backend runs `Bun.SQL` in a worker thread and the
   caller blocks on `Atomics.wait`. That leaves well over a hundred synchronous call sites untouched
   (section 2.2). The alternative is an async API through the whole codebase. Phase 0 is the gate that
   decides between them. `sil web` is the exception: a blocked request thread stalls every other request,
   so its state reads need their own answer (section 2.2).
3. **Hooks never talk to PostgreSQL.** In postgres mode a hook writes the existing JSONL spill files and
   the next non-hook process imports them. A 25 ms hook budget cannot hold a network connect.
4. **One writer at a time, enforced in the database.** A statement trigger takes an advisory lock before
   any insert into `log_records`. Without it a reader can see id 6 while id 5 is still uncommitted [S],
   and the sync exporter then skips id 5 for good.

Biggest open items: the gateway's real round trip to its database [U], whether the worker bridge behaves
on Linux x64 with the pinned Bun [U], and where the SIL schema lives (own database or a schema inside the
OpenClaw database, see section 4).

## 1. Inventory

### 1.1 Loop state: `packages/statedb`

One file, `STATE/loop-state.sqlite` [V packages/core/src/paths.ts:106], schema version 4
[V packages/statedb/src/migrations.ts:87]. `open.ts`, `hook.ts` and `migrations.ts` are identical in
`v1.10.1` and `95c86e1` [V `git diff --stat v1.10.1 HEAD`], so the gateway file should also be at
version 4 [I, the file itself was not read].

| File | Lines | What it does | SQLite feature it leans on |
| --- | --- | --- | --- |
| `open.ts` | 12, 42-54 | Connection setup, read back and checked | `busy_timeout` 2000 ms, `journal_mode = WAL`, `synchronous = FULL`, `foreign_keys = ON` |
| `open.ts` | 26-28, 58-75 | Migration ladder | `PRAGMA user_version`; each step in its own `BEGIN IMMEDIATE`, version re-read under the lock |
| `open.ts` | 31-40, 106-116 | Creates the file with mode 0600, probes the filesystem, records the device | A local file. None of it applies to a server |
| `open.ts` | 86-101 | Probe result into `meta` | `INSERT OR IGNORE`, `ON CONFLICT DO UPDATE` |
| `open.ts` | 141-182 | Retry loop when two processes create the file at once | `SQLITE_BUSY` from `PRAGMA journal_mode`, `Bun.sleepSync` |
| `open.ts` | 14, 187-206 | One cached handle per path per process, first open imports every legacy file | Synchronous open |
| `migrations.ts` | 16, 28 | `log_records.id`, `legacy_imports.id` | `AUTOINCREMENT` and `sqlite_sequence`: an id is never reused |
| `migrations.ts` | 43 | `quarantine.id` | `INTEGER PRIMARY KEY` (rowid alias, no `AUTOINCREMENT`) |
| `migrations.ts` | 20, 54, 74 | `CHECK (json_valid(...))` on `body` and `head` | JSON1 |
| `migrations.ts` | 26 | Partial index on `import_id` | Partial index (PostgreSQL has it too) |
| `migrations.ts` | 62-64 | Index on `json_extract(body, '$.ref')` | Expression index over JSON1 |
| `migrations.ts` | 75 | `mtime_ms REAL` | 8 byte float |
| `streams.ts` | 51-69, 73-85 | Append one record | One autocommit insert |
| `streams.ts` | 124-160 | Read a stream plus its quarantine count | Deferred `BEGIN` as a read snapshot, `db.inTransaction`, `ORDER BY id` |
| `streams.ts` | 164-180 | `readRowsAfter(stream, afterId, limit)` | `id > ?` as a cursor: assumes id order is commit order |
| `streams.ts` | 46 | Null safe match on `world` | `world IS ?` |
| `streams.ts` | 257-311 | Replace a stream from a bundle | `BEGIN IMMEDIATE`, delete then reinsert under new ids |
| `hook.ts` | 19, 78-102 | Hook opener: never creates or migrates, waits at most 25 ms on the lock | `busy_timeout` 25 ms, `synchronous = NORMAL`, `create: false`, `user_version` and `meta.fs_dev` checks |
| `hook.ts` | 180-231 | Hook batch write, all rows or none, spill on any failure | `BEGIN IMMEDIATE`, one autocommit insert for a single record |
| `hook.ts`, `spill.ts` | 233-315, 9-12 | Spill files: the open file is sealed into a segment once it reaches 4 MiB (a seal threshold checked before the append, so a segment can be larger). After a seal the oldest unclaimed segments past 8 per legacy path are unlinked, best effort; claimed segments are never touched | Plain files, no SQLite |
| `import.ts` | 3, 173-180 | Legacy and spill import, one transaction per file | "SQLite's write lock is the only mutex" |
| `import.ts` | 93-98 | Busy detection | Error code prefix `SQLITE_BUSY` |
| `import.ts` | 226-246 | Lines that are not JSON objects are quarantined in JS. A line the database rejects with `SQLITE_CONSTRAINT*` is quarantined and the transaction goes on; any other database error propagates | A failed statement does not abort a SQLite transaction |
| `import.ts` | 500-510 | Import is skipped while `legacy_import_suspended` is set, checked under the write lock | A `meta` key |
| `import.ts` | 351-371 | Find a verified import by inode, insert a new one | `world IS ?`, `RETURNING id` |
| `import.ts` | 408-445 | Finalize: `rename()` of the claimed file inside the transaction | Filesystem calls between synchronous statements |
| `docs.ts` | 38-39, 44-80, 107-123 | Documents: snapshot read, upsert | Deferred `BEGIN`, `world IS ?`, `ON CONFLICT DO UPDATE` |
| `aliases.ts` | 13-14, 38-46 | Alias map: ordered read, replace all | `ORDER BY alias` in binary collation, `BEGIN IMMEDIATE` |
| `reflection-index.ts` | 55-76, 81-109 | Reflection header cache | camelCase column aliases (63-64), upsert, delete guarded by `indexed_at` |
| `status.ts` | 126 | Counts for `sil state status` | Numbered parameters `?1 ?2` reused, `IS ?2` |
| `status.ts` | 193-200, 269 | Snapshot helper, schema version | Deferred `BEGIN`, `PRAGMA user_version` |
| `status.ts` | 380-385 | Drop quarantine rows | `.run().changes` |
| `status.ts` | 455-609, 650 | Export to legacy paths, resume | `BEGIN IMMEDIATE` around file writes, `RETURNING id`, `DELETE ... RETURNING` |
| `sync-state.ts` | 119, 149 | Per world sync state | Through `readDoc` and `saveDoc` only |

Tables: `meta`, `log_records`, `legacy_imports`, `quarantine` (v1), `docs`, `aliases` (v2),
`reflection_index` (v4) [V migrations.ts:12-78]. `usage_events` is not a table: it is one of nine values of
`log_records.stream` [V packages/statedb/src/stream-table.ts:6-15].

Not used anywhere in `packages/` or `apps/`: FTS, `VACUUM`, `ATTACH`, `rowid` by name, `last_insert_rowid`,
`sqlite_sequence` by name [V `rg` returned no match; the same search finds 9 `PRAGMA` lines in `open.ts`].

### 1.2 Raw SQL on loop state outside statedb: `packages/feedback`

`@sil/feedback` is the only package that takes the handle from `openState()` and runs its own SQL
[V packages/feedback/src/index.ts:24, 747, 810, 814, 824].

| Lines | What | SQLite feature |
| --- | --- | --- |
| 625-640 | `deleteInChunks`: a chunked delete, 1000 rows per `BEGIN IMMEDIATE` | `.changes`, `DELETE ... WHERE id IN (SELECT ... ORDER BY id LIMIT n)` |
| 673-681 | `exportedOrUnsynced`: stream candidate rows, keep ids at or below the export floor | `.iterate()`, `row.id <= floor` (678) |
| 690-702 | Compaction candidates | `json_extract`, `row_number() OVER (PARTITION BY ...)`, `IS NOT 'hook_run'`, `?1` |
| 705-718 | `deleteIds` | `json_each(?1)` to pass an id list |
| 776-785 | Trim to the newest N rows per stream, 1000 per chunk | `id NOT IN (SELECT id ... ORDER BY id DESC LIMIT ?3)` |
| 788-792 | Nudge fire trim candidates, with bodies, then the floor filter | `NOT IN (... LIMIT ?1)` |
| 824 | Worlds with payload samples | `SELECT DISTINCT world` |

`TRIM_CHUNK_ROWS` is a public export of `@sil/feedback` and a test reads it [V feedback/index.ts:621].
Two callers also hand out the database's file path: `recordHuman` [V feedback/index.ts:109] and
`saveAliases` [V packages/store/src/aliases.ts:46]. No SQL, but they assume the state is a file, and
the PostgreSQL backend has to answer them with something else (Phase 2).

### 1.3 Hook path: `apps/hook`

- The hook entry runs some async setup, then one synchronous handler call, then `process.exit(0)`
  [V apps/hook/src/main.ts:91, 126]. It logs an invocation over 150 ms once its logger has loaded
  [V main.ts:17, 115-116].
- Five write sites, all through `hookWrite` or `hookWriteBatch`
  [V apps/hook/src/usage-log.ts:23, 33; handlers.ts:62, 116; spool-ingest.ts:136].
- Spool ingest runs inside the session lock at Stop and SessionEnd [V handlers.ts:289-295, 354-359], so
  a slow write there delays the next hook of the same session.
- The hook imports only the `@sil/statedb/hook` subpath [V packages/statedb/package.json exports;
  hook.ts:1-5].

Whether Claude Code hooks run on the target gateway at all is [U]. sil runs there as an OpenClaw plugin
[P], and the plugin writes through the CLI (next table), so the hook path may be idle there [I].

### 1.4 Who writes loop state on the gateway

| Process | Trigger | Path into statedb |
| --- | --- | --- |
| `sil web` | long lived systemd service [V apps/cli/src/schedule.ts:186] | state backed ops handlers read state; the same `Bun.serve` also serves the log stream and static files [V apps/server/src/main.ts:42] |
| `sil worker --once` | hourly timer | `saveDoc("worker_status")`, compaction, trims [V packages/worker/src/index.ts:405, 411, 440] |
| `sil openclaw usage` | plugin, detached, once per skill use | `appendUsage` [V apps/openclaw-plugin/src/index.ts:104; apps/cli/src/commands/openclaw.ts:210] |
| `sil openclaw rule-delivered` | plugin, detached | `appendRecord` [V index.ts:127; openclaw.ts:202] |
| `sil review list/show` | a deployment side timer, every 5 min | reads [P] |

The plugin does not wait for these processes. It reports usage once per session and skill, and retries
a failed report on the next use of the same skill [V apps/openclaw-plugin/src/spawn.ts:5-24; index.ts:93-104]. `sil openclaw scan` and `deliver`
import only queue and lesson files from `@sil/store`, so they probably never open loop state
[I from V packages/openclaw/src/queue.ts:18, delivery.ts:4].

### 1.5 Other SQLite in the repo (not loop state)

| Where | What | In scope |
| --- | --- | --- |
| `packages/store/src/curation/database.ts`, `mutations.ts`, `read.ts`, `projects.ts` | A second file, `DATA/curation/curation.sqlite`, with an identity marker and an init guard file [V database.ts:37-40]. `STRICT` and `WITHOUT ROWID` tables (111), `json_type` (116), six triggers with `RAISE(ABORT)` (135-228), a schema fingerprint from `sqlite_schema` against an in-memory reference (235-250), `journal_mode = DELETE` and `secure_delete = ON` (421-436), `query_only` (782), read-check-write inside `BEGIN IMMEDIATE` with `inTransaction` used to tell "rolled back" from "unknown" [V mutations.ts:214-239] | Phase 7. Whether the file exists on the gateway is [U] |
| `packages/openclaw/src/delivery.ts:74-94` | `delivery-lock.sqlite`, used only as a cross process mutex (`busy_timeout` 5000, `transaction().immediate()`) | Phase 1b, replace with a lock directory |
| `packages/openclaw/src/store.ts:75-78, 98-109, 124` | Reads OpenClaw's own per agent file read only, to find the anchor that names the PostgreSQL schema | The file belongs to OpenClaw, which uses it to name the schema [V store.ts:93-96], so it must stay. Open question 6, Phase 7 |
| `packages/openclaw/src/materialize.ts:21` | Adapts OpenClaw's session database for reading, not loop state | No, but it is a `bun:sqlite` user to check against the policy (open question 6) |
| `packages/openclaw/src/pgstore.ts` | Already reads OpenClaw sessions from PostgreSQL with `Bun.SQL`, read only, one reserved connection [V pgstore.ts:14, 127-160] | Reuse its TLS, DSN scrubbing and URL handling |
| `scripts/bench-hook-state.ts:16`, test fixtures | Benchmarks and tests | No |

### 1.6 Concurrency today

- WAL gives one writer and many readers. Writers queue on the file lock for up to 2 s, hooks for 25 ms
  [V open.ts:12; hook.ts:19].
- `AUTOINCREMENT` under one writer lock means ids are handed out in commit order. Three paths rely on
  that. The sync exporter pages with `readRowsAfter` from a floor taken from its committed batches,
  advances its cursor on every row and its floor only on rows it exported for the selected world
  [V packages/sync/src/export.ts:179-207]. Feedback's compaction and trims keep candidate rows of synced
  worlds at or below that floor [V packages/feedback/src/index.ts:668-681]. `sil state status` treats a
  failed import as history once a verified import with a higher id exists
  [V packages/statedb/src/status.ts:289-292].
- The worker pass is serialized by a pid lock file, not by the database
  [V packages/core/src/worker-lock.ts:171].
- No transaction spans an `await`: `packages/statedb/src`, `packages/feedback/src` and
  `packages/store/src/curation` contain no `async` or `await` at all [V `rg`, no match].

## 2. Options

### (a) Storage interface, two backends, chosen by config (recommended)

`@sil/statedb` keeps its exported functions [V packages/statedb/src/index.ts:1-58] and delegates to a
`StateBackend`. The SQLite backend is today's code moved behind the interface. The PostgreSQL backend is
new. Callers do not change.

- Gives: the Mac default stays a local file with no service to run. The gateway meets the policy. The
  same test suite runs against both backends, so the PostgreSQL behavior is pinned to the SQLite behavior.
- Costs: two implementations of about twenty operations and two schema ladders to keep in step. A change
  to loop state needs both.

### (b) PostgreSQL only

- Gives: one implementation.
- Costs: every developer Mac needs a PostgreSQL server or a hosted one. Hooks lose their only fast local
  path. The plugin stops working offline. This trades a policy for one host against the working setup of
  every other install. Rejected.

### (c) Others considered

- **Keep SQLite and replicate to PostgreSQL.** The file stays on the gateway, which is what the policy
  forbids. Rejected.
- **A local daemon that owns the connection.** `sil web` already runs on the gateway, but nothing
  guarantees it on a Mac, and a synchronous caller still needs a synchronous transport. Rejected.
- **`bun:ffi` and libpq for a truly synchronous client.** The Bun docs say not to rely on `bun:ffi` in
  production [D p_3db81e697ace7ebc76c0]. It would also add a native library to a bundle that ships with
  no dependencies [V .github/workflows/release.yml:104]. Rejected.

### 2.1 Where the interface sits

A thin "driver" shim that maps `db.query(sql).run()` onto PostgreSQL would be the smallest diff, and it
is the wrong boundary. Measured through a proxy that adds 90 ms per round trip [S]:

| Operation | Time |
| --- | --- |
| Connect, authenticate, first query (no TLS) | 387 ms |
| One statement, already used on this connection | 97 ms |
| One parameterized statement, first use on this connection | 195 ms |
| Append as `BEGIN`, lock, `INSERT`, `COMMIT` (four awaited statements) | 575 ms |
| The same four, issued without waiting for each | 291 ms |
| `begin; lock; insert; commit` as one message without parameters | 95 ms |
| Append as one statement | 98 ms |
| Insert 1000 rows as one statement | 204 ms |
| Read 1000 rows | 96 ms |

On loopback every row is 4 ms or less [S]. So the PostgreSQL backend must be written per operation, with
one statement wherever one will do. That is only possible if the interface is the operation.

A short process pays the first use price on everything it sends: connect plus one append is about
0.6 s here, before TLS. Whether an unnamed statement avoids the extra round trip is [U] and is worth
half an hour in Phase 3.

90 ms is a planning number for a host and a managed database on different continents [P]. It is not a
measurement of the target gateway. That figure is [U].

### 2.2 Client: synchronous or asynchronous

There is no synchronous PostgreSQL client for Bun. `Bun.SQL` is promise based and is already in the repo
[V pgstore.ts:14]. The repo has no `pg` or `postgres` package [V `rg` over every `package.json`, no match].

The statedb API is synchronous, and so are its callers: well over a hundred call sites in some 30 to 45
non-test files, many of them in files with no async function at all (`packages/feedback`,
`packages/store`, `packages/curriculum/src/plan.ts`). Two scans gave 177 matches in 44 files and 136 in
31; both mixed calls with definitions and comments, and the symbol list was not kept, so neither is a
call count [I]. Phase 2 records the exact list and query.

| | Sync facade (worker thread) | Async API everywhere |
| --- | --- | --- |
| How | The PostgreSQL backend starts one worker that owns the connection. The caller posts a request and blocks on `Atomics.wait`, then reads the reply with `receiveMessageOnPort` | `appendRecord` and the rest return promises. Every caller up the chain becomes async |
| Diff | Inside `packages/statedb`, plus one new bundle entry | Every caller file above, their callers, and most of 252 test files |
| Evidence | Works bundled on Bun 1.4.4: 5 to 7 ms to start the worker, 0.007 ms per call of overhead, 0.23 ms per query on loopback, a dead worker surfaces as a timeout after the configured 400 ms [S] | Entry points already allow it: CLI [V apps/cli/src/main.ts:56-60], ops [V packages/ops/src/registry.ts:21], worker [V packages/worker/src/index.ts:360] |
| Main risk | Bun calls its `Worker` API "still experimental (particularly for terminating workers)" [D p_27efe79f4ccb14e22fc9]. Not yet tried on Linux x64 or on 1.4.2 [U] | A write that nobody awaits is lost at `process.exit`, and the repo has no linter to catch a floating promise [V no eslint, biome or oxlint config] |
| Event loop | Blocked for the length of each call. In `sil web` a console request that needs five reads holds the server for about 0.5 s at 90 ms, and every other request, including the live log stream, waits behind it. Measured on loopback: a request sent during a 250 ms `Atomics.wait` was served at 256 ms instead of 50 ms [S, review probe] | Not blocked |
| Way back | The facade is private to one backend. Moving to async later stays possible | One way |

Recommendation: the sync facade for the CLI, the worker and the plugin commands, gated by Phase 0. If the
gate fails, the PostgreSQL path goes async and the plan grows by one large mechanical PR with a lint rule
added first.

`sil web` needs a decision of its own, because a stall there hits every open console. Two ways:

- Accept the stall on a single user console and cap it: per call timeout, and the gate measures an
  unrelated request and the log stream next to a slow state call.
- Give the state backed ops handlers an async path (`await backend.op()` straight on `Bun.SQL`, no
  worker) and keep the facade for everything else. That is a subset of the ops registry, which is already
  async at its entry [V packages/ops/src/registry.ts:21].

The second is the safer default. Decided 2026-12-13: the async path (open question 9).

Implemented differently in #154: with PostgreSQL selected, every op route runs on one worker thread, so a
lock wait blocks that thread and not the server thread. Same outcome (no stall, no cap), smaller diff: 28
of 65 ops reach state indirectly through 95 functions in 24 files, and an async path would need an async
twin of each and would still miss dynamic dispatch. Cost: one op thread, so an op that does not touch state
can wait behind one that does, up to `lock_timeout` (2 s).

### 2.3 Connection handling

- One connection per process, reserved for the life of the handle, as `pgstore.ts:128-138` does. The
  writer lock and every transaction need session affinity. `max: 1`.
- Lazy: connect on the first state operation, never at process start. `scan` and `deliver` then stay off
  the database [I, section 1.4].
- Release after about 60 s idle, so `sil web` does not hold a slot around the clock and does not keep a
  dead socket across a database failover. `idleTimeout` alone does not do this: a reserved connection
  keeps its connection [D p_f17b015bb2576123b04d]. The backend releases the reservation itself after 60 s
  without a call and reserves again on the next one. `connectionTimeout` 10 s. Option names per
  [D p_c12d24eb50720ef4f800].
- Session settings on connect: `lock_timeout = 2s` (today's busy timeout, open.ts:12),
  `statement_timeout = 30s`, `idle_in_transaction_session_timeout = 15s`,
  `application_name = sil-state`. A server default measured in minutes (10 on the target, as reported,
  not checked here) is too long for a design with one writer lock: a transaction left open by a bug
  would block every writer until the server killed it.
- A direct connection, not a transaction mode pooler. The reserved connection, the session settings
  and the advisory lock all need one server session for the life of the handle.
- Strip `uselibpqcompat` from the URL and default to certificate verification, reusing `driverUrl`,
  `tlsOption` and `scrubDsn` [V pgstore.ts:68-125]. Those move to a shared module.
- `int8` comes back as a string [S; D p_38b834fd7fa3a14dfb99]. The backend converts ids with `Number()`
  at its edge, as `pgstore.ts:162-168` does.
- Retry rule: a read may be retried once on a fresh connection. A write is never retried after the
  statement was sent, because the commit may have happened. The legacy and spill import is the exception:
  it is idempotent by design (inode and sha256 match, import.ts:351-366).
- Three outcomes stay distinct in the error the caller sees: failed before the statement was sent
  (safe to spill or retry), failed after it was sent with the outcome unknown (a bridge timeout is
  this case too), and failed with a server error after a rollback.

### 2.4 Hooks

In postgres mode `openForHook()` returns null without opening anything, so every hook write goes to the
spill file. Nothing else changes: spill files are imported by the next non-hook access to that store
[V import.ts:593-596] and readers import before they read [V streams.ts:127], so a sil reader sees
earlier hook writes as long as that import succeeds and imports are not suspended
[V import.ts:500-510].

- The hook cannot read `config.yaml` cheaply. It reads the hook snapshot [V apps/hook/src/snapshot.ts:28-32].
  The snapshot gains a `state_backend` field, written where the snapshot is written
  [V packages/core/src/config.ts:243-245]. A snapshot without the field means SQLite.
- Without that field a hook on a postgres host would open a stale `loop-state.sqlite` if one were still
  there and write into it. That is the split brain this design must make impossible (section 3.5).
- Bound: a retention target of 8 sealed segments per legacy path, sealed at about 4 MiB, oldest
  unclaimed dropped [V spill.ts:9-12; hook.ts:239-270]. With spill as the only hook path, rows are lost
  once the backlog passes that target before an import runs. The worker's hourly pass imports first. If
  the database is down for long, hook rows beyond the target are dropped, and a line in the hook log says
  so. That is today's behavior during a long SQLite lock, now reachable by an outage.

### 2.5 CLI writes from the plugin

`sil openclaw usage` and `rule-delivered` append directly. Each is a detached process the user never
waits on, so about 0.6 s of connect and first statement time is invisible. If the connection fails
before the insert was sent, the command writes the record to the stream's spill file instead and exits
0. Both streams have a legacy path and so a spill directory [V stream-table.ts:38-39]. If the outcome
is unknown (sent, then timeout or lost connection), it does not spill, since that could duplicate a
committed row: it exits nonzero and the plugin's retry decides. A failed spill write also exits nonzero.
That removes the common case where an outage of the database loses records.

The alternative is spill first for these commands (no connection, no burst of connections, but the row
reaches PostgreSQL only at the next import, up to an hour later). Pick that only if connection count
turns out to be a problem.

## 3. Schema, backfill, rollback, parity

### 3.1 Mapping

| SQLite | PostgreSQL | Why |
| --- | --- | --- |
| `INTEGER PRIMARY KEY AUTOINCREMENT` | `bigint GENERATED BY DEFAULT AS IDENTITY` | `BY DEFAULT` lets the backfill keep ids |
| `quarantine.id INTEGER PRIMARY KEY` | the same identity column | |
| `TEXT` that is ordered or compared (`stream`, `world`, `ts`, `alias`, `path`, keys) | `text COLLATE "C"` | SQLite compares bytes. A default `en_US.utf8` database sorts `B` after `ab`; `"C"` matches SQLite [S] |
| `body TEXT CHECK (json_valid(body))` | `body text CHECK (body IS JSON)` | Stays `text`: `body` is "the exact JSON line" [V migrations.ts:20] and bundle export returns it byte for byte [V streams.ts:200]. (Sync export parses and reserializes it with `_src` [V packages/sync/src/export.ts:199].) `jsonb` rejects a `\u0000` escape and would reorder keys [S] |
| `json_extract(body, '$.ref')` in an index and in compaction | two new columns `ref text`, `kind text`, filled by the writer in JS | See 3.2 |
| timestamps as `TEXT` | `text COLLATE "C"` | They are the record's own strings, compared as strings [V feedback/index.ts:694] |
| `quarantine.raw TEXT` | `bytea` | A bad line can hold a NUL byte, which `text` refuses (SQLSTATE 22021) [S] |
| `mtime_ms REAL` | `double precision` | Same 8 byte value, equality still holds |
| `size`, line counts | `bigint` | |
| `dev`, `ino` | `numeric(20,0)` | `statSync` gives doubles, and an inode can pass 2^53 |
| `PRAGMA user_version` | `meta` row `schema_version` | |
| `?`, `?1` | `$1` | |
| `world IS ?` | `world IS NOT DISTINCT FROM $n` | Works with a null parameter [S]. SQLite 3.54 accepts it too [S] |
| `INSERT OR IGNORE` | `ON CONFLICT DO NOTHING` | |
| `AS dirWorld` | `AS "dirWorld"` | Unquoted aliases fold to lower case |
| `.run().changes` | the result's `count` | [S] |
| `json_each(?1)` for an id list | `id = ANY($1::bigint[])` | [S] |
| `BEGIN IMMEDIATE` | `begin; set local lock_timeout = '2s'; select pg_advisory_xact_lock(k)` sent as one message | One round trip; lock held to commit and released by it [S] |
| deferred `BEGIN` for a two query snapshot | one statement with scalar subqueries | One snapshot, one round trip [S] |
| `SQLITE_BUSY` | SQLSTATE `55P03` (lock timeout) | Fired after 64 ms with a 60 ms timeout [S] |
| WAL, `synchronous`, filesystem probe, device check, file mode | none | Replaced by the role and schema checks in section 4 |

PostgreSQL 16 or later is needed for `IS JSON`. The target server's version is [U]. On an older server
drop the CHECK and rely on the writers, which all serialize or parse first.

### 3.2 Behavior that differs and what the design does about it

1. **Ids are not handed out in commit order.** Two connections insert; the second commits first; a
   reader sees id 6 and not id 5 [S, negative control]. The exporter would record floor 6 and the trim
   would later delete row 5 as "already exported". Fix: a `BEFORE INSERT ... FOR EACH STATEMENT` trigger
   on `log_records` that calls `pg_advisory_xact_lock`. With it the second insert waits, gets the higher
   id and becomes visible second [S]. The trigger covers every writer, including a manual `psql`, and
   costs no round trip. The key is `hashtextextended('sil.writer:' || TG_TABLE_SCHEMA, 0)`. Advisory
   locks are scoped to a database, so a clash with OpenClaw's own locks is possible only if both share
   one database (section 4). PostgreSQL makes a commit visible before it releases the transaction's
   locks, so the next writer cannot get its id before the previous row is visible.
   The trigger only holds if ids come from the sequence after the lock, one at a time. So: every
   identity sequence is created with `CACHE 1` explicitly (a cached sequence hands session A 1 to 10 and
   session B 11 to 20, and the order breaks); explicit ids and `setval` happen only inside the fenced
   migration; and the same trigger sits on `legacy_imports`, because `sil state status` reads "a higher
   id is later" there too. `quarantine` ids only order a listing and have no cursor; that order is
   weaker and is documented, not enforced.
2. **Multi statement writes need the same lock.** `replaceAliases` deletes then inserts. Under read
   committed two of them can interleave into a union of both maps or a key conflict [I]. Every write
   transaction therefore starts with the opener from the mapping table. Single statement upserts
   (`saveDoc`) need nothing.
3. **JSON extraction in SQL is unsafe.** With an expression index on `(body::json)->>'ref'`, inserting a
   valid record whose other field holds a `\u0000` escape fails with SQLSTATE 22P05 [S]. Hook records
   carry tool payloads, so that escape will turn up. The writer therefore extracts `ref` and `kind` in
   JS and stores them as plain columns. That changes one behavior: for a duplicated key SQLite's
   `json_extract` returns the first value, `JSON.parse` and PostgreSQL return the last [S]. Compaction
   today groups by `json_extract` [V feedback/index.ts:690-702], so it is first wins, while the world
   lookup next to it already uses `JSON.parse` [V feedback/index.ts:671-676]. Done in #153: last wins on
   both backends. Schema version 5 adds the `ref` and `kind` columns to SQLite too, filled by the same
   JS on insert and backfilled by the migration, and compaction reads the columns. That is a declared
   behavior change for records with a duplicated `ref` or `kind`, which no sil writer produces [I].
   A non string `ref` becomes null.
4. **A failed statement aborts the transaction** (SQLSTATE 25P02) [S]. The importer's "quarantine the
   line and go on" [V import.ts:239-246] becomes: validate in JS, insert the file's lines as one batch
   under a savepoint, and only if the batch fails with a constraint or data error roll back to that
   savepoint and redo it row by row, one savepoint per row. Only those error classes quarantine a line,
   the PostgreSQL twin of today's `SQLITE_CONSTRAINT*` rule; every other error propagates.
5. **Raw NUL in a text value is refused** [S]. `JSON.stringify` never emits one, so bodies are safe. The
   writer rejects a `ts`, `world` or `ref` that contains one and quarantines the line.
6. **A string bound to a `json` parameter is serialized a second time** by `Bun.SQL`:
   `json_typeof($1::json)` returns `string` for `"[1,2]"`, and `$1::text::json` returns `array` [S].
   Batch payloads are passed as `$1::text::jsonb`.
7. **Network ambiguity.** A lost connection after `COMMIT` was sent leaves the outcome unknown. See the
   retry rule in 2.3.

### 3.3 Backfill: `sil state migrate-backend --to postgres`

A new command, built on the same backend interface so the reverse direction is the same code.

The SQLite write lock fences the snapshot, not the switch: once it is released a process that still
holds a cached SQLite handle can write again, and hooks keep appending to spill files either way. So the
cutover runs with sil quiesced, and the switch itself is published while the fence is held.

0. Quiesce: stop `sil web` and the worker and review timers, and wait for running sil processes to exit
   (the command lists them by `application_name` and pid file and refuses while any is alive). The
   plugin's detached commands are not stopped: they hit the fence, fail and retry later. Refuse to start
   if `legacy_import_suspended` is set: that state means loop state was exported to legacy paths, and
   copying the key would stop the PostgreSQL backend from ever draining spill files.
1. Open the SQLite file and take `BEGIN IMMEDIATE`. That is the fence: any other writer gets
   `SQLITE_BUSY` after 2 s and fails loudly, hooks spill, the plugin retries. Nothing can land in the
   file after the snapshot.
2. In PostgreSQL: run the ladder, set `meta.backend_state = 'backfilling'`.
3. Copy every table in primary key order in batches of 1000 with explicit ids, deriving `ref` and
   `kind`, all in one PostgreSQL transaction. `legacy_imports` first (foreign keys), with
   `superseded_by` filled in a second pass, since it can point at a later row
   [V migrations.ts:35]. Include `reflection_index` (same host, so the cache stays valid). Skip the
   filesystem probe keys. An id above 2^53 stops the copy instead of being rounded.
4. Set `log_records` and `legacy_imports` sequences to `sqlite_sequence.seq`, not `max(id)`: after a
   delete the two differ (seq 3, max 2 [S]) and an id must never be reused, because sync floors refer to
   ids. `quarantine` has no `AUTOINCREMENT` and no `sqlite_sequence` row; its sequence starts above
   `max(id)`.
5. Verify parity (3.4) inside the same transaction. Any difference rolls everything back.
6. Still holding the fence: write `state.backend: postgres` to `config.yaml` and refresh the hook
   snapshot, so a hook from here on sees postgres and spills. Then commit PostgreSQL with
   `backend_state = 'ready'`, write `meta.migrated_to_postgres_at` in SQLite, commit, checkpoint the
   WAL, rename the file to `loop-state.sqlite.migrated-<stamp>`, mode 0400, and create the
   `loop-state.sqlite` guard directory (3.5).
7. Start `sil web` and the timers again.

Each step writes its name to a journal file next to the state dir before it runs, so a crash between
steps is resumed or rolled back by the next run of the command instead of guessed. A crash after the
config write but before the PostgreSQL commit leaves `backend: postgres` with `backend_state` not
`ready`: every process refuses (3.5) until the command is run again.

Pending legacy and spill files are left where they are. They belong to no backend and the PostgreSQL
backend imports them on its first access. Spill retention (2.4) still applies, so the worker's first
pass after step 7 is what drains them.

The reverse direction needs its own fence, because single statement writes such as `saveDoc` take no
lock: it sets `backend_state = 'draining'` first, which every new PostgreSQL handle refuses, and then
needs the same quiesce as step 0.

Size: the file is about 9 MB. At 204 ms per 1000 rows [S] the copy is seconds to a few minutes at 90 ms.

### 3.4 Parity

Checked by the command, on real content, never on counts alone:

- Row count per table and per `(stream, world)`.
- A sha256 per table over a canonical serialization of every row in key order, computed in JS from a
  full read of each side. Reading the rows back out of PostgreSQL is what proves the bytes round trip.
- Through the real readers: `readRecords` for every stream and world, `readDoc`, `readAliases`,
  `readReflectionIndex` on both backends, compared deep equal.
- Positive control: the oldest and newest row of every stream fetched from PostgreSQL by id and compared
  byte for byte.
- The next id from each sequence is above every existing id.
- A report with counts and digests only (no record content) is written to the state dir.

The verifier needs its own negative control: a test that changes one byte in PostgreSQL and expects the
verifier to fail. Without it a verifier that compares nothing would also pass.

### 3.5 Interlocks against a second copy of the truth

- `state.backend` lives in `config.yaml`, not in the environment. A process started without the wrapper
  still sees it.
- With `backend: postgres` a missing DSN is a `ConfigError`, never a fall back to SQLite. Same rule as
  `requireDsn` [V pgstore.ts:54-63].
- The PostgreSQL backend refuses to work unless `backend_state` is `ready`. A process that starts
  between install and backfill fails instead of writing into an empty schema.
- A build that knows about backends refuses to write to a SQLite file that carries
  `migrated_to_postgres_at`.
- A build that does not (1.11.0 and older) ignores the unknown `state` key: the config schema is a plain
  `z.object` [V packages/core/src/schemas.ts:179-185] [I for the stripping]. It would create a fresh
  empty SQLite file. Older versions stay unpacked on the target gateway [P]. So the guard is
  mandatory: after cutover a directory named `loop-state.sqlite` takes the file's place. Opening it
  fails with `SQLITE_CANTOPEN` [S], which old builds report as "cannot open database"
  [V open.ts:178-180]. It has to be removed for a rollback.

### 3.6 Rollback

| When | How | What is lost |
| --- | --- | --- |
| Before step 6 | The PostgreSQL transaction rolls back. The SQLite file was only read | Nothing |
| After cutover, new build stays | `sil state migrate-backend --to sqlite`: the same copy and verification in reverse into a new file, then set `backend: sqlite` | Nothing |
| After cutover, back to an old build | Reverse copy first, then install the old build | Nothing |
| Last resort | Rename the `.migrated-<stamp>` file back | Every write since cutover: usage events, worker status, reflect runs. Reflections are `.md` files and are not affected |

Keep the `.migrated` file until a recorded date. One copy on one machine is not a backup: where the
second copy goes is open question 5.

### 3.7 Rehearsal

On a local machine or a test VM, never on the host. The state file holds session derived
data, so the copy used for rehearsal needs an approved path off the host.

- Start a worker pass and a burst of `sil openclaw usage` calls, run the migration in the middle, and
  check that every record is in PostgreSQL exactly once afterwards.
- Kill the migration mid copy, and separately drop its connection. Confirm SQLite is still writable and
  that PostgreSQL holds nothing in state `ready`.
- Kill it between each pair of steps in 3.3 (journal points), run it again, and confirm it either
  finishes or rolls back with no process writing to both backends.
- Keep a sil process alive with a cached SQLite handle and confirm the command refuses to start. That
  refusal is the only guard for this case: an open handle follows the renamed file, so its writes would
  land in the `.migrated` copy without an error.
- Run the reverse direction and compare digests with the original file.

## 4. Credentials and deployment

Deployment specifics (hosts, secret paths, provider, files in the deployment repo) stay in the operator's
private notes. This section states the rules a deployment has to follow.

### 4.1 Role and schema

- A dedicated login role, called `sil_state` here: `LOGIN`, no `CREATEDB`, no `CREATEROLE`. It owns
  schema `sil` and nothing else. The schema name comes from config and is checked against a strict
  pattern before it is spliced into SQL, as `validAgentSchema` does
  [V packages/openclaw/src/store.ts:111-120]. Statements are schema qualified; `search_path` is not
  relied on.
- The runtime role also runs the ladder, under the writer lock, as `openState` does today
  [V open.ts:58-75]. A separate migration role is tighter but means a manual step per release. For a
  single tenant tool the simpler rule wins.
- On a gateway that reads OpenClaw sessions from PostgreSQL, sil then holds two unrelated logins: the
  existing read only use of the gateway's own `OPENCLAW_DATABASE_DSN` [V docs/OPENCLAW.md:119], and the
  new one for its own state. They must not share a variable.

### 4.2 Own database or a schema in the OpenClaw database

Tested on a stock PostgreSQL 17 with plain roles [S]:

| | Schema `sil` in the OpenClaw database | Database `sil` on the same server |
| --- | --- | --- |
| sil cannot read or write OpenClaw's schemas | yes | yes |
| OpenClaw's role cannot read or drop sil's schema | yes | yes, it cannot connect after `REVOKE CONNECT ... FROM PUBLIC` |
| Whole database `pg_dump` as the OpenClaw role | **fails** with permission denied on the sil schema | works |
| Advisory lock namespace | shared with OpenClaw | separate |

An operator who backs up the OpenClaw database with a whole database `pg_dump` under the gateway's own
login gets that failure as soon as a sil schema owned by another role appears in it. The first target
deployment backs up this way [P]. The dump would have to exclude the schema, or the gateway role would
need read access to it. A restore that selects only OpenClaw's own schemas is not affected.

Recommendation: a separate database `sil` on the same server, with schema `sil` and role `sil_state` in
it. This still meets "own schema and role". It needs an admin to create the database. Whether the
gateway's DSN uses a plain role or an admin role is [U], and that decides whether the dump failure
applies as measured.

### 4.3 Where the DSN lives

- Source of truth: the operator's secret store. The role and database are created by whoever
  administers the server.
- On the host: `~/.config/sil/env`, mode 600, as `SIL_STATE_DATABASE_DSN` (proposed name). Every unit
  already reads that file [V apps/cli/src/schedule.ts:20, 147; docs/OPENCLAW.md:87]. A deployment that
  wraps the CLI for plugin calls has to load the same file in its wrapper.
- Not in `config.yaml`: the console can rewrite that file, and operators keep it in version control.
- TLS: verify the server certificate, with a CA file when the server uses a private CA
  (`SIL_STATE_PG_CA_FILE`). The original rule gave the state login, which can write, no "skip
  verification" switch like the session reader's [V pgstore.ts:31-32]. Reversed 2026-12-13 by operator
  decision, because the first target will not get its database's CA: `SIL_STATE_PG_TLS_INSECURE=1`
  (exactly `1`) encrypts without verifying (#158). Accepted risk: a man in the middle can read and change
  loop state and capture the password of a login that can write. Set together with a CA file it is a
  config error; it beats the DSN's `sslmode`; a unix socket keeps TLS off; `sil state status` and the
  migrate-backend report say `tls: unverified`.
- How the secret reaches the host file is the operator's process and is [U] for the first target.

### 4.4 What a deployment has to change

- Pin the new release.
- Put the state DSN and the CA path into the env file from the secret store. Do not copy them from the
  OpenClaw env file.
- Add `state: { backend: postgres, schema: sil, dsn_env: SIL_STATE_DATABASE_DSN }` to `config.yaml`.
- Add a scripted cutover with a dry run to the deployment repo, wired into its documented install path.
- Review the rollback script: after cutover sil's data is in PostgreSQL, not in the state dir. The
  script must say so and must not drop it.
- Remove every outside reader of the SQLite file before cutover. One exists in the first target
  deployment and its removal is tracked separately [P].
- Add a test for the new install step.

Operational effects to expect:

- Every state touching process now depends on the database being reachable. A periodic job that calls
  `sil review` or `sil status` starts failing during an outage.
- Connections: one long lived (`sil web`) plus a handful of short ones. The server's limit is [U]; small
  managed plans can allow only a few dozen.
- `sil state status` should print the backend, server version, schema version and a timed ping.
- The `sqlite3` recipes in `docs/OPERATIONS.md:945-986` need a `psql` twin.

## 5. Plan

Each step is one PR unless noted. Tests listed are the ones the step adds.

**Phase 0. Decisions and the gate (no PR).**
- Answer the open questions below.
- Rebuild the worker bridge spike on Linux x64 with Bun 1.4.2 and with the gateway's Bun version, in a
  container: 10 000 calls, worker killed mid call, server restarted mid call, `process.exit` with a call
  in flight, bundled as a separate `dist` file.
- Next to a slow state call through the bridge in a `Bun.serve` process: an unrelated request and an
  open log stream, timed. That decides the `sil web` question in 2.2.
- Pass: no hang, no lost reply, per call overhead under 1 ms. Fail: section 2.2 switches to async.
- Spike runs (2026-12-11 and 2026-12-13), PostgreSQL 17 in a container.
  - Linux arm64, Bun 1.4.4, source and bundle: all 16 cells pass. 10 000 calls, 0 mismatches, overhead
    p50 0.023 ms. A dead, hung or terminated worker surfaces as a bridge timeout within 400 to 411 ms
    and the next call respawns it. A server restart mid call gives an error, not a hang, and the next
    call works once the worker reserves a fresh connection. `process.exit` with a call in flight exits
    in about 1 ms with no leftover process.
  - `Atomics.wait` on the main thread works, a worker starts while the main thread waits, and the
    bundler keeps the worker as a separate `dist` entry found next to the bundle.
  - Linux x64 (Bun 1.4.2 and 1.4.4), second run (2026-12-13) on a real x64 host, podman instead of
    Docker: 28 of 32 cells pass on the first pass. 10 000 calls, 0 mismatches, overhead p50 0.023 to
    0.029 ms and p99 under 0.07 ms in all four seq cells. Dead, hung and terminated workers and
    `process.exit` behave as on arm64. (An earlier attempt under qemu user emulation segfaulted on a
    plain Worker with no bridge code, so it measured the emulator, not the bridge.)
  - The four failing cells were all `pgrestart`, and the cause is the test network, not the bridge.
    podman gives a restarted container a new IP and a new MAC. Bun caches the old address for about
    30 s (`BUN_CONFIG_DNS_TIME_TO_LIVE_SECONDS=0` cut recovery to 5.5 s), and with a fixed IP the
    client's stale neighbor entry still dropped packets for 25 s. With a fixed IP and MAC, as Docker
    keeps across a restart, all four `pgrestart` cells pass: recovery in 258 ms after one error.
    Each failed attempt ended as a bridge timeout and a respawn, never a hang.
  - Consequence for deployment (section 5): if the database can come back at a new address, the
    first 30 s of calls time out at 5 s each. Pin the address or set the Bun DNS TTL in the gateway
    environment, and say so in the runbook.
  - Gate result for the bridge itself: pass on arm64 and x64, both Bun versions, source and bundle.
  - Not run yet: the `Bun.serve` stall test, a server restart without re-reserving the connection, and
    whether the server backend of an in-flight query is cleaned up after `process.exit`.

**Phase 1. Move raw SQL out of `@sil/feedback`.** Done in #149. Compaction candidates, the nudge fire trim, the
chunked delete, the per stream trim and the payload world list become statedb functions. (The id
cursor, `readRowsAfter`, is already in statedb [V streams.ts:173].) SQLite only, no behavior change.
- Tests: the existing feedback suites pass unchanged. A closure test fails if any non-test file
  outside statedb imports `openState`. Test files in other packages still open it for fixtures.

**Phase 1b. Replace `delivery-lock.sqlite` with a lock file.** Done in #148. Reuse the pid lock of
`packages/core/src/worker-lock.ts`. Keep today's contract: wait up to 5 s, then fail with the same
error. Independent of everything else.
- Tests: four processes recording the same lessons count each once (the existing two process test
  passes without any lock, because the processes never overlap); a dead holder's lock is taken over;
  a live holder past 5 s gives the old error.

**Phase 2. `StateBackend` interface and `state.backend` config.** Done in #151. The SQLite backend is the current code
behind the interface. Add `state_backend` to the hook snapshot. Default `sqlite`. `openState` leaves the
public barrel [V packages/statedb/src/index.ts:14]; fixtures get a test-only export. Record the exact
list of synchronous callers (2.2).
- Tests: the statedb suite passes unchanged (17 files, about 176 tests by a count of `test(` calls)
  [V packages/statedb/test]. A contract harness
  that runs the behavior suites once per registered backend, with only SQLite registered. A config test:
  `postgres` without a DSN is a `ConfigError`.

**Phase 3. PostgreSQL backend, core.** Done in #152, with the sil web op thread in #154. Bridge, connection, TLS, ladder, streams, documents, aliases,
reflection index, sync state, the writer lock trigger, error mapping. New bundle entry for the worker
[V scripts/build.ts:16-29].
- Tests, run in CI against a service container. Today PostgreSQL tests only run when
  `SIL_TEST_PG_DSN` is set and CI sets nothing [V packages/openclaw/test/pgstore.test.ts:313-316;
  .github/workflows/ci.yml:57], so without this they would never run.
- The contract harness with PostgreSQL registered, staged by capability: Phase 3 runs the stream,
  document, alias and reflection index suites; import, status and quarantine suites join in Phase 4.
- Nobody can select the backend in production yet: without `backend_state = 'ready'`, which only
  Phase 5's command writes, every PostgreSQL handle refuses (3.5).
- Bundle restore onto a fresh host saves the bundle's `config.yaml` only after it writes rows, and
  selection reads the saved file. Once PostgreSQL is registered, save the config (or select from it)
  before the first write, or the rows land in SQLite. Phase 2 only refuses a backend the build cannot
  serve [V apps/cli/src/bundle.ts restore()].
- Selection is re-read when `config.yaml` changes (inode, size, mtime), so a running `sil web` switches
  on its next operation. Switching away closes the old backend's handles; test that a PostgreSQL
  reserved connection is released on that path.
- Ordering: two connections, the first holds its insert open, the reader must not see the second id
  first. Negative control: the same test without the trigger must fail.
- Data: a `\u0000` escape, a lone surrogate, a duplicated key, a 1000 deep nesting, mixed case and
  punctuation sort order, an id above 2^31.
- Hygiene: after every operation the session is `idle`, not `idle in transaction`.
- Failure: lock timeout maps to the "busy" error, a dead worker and a dropped connection map to
  `StateReadError` or `StateWriteError`, and no DSN or password reaches a message.
- Closure: `dist/hook.js` contains neither the worker nor `Bun.SQL`.

**Phase 4. Import, spill, export, status, quarantine on PostgreSQL. Hooks spill only.** Done in #155.
- Tests: the import, spill, finalize race and status suites through the harness. Every crash point of
  the import protocol through `setImportIoForTest` [V import.ts:40-42]. A hook with
  `state_backend: postgres` opens no socket and no database file and its record arrives after the next
  import. The CLI append falls back to spill when the connection is refused.

**Phase 5. `sil state migrate-backend`.** Done in #156; its deviations from 3.3 to 3.5 are listed in the PR. Fence, copy, parity, state machine, interlocks.
- Tests: SQLite to PostgreSQL to SQLite on a fixture with the awkward rows gives identical digests. The
  verifier's negative control, run red then green. A writer during the copy gets "busy" and succeeds
  afterwards. A kill mid copy leaves SQLite writable and PostgreSQL not `ready`. Running the command
  twice is safe.

**Phase 6. Gateway deployment (a PR in the deployment repo and a runbook).** Section 4.4, the rehearsal
of 3.7, then one approved cutover run. Afterwards compare the parity report and `sil state status` with
the values taken before, and update the operations notes.

Done on 2026-12-14 with 1.12.1 on the first gateway host, TLS unverified. A dry run, then the cutover:
journal steps quiesce through guard all recorded, `status: done`. Both parity reports are `ok`: 20850
`log_records`, 3434 reflection index rows, 2 documents, no mismatches, 8 positive controls, sequence
next 20851. The sealed file is read-only next to the guard directory, and a second copy off the host has
the same sha256 and passes `integrity_check`. Three hours later `sil state status` reads postgres
schema 1 with more rows than the copy, and a worker run reflected 30 sessions with 0 failed.

**Phase 7. The OpenClaw anchor read and the curation store.** Decided 2026-12-14.

The anchor read stays. A read-only look at the first gateway found two PostgreSQL schemas for one
agent: the live one at OpenClaw schema version 43, which the anchor names, and an older one at version
38 that still holds sessions. OpenClaw names these schemas itself from a store id, and keeps
`restore_*` schemas next to them. A schema name pinned in config would go stale with no error the next
time OpenClaw recreates a store, and sil would quietly read old transcripts. The anchor is OpenClaw's
own pointer, so sil keeps reading it (one 8 KB stub, opened read only, one table).

What is new is a check that the schema is the one the anchor means. Before reading, the reader requires
exactly one `schema_meta` row with `meta_key = 'primary'` whose `agent_id` is the agent, and exactly one
`openclaw_schema_meta` row with `store = 'agent'` whose `store_id` is the anchor's `store_id`. Any other
answer refuses that agent with `StoreUnavailableError`; missing identity columns are a schema change
(`TranscriptSchemaError`). On the first gateway all nine anchored agents pass both checks, and the older
schema fails the store id check.

The curation store is not moved. `DATA/curation` does not exist on the gateway (open question 4), and
moving it needs a promise about purged content that PostgreSQL cannot keep the way `secure_delete` does
(risk 9). It stays SQLite on every host. If a postgres host ever needs curation, that move gets its own
design.

### Risks

1. **Latency is unmeasured for this host.** At 90 ms the console pays about 0.1 s per state read and
   every short process about 0.6 s for its first write, more with TLS. If the real figure is much higher, 2.5
   flips to spill first and the console needs a short read cache.
2. **The sync facade depends on an API Bun calls experimental**, and it was measured on one platform.
   Phase 0 is the gate. The fallback is a large refactor.
3. **Id order.** If the trigger is ever dropped or bypassed, sync loses rows without any error. The
   ordering test and its negative control are the guard. Sync is off on the target gateway today
   [P; V packages/core/src/sync-config.ts:3-5], so that host would not show the problem; a synced
   world would.
4. **Split brain.** Any path that quietly opens SQLite on a postgres host. Section 3.5 lists the guards.
5. **The gateway's backup** breaks if sil's schema goes into the OpenClaw database under its own role.
6. **Availability.** Loop state is local and always there today. After cutover a database outage stops
   the worker, the console and every periodic job that calls the CLI. Hooks and plugin events keep working through spill.
7. **Console stalls.** With the sync facade in `sil web`, every state read blocks all other requests,
   including the log stream, for a full round trip. 2.2 proposes an async path for the ops handlers.
8. **Cutover with a live writer.** An open SQLite handle follows the renamed file and keeps writing into
   the `.migrated` copy without an error. Quiesce (3.3 step 0) is the only guard, so the command must
   refuse rather than warn.
9. **Purge semantics in the curation store.** `secure_delete` overwrites deleted content
   [V curation/database.ts:424]. PostgreSQL keeps dead rows until vacuum, and WAL and backups keep them
   longer. Moving curation needs a decision on what "purged" promises.

### Open questions

1. Answered 2026-12-13: a managed PostgreSQL 18, a few milliseconds away, with connection headroom and
   no transaction pooler. The gateway role may create schemas but not databases.
2. Decided 2026-12-13: a `sil` schema in the OpenClaw database, with the gateway's DSN.
3. Answered 2026-12-13: no Claude Code hooks or plugins are enabled for the gateway user; sil runs on
   Bun 1.4.2.
4. Answered 2026-12-13: `DATA/curation` does not exist on the gateway.
5. Decided 2026-12-13: the sealed `loop-state.sqlite.migrated-<stamp>` stays on the gateway, and a
   checksummed second copy goes to the operator's machine; both are kept 30 days.
6. Decided 2026-12-13: sil must not read OpenClaw's anchor file, and the schema name comes from config.
   Reversed 2026-12-14: a pinned name goes stale without an error (Phase 7). sil keeps reading the
   anchor and checks that the schema records the same agent and store id.
7. Decided 2026-12-13: nothing outside sil reads the `sil` schema; it stays private. Revised the same
   day: an OpenClaw plugin may read skill uses from it, read-only. The contract it relies on is PG schema
   version 1: `meta` keys `backend_state` (read rows only when `ready`) and `schema_version`, and
   `log_records` columns `stream`, `ts`, `world`, `ref`, `kind`, with skill uses as
   `stream = 'usage_events' AND kind = 'skill'` and `ref = 'skill:<name>'`. Changing any of these needs a
   new schema version, and the reader refuses a version it does not know.
8. Decided 2026-12-13: "last wins" for a duplicated `ref` or `kind` is a declared change on both
   backends (3.2 item 3).
9. Decided 2026-12-13: `sil web` must not stall on a state call (2.2). No capped stall. Built as an op
   thread in #154 instead of the async path.
