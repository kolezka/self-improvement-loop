# Actionable Curriculum Implementation Plan

> For agentic workers: use subagent-driven development. Test each public behavior against the unchanged baseline before implementing it.

**Goal:** Accept user requests while the worker runs and replace passive escalations with evaluated proposals for human review.

**Architecture:** Persist operator intent independently of the worker mutation lock. The executor applies a version-bound request under that lock. Keep observed recurrence, confirmed exposure, and retrospective proposal checks separate.

**Tech stack:** Bun, TypeScript, Svelte 5, existing ops and OpenClaw adapters.

**Spec:** Approved consultation synthesis, 2026-12-07. Scope and checks below.

## Global constraints

No auto-accept. No writes to live worlds in tests. Use the existing worker/drafter and review digest. Never interpret absent telemetry as zero. No commit, deployment or push in this phase.

## Review focus

Crash after staging but before acknowledgement; stale or cross-world target; repeated evidence from one session; idle queue after the last drain; UI filters on a later page.

## 1. Operator queue

- [ ] In `packages/ops/src/handlers/review.ts` and `packages/ops/src/handlers/artifacts.ts`, route interactive refine/retire requests through durable submission. Persist world, request ID, instruction and expected revision before acknowledging. Keep old synchronous consumer contracts explicit, not a silent response shape change.
- [ ] In `packages/worker/src/index.ts` service a bounded batch between background units. Preserve lock protection at mutation; never reacquire the same lock. Reconcile stage/retire effects by request ID on restart. Do not retire a changed version. Provide status and pending cancellation, without requiring the console to stay open.
- [ ] Public-boundary tests: hold real lock, submit, observe queued before releasing; assert correct result after restart; stale, malformed state, duplicate and cancellation controls; check fairness and last-drain wakeup.

## 2. Evidence in OpenClaw

- [ ] Trace a positive-control OpenClaw fixture from ingestion through `packages/feedback/src/index.ts`, `packages/feedback/src/rates.ts`, ops and presentation. Retain actual and expected results for Recurred, all three rate windows and Proposal separately. Repair the verified failing boundary rather than synthesizing missing data in the UI.
- [ ] Report hits/distinct reflected sessions separately from revision-specific confirmed delivery. Exercise a mid-day revision, duplicate hit, no-hit observed session, missing exposure and unavailable data. Do not label delivery as use or claim causality.

## 3. Console

- [ ] In `apps/web/src/panes/Artifacts.svelte` and `apps/web/src/lib/artifact-columns.ts`, show active promoted rows only; paginate each list independently at 5 after filtering. Compact activity and feedback columns, expose exact metrics in details. Missing recurrence is unavailable, not 0. Test filtered totals, independent page navigation, reset/clamp and empty views.
- [ ] In `apps/web/src/panes/Loop.svelte` and `apps/web/src/panes/Review.svelte`, distinguish decisions, in-progress work and collapsed unchanged details. Link to actual staged proposals; show queued, cancelled, stale, failed and completed results accurately. Test on a narrow viewport and a long list.

## 4. Actionable proposals and split evaluation

- [ ] Extend the escalation path in `packages/curriculum/src/run.ts`: automatically stage bounded, deduplicated candidate improvements, including splits. Use existing lint, integrity and judge gates. Fail visibly when drafting fails, without changing the live artifact.
- [ ] Compare parent and candidate on the same frozen examples, report overlap and misses, check delivery limits. Show exactly what acceptance replaces. Bind a split to one reviewed state and publish all children or none. Preserve the parent's history; aggregate distinct recurring sessions across children, not a sum of child rates.
- [ ] Test staging, rejection, stale acceptance, successful atomic acceptance and duplicate generation. A staged split must not reset the live baseline.

## Integration gates

- [ ] Combine independently reviewed slices in this isolated worktree. Run focused RED/GREEN tests first; then pinned Bun install, lockfile drift check, lint:dashes, typecheck, check:web, build and full tests once. Verify visible outcomes in an isolated console with fake model and fixture OpenClaw sessions. Record live deployment verification separately; do not deploy.
