<!-- markdownlint-disable-file -->
# RPI Changes: Lyric reliability

## Metadata

* Task ID: lyric-reliability
* Related plan: [.copilot-tracking/plans/2026-11-28/lyric-reliability-plan.md](../../plans/2026-11-28/lyric-reliability-plan.md)
* Implementation date: 2026-11-28

## Execution Status

Complete; full plan scope. Completed: `P01`, `P01-T01`, `P01-T02`, `P01-T03`. Remaining active-plan markers: none.

## Execution Summary

Bounded conservative recovery, calibrated factual checks and non-blaming exhaustion implemented and validated. Standard initial critique passed; no blockers. No deployed-model success-rate claim.

## Completed Work

### Grounded recovery without increased call limits

* Related task: `P01-T01`
* Files: [apps/api/src/lyric_service.ts](../../../apps/api/src/lyric_service.ts), [apps/api/src/lyric_cloud.ts](../../../apps/api/src/lyric_cloud.ts), [apps/api/tests/creative-lyrics.test.ts](../../../apps/api/tests/creative-lyrics.test.ts)
* Behavior: a grounding-triggered fourth browser attempt uses locally validated invitation wording when feasible; independent assessment and both safety verdicts remain required. Prompts distinguish factual promises from ordinary creative language and give claim-free retry direction.
* Validation: 15 representative recovery cases (three brands, five CTAs including a one-syllable CTA) plus grounding, language, risk, moderation, protected material, unavailable evidence and refusal cases. Long-brand infeasibility and transport-failure boundaries passed. 149 lyric tests passed.

### Non-blaming browser service failures and completed recovery renders

* Related task: `P01-T02`
* Files: [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts), [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts)
* Behavior: exhaustion returns HTTP 503 and retry guidance without a raw checklist or instructions to revise the description. Existing fixed-input HTTP 422 explanations and detailed diagnostics remain. Integration case verifies conservative recovery proceeds to composition, speech and persisted history with exact closing wording.
* Validation: browser tests passed, including original diagnostics/accounting scenarios and new recovered render scenario.

### Documented and type-safe runtime contract

* Related task: `P01-T03`
* Files: [docs/service-contracts.md](../../../docs/service-contracts.md)
* Behavior: documents factual/creative distinction, bounded recovery and unchanged evidence/budget limits.
* Validation: browser, platform and budget suites passed (137 tests); lyric suite passed (149 tests). API typecheck and production build passed.
* Telemetry: reused existing reason/outcome emitters and existing server/client spans; no new PII, event fields or metric names. Consulted telemetry-foundations Log and Trace Vocabulary. No new emitter to validate.

## Implementation-Time Plan Updates

None.

## Business Alignment

* None

## Validation Record

| Check | Scope | Status | Evidence or reason |
|-------|-------|--------|--------------------|
| Targeted tests | lyric, browser, platform, budget | Passed after fixture corrections | Initial combined run: browser/platform/budget all passed (137 tests). Final lyric run: 149 passed. Total final evidence: 286 passed |
| Boundary fixture checks | long brand and one-syllable CTA | Passed | Initial repeated-name fixture had overlapping matches; a later claim fixture exceeded 20 dictionary syllables. Corrected both fixtures and reran affected suite; no production fix needed |
| API typecheck | API source and tests | Passed | `npm run typecheck --workspace @earwyrm/api` |
| API build | production API | Passed | `npm run build --workspace @earwyrm/api` |

No live paid calls.

## Pre-Review Reconciliation

Plan markers and task context current; completed entries and validation reconciled. No business-source divergence, blockers, remaining work or selected follow-ups. Ready for initial acceptance and refinement reviews.

## Blockers

* None

## Remaining Work

* None

## Follow-Up Items

* None

## Return-to-Caller State

Implementation Complete, full-plan scope; all markers checked. Validation covers deterministic recovery, independent retained gates, browser render/persistence, platform, budget, typecheck and build. No plan design updates or business alignment entries. Parent continues to initial Review.
