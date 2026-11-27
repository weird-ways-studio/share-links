# Codex review r1 -- C2 refinement v1

Reviewer: Codex (codex exec, read-only, prompt = plan 2.5, 2.7-2.9 excerpts + REFINE-C2.md v1 @03126c8). Verbatim final answer below. Open fix-now: 5 (1, 3, 4, 5, 10); refinement gaps: 2, 6, 7, 8, 9.

**Ready to be Defined: no.** The refinement needs the following corrections. This review uses only the pasted material; no commands were run.

1. **Fix-now — the tip check does not guarantee that a stale commit cannot deploy.**  
   `main` can advance after `git ls-remote` succeeds, while installation, rendering or deployment continues. Concurrency prevents overlapping runs in the same group; it does not freeze `main`, guarantee execution order, or prevent another workflow from deploying. Define precisely whether the guarantee is “Ben approved this exact SHA” or “this SHA is still current when deployed.” The latter needs a stronger protocol; moving the check later only narrows the race. Test delayed approvals, reruns and a push during deployment.

2. **Refinement gap — GitHub configuration variables need explicit shell mappings.**  
   Repository/environment configuration variables are read through `vars`; creating them does not automatically create the shell variables consumed by `process.env`. Specify step-level mappings such as `CF_ACCOUNT_ID: ${{ vars.CF_ACCOUNT_ID }}` for every renderer input. Also state the complete installation/setup steps for the fresh `test` runner. Otherwise the workflow description leaves a build-critical connection implicit.

3. **Fix-now — bootstrap ordering needs a concrete activation barrier.**  
   The first push creates an unprotected environment and runs a workflow before the protections exist. With no credential or data bindings, that initial run cannot perform the intended deployment; however, later settings do not retroactively establish that the existing tip passed code-owner review. Before installing the secret or enabling deployment, require verification of the exact reviewed bootstrap SHA, installed protections, environment policy and outstanding runs. Keeping Actions disabled during the initial push is a straightforward option. The current description relies too heavily on the initial run failing.

4. **Fix-now — the history scan does not cover everything a push can publish.**  
   `git rev-list --all` enumerates commits, not every published object’s content. The specified checks omit annotated-tag messages and tagger identities, and do not explicitly inspect outbound ref names. Tags can also retain old history after rewriting branches. Define the actual first-push refspec and push options, then scan the complete object closure and metadata for those refs, including tag objects, filenames and binary blobs. Add refusal fixtures for these cases. Printing an offending filename can itself print the denied value, contradicting “never the matched text.”

5. **Fix-now — the author rewrite is incomplete for tags and lacks preservation evidence.**  
   Rewriting “all branches” with `--env-filter` does not establish that annotated tags have been retargeted or their tagger identities rewritten. Some refs could still publish the original commits. Specify treatment of every outbound ref, annotated tags and signatures. Preserve an old-to-new commit mapping and prove that corresponding trees and parent relationships are unchanged. A passing test suite alone does not show that an identity-only rewrite preserved every historical file.

6. **Refinement gap — final-step injection is being treated too much like process isolation.**  
   Correct: the `test` job has no access to this environment secret, and earlier deploy steps do not automatically receive it as an environment variable. But every step in `deploy` shares a runner and workspace. Earlier execution can alter executables, shell configuration, search paths or leave a process that reads the later token. Clearing `NODE_OPTIONS` and `NODE_PATH` is not a sufficient isolation boundary; GitHub also blocks setting `NODE_OPTIONS` through `GITHUB_ENV`. State explicitly that all earlier deploy-job execution is trusted, and include the renderer, actions and installed tooling in that trust inventory. Secret-name counting cannot prove this property.

7. **Refinement gap — inert mode needs a complete allowlist and an enforced exposure transition.**  
   The proposed inert response and initial mode values match plan 2.9. However, checking only for absent D1/KV binding keys does not establish “no data bindings”: services, R2, Durable Objects and other binding types remain possible. Allowlist the permitted inert configuration keys and test rejection of additional bindings and assets. Also identify the evidence that authorizes the C7 transition: Access coverage and hostname discovery must have passed before approving the real-mode commit. `mode.json` review alone does not establish that prerequisite.

8. **Refinement gap — the settings sheet needs more exact security semantics.**  
   Add these explicit requirements and refusal cases:
   1. Selected deployment **branch** `main`, with no permitted tag rules; test a tag named `main`. State the tag-ruleset policy rather than leaving tag creation unrestricted by implication.
   2. Exact action allowlist entries, with broad allowances for GitHub-authored or verified actions disabled if the promise is “only these two actions”; address reusable workflows separately.
   3. Environment-variable editing in M7. Variables have separate API permissions, and changing worker names or database targets can affect availability and data integrity despite account-scoped credentials.
   4. Who performs the merge/push. With self-review prevention and only one reviewer, a deployment run initiated by `benculbert` can leave Ben unable to approve it himself. Specify an agent-triggered merge after Ben’s code-owner approval.

9. **Refinement gap — line-based workflow tests cannot establish the claimed semantics.**  
   YAML supports alternative representations, multiline values and aliases. Counting secret names and matching lines cannot reliably establish triggers, job permissions, environment attachment or step ordering. Use a suitable YAML parser and workflow validator, plus refusal fixtures for alternate representations and additional jobs/workflows. Keep repository/environment settings as independently verified controls; local workflow tests cannot prove those settings.

10. **Fix-now — settle the explicit approved-plan deviation.**  
    Two jobs are a sensible improvement: repository tests run separately from the credential-bearing job. But plan 2.5.4 explicitly requires “one job.” Naming the deviation does not resolve that approved constraint; obtain the required authorization or revise the refinement to conform. The deny-list rename is reasonable if the guard actually resolves by repository name. For version tagging, verify the exact invocation against the pinned Wrangler release during C2; C3b can remain responsible for confirming the resulting live version metadata.
