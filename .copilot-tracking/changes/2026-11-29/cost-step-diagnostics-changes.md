<!-- markdownlint-disable-file -->
# RPI Changes: Cost and step diagnostics

## Metadata

* Task ID: cost-step-diagnostics
* Date: 2026-11-29
* Plan: [.copilot-tracking/plans/2026-11-29/cost-step-diagnostics-plan.md](../../plans/2026-11-29/cost-step-diagnostics-plan.md)

## Execution Status

Complete, full plan P01. P01-T01, P01-T02 and P01-T03 completed.

## Execution Summary

Every jingle estimate display ceilings decimal strings exactly. Individual steps disclose bounded observed evidence and allowlisted provider metadata during polling and terminal success/failure; raw accounting and administrator-only model bodies are unchanged.

## Completed Work

### Whole-cent display estimates

* Related task: P01-T01
* Files: [apps/web/src/App.tsx](../../../apps/web/src/App.tsx), [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx).
* All jingle estimate sites now use exact decimal-string ceilings with two decimals; actuals and raw data are unchanged.
* Validation: `npm run test:web -- src/App.test.tsx -t 'rounds the displayed estimate'` passed five boundary cases including reconciliation/history and unchanged precise actuals.

### Content-free step diagnostics

* Related task: P01-T02
* Files: [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts), [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts), [apps/web/src/types.ts](../../../apps/web/src/types.ts), [apps/web/src/App.tsx](../../../apps/web/src/App.tsx), [apps/web/src/index.css](../../../apps/web/src/index.css), [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx).
* Owner progress carries budget checks, lyric attempts/outcomes, screening, composition reference, Speech character count and saved mix count. Optional provider-call count and latest operation/status/error reuse the durable recorder; model bodies are never projected.
* Failure preserves previously observed summary facts and appends safe reasons. The seven-stage bounded map shares existing owner matching and 60-second terminal retention. Native disclosure and wrapping preserve mobile usability.
* Validation: Existing API request tests and browser workspace tests passed, including live/terminal failure metadata, other-owner and expiry emptiness, exclusion of private model exchanges, missing-data labels and final-poll diagnostics.

### Validation and workflow guide

* Related task: P01-T03
* File: [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md).
* Documents independent component ceiling, unchanged precise accounting, safe diagnostic scope and short-lived owner access.
* Desktop/mobile rendered checks used only synthetic routes and mock identity; no Azure calls or real customer content.

## Implementation-Time Plan Updates

None. Local judgment reused existing provider metadata without adding an emitter or storage schema.

## Business Alignment

* None.

## Validation Record

| Check | Status | Evidence |
|---|---|---|
| UI rounding selector | Passed | Five focused threshold cases |
| `npm run test:web -- src/App.test.tsx` | Passed | 35 tests |
| API request tests | Passed | 99 tests in `web_app.test.ts`; npm stripped the intended selector, so the whole file ran |
| API typecheck | Passed | `npm run typecheck --workspace @earwyrm/api` |
| Web typecheck and build | Passed | `npm run build --workspace @earwyrm/web` |
| Desktop 1440px and mobile 375px | Passed | Expanded diagnostics readable, no horizontal overflow, exact $0.13/$0.01 display, Enter toggles disclosure |
| Integrated browser transport | Unavailable | Page ID not found; Playwright MCP provided successful alternative |

Screenshots: `.copilot-tracking/changes/2026-11-29/cost-step-diagnostics-desktop.png` and `.copilot-tracking/changes/2026-11-29/cost-step-diagnostics-mobile.png`.

## Pre-Review Reconciliation

Plan markers, completed outcomes, scope and validation reconciled. Full-plan Review ready; no business alignment deviation or missing validation.

## Blockers

* None.

## Remaining Work

None.

## Follow-Up Items

* None.

## Return-to-Caller State

Implementation Complete. Full P01 validated; no blockers or follow-up work. Automatic RPI parent continues initial acceptance and refinement Review.
