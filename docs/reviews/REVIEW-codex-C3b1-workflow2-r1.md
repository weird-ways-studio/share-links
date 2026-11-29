<!-- Codex FULL review r1 of the deploy workflow (reviewed copy), share-links build/c3b1-workflow-2, card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. -->

**Two fix-now findings remain, both under criterion 8.** The new checks fix the reported `.commits` object case, but do not yet reject every unexpected response shape.

This reviews the pasted workflow and diff. I could not execute probes: the command runner failed before execution. The supplied test result remains **119 passed, 1 failed**, with its reported main-branch equivalence unverified here.

| Criterion | Result | Reason |
|---|---|---|
| 1 | **HOLDS** | One job; push to `main` only; correct environment, permissions and concurrency. |
| 2 | **HOLDS** | The only action is checkout, pinned to a full 40-character commit. |
| 3 | **HOLDS** | Checkout targets `github.sha`, disables persisted credentials and requests exactly the specified sparse patterns. |
| 4 | **HOLDS** | Before installation, it checks ref, HEAD, remote tip, symlinks, allowed files and byte equality of the two workflow copies. |
| 5 | **HOLDS** | Both dependency files have explicit SHA-256 checks that stop execution on mismatch. |
| 6 | **HOLDS** | Installation uses `npm ci --ignore-scripts --no-audit --no-fund`; no repository script is invoked. npm documents that `--ignore-scripts` disables package scripts. [npm documentation](https://docs.npmjs.com/cli/v11/commands/npm-ci/#ignore-scripts) |
| 7 | **HOLDS** | Identifier references use `secrets.*`; only the public gate name uses `vars.*`. Shape checks precede config creation, and the script prints no values. Actual environment-secret provisioning is outside the pasted evidence. |
| 8 | **FIX-NOW** | The gate’s placement, token isolation, approval selection and second tip check are correct, but the two shape-validation findings below violate its refusal requirement. |
| 9 | **HOLDS** | The deploy key appears only in the last step, which rejects an empty value and tags both deployments with the commit SHA. Identifier-secret references are confined to the configs step. |
| 10 | **HOLDS**, within the supplied scope | No additional trigger, job or explicit download command appears; Node comes from the cache. Registry-only dependency downloads still depend on the previously reviewed lockfile: its contents were not supplied, and npm lockfiles can contain non-registry URLs. [npm lockfile documentation](https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json/#packages) |

1. **FIX-NOW — Parent serialization can accept a commit that does not have exactly two parents.**

   Location: approval step, `parents=…join(" ")` followed by `read -r base head extra`.

   The new predicate requires each parent’s `.sha` to be a **string**, but does not establish its format or the selected commit’s parent count before converting it into shell words.

   For valid 40-character hashes `B` and `H`, either malformed parent array passes that predicate and produces acceptable `base`, `head` and empty `extra`:

   ```text
   [{"sha": B}, {"sha": H}, {"sha": ""}]
   [{"sha": B + " " + H}]
   ```

   The first has three parents; the second has one. Both can satisfy the subsequent shell check.

   **Required fix:** validate the selected commit’s JSON parent array has exactly two entries, each containing exactly a 40-character lowercase hexadecimal SHA, before extraction. Validate all returned commit and parent SHAs without relying on word splitting. [jq’s `join` semantics](https://jqlang.org/manual/#joinstr), [Bash’s `read` semantics](https://www.gnu.org/software/bash/manual/bash.html#index-read)

2. **FIX-NOW — Other response checks still accept malformed records.**

   Location: approval step, `pulls`, PR extraction, and workflow-only exception.

   Concrete counterexamples:

   1. `pulls` containing `[{}, validMatchingPR]` passes `all(.[]; type == "object")`; the empty record is silently discarded by `select`.
   2. A matching record with `"number": "17"` passes: `jq -r` makes the string indistinguishable from the expected numeric PR number.
   3. `.merged_by.login: "benculbert\n"` passes the owner comparison because command substitution removes trailing newlines.
   4. The workflow-only exception accepts the same arbitrary string—such as `"not-a-sha"`—in both the changed file’s `.sha` and the reviewed copy’s `.sha`.

   **Required fix:** validate the consumed fields of every association record before filtering; require a positive integer PR number; compare owner identities inside jq before shell extraction; and validate blob SHA formats before equality checks. Raw extraction and shell normalization must follow validation. [jq raw-output behavior](https://jqlang.org/manual/#invoking-jq), [Bash command substitution](https://www.gnu.org/software/bash/manual/html_node/Command-Substitution.html)

   Remaining assumptions to cover in refusal tests include unknown review-state strings and malformed review commit IDs. Conversely, the last decisive-review selection correctly relies on GitHub’s documented chronological ordering. [GitHub reviews API](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request)

The diff otherwise preserves the intended behavior:

1. The identifier-secret mappings, checker expectations and secret-reference counts agree. Existing variables alone will now cause the configs step to refuse until the corresponding secrets exist.
2. Updating only the reviewed copy intentionally leaves deployment blocked by `cmp` until the live workflow is copied to match.
3. The checker’s new required lines preserve these incomplete predicates; add refusal cases for the counterexamples above when fixing them.
4. The supplied sparse-set failure prevents claiming a fully passing test suite. No additional functional regression is established by this diff review.

What it means: the earlier token, Node-download and `{}`-review fixes remain intact. This exact file still needs the two approval-gate fixes before a clean full-criteria verdict.

VERDICT: FIX-NOW  
fix-now count: 2