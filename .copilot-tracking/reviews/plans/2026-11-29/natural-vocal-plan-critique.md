<!-- markdownlint-disable-file -->
# RPI Plan Critique: Natural vocal

## Metadata

Task ID: natural-vocal. Date: 2026-11-29. Initial standard critique, default provenance.
Plan: .copilot-tracking/plans/2026-11-29/natural-vocal-plan.md.
Critique execution: Complete.

## Inputs and Criterion Boundary

Supplied plan P01-T01 through P01-T03, FR-001 through FR-003, NFR-001/NFR-002; research natural-vocal-research.md C1-C4/W1-W3; DSP, rendering and speech evidence already read.
One-phase local vocal change. No paid provider or deployment work. No subjective acceptance can be inferred.

## Lens Assessments

| Lens | Scope | Effort | Status | Candidates |
|---|---|---|---|---|
| Coverage | All requirements/tasks | direct | Complete | 0 adopted; requirements covered |
| Evidence | C1-C4/W1-W3 | direct | Complete | 0 adopted; technique and causal path supported |
| Executability | P01 dependencies/tools/checks | direct | Complete | 0 adopted; local tooling and saved PCM exist |
| Risk | Pulse tracking/voicing/bounds | direct | Complete | 1 adopted: PC-001 |

## Coverage Assessment

FR-001/002 and NFR-001/002 map to P01-T01/T02; FR-003 maps to P01-T03. Tests, bounds, integration, comparison provenance and listening limits are explicit.

## Verdict

Revise: strengthen voiced/unvoiced transition evidence; no Critical or High findings.

## Findings

<!-- rpi:critique id=PC-001 -->
### PC-001 [Medium]: Pure tones do not establish consonant transitions

* Related IDs: FR-002, P01-T01
* Evidence: P01-T01 asks for separate pure-tone and noise cases, but not a mixed waveform.
* Concern: a local voicing mask may smear consonants or introduce clicks around transitions even when isolated tone and noise tests pass.
* Impact: likely rework and misleading intelligibility confidence.
* Smallest useful change: include one mixed voiced/noise/voiced fixture and a harmonic-rich source within the existing parameterized test budget; verify unvoiced interior preservation and bounded transitions.
* Action owner: planning parent.
* Exact resolving evidence: P01-T01 includes these checks and the implementation records their results.
* Decision route: direct planner correction.

## Strengths and Residual Risk

The dependency boundary and unchanged spoken path are credible. Perceived naturalness remains unmeasured until listening.

## Questions or Blocking Evidence Gaps

None.

## Limitations

Direct assessment of one phase; no helper dispatch needed.

## Recommended Next Action

Planning parent adds mixed transition evidence, then proceeds. User response not required.
