<!-- Codex FULL review r2 of the deploy workflow (reviewed copy), share-links build/c3b1-workflow-2, card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. -->

**Three fix-now findings remain, all under criterion 8.** The exact r1 counterexamples are blocked by inspection, but response validation still permits malformed values and assumes a complete PR-association page.

This reviews the supplied workflow labelled `0269a62` and its diff. Execution was unavailable: the runner failed before executing with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. The supplied result is **127 passed, 1 failed**; the claim that the sparse-set failure also occurs on main remains unverified here.

| Criterion | Result | Reason |
|---|---|---|
| 1 | **HOLDS** | One job, push to `main` only, correct environment, permissions and concurrency. |
| 2 | **HOLDS** | Checkout is the only action and uses a full 40-character pin. |
| 3 | **HOLDS** | Checkout specifies `github.sha`, disables persisted credentials and requests exactly the required sparse patterns. |
| 4 | **HOLDS by inspection** | Ref, HEAD, remote tip, symlinks, file allowlist and byte equality are checked before installation. Sparse materialization still has a failing supplied test. |
| 5 | **HOLDS** | Both dependency files have explicit SHA-256 checks that stop execution on mismatch. |
| 6 | **HOLDS** | Installation uses the required `npm ci --ignore-scripts` flags. No explicit repository script or checked-in Wrangler config is executed. |
| 7 | **HOLDS within supplied scope** | Identifier inputs use `secrets.*`, only the public gate name uses `vars.*`, and shape checks precede config generation. Actual environment-secret provisioning is not evidenced. |
| 8 | **FIX-NOW** | Gate placement, token isolation, parent count, owner comparisons, decisive-review selection and second tip check are correct. The three findings below prevent its complete refusal guarantee from holding. |
| 9 | **HOLDS by inspection** | The deploy key appears only in the final step, is checked for emptiness, and both deployments receive the commit tag. Identifier secrets are confined to config generation. |
| 10 | **HOLDS within supplied scope** | No additional trigger, job or explicit download appears; Node uses the runner cache. Registry-only installation remains conditional on the previously reviewed lockfile, whose contents were not supplied. Lockfiles can specify other download locations. [npm documentation](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/#packages) |

1. **FIX-NOW — SHA validation still allows newline normalization.**

   Location: every jq `test("^[0-9a-f]{40}$")`, followed particularly by `parents=…` or `reviewed=…`.

   `$` can match before a final newline; it does not establish an exact 40-character string. Bash command substitution then removes trailing newlines. Use the strict end-of-string anchor `\z`. [Oniguruma anchors](https://github.com/kkos/oniguruma/blob/master/doc/RE), [Bash reference manual](https://tiswww.cwru.edu/php/chet/bash/bashref.html#Command-Substitution)

   For valid hashes `B`, `H` and `S`, these remain acceptance paths:

   1. Two parents containing `B` and `H + "\n"` pass the jq format checks. Joining and command substitution produce ordinary `B H`; the shell accepts them, and a normal PR head `H` matches.
   2. A changed workflow file with SHA `S` and a reviewed-copy response with SHA `S + "\n"` pass their respective format checks. Extracting `reviewed` normalizes it to `S`, allowing equality between originally different JSON values.
   3. A non-owner review with `commit_id: H + "\n"` passes validation and can be ignored alongside a valid owner approval, despite being malformed.

   **Required fix:** validate all commit, parent, review and blob SHAs with an exact whole-string predicate, such as jq `test("\\A[0-9a-f]{40}\\z")`, before extraction. Add refusal tests for these newline cases.

2. **FIX-NOW — Some consumed fields remain incompletely validated.**

   Location: comparison status, PR-association records and reviewed-copy response.

   Concrete remaining cases:

   1. Comparison `"status": "ahead\n"` passes the string-type check and becomes `ahead` during shell extraction.
   2. `[{"number": 99}, validMatchingPR]` passes the association predicate: a missing `.merge_commit_sha` is treated as `null`, then silently discarded.
   3. `[{"number": 99, "merge_commit_sha": "not-a-sha"}, validMatchingPR]` also passes and silently discards the malformed record.
   4. The contents response accepts any object with a suitable `.sha`; it does not establish that the returned object represents a file.

   **Required fix:** compare `.status == "ahead"` inside jq; distinguish a present nullable merge SHA from a missing field and validate every non-null value strictly; require the contents response’s file type before using its SHA as the reviewed file’s identity.

   The new exact jq comparisons correctly prevent merger/author newline normalization from granting owner authority. Other login fields still receive only string-type validation, so empty or control-containing non-owner identities remain accepted shapes.

3. **FIX-NOW — PR uniqueness is checked only on the first association page.**

   Location:

   ```bash
   pulls="$(api "commits/$c/pulls")"
   ```

   This endpoint defaults to **30 results on page 1**. The gate neither follows pagination nor refuses a potentially truncated result, so `length == 1` establishes one matching PR only among the records it received. It also cannot validate malformed records on omitted pages. [GitHub endpoint documentation](https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit)

   **Required fix:** establish completeness before claiming uniqueness. A bounded approach is to request an explicit page size and refuse a saturated page; alternatively, handle pagination with a strict limit. Test a full first page containing one matching PR.

The r1 findings are **partially resolved**:

1. Exactly two parents are now required before serialization, closing both original parent-count counterexamples. Exact SHA validation remains incomplete under finding 1.
2. Empty association objects, string PR numbers, owner-newline comparisons and plain `"not-a-sha"` blob values are now rejected. Findings 1 and 2 cover the remaining variants.
3. Unknown review states and the supplied plain malformed review IDs are now rejected. Latest decisive-review selection remains consistent with GitHub’s documented chronological ordering. [GitHub reviews documentation](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request)

What it means: the r1 fixes improve the gate, but this exact workflow still does not meet criterion 8. The supplied failing test also prevents claiming a fully passing suite.

VERDICT: FIX-NOW  
fix-now count: 3