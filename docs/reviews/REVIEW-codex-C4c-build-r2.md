<!-- Codex build recheck r2 of card C4c (86cced8f), 2026-11-28. Bundle: r1 review, git diff 09c9cfe..92d2e8a of src and test, src/dash-links.mjs at 92d2e8a. fix-now: 0 (r1: 3). -->

C4c r2: **all three r1 fix-now findings are resolved.** No additional fix-now finding emerged from the supplied changes and their consequences.

1. **Gate origin — resolved.**  
   `httpsOrigin()` requires a canonical HTTPS origin. The production router checks readiness on both `/api/challenge` and `/api/act`, before issuing a challenge or creating the mint’s durable record. Missing and malformed configuration returns 503. The added tests cover invalid configuration and confirm other actions remain available.

2. **Pause confirmation — resolved.**  
   After the conditional registry update, `applyPending()` reads back `pause_seq`. A missing row or sequence below the entry leaves it pending; an equal or newer sequence permits confirmation. This preserves superseded-entry handling. The new test covers missing state, an unconfirmed response, and successful retry after repair.

3. **Stage C refusal matrix — resolved.**  
   The expanded production-router test covers mint, cancel, pause and unpause individually: missing Access, missing assertion, foreign passkey, expired challenge and replay. Each action retains a successful positive case. State comparisons verify that refusals leave labels, journal records and registry contents unchanged.

**Evidence limits:** the shell failed before commands ran (`bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`). I therefore did not independently reproduce the claimed 285/285 tests or either planted-bug failure. Those remain builder-reported results. No independent `/verify` result was supplied.

**What it means:** the supplied code and test changes close this review’s three blockers. The broader implementation conclusions from r1 remain unchanged; page behavior belongs to C4e and restore integration to C4d. This review does not establish completion of the separate `/verify` or release gates.

Does the evidence show C4c’s outcomes are met: **yes**.  
fix-now count: 0