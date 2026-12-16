# Harness Evaluation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Qualify omission evidence and evaluate external P5 trials locally.

**Architecture:** Keep the typed evaluator in a separate curriculum export. CLI reads explicit files, prints JSON and never starts a trial. External reviewers own the frozen evidence and execution.

**Tech Stack:** Bun 1.4.2, TypeScript, Zod, Commander.

**Spec:** [P5](../specs/2026-12-16-harness-evaluation-design.md)

## Global Constraints

- Three arms, three scenarios, three repetitions over three incidents. Smoke is nine rows, never a recommendation.
- No model calls, shared writes, promotion, runner or real case data in tests. No commits or live trials without permission.

## Review Focus

- An incomplete log or wrong test identity must not prove omission.
- A stale PASS must not support C. An interrupted attempt is not a fix.
- Ceiling cells cannot support A but still detect regressions.
- Duplicate or missing trials cannot stand in for a complete matrix.
- A different frozen input or damaged JSON must fail before scoring.

---

### Task 1: Qualify evidence through the CLI

**Files:** `packages/curriculum/{package.json,src/harness.ts}`, `apps/cli/src/{main.ts,commands/harness.ts}`, `apps/cli/test/harness.test.ts`, `packages/curriculum/test/harness-fixture.ts`.

**Interfaces:** `qualifyHarness(raw: string)` returns a parsed manifest, its SHA-256 digest and one diagnosis per incident. `cmdHarnessQualify(path: string): number` reads a file and prints the digest and advice.

- [x] Write the CLI tests including `expect(diagnoses.map(d => d.kind)).toEqual(["required-verifier", "regression-case", "unknown"])`. Check mismatched identities, missing input and malformed evidence.
- [x] Run `bun test apps/cli/test/harness.test.ts`. Expect a missing command failure.
- [x] Implement strict manifest validation, SHA-specific omission evidence and the read-only CLI command.
- [x] Repeat the test. Expect exit 0.

### Task 2: Score blinded final outcomes

**Files:** `packages/curriculum/{src/harness-score.ts,test/harness-score.test.ts}`, `apps/cli/src/{main.ts,commands/harness.ts}`, `apps/cli/test/harness.test.ts`, `docs/OPERATIONS.md`.

**Interfaces:** `scoreHarness(raw: string, results: unknown, digest: string, smoke?: string)` consumes Task 1 and external rows, returning a decision, reasons, counts and cost totals. `cmdHarnessScore(path: string, results: string, opts: {digest: string; smoke?: string}): number`.

- [x] Add end-to-end assertions for `expect(report.decision).toBe("C")`, smoke, mismatched digest, duplicate and incomplete matrix. Cover A, B, ties, control failures, ceiling, paired gains, regression veto and blocked or interrupted attempts in table tests.
- [x] Run `bun test apps/cli/test/harness.test.ts` before wiring score. Expect a missing subcommand failure.
- [x] Validate protocol, matrix identity and SHA evidence. Apply the P5 thresholds and report per-arm costs. Document trust boundaries and file formats.
- [ ] Run `bun test apps/cli/test/harness.test.ts packages/curriculum/test/harness-score.test.ts`. Expect exit 0. Check lockfile, lint, typecheck, web, build, suite and compiled command.

After independent review, collect human-approved evidence and budget separately. Real trials and adoption remain outside this offline implementation.
