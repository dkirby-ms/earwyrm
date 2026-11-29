<!-- markdownlint-disable-file -->
# RPI Changes: Relax budget limits

## Metadata

* Task ID: `relax-budget-limits`
* Related plan: [.copilot-tracking/plans/2026-11-29/relax-budget-limits-plan.md](../../plans/2026-11-29/relax-budget-limits-plan.md)
* Implementation date: 2026-11-29

## Execution Status

* Status: Complete, including accepted P05 correction
* Declared invocation scope: Full plan
* Completed scope markers: P01-P05, P01-T01, P02-T01, P02-T02, P03-T01, P04-T01, P04-T02, P05-T01
* Remaining markers: None
* Active task: None
* Authorization: User explicitly selected Start implementation with /rpi-implement.

## Execution Summary

Completed non-blocking budget policy locally. No deployment, paid provider calls, commit, push or shared database mutations.

Acceptance review found RV-001: the newly added unpriced-generation UI test
was unreachable inside the mock handler. Its earlier coverage claim was
incorrect although 30 other UI cases passed. The user explicitly authorized
the test-only P05 correction, now completed with 31 UI passes; no production
behavior changed.

## Completed Work

### P01-T01: Informational accounting with durable job protection

Removed spending and unrelated historical-outcome gates from usage claims while retaining score replay, unknown-outcome safeguards and same-attempt conflict detection. Original estimates remain distinct from recorded actuals; unknown estimates make the complete total unavailable while preserving an explicit known subtotal and unknown count.

Nullable estimate migrations preserve SQLite history, indexes and foreign keys. Explicit PostgreSQL upgrade applies nullable columns; startup rejects outdated schemas with upgrade guidance. Jingle identity is recorded independently of optional pricing. Verified actuals remain at attempt level when output allocation cannot be established.

Affected: [apps/api/src/web_storage.ts](../../../apps/api/src/web_storage.ts), [apps/api/src/bootstrap_database.ts](../../../apps/api/src/bootstrap_database.ts), [apps/api/src/persistence.ts](../../../apps/api/src/persistence.ts), and their existing persistence tests. The nullable allocation consumer in [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts) now checks for unavailable estimates.

### P02-T01: Provider readiness without monetary prerequisites

Generation checks operational provider/resource configuration independently of optional prices. Missing or invalid prices return unavailable estimates, not disabled generation. Call-count limits, content screening, entitlement, input-bound legacy confirmation and active-job protection remain. Explicit jingle identity survives a null quote; actual allocation and cost proof stay unavailable instead of fabricating zero. Deprecated budget mutations now return authenticated `410 Gone`.

Validation: all 306 runtime, creative-lyrics and platform tests passed, including a real local jingle render with no pricing, a zero stored user allowance, unknown aggregate estimates and verified attempt actuals. API typecheck passed before this final selector.

### P02-T02: Explicit uncapped Azure CLI rendering

Azure remains opt-in and validates credentials/resource evidence. Pricing and `--max-cost-usd` are not prerequisites. Legacy caps are ignored with a deprecation notice. The CLI regression uses mocked rendering and no paid calls.

### P03-T01: Creation-first UI and independent usage reporting

The composer uses explicit readiness rather than a cost estimate or budget endpoint. Removed allowance dialogs, user budget controls and lyric settlement forms. Historical unknown costs display as unavailable without hiding jingle audio. Actual recording remains available, while current submission uncertainty and in-progress guards still prevent unsafe retries.

Usage loads independently from workspace/access data; missing usage produces its own retryable error. Incomplete totals show known subtotals and unknown counts separately from recorded actuals.

Validation: 30 UI tests passed. Mock-backed browser validation at 1440px and 390px confirmed enabled generation without pricing, no horizontal overflow, no budget controls/dialogs, and readable incomplete usage/actuals. Desktop creator and mobile usage screenshots inspected. No provider or authentication calls occurred.

### P04-T01: Optional deployment pricing and accurate PoC guidance

Provider settings no longer require or inject monetary caps. Deprecated input fields remain accepted but ignored; absent/nonstring price metadata is normalized to unavailable. Speech pricing warns rather than rejecting deployment; model identity, version, SKU and capacity remain required. Updated environment examples and directly related architecture, web, service, Azure and CLI documentation to describe uncapped creation, optional estimates, provider charges/quotas and history-preserving nullable upgrades.

Affected: [infra/paid-ai-types.bicep](../../../infra/paid-ai-types.bicep), [infra/service.bicep](../../../infra/service.bicep), [.github/workflows/deploy-web.yml](../../../.github/workflows/deploy-web.yml), [.env.example](../../../.env.example), [README.md](../../../README.md), [docs/submission.md](../../../docs/submission.md), [docs/service-contracts.md](../../../docs/service-contracts.md), [docs/azure-deployment.md](../../../docs/azure-deployment.md), [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md), [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md).

Validation: local `az bicep build --file infra/main.bicep` succeeded. The actual workflow's bash/jq settings block passed four fixture cases without Azure access: old populated settings, omitted pricing/caps, malformed monetary metadata, and rejected missing operational model identity.

### P04-T02: Combined policy and compatibility validation

The combined API selector passed 477 tests with one dedicated PostgreSQL integration skip. UI passed 30 tests, and full workspace typecheck/build passed. These cover uncapped web/CLI admission, absent/invalid pricing, zero/exhausted limits, unrelated historical uncertainty, mixed estimated/actual usage, preserved same-job replay and uncertainty guards, bounded calls, ownership, content validation, and SQLite migration/reopen. Four deployment fixture cases also passed again after tightening exact normalized-price assertions.

Browser evidence covers the desktop creator and mobile Usage with synthetic identity/provider data. A later optional mobile-creator check was unavailable because the browser context had closed; no additional viewport result is claimed. The attached Vite helper was stopped; exact compiler/log/snapshot scratch outputs were removed. Inspected screenshots were retained in the session files, not the worktree.

### P05-T01: Runnable unpriced-generation regression

Moved the existing test out of unreachable mock-handler code into the workspace suite. The first real execution failed because its final assertion ignored the established UX: successful generation clears the description. Corrected only that assertion's setup by entering a new valid description; retained null-price/history/audio/active-submit checks.

Affected: [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx).

Validation: targeted selection now reports one genuine pass (30 unselected), full UI suite reports 31 passes, web typecheck and whitespace checks pass. No new test block, dependency, production behavior or generated artifact was introduced.

## Implementation-Time Plan Updates

* Local clarification for P04-T02: UI cases for the expressly removed dialog/settlement workflows were replaced with usage/absence regressions. Backend ownership, settlement, correction, reopening and persistence tests remain. No scope or product requirement changed.
* P05 local judgment: Preserve description clearing after successful generation; the formerly unrun test must enter a new description before checking readiness. No product or scope change.

## Business Alignment

* None

## Validation Record

* Persistence baseline: 92 passed, one PostgreSQL integration skipped, two obsolete/conflict failures subsequently corrected.
* Corrected storage/admin suites: 84 passed, one PostgreSQL integration skipped.
* Nullable startup/upgrade regression: one passed, 48 unselected.
* API typecheck: passed after adapting nullable output allocation.
* Runtime/CLI/creative regression selector: 306 passed.
* UI selector: 30 passed.
* Browser: desktop creator and mobile usage passed with mocked identity/provider data.
* Combined API: `npm run test:api -- budget.test.ts storage.test.ts storage-admin.test.ts web_app.test.ts creative-lyrics.test.ts platform.test.ts deployment.test.ts` — 477 passed, one skipped.
* Final UI: `npm run test:web -- src/App.test.tsx` — 30 passed.
* Full workspace: `npm run typecheck` and `npm run build` — passed.
* Infrastructure: `az bicep build --file infra/main.bicep --outfile <session-files>/relax-budget-main.json` — passed; scratch output removed.
* Settings shell: `npm run test --workspace @earwyrm/api -- deployment.test.ts -t 'real settings shell'` — four passed, including exact normalized Speech/model/safety prices and retained operational validation.
* `git diff --check` — passed.
* Real PostgreSQL: unavailable; `EARWYRM_TEST_DATABASE_URL` was not supplied. Existing isolated-schema integration skipped, so no live PostgreSQL migration/import success is claimed.
* Live deployment and paid-provider calls: not run, outside authorized scope.
* P05 first targeted run: one failed because the test incorrectly expected Generate enabled with an empty post-success description; no production defect.
* P05 corrected target: `npm run test --workspace @earwyrm/web -- --run src/App.test.tsx -t 'allows unpriced generation'` — one passed, 30 unselected.
* P05 full UI: `npm run test:web -- src/App.test.tsx` — 31 passed; `npm run typecheck --workspace @earwyrm/web` and `git diff --check` passed.

## Pre-Review Reconciliation

Full current-plan implementation complete. Initial acceptance review was Complete/Defects found; refinement was Complete/Clean. Accepted RV-001 is resolved by P05 with genuine targeted and full-suite validation. The correction changed only its finding target; no repeat full review ran. Plan markers, completed entries, documentation and final handoff are reconciled, with PostgreSQL/live-provider limits retained.

## Blockers

* None

## Remaining Work

* None in the approved implementation plan.

## Follow-Up Items

* Optional deployment validation: use an approved dedicated PostgreSQL endpoint for the existing isolated-schema integration before relying on the nullable migration in Azure. Do not mutate shared databases from this session.

## Return-to-Caller State

* Implementation execution status: Complete, full current plan P01-P05
* Review execution: Acceptance Complete with RV-001 resolved by localized validated follow-up; refinement Complete/Clean
* Next action: No required in-scope work; no repeat review for localized correction
