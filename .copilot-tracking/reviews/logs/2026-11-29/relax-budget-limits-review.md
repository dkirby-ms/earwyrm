<!-- markdownlint-disable-file -->
# Review: Relax budget limits

## Executive Summary

* Assessment: The production policy matches the confirmed PoC direction; one newly added UI regression is unreachable.
* Why this matters: Verify jingle creation is no longer gated by monetary policy while durable jobs, history and operational safeguards remain intact.
* Review execution: Complete
* Assessed outcome: Defects found
* Review depth: standard
* Validation coverage: Implementation reports 477 API and 30 UI passes, one PostgreSQL skip, successful typecheck/build/Bicep and deployment fixtures.
* Confidence and limitations: No live deployment or paid-provider verification; dedicated PostgreSQL integration unavailable.

The assessment is advisory until Parent Decision Record records final decisions.

## What You May Not Know

Historical unknown usage is no longer a global creation gate; job-specific uncertainty still protects duplicate submissions. Optional prices do not constitute provider billing evidence.

## Findings and Proposed Routes

<!-- rpi:review id=RV-001 -->
### RV-001 [Medium]: The unpriced-generation UI regression is unreachable

The new test is nested inside the mock fetch handler after an unconditional
`return Response.json(...)`. Vitest never registers or executes it. The reported
30 UI passes therefore do not cover this advertised new regression.

* Related scope: P03-T01, P04-T02; FR-002, FR-003, NFR-001, NFR-002.
* Expected behavior: A runnable UI regression verifies null-priced generation, historical unknown usage, protected audio and active-submission exclusion.
* Observed behavior and evidence: `apps/web/src/App.test.tsx`, `installMocks`, diagnostic-route return followed by the nested `it('allows unpriced generation despite historical unknown usage but blocks an active submission', ...)`.
* Impact: Future estimate-gated or duplicate-submit regressions could pass the UI suite; the changes record overstates this specific automated coverage. Backend and synthetic browser evidence still support the production policy.
* Resolution condition: This test is registered in the ordinary suite, executes successfully, and targeted selection reports a real pass rather than zero selected tests. Reconcile implementation validation evidence afterward.
* Proposed destination: `rpi-implement`.
* Smallest useful next action: Move the existing test out of the mock handler into the workspace suite, then validate and record its actual result.

## Parent Decision Record

### Current Disposition

* Based on events: RD-001 through RD-009
* Review execution: Complete
* Final outcome: Conformant, after the accepted localized P05 correction.
* Finding decisions and next actions: RV-001 accepted and resolved; genuine targeted pass and 31 full UI passes.
* Decisions still needed: None.

### Decision History

| Event | Subject | Decision source | Status or value | Proposed destination | Final destination | Owner | More information needed | Smallest next action | Rationale |
|-------|---------|-----------------|-----------------|----------------------|-------------------|-------|-------------------------|----------------------|-----------|
| RD-001 | participation | user | user-owned | none | none | User | None | Compare evidence | Manual RPI; user explicitly requested acceptance review and refinement. |
| RD-002 | execution | agent | Complete | none | none | Reviewer | None | Walk through RV-001 | All material requirements, six markers, critique and supplied validation assessed once. |
| RD-003 | RV-001 | user | accepted | rpi-implement | rpi-implement | Implementer | None | Move existing regression into the suite and validate | User selected suggested fix, explicitly authorizing correction after read-only review. |
| RD-004 | walkthrough | user | completed | none | none | User | None | Close review | RV-001 decided; no remaining finding decisions. |
| RD-005 | outcome | agent | Defects found | none | none | Reviewer | Correction result | Follow accepted route | Unreachable regression remains until corrective validation passes. |
| RD-006 | continuation | user | approved focused correction | rpi-implement | rpi-implement | Implementer | None | Add bounded P05 follow-up and execute | Same-session localized fix; no new full review required. |
| RD-007 | RV-001 resolution | agent | resolved | rpi-implement | rpi-implement | Implementer | None | None | P05 relocated the test; first run exposed its wrong empty-description assumption, corrected without production changes. Targeted one pass/full UI 31 passes/web typecheck passed. |
| RD-008 | outcome | agent | Conformant | none | none | RPI coordinator | None | None | All original material contracts retain verified evidence; sole finding resolved by targeted follow-up validation. Evidence body preserves the original assessment. |
| RD-009 | continuation | agent | completed | none | none | RPI coordinator | None | Optional dedicated PostgreSQL validation | No required findings remain. Localized finding-target test change validated without repeating the full review; user may request another review. |

## Validation Evidence

| Command or evidence | Scope | Status | Summary |
|---------------------|-------|--------|---------|
| Combined API selector in changes record | Storage, budget, web, creative, platform, deployment | Passed | 477 passed, one dedicated PostgreSQL integration skipped. |
| `npm run test:web -- src/App.test.tsx` | UI | Passed with coverage defect | 30 registered tests passed; the new unpriced-generation test is unreachable (RV-001). |
| `npm run typecheck`; `npm run build` | Workspaces and root | Passed | Nullable contracts compile and production bundle builds. |
| `az bicep build --file infra/main.bicep` | Infrastructure | Passed | Local compiler accepted optional properties and safe accesses. |
| Deployment settings fixture selector | Actual workflow bash/jq block | Passed | Four fixtures; retired caps removed, optional prices normalized, missing model rejected. |
| Synthetic browser inspection | Desktop creator/mobile Usage | Passed | Unpriced action enabled, no allowance/dialog controls or overflow; later optional mobile-creator check unavailable after context closed. |
| Dedicated PostgreSQL integration | Real isolated schema | Unavailable | No `EARWYRM_TEST_DATABASE_URL`; migration/import success is not established on real PostgreSQL. |
| Paid providers/live deployment | Azure | Not run | Outside implementation authorization. |

No validation was executed during this read-only review.

## Risks, Blockers, and Residual Work

* Blockers: None for local review.
* Remaining active work: RV-001 route decision and any subsequently authorized correction.
* Residual work: Approved dedicated PostgreSQL integration remains a deployment-validation opportunity, not a demonstrated defect.

## Review Record

### Scope and Evidence

* Task ID: `relax-budget-limits`
* Review date: 2026-11-29
* Review scope: Full task P01-P04.
* Assessed boundary: FR-001-FR-007, NFR-001-NFR-003, all six tasks, PC-001 disposition, changed production/tests/docs/config and supplied validation.
* Review depth and provenance: standard; default initial pass.
* Candidate identity: Current uncommitted implementation after final validation.
* Review execution: Complete
* Helper use: None; direct comparison.
* Plan: `.copilot-tracking/plans/2026-11-29/relax-budget-limits-plan.md`
* Plan critique: `.copilot-tracking/reviews/plans/2026-11-29/relax-budget-limits-plan-critique.md`
* Changes: `.copilot-tracking/changes/2026-11-29/relax-budget-limits-changes.md`
* Research: `.copilot-tracking/research/2026-11-29/relax-budget-limits-research.md`

### Opening Review State

* Interpreted review goal: Compare complete implementation with uncapped PoC policy, honest optional accounting and preserved operational/job safeguards.
* Evidence readiness: Plan markers, changes, validation and task identity are reconciled.
* Acceptance basis: Confirmed user decisions, plan-local FR/NFR requirements and corrected PC-001 reporting contract.
* First comparison boundary: Changed storage, runtime, UI, CLI, infrastructure, tests and directly related documentation; no live systems.
* Active read-only boundaries: Only this review record and parent orchestration state may change; no source, tests or prior evidence edits.
* Authority: Main agent compares evidence and owns findings; user owns actionable route decisions.
* Initial blockers: None.

### Acceptance and Change Coverage

| Requirement or scope | Implementation and validation evidence | Assessment | Finding or rationale |
|----------------------|----------------------------------------|------------|----------------------|
| P01-T01; FR-001, FR-005 | `web_storage.ts`: `reserve_paid_run`, `reserve_lyric_action`, `claim_score_compose`, `balance`, `speech_usage`, `text_budget_totals`; budget/storage suites | Met | No shared/user/cap reads remain in admission; original estimates stay distinct from actuals. |
| P01-T01; NFR-003 | `_create_usage_schema`, `_initialize`, `transaction`; `upgrade_postgres_store`, `validate_postgres_store`; nullable migration fixture | Met locally; PostgreSQL unavailable | SQLite rebuild copies columns, dependent events/indexes and foreign keys inside a transaction. PostgreSQL drops NOT NULL and validates nullable metadata; live backend not exercised. |
| P02-T01; FR-002 | `lyric_budget`, `lyric_allowance`, `parse_speech_evidence`, `cost_for`, `jingle_readiness`, `jingle_quote`; unpriced jingle parameterized case | Met production/backend | Valid provider identity remains mandatory; absent/invalid prices produce explicit null estimates without monetary rejection. |
| P02-T01; FR-003 | `claim_score_compose` owner/job/hash checks and reconciled retry; render/jingle active guards; existing uncertain/replay tests | Met | Committed replay and same-job uncertainty remain; unrelated attempts no longer create a global Speech lock. |
| P02-T01; NFR-002 | `lyric_allowance.consume`, unchanged content/input quotas; renderer duration/runtime checks; auth/ownership/active tests | Met | Monetary proof threshold removed without removing operational bounds, consent or output ownership. |
| P02-T02; FR-006 | `cli.main`, `speech_settings`, CLI mock regression in `platform.test.ts` | Met | Azure explicit, credentials/resource checked, legacy cap visibly ignored. |
| P03-T01; FR-004 | `App.refreshHistory`, `generate`, `loadAdmin`, `loadUsage`, JSX controls; usage and reporting-error UI cases | Met production | Workspace no longer requests budget data; readiness independent of estimates; allowance/settlement UI removed. |
| P03-T01; FR-002, FR-005 | `usageSummary`, `estimatedCost`, explicit jingle marker and attempt actual recording; mixed-history backend/usage UI assertions | Met production | Null complete total is not formatted as money; known subtotal/count and recorded actuals stay separate. |
| P03-T01/P04-T02; NFR-001, NFR-002 | New test in `App.test.tsx` after diagnostic mock return | Gap | RV-001: intended UI null-pricing/history/duplicate-submit regression never runs. |
| P04-T01; FR-007 | `paid-ai-types.bicep`, `service.bicep`, workflow jq and four fixtures | Met | Optional prices/caps, no limit injection, operational model validation retained; deployment targets/triggers unchanged. |
| P04-T01; documentation | `.env.example`, README/submission, web guide, service contracts, rendering and Azure runbook | Met | Optional estimates, provider charges/quotas, retired limits/CLI flag, non-blocking unknowns and nullable upgrades documented. |
| P04-T02; validation ownership | Existing nine selected API suites and UI suite; no removed test files/new dependencies | Met except RV-001 | Obsolete monetary assertions replaced, backend settlement/ownership/replay tests retained. |
| Implementation-time UI test clarification | Changes and P04-T02 Details | Justified | Removed UI-only dialogs/settlement forms no longer need interaction cases; retained backend APIs remain covered. |
| Confirmed user decisions and non-goals | Production diff, state and changes | Met | No live calls, deployment, data reset, commit/push or relaxed auth/content safeguards. |
| Business alignment | Plan Sources; changes Business Alignment | Not applicable | No BRD/PRD/ADR supplied or cited. |

### Critique and Follow-Up Assessment

* PC-001: Corrected aggregate contract implemented by `balance` and nullable sums; mixed known/unknown/settled backend and usage assertions support the disposition.
* Material revisions: Nullable jingle identity is explicit without changing the SQL `runs.mode` enum; this preserves the same approved behavior.
* Dependent-work pauses: No unapproved material direction change; implementation started only after explicit authorization.
* Justification: UI-only test retirement fits the expressly removed flows, but RV-001 prevents claiming the added regression passed.
* Follow-up: Dedicated PostgreSQL integration remains a distinct operator-owned validation action with an approved isolated endpoint; no known defect or mandatory shared-system mutation is inferred.

### Reviewer Self-Check

* [x] Every material requirement, marker, update, critique, validation result and follow-up has an assessment or explicit limitation.
* [x] RV-001 is verified in current source, severity-graded and has a checkable resolution condition and one proposed route.
* [x] Execution and assessed outcome remain separate from pending user route/outcome decisions.
* [x] Missing PostgreSQL/live evidence is not represented as a demonstrated failure.
* [x] Standard review omitted cosmetic/low-impact suggestions and stayed inside the approved boundary.
* [x] Only this review record and parent state were written; no validation execution, source or prior evidence mutation occurred.
* Checked boundary: All six tasks, FR-001-FR-007, NFR-001-NFR-003, PC-001, changed code/tests/docs/config and supplied validation.
* Limited evidence: Real PostgreSQL migration/import, live providers/deployment and the unreachable UI regression.
