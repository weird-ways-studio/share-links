# Codex build review r4 -- C2 narrowed recheck (last round)

Reviewer: Codex (codex exec, read-only; bundle = build r3 + build-notes diff + raw receipts at d469622). Verbatim final answer. Open fix-now: 1 (r1 #5: raw content diff of the second history edit). Four-round stop (instruction.review-rounds-until-aligned): the finding stays open and goes to Ben's queue via the coordinator; the builder added the raw diffs to BUILD-NOTES-C2.md after this round (unreviewed).

**One narrow evidence gap remains.** The final test and scan receipts address two of r3’s three requests; the second rewrite’s output establishes which file changed, but not the claimed single-line content change.

Reviewed receipt boundary: C2 `d469622db68987f44e5b04c20b6a0811074d296a`; bootstrap `8c10054724470436eeca016519157e8c09646ff1`. Assessment uses the supplied builder output only. No commands were run.

1. **Post-fix tests — resolved.** The receipt reports 117 tests passed, zero failed or skipped, plus all seven scanner checks passing. This supplies the execution evidence missing in r3.

2. **Final-ref scans — resolved.** The receipt identifies both commits, reports the history scan passing across `main` and `c2`, and reports the public-repository guard passing against 17 denied identifiers. The bootstrap commit matches r3.

3. **Second rewrite preservation — partially resolved; r1 #5 remains fix-now.** Actual before/after tips and preservation output are now supplied. The output reports seven commits on each side, zero mismatches, and tree differences confined to `REVIEW-codex-C2-build-r1.md` in two commits.

   However, the output lists **filenames**, not the content differences. “`git diff be7bde5 b8a238f` is exactly the one-line redaction” remains a builder assertion without the command’s raw diff. It also does not show that the earlier affected commit contains only that same redaction. The remaining evidence needed is the content delta for both affected commit pairs, or checker output explicitly validating their exact expected redaction.

The supplied build-notes change improves traceability. No additional implementation defect is established, and previously resolved findings remain closed.

**What it means:** Tests and final scans now support the reviewed boundary. Exact preservation of the rewritten content remains unproven; no corruption is established. This is the fourth and final round, so the unresolved finding remains visible at the review stop. Ben’s drift and Outcome 7 decisions and the coordinator’s independent `/verify` remain separate later gates.

Ready to merge-ask: no  
Open fix-now count: 1.
