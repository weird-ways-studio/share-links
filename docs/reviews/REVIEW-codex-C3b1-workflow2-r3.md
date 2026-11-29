<!-- Codex FULL review r3 of the deploy workflow (reviewed copy), share-links build/c3b1-workflow-2, card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. Rounds r3-r5 run under Ben's one-action exception to the no-progress stop (rules.7.7, recorded on card 1cfdf029 field exception_rules_7_7_review_rounds_2026_11_29). Open fix-now count per round: r1 2, r2 3, r3 1, r4 1, r5 0. -->

**One fix-now remains under criterion 8: API responses undergo Bash NUL-byte normalization before validation. All three r2 findings are resolved by inspection.**

This reviews the supplied workflow labelled `47a2bd9` and its diff. Independent execution was unavailable: the runner failed before executing with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. The **375 passed, 1 failed** result, its reproduction on main, and the refusal-test results remain builder-reported.

| Criterion | Result | Reason |
|---|---|---|
| 1 | **HOLDS** | One job; push to `main` only; correct environment, permissions and concurrency. |
| 2 | **HOLDS** | Checkout is the only action and has a full 40-character pin. |
| 3 | **HOLDS** | Checkout specifies `github.sha`, disables persisted credentials and requests exactly the required sparse patterns. |
| 4 | **HOLDS by inspection** | Ref, HEAD, remote tip, symlinks, file allowlist and byte equality are checked before installation. Sparse materialization remains unverified here. |
| 5 | **HOLDS** | Both dependency files have explicit SHA-256 checks that stop execution on mismatch. |
| 6 | **HOLDS by inspection** | Installation uses `npm ci --ignore-scripts`. No explicit repository script or checked-in Wrangler config is executed. |
| 7 | **HOLDS within supplied scope** | Identifier inputs use `secrets.*`; only the public gate name uses `vars.*`. Shapes are checked before config generation without printing the values. Actual environment-secret provisioning is not evidenced. |
| 8 | **FIX-NOW** | Gate placement, token isolation, bounded history, parent count, PR matching, owner comparisons, review selection and the second tip check are correct. Raw response normalization still defeats refusal of malformed responses. |
| 9 | **HOLDS by inspection** | The deploy key appears only in the final step, emptiness is refused, and both deployments receive the commit tag. Identifier secrets are confined to config generation. |
| 10 | **HOLDS within supplied scope** | No additional trigger, job or explicit download appears; Node uses the runner cache. Registry-only dependency downloads remain conditional on the pinned lockfile, whose contents were not supplied. |

**1. FIX-NOW — Raw NUL bytes are removed before the API-response checks.**

Location: every response capture of the form:

```bash
pr="$(api "pulls/$num")"
```

The same pattern captures `chain`, `pulls`, `reviews`, `cmp` and `copy`.

Bash command substitution discards raw NUL bytes and emits a warning; that warning does not make an otherwise successful command fail. The behavior is explicit in [Bash’s command-substitution source](https://sources.debian.org/src/bash/5.3-4/subst.c/).

Concrete acceptance path, established by inspection:

1. Start with otherwise passing API responses.
2. In the PR response, replace the merger login’s bytes with `bencul<NUL>bert`, where `<NUL>` means an actual `0x00` byte inside the quoted string.
3. Those bytes are invalid JSON. However, `pr="$(api …)"` removes the NUL before jq receives the response.
4. jq therefore sees ordinary `"benculbert"`. Both the strict login-format check and the exact owner comparison pass.

The same mechanism can repair a malformed SHA before its strict regex runs. This is **raw response-byte normalization**, distinct from an escaped JSON `\u0000`, which the current field checks reject.

This breaks criterion 8’s explicit requirement to refuse unexpected responses. It does **not** establish that an ordinary repository contributor can make GitHub emit those malformed bytes.

**Required fix:** validate the response through a byte-preserving path before placing it in a Bash variable. Explicitly reject raw NUL bytes, retain JSON/container/field validation, and preserve curl failures. Add refusal tests that serve actual NUL-containing response bytes; JSON-stringifying the fixture would escape the NUL and miss this path.

**The r2 findings are resolved by inspection:**

1. **SHA newline normalization:** every listed SHA validator now uses `\A…\z`, closing the parent, reviewed-copy and review-commit cases.
2. **Consumed fields:** comparison status is compared inside jq; association records require a present, nullable, strictly validated merge SHA; contents responses require `type == "file"`. Printed and compared logins now reject empty/control-containing values.
3. **Association pagination:** `per_page=100` plus refusal at `length >= 100` closes the first-page completeness gap under the documented [GitHub pagination contract](https://docs.github.com/en/rest/commits/commits#list-pull-requests-associated-with-a-commit).

The remaining container checks reject wrong types for the consumed structures. Fields such as `.base.repo.full_name` rely on exact equality and jq’s indexing behavior rather than an explicit intermediate object check; missing or wrong containers refuse rather than grant authority. Selecting the last decisive review remains consistent with GitHub’s documented [chronological review ordering](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request).

**Later — no additional criterion failure established:**

1. Repair the test environment and obtain an independently observed passing sparse-materialization test.
2. Supply the pinned dependency files to independently verify their hashes and registry-only download locations.

**What it means:** the r2 fixes close their identified cases, but the supplied workflow still fails criterion 8’s malformed-response refusal requirement.

VERDICT: FIX-NOW  
fix-now count: 1