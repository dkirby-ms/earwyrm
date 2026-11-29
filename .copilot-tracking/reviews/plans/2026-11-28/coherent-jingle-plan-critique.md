<!-- markdownlint-disable-file -->
# RPI Plan Critique: Coherent short jingle

## Metadata

* Task ID: coherent-jingle
* Critique date: 2026-11-28
* Plan: .copilot-tracking/plans/2026-11-28/coherent-jingle-plan.md
* Critique execution: Complete
* Critique depth: standard
* Depth provenance: initial-pass default
* Critique type: initial
* Earlier critique: not applicable

## Inputs and Criterion Boundary

User requested generator improvement and a playable short synthetic-brief jingle. Assess P01-P02, FR-001-FR-006, NFR-001-NFR-004, research C1-C10 and the cited score, provider, persistence, render and test sources. No new research, paid calls or production writes. Direct lenses because this bounded evidence fits the active context.

## Lens Assessments

| Lens | Scope | Effort and source | Status | Candidates |
|---|---|---|---|---|
| Coverage | All FR/NFR and P01-P02 | direct | Complete | 0 adopted; requirements covered |
| Evidence | Research C1-C10 and details | direct | Complete | 0 adopted; compiler constraints sourced |
| Executability | Dependencies, rendering and tests | direct | Complete | 1 adopted: PC-001 |
| Risk | Compatibility, scope and evidence claims | direct | Complete | 1 adopted: PC-002; audition risk already explicit |

## Coverage Assessment

| IDs | Coverage | Evidence |
|---|---|---|
| FR-001-FR-005, NFR-001-NFR-003, P01-T01 | Covered | Version gate, harmony, hook, stress, cadence, compatibility and bounded tests |
| FR-006, NFR-004, P02-T01 | Covered | Reproducible local guide and exact output checks; human audition separate |

## Verdict

* Verdict: Revise.
* Rationale: two bounded planner-owned corrections improve executability and truthful provenance. No Critical or High finding; no user decision required.

## Findings

<!-- rpi:critique id=PC-001 -->
### PC-001 [Medium]: Sparse lead handling must meet the existing screen contract

* Related IDs: FR-002, NFR-003, P01-T01.
* Evidence: apps/api/src/similarity.ts `windows` rejects fewer than eight notes per supplied melody; research C6; P01 removes the independent vocal-time lead.
* Concern: preserving the screen while suppressing sparse repeated lead events can leave fewer than eight lead notes.
* Impact: valid compact scores could fail for a structural rather than similarity reason.
* Smallest useful change: explicitly establish at least eight guide/lead events from the shared hook/voice, and test the minimum three-note hook plus sparse lead pattern.
* Action owner: planning parent.
* Exact resolving evidence: P01 details include the eight-note screening invariant and a sparse-lead test.
* Decision route: direct planner correction.

<!-- rpi:critique id=PC-002 -->
### PC-002 [Medium]: Mixed output provenance also hard-codes the old generator

* Related IDs: FR-005, P01-T01.
* Evidence: apps/api/src/render.ts `render_brief` selects `earwyrm-score-v1` whenever tempo is present; apps/api/src/melody_service.ts `persist_arrangement` hard-codes `score_schema_version: 1`.
* Concern: only updating service provenance leaves final mix metadata labeled as v1.
* Impact: source and final audio evidence disagree about the interpretation used.
* Smallest useful change: carry the actual score version in the committed result and use it in both service and final-mix provenance, preserving optional legacy recovery.
* Action owner: planning parent.
* Exact resolving evidence: P01 names both provenance writers and a v2 durable/final-mix check.
* Decision route: direct planner correction.

## Strengths and Residual Risk

* Bounded v2 gate preserves old scores and samples. No paid or external action is planned.
* Structural tests are meaningful but do not approve human listening quality.

## Questions or Blocking Evidence Gaps

* None for local work. Human audition remains a declared acceptance boundary.

## Limitations

No live provider result or human audition; critique can assess the local plan, not listening quality.

## Recommended Next Action

* Highest-impact finding: PC-001.
* Action owner: planning parent.
* Smallest next action: add sparse-lead screening and both provenance-writer invariants to P01.
* User response required: no.
