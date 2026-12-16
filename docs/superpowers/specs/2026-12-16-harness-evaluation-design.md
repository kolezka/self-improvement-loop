# Harness evaluation: omitted effective tests (P5)

## Goal and boundaries

Determine whether requiring a passing test before handoff improves delivered behavior beyond the same reminder. SIL qualifies incidents and produces advice for review. Software Factory owns execution and enforcement. Keep existing QA and final QA on the final revision. No blocking hooks, new model path, universal adapter, automatic acceptance or live trials here.

## Approaches

A is today's workflow. B adds a reminder naming the existing test and handoff. C adds to B a required pass for that test on the current SHA. Compare all three, because A vs C cannot separate prompting from enforcement. Repairing a weak test changes the treatment: propose a regression case separately, not a fourth arm. Start with one local evaluator, not an orchestration service.

## Evidence and experiment

A human pins the bad and good revisions, test identity, intended failure, source evidence, hidden variant, correct control and evaluation criteria in a separately reviewed manifest before collection. Require the existing test to fail for the intended reason and pass on the fix. Omission needs an explicit skip or complete execution log tied to the same test and bad SHA. Missing or partial logs are unknown. Never infer omission from a later fix.

Freeze the model, tools, per-trial limits, cost metric and evaluator. An independent author owns hidden cases. Executors must not see the manifest, expected answers or hidden results. An independent evaluator blind to the arm checks final behavior on the delivered SHA. The operator must approve limits before even the optional nine-run instrument check (one incident, three scenarios, three arms, first repetition). Reuse those rows only under unchanged protocol and no leakage. The full matrix has three distinct incidents, historical/hidden/control scenarios, A/B/C, three repetitions, 81 rows. Retain all attempts. No trial runner is part of SIL.

## Decision

Only correct deliveries count. A must deliver the original defect at least twice on historical and have at most one hidden success for an incident to be informative. Require at least two informative bad revisions. Each paired win below must itself span at least two distinct informative bad revisions. A ceiling case cannot show a gain but still reveals regressions.

Require all nine A controls to pass. Each candidate must pass all nine controls, C without false blocks. Losing two successes to A in any defect scenario disqualifies that candidate. When both candidates pass controls, a B lead of at least two in one defect cell and a C lead of at least two in another veto a recommendation.

A paired win requires a gain of at least two successes in both historical and hidden on the same incidents. C must beat A and B together. B must beat A and either beat C on those incidents, face a C that failed controls, or tie C at lower cost. A tie requires every absolute B/C defect-cell gap to be at most one and equal totals across those cells. Lower cost means strictly less on at least one of tokens, elapsed milliseconds and sessions, no more on the others.

Keep A only if neither intervention improves any defect cell and neither reduces escaped defects by two or more in any defect cell. Escapes are delivered wrong or original-defect outcomes. A blinded finding on a blocked head is report-only, not proof of prevention. Interruptions, measured budget overruns or unresolved comparisons mean inconclusive. Malformed or incomplete matrices are input errors.

This screen does not establish statistical significance. Another model family reviews the full record, then a human decides. No result authorizes deployment.
