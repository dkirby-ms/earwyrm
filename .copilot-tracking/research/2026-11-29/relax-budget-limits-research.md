<!-- markdownlint-disable-file -->
# Task Research: Relax budget limits

| Field | Value |
|-------|-------|
| Date | 2026-11-29 |
| Researcher / agent | rpi-research |
| Output mode | convergence |

## Executive Summary

Removing only the $5 user allowance is insufficient. Generation also enforces shared text and Speech totals, per-action and per-run caps, required budget configuration, and historical Speech reconciliation gates. These checks can reject a valid request before generation or at a later stage.

The confirmed direction is non-blocking usage reporting for the PoC: remove monetary enforcement throughout web generation and the standalone CLI, preserve existing history, and retain operational safeguards. Research is complete and planning can start.

## What You May Not Know

Estimates are workload ceilings, not provider invoices. Lyric estimates can reserve nine model calls for writing and 27 for alternatives, even when fewer calls run. The score ledger also provides same-job recovery and duplicate-submission protection, so deleting it wholesale would remove more than budgeting.

A failed or unknown Speech attempt currently blocks unrelated future Speech work across users. That is distinct from a monetary limit and needs an explicit policy choice.

## Findings

### Multiple independent monetary gates block generation

The jingle quote checks shared AI and Speech balances, the user's lifetime balance, and per-operation caps. Lyric generation, score composition and Speech rendering repeat enforcement when recording attempts. Runtime configuration requires budget values before service availability is reported.

* Questions: Q1, Q3
* Evidence state: Evidence-backed finding
* Evidence: C1, C2, C3, C4
* Confidence and limits: High for current source behavior; no live deployment or billed calls inspected.

### Reservations are conservative estimates, not actual spend

The user balance combines pending lyric ceilings, score reservations and Speech history. Lyric actuals require manual evidence-backed settlement. This can exhaust an allowance without corresponding billed usage; research does not claim a measured billing discrepancy.

* Questions: Q2
* Evidence state: Evidence-backed finding
* Evidence: C2, C3, C5
* Confidence and limits: High for the accounting formula; provider invoices are unavailable.

### Attempt records carry reliability guarantees that should survive

Score claims atomically bind owner, logical job and request hash. Committed results replay without another model call; an unknown result for that same job cannot be blindly resubmitted. Speech records retain failed/unknown outcomes and owner-bound audio. Preview reservations bound disk usage, not dollars.

* Questions: Q2, Q3
* Evidence state: Evidence-backed finding
* Evidence: C3, C6, C7
* Confidence and limits: High for persisted job safeguards. The global Speech reconciliation gate is broader than same-job duplicate prevention.

### UI and deployment settings perpetuate the budget policy

The main button depends on a successful quote; allowance text, administrator budget editing, settlement forms and diagnostic copy explain enforced limits. Bicep and deployment workflow validation require cap and total settings. The CLI separately requires an explicit cost limit.

* Questions: Q3
* Evidence state: Evidence-backed finding
* Evidence: C4, C8, C9, C10
* Confidence and limits: High for checked sources. CLI scope remains a user choice rather than assumed removal.

## Recommendation and Alternatives

Recommend keeping lightweight informational estimates and actuals where known, but removing budget enforcement and budget-management UI. Preserve historical database records without resetting usage or dropping tables. Keep score claim/replay semantics and bounded provider calls.

| Option | Benefits | Costs and risks | Evidence | Disposition |
|--------|----------|-----------------|----------|-------------|
| Remove enforcement; retain lightweight estimates/history | Meets PoC goal and keeps useful diagnostics | Existing legacy tables remain; estimates need honest labeling | C1-C10 | Selected by user |
| Increase budgets or add a bypass flag | Smaller patch | Retains complex inaccurate policy and hidden configuration gates | C1-C4 | Rejected against stated goal |
| Remove all cost reporting and ledger structures | Minimal visible budgeting | Larger contract/schema changes; risks removing job recovery | C3, C6, C8 | Viable only with explicit broader direction |

## Scope and Questions

* Goal: Identify hard budget gates and a simpler non-blocking approach.
* Audience and use: PoC maintainers preparing an implementation plan.
* In scope: Generation and chat budget gates, reservations, usage estimates, API/UI contracts, deployment settings, tests and directly related documentation.
* Out of scope: Deployment, live paid calls, database mutations, unrelated cleanup, removing authentication or operational resource safeguards.
* Criteria: Budget balances and reservation estimates must not prevent valid jingle creation; usage reporting must not imply precise billing; preserve generation reliability.
* Requested output: Evidence-backed recommendation and plan, stopping before Implementation.

| ID | Question | Source | Status |
|----|----------|--------|--------|
| Q1 | Which application budget gates can block creating or editing jingles? | User request | Answered: C1-C4 |
| Q2 | How can reservations and accounting be simplified without losing useful usage information? | User request | Answered: C2, C3, C5-C7; policy choice pending |
| Q3 | Which contracts, settings, tests and safeguards must remain consistent? | Inferred dependency | Answered: C4, C6-C10 |

## Decisions and Feedback

| Group | Decision or feedback item | Status | Owner | Rationale or input needed | Evidence | Impact of answer |
|-------|---------------------------|--------|-------|--------------------------|----------|------------------|
| D1 | Research and plan, stop before Implementation | Confirmed | User | Mode selection | User 2026-11-29 | No source edits |
| D2 | Keep optional estimates and recorded actuals/history; remove monetary gates and budget-management UI | Confirmed | User | Answer 2026-11-29 | C1-C9 | Reporting is not a generation prerequisite |
| D3 | Allow unrelated new jingles; keep warnings and same-job duplicate protection | Confirmed | User | Answer 2026-11-29 | C3, C6 | Remove global historical Speech lockout |
| D4 | Remove CLI budget limits too | Confirmed | User | Answer 2026-11-29 overrides proposed narrower scope | C10 | CLI retains explicit --azure but no monetary limit |

## Risks and Open Questions

* Provider charges, subscription quotas and capacity can still stop generation; application changes cannot guarantee unlimited provider service.
* Removing monetary gates increases possible spend. Authentication, service enablement, bounded retries/token counts, input validation and disk quotas remain.
* Preserve existing historical records and unknown outcomes. Do not label estimates as billed totals or zeros as unknown.
* Informational reporting failure must not become a hidden budgeting gate; return explicit unavailable reporting while preserving required diagnostics and storage errors.
* PostgreSQL integration requires the repository's configured test database; no shared database changes are authorized in this phase.

## Planning Readiness and Next Step

| Field | Record |
|-------|--------|
| Research disposition | executed |
| Decision participation | user-retained; automatic before-implementation |
| Planning Readiness | Ready; D2-D4 confirmed by user and evidence adequate C1-C10 |
| Research depth and helpers | Balanced; Wider, Deeper and Contrarian complete; no helpers |
| Blockers | None |
| Output mode and planning support | convergence; supports planning once ready |
| Continuation owner | Confirmed automatic RPI parent |
| Required gates or confirmations | Research gates passed; Implementation still requires explicit request |
| Next action | Automatic transition to Plan and standard initial critique |
| Primary evidence file | .copilot-tracking/research/2026-11-29/relax-budget-limits-research.md; date from session intake |

## Research Record

### Method and Boundaries

* Posture: balanced, default; internal adjacent contracts can materially affect removing budget gates.
* Evidence root: .copilot-tracking; date 2026-11-29 supplied by session intake.
* Initial candidate areas: apps/api/src, apps/api/tests, apps/web/src, infra, scripts and docs.
* External scope: None needed initially.
* Prior knowledge: No task-specific evidence reused; previous budget tasks are distinct work. Semantic search returned older tracking excerpts, which were not treated as current authority; current sources were checked directly.
* Limits: Research read-only except canonical research and required RPI state. No deadline.
* Helpers: None; this is one continuous budget-enforcement trace.

### Extensions and Participation

* Selected: Tracking location and conventions, Markdown and writing-style instructions, licensing posture, host safety and RPI participation rules.
* Skipped: Frontend design skills during backend research; reconsider if planning materially changes UI. Telemetry overlay does not match this research path; no new telemetry proposed.
* Intake: User selected research-and-plan. The brief is sufficient for source investigation without another intake question.
* Convergence: User confirmed optional estimates/history, no global historical Speech lockout, and removal of CLI monetary limits. C10's evidence remains valid; the selected boundary now includes CLI.

### Research Cycle Log

#### Cycle 1

##### Wave 1: Wider

* Questions: Locate independent budget gates and downstream UI/deployment policy (Q1-Q3).
* Evidence: C1-C4, C8-C10; semantic search followed by bounded source searches and reads.
* Reflection: Removing one user allowance would leave multiple monetary and configuration gates; prioritize atomic storage checks and quote-to-button dependency.

##### Wave 2: Deeper

* Questions: Check lifetime accounting formula, score retry transitions, and Speech history behavior.
* Evidence: C2, C3, C5-C7.
* Reflection: Reservations do not measure actual spend; score persistence is also a reliability mechanism. Retaining records while removing monetary comparisons is safer than wholesale deletion.

##### Wave 3: Contrarian

* Questions: Challenge blanket removal of reservation logic; distinguish operational reservations and explicit CLI consent from budget allowances.
* Evidence: C6 demonstrates same-job replay and unknown-outcome protection; C7 establishes storage quotas; C10 isolates CLI policy. C3 shows the global Speech gate can block unrelated requests.
* Reflection: Keep bounded work and per-job safeguards. Removing all global reconciliation blocking changes behavior and needs a retained user decision.

##### Synthesis and Re-entry

* Accepted: Multiple budget gates, conservative estimates, dependent UI/deployment contracts, independent operational safeguards (C1-C10).
* Rejected: Larger numeric budgets, Infinity, silent bypass modes and automatic refunds do not simplify the core policy.
* Deferred: Deleting legacy history/schema and building provider billing integration are outside the request.
* Another cycle needed: No; scope questions are answered by current primary code and regression tests. Remaining policy choices require user direction, not further source gathering.

### Evidence Log

| ID | Claim or finding | Source or location | Retrieved and version | Tool | Confidence | Notes |
|----|------------------|--------------------|-----------------------|------|------------|-------|
| C1 | Full jingle quote checks all budgets before generation | apps/api/src/web_app.ts `jingle_quote`, `paid_lyric_backend`, `compose_score`, `render_selection` | not applicable | search/read | High | Checks repeat inside stage persistence |
| C2 | $5 lifetime balance combines text and Speech | apps/api/src/web_storage.ts `user_budget`, `check_user_budget`, `text_budget_totals` | not applicable | read | High | Pending estimates count toward charged amount |
| C3 | Atomic reservations enforce totals/caps and historical Speech blocks | apps/api/src/web_storage.ts `reserve_lyric_action`, `claim_score_compose`, `check_speech_budget`, `reserve_paid_run` | not applicable | read | High | Also provides job claims and ownership |
| C4 | Budget config is required for availability | apps/api/src/lyric_budget.ts `lyric_budget`, `lyric_allowance`; apps/api/src/web_app.ts `paid_settings`, `lyric_available` | not applicable | read | High | Call bounds should remain independent from monetary policy |
| C5 | Existing tests explicitly enforce exhaustion and manual settlement | apps/api/tests/budget.test.ts `persistent lifetime and shared budgets`; apps/api/tests/web_app.test.ts `rejects a jingle above its lifetime allowance before any paid text call` | not applicable | read/search | High | No executable tests needed during research |
| C6 | Same-key score recovery prevents duplicate provider calls | apps/api/tests/web_app.test.ts `replays a committed score after rendering fails without another provider call`, `requires an administrator to reconcile an unknown outcome before retrying`; apps/api/tests/storage.test.ts `permits one concurrent reservation, reconciles once, and enforces exact cumulative decimal budgets` | not applicable | read/search | High | Monetary parts change; job safety remains |
| C7 | Nonmonetary resource and input bounds | apps/api/src/preview_quota.ts `reserve_preview`; apps/api/src/jingle_prompt.ts `JingleDescription`, `JINGLE_VOICE_MAX_CHARACTERS`; apps/api/src/jingle_chat.ts `JingleDiscussion` | not applicable | read/search | High | Disk, text and history limits are not budgets |
| C8 | UI quote and budget controls encode enforcement | apps/web/src/App.tsx `generateJingle`, composer and budget administrator sections; apps/web/src/types.ts `JingleEstimate`, `BudgetBalance` | not applicable | search/read | High | Button currently requires a quote |
| C9 | Deployment schema and validation require caps/totals | infra/paid-ai-types.bicep `SpeechSettings`, `LyricSettings`; infra/service.bicep provider environment; .github/workflows/deploy-web.yml settings validation; docs/audio-poc/web-app.md budget management; docs/service-contracts.md text and score generation | not applicable | read/search | High | Old supplied fields need compatible retirement |
| C10 | Standalone CLI requires explicit spending limit | apps/api/src/cli.ts `main` | not applicable | read | High | Scope choice recorded D4 |

#### Contradictions and Conflicts

The request calls accounting inaccurate; source verifies conservative ceilings but does not establish invoice-level error. Preserve that distinction.

### Artifact Self-Check

* [x] Reader-facing sections explain findings, alternatives, scope and remaining decisions.
* [x] Q1-Q3 have primary code evidence; every finding has confidence and limits.
* [x] C1-C10 use workspace-relative locations and symbols/headings.
* [x] Wider, Deeper and Contrarian waves completed with separate reflections and stop basis.
* [x] Boundaries, extensions, participation and no-helper rationale are recorded.
* [x] Recommendation and rejected/deferred alternatives are evidence-backed.
* [x] Decisions awaiting input and their readiness effects are explicit.
* [x] No source edits, paid calls, secrets or live-system mutations occurred.
* Checked sections: All sections; artifact self-check only, not executable validation.
* Missing or limited sections: Provider billing not inspected; not needed to remove application monetary policy.
