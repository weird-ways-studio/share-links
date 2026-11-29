<!-- Codex refinement recheck r3 of card C4 (8c381156), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: r2 review text, git diff 37a34e0..d8ebaed of the design, full design v3 at d8ebaed, and the r1 bundle's plan, decision, code and workflow excerpts). fix-now: 4 (r2: 7). -->

**No—v3 resolves several r2 findings, but four fix-now findings remain.** The main blockers are the restore fence, the reopen boundary, enrollment success detection and deployment shutdown.

I reviewed the supplied r2 review, diff, full v3 and source excerpts. Counterexamples below are permitted schedules, not observed incidents. Local execution failed with a `bwrap` namespace error; I ran no tests and wrote no review file. Mockup approval is accepted as supplied review context.

| r2 finding | Disposition in v3 |
|---|---|
| 1 Enrollment atomicity | Single-row request/challenge guard resolves the competing-claims problem. Terminal-effect success remains inconsistent: finding 3. |
| 2 Reopen boundary | **Unresolved.** The schedule is reclassified rather than excluded: finding 2. |
| 3 Older restore handlers | **Partly resolved.** Flow IDs, counters and deployment recovery help; the concrete SQL does not enforce the claimed fence: finding 1. |
| 4 Missing parent app | Separate tombstone table resolves the foreign-key mechanism. Read-back acceptance needs correction: finding 6. |
| 5 Already-approved deployment | **Partly resolved.** Cancellation is included, but deployment quiescence is not established: finding 4. |
| 6 Enrollment refusal matrix | **Resolved at design level.** Registration and assertion ceremonies are distinguished, with positive cases. |
| 7 Harness, final integration, renewal | **Resolved as an acceptance contract.** Transaction boundaries, foreign keys, C4e ownership and renewal cases are specified. |
| 8 Per-action authorization record | **Resolved at design level**, subject to the success-contract correction in finding 3. |
| 9 Leakage and shown-once scope | **Partly resolved.** Delayed responses and intended exposures are covered, but outcome 9 still contradicts the gate: finding 5. |
| 10 Conditional UI | **Resolved as a conditional contract.** Both Renew branches are specified; the choice and required mockup change remain prerequisites. |

1. **Fix-now — The concrete restore SQL does not enforce the claimed registry-side fence.**  
   **References:** §3.1 restore protocol, steps 1, 4–5; §11 answer 3.

   The general statement promises that every state-row write checks both `maint_flow` and the expected generation. But closing and reconciliation explicitly use:

   ```sql
   UPDATE state SET closed = 1, maint_flow = <flow> WHERE id = 1
   ```

   These statements can overwrite a newer flow’s fence. Reopen checks `maint_flow`, but includes no generation condition.

   A remaining schedule is:

   1. Duplicate recovery handlers for F1 have delayed registry operations.
   2. Another handler finishes F1; F2 starts and closes the gate, before F2’s generation deploy.
   3. F1’s delayed re-close overwrites `maint_flow` with F1.
   4. F1’s delayed reopen now matches, sets F1’s generation and clears `closed`.
   5. The currently deployed F1-generation gate can serve during F2’s closure.

   A unique active flow in LABELS cannot fence statements already dispatched toward REGISTRY.

   **Required correction:** specify enforceable predicates for initial close, post-restore fence installation, re-close and reopen. An older handler must be unable to overwrite a newer fence, as well as unable to reopen through it. Identify the expected generation at each transition and how retries distinguish “already completed” from “superseded.” Add the combined delayed **old re-close followed by old reopen** test.

   **Reason:** the design still permits a reachable reopening during a later restore.

2. **Fix-now — The reopen boundary still permits r2’s stalled-cancellation schedule.**  
   **References:** §3.1 restore step 5; outcome 6.

   V3 explicitly permits:

   1. Reopen claims the flow in LABELS.
   2. A cancellation commits to the journal while the registry remains closed.
   3. Its registry write stalls.
   4. Reopen clears `closed`.
   5. The cancelled link works until that write eventually lands.

   Calling step 2 an “ordinary post-reopen” operation does not exclude the schedule. It also conflicts with outcome 6’s promise that every link cancelled before or during the flow stays refused after reopening.

   The pre-claim check is useful: it protects entries through that point. It does not establish the stronger stated outcome.

   **Required correction:** enforce ordering for narrowing operations committed between the claim and physical reopening, so reopening cannot overtake their required registry effects. Alternatively, explicitly propose a narrower restore guarantee for Ben’s approval and update its outcomes and evidence consistently. The current text cannot promise both guarantees.

   **Reason:** the stated restore outcome remains unmet under the newly specified boundary.

3. **Fix-now — “Terminal effect changed exactly one row” is not valid for the stated recovery batch.**  
   **References:** §3.1 guarded-batch success rule and enrollment completion.

   Moving the registration challenge onto the request row resolves r2’s two-guard problem. However, the replacement success rule says the guard and the batch’s terminal effect both have `changes === 1`, agreeing “by construction.”

   Recovery ends by voiding every unused action challenge. A valid recovery may void **zero**, one or several challenges. Deleting older passkeys likewise has variable cardinality. If “terminal effect” means the last statement, successful recovery can commit fully and then be reported as failure.

   A handler-side mismatch check cannot undo an already committed batch. D1 supplies per-statement results and rolls back on statement failure; a successful zero-row update is not that failure. [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/), [return objects](https://developers.cloudflare.com/d1/worker-api/return-object/)

   **Required correction:** name the exact one-row completion effect used to determine enrollment success, separate from variable-cardinality cleanup. If that is a final completion marker, specify its guarded postconditions. Test valid recovery with zero and multiple unused action challenges, plus lost acknowledgement after the entire batch commits.

   **Reason:** the current success contract can reject a completed credential replacement and mislead its recovery path.

4. **Fix-now — Cancelling the workflow does not establish that an in-flight provider deployment has stopped.**  
   **References:** §3.4 emergency stop; outcome 6’s deployment consequences; C7 drill.

   Cancelling running and waiting jobs improves r2’s procedure. The remaining gap is between requesting cancellation and establishing that no deployment can still change the gate.

   GitHub cancellation proceeds through runner messages, signals and timeouts. Its documentation does not establish cancellation of an already-submitted Cloudflare operation. A Wrangler deployment can re-enable a dashboard-disabled `workers.dev` route. [GitHub cancellation procedure](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-cancellation), [Cloudflare route behavior](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

   Thus an unexcluded schedule remains: deployment is submitted, Ben disables the route and cancels the run, the route check sees it off, then the submitted deployment finishes and restores it.

   **Required correction:** establish completion or cessation of gate-changing work, including submitted provider operations, before declaring the cutoff established; then disable or re-disable addresses and verify refusal. Keep the deployment hold through confirmed journaled pause. Extend C7’s drill beyond a job **waiting** at the deploy step to a deployment already submitted but not completed.

   **Reason:** the emergency procedure can report an effective stop before access is restored by existing work.

5. **Refinement gap — Outcome 9 still prohibits an explicitly permitted token exposure.**  
   **References:** outcomes 4 and 9; supplied `gate-auth.mjs`.

   Outcome 4 permits the gate’s `Set-Cookie`. Outcome 9 says the planted label **and token** never appear in “a gate response.” The supplied gate necessarily returns the token in its successful link-response cookie.

   **Correction:** separate label prohibitions from token restrictions. Permit only the designated gate cookie exposure and the other explicitly listed token interfaces; continue prohibiting token-bearing redirect locations, unrelated headers, logs and responses.

   **Reason:** a correct implementation cannot satisfy both acceptance statements literally. This carries forward the unresolved portion of r2 #9.

6. **Refinement gap — Reconciliation’s read-back rule still assumes a link row exists.**  
   **References:** §3.1 cancellation batch and restore step 4; outcome 6.

   The new `cancelled` table correctly supports cancellation when both link and app are absent. But read-back still requires “every cancel target revoked.” In that case there is no link row whose `revoked` field can be read.

   **Correction:** define verification as a durable cancellation tombstone plus an absent or revoked link. Assert that this satisfies reconciliation and permits reopening in the restore-before-app case, without creating an app.

   **Reason:** the storage fix is sound, but its success predicate remains incomplete and could leave legitimate reconciliation permanently blocked.

7. **Refinement gap — The live Stage C measure must distinguish positive and negative cases.**  
   **References:** outcome 7; §5 Measures.

   The revised matrix correctly requires successful positive cases. Section 5 still measures “every outcome-7 attempt refused,” which now includes those positive attempts.

   **Correction:** require every negative case to refuse and every positive case to succeed, in both fixture and live evidence.

   **Reason:** the consequential measure contradicts the corrected acceptance matrix.

**What it means:** enrollment concurrency, transaction modeling, cancellation storage and final integration ownership are materially clearer. Mockup approval removes its existing taste gate. The four fix-now findings still prevent the refinement from supporting its security and recovery outcomes; the three acceptance corrections should be incorporated before the next recheck.

Ready to be marked Defined once the pending Ben decisions and prerequisites of section 9 are met: **no**.  
**fix-now count: 4**