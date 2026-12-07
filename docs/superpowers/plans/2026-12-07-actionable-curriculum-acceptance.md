# Integrated acceptance cases

Run against a disposable world with temporary state, config and home directories. Disable automatic worker kicks except when testing wake-up. Never point the fixture at the installed console or a real model. These are expected results, not completed checks.

| Case | Action | Expected observable result |
| --- | --- | --- |
| Busy worker | Pause a worker while it owns the mutation lock. Submit Refine for the version shown in Artifacts. Reload before releasing the worker. | The same request ID is queued before the worker resumes. On completion Review contains one staged proposal; the installed artifact has not changed. |
| Changed artifact | Submit Retire, replace the target version in the fixture, then release the worker. | The request is stale. No retirement proposal for the replacement. |
| Interrupted acknowledgement | Stop the fixture executor after staging, before recording completion. Restart. | One staged commit bearing the request identity, one completed request, no merge. |
| Independent lists | Populate each inventory list with more than five eligible rows and one ineligible row. Filter one list and change pages in the other. | Five rows maximum per list. Totals count eligible, filtered rows. Paging one list preserves the other's page and filter. |
| Unknown against observed zero | Compare a legacy card with missing recurrence against an observed session with no hits. | The first shows unavailable; the second shows observed zero. Neither implies confirmed delivery. |
| Duplicate evidence | Include two reflection records for one recurring session and a reflected no-hit session. Query the public inventory operation and open Artifacts. | One recurring session, denominator two for that window. Proposal and its explanation use the same distinct-session count. |
| Revision timing | Deliver the old revision before a midday change; finish reflecting that session after the change. | The observation can enter the later reflection window, but is not a delivery of the new revision. |
| Split review | In a disposable world, generate a split with overlapping and unassigned examples. Review the pending change, then reject it. Repeat with a valid split and accept the reviewed version. | Preview distinguishes retrospective coverage from live results. Reject leaves parent and history unchanged. Accept publishes all children or none. A session hitting two children counts once in the combined outcome. |

Retain the decoded op response and rendered values, the Bun version and process exit codes. Record any case that could not run separately from a failed assertion. Browser rendering with mocked operations proves presentation only, not worker or ingestion behavior.
