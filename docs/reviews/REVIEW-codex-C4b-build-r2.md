<!-- Codex build recheck r2 of card C4b (314b39a3), 2026-11-28. Bundle: r1 review, the amended card text, git diff 87306f2..2b3224f of src and test. fix-now: 0 (r1: 1). -->

**C4b r2: both r1 findings are resolved. No new fix-now finding.**

1. **r1 #1 — closed by the amended scope.** I independently read C4b `314b39a3` v2 and C4e `2ebca6c2` v2. C4b now explicitly delivers the JSON enrollment routes. C4e explicitly owns both sheets, including the code → “I saved it” → registration flow, recovery warning and used-secret deletion reminder. This matches the supplied Q1’s allocation of mockup screens to C4e and preserves the missing deliverables there.

2. **r1 #2 — fixed.** The shared `ALGORITHMS` list now supplies both `pubKeyCredParams` and verification’s `supportedAlgorithmIDs`. The offered and accepted algorithms therefore agree. The added test checks the offered list and required user verification; it does not directly exercise rejection of an unoffered algorithm.

3. **Lost-reply evidence — improved.** The test now seeds an existing credential and exercises both `add` and `recover` after a committed batch loses its acknowledgement. It checks successful read-back and the expected credential count: two for add, one for recovery. It does not separately assert the recovery revision and action-challenge invalidation in that fault case.

The production diff leaves the completion guard and atomic recovery writes unchanged. I found no new drift or refinement gap in these changes.

**Evidence limit:** shell execution failed before commands ran (`bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`). The reported **271/271** remains a builder claim; I did not independently reproduce tests, build or `/verify`.

**What it means:** the reviewed evidence supports C4b’s amended backend outcomes. The enrollment screens remain C4e’s deliverable. This does not establish live behavior, clear the separate D9 prerequisite or authorize merge.

Does the evidence show C4b’s amended outcomes are met? **Yes, within this narrowed review and the evidence limits above.**

fix-now count: 0