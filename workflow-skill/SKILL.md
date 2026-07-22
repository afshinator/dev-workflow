# Spec-to-Reality Workflow Skill

Full-development-cycle workflow: brainstorm → spec (tagged) → plan (assumptions listed) → assumption validation → implement (TDD, provider-separated) → verify (spec-coverage + automated checks + adversarial LLM review) → ship → maintain.

**Use when:** starting a feature/project/refactor, spec compliance matters, external dependencies are assumed not verified, or work may be handed off.
**Prerequisites:** Node 18+, `verify-spec-coverage.ts` on PATH.

---

## Phase 1: Brainstorm

Goal->Gate: Shared understanding confirmed by requestor.

1. Clarify intent, constraints, success criteria
2. Identify unknowns and risk areas
3. List external systems, APIs, providers the work touches
4. Record non-functional expectations (performance, security, scale)

---

## Phase 2: Spec

Goal->Gate: `spec/requirements.md` human-reviewed, tags accurate, no ambiguous items.

Every requirement gets one tag:

| Tag | Gate |
|---|---|
| `[desired]` | Required — must be found in code |
| `[compromise]` | Required — must be found in code |
| `[stack-bound]` | Informational — doesn't block |
| `[aspirational]` | Excluded — not checked |

Be specific: `[desired] Dashboard loads <200ms` not `[desired] Fast dashboard`.

---

## Phase 3: Plan

Goal->Gate: `docs/plan/<feature>.md` listing slices + external deps + assumed behavior. Grill: "Prove this API exists. What if it returns 500?" Unprovable assumptions go in the first validation slice.

1. Break spec into vertical slices (riskiest or least-dependent first)
2. Per slice: which spec requirements it addresses, external API/endpoint + expected shape, key assumptions
3. Define verification approach per slice

---

## Phase 3.5: Assumption Validation

Goal->Gate: Contract tests pass against real APIs. Adversarial LLM review done.

1. Write contract tests (no mocks, real API) for the riskiest assumption
2. Pass → proceed. Fail → revise plan/spec before writing feature code
3. Invoke adversarial LLM code review of contract tests + findings

```typescript
// tests/contracts/<provider>.test.ts
test("GET /v2/accounts returns expected shape", async () => {
  const res = await fetch(URL, { headers: AUTH });
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.data).toBeDefined();
});
```

---

## Phase 4: Implement (TDD, Provider-Separated)

Goal->Gate: All tests pass. Directory structure matches pattern. Adversarial review at implementer's discretion.

1. per-slice red-green-refactor:
   - **Red:** failing test for one requirement
   - **Green:** minimum code to pass
   - **Refactor:** clean up
2. After each slice, full test suite must pass before next slice

Directory structure:

```
src/
  interfaces/        # Ideal contracts ([desired])
  providers/<x>/     # Stack-specific implementations
  compromises/       # Explicit tradeoffs with ADR refs
```

`interfaces/` has no provider deps. `providers/` is swappable. `compromises/` links to ADRs explaining why.

---

## Phase 5: Verify

Goal->Gate: Tests pass + `verify-spec-coverage.ts` exits 0 + all quality tools pass + adversarial review done.

1. Run full test suite (unit, integration, E2E, contract)
2. `verify-spec-coverage.ts --spec spec/requirements.md --code src` — non-zero exit if any required missing
3. Linter, type checker, formatter
4. Adversarial LLM review (if not already per-slice)

---

## Phase 5a: Adversarial LLM Code Review

**Separate agent, fresh session, no implementation history.** Receives: spec reqs for this slice + plan breakdown + code. That's the checklist.

Review priority: spec compliance → correctness → edge cases → error handling → security.

Output: written report with spec gaps *separately* from code quality issues, each mapped to a spec/plan item. Advisory — doesn't block merge.

**Timing:** mandatory after Phase 3.5 spikes, at implementer's discretion during Phase 4 (per-slice for large chunks, per-PR for small), must run in Phase 5 if skipped earlier.

---

## Phase 6: Ship

Goal->Gate: CI green + human approves.

Human PR review with spec-coverage + adversarial reports as reference. Merge to target branch.

---

## Phase 7: Maintain

| Situation | Re-enter at |
|---|---|
| Scope change / new requirement | Phase 2 (spec) |
| Bug fix | Phase 4 (TDD): failing test first |
| Provider migration | Phase 3.5 (contract tests for new provider) |
| Aspirational becomes desired | Phase 3 (re-plan slice) |

Every merge still passes the full gate chain.

---

## Quick Reference

| Phase | Gate |
|---|---|
| Brainstorm | Shared understanding |
| Spec | Reviewed tagged requirements |
| Plan | Assumptions grilled |
| Assumption validation | Contract tests pass + LLM review |
| Implement (TDD) | Tests pass + correct structure |
| Verify | Tests + spec-coverage + quality + LLM review |
| Ship | CI green + human approval |

| Tool | When | Purpose |
|---|---|---|
| `verify-spec-coverage.ts` | Phase 5 CI | Structural spec-compliance |
| Adversarial LLM agent | Phase 3.5, 4, 5 | Semantic spec-compliance + quality |
| Lint/typecheck/format | Phase 5 CI | Code quality |
| Contract tests | Phase 3.5 | Prove external deps match assumptions |
