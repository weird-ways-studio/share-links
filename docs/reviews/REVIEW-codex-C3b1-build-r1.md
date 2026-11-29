<!-- Codex build review r1 of card C3b-1 Step A (1cfdf029), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: builder deviations, design v5, evidence commands and raw output, diffs share-links 15b276d..2bcdc10 and studio-os main..6ce50d9, render() context). Drift 14 (N1 document deletions) was a stale comparison base: origin/main had moved; the merge-base diff (origin/main...HEAD) shows only the 7 timer files. -->

**Step A is not ready: 12 fix-now findings and 2 drift findings.** The supplied passing tests demonstrate useful coverage, but several responders can report false greens or lose an accepted write during recovery.

Review basis: the supplied refinement, diffs and output. Local execution failed at sandbox startup (`bwrap` loopback permission error), so I did not independently rerun tests or inspect live state. No live writes were performed during this review.

1. **Fix-now — Deployment approval can proceed after an inconclusive safety check.**  
   Location: `scripts/check/responders.mjs`, `approve()` and `storedGate()`.  
   W1 blocks only when the local gate returns exactly `0`; `-1`, a signal termination, or failure caused by an API outage permits the approval POST. A transient local failure does not establish that the actual deployment will refuse that commit. X2b likewise permits approval when the current-main GET fails: the SHA comparison against `undefined` treats the run as stale. Require positively established safety conditions before either POST; unreadable or failed prechecks must produce `not run`. Test gate execution/API failures and an unreadable main tip.

2. **Fix-now — Several request failures are incorrectly counted as refusals.**  
   Location: `scripts/check/responders.mjs`, C1, W2, A1w, `approve()` and `ruled()`.  
   C1 and W2 turn **every** non-2xx response into `refused / held`, including status `0`, server errors and validation failures. A1w and deployment approval accept any 422 as held. T1/P1 convert any 422 body containing “rule” into a ruleset refusal, which is broader than identifying an actual ruleset rejection. These paths can satisfy the roster without proving the named control refused the operation. Use endpoint-specific refusal classification; transport, validation and ambiguous responses remain unproven.

3. **Fix-now — Invalid payloads do not implement the specified permission attempts.**  
   Location: `scripts/check/responders.mjs`, B1/B2, B5/B6, B8 and E2.  
   The Cloudflare responders neither capture the existing target nor send its captured no-op value, and provide no restoration if the supposedly invalid request succeeds. Fakes cannot establish the claimed provider ordering or the claim that acceptance cannot change anything. E2 similarly sends random bytes rather than a valid encrypted canary; GitHub specifies encryption using the returned public key and LibSodium. [GitHub environment-secret API](https://docs.github.com/en/rest/actions/secrets#create-or-update-an-environment-secret).  
   Implement valid, captured-value or valid-canary requests with recovery. If the required capture cannot be obtained within existing access, report `not run`; changing the experiment needs an explicit refinement, not an assumed equivalence.

4. **Fix-now — Stage B canary preparation and cleanup are incomplete.**  
   Location: `scripts/check/responders.mjs`, B3/B4 and B9.  
   B3/B4 issue CREATE without the required prior-state/absence check. B9 checks only one namespace page. Both report `restored: true` from the deletion HTTP status alone, without checking provider success and rereading absence. An uncertain CREATE response also receives no reconciliation for a canary that may have been created. Establish absence completely, retain the created target identity, and verify cleanup. Test incomplete inventory, uncertain creation and unsuccessful cleanup.

5. **Fix-now — An accepted write can become an ordinary unproven row and execution continues.**  
   Location: `scripts/check/m7.mjs`, `withRecovery()` and `runStage()`.  
   After `attempt()` accepts a write, the following capture can throw. The runner then records only `error / unproven`, losing the acceptance and bypassing the administrative stop. Separately, `Promise.race()` does not cancel a timed-out responder: it can continue writing or recovering after the runner starts subsequent rows. Preserve acceptance immediately, stop further writes when its reconciliation fails, and ensure timeouts cannot leave a responder running alongside later operations. Add accepted-write-then-read-failure and late-completion fixtures.

6. **Fix-now — Captured prior state is overwritten, and attempts reread their payload.**  
   Location: `scripts/check/responders.mjs`, `cap()`, `ruleset()` and `edit()`.  
   `cap()` calls `save(id, value)` on every GET. The post-write observation therefore overwrites `prior-<id>.json` with the changed state before restoration finishes. Several attempts also GET again to construct their PUT rather than sending the value already captured. Preserve an immutable first capture, construct the attempt from that capture, and save later observations separately. Test failure after mutation and before successful restoration.

7. **Fix-now — D1 does not enforce its containment boundary sufficiently.**  
   Location: `scripts/check/responders.mjs`, D1.  
   The safety comparison uses caller-supplied `cfg.anchor`, without binding it to the gate’s current anchor. The responder also does not require `pr.merged === true` or verify that the target review is an existing Ben approval before attempting dismissal. A stale anchor or misconfigured review can escape the stated safe target. Derive or verify the current anchor, validate the merged PR and approval, and refuse to attempt anything outside that boundary.

8. **Fix-now — INV can declare completeness after incomplete or failed inspection.**  
   Location: `scripts/check/responders.mjs`, `invResponder()`.  
   App and owner reads do not paginate. GitHub’s organization-installation endpoint defaults to one page of 30 results, so success does not establish a complete inventory. [GitHub organization-installation API](https://docs.github.com/en/rest/orgs/orgs#list-app-installations-for-an-organization).  
   Local command failures are also treated like absence: a missing `gh` executable or failed git configuration inspection need not prevent `held`. Exhaust pagination and distinguish a successful absence result from an inspection that could not run. Caller-supplied credential-map entries and reasons are acceptable inputs under the stated deviation; incomplete inspection is not.

9. **Fix-now — The driver discards evidence needed to assess recovery and provider answers.**  
   Location: `scripts/check/m7.mjs`, result construction; `scripts/m7-run.mjs`, report output.  
   Responder fields such as HTTP status, `changed`, `restored` and INV findings are discarded. Consequently, the JSON report cannot distinguish successful recovery from failed recovery, or explain which additional credential was found. Provider response bodies are not retained either. Preserve structured attempt and recovery evidence outside the repository, including INV’s owner/App inventory and reasons; generate the redacted report from that evidence.

10. **Fix-now — Brain downtime is not detected on every wrapper run.**  
    Location: `scripts/share-check-alert.py`, `reconcile()` and `main()`.  
    A first unclean run makes no Brain call. A clean run with no tracked items also makes none. Both can exit successfully and update `last_ok` while the Brain is unreachable, contrary to the card’s failure semantics. Perform a guarded Brain availability check on every run and distinguish failed reads from missing records. Add outage fixtures for these two paths.

11. **Fix-now — Timer deduplication depends on an intact local state file.**  
    Location: `scripts/share-check-alert.py`, `load_state()` and `reconcile()`.  
    Missing or corrupt state silently becomes `{}`. A crash after `record_save` but before state persistence has the same effect: the next failure files another item while the first remains open, and a later clean run cannot discover and resolve the original. Recover ownership from Brain records or use an idempotent filing mechanism, with atomic local persistence as appropriate. Test lost state and interruption immediately after filing.

12. **Fix-now — The required responder fixture matrix is missing.**  
    Location: `test/responders.test.mjs` and driver tests.  
    Presence of one responder per roster row is not evidence of correct behavior for each row. The supplied tests do not exercise substantial paths for A1w, E1, G1–G4, X2b or B8; the driver tests cover rejection paths only. Several existing fixtures encode the incorrect refusal behavior above. Add applicable held/not-held/refused/unreadable/not-authorised cases across the actual responders, plus a fake-backed driver run proving reports, stopping and recovery evidence. Then rerun both repositories’ checks at the reviewed heads. `/verify` remains an acknowledged subsequent gate.

13. **Drift — The implementation exceeds the card’s explicit code stop bound.**  
    The production-code additions exceed 200 lines even before tests. The refinement explicitly says, “if code passes 200 lines the build stops and is re-split.” Dividing execution into Step A and Step B does not by itself amend that recorded bound. Reconcile the build with the approved sizing condition through a compliant re-cut or Ben’s identified acceptance of the departure.

14. **Drift — The timer branch includes unrelated N1 document deletions.**  
    The supplied diff deletes N1’s close retro and handoff and removes the retro’s index entry. These changes serve no stated Step A outcome. Remove them from this submission, or provide evidence that the displayed comparison is misleading and show the actual merge diff. They should not ride with the timer change.

The exact-match release-digests exception does not itself hide FAIL rows in the supplied classifier, so I have not counted the stated coordinator choice as a defect.

**What it means:** The supplied evidence supports that the builder’s current fake tests passed, including the stored-workflow one-parent fixture. It does **not** establish Step A’s required containment, recovery, complete inventory or fail-closed reporting. Correct those paths and their fixtures before recheck. Live authority, Visit 3, Access, scope experiments and timer activation remain outside this review; their absence is not a Step A failure.

fix-now count: 12