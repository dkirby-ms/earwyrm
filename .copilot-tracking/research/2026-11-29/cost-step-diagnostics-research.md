<!-- markdownlint-disable-file -->
# Task Research: Cost and step diagnostics

| Field | Value |
|---|---|
| Date | 2026-11-29 |
| Researcher / agent | rpi-research |
| Output mode | convergence |

## Executive Summary

Research is complete. Display-only decimal-string ceiling preserves exact accounting. The owner-scoped progress endpoint currently returns only timing; it needs bounded, content-free step diagnostics to supply the requested detail.

## What You May Not Know

Model request/response bodies are administrator-only. They must not be copied into ordinary progress responses. Terminal progress lasts 60 seconds and is matched against both issuer and subject.

## Findings

### Estimates should be rounded only for display

All visible estimate amounts are rendered directly from decimal strings. `combinedCost` already uses integer decimal arithmetic for actuals. Keep API estimates and actuals unchanged, and apply a decimal-string ceiling to the five estimate display locations.

* Questions: Q1, Q3
* Evidence state: evidence-backed finding
* Evidence: C1, C2
* Confidence and limits: High; cover tiny positive amounts, zero, carry and exact cents without floating point.

### Step evidence needs an additive progress field

The generation request knows budget validation, lyric attempts and screening, composition identity, Speech input size, and saved output count. The durable provider recorder supplies allowlisted operation and HTTP metadata. A per-stage diagnostic map can expose these facts without customer text, credentials or administrator-only exchanges.

* Questions: Q2, Q3
* Evidence state: evidence-backed finding
* Evidence: C3, C4, C5
* Confidence and limits: High; missing evidence remains explicitly unavailable and does not imply success. Injected test providers do not supply HTTP evidence.

## Recommendation and Alternatives

Select display-only string arithmetic and an additive per-stage progress diagnostic map, rendered within each existing timeline step using native disclosure.

| Option | Benefits | Costs and risks | Evidence | Disposition |
|---|---|---|---|---|
| Decimal-string ceiling | Exact cent boundaries; no dependencies | Validate decimal input explicitly | C1, C2 | Selected |
| Floating-point ceiling | Short expression | Binary boundary artifacts and precision loss | C1 | Rejected |
| Bounded stage summary plus provider count/status | Actual, content-free evidence for local and cloud steps | New optional progress field | C3-C5 | Selected |
| Raw model exchanges in progress | Extensive details | Violates administrator-only boundary | C4 | Rejected |

## Scope and Questions

* Goal: Whole-cent ceiling estimates and actionable diagnostics for individual generation steps
* Audience: Jingle creators and administrators inspecting generation
* In scope: Cost formatting, step detail presentation, tightly coupled diagnostic producers, focused tests and documentation
* Out of scope: Deployment, pricing changes, billing changes, unrelated design work
* Criteria: Positive sub-cent estimates display at least $0.01; exact cents remain stable; step details show actual diagnostic evidence, not fabricated values

| ID | Question | Source | Status |
|---|---|---|---|
| Q1 | Where are cost estimates formatted and how can accounting remain unchanged? | User request | Answered |
| Q2 | Which diagnostic evidence is available per step and where is it lost? | User request | Answered |
| Q3 | What tests and compatibility edges cover the change? | Derived | Answered |

## Decisions and Feedback

Agent-owned in automatic mode, authorized by the user's Handle it end to end answer. D1 selects display-only rounding (C1-C2). D2 selects content-free summaries, provider call counts and latest operation/HTTP status without model bodies (C3-C5). No unresolved material decision or walkthrough required.

## Risks and Open Questions

Tests must verify exact cent boundaries, data retained after completion/failure, empty responses for other owners and expired progress, and compatibility with older progress responses lacking diagnostics.

## Planning Readiness and Next Step

| Field | Record |
|---|---|
| Research disposition | executed |
| Decision participation | agent-owned; automatic user authorization |
| Planning Readiness | Ready, C1-C5 cover the request |
| Research depth and helpers | Wider, Deeper and Contrarian complete; no helpers |
| Blockers | None |
| Output mode and planning support | convergence; supports planning |
| Continuation owner | Automatic RPI parent |
| Required gates | Scope, privacy and evidence checked |
| Next action | Transition to Plan |
| Primary evidence file | .copilot-tracking/research/2026-11-29/cost-step-diagnostics-research.md; date from user context |

## Research Record

### Method and Boundaries

Balanced posture, default provenance. Candidate areas: apps/web/src, apps/api/src/jingle_diagnostics.ts, related tests. No external sources required. Evidence root: .copilot-tracking/research; date from this session's user-supplied 2026-11-29 date. Prior unrelated RPI states are not resumed. No helpers needed for this continuous trace.

### Extensions and Participation

Selected: shared tracking, Markdown and writing conventions; Impeccable for incumbent UI constraints. Lifecycle phase skills apply only on transitions. Accessibility planner and security reviews skipped: no assessment requested.

### Research Cycle Log

#### Cycle 1

##### Wave 1: Wider

Searched UI estimates, timing and diagnostics and read their contracts (C1, C3, C4). Reflection: cost values are unformatted; user progress lacks diagnostics despite administrator evidence.

##### Wave 2: Deeper

Traced generation, composition and render callbacks, owner matching and terminal retention (C2, C5). Reflection: the request can produce meaningful stage facts without a storage migration or broad instrumentation.

##### Wave 3: Contrarian

Checked exact-response tests, stage revisits, final poll handling and administrator-only bodies (C3-C5). Reflection: avoid rounding accounting, broadening provider content access, or relying on HTTP events for injected/local providers. Older responses need an explicit absent-data fallback.

##### Synthesis and Re-entry

Accepted C1-C5; rejected raw exchanges and float-based rounding. No further cycle needed: both paths and their compatibility/security edges are supported by source and existing tests.

### Evidence Log

| ID | Claim or finding | Source or location | Retrieved | Tool | Confidence |
|---|---|---|---|---|---|
| C1 | Estimate display sites and integer actual summation | apps/web/src/App.tsx `combinedCost`, estimate summary, reconciliation and run costs | not applicable | read/search | High |
| C2 | API estimates and confirmations use exact decimals | apps/api/src/web_app.ts `jingle_quote`, `render_selection` | not applicable | read | High |
| C3 | Progress contract and polling retain timing only | apps/web/src/types.ts `JingleProgress`; apps/web/src/App.tsx `generate`; apps/web/src/App.test.tsx timing tests | not applicable | read | High |
| C4 | Provider metadata is allowlisted; bodies administrator-only | apps/api/src/jingle_diagnostics.ts `ProviderDiagnostic`, `trace_jingle_provider` | not applicable | read | High |
| C5 | Generation has stage facts and owner/expiry guards | apps/api/src/web_app.ts progress routes, `compose_score`, `render_selection`; apps/api/tests/web_app.test.ts `one-page AI jingles` | not applicable | read | High |

Contradictions: None. Semantic search returned no results; exact searches and direct reads supplied evidence.

### Artifact Self-Check

Checked all user-facing sections, questions, C1-C5 provenance, alternatives, all three waves, privacy boundary, participation and readiness. No missing material section, external claim, helper return or secret.
