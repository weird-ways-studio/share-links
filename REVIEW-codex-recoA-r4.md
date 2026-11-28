# Codex review r4: deploy boundary design (narrowed recheck of r3; last round on this submission), 2026-11-26

Reviewer: Codex (codex exec, no tools: sandbox broken on this box; complete bundle in the prompt). Sent under Ben's signed answer 723e1809 (option A). Bundle: r3 verbatim, diff ac76e1a..75cdc93, full DESIGN-deploy-boundary.md, docs/GITHUB-SETTINGS.md, front-desk source facts. Scope: r3 open fix-now (r1 #5, #6, #8) and r3 later (step order), plus everything changed since r3. Verbatim final answer below. Open fix-now: 1 (r1 #5, verifier executable provenance). Four-round limit reached: no r5; the open finding goes to Ben.

**One fix-now finding remains: r1 #5.** The other two r3 findings are resolved at the design level; the deploy key must remain absent until the required proofs pass.

This is a material-only review. Commit IDs, source descriptions and “128 pass, 0 fail” are supplied evidence, not independently verified results.

1. **R1 #5 — Still open — fix-now: the independent review now depends on a builder-controlled retrieval script.**

   The revised approach fixes the committed-review-file problem in principle: the verifier reviews freshly fetched executable workflow bytes instead of authenticating a builder-written review file.

   However, §4.4 instructs the verifier to execute `scripts/verify-merge.mjs` from the repository without establishing that this executable is an independently trusted copy. The builder can edit that path.

   A compromised builder could supply malicious workflow B and modify the helper to print plausible PASS results while writing safe workflow A to the review file. Codex would review A; GitHub would execute B. Neither the honest verifier nor Codex needs to be compromised—the verifier has executed the builder’s substitution mechanism.

   **Required:** the verifier must acquire the workflow through independently trusted commands or an independently preserved, reviewed helper. Establish that executable’s provenance before running it; do not authenticate it using builder-controlled repository assertions. Then review the resulting bytes and retain their hashes and the verbatim response.

   The shown helper is not itself visibly malicious. The defect is its unspecified trust source. Its local tests do not establish that provenance.

2. **R1 #6 — Resolved at the design level — previous fix-now closed.**

   §4.7 now requires each administrative path to have an evidenced explanation of why agents cannot use it without Ben. Unknown or uncovered paths explicitly withhold the key.

   The supplied front-desk facts address the earlier coverage gap: a fixed GitHub job list, every job requiring a tap, stated operation limits, and identified enforcement tests. The headcount is correctly treated as inventory rather than authorization evidence.

   This does **not** establish that the live boundary has passed. The eventual report must contain the actual supporting evidence and refusal results, rather than merely repeat test names or permission descriptions. Failed or incomplete evidence keeps the key withheld.

3. **R1 #8 — Resolved at the design level — previous fix-now closed.**

   The recurring phone instructions now require the independent PASS record for **every deployment**, including ordinary changes. The planned record contains the full head and merge IDs, tree comparison and run link; Ben also checks GitHub’s displayed commit.

   The shown helper checks both second-parent identity and tree equality. The supplied tests cover rejection of a changed merge tree, wrong parent and differing workflow copies.

   Those checks remain subject to finding 1’s trust-source correction.

4. **R3 step-order item — Resolved — previous later item closed.**

   The detailed instructions consistently place branch update before reading the final changes, approving and merging.

   **GitHub uncertainty:** exact mobile controls and which update operations dismiss approvals remain unverified. The rehearsal still needs to establish those details; the corrected ordering is appropriate.

5. **New — Later: run discovery can fail while the helper reports overall PASS.**

   `runsFor()` returns diagnostic text on an HTTP error, and an empty result produces no run link. Neither changes `res.ok`. It also lists all returned workflows for the SHA without selecting the intended deployment workflow.

   This is an operational weakness rather than a demonstrated authorization bypass: the phone procedure separately requires a run link and matching commit before approval. Make run discovery report a distinct incomplete result, validate the selected deployment run, and test HTTP-error, empty-result and multiple-workflow cases.

6. **New — Later: the reviewed-difference path has no consistent completion procedure.**

   §4.10 permits reviewing a merge-tree difference before approval, but the helper necessarily returns FAIL for that difference, while the phone sheet says to approve nothing after FAIL.

   That fails closed. Specify either a fresh PR restoring tree equality or a separate, explicit reviewed-difference record and approval procedure. Do not relabel unequal trees as a passing equality check.

No additional drift or refinement-gap findings are identified within this narrowed scope.

**Open fix-now findings: 1 — r1 #5, verifier executable provenance.**  
**Verdict: keep the deploy key absent; correct the verifier’s trust source and complete the gated proofs before release.**
