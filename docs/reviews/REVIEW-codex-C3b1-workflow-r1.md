<!-- Codex review r1 of the deploy workflow change (reviewed copy deploy/workflow/deploy.yml), card C3b-1, 2026-11-29. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle. Scope: criteria 2, 8 (setup-node part) and 10 plus the review-shape refusal; the checkout token (criterion 8) waits on Ben's route choice. -->

**Criteria 2, 8’s setup-node portion, and 10 now hold for the supplied copy. One review-shape gap remains.**

1. **Fix-now — criterion 8: the reviews response need not be an array.**  
   Location: approval gate, immediately after fetching `reviews`.

   Both `length < 100` and `all(.[]; …)` accept an object whose values are review records. For example:

   ```json
   {
     "unexpected": {
       "user": {"login": "benculbert"},
       "state": "APPROVED",
       "commit_id": "<merge second-parent SHA>"
     }
   }
   ```

   This passes the new shape check, and the approval filter accepts its value as an approving review. The endpoint’s unexpected response shape therefore does not refuse. jq’s `.[]` iterates object values as well as array elements. [jq manual](https://jqlang.org/manual/v1.6/#array-object-value-iterator)

   Require `type == "array"` before processing reviews. Add refusal tests for an object containing an otherwise valid approval and for `{}` on the workflow-only exception path. This is a residual gap, not a newly introduced regression.

2. **Requested criterion results**
   - **2 — holds:** the remaining action is checkout, pinned to a full 40-character commit ID. Removing setup-node is permitted.
   - **8, setup-node portion — holds:** setup-node and its default token input are gone. Checkout’s token issue is excluded as requested. The extra `{}` array-entry case now refuses.
   - **10 — holds:** the replacement step only selects and validates cached Node, with no download fallback. A missing or unsuitable cache fails closed.

3. **Other criteria:** no new violation of criteria 1–10 identified in this diff. No separate later, drift, or refinement-gap findings.

Tests were not rerun: shell execution failed during sandbox startup. The supplied results remain 102 passed, one reported baseline failure.

What it means: the Node download fix is sound; approval-response validation still needs an explicit array check.

fix-now count: 1