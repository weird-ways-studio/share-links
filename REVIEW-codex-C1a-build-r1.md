# Codex build review r1 -- C1a gate authorization

Reviewer: Codex (other model family), codex exec --sandbox read-only, 2026-11-26. Bundle: refined card, diff e9bc11d..d6b3ba4, raw test output, builder deviations, plan 2.2 and 2.6 (pasted; the Codex shell sandbox cannot start on the c-box).

Open fix-now after this round: 1 (plus 1 refinement gap, 1 later).

The evidence does **not** show the Outcome is met: cache eviction can undo a newer refusal, violating Outcome 4a.

1. **Fix-now — clearing the cache can restore authorization after a newer refusal.**  
   In `gate-auth.mjs`, `remember()` clears all entries at capacity, including refusal tombstones. A reachable sequence is:
   
   1. An older read snapshots an allowed link and remains pending.
   2. A newer read observes revocation, pause, or closure and stores a refusal.
   3. Requests for 1,000 other distinct keys force `cache.clear()`.
   4. The older positive returns within its original 30-second window, finds no tombstone, authorizes, and caches its stale result.

   The original freshness bound still holds, but the explicit protection against an older positive overwriting a newer refusal does not. **Deviation 5 is unacceptable for that reason.**

   Preserve ordering across eviction, or invalidate outstanding reads when clearing the cache. Add a capacity-pressure regression proving that the older response refuses and cannot repopulate authorization.

2. **Refinement gap — the evidence does not distinguish read-start caching from completion-time caching.**  
   Successful reads in the shown tests either complete without advancing the clock or are superseded by a refusal. The delayed-read test covers only a result arriving at 30 seconds, which is rejected.

   By inspection, changing the positive entry’s `start: t0` to `start: t1` would survive these assertions while allowing caching beyond 30 seconds from read start. Strengthen the evidence plan: start at zero, return a positive at 20 seconds, revoke, then prove cached authorization at 29 seconds and a refusing registry reread at 30 seconds. Also add equal-clock overlap tests supporting deviation 1.

3. **Later — expired tokens can reveal pause state through the status code.**  
   `decide()` checks pauses before expiry. An expired, otherwise matching token receives 403 while unpaused and 503 while paused. Thus deviation 4’s claim that expired links receive the link-level refusal has an exception.

   This grants no access and discloses none of the prohibited credential or recovery information, so it is not a merge blocker under the supplied contract. Checking expiry before pauses would remove this distinction.

The monotonic sequence ordering is a sound replacement for clock ordering, subject to the additional regression above. The stronger pending-read refusal, renewal behavior, cookie attributes, scoped 404 placeholder, and SQLite adapter shim are otherwise reasonable within C1a’s boundaries. Real D1 behavior remains explicitly pending.

The supplied output reports 25 passing tests; I have not executed them. Independent `/verify` also remains pending. Fixed error bodies suppress registry exception details, and I found no additional authorization bypass in the supplied request paths.

Ready to merge: no
