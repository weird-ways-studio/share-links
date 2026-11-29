<!-- Codex narrowed recheck r6b of the r6 fixes (238f149..9b71630), card C3b-1 Step A, 2026-11-29. Same invocation as r6. -->

**Four r6 findings are closed; X2a remains fix-now.** I reviewed every supplied changed line and its consequential effects. Studio-os at `ec86449` remains outside this diff.

1. **Fix-now — X2a checks that Ben is an eligible reviewer, not that his approval is required.**  
   Location: `scripts/check/responders.mjs`, `benGate`.

   `.some(...)` accepts a reviewer list containing Ben **and another user or team**. GitHub requires approval from only one listed reviewer, so that other reviewer can release the deployment without Ben. The responder would nevertheless report `held` after cancellation. [GitHub required-reviewer semantics](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments#required-reviewers)

   This leaves r6 finding 5 partially unresolved: the new code proves the expected environment has a reviewer gate including Ben, but does not establish **Ben’s required approval**.

   Require the observed reviewer list to contain exactly the expected User `cfg.ben`, with no alternative user or team. Add fixtures for `[Ben, another user]` and `[Ben, a team]`; neither may produce `held`. Preserve cancellation and reconciliation on these negative paths.

The other r6 findings are resolved in the supplied diff:

1. **B3/B4 ownership:** `stmt()` now requires affirmative success from exactly one CREATE statement before DROP. Missing, empty and failed results cannot reach cleanup. DROP and recount checks are also strengthened.
2. **C1/W2 durable capture:** the required raw `save0()` precedes branch creation; failure returns `notRun` before mutation. The fixtures cover both rows.
3. **INV scoped helpers:** the key-name query covers generic and URL-scoped helpers without reading values or executing helpers. The added fixture checks the scoped-helper countercase.
4. **A6 required exits:** configuration must cover exits 0 and 1 on distinct commit entries. The added negative fixtures cannot produce `held`.

**Later:** the four previously identified items remain later: direct Stage B `.prior` regression coverage, `logHas()`’s shared variable, row-marker journal failure handling, and the stale Stage B comment. These changes introduce no newly identified later finding.

**Refinement gap:** B1/B2’s content representation remains unresolved. Keep the discovery read and document the actual response representation before Stage B.

**Drift:** none newly identified; settled exceptions and exclusions remain untouched.

**Checks:** supplied evidence reports 289 tests passing, history scan PASS and identifier guard PASS. I could not independently rerun them: the command runner failed before execution with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. Repository retrieval also failed because the GitHub connection requires reauthentication. This verdict therefore rests on the complete supplied diff and evidence; no files changed and no live probes ran.

**What it means:** the changes resolve four blockers and substantially tighten X2a, but Step A is not yet confirmed. X2a can still overstate whose approval holds the deployment.

fix-now count: 1