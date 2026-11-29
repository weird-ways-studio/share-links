<!-- Codex refinement recheck r4 of card C4 (8c381156), 2026-11-28: the fourth round, a stop condition of instruction.review-rounds-until-aligned. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: r3 review text, git diff d8ebaed..f798f67, full design v4 at f798f67, r1 bundle's plan, decision, code and workflow excerpts). fix-now: 2 (r3: 4). The fixes in design v5 are UNREVIEWED. -->

**No—v4 resolves five r3 findings, but two fix-now findings remain.** The restore retry protocol can leave a completed flow closed, and the emergency-stop check still does not establish deployment quiescence.

I reviewed the supplied r3 review, v4 diff, full refinement and source excerpts. Counterexamples below are permitted schedules, not observed incidents. Local execution failed with a `bwrap` namespace error; I ran no tests and wrote no review file. Statements that cases are “tested” remain builder claims without supplied results.

| r3 finding | Disposition in v4 |
|---|---|
| 1 Restore fence | **Partly resolved.** The generation lock addresses the supplied cross-flow reopening schedule; same-flow delayed re-close remains unsafe for recovery: finding 1. |
| 2 Reopen boundary | **Resolved at design level.** Refusing actions inside the authorization batch during `reopening` excludes the stalled-cancellation schedule. Acceptance wording needs updating: finding 3. |
| 3 Enrollment success | **Resolved at design level.** The passkey insert supplies the named one-row completion effect; variable-cardinality cleanup is excluded. |
| 4 Deployment shutdown | **Unresolved.** A deployment-list snapshot does not establish that submitted operations have stopped: finding 2. |
| 5 Token exposure contract | **Resolved.** Label prohibitions and permitted token exposures are separated. |
| 6 Cancellation read-back | **Resolved.** Tombstone present plus link absent or revoked handles a missing app/link. |
| 7 Stage C measure | **Resolved.** Positive and negative cases now have distinct expectations. |

1. **Fix-now — A delayed re-close from the same flow can close the gate after successful reopening, with no working retry.**  
   **References:** §3.1 restore transition table, retry rules and steps 4–5; outcome 6.

   The new re-close permits:

   ```sql
   SET closed = 1, maint_flow = F
   WHERE id = 1 AND maint_flow <= F
   ```

   This also matches a successfully completed row: `maint_flow = F, generation = T, closed = 0`.

   A permitted schedule is:

   1. A duplicate recovery handler has its re-close delayed.
   2. Another handler completes reconciliation and reopening; `LABELS` records `open`, and the registry contains `(F, T, closed=0)`.
   3. The delayed re-close executes, producing `(F, T, closed=1)`.
   4. Retrying reopen matches nothing because its predicate requires `generation <> T`.

   Neither read-back outcome applies: the row is not “already done” because it is closed, and it is not superseded because `maint_flow = F`. A normal next load sees the flow as `open` and has no specified repair.

   **Required correction:** make re-close unable to undo that flow’s completed reopen, and define recovery for every reachable retry state. The recorded `g0` currently participates in no predicate. Add a delayed **same-flow re-close after successful reopen** case, including restart and lost acknowledgement, proving both correct registry state and truthful phase reporting.

   **Reason:** this breaks the specified crash/retry recovery contract. It fails closed; this counterexample does **not** demonstrate unauthorized access.

2. **Fix-now — “No newer deployment exists” still does not prove submitted deployment work has ceased.**  
   **References:** §3.4 step 2; §12 answer 4; C7 emergency drill.

   GitHub describes cancellation of runner processes; it does not establish cessation of an already-submitted provider operation. Cloudflare’s deployment-list endpoint describes recorded deployments, including the latest serving deployment; it supplies no documented guarantee that an unchanged list means no submitted operation remains outstanding. [GitHub cancellation procedure](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-cancellation), [Cloudflare deployment-list contract](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/deployments/methods/list/)

   Therefore v4 still does not exclude:

   1. Deployment work is submitted.
   2. GitHub finishes cancellation.
   3. The deployment-list check shows no newer deployment; route checks refuse.
   4. Submitted work finishes afterward and re-enables the address.

   This is an inference about a schedule the supplied evidence leaves unexcluded, not a claim that Cloudflare has exhibited it. Wrangler redeployment re-enabling a dashboard-disabled `workers.dev` route is documented. [Cloudflare route behavior](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

   The opposite case also lacks a path: if the submitted deployment finishes **before** inspection, “no deployment newer than the one live before the stop” can never become true, even after all work has ceased.

   **Required correction:** specify observable completion or cessation of all outstanding gate-changing operations, including address-setting effects. Account for operations that complete during shutdown; then disable addresses and verify refusal. If existing access cannot establish cessation, report the cutoff as unconfirmed and specify the fallback. C7 must test these orderings; merely adding a submitted-deployment drill does not supply the missing completion criterion.

   **Reason:** the emergency procedure can still declare a durable cutoff without evidence that it will hold.

3. **Refinement gap — Outcome 6 still requires a cancellation commit that the new boundary prohibits.**  
   **References:** outcome 6; §3.1 restore step 5.

   Outcome 6 retains “a cancel committed just before and just after the reopen claim with its registry write stalled.” Under v4, the post-claim cancellation must be refused before its journal commit while the phase is `reopening`.

   **Correction:** distinguish three cases: pre-claim commit forces reconciliation; an attempt during `reopening` is refused with no journal entry; an attempt after phase `open` follows ordinary cancellation semantics.

   **Reason:** the acceptance test currently contradicts the correction that resolves r3 finding 2.

**What it means:** enrollment completion and the acceptance corrections are materially improved. Two recovery blockers remain. This fourth round ends the allowed review sequence for this submission; its unresolved findings remain visible, and section 9’s decisions and prerequisites alone are insufficient for Defined.

Ready to be marked Defined once the pending Ben decisions and prerequisites of section 9 are met: **no**.  
**fix-now count: 2**