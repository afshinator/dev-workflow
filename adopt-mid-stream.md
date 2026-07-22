# Adopting the Workflow Mid-Stream

You have an existing project with a spec, a plan, and partially written code. You want to adopt this workflow without restarting from scratch. Here's how.

## Step 1: Tag your existing spec

Go through `spec/requirements.md` (or wherever your spec lives) and add one tag per line:

| Tag | Use when |
|---|---|
| `[desired]` | Core requirements that must exist in code |
| `[compromise]` | Deliberate tradeoffs you already accepted |
| `[stack-bound]` | Behavior dictated by a provider choice you've already made |
| `[aspirational]` | Items you want but haven't built yet |

Don't rewrite. Just annotate what's already written.

**Before:**
```
Dashboard loads in under 200ms
Connect to Coinbase via API
```

**After:**
```
[desired] Dashboard loads in under 200ms
[desired] Connect to Coinbase via API
```

## Step 2: Run the coverage tool

```bash
verify-spec-coverage.ts --spec spec/requirements.md --code src
```

This produces a gap report — every `[desired]` and `[compromise]` requirement that has zero matching code. These are your concrete backlog of unimplemented requirements.

## Step 3: Invoke adversarial LLM review

Run an adversarial review on the existing code + spec to catch *partial* implementation gaps (the 1-of-5-timeframes problem) that grep can't detect. Use a fresh agent session with no implementation history. Provide: the tagged spec, the plan, and the current code.

## Step 4: Start building from Phase 3.5

With the gap list and adversarial findings in hand, enter the workflow at Phase 3.5 (Assumption Validation):

1. Pick the riskiest unimplemented requirement from the gap list
2. Validate any external dependencies it relies on (contract tests against real APIs)
3. Invoke adversarial LLM review of the contract tests
4. Proceed to Phase 4: TDD implement the gap

## Step 5: Refactor existing code opportunistically

Move existing code into the workflow's directory structure only when you touch it for other reasons:

```
src/
  interfaces/        # Ideal contracts ([desired])
  providers/<x>/     # Stack-specific implementations
  compromises/       # Explicit tradeoffs with ADR refs
```

Don't do a big-bang restructure — refactor file-by-file as you modify them during TDD cycles.

## What happens to existing gates

The workflow gates don't care how much code existed before adoption. They only check what's true now:

- **Coverage tool** reports what's missing. That's your backlog.
- **Tests** must pass. Existing tests become the baseline.
- **Adversarial review** runs on whatever code exists. Findings are future work.

You can have a partially implemented system pass all gates — the gates just ensure you're not regressing or shipping blind spots.
