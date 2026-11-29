<!-- Codex build review r1 of C4 slice C4a (card 8c381156), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: git diff origin/main..1a0f0e8 of src, schema, test, package.json and the workflow pin step; runtime lockfile entries; design v5 from refine/c4 5ebf887; src/index.mjs, src/token.mjs). fix-now: 2, both fixed in the next commit. -->

C4a needs two fixes before its evidence supports acceptance.

1. **fix-now — Expiry is checked against stale request time.**  
   In `src/dashboard.mjs`, `ctx.now` is captured before the challenge/key reads and signature verification. In `authorizeAction`, the commit guard uses that same value for `expires_at > ?2`.

   A submission can pass the initial checks, stall until after expiry, then successfully consume the challenge. This violates outcome 3 and section 3.1’s requirement that the challenge be unexpired when the authorization commits. `committed_at` also records the earlier request time.

   Evaluate expiry using current time within the commit transaction. Add an interleaving test that holds an otherwise valid submission before its batch, crosses expiry, then releases it. Expect refusal, no completion effect and an unused challenge.

2. **fix-now — Lost-acknowledgement recovery does not prove the completion effect happened.**  
   In `src/dash-passkeys.mjs`, the normal return checks both the guard and completion effect. The exception path checks only whether the challenge carries this handler’s claim.

   A completion statement can legally match zero rows without failing the transaction. If that batch commits and its acknowledgement is lost, the read-back returns `{ ok: true }` despite the missing completion effect. This contradicts section 3.1’s two-result success contract.

   The supplied stub always inserts a row after winning the claim, so the existing lost-acknowledgement test cannot expose this. Make completion success durably distinguishable on read-back, or ensure a missing completion effect aborts the transaction. Test zero-row completion with both ordinary acknowledgement and lost acknowledgement; neither may report success.

The declared deviations are reasonable:

1. Updating package-file hashes alongside the dependency change preserves workflow consistency. The changed line does not itself activate the dashboard. The refinement’s “deploys refuse until C7 updates pins” transition text now needs to reflect this deviation.
2. Restricting the label scan to the gate’s import graph matches the separation between gate and dashboard. The supplied graph checks support the current imports.
3. A pinned Wrangler dry-run is the evidence outcome 11 explicitly requests; it need not be an automated test.

Evidence limits: the shell sandbox failed to initialize (`bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`). I could inspect the supplied code and tests, but could not independently reproduce **261/261**, history-scan PASS, guard PASS, either mutant failure or the **687.63 KiB** bundle result. Those remain builder-reported claims. The shown tests do exercise the relevant revision and concurrent-use cases, but omit the two cases above.

**What it means:** The supplied implementation supports the Access checks, assertion binding, recovery fences and single-use claim pattern in the cases shown. Its expiry and ambiguous-outcome handling do not yet satisfy the authorization commit contract. This review establishes no live-service result.

Does the evidence show C4a’s outcomes are met: **no**.  
fix-now count: 2