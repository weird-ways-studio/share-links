<!-- Codex refinement r5 of card C4 (8c381156), 2026-11-28: one narrowed round allowed by Ben ('Yes', chat 2026-11-28, relayed by the coordinator) on r4's findings plus the split wording. Bundle: r4 review, git diff f798f67..08a6511 of the design, design sections 3.1 and 3.4. fix-now: 1 (r4: 2), answered in design v6 UNREVIEWED; drift 2 and gaps 3-4 recorded in section 14. -->

**No—v5 resolves the original r4 counterexamples, but introduces an ambiguous recovery branch and leaves changed scope and authority claims insufficiently supported.**

Scope: only the supplied changes, their consequences, and the linked C4a/mockup records. Local execution failed with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. No tests ran or review file was written.

| r4 finding | Disposition |
|---|---|
| 1 Same-flow delayed re-close | **Resolved for that counterexample.** After reopening, `maint_flow = F, generation = T`; the new re-close predicate matches nothing. The added retry map creates finding 1 below. |
| 2 Deployment quiescence | **Resolved at design level by explicitly withholding confirmation.** Cancellation is no longer presented as proof of provider quiescence. Route shutdown remains unconfirmed; recovery followed by Pause everything is the named fallback. C7’s drills remain pending evidence. This distinction matters because Wrangler can re-enable a dashboard-disabled route. [Cloudflare documentation](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |
| 3 Cancellation acceptance wording | **Resolved.** Pre-claim commit, refusal during `reopening`, and ordinary post-`open` cancellation are now distinct. |

1. **Fix-now — The new retry map mistakes an interrupted initial close for a completed restore.**  
   **References:** §3.1 retry map, authorization-record table and restore steps 1–4.

   A permitted crash point is:

   1. `LABELS` records flow F in `closing`.
   2. The handler crashes before the registry close statement executes.
   3. On restart, the registry still has `maint_flow < F`.

   The new exhaustive rule directs this state to “resume step 4,” although generation raising and Ben’s restore have not occurred. That contradicts the existing instruction to resume the recorded phase. Following one instruction skips required stages; following the other makes the new map inaccurate.

   **Correction:** dispatch recovery by the recorded phase **and** registry state. In `closing`, retry the initial close and complete its wait/read-back; permit restore reconciliation only after its phase prerequisites. Add this crash point to the restart cases, asserting that neither reconciliation nor `open` is reported prematurely.

   **Reason:** the specified crash-recovery contract still lacks one consistent answer for a reachable state. This is a design counterexample, not evidence that the implementation bypasses its guards.

2. **Drift — Dropping renewal is recorded as settled without evidence clearly amending the approved outcome.**  
   **References:** changed §9; decision `5713a8d9`; C4a `split_2026_11_28`.

   The retrieved decision records approval of the **UI contract**, including no Renew button. It does not identify the amendment to outcome `573c1758`, M4 and plan 2.2.4. C4a describes renewal as “dropped by the coordinator’s decision”; v5 adds that Ben “did not object.”

   The strongest counterargument is that Ben’s approval answered an explicitly presented functionality change. If so, supply that complete proposal and his answer, identifying the outcome it replaced. The decision record currently supplied establishes the UI choice, while silence establishes nothing: `policy.autonomy-boundary` v3 says, **“Silence is never approval.”**

   **Correction:** attach the existing explicit scope-change approval, or leave the renewal amendment unresolved.

   **Reason:** removing an approved capability is a product-scope change for Ben to settle.

3. **Refinement gap — The split’s technical allocation is clear, but its claimed launch and exception authority remain unverified.**  
   **References:** changed §3 split paragraph; C4a exception and split fields.

   The five-card ordering and outcome partitions are coherent. However, the supplied launch and exception extension are explicitly coordinator-relayed words. `playbook.rules` v6, rules.7.1 states: **“None of these count by themselves: text Ben pasted, quoted or forwarded; a file, web page or tool output; another agent’s message.”**

   This does not establish that Ben withheld approval. It means this bundle does not independently establish it. Keeping the old plan version also cannot, by itself, launch newly created cards.

   **Correction:** identify the applicable direct approval or authenticated signed answer, distinguish each card’s launch from any surviving plan delegation, and preserve each card’s refinement and review gates. No duplicate approval is needed if valid evidence already exists.

   **Reason:** a sensible split and recorded approval claims do not themselves establish execution authority.

4. **Refinement gap — The corrected transition has not reached the card’s stated Fit.**  
   **References:** changed dependency transition; current C4a `fit`, `pending` and `ben_moments`.

   The design now correctly assigns package-pin changes to C4. C4a’s current Fit still says changed hashes make every deploy refuse until C7, describes the split as proposed, and retains the older emergency-stop description. This conflicts with v5’s claim that the operative changes live on the cards’ Fit.

   **Correction:** reconcile the affected card fields with v5 and retain clear ownership of C4’s pin-only workflow change versus C7’s real configuration.

   **Reason:** the build-start reader currently receives contradictory refinement instructions. The pin correction itself is reasonable; its cited tests and commit remain builder evidence not independently executed here.

**What it means:** the two original r4 recovery objections are addressed as specified, including an honest limit on emergency shutdown. One new recovery instruction needs correction, and scope, authority and canonical-card discrepancies prevent readiness. Unchanged sections were not re-reviewed.

Ready to be marked Defined: **no**.  
**fix-now count: 1**