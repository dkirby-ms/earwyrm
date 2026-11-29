<!-- markdownlint-disable-file -->
# Task Research: Natural vocal

| Field | Value |
|---|---|
| Date | 2026-11-29, user-supplied current date |
| Researcher | rpi-research |
| Output mode | convergence |

## Executive Summary

The report is confirmed: `vocode` explicitly adds 25% full-band original speech and 15% high-passed speech to an independently pitched 18-band carrier. Replace that production treatment with pitch-synchronous waveform resynthesis of the original voice. This changes voiced pitch without layering an oscillator over the talker. Research completed; source-level confidence is high, perceived naturalness remains a listening question.

## What You May Not Know

Timing alignment already preserves speech pitch and formants using waveform-similarity overlap-add. Better timing alone cannot remove the two simultaneous voiced pitches. The recent coherent-jingle sample is instrumental-only and cannot demonstrate vocal quality.

## Findings

### Independent voices are deliberately summed

`vocode` produces `0.75 * wet + 0.25 * original + 0.15 * consonants`. The low-frequency speech test even requires the original 200 Hz component to survive. This is not a subtle parameter issue: the original spoken pitch remains under the carrier pitch.

* Questions: Q1
* Evidence state: evidence-backed finding
* Evidence: C1, C2
* Confidence and limits: high for the signal path; the user's exact offending WAV was not identified.

### Resynthesizing the voice is more coherent than blending it

Pitch-synchronous overlap-add reuses short waveform grains around vocal pulses, places them at target pitch periods, and copies unvoiced portions rather than tuning consonants. It preserves the source's vocal colour more directly than an 18-band oscillator effect. This is not genuine singing synthesis and does not add breath control, vowel extension or trained musical phrasing.

* Questions: Q2, Q3
* Evidence state: evidence-backed finding for the technique; improvement in this application remains an unverified hypothesis until listening
* Evidence: W2, C3
* Confidence and limits: pulse tracking can fail on breathy voices, noisy intervals or extreme shifts; retain explicitly unvoiced material, reject invalid inputs, and verify pitch suppression on voiced fixtures.

### WORLD is viable but is not a small runtime change

WORLD separates F0, spectral envelope and aperiodicity. Its advertised JavaScript wrapper warns of imperfect/outdated documentation, while npm's `worldjs` is an unrelated function-grapher package. Integrating and validating native/WASM packaging is a broader change than needed to remove the current doubling.

* Questions: Q2
* Evidence state: evidence-backed finding
* Evidence: W1, W3, C4
* Confidence and limits: this does not establish that no suitable package exists; WORLD remains a future upgrade option.

## Recommendation and Alternatives

Selected: local pitch-synchronous waveform resynthesis driven by the existing aligned note timings. Keep the legacy `vocode` effect available but remove it from the production vocal treatment. Preserve output variant names and the spoken path.

| Option | Benefit | Risk | Disposition |
|---|---|---|---|
| Pitch-synchronous source waveform | One pitched voice, retained source timbre and consonants | Pulse tracking and extreme shifts need validation | selected |
| Remove dry blend only | Very small change | Leaves coarse buzzy oscillator sound | rejected as insufficient |
| WORLD source-filter synthesis | Explicit F0/envelope/aperiodicity | Additional packaged runtime and integration | deferred |
| Genuine singing synthesis | Musical articulation rather than speech conversion | New provider/model, rights/cost and control contracts | deferred |

## Scope and Questions

Goal: make the generated vocal more coherent and natural while retaining intelligibility, melody timing and the existing local runtime.
Audience: Earwyrm users and maintainers.
In scope: vocal DSP, current renders, tests, rendering documentation and publicly documented processing alternatives.
Out of scope: deployment, paid generation, cloning voices, unrelated accompaniment.
Criteria: eliminate competing voiced pitches, preserve consonants and timing, finite bounded output, targeted validation and reusable listening comparisons. Perceived naturalness requires listening, not only signal metrics.

| ID | Question | Source | Status |
|---|---|---|---|
| Q1 | Does the current render layer independent dry and carrier pitches? | User report | answered, C1 |
| Q2 | What feasible approach removes the competing vocal while preserving words? | Inferred | answered, W2 |
| Q3 | How can improvements and limitations be verified? | Inferred | answered: pitch/noise/timing tests and listening comparisons |

## Decisions and Feedback

D1: End-to-end automatic progression and agent-owned decisions, confirmed by the user.
D2: Agent selects waveform resynthesis, W2 and C1-C3. No user walkthrough required for settled implementation direction.
D3: Preserve the existing MIDI 48-67 audible octave policy and public variant labels; do not change score or Speech requests.

## Risks and Open Questions

Speech conversion is not equivalent to a trained singing performance. Subjective improvement must not be asserted from automated checks alone.

## Planning Readiness and Next Step

Research disposition: executed, complete. Planning Readiness: Ready, C1-C4 and W1-W3.
Participation: agent-owned, confirmed automatic RPI parent.
Evidence path: .copilot-tracking/research/2026-11-29/natural-vocal-research.md.
Blockers: none for local implementation. Human listening remains an outcome caveat, not an invented approval.
Next action: parent transitions automatically to Plan, with standard initial critique.

## Research Record

### Method and Boundaries

Balanced posture, default. Prior knowledge: user reports dry and vocoded doubling; not yet verified.
Initial internal areas: apps/api/src vocal DSP and pipeline, apps/api/tests, renders/coherent-jingle-20261128.
External areas: official source-filter resynthesis, pitch shifting and vocoder documentation.
Evidence root: .copilot-tracking/research; date: user-supplied 2026-11-29.
No preset research deadline. No subagents needed for a continuous signal-path trace.

### Extensions and Participation

Selected: tracking location/conventions, Markdown/writing style and licensing posture for artifacts.
Deferred: TypeScript documentation instructions until source modification; telemetry overlay if emitters change.
Skipped: frontend and security skills, no matching task scope.
No intake question needed after the confirmed end-to-end choice; local processing is the least disruptive initial boundary.

### Research Cycle Log

### Cycle 1

Wider: inspected DSP, renderer, alignment, tests, prior renders and WORLD documentation.
Reflection: doubling is explicit; prioritize coherent voice conversion over parameter changes.

Deeper: inspected dry/wet arithmetic, the test requiring dry F0, preserved-pitch timing, existing source/aligned WAVs, and Praat's overlap-add algorithm.
Reflection: implement note-driven source waveform grains; no carrier pitch estimation is necessary because note timings already exist.

Contrarian: considered simply deleting dry speech, WORLD packaging, unvoiced consonants and the instrumental-only latest sample. WORLD's JavaScript wrapper is imperfect; a dry-free band vocoder retains its synthetic carrier colour. Unvoiced portions must not be forced onto a melody.
Reflection: prioritize explicit voiced/unvoiced decisions, suppression of the original voiced F0, and source-preserving consonant tests. Do not infer subjective acceptance from RMS.

Synthesis: accepted C1-C4 and W1-W3; deferred genuine singing/WORLD, rejected dry-removal-only as insufficient. No further cycle needed: core causal path and executable technique are established. Implementation tests must challenge octave errors and grain boundaries.

### Evidence Log

Helpers: none.

| ID | Claim or finding | Source or location | Retrieved and version |
|---|---|---|---|
| C1 | Full-band dry voice added to wet | apps/api/src/dsp.ts `vocode` | not applicable |
| C2 | Original F0 retention required by old test | apps/api/tests/creative-audio.test.ts `retains low-frequency speech detail` | not applicable |
| C3 | Aligned notes and unchanged spoken path available | apps/api/src/render.ts `render_brief`; apps/api/src/speech.ts `fit_interval`, `align` | not applicable |
| C4 | Existing source/aligned PCM and score; latest sample instrumental | renders/20261112T152159Z-97981b2c/brief-001; renders/coherent-jingle-20261128/manifest.json | not applicable |
| W1 | WORLD separates pitch, spectrum and aperiodicity | https://github.com/mmorise/World | 2026-11-29, master README |
| W2 | Pitch-synchronous grain placement, unvoiced copying | https://www.fon.hum.uva.nl/praat/manual/overlap-add.html | 2026-11-29, manual |
| W3 | JavaScript wrapper packaging uncertainty | https://github.com/GloomyGhost-MosquitoSeal/World.JS | 2026-11-29, master README |

Contradictions: user's reported layering is confirmed, not contradicted. The old retention test describes intentional legacy behavior, not a natural-voice acceptance criterion.

### Artifact Self-Check

Checked: reader-first synthesis, answered questions, canonical evidence IDs, alternatives, complete three-wave cycle, participation, boundaries, planning readiness and limitations. No source edits or paid calls during Research.
