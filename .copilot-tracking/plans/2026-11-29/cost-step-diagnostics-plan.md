<!-- markdownlint-disable-file -->
# RPI Plan: Cost and step diagnostics

## Task Metadata

* Task ID and slug: cost-step-diagnostics
* Plan date: 2026-11-29

## Executive Summary

Display every jingle estimate rounded upward to two decimal places without changing accounting. Add real operational facts and provider metadata to each existing generation step. Research and the initial standard critique are complete. The plan is ready for implementation with no blocking findings.

### What You May Not Know

Administrator-only model exchanges stay private. Progress diagnostics are short-lived and owner-scoped, not billing evidence.

## Phase Checklist

### After

```mermaid
flowchart LR
  accTitle: Rounded estimates and step diagnostics
  accDescr: The browser formats exact estimates and renders owner-scoped step evidence from the server.
  subgraph api["apps/api/src/web_app.ts"]
    quote["Exact quote"]
    progress["Progress endpoint: adds bounded step evidence; changed P01"]
  end
  subgraph web["apps/web/src"]
    costs["Estimate display: ceilings decimal strings; changed P01"]
    steps["Timeline: discloses actual step evidence; changed P01"]
  end
  costs -->|formats| quote
  steps -->|polls| progress
  classDef changed stroke-width:3px
  class progress,costs,steps changed
```

Thick borders mark changed parts; P01 owns each change. Existing connections remain: the browser still reads estimates and polls owner progress.

<!-- rpi:phase id=P01 -->
### [x] P01: Deliver rounded estimates and useful step evidence

Goals:
* Estimates are readable whole cents; step details explain observed work without broadening access.

Dependencies:
* Research C1-C5, complete.

Changes in the map: estimate display, progress endpoint and timeline.

<!-- rpi:task id=P01-T01 -->
#### [x] P01-T01: Round displayed estimates exactly

Goals:
* All visible jingle estimate values have exactly two decimal places and never understate the raw value.

Requirements:
* FR-001, NFR-001, NFR-003.

Details:
* Use decimal-string integer arithmetic rather than floating point. Invalid amounts must produce an explicit error, not a plausible zero.
* Keep actual charges, budgets, reservations, API quotes and submitted request values unchanged.
* Extend the existing UI test file with focused tiny-positive, zero, exact-cent, carry and high-precision cases; cover history and reconciliation estimates.

References:
* [apps/web/src/App.tsx](../../../apps/web/src/App.tsx): estimate sites and `combinedCost`.
* [apps/web/src/App.test.tsx](../../../apps/web/src/App.test.tsx): workspace integration tests.

Dependencies:
* None.

<!-- rpi:task id=P01-T02 -->
#### [x] P01-T02: Produce and show content-free step diagnostics

Goals:
* Each reached step offers meaningful observed evidence during and after generation.

Requirements:
* FR-002, FR-003, NFR-002, NFR-003.

Details:
* Add optional `stage_diagnostics` to the browser contract, with each stage carrying a summary and optional provider-call count/latest operation/HTTP status/error code.
* Server state records budget checks, lyric attempt count/outcome, screening result, committed score identity, backing readiness, Speech input characters and saved mix count only when observed.
* Reuse the durable provider recorder for allowlisted metadata; never expose model exchanges, raw errors, request headers or identity.
* Preserve owner and expiry checks and terminal evidence after both success and failure. A failure summary must not falsely mark incomplete work successful.
* Merge live/final poll snapshots; old responses without diagnostics show an explicit unavailable label. Native details within timeline cards preserve scanability.
* No new telemetry emitter, storage schema, provider call, SDK or dependency. The new response projects existing request facts; OTel naming does not apply to response DTO fields.

References:
* [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts): request, provider recorder and progress lifecycle.
* [apps/api/src/jingle_diagnostics.ts](../../../apps/api/src/jingle_diagnostics.ts): allowlisted metadata.
* [apps/web/src/types.ts](../../../apps/web/src/types.ts): additive contract.
* [apps/web/src/App.tsx](../../../apps/web/src/App.tsx): polling and timeline.
* [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts): owner-scoped live, terminal and expired progress.

Dependencies:
* None.

<!-- rpi:task id=P01-T03 -->
#### [x] P01-T03: Validate and document the behavior

Goals:
* Focused regression tests and rendered checks demonstrate the requested outcomes.

Requirements:
* FR-001 through FR-003, NFR-001 through NFR-003.

Details:
* Test ownership: existing `App.test.tsx` and `web_app.test.ts`. Removals: none. Maximum additions: eight focused test cases; update existing timing/owner tests for additive fields.
* Canonical targets are source and existing documentation; no generated files are manually edited.
* Semantic cases assert rounding thresholds and actual step facts. Regression cases retain raw actual costs and owner isolation, missing evidence, expiry and failure.
* Run targeted workspace suites, workspace typechecks and web build. Use a local mocked browser route for desktop/mobile rendering without Azure calls.
* Update the existing web-app guide with display rounding, diagnostic content and retention limits.

References:
* [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md): generation workflow.
* [package.json](../../../package.json): existing validation commands.

Dependencies:
* P01-T01 and P01-T02.

## User Decisions and Requirements

### Confirmed User Direction

* Round estimated costs up to the nearest cent instead of showing fractional cents.
* Add diagnostic data to individual steps beyond elapsed time.
* Handle it end to end; automatic through Review and required in-scope follow-ups.

### Planning Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Evidence | Impact |
|---|---|---|---|---|---|
| D1 | Display-only rounding | Confirmed | Agent | Research C1-C2 | Preserves accounting |
| D2 | Content-free step DTO and native disclosure | Confirmed | Agent | Research C3-C5; incumbent Operate UI | Preserves access and scanability |

No unresolved material decision or user walkthrough required.

## Planning Readiness and Next Step

Complete and Ready. Participation is agent-owned automatic. No blocker. Standard critique completed with Pass and no findings. Next action: automatic Implementation.

## Scope and Non-Goals

Local source, focused tests and directly related documentation only. No pricing, billing, budget, deployment, authorization, model-body access or design-system changes.

## Functional Requirements

* FR-001: Every displayed jingle estimate is the smallest whole-cent amount greater than or equal to its precise value, formatted with two decimals.
* FR-002: Individual timeline steps expose observed summaries and available provider metadata, including lyric attempts and output counts.
* FR-003: Diagnostics remain available on terminal success/failure for the owner; absent, expired and other-owner data remain explicitly unavailable.

## Non-Functional Requirements

* NFR-001: Raw API quotes, requests and actual accounting values are unchanged; exact cents and zero remain stable.
* NFR-002: No customer text, provider body, credential, transport header or raw error enters ordinary progress diagnostics. Payload size is bounded by seven stages and fixed summary fields.
* NFR-003: Existing tests/typechecks/build pass; detail remains keyboard-accessible and readable at desktop/mobile widths.

## Risks and Open Questions

| Risk | Work | Mitigation |
|---|---|---|
| Decimal precision and whole-dollar carry | P01-T01 | String arithmetic and focused thresholds |
| Missing or failed step evidence mistaken for success | P01-T02 | Record only observed facts and explicit failure/unavailable summaries |
| Provider evidence leaks content | P01-T02 | Project allowlisted metadata only; assert no model body in owner progress |

## Dependencies

Existing provider recording and progress lifecycle; no new packages.

## Sources

* [.copilot-tracking/research/2026-11-29/cost-step-diagnostics-research.md](../../research/2026-11-29/cost-step-diagnostics-research.md): C1-C5.
* User request and automatic answer in this conversation.
* BRD/PRD/ADR lookup: none found for this bounded task; user requirements are authoritative.

## Critique Disposition

* Setting: standard, initial default.
* Status: Complete; verdict Pass; zero findings.
* Output: `.copilot-tracking/reviews/plans/2026-11-29/cost-step-diagnostics-plan-critique.md`.
* Findings: None.

## Artifact Self-Check

Requirements mapped; scope and test ownership locked; phase/tasks, dependencies, sources and change map checked. Diagram rendering not separately checked; textual map is authoritative. Critique complete; no unresolved finding.

## Follow-Up Items

* None.

## Handoff

After critique gates pass, automatic RPI parent activates Implementation with this plan; changes record is `.copilot-tracking/changes/2026-11-29/cost-step-diagnostics-changes.md`.
