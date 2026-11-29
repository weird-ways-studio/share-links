<!-- Codex FULL review r5 of the deploy workflow (reviewed copy), share-links build/c3b1-workflow-2, card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. Rounds r3-r5 run under Ben's one-action exception to the no-progress stop (rules.7.7, recorded on card 1cfdf029 field exception_rules_7_7_review_rounds_2026_11_29). Open fix-now count per round: r1 2, r2 3, r3 1, r4 1, r5 0. -->

**The r4 duplicate-member finding is resolved by inspection. No fix-now criterion failure is established in the supplied workflow labelled `596ddf1`.**

Independent execution remains unavailable: the runner failed before executing commands with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. The **392 passed, 1 failed**, baseline reproduction, refusal tests and checker mutations remain builder-reported.

| Criterion | Result | Reason |
|---|---|---|
| 1 | **HOLDS** | One job; push to `main` only; required environment, permission sets and concurrency; cancellation disabled. |
| 2 | **HOLDS** | Checkout is the sole action and has a full 40-character commit pin. |
| 3 | **HOLDS** | Checkout specifies exactly `github.sha`, disables credential persistence and requests only the required sparse patterns. |
| 4 | **HOLDS by inspection** | Before installation, the workflow checks ref, HEAD, remote tip, symlinks, the file allowlist and byte equality between workflow copies. Actual sparse materialization remains independently unverified. |
| 5 | **HOLDS** | Both dependency files have explicit SHA-256 checks that refuse mismatches. |
| 6 | **HOLDS by inspection** | Installation uses `npm ci --ignore-scripts`; no explicit repository script or checked-in Wrangler configuration is executed. |
| 7 | **HOLDS within supplied scope** | Identifier inputs use secrets; only the gate’s public name uses a variable. All shapes and distinct Worker names are checked before config generation, without printing values. Actual environment provisioning is not evidenced. |
| 8 | **HOLDS by inspection** | Correct gate placement and token isolation; bounded ancestry walk; merge/PR/head/base/owner matching; latest decisive review or constrained owner-authored workflow exception; response checks and pagination limits; second tip check immediately before the key-bearing step. The r4 normalization path is closed. |
| 9 | **HOLDS by inspection** | The deploy key appears only in the last step, which refuses emptiness and tags both deployments with the commit id. Identifier secrets appear only in config generation. No explicit secret logging or other secret file output appears. |
| 10 | **HOLDS within supplied scope** | No extra trigger, job or explicit download appears. Node comes from the runner cache. Registry-only dependency downloads remain conditional on the pinned lockfile, whose contents were not supplied. |

**The r4 finding is resolved:**

1. All six API response captures use `api()`, which validates the response file before returning bytes to Bash.
2. `object_pairs_hook=pairs` receives decoded member pairs for every JSON object. Duplicate names are rejected before `dict(p)` collapses them, including equivalent escaped names such as `merged\u005fby`. This matches the documented [Python JSON decoder behavior](https://docs.python.org/3.12/library/json.html#json.load).
3. Python’s serialized result is discarded; `cat "$f"` returns the original response. The check therefore does not replace ambiguous input with normalized output.
4. The existing raw-NUL refusal and explicit fatal curl handling remain. Python failure also explicitly exits.
5. The supplied raw-response fixtures address duplicate authority fields, conflicting containers and escaped equivalent names. Their reported results support the repair, although I could not rerun them.

**Remaining trust and normalization — later; no additional criterion failure established:**

1. **Nested fields:** `.base.repo` lacks a separate object-type assertion. Nevertheless, the required `.base.repo.full_name == $r` comparison refuses missing/null values; incompatible containers error or fail the comparison. This does not establish an acceptance path.
2. **Review ordering:** selecting the last decisive owner review trusts the API’s ordering. GitHub documents this endpoint as chronological, so the selection matches that contract. [GitHub review API](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request)
3. **Numbers:** Python’s preflight is not a lossless numeric schema validator; jq still performs the numeric field checks. jq’s precision and literal handling deserve runner-specific boundary fixtures, but no numerical criterion-breaking acceptance is established here. [jq number handling](https://jqlang.org/manual/v1.7/#types-and-values)
4. **Shell extraction:** Bash removes trailing response newlines, which are JSON whitespace. Authority strings have exact-format checks before extraction; parent SHAs are checked before joining and splitting. Raw NUL bytes are refused before command substitution.
5. **Outstanding evidence:** independently run the full suite and sparse-materialization test, and inspect the pinned dependency files for the stated hashes and registry-only download locations.

**What it means:** the supplied workflow closes r4’s duplicate-member path and holds against all ten criteria by inspection within the stated evidence limits. This review does not establish a successful runner execution, secret provisioning or live deployment.

VERDICT: HOLDS BY INSPECTION  
fix-now count: 0