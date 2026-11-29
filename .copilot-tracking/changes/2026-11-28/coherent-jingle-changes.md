<!-- markdownlint-disable-file -->
# RPI Changes: Coherent short jingle

## Metadata

* Task ID: coherent-jingle
* Related plan: [.copilot-tracking/plans/2026-11-28/coherent-jingle-plan.md](../../plans/2026-11-28/coherent-jingle-plan.md)
* Implementation date: 2026-11-28

## Execution Status

* Status: Complete for the full implementation plan.
* Declared invocation scope: full plan.
* Completed scope markers: P01, P01-T01, P02, P02-T01.
* All remaining active-plan markers: none.

## Execution Summary

Implement the versioned grammar, then create and validate a local sample. No paid call or deployment.

## Completed Work

### Shared-hook version-two jingles

* Related task: P01-T01.
* Files: [apps/api/src/score_dsl.ts](../../../apps/api/src/score_dsl.ts), [apps/api/src/score_cloud.ts](../../../apps/api/src/score_cloud.ts), [apps/api/src/lyrics.ts](../../../apps/api/src/lyrics.ts), [apps/api/src/melody_service.ts](../../../apps/api/src/melody_service.ts), [apps/api/src/render.ts](../../../apps/api/src/render.ts), [apps/api/src/web_app.ts](../../../apps/api/src/web_app.ts), affected existing creative and web integration tests.
* Behavior: stored v1 stays unchanged; new provider outputs require v2. Stress-aware phrases retain all labels and rests. Triads, chord-tone bass, shared guide/voice hook, bounded vocal register and dominant/tonic ending replace independent competing patterns. Both provenance writers retain the actual version; history screening is preserved.
* Validation: API typecheck passed. Combined creative runner had 237 pass and one off-grid assertion fixture failure; the corrected sparse case and all three v1/v2 fractional-tempo final-mix cases then passed. Initial function-placement/import and prompt assertion errors were corrected before this completion. Final combined rerun follows P02.

### Original short Cedar Loop sample

* Related task: P02-T01.
* Files: [scripts/render_jingle_sample.ts](../../../scripts/render_jingle_sample.ts), [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md), [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md).
* Behavior: a local command validates the two original lines, expands the authored v2 score and writes the full jingle, isolated lead, MIDI, score, timing and manifest. Existing output directories are never overwritten. No simulated singing or cloud call.
* Deliverables: [renders/coherent-jingle-20261128/](../../../renders/coherent-jingle-20261128/).
* Validation: 16 seconds at 120 BPM; zero chord clashes/lead overlaps; intro hook recalled; actual pad notes match metadata; two vocal duration variants; peak -1 dBFS, RMS -16.185 dBFS; similarity 0.5714 below 0.85. Human listening and rights approval remain pending.

## Implementation-Time Plan Updates

None yet.

## Business Alignment

* None; no BRD/PRD/ADR is cited.

## Validation Record

| Check | Scope | Status | Evidence |
|---|---|---|---|
| Creative tests | Compiler/provider/render | Passed | 238 tests passed in final combined runner |
| Web compose integration | Saved score through final mix | Passed | Three v1/v2 fractional-tempo cases; exact backing/MIDI, version provenance and both voice mixes |
| Typecheck/build | Workspaces and sample script | Passed | `npm run typecheck && npm run build` |
| Sample | Actual WAV/MIDI and musical properties | Passed | `npx tsx scripts/render_jingle_sample.ts`; manifest records checks |
| Persisted deliverables | Full WAV, isolated melody and MIDI | Passed | Follow-up read-only check: both saved WAVs are exactly 16-second mono 24 kHz PCM16, non-silent/unclipped; MIDI header valid |
| Whitespace | Scoped changes | Passed | `git diff --check` |
| Human listening | Subjective sample quality | Passed | User feedback on 2026-11-29: "it sounds fine"; not a claim about every future output or commercial rights |

## Pre-Review Reconciliation

Plan markers and entries current; engineering validation passes and no active implementation item remains. Ready for acceptance and refinement reviews, with human listening explicitly pending.

## Blockers

None for implementation.

## Remaining Work

None in the implementation plan.

## Follow-Up Items

* None.

## Return-to-Caller State

Complete full-plan execution. Standard critique completed with PC-001/PC-002 resolved. Acceptance review Complete/Conformant after user audition on 2026-11-29; refinement Complete/Clean. Engineering checks pass; no new telemetry emitter or business-source deviation. Local task complete, with no new implementation phase selected. Commercial rights approval remains separate.
