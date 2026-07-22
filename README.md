# dev-workflow

> **TL;DR:** A skill that runs a structured workflow to keep LLM slop to a minimum.

![Workflow phases — what happens, tool/skill, invoked by, and gate](dev-workflow-02.png)

## Phases at a Glance

![Workflow phases — what happens, tool/skill, invoked by, and gate](dev-workflow-gate.svg)

A full-development-cycle workflow that chains brainstorm → spec → plan → assumption validation → implement (TDD) → verify → ship → maintain, with automated spec-vs-code verification and code quality gates baked into every phase.

## The Problem

A spec requirement survives multiple human reviews, but only a fraction of it makes it into code. Standard code review catches code quality — not spec compliance. This workflow closes that gap.

## Structure

```
dev-workflow/
  verify-spec-coverage.ts     # CLI tool: grep-based spec-vs-code checker
  workflow-skill/SKILL.md     # Portable workflow skill for agents
  adopt-mid-stream.md         # How to adopt this workflow mid-project
  handoff-spec-to-reality-workflow.md  # Original spec document
```

## The Workflow, Step by Step

### Phase 1: Brainstorm

Establish shared understanding of what to build and why.

- **What you do:** Clarify intent, constraints, and success criteria. Identify unknowns, external systems, and non-functional expectations.
- **What enforces it:** Human judgment. Requestor confirms shared understanding.
- **Tooling:** None.

### Phase 2: Spec

Write a tagged requirements document — the ground truth for all downstream gates.

- **What you do:** Create `spec/requirements.md`. Every requirement gets exactly one tag:

  | Tag | Enforced? |
  |---|---|
  | `[desired]` | Required — must be found in code |
  | `[compromise]` | Required — must be found in code |
  | `[stack-bound]` | Informational — doesn't block |
  | `[aspirational]` | Excluded from coverage checks |

- **What enforces it:** Human review. Tags must be accurate, requirements specific.
- **Tooling:** None (human reviews the doc).

### Phase 3: Plan

Decompose spec into vertical slices. List every external dependency with assumed behavior.

- **What you do:** Write `docs/plan/<feature>.md`. Each slice lists: which spec requirements it addresses, the exact API/library/provider + expected shape, and key assumptions.
- **What enforces it:** Grill the plan — "Prove this API exists. Show me the docs. What if it returns 500?" If an assumption can't be defended, it goes first in validation.
- **Tooling:** None (human grilling, optionally `grill-with-docs` skill).

### Phase 3.5: Assumption Validation

Prove external dependencies work as assumed before building on top.

- **What you do:** Write PoC / sanity checks against real APIs (no mocks). Start with the riskiest assumption. Pass → proceed. Fail → revise plan/spec before writing feature code.
- **What enforces it:** PoC / sanity checks must pass against the real API.
- **Tooling invoked (manual):** Adversarial LLM code review of the PoC / sanity checks + findings (fresh agent session, no implementation history).

### Phase 4: Implement (TDD, Provider-Separated)

Build each slice with red-green-refactor TDD. Separate ideal interfaces from stack bindings.

- **What you do:**
  1. Per slice: Red (failing test) → Green (minimum code) → Refactor (clean up)
  2. Enforce directory structure:

     ```
     src/
       interfaces/        # Ideal contracts
       providers/<x>/     # Stack-specific implementations
       compromises/       # Explicit tradeoffs + ADR references
     ```

  3. Full test suite must pass before starting next slice.
- **What enforces it:** Tests pass. Directory structure correct.
- **Tooling invoked (manual, at implementer's discretion):** Adversarial LLM code review per slice (large chunks) or per PR (small changes).

### Phase 5: Verify

All automated gates run before human review. No PR merges without passing every gate.

- **What you do:**
  1. Run full test suite (unit, integration, E2E, contract)
  2. Run `verify-spec-coverage.ts` (see CLI reference below)
  3. Run linter, type checker, formatter
  4. Run adversarial LLM review (if not already per-slice)
- **What enforces it (automated CI gates):**
  - All tests pass
  - `verify-spec-coverage.ts` exits 0
  - Lint/type/format all pass
  - Adversarial LLM review completed
- **Tooling:** All tools run here.

### Phase 5a: Adversarial LLM Code Review

Catches spec-compliance gaps and code quality issues that automated tools miss.

- **How it works:** A separate agent with a fresh session (no implementation history) receives: the spec requirements for this slice + the plan breakdown + the code. That's the checklist.
- **Review priority:** Spec compliance → correctness → edge cases → error handling → security.
- **Output:** Written report with spec gaps listed **separately** from code quality issues. Advisory — does not block merge.
- **Timing:** Mandatory after Phase 3.5. Discretionary per-slice during Phase 4. Must run in Phase 5 if skipped earlier.

### Phase 6: Ship

Human PR review merges the work.

- **What enforces it:** CI green + human reviewer approves.
- **Tooling:** Spec-coverage report and adversarial review report as reference context for the reviewer.

### Phase 7: Maintain

Feature changes and bug fixes re-enter at the appropriate phase:

| Situation | Re-enter at |
|---|---|
| New requirement / scope change | Phase 2 (spec) |
| Bug fix | Phase 4 (TDD — failing test first) |
| Provider migration | Phase 3.5 (PoC / sanity checks for new provider) |
| Aspirational becomes desired | Phase 3 (re-plan) |

Every merge still passes the full gate chain.

---

## Enforcement Summary

| Phase | Enforced by | Automated? |
|---|---|---|
| Brainstorm | Human confirmation | No |
| Spec | Human review | No |
| Plan | Assumptions grilled | No |
| Assumption validation | PoC / sanity checks + LLM review | PoC / sanity checks: yes. LLM review: manual |
| Implement (TDD) | Tests pass | Yes (test suite) |
| Verify | Tests + spec-coverage + quality + LLM | Tests/coverage/quality: yes. LLM: manual |
| Ship | CI green + human approval | CI: yes. Human: no |

## Tool Reference

### `verify-spec-coverage.ts`

A grep-based CLI script (no LLM) that compares tagged spec requirements against source code. Designed as a CI gate.

```
Usage: verify-spec-coverage [options]

  --spec <path>          Spec file path (default: spec/requirements.md)
  --code <path>          Code directory (default: src)
  --require-tags <tags>  Tags that must be found (default: [desired],[compromise])
  --exclude-tags <tags>  Tags to skip (default: [aspirational])
  --exit-on-fail         Exit non-zero on missing requirements (default: true)
  --format <fmt>         Output: table|json|summary (default: table)
  --threshold <n>        Keyword match ratio (default: 0.3)
  --help                 Show this help
```

**How it works:** Parses the spec for tagged lines, extracts significant keywords from each requirement, searches source files recursively for those keywords. Reports per-requirement coverage and summary by tag. Exit code is non-zero if any `[desired]` or `[compromise]` requirement is missing.

**Use in CI:**
```bash
verify-spec-coverage.ts --format summary
```

### Tools by Phase

| Tool | Phase | Purpose |
|---|---|---|
| `verify-spec-coverage.ts` | 5 (CI) | Structural spec-compliance check |
| Adversarial LLM agent | 3.5, 4, 5 | Semantic spec-compliance + quality review |
| Linter / type checker / formatter | 5 (CI) | Code quality |
| PoC / sanity checks | 3.5 | Prove external deps match assumptions |
| Full test suite | 4, 5 | Feature correctness |

## Adopting Mid-Project

If you have an existing project with a spec and partial implementation, see [adopt-mid-stream.md](adopt-mid-stream.md) for the 5-step adoption process — tag your existing spec, run the coverage tool, run adversarial review, and start filling gaps from Phase 3.5 without a big-bang restructure.

## The Two-Engine Approach

Spec compliance is checked by **two independent mechanisms** that must agree before a PR merges:

1. **Structural** (`verify-spec-coverage.ts`, grep-based, CI-friendly) — catches complete absence of a requirement
2. **Semantic** (adversarial LLM review, fresh agent) — catches partial or incorrect implementation

Both must pass. Standard code review (lint/type/format) is a third, orthogonal gate that catches code quality but cannot catch spec gaps — which is the whole motivation for this workflow.

