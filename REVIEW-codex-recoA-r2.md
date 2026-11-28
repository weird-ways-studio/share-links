# Codex review r2: deploy boundary design (recheck of recoA r1), 2026-11-26

Reviewer: Codex (codex exec, no tools: sandbox broken on this box; complete bundle in the prompt). Bundle: r1 verbatim, DESIGN-deploy-boundary.md, deploy/workflow/deploy.yml (blob 834637075ed71548934ed4a2d64584c199f337f8), check-workflow.mjs, workflow.test.mjs, GITHUB-SETTINGS.md, CLAUDE.md, push-branch rehearsal, diff stat 5a38b88..7c1101c. Scope: r1 fix-now 1-8 plus everything changed since r1. Verbatim final answer below. Open fix-now: 3 (r1 #5, #6, #8).

**The redesign closes the main repository-code execution route, but three fix-now findings remain open before adding the deploy key.**

This review covers only the supplied material. The blob ID, 122 passing tests, GitHub identity checks and rehearsal results are supplied evidence; I have not independently verified them.

1. **R1 finding 1 — Resolved: last-pusher conflict.**

   Leaving last-push approval off removes the conflict caused by Ben committing the workflow. With `benculbert` as the sole required CODEOWNER, a distinct agent principal cannot supply that required review. Stale-approval dismissal remains necessary.

   Leaving environment self-review prevention off also fits Ben merging and approving deployments himself. These changes do not inherently let `weird-ways` approve as Ben.

2. **R1 finding 2 — Resolved for identity and bootstrap.**

   The supplied facts establish distinct principals and CODEOWNERS on the PR’s base branch before C2. That addresses the two specific r1 defects.

   The organization-owner role and unknown permissions of other credentials remain part of finding 6. Checking a few local credential locations does not establish a complete credential inventory.

3. **R1 finding 3 — Resolved for the identified execution route.**

   Removing the renderer, templates and mutable configuration closes the concrete renderer-to-Wrangler replacement attack. Hash-checking both package files, excluding repository configuration and disabling install scripts substantially narrow the execution chain.

   I found no concrete route in the shown workflow by which ordinary edits to Worker source become runner-executed JavaScript.

   **Limit:** Wrangler’s treatment of malicious source, automatic configuration and bundling remains an explicitly unverified behavioral assumption here. An inert dry run does not establish those properties. Phrase the guarantee around the constrained execution chain and its trusted tooling; the material does not prove immunity to vulnerabilities in that tooling.

4. **R1 finding 4 — Resolved for the revised security boundary.**

   The important deployment checks now live in the workflow Ben installs, and execute before the deployment command. The c-box checker is correctly demoted to regression evidence.

   No required pre-merge status check exists. Accordingly, the proposal cannot claim GitHub enforces passing tests before merge. That omission no longer supplies the original credential-execution attack once the reviewed workflow is authentically installed.

5. **R1 finding 5 — Still open — fix-now: independent workflow integrity remains missing.**

   The runtime comparison establishes equality between two repository files. It does **not** establish that the executable workflow equals the independently reviewed bytes.

   A compromised proposal or clipboard can replace the workflow and remove or neutralize its comparison. A compromised agent can also falsely report “byte-identical.” Ben seeing GitHub’s stored file establishes its provenance, but does not establish that Codex reviewed those exact bytes.

   The claimed independent protection is therefore circular at installation time. The supplied blob ID is useful identification, but this reviewer has not independently calculated or retrieved it.

   **Required:** before a workflow can receive the real credential, independently compare GitHub’s stored executable workflow with the exact reviewed bytes. Bind that result to the final candidate, and repeat after subsequent changes. Apply the same procedure to every workflow update. Runtime self-comparison remains useful protection against accidental divergence after that baseline is established.

6. **R1 finding 6 — Still open — fix-now: enforcement is planned, not proven.**

   The no-key-first ordering is sound. Most required refusals and the permissions inventory have not happened yet, so outcome 3 remains unmet.

   The proof plan also needs these clarifications:

   1. Exercise an ordinary **non-workflow** PR when testing merge protection. A workflow-permission refusal can conceal ineffective review protection.
   2. Test the review requirement using a PR the tested agent principal did not author. GitHub’s prohibition on approving one’s own PR would otherwise obscure whether CODEOWNERS enforced the refusal.
   3. Inventory effective repository **and organization** administration paths, installed-app permissions, and credentials accessible to agents or unattended jobs. App names alone are insufficient. The front desk’s approval boundary needs evidence covering the relevant operations.
   4. Establish rerun and stale-approval behavior before enabling real deployments. The proposed stale-run experiment currently occurs later, during C3a.

   **GitHub uncertainty:** I cannot confirm the precise API permissions, approval persistence or rerun behavior without the stipulated experiments. The wrapper’s description is not evidence of GitHub enforcement.

   Keep the key absent until the complete proof report passes.

7. **R1 finding 7 — Resolved for the current inert deployment, with stated limits.**

   The design now accurately calls freshness best effort. Concurrent advancement of `main` does not itself authorize unreviewed Worker code if the review and environment gates hold.

   Partial deployment is explicitly acknowledged, with retry and rollback routes. For the current inert pair, no harmful mixed-version contract is identified.

   Compatibility and recovery for the real gate/dashboard remain acceptance conditions for C4/C7. This review does not establish their future safety or verify the referenced Cloudflare rollback procedure.

8. **R1 finding 8 — Still open — fix-now: Ben-only merging and exact release selection are not established.**

   The listed rules require Ben’s review; they do not restrict the merger to Ben. A contents-write agent can potentially merge an approved ordinary PR. The workflow-permission refusal applies to workflow-changing merges and cannot establish the broader claim.

   This matters because the revised release procedure relies on Ben having just initiated the run. An agent can potentially create another eligible run between Ben’s merge and his selection of “the run at the top.”

   This does **not** independently bypass the environment gate. It breaks the claimed Ben-only merge boundary and makes the run-selection instruction unreliable.

   **Required:** either enforce and prove Ben-only merging using existing authorized capabilities, or explicitly revise the design around permitted agent merges. In either case, give Ben the direct run link and expected merged SHA; require matching that SHA before approval. If the merge tree differs from the reviewed candidate, establish the reason and review any resulting difference before deployment. Run order, actor and title are insufficient identifiers.

The remaining changed material has these results:

1. **Later — the regression checker permits substantial unexamined shell behavior.**

   Several checks require particular lines or substrings while permitting additional commands and environment entries. For example, appending another command to the deployment script can preserve every required line and pass the checker.

   This is not a demonstrated authorization bypass because the checker is explicitly outside the boundary. Its passing result must remain limited regression evidence, rather than evidence that arbitrary workflow changes preserve the security properties.

2. **Push-branch procedure — no new security defect identified.**

   Creating a separate branch with workflow-writing commits removed is a legitimate restricted proposal; it does not give the token workflow-writing capability. Keeping `c2` unchanged and pushing one named ref are appropriate.

   The rehearsal covers an older tip. Before the actual push, repeat the history scan and verify the final rewritten tree against the reviewed final tree. A diff stat does not establish equivalence.

3. **Settings sheet and agent rules — useful orientation, with corrections required above.**

   The phone route, explicit identity, memory labels and secret-paste warning are clear. Replace “top/latest run” with exact run identification. Remove claims that settings already make Ben the only possible merger, or that self-comparison independently authenticates the workflow.

   No additional drift or refinement-gap finding is identified in the supplied boundary changes.

**Open fix-now findings: 3 — r1 findings 5, 6 and 8.**

**Verdict: substantially improved, but not ready to receive the deploy key or claim the boundary proven.**
