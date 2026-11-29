<!-- Codex review r2 of the deploy workflow change (reviewed copy deploy/workflow/deploy.yml), card C3b-1, 2026-11-29. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle. Scope: criteria 2, 8 (setup-node part) and 10 plus the review-shape refusal; the checkout token (criterion 8) waits on Ben's route choice. -->

**The runtime fix closes r1’s validation gap. One requested regression test remains missing.**

1. **Fix-now — criterion 8: test an empty object as the entire reviews response on the workflow-only path.**  
   Location: `test/approval-gate.test.mjs`, new workflow-only refusal case.

   The added fixture uses `reviews: [approval, {}]`. That tests a malformed array entry, which already refused before this fix. R1 requested `reviews: {}`: the old predicate accepted that empty object vacuously, allowing the workflow-only exception to proceed.

   Add a refusal case using:
   ```js
   [[benWorkflow(3, m2.sha, { reviews: {} }), m2]]
   ```
   Verify that it passes the gate before the fix and refuses afterward.

2. **All supplied changed lines reviewed.**  
   The explicit `type == "array"` check rejects both object-shaped responses. The checker requires the updated guard, and the valid-approval-object fixture exercises the original bypass. No additional implementation defect or separate later, drift, or refinement-gap finding identified.

Tests were not rerun: shell execution failed during sandbox startup (`bwrap: … Operation not permitted`). The reported 104 passes and one baseline failure remain unverified here.

What it means: the approval gate’s fix is sound; completing the requested empty-object regression test is the remaining review requirement.

fix-now count: 1