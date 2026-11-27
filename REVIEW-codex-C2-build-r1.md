# Codex build review r1 -- C2 at f1beb84

Reviewer: Codex (codex exec, read-only; bundle = REFINE-C2.md v1.3, build notes, test result, builder deviations, C2 diff from pre-C2 main excluding the lockfile and docs, studio-os branch with deny literals redacted). Verbatim final answer. Open fix-now: 6 (1-6); refinement gap 7; drift 8.

The evidence does **not yet show C2’s full Outcome is met**. The committed workflow and inert configs largely match v1.3, but required checks have gaps and the review bundle lacks some required evidence.

1. **Fix-now — workflow checker does not enforce the promised semantics.**  
   In `scripts/check-workflow.mjs`, the HEAD/ref checks and tip check are substring checks. Adding `|| true` preserves those substrings and passes validation. The final deploy script can be replaced with only `test -n "$CLOUDFLARE_API_TOKEN"` and still pass: the checker never requires both deployments or their SHA tag/message. Earlier steps’ `env` mappings also lack the promised nested allowlists.

   **Reason:** Outcome 2 requires semantic assertions and key allowlists at every level. Enforce the reviewed scripts and permitted step fields/values, with refusal fixtures for these mutations.

2. **Fix-now — CIDR exemption bypasses the tailnet-address rule.**  
   The negative lookahead `(?!\/)` excludes every address followed by `/`, including a host written as `100.<x>.<y>.<z>/32` (example address redacted by the builder: the history scan refuses any address in the tailnet range).

   **Reason:** Outcome 6 requires detection of addresses in the range. Needing the documented range literal does not justify exempting arbitrary host addresses with CIDR suffixes. Narrow the exception and add a refusal fixture for a host with `/32`.

3. **Fix-now — the scan’s summary prints unredacted ref names.**  
   Individual findings use `cut(r, rules)`, but the CLI’s final line prints `args.join(' ')`. A ref containing a denied identifier is therefore printed intact after its redacted finding.

   **Reason:** Outcome 6 explicitly prohibits printing matched text in ref names. Sanitize the summary and test the CLI with a planted denied ref name, including both failure output and the final summary.

4. **Fix-now — commit headers escape content scanning.**  
   The commit branch checks author/committer identities and signature headers, then runs `hits()` only on the message. A denied identifier or secret in an additional commit header is never scanned.

   **Reason:** Outcome 6 requires the secret, deny-literal and identifier checks across the full published object closure; the scanner’s own description also promises commit-header coverage. Scan header content as well, while retaining the separate identity/signature checks, and add a refusal fixture.

5. **Fix-now — required provenance and independent verification are not supplied.**  
   The notes identify bootstrap `main` as `8c10054724` and C2 head as `62df66799d`, but the pasted bundle does not establish the bootstrap commit’s actual contents. The rewrite map and its preservation checker/output are omitted, and neither the builder’s `/verify` nor the required independent `/verify` results are supplied. The lockfile is also excluded, leaving its promised locked dependency properties unreviewed here.

   **Reason:** v1.3 makes reviewed bootstrap provenance part of the activation barrier. Supply the complete commit IDs, evidence that bootstrap has the exact CODEOWNERS and no workflow, the rewrite-preservation evidence, lockfile evidence, and both verification receipts. The reported 110 passing tests do not replace those requirements.

6. **Fix-now — Outcome 9’s deliverable is missing from the supplied material.**  
   There is no concrete front-desk repository-request text containing the private repository name/description, nor the remote-add and explicit two-ref first-push commands.

   **Reason:** These are C2 deliverables, even though the coordinator files the request later. Include their exact text; filing the card is not required during this review.

7. **Refinement gap — the settings sheet permits more actions than the card specifies.**  
   Outcome 7 requires only the two pinned actions and no reusable workflows. `docs/GITHUB-SETTINGS.md` explicitly acknowledges that its selected setting also permits organization-owned actions and reusable workflows.

   **Reason:** The sheet discloses a weaker restriction than the refined card names. Establish whether the exact restriction is available; otherwise revise the card to state the actual restriction and its compensating controls, then review that change. The residual cannot silently satisfy the original requirement.

8. **Drift — implementation size exceeds the refined estimate.**  
   Approximately 230 code lines exceed both the approximately 210-line estimate and the 200-line gate.

   **Reason:** This is growth beyond the stated Fit. The required workflow checker explains the increase, and the supplied justification is concrete. It is not itself a security defect; retain that explicit disposition rather than presenting the build as within estimate.

The following do **not** add findings:

1. CODEOWNERS on bootstrap `main` follows v1.3’s activation barrier.
2. The unmerged private deny-list branch is expressly permitted by Outcome 5. Manual guard runs are evidence of those runs, not an active pre-commit control.
3. Pinning Node to a specific 22.x version and adding `WRANGLER_LOG=warn` are reasonable bounded implementation choices. The dry-run result supports suppressed success output; it does not establish redaction of every possible error.
4. Renaming the rule label leaves its hostname-matching expression intact.
5. GitHub acceptance, published protection settings, merge-parent/tree checks and live deployment behavior remain pending at the stages v1.3 explicitly assigns them. Their absence before the C2 merge is not an additional defect.

What it means: the inert implementation is supported by the pasted source and reported tests. The publication scanner, workflow validation and bootstrap provenance still need the corrections and evidence above before the build meets its reviewed boundary.

Ready to merge-ask: no. Open fix-now count: 6.
