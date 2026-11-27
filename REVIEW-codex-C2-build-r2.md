# Codex build review r2 -- C2 narrowed recheck at 3841d60

Reviewer: Codex (codex exec, read-only; bundle = build r1 findings + diff f1beb84..3841d60 + full history-scan.mjs). Verbatim final answer, except one example token redacted by the builder (marked) because the history scan refuses it. Open fix-now: 2 (r1 #2, r1 #5); refinement gap r1 #7; drift r1 #8.

The recheck leaves **2 fix-now findings**, plus the refinement gap and size drift. This assessment uses only the pasted material; no commands were run.

1. **r1 #1 — Resolved.** Exact comparison with `EXPECTED` now rejects weakened refusals, omitted deployments or SHA tagging, and unexpected nested fields or environment values. The added mutation fixtures cover the reported bypasses.

2. **r1 #2 — Fix-now, partially resolved.** Ordinary `/32` hosts are now detected, but `hits()` removes `100.64.0.0/10` before **every** rule runs. This can suppress an explicit deny-list match, and the unbounded replacement also exempts that prefix inside text such as `<the range name followed by more digits>` (redacted by the builder).

   **Reason:** A documented range exception must not disable secret or deny-literal checks. Apply the exception only to the tailnet-address rule, with boundaries around the complete range notation. Add refusal fixtures for an extended suffix and a denied literal containing the exempt range.

3. **r1 #3 — Resolved.** The final summary now sanitizes each ref through `cut()`. The added CLI fixture checks the denied-ref finding and complete captured output.

4. **r1 #4 — Resolved.** `hits(text, rules)` scans the complete commit, including additional headers. The new `encoding` header fixture covers the original omission.

5. **r1 #5 — Fix-now, evidence still incomplete.** The notes now supply the full bootstrap ID, expected CODEOWNERS bytes, a no-workflow assertion, builder `/verify` results, and lockfile properties. However, the rewrite map, preservation-check implementation and raw result remain references to omitted material; the lockfile itself remains absent. Bootstrap contents are described rather than supplied as the requested command output.

   **Reason:** These additions document claims but do not complete the required provenance and review evidence. Supply those existing artifacts and bind the reviewed build to its full C2 commit ID. The coordinator’s independent `/verify` is a later gate and **is not an open finding in this review**.

6. **r1 #6 — Resolved.** The additions provide the concrete private repository request, description, remote-add command and explicitly named first-push refs. Filing remains the coordinator’s step.

7. **r1 #7 — Refinement gap, still open.** The v1.4 explanation discloses the organization-action allowance and compensating controls, but Outcome 7 still says “allow only the two actions at their pinned SHAs.” Those statements remain inconsistent. The availability claim is also explicitly from memory.

   **Reason:** Rewrite the operative Outcome to match the proposed restriction. Identify the relaxation for Ben’s required scope decision; retain the live settings check as pending. The exact-workflow check supports the stated compensation but does not make the GitHub setting itself narrower.

8. **r1 #8 — Drift, still open.** The justification remains concrete, but the added workflow specification increases implementation size further. The repeated approximately 230-line figure appears to describe the earlier build.

   **Reason:** Update the size accounting and retain Ben’s explicit keep-or-cut disposition. This is scope growth, not an additional security defect.

What it means: the workflow enforcement, ref-summary redaction, commit-header scanning and repository-request deliverable now address their r1 findings. The range exception and missing provenance artifacts still prevent acceptance of the reviewed boundary. Reported test results were not independently reproduced here.

Ready to merge-ask: no. Open fix-now count: 2.
