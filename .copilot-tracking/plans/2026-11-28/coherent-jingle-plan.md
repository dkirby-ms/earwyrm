<!-- markdownlint-disable-file -->
# RPI Plan: Coherent short jingle

## Task Metadata

* Task ID: coherent-jingle
* Task slug: coherent-jingle
* Plan date: 2026-11-28

## Executive Summary

Improve new AI-score jingles with a version-two musical grammar and produce an original Cedar Loop Bike Repair sample. New scores share a monophonic hook between lead and voice, use actual voiced triads and chord-tone melody, allocate stressed syllables in rhythmic phrases, and finish on tonic. Preserve saved version-one scores and existing artifact continuity. Planning, implementation and both standard reviews are complete; both Medium critique findings are resolved. Subjective acceptance awaits user audition.

### What You May Not Know

The local sample can be an instrumental guide with lyrics without paid inference. It cannot establish natural singing or subjective listener approval.

## Phase Checklist

### After

```mermaid
flowchart LR
  subgraph provider["Score provider"]
    prompt["New-score v2 request: compact hook and rhythm<br/>changed P01"]
  end
  subgraph compiler["Score compiler and lyrics"]
    timing["Stress-aware phrase slots<br/>changed P01"]
    music["Shared hook, voiced harmony and cadence<br/>changed P01"]
  end
  subgraph output["Existing render and persistence"]
    render["MIDI and PCM renderer"]
    provenance["Actual score version<br/>changed P01"]
  end
  subgraph demo["Local sample"]
    sample["Cedar Loop authored score and render command<br/>new P02"]
  end
  prompt -->|supplies score| timing
  timing -->|supplies slots| music
  music -->|supplies notes| render
  music -->|supplies version| provenance
  sample -->|uses| timing
  sample -->|uses| music
  sample -->|uses| render
  classDef changed stroke-width:3px
  classDef new stroke-dasharray:6 4,stroke-width:2px
  class prompt,timing,music,provenance changed
  class sample new
```

The existing path stays connected. P01 changes its versioned musical interpretation; P02 uses that same compiler and renderer for an original sample.

<!-- rpi:phase id=P01 -->
### [x] P01: Establish a coherent versioned jingle grammar

Goals:
* New AI scores form short melodic phrases with compatible harmony and a final tonic, while v1 retains its exact interpretation.

Dependencies:
* Research C1-C10 and user authorization.

Changes in the map: v2 provider request, stress-aware timing, musical compiler and actual-version provenance.

<!-- rpi:task id=P01-T01 -->
#### [x] P01-T01: Version the score and establish musical behavior

Goals:
* New scores produce a common hook, complete rhythmic lyric phrases, real chords and a bounded vocal contour.

Requirements:
* FR-001 through FR-005; NFR-001 through NFR-003.

Details:
* Preserve v1 parsing/compilation/timing and its exact tests. Add v2 as an explicit score version with the same compact shape; strict cloud requests use v2 only, while stored/injected v1 remains valid.
* Reuse pronunciation lookup to expose ordered primary/secondary stress alongside existing syllable labels, without guessing unknown words.
* V2 phrases start on bar boundaries at or after second 3, occupy the available bars before the final cadence and include at least one eighth-note rest per line. Allocate bounded durations with stress and phrase-ending accents. Reject density that cannot fit, with the existing RangeError path.
* Use actual triad voicing, chord-compatible bass/melody, no lead counterline against vocals, phrase-opening hook recall and a final tonic. Clip sounded notes at harmony boundaries. Keep vocals within MIDI 48-67 so playback does not octave-fold the new contour.
* V2 model track events must not overlap within a role; hook must have at least two distinct degrees. The compiler owns deterministic grammar, not full-song sections.
* Preserve existing similarity screening and error behavior. It does not approve musical quality. Shared guide/lead notes must include at least eight events even for the minimum three-note hook and sparse model lead; cover that boundary in a focused test (PC-001).
* Record the input score version and matching generator identity instead of hard-coded v1 provenance. Carry optional actual score version in `CompositionResult` for legacy recovery, and use it in both [apps/api/src/melody_service.ts](../../../apps/api/src/melody_service.ts) and [apps/api/src/render.ts](../../../apps/api/src/render.ts) provenance. Cover v2 durable and final-mix metadata in an existing integration case (PC-002).
* Tests owned by [apps/api/tests/creative-audio.test.ts](../../../apps/api/tests/creative-audio.test.ts) and [apps/api/tests/creative-lyrics.test.ts](../../../apps/api/tests/creative-lyrics.test.ts): maximum 6 new focused cases plus narrow existing-case updates. Remove none. Canonical tests exercise generated notes and provider schema, not snapshots of implementation constants.

References:
* [apps/api/src/score_dsl.ts](../../../apps/api/src/score_dsl.ts): score schema, timing, compiler.
* [apps/api/src/score_cloud.ts](../../../apps/api/src/score_cloud.ts): strict provider prompt.
* [apps/api/src/lyrics.ts](../../../apps/api/src/lyrics.ts): pronunciation authority.
* [apps/api/src/melody_service.ts](../../../apps/api/src/melody_service.ts): durable provenance.
* [.copilot-tracking/research/2026-11-28/coherent-jingle-research.md](../../research/2026-11-28/coherent-jingle-research.md): findings and C1-C10.

Dependencies:
* None beyond existing packages.

<!-- rpi:phase id=P02 -->
### [x] P02: Write, render and verify the short sample

Goals:
* Deliver a playable, reproducible short Cedar Loop jingle with written lyrics and auditable engineering evidence.

Dependencies:
* P01.

Changes in the map: authored sample score and local render command using the changed compiler.

<!-- rpi:task id=P02-T01 -->
#### [x] P02-T01: Produce the sample and document validation

Goals:
* An original short hook can be reopened as WAV/MIDI and regenerated through the new compiler.

Requirements:
* FR-006; NFR-001 through NFR-004.

Details:
* Add one local sample command in `scripts/render_jingle_sample.ts`, with the compact authored v2 score and two short Cedar Loop lyrics. Reuse `load_inputs`, lyric verification, `score_lyric_timing`, `compile_score`, `render_backing`, MIDI/PCM writers and JSON helper. No local database or fake speech provider needed.
* Save requested durable deliverables under `renders/coherent-jingle-20261128/`: sample WAV, MIDI, original compact score, expanded notes/timing, lyrics and a manifest with measured structure and separate pending human-listening status. Preserve existing paths; refuse overwrite.
* Sample melody guide uses the exact vocal notes; clearly label it instrumental rather than sung.
* Update [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md) and [docs/audio-poc/web-app.md](../../../docs/audio-poc/web-app.md) only where they describe the changed score behavior and regeneration.
* Run the combined creative-audio/creative-lyrics tests and score-compose web integration selector, then API/root typechecking and workspace build. Expand selectors only if failures require it.
* Verify actual sample duration, finite/non-silent/unclipped PCM, non-overlapping lead, played/recorded triad agreement, chord-tone compatibility, rhythmic variation, repeated hook and tonic ending. These measured checks must fail on violations rather than output success-shaped defaults.

References:
* [apps/api/src/backing.ts](../../../apps/api/src/backing.ts): renderer.
* [apps/api/src/render.ts](../../../apps/api/src/render.ts): fixture and JSON helpers.
* [docs/audio-poc/advertiser-briefs.json](../../../docs/audio-poc/advertiser-briefs.json): Cedar Loop facts.
* [docs/audio-poc/rendering.md](../../../docs/audio-poc/rendering.md): sample and listening disclosure.

Dependencies:
* P01-T01.

## User Decisions and Requirements

### Confirmed User Direction

* Address melody and dissonance challenges and actually write a short jingle, not a full song.
* Improve the generator and produce a playable sample using an existing repository synthetic advertiser brief.
* Handle it end to end.

### Planning Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Rationale and evidence | Impact |
|---|---|---|---|---|---|
| D1 | Preserve v1; request v2 for new scores | Selected | Agent | Research C8-C9 | Compatibility boundary |
| D2 | Shared hook, consonant harmony and phrase timing | Selected | Agent | Research C2-C5 | Musical compiler |
| D3 | Original local instrumental guide, lyrics and MIDI | Selected | Agent | Research C7-C10 | No paid calls |

## Planning Readiness and Next Step

| Field | Record |
|---|---|
| Execution and readiness | Complete; Ready, both Medium critique findings resolved |
| Decision participation | agent-owned; user end-to-end selection |
| Blockers | None for local work |
| Relevant research | [.copilot-tracking/research/2026-11-28/coherent-jingle-research.md](../../research/2026-11-28/coherent-jingle-research.md) |
| Plan | .copilot-tracking/plans/2026-11-28/coherent-jingle-plan.md |
| Changes-record role | `.copilot-tracking/changes/2026-11-28/coherent-jingle-changes.md` will hold implementation evidence |
| Latest critique | [.copilot-tracking/reviews/plans/2026-11-28/coherent-jingle-plan-critique.md](../../reviews/plans/2026-11-28/coherent-jingle-plan-critique.md); original Revise, both planner-owned findings resolved |
| Next action | Local task complete; user accepted the sample audition on 2026-11-29 |

## Goals

Produce a recognizable short hook with compatible backing, deliberate rhythm and a resolving ending.

## Scope and Non-Goals

Local score compiler, new-score prompt, version provenance, pronunciation reuse, focused tests, related docs and sample rendering. No deployment, full-song engine, unrelated UI, extra paid model passes or natural-singing claims.

## Functional Requirements

* FR-001: Stored v1 scores retain existing parsing, pitches, timing and artifact recovery; new provider requests require v2.
* FR-002: V2 melody is monophonic, uses one recognizable hook for lead and voice, recalls its opening in lyric phrases and does not introduce an independent counterline during vocals.
* FR-003: V2 pads play the triads reported as harmony; bass/melody are chord-compatible while sounding and finish on tonic, with dominant-to-tonic harmonic closure.
* FR-004: Complete syllables occupy deliberate bar-aligned rhythmic phrases with stress-sensitive accents and audible interphrase rests; unfit lyrics fail explicitly.
* FR-005: Actual score version is recorded and vocal pitches remain within MIDI 48-67.
* FR-006: Produce one original short Cedar Loop instrumental guide with exact lyrics, compact score, expanded notes/timing, WAV and MIDI, using the changed compiler.

## Non-Functional Requirements

* NFR-001: No deployment, paid calls, secrets, new packages or unrelated behavior changes. Existing saved WAVs are immutable.
* NFR-002: Deterministic score expansion; strict schema and explicit failures; no overlapping v2 track events or constant hook.
* NFR-003: Sample and new tests demonstrate repeated hook, at least two distinct melody pitches, varied note durations, chord-tone membership for all sounding melodic events, matching pad metadata, final tonic and supported 8-12 bar duration (under 20 seconds for the sample).
* NFR-004: Playable sample PCM is finite, non-silent and unclipped; focused tests, typecheck and build pass. Human listening approval remains explicitly pending until an audition, not inferred from numerical checks.

## Risks and Open Questions

| Priority | Risk | Affected work | Resolution or next action | Owner |
|---|---|---|---|---|
| High | Human subjective quality cannot be inferred from tests | P02-T01 | User auditions output; report pending instead of claiming usable | User |
| Medium | Dense lyrics or fractional tempo affect phrase fit | P01-T01 | Cases across 100/120/140 BPM, dense rejection and complete label coverage | Implementation |
| Medium | Similarity can reject a simple hook | P02-T01 | Screen original authored sample and revise musical score if rejected; never bypass screen | Implementation |
| Medium | Consonant grammar can sound predictable | P01-T01 | Rhythmic variation, hook recall and cadence; audition remains necessary | User |

## Dependencies

Existing Node/TypeScript, dictionary, MIDI/PCM and oscillator helpers. No additional package planned.

## Sources

* [.copilot-tracking/research/2026-11-28/coherent-jingle-research.md](../../research/2026-11-28/coherent-jingle-research.md): C1-C10 and D3-D5
* BRD/PRD/ADR quick search: none supplied or found. User request is the functional authority.

## Critique Disposition

* Setting: standard, initial-pass default.
* Status: Complete.
* Output: `.copilot-tracking/reviews/plans/2026-11-28/coherent-jingle-plan-critique.md`.
* Execution: Complete; original verdict Revise (0 Critical, 0 High, 2 Medium).
* PC-001: resolved by P01's explicit eight-note lead/guide invariant and sparse-lead test.
* PC-002: resolved by optional actual version in committed results, both provenance writers and a v2 integration check.

## Artifact Self-Check

* [x] Scope and user direction are preserved.
* [x] Outcome-oriented tasks, dependencies, FR/NFR mapping and change map agree.
* [x] Test ownership, maximum additions (6), removals (none), canonical source and generated audio targets are locked.
* [x] Evidence covers implementation; no further research gap.
* [x] Standard critique returned and required findings disposed.

## Follow-Up Items

* None.

## Handoff

Full-plan implementation and both engineering reviews are complete. User accepted the sample audition on 2026-11-29. No new implementation phase is selected; changes record: `.copilot-tracking/changes/2026-11-28/coherent-jingle-changes.md`.
