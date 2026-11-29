<!-- markdownlint-disable-file -->
# RPI Plan: Relax budget limits

## Task Metadata

* Task ID: `relax-budget-limits`
* Task slug: `relax-budget-limits`
* Plan date: 2026-11-29
* Plan path: `.copilot-tracking/plans/2026-11-29/relax-budget-limits-plan.md`

## Executive Summary

Replace hard budget enforcement with optional informational estimates and recorded actuals. Apply the policy to web jingle, chat/lyrics, score, Speech and standalone CLI generation, preserving authentication, bounded provider calls, persistent job recovery and output history.

Planning and the standard critique are complete. The critique identified one reporting-contract gap, resolved in this plan. The user explicitly authorized implementation, which now covers non-blocking accounting, generation paths, simplified controls, and compatible deployment/persistence behavior. No live configuration or provider calls changed; final local validation is recorded in the changes document.

Acceptance review found RV-001: the new unpriced-generation UI regression was unreachable inside a mock handler. The user explicitly authorized the localized P05 correction, now complete: one targeted and 31 full UI tests passed. No new research, product behavior, dependencies or repeat critique/review was needed.

### What You May Not Know

The score ledger also prevents duplicate provider submissions. Historical unknown Speech outcomes currently block unrelated work, and the user chose to remove that global block while preserving job-specific safeguards. Provider quotas and charges still apply.

## Phase Checklist

### Before

```mermaid
flowchart LR
    accTitle: Before: budget policy controls generation
    accDescr: The web composer and CLI depend on monetary gates before provider work, while UI controls administer allowances.
    subgraph callers["<code>apps/web/src and apps/api/src/cli.ts</code>"]
        ui["<b>Composer and usage UI</b><br/>changed - P03"]
        controls["<b>Budget management controls</b><br/>removed - P03"]
        cli["<b>Standalone CLI</b><br/>changed - P02"]
    end
    subgraph runtime["<code>apps/api/src</code>"]
        generation["<b>Generation services</b><br/>changed - P01, P02"]
        gates["<b>Monetary and global history gates</b><br/>removed - P01, P02"]
        records["<b>Usage and job records</b><br/>changed - P01, P02"]
    end
    subgraph config["<code>infra and .github/workflows</code>"]
        settings["<b>Provider settings</b><br/>changed - P04"]
    end
    provider["Provider APIs"]
    ui -->|requests| generation
    ui -->|opens| controls
    controls -->|edits| gates
    cli -->|calls| generation
    generation -->|checks| gates
    generation -->|claims and records| records
    generation -->|reads| settings
    generation -->|calls| provider
    classDef changed stroke-width:3px
    classDef removed stroke-dasharray: 2 3,stroke-width:2px
    class ui,cli,generation,records,settings changed
    class controls,gates removed
```

### After

```mermaid
flowchart LR
    accTitle: After: generation does not depend on budgets
    accDescr: The composer and CLI request bounded provider work while optional cost data stays separate from readiness and job recovery.
    subgraph callers["<code>apps/web/src and apps/api/src/cli.ts</code>"]
        ui["<b>Composer and usage UI</b><br/>Shows optional estimates<br/>changed - P03"]
        cli["<b>Standalone CLI</b><br/>No monetary opt-in gate<br/>changed - P02"]
    end
    subgraph runtime["<code>apps/api/src</code>"]
        generation["<b>Generation services</b><br/>Validates service readiness<br/>changed - P01, P02"]
        records["<b>Usage and job records</b><br/>Preserves recovery and history<br/>changed - P01, P02"]
    end
    subgraph config["<code>infra and .github/workflows</code>"]
        settings["<b>Provider settings</b><br/>Makes costs optional<br/>changed - P04"]
    end
    tests["<b>UI policy regression</b><br/>Registered and executable<br/>changed - P05"]
    provider["Provider APIs"]
    ui -->|requests| generation
    cli -->|calls| generation
    generation -->|claims and records| records
    generation -->|reads| settings
    generation -->|calls| provider
    tests -->|verifies| ui
    classDef changed stroke-width:3px
    class ui,cli,generation,records,settings,tests changed
```

Key: arrows point from the acting part to what it uses; thick border means changed; dotted border means removed in Before; tags name the responsible phases.

The composer and CLI request generation without monetary gates (P02, P03). Generation records recoverable jobs and optional usage (P01, P02), reads provider settings with optional cost fields (P04), and calls the same bounded providers.

<!-- rpi:phase id=P01 -->
### [x] P01: Separate monetary reporting from durable job safety

Goals:
* Budget balances never constrain valid attempt claims, while job identity and history remain recoverable.

Dependencies:
* None

Changes in the map: usage and job records, generation services, and removal of monetary/global history gates.

<!-- rpi:task id=P01-T01 -->
#### [x] P01-T01: Make attempt accounting non-enforcing and preserve recovery

Goals:
* Lyric, score and Speech records admit work independently of dollar balances and unrelated historical attempts.

Requirements:
* `FR-001`, `FR-002`, `FR-003`, `FR-005`, `NFR-001`, `NFR-003`; research C2, C3, C5, C6 and D2-D3.
* Zero, exhausted and stale stored limits cannot reject initial or reconciled retry claims. Keep score owner/job/request-hash uniqueness, committed-result replay, active-job exclusion and same-job unknown-outcome checks.
* Make new estimated amounts nullable where unknown; preserve valid historical numeric amounts exactly. Unknown is not zero, Infinity, an arbitrary sentinel string or a billed amount.
* Remove reads of shared/user balance totals from generation claims. Historical reporting corruption must not veto unrelated generation; required job/storage persistence failures still surface.
* Retained summary APIs expose `budget_enforced: false`, `limit_usd: null`, `remaining_usd: null`, `estimated_usage_usd: string | null`, `known_estimated_usage_usd: string` and `unknown_estimate_count: number`. The full estimated total is null if any relevant estimate is unknown; the known subtotal is explicitly partial. Recorded actual subtotals remain separate and use only evidence-backed actuals.
* Deprecated `charged_usd` is an alias for the nullable estimated total, not a combination of estimates and actuals or billed spend. Keep old history values intact; do not read legacy limit overrides when reporting current policy.

Details:
* Existing `claim_score_compose` combines spend checks with idempotent job transitions; remove only monetary dependence, not claim/replay semantics. Existing `check_speech_budget` scans every attempt and imposes global reconciliation lockout; unrelated finished/unknown attempts no longer gate new jobs.
* Keep legacy tables/history and authenticated actual-cost recording for compatibility. Stop creating monetary allowance dependencies; informational lyric records may still use the existing table.
* Support nullable estimate columns in existing schema using repository-owned SQLite initialization and explicit PostgreSQL upgrade paths. Preserve columns, row IDs, immutable events, indexes and foreign keys; no reset or dropped history. Use transactional migration if SQLite table rebuilding is necessary. Keep schema/import validation consistent.
* Existing actual allocation divides by the estimated total. When prices are unknown or denominator is zero, retain the verified actual at attempt level and leave per-output allocations unavailable with explicit basis; do not fabricate allocations.
* Define estimated subtotals from the recorded original estimates, independent of actual settlement. Do not double-count recorded full-jingle AI actuals with lyric actuals. Mixed known, unknown and reconciled history must return valid summaries and retain known actual subtotals even while the estimated total is null.
* Revise relevant existing assertions in the budget, storage and score retry tests; test genuine job uniqueness separately from now-removed global budget locking.

References:
* [apps/api/src/web_storage.ts](../../../apps/api/src/web_storage.ts): Claims, totals, attempt history, reconciliation and schema creation.
* [apps/api/src/bootstrap_database.ts](../../../apps/api/src/bootstrap_database.ts): Explicit schema upgrade/import contracts.
* [apps/api/src/persistence.ts](../../../apps/api/src/persistence.ts): Connections, transactions and startup validation.
* [apps/api/tests/budget.test.ts](../../../apps/api/tests/budget.test.ts), [apps/api/tests/storage.test.ts](../../../apps/api/tests/storage.test.ts), [apps/api/tests/storage-admin.test.ts](../../../apps/api/tests/storage-admin.test.ts): Existing persistence tests.
* [.copilot-tracking/research/2026-11-29/relax-budget-limits-research.md](../../research/2026-11-29/relax-budget-limits-research.md): Accounting and recovery findings.

Dependencies:
* None

<!-- rpi:phase id=P02 -->
### [x] P02: Remove budget prerequisites across generation entry points

Goals:
* Valid web and CLI generation can proceed without monetary configuration or a cost estimate.

Dependencies:
* P01

Changes in the map: generation services, standalone CLI, usage and job records, and removal of monetary/global history gates.

<!-- rpi:task id=P02-T01 -->
#### [x] P02-T01: Decouple service readiness, workload bounds and optional estimates

Goals:
* Jingle, lyric/chat, score and Speech entry points share a non-blocking budget policy without losing operational checks.

Requirements:
* `FR-001`, `FR-002`, `FR-003`, `FR-005`, `NFR-001`, `NFR-002`; research C1, C3, C4, C7 and D2-D3.
* Remove per-action, per-run, cumulative and lifetime comparisons, including quote checks and comparing actual generated Speech estimate against the quote.
* Missing or invalid informational price values yield explicit estimate-unavailable information, not service-unavailable or invented zero estimates. Provider credentials, enablement and operational resource identity remain mandatory.
* Retain numeric workload ceilings in `lyric_allowance.consume`, bounded model output/retries, content screening, input bounds, in-process activity guards and storage quotas independently of cost settings.
* Contract: `GET /api/jingles` returns the following fields; readiness must not be inferred from `estimate`.

```ts
{
  generation_available: boolean;
  unavailable_reason: string | null; // Operational causes only.
  estimate: JingleEstimate | null;
  estimate_unavailable_reason: string | null;
  runs: RenderRun[];
}
```

* Explicit jingle identity must not depend on `jingle_estimate` being non-null. Existing historical evidence still identifies older jingle runs.

Details:
* Current `lyric_budget` couples call prices to caps/totals; separate immutable provider-call bounds from optional estimation using existing helpers, not a second budgeting engine or bypass flag.
* `paid_settings`, `render_selection` and `render_brief` currently couple provider readiness to rate evidence. Separate operational resource/provenance validation from optional rate estimation; do not disable identity or region checks because pricing is unknown.
* A new jingle can use `runs.mode = 'jingle'` and an explicit typed jingle context for rendering; preserve legacy Azure jingle detection. Do not use fake zero quotes to select jingle authorization, disclosure or history.
* Keep explicit paid confirmation on legacy web paths and request fingerprint/content binding, but do not require a dollar amount when estimation is unavailable. Align request schemas and estimate endpoint output with nullable estimates.
* Global pending-history indicators become information, not a busy lock. Unknown outcome protection remains for the same persisted score job or an actively executing attempt.
* Change brief diagnostic copy from budget approval to operational readiness without introducing new telemetry.

References:
* [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts): Readiness, quote, render and jingle pipeline.
* [apps/api/src/lyric_budget.ts](../../../apps/api/src/lyric_budget.ts): Workload and price coupling.
* [apps/api/src/jingle_prompt.ts](../../../apps/api/src/jingle_prompt.ts): Shared estimate type and description bounds.
* [apps/api/src/render.ts](../../../apps/api/src/render.ts): Speech evidence, cost helper and manifests.
* [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts), [apps/api/tests/creative-lyrics.test.ts](../../../apps/api/tests/creative-lyrics.test.ts): Existing generation regression ownership.

Dependencies:
* P01-T01

<!-- rpi:task id=P02-T02 -->
#### [x] P02-T02: Remove CLI dollar-limit gating

Goals:
* Explicit Azure CLI rendering no longer requires a budget ceiling.

Requirements:
* `FR-001`, `FR-002`, `FR-006`, `NFR-002`; research C10 and D4.
* `--azure` remains explicit; `--max-cost-usd` is no longer required or enforced. Accept a supplied legacy option with a clear deprecation notice stating it does not cap spend.
* Credentials and operational resource checks remain; absence of optional pricing must not block generation.
* Offline mode selection and output/error behavior remain unchanged.

Details:
* Retain the legacy option parser only for compatibility, without validating it as an active budget. The CLI should state that provider charges apply and there is no application spending cap.
* Reuse the optional Speech evidence representation from P02-T01; make pricing input optional without weakening authenticated resource selection.
* Extend the existing CLI test in the platform suite with mocked provider/render dependencies so no paid call occurs.

References:
* [apps/api/src/cli.ts](../../../apps/api/src/cli.ts): CLI entry point.
* [apps/api/tests/platform.test.ts](../../../apps/api/tests/platform.test.ts): Existing `render_main` tests.
* [apps/api/src/render.ts](../../../apps/api/src/render.ts): Shared provider/render behavior.

Dependencies:
* P02-T01

<!-- rpi:phase id=P03 -->
### [x] P03: Present creation readiness and informational usage without allowance administration

Goals:
* Users create jingles without budget forms, dollar-balance warnings or an estimate prerequisite.

Dependencies:
* P02

Changes in the map: composer and usage UI, and removal of budget management controls.

<!-- rpi:task id=P03-T01 -->
#### [x] P03-T01: Simplify composer and administrator usage presentation

Goals:
* Generation readiness and cost visibility are independent, with honest usage labels and recoverable error handling.

Requirements:
* `FR-002`, `FR-003`, `FR-004`, `FR-005`, `NFR-001`, `NFR-002`; research C8 and D2-D3.
* The primary button uses `generation_available`, description validity and actual busy/status guards; a null estimate never disables it.
* Remove lifetime allowance/remaining-balance copy, budget edit dialog and its handlers/state, user allowance controls and lyric settlement/correction/reopen forms from the UI. Retain simple historical usage and optional actual recording, not a budgeting workflow.
* Label estimates as estimates, actuals only when recorded, unknown costs as unavailable. Do not present combined reserved/charged amounts as billed spend or promise a maximum price.
* Use P01-T01's nullable full-estimate/known-subtotal/unknown-count contract. Never format a null summary as money or render a partial subtotal as a complete total; actual records and estimate completeness are independent.
* Keep `/api/budget` and administrator reporting/settlement routes as authenticated legacy compatibility interfaces, but generation and workspace loading must not depend on their success. Retire budget mutation (`PUT /api/admin/budgets`) explicitly with a non-success deprecation response; do not report that a removed limit was saved.

Details:
* `refreshHistory` currently joins `/api/jingles` and `/api/budget` with `Promise.all`; remove that budget dependency rather than broadly catching workspace failures.
* Keep warnings for failed/unknown outcomes. The client's existing `historyUncertain` protects an unavailable current submission/status, not an exhausted balance; do not blanket-delete it.
* Report missing optional usage data explicitly in its own area. Retain authentication, progress, audio links, live notifications, user access controls and ordinary history reload errors.
* Remove directly orphaned UI styles and types only; preserve unrelated layout and accessibility.
* Update matching existing UI tests for generation with absent estimates, no allowance controls, unrelated historical unknowns and retained active-submission/status safeguards.

References:
* [apps/web/src/App.tsx](../../../apps/web/src/App.tsx): Main composer, workspace loading and admin controls.
* [apps/web/src/types.ts](../../../apps/web/src/types.ts): API contract mirror.
* [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx): Existing interaction coverage.
* [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts): Legacy reporting and mutation endpoint retirement.

Dependencies:
* P02-T01

<!-- rpi:phase id=P04 -->
### [x] P04: Retire deployment budget requirements and prove behavior

Goals:
* The normal PoC deployment no longer requires budget caps, and focused validation demonstrates non-blocking behavior and preserved safeguards.

Dependencies:
* P01, P02, P03

Changes in the map: provider settings.

<!-- rpi:task id=P04-T01 -->
#### [x] P04-T01: Align deployment configuration and directly related documentation

Goals:
* Existing provider configuration remains deployable without dollar caps, with accurate documentation of the new policy.

Requirements:
* `FR-001`, `FR-002`, `FR-006`, `FR-007`, `NFR-003`; research C9-C10 and D2-D4.
* Runtime ignores existing environment/database dollar limits. Bicep provider settings and GitHub workflow validation no longer require or inject monetary caps/totals.
* Optional cost metadata remains accepted and usable when valid. Old supplied cap/total fields stay accepted as deprecated ignored fields so existing environment JSON does not break a sealed Bicep type.
* Normal deployment still enables/provisions existing AI/Speech features together. Do not change resource targets, model selection/capacity, credentials, service permissions, approval gates or trigger policy.
* Document optional estimates, no application spend caps, provider charges/quotas, removed CLI cap, non-blocking historical unknowns and any additive schema upgrade requirement.

Details:
* Keep deprecated cap/total properties optional in sealed input types; stop exporting them as runtime enforcement settings. Optional malformed informational prices produce explicit configuration diagnostics for reporting, not a failed generation/deployment gate.
* Update [.env.example](../../../.env.example), [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md), [docs/service-contracts.md](../../../docs/service-contracts.md), [docs/azure-deployment.md](../../../docs/azure-deployment.md), [docs/submission.md](../../../docs/submission.md) and affected CLI README examples. Do not rewrite unrelated sections.
* Use existing workflow validation and infrastructure compilation conventions. No deployment or remote setting mutation occurs as part of local implementation.

References:
* [infra/paid-ai-types.bicep](../../../infra/paid-ai-types.bicep), [infra/service.bicep](../../../infra/service.bicep): Provider inputs and runtime settings.
* [.github/workflows/deploy-web.yml](../../../.github/workflows/deploy-web.yml): Provider settings validation.
* [apps/api/tests/deployment.test.ts](../../../apps/api/tests/deployment.test.ts): Existing deployment test conventions.
* [README.md](../../../README.md): CLI guidance.

Dependencies:
* P02-T01, P02-T02, P03-T01

<!-- rpi:task id=P04-T02 -->
#### [x] P04-T02: Validate changed policy and preserved contracts

Goals:
* Regression evidence demonstrates creation without budget barriers and no loss of job safety or historical data.

Requirements:
* `FR-001` through `FR-007`, `NFR-001` through `NFR-003`.
* Cover zero/exhausted shared and user overrides, omitted/invalid retired budget settings, absent pricing, existing unknown Speech history, and estimate under-run/over-run without monetary rejection.
* Cover initial score claim and reconciled retry, same-job replay/unknown safeguards, active generation conflict, ownership, content validation and call ceilings.
* Existing data and new unknown-estimate records survive SQLite reopen and explicit PostgreSQL upgrade/import in the repository's isolated test schema.
* Include a mixed-history regression with one known estimate, one unknown estimate and one evidence-backed actual. Assert null full estimated total, labeled known subtotal, unknown count, separate actual subtotal, and successful unrelated generation.
* No paid provider calls, live shared database mutations or dependency additions.

Details:
* Test ownership: revise existing behavior cases in [apps/api/tests/budget.test.ts](../../../apps/api/tests/budget.test.ts), [apps/api/tests/storage.test.ts](../../../apps/api/tests/storage.test.ts), [apps/api/tests/storage-admin.test.ts](../../../apps/api/tests/storage-admin.test.ts), [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts), [apps/api/tests/creative-lyrics.test.ts](../../../apps/api/tests/creative-lyrics.test.ts), [apps/api/tests/platform.test.ts](../../../apps/api/tests/platform.test.ts), [apps/api/tests/deployment.test.ts](../../../apps/api/tests/deployment.test.ts) and [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx).
* Exact removals: No existing test files. Replace obsolete rejection assertions for monetary gates and global historical blocking; preserve unrelated ownership, replay, settlement and persistence coverage. UI-only tests for expressly removed allowance dialogs and lyric settlement forms are replaced by focused absence/usage regressions; backend settlement, correction and reopening tests remain.
* Maximum additions: Eight focused new `it`/`test` blocks across those existing files; use parameterized cases to cover the policy matrix. No new test framework or snapshot suites. Do not add tests for constants/accessors or generic language behavior.
* Canonical targets: Hand-authored runtime, UI, infrastructure, workflow and documentation files named above. Generated targets: None; do not commit build output or regenerate unrelated artifacts.
* Semantic coverage: Request admission without budget/price data, honest unavailable values and preserved duplicate protection. Regression coverage: Existing audio/content/ownership/settlement behavior and data compatibility.
* Run one combined API selector: `npm run test:api -- budget.test.ts storage.test.ts storage-admin.test.ts web_app.test.ts creative-lyrics.test.ts platform.test.ts deployment.test.ts`; web selector: `npm run test:web -- src/App.test.tsx`; then `npm run typecheck` and `npm run build` for cross-module/types/generated build compatibility.
* PostgreSQL test uses `EARWYRM_TEST_DATABASE_URL` and its existing isolated schema fixture. If absent, mark that backend validation unavailable and do not claim it passed; obtain an approved dedicated test endpoint before changing shared systems.
* Compile changed Bicep with the existing Azure CLI/Bicep tooling if present; do not install tools before a missing-tool failure. Validate changed jq configuration logic against old populated, absent and malformed monetary fields using fixture JSON, not real environment secrets.
* Validation evidence belongs to the implementation changes record, including commands, results, skips and exact policy assertions. Planning does not run production validation.

References:
* [package.json](../../../package.json), [apps/api/package.json](../../../apps/api/package.json), [apps/web/package.json](../../../apps/web/package.json): Existing runners.
* [apps/api/tests/storage-admin.test.ts](../../../apps/api/tests/storage-admin.test.ts): Real PostgreSQL test and isolated-schema fixture.
* [.copilot-tracking/research/2026-11-29/relax-budget-limits-research.md](../../research/2026-11-29/relax-budget-limits-research.md): C1-C10 and confirmed policy.

Dependencies:
* P01-T01, P02-T01, P02-T02, P03-T01, P04-T01

<!-- rpi:phase id=P05 -->
### [x] P05: Make the accepted UI policy regression executable

Goals:
* Automated UI validation actually exercises the unpriced-generation and active-submission policy.

Dependencies:
* P03, P04

Changes in the map: UI policy regression; no production connections change.

<!-- rpi:task id=P05-T01 -->
#### [x] P05-T01: Relocate and validate the existing unpriced-generation regression

Goals:
* The existing test runs in the normal suite and demonstrates the expected behavior without new product changes.

Requirements:
* Accepted `RV-001`; `FR-002`, `FR-003`, `NFR-001`, `NFR-002`.
* Relocate the existing regression from unreachable mock-handler code into the workspace suite.
* Preserve its null-price/history/protected-audio/active-submit assertions and existing tests. No new test blocks, source changes, dependencies, snapshots or generated targets.
* Targeted selection must report one real passing test, then the full UI suite must pass. Update implementation evidence to correct the earlier coverage claim.

Details:
* Canonical target and test owner: [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx). Exact removals: Only the misplaced copy, relocated rather than deleted. Maximum additions: Zero new test blocks.
* Run `npm run test --workspace @earwyrm/web -- --run src/App.test.tsx -t 'allows unpriced generation'`, then `npm run test:web -- src/App.test.tsx`.
* Localized finding-target correction needs no repeat full review; retain the original review finding and append evidence-backed parent resolution.

Guidance:
* The first real execution exposed an incorrect final assertion: successful generation intentionally clears the description. Supply a new valid description before asserting readiness again; preserve that existing UX and all original policy assertions.

References:
* [.copilot-tracking/reviews/logs/2026-11-29/relax-budget-limits-review.md](../../reviews/logs/2026-11-29/relax-budget-limits-review.md): `RV-001`, `RD-003`, `RD-006` and explicit user authorization.
* [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx): Existing unreachable regression and workspace suite.

Dependencies:
* P03-T01, P04-T02

## User Decisions and Requirements

### Confirmed User Direction

* This is a jingle-generation PoC, not a per-user budgeting product.
* Remove monetary limits that prevent creating jingles; do not merely raise limits.
* Keep optional estimates and recorded actuals/history; remove budget-management UI.
* Allow unrelated new jingles despite prior unknown Speech outcomes; retain warnings and same-job duplicate protection.
* Remove standalone CLI budget limits too.
* Research and plan with retained material decisions; initial stop before Implementation was satisfied. User then explicitly authorized full-plan implementation; Review remains a manual next step.
* User completed the RV-001 walkthrough and explicitly authorized fixing the misplaced test and validating it. Refinement found no independent material cleanup.

### Planning Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Rationale or input needed | Evidence | Planning impact |
|-------|---------------------------|--------|-------|--------------------------|----------|-----------------|
| D1 | Reporting, unknown outcomes and CLI scope | Confirmed | User | Research D2-D4 answers | User 2026-11-29 | All phases |
| D2 | Preserve history rather than delete ledger tables | Confirmed direction applied | Planner | History retained; score claims remain useful | Research C2, C3, C6 | Persistence and API contracts |

## Planning Readiness and Next Step

| Field | Record |
|-------|--------|
| Planning execution and readiness | Complete; Ready; all P01-P05 implemented and validated within recorded limits |
| Decision participation | User explicitly authorized implementation, Review/refinement and the P05 correction |
| Blockers | None |
| Latest critique | [.copilot-tracking/reviews/plans/2026-11-29/relax-budget-limits-plan-critique.md](../../reviews/plans/2026-11-29/relax-budget-limits-plan-critique.md); Complete, original verdict Revise, PC-001 resolved by planner |
| Relevant research | [.copilot-tracking/research/2026-11-29/relax-budget-limits-research.md](../../research/2026-11-29/relax-budget-limits-research.md) |
| Plan | `.copilot-tracking/plans/2026-11-29/relax-budget-limits-plan.md` |
| Changes-record role | [.copilot-tracking/changes/2026-11-29/relax-budget-limits-changes.md](../../changes/2026-11-29/relax-budget-limits-changes.md) records completed implementation and validation |
| Continuation owner | No required in-scope continuation |
| Required gates or confirmations | Implementation complete locally; dedicated PostgreSQL integration unavailable, no live provider/deployment validation claimed |
| Next action | None required; optional dedicated PostgreSQL deployment validation remains separate |

## Goals

* Valid generation is never refused because of application dollar limits or exhausted allowances.
* Costs remain useful optional information, never a prerequisite for generation.

## Scope and Non-Goals

### In Scope

Budget policy, dependent runtime/UI/CLI contracts, optional usage accounting, compatible persistence, deployment setting retirement, tests and directly related documentation.

### Non-Goals

Live deployment, paid verification calls, resetting stored data, provider billing integration, relaxing authentication/content screening/operational resource limits, unrelated cleanup.

## Functional Requirements

* `FR-001`: No application dollar cap, total, user allowance or stored override prevents valid generation, including CLI rendering.
* `FR-002`: Estimates are optional information; missing/invalid price metadata does not disable generation or masquerade as zero/actual billing. Incomplete totals are unavailable, with separately labeled known subtotals and unknown counts.
* `FR-003`: Unrelated historical unknown Speech attempts do not block new jingles; same-job unknown/replay and active-work safeguards remain.
* `FR-004`: Composer/admin UI has no enforceable allowance management; readiness is explicit and independent of costs.
* `FR-005`: Historical usage, owner-bound outputs, actual recording and score recovery remain valid and accessible. Summary APIs support mixed known/unknown/reconciled history without fabricating billed totals.
* `FR-006`: CLI requires explicit Azure mode but no monetary cap; supplied legacy cap flags are visibly deprecated and not silently treated as enforced.
* `FR-007`: Deployment accepts provider settings without caps/totals and remains compatible with existing populated settings.

## Non-Functional Requirements

* `NFR-001`: Policy tests with exhausted/zero stored limits and absent pricing reach the mocked provider and complete valid generation; replaying the same committed score adds zero provider calls.
* `NFR-002`: Existing bounded model/safety call counts, content checks, concurrency exclusion, authentication and resource/disk safeguards continue to pass focused regression tests.
* `NFR-003`: Existing numeric costs, record identities, immutable events and ownership survive migration/reopen; unknown costs serialize as null/unavailable, never a numeric invented amount. PostgreSQL checks are explicitly reported if unavailable.

## Risks and Open Questions

| Priority | Type | Risk, question, or planning item | Affected work | Impact | Smallest action or evidence needed | Owner |
|----------|------|----------------------------------|---------------|--------|------------------------------------|-------|
| High | Risk | Optional pricing currently participates in jingle identity, authorization and rendering | P01-T01, P02-T01 | Null estimates could misclassify jobs or prevent rendering | Explicit jingle context and legacy identity compatibility tests | Implementer |
| High | Risk | Nullable estimates affect schema and reconciliation division | P01-T01 | Upgrade or actual recording could fail | Transactional nullable migration and unavailable allocation handling | Implementer |
| Medium | Risk | Provider charges and quotas remain, with no app dollar cap | All phases | More spend is possible | Clear PoC disclosure; retain bounded calls and auth | User/implementer |
| Medium | Validation gap | Dedicated PostgreSQL test endpoint may be unavailable | P04-T02 | Local success does not prove Azure database compatibility | Existing isolated-schema test with approved endpoint; record skip honestly | Implementer |
| Low | Preview limitation | Mermaid rendering not visually checked in light/dark | Plan | Layout quality not yet visually confirmed | Canvas structural parsing and optional Markdown preview | Planner |

## Dependencies

* Research C1-C10 and user answers D2-D4.

## Sources

* [.copilot-tracking/research/2026-11-29/relax-budget-limits-research.md](../../research/2026-11-29/relax-budget-limits-research.md): Current-source evidence and confirmed decisions.
* Business-source search: No BRD, PRD or ADR supplied. Quick search in `docs` and `.github` for BRD/PRD/ADR filenames, `brd_id`, `prd_id`, supersession fields and `.adr-config.yml` found no relevant business sources. Plan-local requirements derive from the current user request.
* Planning extensions: No domain planner is required for this bounded internal policy change. UI design, accessibility, and TypeScript/Bicep authoring guidance should be acquired before implementation touches those surfaces. No planning helper needs separate context.

## Critique Disposition

* Critique setting and provenance: `standard`; initial-pass default.
* Critique status: `Complete`.
* P05 follow-up: Initial critique reused; no repeat critique for a localized accepted review finding.
* Latest critique and verdict: [.copilot-tracking/reviews/plans/2026-11-29/relax-budget-limits-plan-critique.md](../../reviews/plans/2026-11-29/relax-budget-limits-plan-critique.md), original `Revise`; one High finding resolved by planner without a repeat critique.
* Earlier critiques: None.
* Limitations: None.

| Critique run and finding | Disposition | Action owner | Exact resolving evidence | Decision route | Plan response or residual risk |
|--------------------------|-------------|--------------|--------------------------|----------------|--------------------------------|
| Initial PC-001 | resolved | Planning parent | P01-T01 specifies nullable full totals, known original-estimate subtotals, unknown count and separate actuals; P03-T01 presentation and P04-T02 mixed-history regression apply them | Direct correction | No complete-looking sum for unknown prices; no new user decision |

## Artifact Self-Check

* [x] Summary, phase checklist and user decisions appear in reader-first order.
* [x] Each phase/task has required goals, requirements, details, references and dependencies.
* [x] Every functional/non-functional requirement is linked to executable work and measurable evidence.
* [x] User policy choices are recorded; no new material choice is unresolved.
* [x] Change map shows changed/removed connections with phase tags and accessible captions; no colors/fonts added.
* [x] Test ownership, exact removals, maximum additions, canonical/generated targets and validation are locked before critique.
* [x] Production changes and live mutations remain outside planning.
* [x] Critique completed and all blocking findings resolved.
* Checked sections: All sections and map structure; artifact self-check only.
* Missing or limited sections: Visual Mermaid rendering not checked; dedicated PostgreSQL integration unavailable. Local implementation validation and the P05 regression correction passed; live systems were not tested.

## Follow-Up Items

* Operator-owned optional deployment validation: Run the existing isolated-schema PostgreSQL integration only with an approved dedicated endpoint. No shared-system or paid-provider validation is part of P05.

## Handoff

* Authoritative handoff: Planning Readiness and Next Step.
