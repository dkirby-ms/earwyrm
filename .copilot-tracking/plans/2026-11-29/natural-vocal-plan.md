<!-- markdownlint-disable-file -->
# RPI Plan: Natural vocal

## Task Metadata

Task ID and slug: natural-vocal. Date: 2026-11-29.

## Executive Summary

Replace the production carrier-plus-dry effect with pitch-synchronous resynthesis of the original voice. Keep note timing, audible octave folding and the spoken alternative. Add focused pitch, consonant, bounds and integration checks plus reusable comparison audio.
Planning complete and ready after one standard critique and its transition-test correction. Objective signal checks can establish removal of doubling; listening determines perceived naturalness.
Initial Review identified endpoint detection and audition-level corrections; P02 appends localized required follow-up without another critique or review.

### What You May Not Know

The existing low-frequency retention test protects the legacy effect. It remains valid for that function, but is not a requirement for the new treatment. Retuning speech is not genuine singing.

## Phase Checklist

### Before

```mermaid
flowchart LR
  accTitle: Before vocal rendering
  accDescr: Render mixes a vocoder carrier and original speech over the bed.
  subgraph R["apps/api/src/render.ts"]
    render["render_brief (changed P01)"]
  end
  subgraph D["apps/api/src/dsp.ts"]
    legacy["vocode"]
    mixer["mix"]
  end
  render -->|uses| legacy
  render -->|uses| mixer
  classDef changed stroke-width:3px
  class render changed
```

### After

```mermaid
flowchart LR
  accTitle: After coherent vocal rendering
  accDescr: Render retunes source waveform grains to aligned notes and mixes the one voice over the bed.
  subgraph R["apps/api/src/render.ts"]
    render["render_brief: chooses retuned voice (changed P01)"]
  end
  subgraph D["apps/api/src/dsp.ts"]
    pitched["pitch_vocal: retunes voiced grains including endpoints (new P01, changed P02)"]
    mixer["mix"]
  end
  render -->|uses| pitched
  render -->|uses| mixer
  classDef changed stroke-width:3px
  classDef new stroke-dasharray:6 4,stroke-width:2px
  class render changed
  class pitched new
```

Arrows indicate calls. P01 changes the render's vocal choice and adds one DSP helper, leaving mixing and the spoken path unchanged. Diagrams are structurally checked; rendered theme preview is not required for this audio change.

<!-- rpi:phase id=P01 -->
### [x] P01: Establish one pitched source voice

Goals:
* Retune the original voiced waveform rather than layer carrier and dry speech; prove bounded behavior and provide auditions.

Dependencies:
* Completed research C1-C4, W2

Changes in the map: `pitch_vocal` is new; `render_brief` selects it.

<!-- rpi:task id=P01-T01 -->
#### [x] P01-T01: Resynthesize aligned source voice

Goals:
* Voiced intervals follow the existing note pitch while unvoiced detail remains intact.

Requirements:
* FR-001, FR-002, NFR-001, NFR-002
* Suppress the original 200 Hz component to below 0.02 amplitude while producing at least 0.1 amplitude at MIDI 60 on a 0.2-amplitude pure-tone fixture; test upward and downward targets.
* Noise-only and silence remain unchanged; changing notes preserves sample count; reject nonfinite audio, invalid pitches, overlap and out-of-buffer timing.
* PC-001: include mixed voiced/noise/voiced and harmonic-rich fixtures in the existing test budget; preserve the unvoiced interior and bound transition discontinuities.

Details:
* Use source pulse detection and windowed overlap-add, with explicit voiced/unvoiced handling. Work note-by-note, fold audible notes like `vocal_carrier`, preserve original caller buffers. Grain weights must not amplify tiny boundary denominators.
* Canonical target is [apps/api/src/dsp.ts](../../../apps/api/src/dsp.ts); no generated files or dependencies. Retain `vocode` as a legacy effect. Existing `peak` rejects nonfinite samples.
* Test owner: [apps/api/tests/creative-audio.test.ts](../../../apps/api/tests/creative-audio.test.ts). Remove no tests; add at most four focused parameterized tests. Semantic tests cover pitch, consonants/bounds and validation; regression checks retain the existing effect and fitting behavior.

References:
* [.copilot-tracking/research/2026-11-29/natural-vocal-research.md](../../research/2026-11-29/natural-vocal-research.md): C1-C3, W2
* [apps/api/src/dsp.ts](../../../apps/api/src/dsp.ts): validation, carrier octave policy

Dependencies:
* None

<!-- rpi:task id=P01-T02 -->
#### [x] P01-T02: Route production vocals through source resynthesis

Goals:
* New `vocoded` outputs contain the retuned source; spoken outputs and cost/timing contracts remain unchanged.

Requirements:
* FR-001, FR-002, FR-003, NFR-001
* Renderer passes aligned notes; an existing render test verifies the chosen treatment, not only output labels.

Details:
* Change [apps/api/src/render.ts](../../../apps/api/src/render.ts), update [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md). No new telemetry emitters, APIs or flags. Preserve output labels for clients.
* Extend one existing render test if possible; maximum one added integration case.

References:
* [apps/api/src/render.ts](../../../apps/api/src/render.ts): aligned `melody`, `modulator` and current `outputs`

Dependencies:
* P01-T01

<!-- rpi:task id=P01-T03 -->
#### [x] P01-T03: Validate and persist audio comparisons

Goals:
* Automated checks establish signal behavior; existing speech gives the user a reusable before/after audition without paid requests.

Requirements:
* FR-003, NFR-001, NFR-002
* Run `npm run test:api -- --run tests/creative-audio.test.ts` via workspace-native selector if forwarding differs, API typecheck/build and root TypeScript check covering render tooling.
* Compare at least three saved speech briefs, both isolated vocals and the same backing mix, with per-file source provenance, peak/RMS, duration and render time.

Details:
* Use saved aligned PCM and alignment notes under [renders/20261112T152159Z-97981b2c](../../../renders/20261112T152159Z-97981b2c). Comparison artifacts under `renders/natural-vocal-20261129`; reuse source PCM only, no provider calls. Old and new compare the same current timing/carrier policy and same bed.
* Scratch generation script stays in tracking and is removed after successful generation. Record listening as pending, not automatically passed.

References:
* [apps/api/src/speech.ts](../../../apps/api/src/speech.ts): `decode_pcm`
* [apps/api/tests/creative-audio.test.ts](../../../apps/api/tests/creative-audio.test.ts): test conventions

Dependencies:
* P01-T01, P01-T02

<!-- rpi:phase id=P02 -->
### [x] P02: Correct tracked endpoints and fair auditions

Goals:
* Resolve RV-001/002 without changing architecture or public contracts.

Dependencies:
* P01 and initial acceptance Review

Changes in the map: `pitch_vocal` endpoint tracking is corrected; comparison outputs use matched levels.

<!-- rpi:task id=P02-T01 -->
#### [x] P02-T01: Include pitch-search endpoints

Goals:
* Voice fundamentals at 70 and 500 Hz receive the intended melodic pitch.

Requirements:
* FR-001, FR-002, NFR-001, NFR-002; RV-001
* Expand the existing pitch fixture with 70/500 Hz sources targeting MIDI 48/67 respectively; verify target amplitude above 0.08 and source component below 0.02. Keep the original 200 Hz fixture's 0.1 threshold.

Details:
* Include endpoint correlations without extrapolating interpolation past the search range. Run the full creative-audio selector, API typecheck/build and root typecheck again.

References:
* [.copilot-tracking/reviews/logs/2026-11-29/natural-vocal-review.md](../../reviews/logs/2026-11-29/natural-vocal-review.md): RV-001
* [apps/api/src/dsp.ts](../../../apps/api/src/dsp.ts): `voiced_period`

Dependencies:
* P01-T01

<!-- rpi:task id=P02-T02 -->
#### [x] P02-T02: Refresh matched-level comparison audio

Goals:
* Audition quality without a loudness bias using the corrected implementation.

Requirements:
* FR-003, NFR-001, NFR-002; RV-002
* Each before/after pair RMS differs by at most 0.05 dB after PCM decoding; peak at most -1 dBFS. Attenuate only, never amplify into clipping.

Details:
* Regenerate the same three-brief solo/mix pairs; update provenance, measurements, hashes and normalization disclosure. No extra permanent scripts or paid calls.
* Changes after Review are validated without a repeat review because they are confined to accepted finding targets.

References:
* [.copilot-tracking/reviews/logs/2026-11-29/natural-vocal-review.md](../../reviews/logs/2026-11-29/natural-vocal-review.md): RV-002
* [renders/natural-vocal-20261129/manifest.json](../../../renders/natural-vocal-20261129/manifest.json): current evidence invalidated by endpoint change

Dependencies:
* P02-T01

## User Decisions and Requirements

User requests a more natural, blended vocal and authorizes end-to-end automatic work. Decisions are agent-owned.
Agent selects note-driven source waveform resynthesis based on research C1-C4 and W2. No provider change or paid requests; preserve public variant names.

## Planning Readiness and Next Step

Complete and Ready. Standard critique complete; PC-001 resolved in P01-T01 requirements. No material decision blockers. Automatic parent proceeds to Implement.
P02 is ready from accepted RV-001/002 evidence; no new research or critique is needed.
Plan: .copilot-tracking/plans/2026-11-29/natural-vocal-plan.md.
Changes record: .copilot-tracking/changes/2026-11-29/natural-vocal-changes.md.

## Goals

One coherent pitched voice rather than competing talker and carrier, preserving words and timing.

## Scope and Non-Goals

Local DSP, render integration, targeted tests, directly related rendering docs and audio comparisons. No deployment, paid generation, voice cloning, unrelated accompaniment or genuine singing-model integration.

## Functional Requirements

* FR-001: Replace the production two-pitch treatment with one source-waveform melodic voice.
* FR-002: Preserve aligned timing, sample count, audible octave policy, consonants, source immutability and the spoken path.
* FR-003: Document limitations and provide same-input comparison audio without claiming subjective acceptance.

## Non-Functional Requirements

* NFR-001: Finite non-clipping exported audio, invalid input errors, API typecheck/build and focused tests pass.
* NFR-002: New processing completes below five minutes per existing brief, with measured pitch suppression and target amplitude as defined in P01-T01.

## Risks and Open Questions

| Risk | Work | Resolution |
|---|---|---|
| Pitch tracking errors, breathy or noisy speech | P01-T01 | Bound pitch range, verify up/down targets and unchanged noise; record limitations |
| Extreme octave shifts or cuts can sound unnatural | P01-T03 | Existing folding preserved, comparisons and listening pending |

## Dependencies

Existing typed PCM, note timings, local Node tooling and three saved speech sources.

## Sources

* [.copilot-tracking/research/2026-11-29/natural-vocal-research.md](../../research/2026-11-29/natural-vocal-research.md): established cause and alternatives
* [apps/api/src/dsp.ts](../../../apps/api/src/dsp.ts): legacy effect and signal validation
* [apps/api/src/render.ts](../../../apps/api/src/render.ts): production integration

## Critique Disposition

Standard, initial default; Complete, initial verdict Revise. PC-001 [Medium] resolved by mixed waveform and harmonic-rich test requirements in P01-T01; direct planner correction. No other findings.
Latest critique: [.copilot-tracking/reviews/plans/2026-11-29/natural-vocal-plan-critique.md](../../reviews/plans/2026-11-29/natural-vocal-plan-critique.md). No second critique required.

## Artifact Self-Check

Checked phase/task requirement coverage, bounded additions/removals, stable IDs, ownership, decisions, risks and source references. Quick docs search found no PRD/BRD/ADR source for this task; user request and research govern.

## Follow-Up Items

* None

## Handoff

Parent proceeds automatically to Implement; plan and critique gates complete.
