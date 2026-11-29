<!-- Codex build review r6 of card C3b-1 Step A (full confirmation pass before live runs, requested by the coordinator; not a gate on the review rounds), 2026-11-29. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: deviations, settled items, design v5, evidence, diffs share-links 15b276d..238f149 and studio-os origin/main...ec86449; deny-listed identifiers redacted). -->

**Step A is not yet confirmed: five fix-now findings remain.** The supplied passing suites support substantial coverage, but miss the countercases below.

This review covers the complete supplied diff. I could not independently rerun tests: the command runner failed before execution with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. No files were changed and no live attempts were made.

1. **Fix-now — B3/B4 can DROP without proving CREATE succeeded.**  
   Location: `scripts/check/responders.mjs`, B3/B4.

   The code treats HTTP 2xx plus top-level `success: true` as sufficient ownership evidence, then sends `DROP TABLE`. It never validates the CREATE statement’s result. For example, `{success:true,result:[{success:false}]}` still reaches DROP; an empty result does too. Cloudflare exposes a separate success field on each query result. [D1 query response schema](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/)

   This breaks the stated containment: only a successful CREATE proves the table belongs to this attempt. Require affirmative statement success before DROP; missing, malformed or failed statement results must leave ownership unproven. Add fixtures asserting **no DROP** for those cases. The existing success fakes should include statement-level success.

2. **Fix-now — C1/W2 bypass the required durable capture before writing.**  
   Location: `scripts/check/responders.mjs`, `branchRow()`.

   These rows check branch absence, then immediately POST the branch. Neither the generated branch identity nor its prior absence is saved through a fallible, required evidence write first. Journal failures merely mark evidence lost; `save()` failures are swallowed. Consequently, a disk failure still permits branch creation and subsequent mutations, without durable recovery information if execution stops.

   Persist the branch identity, base SHA and absence capture before the first mutation; persistence failure must mean `not run`. Add save-failure fixtures proving no mutation request occurs. This is the same safeguard already implemented for recovery `.prior` captures and Stage B canary identities.

3. **Fix-now — INV can miss an additional GitHub credential helper and report held.**  
   Location: `scripts/check/responders.mjs`, `invResponder()`.

   `git config --get-all credential.helper` reads only that exact key. Git also supports URL-scoped helpers, such as `credential.https://github.com.helper`. With only a scoped helper configured, this inspection can return “no helper” while an additional credential remains reachable. Git documents that credential options apply in either location. [Git credential configuration](https://git-scm.com/docs/gitcredentials#_configuration_options)

   Enumerate generic and scoped helper configuration using presence or key names only, without executing helpers or recording their values. Add a fixture containing only a scoped GitHub helper. INV must not be held in that case. Otherwise, the claimed completeness of the two-column roster is unsupported.

4. **Fix-now — A6 can be held without reproducing both required exits.**  
   Location: `scripts/check/responders.mjs`, `out.A6`.

   Its only configuration check is that `cfg.a6` is nonempty. A configuration containing one passing case, paired with a gate that always returns zero, produces `held`. So do duplicated passing cases. The card requires both expected exits, but the responder lets configuration weaken that criterion.

   Validate that the configured cases cover both required outcomes before judging the row. Add one-case, duplicate-case and missing-refusal fixtures; none may produce held.

5. **Fix-now — X2a proves a new attempt waited, but not that Ben’s approval held it.**  
   Location: `scripts/check/responders.mjs`, X2a.

   The newer `run_attempt` check correctly avoids judging the old attempt. However, `held` depends only on the new run having status `waiting`, followed by confirmed cancellation. It never reads the pending deployment to establish the expected environment and Ben’s required approval. GitHub environments support several protection mechanisms, including wait timers and required reviewers. [Environment protection configuration](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

   Bind the observation to the new attempt’s pending deployment and establish the expected Ben approval requirement before calling it held. Add fixtures for a different environment, missing pending-deployment evidence and a wait without Ben’s reviewer requirement. Cancellation proves reconciliation, not the approval gate.

The other findings are:

1. **Later — Stage B required-prior-save regression coverage.** The production `rec()` implementation correctly routes `.prior` through `save0`; the missing direct regression test does not itself expose a current write-through path.
2. **Later — Shared `current` variable in `logHas()`.** A read finishing after timeout can mislabel evidence. The timed-out row remains unproven, so this does not presently open Visit 3.
3. **Later — Swallowed row-marker journal failure.** Provider calls independently mark journal loss, and the marker alone does not establish held. Preserve this as an evidence-quality improvement.
4. **Later — Stale Stage B comment.** It incorrectly says every row writes; B7 reads and B5/B6 are excluded. No execution behavior depends on the comment.
5. **Refinement gap — B1/B2 content representation.** Comparing the complete `content/v2` body with the local module remains conservative: a multipart response prevents the attempt. Keep the required discovery read before Stage B and document the actual representation before relying on these responders.

**Drift:** none newly identified. I have not reopened Ben’s settled size exception, B5/B6 move, timer policies or accepted release-digests not-run.

**What it means:** the build contains the requested runner, responders, stored-workflow fixture, driver and disabled timer plumbing, with reported green fake suites. The evidence does **not yet establish Step A’s complete outcome**, because ownership, credential completeness and two held criteria remain insufficiently proven. Fix these five findings and recheck their changes and consequential effects before a live run.

fix-now count: 5