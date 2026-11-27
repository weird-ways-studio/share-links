# Codex build review r3 -- C2 narrowed recheck

Reviewer: Codex (codex exec, read-only; bundle = build r2 + diff 3841d60..HEAD + full build notes + raw main tree + full lockfile). Verbatim final answer. Open fix-now: 1 (r1 #5, receipts for the final boundary); r1 #7 and #8 go to Ben.

**One fix-now evidence gap remains.** The range-exemption correction looks sound, and the original provenance artifacts are now supplied. The latest code and second history rewrite still lack a current validation receipt.

Reviewed boundary: C2 `11b8c9e1ff9b38180e93088764898892125000fe`; bootstrap `8c10054724470436eeca016519157e8c09646ff1`. Assessment uses only the pasted material; no commands were run.

1. **r1 #2 — Resolved in the supplied code.** The exemption now applies only to the `tailnet address` rule. Deny-literal, secret and email checks receive the original line. The boundaries reject the reported extended suffixes, and the added assertions cover both longer tokens and an explicitly denied range literal. Execution of those assertions remains unproven here, as covered below.

2. **r1 #5 — Fix-now, original omissions resolved but final validation incomplete.** The bundle now includes the rewrite map, preservation-check implementation and output, raw bootstrap tree listing, full lockfile and full reviewed commit ID. The lockfile supplies concrete registry URLs, integrity values and the exact Wrangler version.

   However, the preservation output covers the **first** rewrite and ends at the earlier C2 tip. The second rewrite is supported only by a narrative statement containing placeholder diff arguments. Likewise, the supplied full-test receipt is explicitly from before r2, preceding the newly added scanner assertions.

   **Reason:** The latest scanner change and history mutation need evidence against the final reviewed boundary. Supply:
   
   1. A post-fix builder test receipt covering the added assertions.
   2. The second rewrite’s actual before/after tips and raw preservation/diff result establishing the claimed single-line redaction.
   3. Final-ref history-scan and guard output identifying the reviewed C2 tip and unchanged bootstrap.

   This requests evidence for the changes since r2, not another review of unchanged implementation. The coordinator’s independent `/verify` remains a separate later gate.

3. **r1 #7 — Refinement gap, wording corrected; Ben’s decision remains open.** The operative Outcome now explicitly admits organization-owned actions and reusable workflows and identifies the exact-workflow check and code-owner review as compensation.

   **Reason:** The contradiction identified in r2 is addressed, but accepting the weaker restriction changes the approved Outcome. The builder cannot settle that decision. The live settings check also remains pending; this review does not verify GitHub’s available settings.

4. **r1 #8 — Drift, accounting corrected; Ben’s decision remains open.** The notes now report 319 lines with comments and 277 without, acknowledge both exceeded bounds, and retain the justification.

   **Reason:** Accurate accounting resolves the stale-size issue. Keeping or cutting the additional scope remains Ben’s call.

The redacted r1 review preserves the finding’s meaning and labels the alteration. No additional source-code defect was identified in the supplied changes. Previously resolved findings remain closed.

**What it means:** The scanner correction addresses the reported bypass, and the supplied artifacts substantially complete the provenance review. Current validation evidence still stands in the way, alongside Ben’s size and Outcome 7 decisions and the separate independent `/verify` gate. No test failure is established here.

Ready to merge-ask: no  
Open fix-now count: 1.
