<!-- Codex FULL review r4 of the deploy workflow (reviewed copy), share-links build/c3b1-workflow-2, card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. Rounds r3-r5 run under Ben's one-action exception to the no-progress stop (rules.7.7, recorded on card 1cfdf029 field exception_rules_7_7_review_rounds_2026_11_29). Open fix-now count per round: r1 2, r2 3, r3 1, r4 1, r5 0. -->

**The r3 NUL-byte finding is resolved by inspection. One fix-now remains under criterion 8: duplicate JSON members are collapsed before validation.**

Reviewed the complete supplied workflow labelled `1ef2ad4`, plus its diff. Independent execution was unavailable: the runner failed before executing with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. The **380 passed, 1 failed**, main reproduction, refusal tests and checker mutations remain builder-reported.

| Criterion | Result | Reason |
|---|---|---|
| 1 | **HOLDS** | One job; push to `main` only; required environment, permissions and concurrency. |
| 2 | **HOLDS** | Checkout is the sole action and has a full 40-character pin. |
| 3 | **HOLDS** | Checkout specifies `github.sha`, disables persisted credentials and requests exactly the required sparse patterns. |
| 4 | **HOLDS by inspection** | Ref, HEAD, remote tip, symlinks, file allowlist and workflow byte equality are checked before installation. Sparse materialization remains independently unverified. |
| 5 | **HOLDS** | Both dependency files have explicit SHA-256 checks that refuse mismatches. |
| 6 | **HOLDS by inspection** | Installation uses `npm ci --ignore-scripts`. No explicit repository script or checked-in Wrangler config is executed. |
| 7 | **HOLDS within supplied scope** | Identifier inputs use secrets; only the public gate name uses a variable. Shapes are checked before config generation without printing values. Actual environment-secret provisioning is not evidenced. |
| 8 | **FIX-NOW** | Gate placement, token isolation, ancestry walk, merge/PR matching, owner checks, review selection, pagination bounds and second tip check hold by inspection. Duplicate-member normalization still permits unexpected responses. |
| 9 | **HOLDS by inspection** | The deploy key appears only in the last step, emptiness is refused, and both deployments receive the commit tag. Identifier secrets are confined to config generation. |
| 10 | **HOLDS within supplied scope** | No additional trigger, job or explicit download appears. Registry-only dependency downloads remain conditional on the pinned lockfile, whose contents were not supplied. |

**1. FIX-NOW — Duplicate members can overwrite unexpected containers or conflicting authority fields before checks run.**

Location: the first ordinary `jq` parse of every API response.

The new `api()` function rejects raw NUL bytes, but otherwise passes the response to jq. jq constructs objects by setting each member; a repeated name replaces its previous value. The supplied shape checks consequently see only the surviving value. This follows from jq’s [parser](https://github.com/jqlang/jq/blob/jq-1.7.1/src/jv_parse.c#L169-L181) and [object setter](https://github.com/jqlang/jq/blob/jq-1.7.1/src/jv.c#L1652-L1659).

Concrete acceptance path, established by inspection:

1. Start with otherwise passing responses.
2. Replace the PR response’s merger member with these two members:

   ```json
   "merged_by": {"login": "somebody-else"},
   "merged_by": {"login": "benculbert"}
   ```

3. jq discards the first value during object construction.
4. The object-type check, login-format check and both owner comparisons see only `benculbert`; the gate passes.

Likewise:

```json
"merged_by": [],
"merged_by": {"login": "benculbert"}
```

passes despite containing an unexpected merger container.

Duplicate names are syntactically permitted by JSON’s grammar, so this is **not** the same invalid-JSON claim as r3. They are ambiguous input: [RFC 8259 §4](https://www.rfc-editor.org/rfc/rfc8259.html#section-4) recommends unique names and describes differing receiver behavior. Under criterion 8’s requirement to refuse unexpected shapes, silently selecting one of conflicting authority members is a failure.

This does **not** establish that an ordinary contributor can cause GitHub to emit duplicate members.

**Required fix:** reject duplicate decoded member names recursively before ordinary object construction loses them. Keep the existing NUL, curl-failure, container and field checks. Add raw-response fixtures containing duplicate containers, duplicate authority fields and equivalent escaped names; object serialization would erase these fixtures.

**The r3 finding is resolved:**

1. Curl writes to a file before response bytes enter Bash.
2. The byte-count comparison detects actual NUL bytes and explicitly exits.
3. Curl failure explicitly exits, preserving fatal behavior inside command substitution.
4. All six response captures use this helper.

Other remaining normalization does not establish another criterion failure: Bash removes trailing response newlines, which are JSON whitespace; strict SHA/login validators protect extracted authority strings. `.base.repo` still relies on indexing and exact equality rather than an explicit intermediate-object check, but missing or wrong containers refuse.

**Later — no additional criterion failure established:**

1. Obtain independently observed sparse-materialization and full-suite results.
2. Supply the pinned dependency files to verify hashes and registry-only download locations.

**What it means:** the raw-NUL repair closes r3’s identified path. The workflow still needs to refuse ambiguous duplicate authority members before criterion 8 holds.

VERDICT: FIX-NOW  
fix-now count: 1