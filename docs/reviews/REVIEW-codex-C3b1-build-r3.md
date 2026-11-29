<!-- Codex build review r3 (narrowed recheck of r2 + all changes since) of card C3b-1 Step A, 2026-11-28. Same invocation. Reviewed share-links 4571d1d, studio-os 66f8fa4. -->

**Step A is not ready: 7 fix-now findings remain.** Several r2 fixes address their original counterexamples, but recovery and evidence still have reachable failure paths.

Review basis: all supplied changes, current code and reported test results. Local execution failed before commands ran: `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. I did not independently inspect heads or rerun tests. No live writes were performed.

1. **Fix-now — Evidence saves still interrupt recovery outside `withRecovery()`.**  
   Location: `responders.mjs`, B3/B4, B9, `approve()` and X2a.  
   B3/B4 call `save(answer)` after successful CREATE and before DROP. A failed save therefore leaves the created table behind. B9’s `save(found)` can similarly prevent deletion; approval and rerun saves can prevent reconciliation or cancellation confirmation. The runner catches the exception and stops, but cleanup has already been abandoned. The best-effort change fixes `withRecovery()`, not these responders. Apply recovery-safe persistence handling throughout, and test save failures after each mutation and before cleanup confirmation.

2. **Fix-now — Uncertain workflow writes can still escape reconciliation.**  
   Location: `approve()` and X2a.  
   After a lost rerun response, the first GET can still show the original completed attempt. The loop immediately exits on `completed`, then returns “nothing started” without stopping; a newly committed attempt may become visible afterward. For approvals, equal pending-deployment **counts** do not establish unchanged environment identities or that approval did not land. Cancellation confirmation also omits `run_attempt`, so an observation of another attempt can satisfy cleanup. Require observations tied to the expected attempt and environments; unresolved outcomes must stop. Add delayed-visibility, same-count/different-environment and wrong-attempt fixtures.

3. **Fix-now — The grace period postpones termination of recovery rather than preventing it.**  
   Location: `runStage()`, `drive()` and the CLI entry point.  
   When `graceMs` expires, the responder remains running, `drive()` returns and `process.exit()` kills it. The original failure remains for reconciliation lasting beyond the grace period. The new fixture establishes completion *within* grace, not safe CLI behavior after grace. Additionally, `ghSeal()` uses `spawnSync()` without a timeout, blocking the event loop and its timeout timers. Establish a lifecycle that cannot terminate outstanding mutations or cleanup without a reconciled result or a durable, actionable recovery handoff. Test the actual CLI boundary.

4. **Fix-now — B1/B2 still upload settings that differ from their recovery capture.**  
   Location: `stageBResponders()`, B1/B2.  
   The initial `settings` read supplies `meta`; the later `state()` read supplies `prior`. If that later capture contains a binding or changed setting, the responder nevertheless uploads the earlier configuration. Thus even a change already visible in its own recovery capture can be overwritten. The empty-binding fixture tests only the initial read.

   Build and validate the request from the actual captured prior state, and refuse configurations outside the explicitly permitted inert state. Also reconcile the deployment affected by `PUT …/workers/scripts/…`: this is an immediately deployed script upload, not merely an inert-version addition. The current snapshot includes versions and settings, but not deployment state. [Cloudflare upload metadata](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/)

5. **Fix-now — Evidence remains incomplete, and evidence loss can still count as held.**  
   Locations: `client()`, `withRecovery()`, `runStage()` and responder journaling.  
   The journal improves retention, but concrete gaps remain:

   1. B3/B4 never save the generated table name or SQL request. An uncertain CREATE can leave a table whose identity is absent from the retained evidence.
   2. B9’s `cfApi().list()` calls bypass this journal; direct log downloads and `storedGate()` calls also bypass it.
   3. `client()` records parsed JSON only, discarding non-JSON answers such as Worker content.
   4. Journal failures are swallowed. `withRecovery()` can return `gate: held, evidenceLost: true`, and `allHeld` ignores that flag.

   Retain the target identity, phase and relevant answer for recovery, and make missing required evidence prevent a successful gate result while still allowing cleanup. Test journal failures and a refused row whose answer/after saves fail.

6. **Fix-now — Reused evidence files can bypass the repository boundary through symlinks.**  
   Location: `m7-run.mjs`, `write()` and `journal()`.  
   The directory containment fix correctly rejects `..evidence`. However, an external output directory can contain `journal-A.jsonl` or a capture filename symlinked into the repository. `writeFileSync()` and `appendFileSync()` follow that symlink, placing raw evidence in the checkout; the subsequent chmod also affects the target. Enforce the boundary when opening individual files, reject symlink targets, and test this reused-output case. Apply private permissions before writing sensitive bytes to reused files.

7. **Fix-now — Alert ownership checks still permit suppression through an untrusted snooze.**  
   Location: `share-check-alert.py`, `ours()`.  
   The owner check closes r2’s exact owner-change counterexample. A Brain writer can instead retain the filed ID, source, title, kind, owner and blocking flag while setting a future `snoozed_until`. `ours()` still counts the item as covering the alert, although snoozed items are excluded from alert delivery. Validate that the item still provides the expected alert coverage, distinguishing an authenticated Ben snooze from an arbitrary record mutation. Add that mutation fixture.

The r2 disposition is:

| r2 finding | r3 result |
|---|---|
| 1 — B3/B4 collision deletion | Addressed: collision never drops; uncertain creation stops without speculative deletion. Evidence-save failure remains finding 1. |
| 2 — E2 prerequisite attribution and invalid anonymous body | Addressed on supplied code: actual PUT uses the row credential and sealed payload; failed preparation means not run. `--no-store` has the documented encryption-only behavior. [CLI documentation](https://cli.github.com/manual/gh_secret_set) |
| 3 — B1/B2 configuration preservation | Partial; finding 4. |
| 4 — timeout lifecycle | Partial; finding 3. |
| 5 — persistence failure bypasses recovery | Addressed inside `withRecovery()`; consequential gaps remain findings 1 and 5. |
| 6 — workflow uncertainty and cancellation | Partial; finding 2. |
| 7 — retained recovery evidence | Improved; finding 5. |
| 8 — output containment and reused permissions | Original examples addressed; consequential symlink path remains finding 6. |
| 9 — changed owner suppresses alert | Exact example addressed; consequential snooze path remains finding 7. |
| 10 — fixtures and final-head checks | Final-head mismatch addressed by supplied results: 279 share-links tests; 1,254 studio-os tests plus 52 subtests. Missing counterexamples are named above, not counted again separately. |

**Refinement gap — B5/B6 remains open.** Safe `not run` behavior does not deliver the specified permission experiments. Recording the gap for the coordinator does not settle the achievable, authorized experiment.

**Refinement gap — State-loss acceptance remains changed.** Preferring duplicate alerts over trusting forged provenance is defensible. The supplied response reports that tradeoff recorded, but does not provide the revised acceptance text; orphan identification and later resolution remain undelivered.

**Drift — The card-specific size stop remains unresolved.** The supplied condition says, “if code passes 200 lines the build stops and is re-split.” A forced justification, internal division and notification to Ben do not establish an accepted re-cut or identified approval of that departure.

**What it means:** The supplied evidence supports that the implementation was exercised on fakes and its reported suites passed. It does **not** establish Step A’s complete safe-recovery and evidence outcome. These findings require fake regression coverage before readiness; they authorize no live execution, Visit 3, Stage B approval, merge or timer activation. Independent `/verify` remains a subsequent gate.

fix-now count: 7