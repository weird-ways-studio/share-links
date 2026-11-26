# Codex build review r2 (narrowed recheck) -- C1a gate authorization

Reviewer: Codex, codex exec --sandbox read-only, 2026-11-26. Scope: r1's three findings, diff d6b3ba4..(r1 fix commit) for src and test, consequential effects; current gate-auth.mjs and raw test output pasted.

Rounds: r1 open fix-now 1 -> r2 open fix-now 0.

The three round 1 findings are resolved. No new findings in the narrowed scope.

1. **Fix-now 1 — resolved.** A capacity clear sets `floor = seq`. Older pending reads then return 503 before authorizing or inserting a cache entry, so losing a refusal tombstone cannot restore access. The regression exercises eviction, rejects the older positive, and confirms the next request rereads the registry. The check and cache update contain no intervening `await`.

2. **Refinement gap 2 — resolved.** The delayed-positive test now distinguishes read-start caching from completion-time caching: completion at 20 seconds, cached access at 29.999 seconds, and a refusing registry reread at 30 seconds. Equal-clock tests separately establish that a later-started refusal defeats an older positive while a subsequent renewal remains usable.

3. **Later 3 — resolved.** Expiry now precedes both pause checks. The added assertions cover unpaused, app-paused, and globally paused states returning 403 for an expired token. Generation mismatch, closure, and malformed registry data retain their existing fail-closed precedence.

The floor deliberately makes other pending reads unavailable during capacity eviction; subsequent reads can proceed. That is a conservative availability effect, with no authorization bypass identified.

The pasted output reports **30 passed, 0 failed**. I did not execute tests. Mutation-check results remain builder-reported; independent `/verify` and real D1 verification are not established by this bundle. This verdict covers only the requested recheck.

Ready to merge: yes
