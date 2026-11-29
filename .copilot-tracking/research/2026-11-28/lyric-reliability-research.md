<!-- markdownlint-disable-file -->
# Task Research: Lyric reliability

| Field | Value |
|-------|-------|
| Date | 2026-11-28 |
| Researcher / agent | rpi-research |
| Output mode | convergence |

## Executive Summary

Ordinary creative language is assessed as if every phrase were an independently provable advertiser claim. Failed grounding receives only the code `unsupported_claims`, so retries repeat the same open-ended task. The browser endpoint then presents model failures as a user correction request. Research complete; a localized recovery strategy is ready for planning. Production rejection frequency remains unmeasured.

## What You May Not Know

The browser already derives syllable metadata rather than trusting the model, and independent moderation, protected-material screening and human-review holds are mandatory. A recovery draft must still pass all of these checks; accepting the last rejected draft is not an option.

## Findings

### Grounding is stricter than factual accuracy requires

The assessment prompt rejects uncertainty, checks implied claims, and does not distinguish creative imagery or ordinary invitations from factual promises. This creates an avoidable false-positive surface. The browser generates only an opening hook; the writer owns the exact closing line and metadata.

* Questions: Q1, Q2
* Evidence state: evidence-backed finding
* Evidence: C1, C2
* Confidence and limits: High for prompt behavior and architecture; actual model false-positive rates are not measured.

### Retries do not provide a substantially different recovery path

Four model candidates can fail grounding with identical generic feedback. A final browser attempt can instead use a conservative, locally constructed invitation with exact brand/CTA placement and dictionary-derived meter. It must be independently assessed and screened, not automatically accepted. If no structurally valid conservative hook exists, the normal final model attempt remains available.

* Questions: Q2
* Evidence state: evidence-backed finding
* Evidence: C1, C3, C4
* Confidence and limits: High for bounded feasibility checks and existing guardrails. Recovery does not promise success for incompatible fixed inputs, real unsupported claims, refusals or unavailable providers.

### User blame is introduced by the browser error boundary

Retry exhaustion is returned as HTTP 422 with all internal failed rules and instructions to revise the description. Fixed input errors already have separate actionable branches, so generation exhaustion can be reported as a temporary service failure with no user-blame wording. Detailed reason codes remain in diagnostics.

* Questions: Q3
* Evidence state: evidence-backed finding
* Evidence: C5, C6
* Confidence and limits: High; exact branch and integration assertions verified.

## Recommendation and Alternatives

Selected: calibrate generation and assessment prompts, use a validated conservative final browser draft after grounding rejection, and report genuine exhaustion as a service failure. Keep all independent evidence and budget limits.

| Option | Benefits | Costs and risks | Evidence | Disposition |
|--------|----------|-----------------|----------|-------------|
| Ignore grounding or accept the last draft | Fewer failures | Invented advertiser promises escape validation | C1, C4 | rejected |
| More retries | More chances | More cost and latency; repeats same task | C1, C3 | rejected |
| Prompt calibration alone | Minimal change | Does not provide bounded recovery | C2 | insufficient alone |
| Calibrated checks plus conservative final candidate | Recover normal requests without expanding calls | Less creative wording on recovery; still fails if independent checks reject | C1-C4 | selected |

## Scope and Questions

* Goal: Ordinary requests produce lyrics without being rejected for normal creative phrasing or blaming the user for model output.
* Audience and use: Earwyrm contributors; planning a localized reliability fix.
* In scope: Lyric prompts, validator, retries, downstream error handling, directly related tests and documentation.
* Out of scope: Deployment, paid provider calls, unrelated UI design or infrastructure.
* Criteria: Preserve factual and structural guardrails, budgets and real failure visibility; reproduce reported exhaustion and validate normal-request recovery.

| ID | Question | Source | Status |
|----|----------|--------|--------|
| Q1 | Which checks and retries cause ordinary requests to fail? | User failure message | answered |
| Q2 | How can generation recover without accepting invented factual claims? | Inferred safety invariant | answered |
| Q3 | How should genuine failures be reported without user blame? | User request | answered |

## Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Rationale | Evidence |
|-------|---------------------------|--------|-------|-----------|----------|
| D1 | End-to-end automatic progression | confirmed | user | User selected end-to-end | User intake |
| D2 | Preserve grounding, safety and human holds | confirmed | agent | Existing mandatory safety contract; no bypass authorized | C1, C4 |
| D3 | Conservative final browser candidate only after grounding failure | confirmed | agent | Bounded, materially different recovery without extra paid calls or masking transport failures | C1-C4 |

## Risks and Open Questions

Actual production failure rate is user-reported; no telemetry sample has been supplied. Mock transports can verify orchestration and wire prompts, not certify the deployed model's acceptance rate. Live provider calls are excluded. Long brand names and incompatible CTA constraints may make conservative recovery infeasible; retain explicit existing outcomes.

## Planning Readiness and Next Step

Research disposition: executed. Planning readiness: Ready (C1-C6). Participation: agent-owned from end-to-end selection. No blockers or unresolved material decisions. Parent continues automatically to rpi-plan.

## Research Record

### Method and Boundaries

Focused posture selected for an internal defect with a concrete failure message and named lyric code. Default evidence root: .copilot-tracking/research/; date from session request, 2026-11-28. Initial candidate areas: apps/api/src/lyric_service.ts, lyric_cloud.ts, lyrics.ts, apps/api/tests, downstream web failure handling and docs/lyric-mcp.md. No external source needed unless a provider-contract gap arises. No helpers: single continuous trace handled directly. No explicit deadline. Prior knowledge: no matching task state found; existing unrelated sessions unchanged.

### Extensions and Participation

Selected: tracking location/conventions, licensing posture and Markdown/writing instructions for artifacts. Host safety and explicit local write boundary govern execution. UI skills deferred unless source findings require frontend changes; root-cause-analysis skipped because this is bounded RPI defect research, not a separate RCA engagement. No interaction required for settled direction.

### Research Cycle Log

#### Cycle 1

##### Wave 1: Wider

Read generation, grounding, browser endpoint, budget and contracts. C1, C2, C3, C5 establish the reported branch and adjacent runtime limits. Reflection: prioritize prompt calibration and materially different bounded recovery.

##### Wave 2: Deeper

Read dictionary meter, full-token brand counting, browser assembly and transport/integration tests (C4, C6). Reflection: candidate construction can reuse validate_draft in derive mode; preserve exact CTA and independent assessment.

##### Wave 3: Contrarian

Challenged accepting rejected output, treating CTA as proof, adding retries and hiding service failures. Tests require grounding, both safety verdicts, terminal refusal and human holds (C1, C4, C6). Reflection: reject bypasses; recovery remains subject to the same gates and only replaces a grounding-triggered final attempt.

##### Synthesis and Re-entry

Accepted calibrated prompt and conservative browser recovery; rejected disabling grounding, accepting rejected output or increasing retries. No further research cycle needed: code contracts and safety counter-evidence cover the bounded change. A paid model benchmark is deferred, not claimed.

### Evidence Log

| ID | Claim or finding | Source or location | Retrieval | Tool | Confidence |
|----|-------|--------------------|-----------|------|------------|
| C1 | Four attempts, generic grounding feedback and independent gates | apps/api/src/lyric_service.ts `LyricWriter.write_candidate` | not applicable | view | high |
| C2 | Strict uncertain grounding without creative/factual distinction | apps/api/src/lyric_cloud.ts `AzureLyricBackend.generate`, `assess` | not applicable | view | high |
| C3 | Nine model calls plus direction extraction; two safety calls | apps/api/src/lyric_budget.ts `lyric_allowance` | not applicable | view | high |
| C4 | Fixed CTA, dictionary meter, exact brand constraints and derive mode | apps/api/src/lyrics.ts `validate_fixed_lyrics`, `validate_draft`, `words` | not applicable | view | high |
| C5 | Exhaustion blames description while fixed-input errors have separate branches | apps/api/src/web_app.ts `/api/jingles` failure branches | not applicable | view | high |
| C6 | Safety, retry and diagnostics contracts under injected providers | apps/api/tests/creative-lyrics.test.ts `four-attempt fail-closed writer`; apps/api/tests/web_app.test.ts jingle diagnostics tests | not applicable | view | high |

Helpers: none. Contradictions: request frequency is not established by code evidence; do not claim a measured majority.

### Artifact Self-Check

All user-facing sections, evidence states, question answers, alternatives, cycle reflections, safety constraints, participation and readiness checked. No external evidence, no secrets, no source edits during Research. Source-supported orchestration is established; live model performance remains explicitly unverified.
