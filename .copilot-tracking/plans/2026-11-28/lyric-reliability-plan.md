<!-- markdownlint-disable-file -->
# RPI Plan: Lyric reliability

## Task Metadata

* Task ID: lyric-reliability
* Task slug: lyric-reliability
* Plan date: 2026-11-28

## Executive Summary

Make normal lyric requests less prone to rejection: distinguish creative phrasing from factual promises, provide conservative browser recovery, and stop blaming users for model draft failures. Planning complete and ready; standard initial critique passed with no findings. No live-provider success-rate claim is made.

### What You May Not Know

Recovery remains independently assessed and screened. It is not permission to render rejected, held or unavailable output. Fixed wording and paid-call limits remain unchanged.

## Phase Checklist

### Before

```mermaid
flowchart LR
  accTitle: Before lyric recovery
  accDescr: The writer repeatedly asks the model for candidates and reports exhaustion to the browser.
  subgraph service["apps/api/src/lyric_service.ts"]
    writer["LyricWriter: changed P01"]
  end
  subgraph cloud["apps/api/src/lyric_cloud.ts"]
    model["generate and assess: changed P01"]
    screen["screen"]
  end
  subgraph web["apps/api/src/web_app.ts"]
    errors["exhaustion message: changed P01"]
  end
  writer -->|requests and verifies| model
  writer -->|screens| screen
  errors -->|reads outcome from| writer
  classDef changed stroke-width:3px
  class writer,model,errors changed
```

### After

```mermaid
flowchart LR
  accTitle: After lyric recovery
  accDescr: The writer can construct a conservative final candidate but still assesses and screens it independently.
  subgraph service["apps/api/src/lyric_service.ts"]
    writer["LyricWriter: bounded recovery, changed P01"]
    recovery["conservative hook: claim-free invitation, new P01"]
  end
  subgraph cloud["apps/api/src/lyric_cloud.ts"]
    model["generate and assess: distinguish facts from creative phrasing, changed P01"]
    screen["screen"]
  end
  subgraph web["apps/api/src/web_app.ts"]
    errors["exhaustion message: service-owned failure, changed P01"]
  end
  writer -->|builds final candidate with| recovery
  writer -->|requests and verifies| model
  writer -->|screens| screen
  errors -->|reads outcome from| writer
  classDef changed stroke-width:3px
  classDef new stroke-dasharray:6 4,stroke-width:2px
  class writer,model,errors changed
  class recovery new
```

Arrows show the acting part and its dependency. Thick borders indicate changed parts, dashed borders indicate new parts. Recovery changes candidate selection only; assessment and screening remain mandatory.

<!-- rpi:phase id=P01 -->
### [x] P01: Establish reliable lyric generation

Goals:
* Normal browser requests recover from repeated unsupported-claim drafts and genuine failures use non-blaming wording.

Dependencies:
* None

Changes in the map: writer recovery, calibrated generation/assessment, service-owned exhaustion message.

<!-- rpi:task id=P01-T01 -->
#### [x] P01-T01: Recover grounding failures with bounded safe candidates

Goals:
* Ordinary creative language is not treated as a factual promise; a conservative final browser candidate can recover without extra paid calls.

Requirements:
* `FR-001`, `FR-002`, `NFR-001`, `NFR-002`; research C1-C4 and D2-D3.
* Only replace attempt four when the immediately previous failure is grounding, not a transient failure, refusal or failed screening.
* Candidate must fit dictionary-derived syllables, exact brand count and immutable CTA; independently assess and screen it. If infeasible, use the ordinary final model attempt.

Details:
* Keep a small invitation-only template set in the existing writer module; use existing `words` and `validate_draft` rather than new schema/configuration abstractions. No invented advertiser claims or copied rejected text.
* Clarify generation grounding feedback by requesting plain facts or an invitation, and clarify assessment: creative imagery, ordinary invitations and subjective mood are not factual claims; explicit or implied measurable promises remain checked.
* Existing test owner: [apps/api/tests/creative-lyrics.test.ts](../../../apps/api/tests/creative-lyrics.test.ts). Add at most six focused test blocks, with parameterized cases where useful. Exact removals: none. Cover semantic recovery and retained refusal, risk, grounding and screening rejection; wire-prompt checks alone cannot establish recovery.

References:
* [apps/api/src/lyric_service.ts](../../../apps/api/src/lyric_service.ts): retry ownership
* [apps/api/src/lyric_cloud.ts](../../../apps/api/src/lyric_cloud.ts): generation and independent assessment
* [apps/api/src/lyrics.ts](../../../apps/api/src/lyrics.ts): fixed wording and deterministic validation
* [.copilot-tracking/research/2026-11-28/lyric-reliability-research.md](../../research/2026-11-28/lyric-reliability-research.md): Findings

Dependencies:
* None

<!-- rpi:task id=P01-T02 -->
#### [x] P01-T02: Report remaining service failures without blaming users

Goals:
* Users are not told to fix their description for failures caused by generated drafts.

Requirements:
* `FR-003`, `NFR-001`; research C5-C6.
* Exhaustion returns HTTP 503 with concise retry guidance and no raw validation checklist; preserve fixed-input HTTP 422 branches, diagnostics and charge/accounting evidence.

Details:
* Change only the browser backend exhaustion branch. No frontend changes needed.
* Existing test owner: [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts). Update existing exhaustion expectations; add at most one browser recovery test block to prove rendering continues after grounded recovery and the exact CTA remains unchanged. Exact removals: none.

References:
* [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts): `/api/jingles` failure boundary
* [apps/api/tests/web_app.test.ts](../../../apps/api/tests/web_app.test.ts): diagnostics and rendering

Dependencies:
* None

<!-- rpi:task id=P01-T03 -->
#### [x] P01-T03: Validate behavior and document recovery

Goals:
* The bounded recovery contract is documented and existing dependent workflows remain valid.

Requirements:
* `FR-001` through `FR-003`, `NFR-001` through `NFR-003`.
* Targeted lyric, browser, platform and budget suites pass; API typecheck and build pass. New behavior tests must fail without the changed writer/error behavior.

Details:
* Canonical documentation target: [docs/service-contracts.md](../../../docs/service-contracts.md), Lyric writer section. No generated targets.
* Start with `npm run test:api -- --run tests/creative-lyrics.test.ts tests/web_app.test.ts tests/platform.test.ts tests/budget.test.ts`; then `npm run typecheck --workspace @earwyrm/api` and `npm run build --workspace @earwyrm/api`.
* Reuse existing diagnostic reason and outcome emitters. No new telemetry attributes or customer text in logs; existing spans remain the cross-boundary trace.

References:
* [docs/service-contracts.md](../../../docs/service-contracts.md): canonical writer contract
* [package.json](../../../package.json): validation commands
* [apps/api/src/lyric_budget.ts](../../../apps/api/src/lyric_budget.ts): unchanged allowance

Dependencies:
* `P01-T01`, `P01-T02`

## User Decisions and Requirements

### Confirmed User Direction

* Normal requests should not fail from overly strict lyric checks or scare users with blame for model-generated drafts.
* Handle end to end; agent-owned ordinary decisions and automatic progression through Review.

### Planning Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Rationale | Evidence | Planning impact |
|-------|---------------------------|--------|-------|-----------|----------|-----------------|
| D1 | Keep mandatory safety, grounding, fixed wording and budget gates | confirmed | agent | Current runtime contract; user requested reliability, not unsafe acceptance | C1-C4 | all tasks |
| D2 | Replace the final browser candidate after grounding failure with a conservative invitation when feasible | confirmed | agent | Materially different recovery without extra paid calls | C1-C4 | P01-T01 |

## Planning Readiness and Next Step

Planning Complete, Ready. Standard critique Complete, Pass, no findings. No unresolved material user decision. Canonical path: `.copilot-tracking/plans/2026-11-28/lyric-reliability-plan.md`. Research: [.copilot-tracking/research/2026-11-28/lyric-reliability-research.md](../../research/2026-11-28/lyric-reliability-research.md). Changes record will own implementation and verification evidence. Parent continues automatically to `rpi-implement`; no exceptional action required.

## Goals

* Recover ordinary browser lyric requests without loosening factual or safety checks.
* Give honest, non-blaming failure messages when recovery cannot pass.

## Scope and Non-Goals

Local lyric prompt, writer, browser backend error reporting, existing tests and directly related docs. No frontend redesign, deployment, live paid calls, schema changes, infrastructure work or unrelated cleanup.

## Functional Requirements

* FR-001: Generated prose may use ordinary invitations and non-factual musical imagery; invented factual offers, availability, contact details, prices and guarantees remain ungrounded.
* FR-002: After grounding rejection, a feasible conservative final browser candidate preserves exact CTA, brand count and meter and still passes independent language, grounding, risk and both screening gates.
* FR-003: Exhaustion is a temporary service failure, not a request to fix the user's description; detailed internal reasons stay in diagnostics. Fixed-input validation remains actionable.

## Non-Functional Requirements

* NFR-001: At most four candidate attempts; no larger model/safety allowance, no retry around refusal or missing safety evidence.
* NFR-002: A representative matrix of short/normal CTA, zero/one/two CTA brand occurrences and multiword/pronunciation-overridden brands recovers from repeated model grounding failures when the independent assessor approves a claim-free invitation. Guardrail failures remain blocked.
* NFR-003: Existing API targeted tests and typecheck/build pass. No new dependency or generated source target.

## Risks and Open Questions

| Priority | Type | Risk | Affected work | Next action | Owner |
|----------|------|------|---------------|-------------|-------|
| M | risk | Independent model may still reject a valid invitation | P01-T01 | Calibrate prompt; do not bypass the verdict; disclose live performance limit | implementation |
| M | risk | Brand/CTA constraints can make recovery infeasible | P01-T01 | Validate every candidate locally and retain ordinary final generation if none fits | implementation |

## Sources

Research C1-C6. Quick docs search found no named BRD, PRD or ADR; direct user request and current service contract govern this bounded defect.

## Critique Disposition

* Setting: standard, initial-pass default
* Status: Complete
* Output: [.copilot-tracking/reviews/plans/2026-11-28/lyric-reliability-plan-critique.md](../../reviews/plans/2026-11-28/lyric-reliability-plan-critique.md)
* Verdict: Pass; no findings
* Residual risk accepted: live model acceptance rate remains unmeasured; independent rejection is retained.

## Artifact Self-Check

Summary, direction, requirements, task goals/dependencies, test ownership and maximum additions, removals, canonical targets, map and runtime boundaries checked. No human-signature gate applies to local implementation. Diagram textual structure checked; light/dark rendered preview not performed. Initial critique complete; no blocking findings.

## Follow-Up Items

* None

## Handoff

Authoritative handoff: Planning Readiness and Next Step.
