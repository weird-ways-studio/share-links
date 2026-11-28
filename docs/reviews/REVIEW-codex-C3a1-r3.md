# Codex review C3a-1, round 3 (narrowed recheck of the r2 fix; delta diff pasted)

**Finding 4 is closed in the supplied delta.** Static review only; no repository reads or tests run.

1. `runStage` now resolves each ID against canonical `STAGE_A` metadata. Caller-supplied `read:false` and `ben:false` cannot weaken the read or authorization requirements. Unknown IDs default to requiring authorization and cannot satisfy the complete canonical roster check established in round 2.

2. The added regression test covers both bypasses: A4 remains unauthorized without Ben’s authority; with authorization supplied, A6’s refused read remains `unproven` and Visit 3 stays closed.

3. The workflow failure message now names `deploy/workflow/deploy.yml`, consistently limiting the claim to file equality. No consequential fix-now issue is apparent in the changed code, wording, or review notes.

fix-now count: 0
