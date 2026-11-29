<!-- markdownlint-disable-file -->
# Review: Natural vocal

## Executive Summary

Initial standard full-task acceptance review Complete; assessed outcome Defects found. Core production routing and focused signal checks are sound. Boundary pitch detection and fair audition levels need localized correction. Perceived naturalness remains unassessed without listening.

## What You May Not Know

The public `vocoded` label now denotes a source-waveform treatment, not the legacy carrier effect.

## Findings and Proposed Routes

<!-- rpi:review id=RV-001 -->
### RV-001 [Medium]: Pitch-search endpoints are excluded

* Related scope: FR-002, P01-T01.
* Expected behavior: documented 70-500 Hz tracking includes endpoint-near voices.
* Observed behavior: `voiced_period` examines only correlation indices 1 through length-2. At approximately 70 Hz the strongest peak is near lag 344, the excluded last index. At 500 Hz lag 48 is excluded, allowing a multiple-period peak instead.
* Impact: voiced pitch may remain dry or be misidentified near range boundaries.
* Resolution condition: first/last valid peaks considered with bounded interpolation; focused endpoint cases establish melodic output and suppress source F0.
* Proposed destination: rpi-implement via new P02 planning phase.

<!-- rpi:review id=RV-002 -->
### RV-002 [Medium]: Audition levels confound quality comparison

* Related scope: FR-003, P01-T03.
* Expected behavior: comparison should help judge voice quality, not reward louder playback.
* Observed behavior: brief-001 isolated before/after RMS is -30.78/-24.29 dBFS despite equal peak normalization, in renders/natural-vocal-20261129/manifest.json.
* Impact: the 6.5 dB difference can bias subjective preference.
* Resolution condition: attenuate each louder member to the lower RMS for its pair, retain finite non-clipping output, record and verify matched RMS within 0.05 dB.
* Proposed destination: rpi-implement via P02; regenerate stale comparisons after the pitch correction.

## Parent Decision Record

### Current Disposition

RD-001 through RD-009: agent-owned; walkthrough skipped-auto; execution Complete; final outcome Conformant for the implemented signal-processing scope. RV-001/002 resolved by localized P02 validation, without a repeated review. Listening remains unassessed.

### Decision History

| Event | Subject | Source | Value | Rationale |
|---|---|---|---|---|
| RD-001 | Participation | user/automatic parent | agent-owned | Confirmed end-to-end direction |
| RD-002 | Walkthrough | agent | skipped-auto | No retained decisions |
| RD-003 | Execution/outcome | agent | Complete / Defects found | Endpoint and audition issues established |
| RD-004 | RV-001 | agent | accepted; Plan P02 then Implement | Boundary tracking is within scope |
| RD-005 | RV-002 | agent | accepted; Plan P02 then Implement | Fair audition requires matched levels |
| RD-006 | Continuation | automatic parent | P02 selected, required in-scope | Localized endpoint and level fixes, no repeated review |
| RD-007 | RV-001 | automatic parent | resolved | Endpoint cases pass in 102-case suite; API/root checks passed |
| RD-008 | RV-002 | automatic parent | resolved | Fresh three-brief manifest; decoded level matching within 0.05 dB and no clipping |
| RD-009 | Outcome/continuation | automatic parent | Conformant; session acceptance supported | Scope implemented and objectively verified; no repeated review, perceived naturalness left to audition |

## Validation Evidence

100 audio tests, API typecheck/build and root typecheck passed. Three local comparison briefs rendered in under one second per processing pair, no paid calls.

## Risks, Blockers, and Residual Work

Listening is pending; no natural-singing or distribution attestation.

## Review Record

### Scope and Evidence

Task natural-vocal, date 2026-11-29, full P01, standard default. Review execution: Complete. Helpers: none.
Plan .copilot-tracking/plans/2026-11-29/natural-vocal-plan.md; critique .copilot-tracking/reviews/plans/2026-11-29/natural-vocal-plan-critique.md; changes .copilot-tracking/changes/2026-11-29/natural-vocal-changes.md; research .copilot-tracking/research/2026-11-29/natural-vocal-research.md.

### Opening Review State

Compare FR-001/002/003 and NFR-001/002 against DSP, render integration, tests, docs and audio manifest. Read-only review; source quality judgment is limited to signal behavior and documented technique.

### Acceptance and Change Coverage

| Scope | Evidence | Assessment |
|---|---|---|
| FR-001, P01-T02 | render uses `pitch_vocal`; integration PCM comparison passes | Met |
| FR-002, P01-T01 | pure-tone/noise/mixed tests and unchanged spoken output | Met except RV-001 documented endpoints |
| FR-003, P01-T03 | three existing speech briefs, source hashes, local renders and candid limitations | RV-002 audition levels |
| NFR-001 | 100 tests, API build/typecheck, root typecheck, PCM writes | Met |
| NFR-002 | pitch tests and three pair renders below one second | Met for tested sources |
| PC-001 | mixed harmonic/noise transition test | Resolved |
| Follow-ups/business alignment | no extra work or business sources | No drift |

### Critique and Follow-Up Assessment

PC-001 transition evidence added and passed. No business alignment entries, provider changes or deployment.

### Reviewer Self-Check

All material requirements, markers, validation and scope changes assessed. No source/plan mutation or validation execution during review. Listening is explicitly unassessed.
