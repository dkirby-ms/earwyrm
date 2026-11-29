<!-- markdownlint-disable-file -->
# RPI Changes: Natural vocal

## Metadata

Task ID: natural-vocal. Date: 2026-11-29.
Plan: [.copilot-tracking/plans/2026-11-29/natural-vocal-plan.md](../../plans/2026-11-29/natural-vocal-plan.md).

## Execution Status

Complete; full plan P01/P02 and all five tasks checked. No remaining active work.

## Execution Summary

Implement source-waveform pitch resynthesis, production routing and same-input audio evidence.

### P01-T03: Persisted three-brief auditions

[renders/natural-vocal-20261129/manifest.json](../../../renders/natural-vocal-20261129/manifest.json) records three existing stock-voice speech sources, hashes and four WAVs each: before/after isolated vocal and same-bed mix. No Speech/model calls. Render time 0.60-0.71 seconds per pair; 53-55% of active speech samples changed, showing actual resynthesis rather than a success-shaped no-op. Each file is 30 seconds, finite PCM and -1 dBFS peak. RMS is recorded; independent peak normalization is disclosed, not claimed to be loudness matching. Scratch script removed.
Listening and source rights remain pending; comparison is not a natural-singing or distribution attestation.

## Completed Work

### P01-T01: One voiced pitch, preserved unvoiced speech

Added `pitch_vocal` in [apps/api/src/dsp.ts](../../../apps/api/src/dsp.ts), using tracked waveform grains and aligned note periods, retaining unvoiced portions and source immutability. Legacy `vocode` remains available.
Focused tests in [apps/api/tests/creative-audio.test.ts](../../../apps/api/tests/creative-audio.test.ts): six cases passed, including original-F0 suppression, up/down/octave-folded targets, harmonic-rich voiced/noise transitions, silence/noise preservation and invalid-input rejection.
Voiced grain gaps use silence, not leaked dry voice. Boundary transitions use a five-millisecond crossfade.

## Implementation-Time Plan Updates

P02 appended after initial Review for pitch-search endpoints and matched-level auditions. No architecture or public contract change. Original Review evidence stays immutable; local fixes will be validated without another review.

### P01-T02: Production renders use the source voice

[apps/api/src/render.ts](../../../apps/api/src/render.ts) now passes aligned vocal notes to `pitch_vocal`. Public `vocoded` names, the spoken output, score/timing, and provider requests are unchanged. [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md) explains the technique and limitations.
The existing committed-render integration test compares exported PCM with the actual retuning path, and separately verifies unchanged spoken PCM.

## Business Alignment

* None

## Validation Record

* Passed: all 100 cases in `npm run test --workspace @earwyrm/api -- tests/creative-audio.test.ts`.
* Passed: `npm run typecheck --workspace @earwyrm/api`.
* Passed: `npm run build --workspace @earwyrm/api`.
* Passed: `npx tsc --noEmit`.
* Passed: three-brief comparison renders, source provenance, finite non-clipping PCM, same duration and render time below five minutes.
* P02-T01 passed: all 102 audio tests, including 70/500 Hz endpoint targets, API typecheck/build and root typecheck. Endpoint correlations now participate without out-of-range interpolation. RV-001 resolution established.
* P02-T02 passed: all three comparison pairs regenerated after the source correction; decoded solo/mix PCM RMS differs by at most 0.05 dB, finite output and peaks at most -1 dBFS. Processing pairs took 0.59-0.74 seconds. Manifest includes revised hashes, peak/RMS and attenuation gains. RV-002 resolution established; temporary script removed.

## Pre-Review Reconciliation

Ready: full-plan markers checked, completed entries and tests current; no business source divergences or required blockers.

## Blockers

None.

## Remaining Work

None.

## Follow-Up Items

None.

## Return-to-Caller State

Automatic parent; full-plan implementation complete and ready for initial acceptance and refinement Review.
Initial Review completed; accepted RV-001/002 are resolved by P02 validation without a repeated review. Human listening remains pending; no perceived-naturalness or distribution approval claimed.
