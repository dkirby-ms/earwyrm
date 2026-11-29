<!-- markdownlint-disable-file -->
# Task Research: Coherent short jingle

| Field | Value |
|---|---|
| Date | 2026-11-28 |
| Researcher | rpi-research |
| Output mode | convergence |

## Executive Summary

Research completed. Preserve saved version-one scores, but make newly requested scores use a version-two short-jingle interpretation: one hook shared by voice and lead, real triad backing, phrase-aware timing and a tonic ending. Generate an original instrumental guide and lyrics locally. These changes address measurable structural weaknesses; subjective usability remains a human listening decision.

## What You May Not Know

The score's recorded chord pitches are currently not the notes actually played by its pad. The vocal carrier also folds high MIDI notes down by octaves, so an apparently smooth high-register score can become an audible octave jump. No local FluidSynth or speech tool is installed; the existing oscillator renderer can produce a playable instrumental guide without a cloud call.

## Findings

### Independent patterns do not establish a shared hook

Each instrument repeats a one-bar pattern, while vocals cycle a separate motif across evenly spaced syllables. Track degrees may clash with the chord and intra-track overlap is permitted. A common scale does not establish consonance. A short local grammar can provide a recurring hook, chord-tone selection, monophonic melody and deliberate cadence without a full-song DSL.

* Questions: Q1, Q2
* Evidence state: evidence-backed finding
* Evidence: C2, C3, C4, C6
* Confidence and limits: high for implementation behavior; the user's exact recording was not examined.

### Harmony metadata does not match played harmony

The compiler records root-third-fifth triads but emits only the model's individual pad events. Version two should render actual voiced triads and keep recorded pitches consistent with emitted notes. Bass and long melody notes need compatible chord tones; note durations must not sustain into an incompatible next chord.

* Questions: Q1, Q4
* Evidence state: evidence-backed finding
* Evidence: C3
* Confidence and limits: direct compiler trace; deliberate musical tension remains an artistic option outside this bounded consonant jingle repair.

### Audible vocal register matters

The carrier independently folds notes into MIDI 48-67. Keeping newly compiled vocals inside that range avoids altering their contours at playback. Spoken audio remains spoken; local instrumental guides must not be presented as natural singing.

* Questions: Q1, Q3
* Evidence state: evidence-backed finding
* Evidence: C5, C7
* Confidence and limits: high for register folding and renderer behavior; no listening judgment inferred.

### Existing contracts require explicit versioning and honest proof

Version-one tests assert exact pitches, timing and saved artifact recovery. Keep that branch unchanged, request version two for new cloud scores, and record the actual version in provenance. Reuse strict bounds, screening, MIDI/PCM helpers and pronunciation data. An original authored version-two sample exercises the changed compiler without implying live model generation.

* Questions: Q2, Q3, Q4
* Evidence state: evidence-backed finding
* Evidence: C8, C9, C10
* Confidence and limits: offline evidence can prove structure and output, not listener approval or deployed provider behavior.

## Recommendation and Alternatives

Select a version-two compiler grammar and locally authored sample, retaining version one.

| Option | Benefits | Costs and risks | Evidence | Disposition |
|---|---|---|---|---|
| Versioned compact short-jingle grammar | Bounded changes, compatibility, shared musical identity | Conservative chord-tone melody; human listening still required | C1-C10 | Selected |
| Full section/note score redesign plus producer model pass | Larger creative control | More schema, inference and full-song scope than requested | C2, C9 | Deferred |
| Prompt-only change or timbre-only change | Small patch | Cannot enforce harmony, shared hook or cadence | C2-C4 | Rejected |
| Standalone authored sample only | Immediate audition | Does not fix generator | User D1 | Rejected |

## Scope and Questions

* Goal: improve the current generator and produce a playable short jingle, not a full song.
* Audience: user listening to the PoC and contributors implementing the repair.
* In scope: score_cloud, score_dsl, timing, local backing, focused tests, related docs and one persistent sample.
* Out of scope: deployment, paid cloud calls without separate consent, broad UI changes, natural singing engine, full-song composition.
* Criteria: recognizable recurring hook, deliberate rhythmic phrases, chord-compatible backing and melody, resolving ending, complete lyrics, valid PCM/MIDI and honest human-listening status.
* Output: convergence evidence for planning.

| ID | Question | Source | Status |
|---|---|---|---|
| Q1 | What in the current path prevents coherent melody and harmony? | User complaint and source trace | Answered |
| Q2 | What bounded change improves phrase structure without breaking saved scores? | Existing contracts | Answered |
| Q3 | How can a sample be produced without paid inference or fake singing? | User deliverable | Answered |
| Q4 | Which checks measure actual musical requirements and where is human listening needed? | Acceptance criteria | Answered |

## Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Evidence | Effect |
|---|---|---|---|---|---|
| D1 | Improve generator and produce playable sample using a repository synthetic brief | Confirmed | User | Intake answers 2026-11-28 | Scope established |
| D2 | Run end to end | Confirmed | User | mode=end-to-end | Agent-owned research decisions |
| D3 | Preserve v1; request v2 for new scores | Selected | Agent | C8-C9 | Avoid rewriting saved musical identities |
| D4 | Produce an original Cedar Loop instrumental guide plus exact lyrics and score | Selected | Agent | C7-C10 | Playable output without paid calls or false singing claims |
| D5 | Structural tests plus separate human audition | Selected | Agent | C5-C6 | Do not equate similarity or valid JSON with musical usability |

## Risks and Open Questions

| Priority | Risk | Smallest evidence or action | Owner |
|---|---|---|---|
| High | Subjective quality cannot be approved by structural tests | User auditions final WAV | User |
| Medium | Short form cannot fit arbitrarily dense lyrics | Explicit RangeError and dense-phrase tests | Implementation |
| Medium | Conservative chord-tone grammar may sound predictable | Compare hook rhythm/contour in audition; avoid claiming universality | User |
| Medium | New provider schema not tested live | Separate paid-call consent if later required | User |

## Planning Readiness and Next Step

| Field | Record |
|---|---|
| Research disposition | executed, complete |
| Decision participation | agent-owned; confirmed automatic RPI |
| Planning Readiness | Ready; C1-C10 cover changed contracts, local sample route and measurable checks |
| Primary evidence file | .copilot-tracking/research/2026-11-28/coherent-jingle-research.md; date supplied by current session |
| Research depth and helpers | Wider, Deeper, Contrarian completed directly |
| Blockers | None for local planning/implementation; final subjective acceptance requires audition |
| Output mode and planning support | convergence; supports planning |
| Continuation owner | Confirmed automatic RPI parent |
| Required gates | Local source/test evidence sufficient; no paid call/deployment authorized |
| Next action | Parent transitions automatically to Plan |

## Research Record

### Method and Boundaries

* Posture: focused, narrowed from balanced because this is a bounded internal compiler repair with an already traced failure path.
* Evidence root: .copilot-tracking/research/; workspace /home/saitcho/earwyrm.
* Initial areas: score compiler, provider prompt, syllable timing, backing renderer, tests, synthetic advertiser fixtures and CLI.
* External sources: none initially required; evaluate only if an external API change becomes necessary.
* Prior knowledge: current source trace and completed earlier jingle tasks are leads, not listening approval or permission to overwrite old work.
* Helpers: auto, no helper needed for the continuous generation trace.
* Limits: requested short jingle; research-only writes plus explicitly required session state.

### Extensions and Participation

| Kind | Candidate | Disposition and scoped authority |
|---|---|---|
| Instruction | copilot-tracking location/conventions | Selected: artifact locations and ownership |
| Instruction | markdown/writing-style/licensing-posture | Selected: evidence prose; original paraphrase |
| Skill | root-cause-analysis | Skipped: bounded design repair, not full incident RCA |
| Skill | impeccable/accessibility | Skipped: no UI design changes |
| Skill | telemetry-foundations | Deferred unless observable emitter changes require it |

No further intake question is needed; user supplied scope and participation.

### Research Cycle Log

#### Cycle 1

##### Wave 1: Wider

Current source trace establishes the browser's AI score path, existing older generators, local synthesis and voice treatments. Next examine compact-score tests, sample workflow and renderer constraints.

Reflection: changing the older guided generator alone would miss the current browser path. Local oscillator rendering is available; no additional dependency is necessary.

##### Wave 2: Deeper

Examined compiler pitches, triad metadata, event overlap, temporal mapping, strict provider schema, durable-score tests, CLI and pronunciation helpers. C3-C10 support a versioned interpretation and rhythmic phrase allocation.

Reflection: register folding and exact version-one expectations are coupled constraints. Version two must keep vocal pitches in the carrier range and leave version one unchanged.

##### Wave 3: Contrarian

Challenged prompt-only and timbre-only fixes against the deterministic compiler. Confirmed existing tests establish real continuity requirements, not obsolete incidental behavior. Compared broader full-section composition in docs/idea.md; it exceeds this repair. Checked whether similarity suffices as musical proof; C6 disproves that claim.

Reflection: structural improvement is supported, but no source justifies automatic listening approval or fake voice generation.

##### Synthesis and Re-entry

* Accepted: shared hook, real harmony, explicit versioning, bounded register and local instrumental sample.
* Rejected: prompt-only/timbre-only fixes and sample-only completion.
* Deferred: natural singing, full song architecture, additional provider pass and paid generation.
* Another cycle: not needed; all Q1-Q4 answered with direct sources, and remaining listening judgment cannot be resolved by more code search.

### Evidence Log

| ID | Claim or finding | Source or symbol | Retrieved | Tool | Confidence |
|---|---|---|---|---|---|
| C1 | Browser uses AI score after lyrics | apps/api/src/web_app.ts `compose_score`, jingle handler | not applicable | view | High |
| C2 | Prompt requests one repeated bar and independent hook | apps/api/src/score_cloud.ts `AzureScoreComposer.compose` | not applicable | view | High |
| C3 | Compiler repeats tracks, maps arbitrary degrees and separate vocal motif | apps/api/src/score_dsl.ts `compile_score` | not applicable | view | High |
| C4 | Syllables are evenly spaced, without stress or phrase rests | apps/api/src/score_dsl.ts `score_lyric_timing` | not applicable | view | High |
| C5 | Speech/vocoder are not natural singing | apps/api/src/render.ts `render_brief`; apps/api/src/dsp.ts `vocode` | not applicable | view | High |
| C6 | Similarity screening is not harmony or quality scoring | apps/api/src/similarity.ts `screen` | not applicable | view | High |
| C7 | Local rendering needs no paid call; FluidSynth/speech CLI absent | apps/api/src/backing.ts `render_backing`; local command availability | not applicable | view/bash | High |
| C8 | Version-one pitch, tempo and durable recovery are tested | apps/api/tests/creative-audio.test.ts `arrangement score DSL`, `durable score render jobs`; apps/api/tests/web_app.test.ts fractional-tempo continuity | not applicable | view | High |
| C9 | Strict response schema and versioned provenance own provider and storage contracts | apps/api/src/score_cloud.ts `request_score`; apps/api/src/melody_service.ts `submit_score`, `persist_arrangement` | not applicable | view | High |
| C10 | Synthetic fixture and dictionary-backed syllable helpers support original local sample | docs/audio-poc/advertiser-briefs.json; apps/api/src/lyrics.ts `lyric_syllables`, `pronunciation`; package.json scripts | not applicable | view | High |

#### Contradictions and Conflicts

Earlier completed tasks establish offline engineering completion, not listening usability. No previous approval is reused for this request.

### Artifact Self-Check

* [x] Reader-first findings, alternatives, scope, decisions, risks and readiness are complete.
* [x] Questions answered and material findings have evidence states and source IDs.
* [x] Wider, Deeper and Contrarian waves ran in order with separate reflections.
* [x] No optional helper ran; no negative result depends on a helper search.
* [x] Decisions are evidence-backed and respect user scope and original-content licensing.
* [x] Research-only writes held; no secrets, paid calls or source changes.
* [x] Structural proof and subjective listening acceptance remain distinct.
* Checked sections: all.
* Limited evidence: actual user recording, live provider output and human audition.
