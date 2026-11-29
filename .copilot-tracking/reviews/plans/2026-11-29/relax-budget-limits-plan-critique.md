<!-- markdownlint-disable-file -->
# RPI Plan Critique: Relax budget limits

## Metadata

* Task ID: relax-budget-limits
* Critique date: 2026-11-29
* Plan: .copilot-tracking/plans/2026-11-29/relax-budget-limits-plan.md
* Critique execution: Complete
* Critique depth: standard
* Depth provenance: Initial-pass default
* Critique type: initial
* Earlier critique: not applicable

## Inputs and Criterion Boundary

* User requirements: Remove dollar limits across web and CLI generation; keep optional estimates/actual history; no global historical Speech lockout; preserve operational and same-job safeguards.
* Research: .copilot-tracking/research/2026-11-29/relax-budget-limits-research.md, C1-C10 and D2-D4.
* Supplied source evidence: apps/api/src/web_app.ts, web_storage.ts, lyric_budget.ts, render.ts, cli.ts, bootstrap_database.ts, persistence.ts; apps/web/src/App.tsx and types.ts; infra/paid-ai-types.bicep and service.bicep; .github/workflows/deploy-web.yml; tests and package manifests cited by the plan.
* Scope: P01-P04, six tasks, FR-001-FR-007, NFR-001-NFR-003, requirements, details, dependencies, test ownership and boundary.
* Read-only with respect to the plan. No implementation or live-system validation.
* Lenses run directly in this context under host delegation constraints; no optional helper or fresh-context assessment is claimed.

## Lens Assessments

| Lens | Scope | Reasoning effort and source | Status | Candidates |
|------|-------|-----------------------------|--------|------------|
| Coverage | Entire requirement catalog and six tasks | direct | Complete | No missing requirement-to-task linkage |
| Evidence | Research and referenced current-source evidence | direct | Complete | No unsupported implementation direction found |
| Executability | Task order, contracts, schema and validation | direct | Complete | PC-001 adopted; no dependency-cycle or runner mismatch found |
| Risk | History, unknown data, shared systems and safeguards | direct | Complete | No additional candidates; PC-001 also addresses incomplete-reporting risk |

## Coverage Assessment

| Requirement, research, phase, or task ID | Coverage | Evidence or concern |
|----------------------------------------|----------|---------------------|
| FR-001-FR-007, NFR-001-NFR-003 | Covered by tasks | Six task Requirements blocks reference all requirements |
| Research C1-C10 and D2-D4 | Covered | Runtime, storage, UI, CLI and settings tasks consume confirmed evidence |
| P01-P04 | Covered | Ordering and task dependencies are explicit |
| P01-T01, P03-T01; FR-002, FR-005 | Partial | PC-001: nullable aggregate/reporting contract needs clarification |

## Verdict

* Verdict: Revise.
* Rationale: One High executability/acceptance gap needs a local plan correction. No Critical, Medium or Low findings. No user decision is needed.

## Findings

<!-- rpi:critique id=PC-001 -->
### PC-001 [High]: Nullable estimates need defined aggregate reporting semantics

* Related IDs: FR-002, FR-005, NFR-003, P01-T01, P03-T01.
* Evidence: Plan P01-T01 requires "Make new estimated amounts nullable where unknown" and keeps legacy reporting valid. apps/api/src/web_storage.ts `speech_usage` currently parses every estimate with `budget_amount(String(row.estimated_cost_usd))`; `text_budget_totals` requires positive reservations; `balance` requires a complete numeric charged total.
* Concern: The plan handles nullable stored costs and per-output allocation, but does not define how retained summary APIs represent incomplete totals or split estimates from recorded actuals. The existing aggregators would reject null data, and substituting zero or silently skipping unknown entries would violate the confirmed reporting policy.
* Impact: Generation could work while the retained usage view fails or presents incomplete totals as complete spend, missing FR-002 and FR-005.
* Smallest useful change: Define incomplete estimated totals as unavailable, retain separately labeled known estimate subtotals and recorded actual subtotals, expose completeness/unknown-entry counts, and retire limit/remaining fields as non-enforcing. Require one mixed known/unknown/reconciled history regression.
* Action owner: Planning parent.
* Exact resolving evidence: P01-T01 and P03-T01 specify shared nullable-summary semantics and the focused regression; FR-002/FR-005 explicitly prohibit complete-looking totals for unknown costs.
* Decision route: Direct planner correction under the confirmed optional-estimates/history requirement.

## Strengths and Residual Risk

* The plan removes monetary comparisons without deleting score recovery, history or ownership controls.
* Normal provider charges/quotas, higher possible spend and missing PostgreSQL validation remain explicitly recorded risks.
* No deployment or shared-system mutation is authorized by planning.

## Questions or Blocking Evidence Gaps

* No research blocker or unresolved user-policy decision; PC-001 is a planner-owned contract clarification.

## Limitations

* Direct artifact assessment, not independent subagent execution.
* No live database, provider billing or rendered Mermaid validation.

## Recommended Next Action

* Highest-impact finding: PC-001.
* Action owner: Planning parent.
* Smallest next action: Add explicit mixed known/unknown summary semantics and regression coverage, then finalize without another critique.
* User response required: No.
