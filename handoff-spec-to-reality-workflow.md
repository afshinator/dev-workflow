# Handoff: Full-Development-Cycle Workflow with Embedded Spec Verification

## Goal

Design a **generic, project-portable workflow** that covers the entire development lifecycle — brainstorm → spec (tagged requirements) → plan (external deps listed) → assumption validation → implement (TDD, provider-separated) → verify (spec-coverage + automated review + adversarial LLM review) → ship → maintain — with **automated spec-vs-code verification** and **code quality gates** baked into every phase.

The motivating problem: a structured spec (§2.4 "All five timeframes are always evaluated") survived 8 adversarial human reviews without being caught as only 1 of 5 implemented. Standard code review catches code quality but not spec compliance.

## Two Deliverables

1. **verify-spec-coverage.ts** — a config-driven CLI script (grep-based, no LLM) that compares tagged spec requirements against code, for CI gates
2. **Full-cycle workflow skill** — a SKILL.md orchestration doc that chains brainstorm → spec → plan → implement (TDD) → verify → ship → maintain, with explicit gates at every phase including:
   - **TDD-driven implementation** (red-green-refactor) on every feature and bug fix
   - **Automated code quality review** (lint, typecheck, format) baked into the CI gate
   - **Adversarial LLM code review** — separate agent (fresh context, no implementation history), human-invoked, runs after every spike and per-TDD-slice or per-PR depending on chunk size
   - **End-to-end tests** implemented at the tail end of each feature cycle
   - **Spec-coverage checks** comparing requirements against code automatically

## Key Design Patterns

### Requirement tagging

Every spec requirement gets a tag to distinguish ideal behavior from stack/provider-induced compromises:

| Tag | Meaning |
|---|---|
| `[desired]` | What we want, no external constraint |
| `[compromise]` | Accepted tradeoff due to provider/stack limitation |
| `[stack-bound]` | Dictated by a specific provider choice |
| `[aspirational]` | Not implemented yet, tracked for future |

Tags appear inline in the spec document (e.g., `[desired] Dashboard loads <200ms`). The plan doc and spec-coverage checker use them to differentiate "not done" from "deferred by choice."

### Provider-separated code structure

Code physically separates the ideal abstraction from the binding to a specific stack:

```
src/
  interfaces/        # Ideal contracts (maps to [desired])
  providers/         # Stack-specific implementations
    supabase/
    vercel/
    stripe/
  compromises/       # Explicit tradeoffs with ADR references
```

A refactor to a different provider means only `providers/` changes. The `compromises/` directory makes every concession visible and traceable to its ADR.

### Assumption validation gate (Phase 3.5)

Between plan approval and full TDD implementation, the first engineering action is to validate every foundational assumption about external dependencies:

1. Each external dependency + assumed behavior is listed explicitly in the plan doc
2. The first TDD cycle writes **contract tests** against the real API (not mocks)
3. If any assumption fails (API doesn't exist, returns unexpected shape, auth differs), the plan is revised before building anything else on top
4. After the spike, the implementer invokes an **adversarial LLM code review** of the contract tests + findings

This catches "the API we thought existed doesn't" after 1-2 hours instead of 1-2 weeks.

### Adversarial LLM code review

Code review against spec/plan compliance, run by a separate agent with no context of the implementation work:

- **Reviewer**: a fresh agent session — no conversation history, no memory of what was built or why. Only the code + the spec requirements + plan for this slice.
- **Checklist**: not a static global document. The reviewer gets the spec requirements tagged for this slice + the plan's task breakdown for this slice. That *is* the checklist. Every finding maps back to a specific spec/plan item.
- **Timing**: mandatory after every spike (Phase 3.5). Thereafter at the implementer's discretion — per TDD slice for large chunks, once per PR for small ones.
- **Output**: a written report, attached to the PR or delivered to the human reviewer. Advisory — does not block merge.
- **Scope**: spec compliance first ("did you implement what the spec says?"), then correctness, edge cases, error handling, security. The reviewer explicitly notes anything that looks like a spec gap *separately* from code quality issues.

## Current State

- Researched: Semcheck (Go CLI, AI spec compliance), Specmatic (API contracts), Adyy Osmani's doubt-driven-development (adversarial review pattern), agent-skills-reference.md (confirmed no existing spec-to-reality checker)
- Proposed two-engine approach: structural (CLI script, CI-friendly) + semantic (adversarial agent review per task)
- All findings in conversation history, nothing on disk

## What Should Happen Next

1. `brainstorming` skill to fully explore requirements
2. `writing-plans` to plan implementation of both deliverables
3. `grill-with-docs` to stress-test design against project domain model before coding
4. Build: verify-spec-coverage.ts → workflow SKILL.md → config schema → docs
5. Automated code review configuration (lint, typecheck, format)
6. E2E test framework selection and integration
7. Test end-to-end on a real feature or bug fix

## Skills for Next Session

- `brainstorming` — before anything else
- `writing-plans` — plan the deliverables
- `writing-skills` or `skill-creator` — to create the workflow SKILL.md
- `grill-with-docs` — stress-test before implementation

## References

- `github.com/addyosmani/agent-skills` — doubt-driven-development adversarial review pattern
- `github.com/rejot-dev/semcheck` — similar external tool
