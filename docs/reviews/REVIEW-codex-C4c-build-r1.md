<!-- Codex build review r1 of card C4c (86cced8f), 2026-11-28. Bundle: git diff build/c4b..09c9cfe of src, schema, test; dash-passkeys, dashboard, gate-auth, d1-registry; design v6. fix-now: 3, fixed in the next commit. -->

C4c r1: **3 fix-now findings.** Review is against the supplied diff and design v6, with renew explicitly excluded by decision 737e70f6.

1. **Fix-now — mint reports success without a usable gate origin.**  
   Location: `src/dash-links.mjs`, `finishMint()`.

   `${env.GATE_ORIGIN ?? ''}/a/...` returns `ok: true` when `GATE_ORIGIN` is missing. The resulting relative link resolves against the dashboard, so it does not deliver outcome 4’s working friend link. Malformed values are likewise accepted.

   Validate the configured HTTPS origin before creating the mint’s durable record. Missing or invalid configuration must produce an unavailable response without issuing a link. Add router tests for missing and malformed values alongside the valid-origin case. This is a correctness issue with deviation 1; it does not assume a malicious configuration.

2. **Fix-now — pause can be marked confirmed without its registry effect.**  
   Location: `src/dash-links.mjs`, `applyPending()` pause branch.

   If registry `state.id = 1` is absent, the conditional update changes zero rows. The handler nevertheless marks the journal entry `applied`; `confirmed()` then returns `confirmed: true`. Thus Ben can be told “paused” without a durable registry pause, contrary to outcome 5 and section 3.1’s success contract.

   Zero changes are legitimate for an older sequence superseded by a newer one, so simply requiring one changed row is insufficient. Read back and establish that the entry landed or was superseded by a valid newer sequence before marking it applied. Otherwise retain it as pending. Test a missing state row and preserve the existing reversed-order cases.

3. **Fix-now — the supplied evidence does not cover the complete link-action Stage C matrix.**  
   Location: `test/dashboard-c4c.test.mjs`, “Stage C rows for link actions”.

   This test covers missing Access and missing assertions for mint, pause and unpause. Cancel has no missing-Access case, and the supplied link-action tests do not demonstrate stale, replayed or foreign assertions for each action. C4a’s reviewed primitive on a stub supports the implementation, but outcome 7 expressly requires route-by-route evidence.

   Complete those refusal cases through the production router, retaining a successful positive case for each action. Assert that refused requests create no labels/journal record or registry effect. If existing tests already provide this coverage, identify them and supply their output.

The remaining deviations fit the card: `prepare()` and `valid()` preserve authorization before durable effects; post-authorization `apply()` implements the specified cross-database boundary; overview supplies the forthcoming pages; and load-time cleanup retries previously authorized narrowing work. I found no additional drift, later finding or refinement gap.

The supplied code supports the core shown-once approach: no raw token is persisted, the response follows a successful `minting → shown` transition, cancels use immutable hashes and tombstones, and pause writes carry sequence fences. Renew is absent as requested.

Evidence limits: the shell failed before commands could run (`bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`). I did not independently reproduce the claimed 283/283 tests, mutation results, history scan or guard PASS; no independent `/verify` result was supplied.

**What it means:** C4c needs the two implementation fixes and completion of its refusal evidence before it is ready. Page behavior remains C4e’s scope; restore integration remains C4d’s.

Does the evidence show C4c’s outcomes are met: **no**.  
fix-now count: 3