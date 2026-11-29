<!-- Codex build recheck r2 of C4 slice C4a (card 8c381156), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: r1 review, git diff 1a0f0e8..6224363 of src and test, src/dash-passkeys.mjs at 6224363). fix-now: 0 (r1: 2). -->

No fix-now findings remain in this bounded C4a recheck.

1. **r1 fix-now — resolved: stale request-time expiry.**  
   The guarded `UPDATE` now evaluates expiry using the database clock and uses that clock for `committed_at`. It no longer binds either to request-time `now`. SQLite documents that these clock expressions share one time value within the statement. [SQLite date/time semantics](https://www.sqlite.org/lang_datefunc.html)

   The new test intervenes after early validation, makes the challenge expired before batch execution, and asserts refusal, no completion effect and `used = 0`. This exercises the reported failure boundary. It simulates expiry by changing the deadline rather than waiting for time to pass; that does not undermine this regression check.

2. **r1 fix-now — resolved: claim-only lost-acknowledgement recovery.**  
   The exception path now requires a durable completion effect stamped with this handler’s random claim. The stub writes that stamp only through its claim-conditional completion statement. A committed challenge claim with zero completion rows therefore cannot establish success.

   The new test covers zero-row completion with both ordinary and lost acknowledgement. Both must refuse. Ordinary success still requires the guard and named completion effect each to change one row.

3. **Consequential effects — no new fix-now, later, drift or refinement-gap findings identified.**  
   Completion adapters now have an explicit `confirm` contract: their read-back must prove the claim-stamped effect. The supplied stub satisfies it. A zero-row completion can still consume the challenge and update the counter, but it cannot report success; rollback for that case was not required by the r1 finding.

**Evidence limits:** The shell again failed before execution: `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. **263/263** and both mutant failures remain builder-reported claims, not independently reproduced results. Unchanged r1 evidence limits remain.

**What it means:** The supplied changes close both identified authorization-contract defects. This bounded review supports C4a acceptance, with the execution limits above; it establishes no live-service result.

Does the evidence show C4a’s outcomes are met: **yes**, within this recheck’s scope and stated evidence limits.  
fix-now count: 0