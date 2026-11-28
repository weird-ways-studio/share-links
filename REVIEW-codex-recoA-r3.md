# Codex review r3: deploy boundary design (narrowed recheck of r2), 2026-11-26

Reviewer: Codex (codex exec, no tools: sandbox broken on this box; complete bundle in the prompt). Bundle: r2 verbatim, diff c1a15c8..85bc93e, full DESIGN-deploy-boundary.md, deploy/workflow/deploy.yml (blob 9041c35ac5608b349bac661f88323192342e92c8), docs/GITHUB-SETTINGS.md, front-desk headcount fact. Scope: r2 open fix-now (r1 #5, #6, #8) plus everything changed since r2. Verbatim final answer below. Open fix-now: 3 (r1 #5, #6, #8), the same count as r2: **stop condition (no progress) under instruction.review-rounds-until-aligned**; the open findings go to Ben.

**Three fix-now findings remain: r1 #5, #6 and #8.** The no-key-first ordering is sound, but the planned checks still have gaps.

This is a material-only recheck. The commit, blob ID and 123 passing tests are supplied evidence, not independently verified results.

1. **R1 #5 — Still open — fix-now: the verifier’s reference remains builder-controlled.**

   Anonymous retrieval establishes what GitHub stored. A separate verifier establishes independence from the builder’s comparison. Neither establishes that the **committed review file contains the text this reviewer actually reviewed**.

   A compromised builder can submit safe workflow A for review, then commit malicious workflow B alongside a fabricated review file containing B and its correct hashes. An honest verifier following §4.4 compares B with B and reports equality. This requires only the builder to be compromised, contrary to the stated limit requiring both builder and verifier compromise.

   **Required:** anchor the comparison to the actual reviewer input and response, preserved independently of builder-editable repository content. The verifier must establish that provenance before comparing the executable workflow at the exact deployment commit. A committed copy can carry the evidence, but cannot authenticate itself. No new credential is inherently needed for this correction.

   Runtime self-comparison is now accurately described as divergence detection; that part is resolved.

2. **R1 #6 — Still open — fix-now: inventory acceptance does not establish the privileged-service boundary.**

   The revised plan correctly addresses several r2 requirements:

   1. An ordinary PR tests merge protection.
   2. A PR authored by Ben avoids the agent’s self-approval prohibition.
   3. Repository and organization settings are included.
   4. Stale-run and rerun experiments precede the key.
   5. An incomplete or failed report explicitly withholds the key.

   Their not having run yet is **not** the remaining design defect.

   The remaining gap concerns administrative Apps and services. The new headcount supplies a useful independent inventory of Apps and permissions. A PASS against a baseline Ben accepted establishes agreement with that baseline; it does not establish that each privileged operation is inaccessible to agents without Ben’s approval.

   The supplied description establishes that the front desk is Face-ID-gated, but does not show that its gate covers every operation relevant to changing this boundary. The proof plan presently inventories permissions and tests agent-held GitHub credentials; it does not explicitly require evidence covering the relevant privileged service operations.

   **Required:** for every inventoried administrative path, require the report to identify why an agent cannot invoke it to change this boundary without Ben. For the front desk, cite existing enforcement evidence covering those operations, or plan bounded refusal tests through its existing interface. Unknown or uncovered paths must keep the key withheld. Recognising an App or accepting its permissions is insufficient.

3. **R1 #8 — Still open — fix-now: ordinary deployments can skip the required merge-tree check.**

   Two changes resolve important parts of this finding:

   1. Agent merging is honestly acknowledged as possible after Ben’s approval.
   2. Run selection uses GitHub’s merged-commit identity and a direct link, rather than list order.

   However, §4.10 requires an independent post-merge tree comparison for ordinary changes too, with review of any difference before deployment. The phone instructions require waiting for the verifier’s comment **only for workflow changes**. Their ordinary deployment path goes directly from merge to deployment approval.

   Consequently, Ben can follow the sheet without receiving the evidence required to establish that the merged tree is the reviewed tree. “Update branch” does not eliminate concurrent changes between updating and merging.

   **Required:** every deployment’s phone path must wait for a record identifying the approved PR head, full merged SHA, corresponding run link, and tree-comparison result. Any difference must be reviewed before approval. Short IDs can aid orientation; retain full SHAs in the evidence.

4. **Later — branch-update instructions can invalidate the approval just given.**

   Step 11 and the recurring deployment instructions place **Update branch** after approval, despite other wording saying to update first. With stale-approval dismissal enabled, an update that changes the reviewed diff can require another approval.

   This is principally a usability problem: correctly enforced protection should block the merge. Consistently order the steps as update, review the final head, approve, merge.

   **GitHub uncertainty:** I cannot confirm precisely which update operations dismiss approval or which controls mobile GitHub displays. Verify those details during the planned rehearsal.

5. **Other changed material — no additional reachable security threat identified.**

   The early tip check provides an observable stale-run refusal before missing variables stop execution. Its shown shell fails closed on a failed lookup or mismatched tip. The added tests exercise local shell behavior through a stub; they appropriately do not replace the planned GitHub experiment.

   The final rewritten-history scan and tree comparison address the r2 push-procedure concern. The checker’s permissiveness remains accurately labelled regression-only evidence. No additional drift or refinement-gap finding is identified.

**Open fix-now findings: 3 — r1 #5, #6 and #8.**  
**Verdict: keep the deploy key absent; the independent review reference, privileged-path proof coverage and every-deployment approval procedure still need correction.**
