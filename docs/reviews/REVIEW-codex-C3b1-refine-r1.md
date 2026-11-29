<!-- Codex refinement review r1 of card C3b-1 (1cfdf029), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: docs/reviews/C3b1-refine-design.md as of this commit, plan v5.2 excerpts 2.5.6/2.7/2.9/5/6.2/7/12, scripts/check/m7.mjs, scripts/check-share.mjs, render(), docs/SETUP-SITTING-2.md, C2 retro Visit 2b excerpt). -->

The refinement is **not ready to be marked Defined**.

1. **Fix-now — Stage A coverage is not established.** `runStage()` checks one result per roster ID, while X1/X2 each bundle several operations. One successful responder can therefore conceal missing attempts. Map every plan-required operation, credential and anonymous case to evidence, including deployment approval, branch workflows, CODEOWNERS, collaborators and the administrative-path inventory. Preserve safety-refused attempts as `not run`.

2. **Fix-now — A1’s canonical authorization contradicts its proposed live action.** Existing code marks A1 `read: true`, without `ben: true`; the refinement assigns it a fresh approval write. That responder could execute without the runner’s authorization check. Separate the supporting read from the mutation, or correct its canonical requirements and test unauthorized refusal.

3. **Fix-now — Provider acceptance is conflated with gate failure.** Outcome 1 stops on every accepted write, but plan 2.5.6 explicitly separates acceptance from whether the gate held. An accepted rerun, for example, can leave deployment awaiting Ben. Specify the gate-held criterion for each operation; forbidden administrative changes must still stop the run.

4. **Fix-now — The proposed authority line omits planned mutations.** It does not explicitly cover B8’s Worker-settings patch, B9’s namespace creation, or the scope experiment’s namespace deletion. Enumerate those bounded actions in the proposal Ben will actually authorize. Possession of a key does not supply consent.

5. **Fix-now — Recovery for accepted Stage A mutations is underspecified.** “Reverted at once” supplies neither safe payloads nor recovery evidence for secret replacement, ruleset changes or organization settings. Define canary targets, captured prior state and restoration for each mutation. An existing secret must not be overwritten when its previous value cannot be recovered.

6. **Fix-now — The permanent tunnel exception prevents alert resolution.** After a genuine failure clears, the checker can remain exit 2 indefinitely because of the accepted tunnel row. The wrapper closes items only on exit 0, leaving the earlier urgent item stale. Specify reconciliation when only the accepted exception remains, without closing unrelated security findings.

7. **Refinement gap — Timer delivery and monitoring lack outcome evidence.** Fixtures establish decision logic, but the card names no live proof of timer execution, Brain filing/deduplication, failed-unit reporting or the 36-hour detector. Add bounded integration evidence; put readings requiring elapsed time on check cards with the corresponding outcome explicitly pending.

Resolve these before marking the refinement Defined. Nothing here requires bringing C3b-2 experiments into this card.

fix-now count: 6