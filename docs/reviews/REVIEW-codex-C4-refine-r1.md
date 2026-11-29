<!-- Codex refinement review r1 of card C4 (8c381156), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: docs/reviews/C4-refine-design.md v1 at de67514, plan v5 excerpts 1/2.1/2.2/2.4/2.5.4/2.5.6/2.6/2.7/4/5 at studio-os spec/share-links-plan-v5 159919e, decisions U1 and P1, src/gate-auth.mjs, src/d1-registry.mjs, src/token.mjs, schema/registry.sql, src/index.mjs, deploy workflow step list, DESIGN-deploy-boundary 4.9, mockup text, C3b-1 facts). fix-now: 9. -->

**No—the refinement needs changes before Defined, beyond mockup approval and the split decision.** The main weaknesses are concurrent operations and restore fencing. Journal-first writes and single-use challenges are necessary, but do not establish the stronger guarantees claimed here.

This reviews the supplied design and code, not an implementation. The failure schedules below are counterexamples the design must exclude; they are not observed production incidents.

1. **Fix-now — Enrollment needs an enforceable atomic commit contract.**  
   **References:** outcomes 2–3; §3.1; plan 2.4.

   Registration must atomically guard **both the request and its challenge**, consume both, store the credential, and—during recovery—remove the previous credentials. Guarding only the challenge permits two different challenges for one enrollment request to win independently.

   “One conditional update” across these tables is not yet an explained D1 operation. A batch provides transactional rollback on statement failure; a conditional update affecting zero rows does not itself fail the batch. Later inserts or deletes therefore need an explicit dependency on winning the guard. [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

   Specify that construction, bind enrollment versus recovery mode when the request is created, and check session, expiry and request state at completion. Acceptance tests must include two valid registration responses for one request, concurrent recovery completions, and failures throughout the transaction—not only replaying one response.

2. **Fix-now — Recovery does not yet exclude an in-flight assertion using a removed key.**  
   **References:** outcomes 2–3; D1–D2; recovery screen.

   A reachable schedule is: an action handler reads the old public key; recovery deletes it and reports success; the first handler finishes verification and consumes its still-unused action challenge. The sequential test “old key is refused after recovery” does not cover this.

   Credential membership must remain valid at the operation’s authorization commit, rather than only when verification begins. Define a credential-set revision or equivalent atomic guard, invalidate outstanding ceremonies appropriately, and state what happens to actions already accepted before recovery. Test recovery interleaved with assertion verification and challenge consumption.

3. **Fix-now — Mint cleanup can race a mint that is still running.**  
   **References:** §3.1 mint and reconcile.

   Example: mint writes `minting`; reconcile treats it as abandoned and journals its revocation; the registry update finds no link; the original mint then inserts an active link and changes its label row to `shown`.

   Depending on handling, this either creates an active link after cleanup supposedly revoked it, or returns a link already cancelled by cleanup. A `minting` row proves an incomplete operation, not a dead operation.

   Specify ownership and cancellation rules that work across Worker instances, including how a late registry insert is prevented after cancellation. Test delayed handlers alongside cleanup, and distinguish definite write failure from a committed write whose acknowledgement was lost. A lost response after `shown` can follow U1’s revoke-and-replace rule; it cannot be described as proof that the link was delivered.

4. **Fix-now — Journal sequence numbers do not enforce application order.**  
   **References:** outcomes 5–6; §3.1 journal/reconcile.

   An earlier un-pause can stall, a later pause can complete, and then the earlier registry update can resume and un-pause everything. Reconcile can similarly overwrite a newer action with an older snapshot. Every entry could finish marked `applied`.

   Specify how registry effects are ordered or fenced across ordinary actions, retries and reconcile. An isolate-local lock is insufficient. Tests must deliberately reverse completion order across independent handlers.

   Also specify immutable journal targets. `links.id` is an integer primary key that can be reused after restoring an older registry. Revocation and “unknown link” checks must compare durable link identity—such as token hash and app—not merely the existence of a matching row number. Define how an absent target remains protected against later insertion.

5. **Fix-now — Close/reconcile/reopen lacks a durable restore protocol.**  
   **References:** outcome 6; §3.1 close/reopen; plan 2.6; deploy-boundary 4.9.

   The registry’s `closed` flag is itself restored away. The refinement does not identify a restore-flow record outside that database or explain how handlers establish that the required generation deployment, restore and reconciliation belong to the same flow.

   “Zero pending” is also insufficient: a new journal entry or unfinished mutation can appear after that check and before reopening.

   Define durable phases, a fresh generation for each restore, the source establishing the deployed generation, and a reconciliation boundary that reopen cannot race. Explain the permitted mixed pair when the gate deploy succeeds but the dashboard deploy fails; unchanged SQL schema does not make generation compatibility trivial.

   Evidence must include crashes and restarts at each phase, repeated restore cycles, stale reconcile/reopen requests, and mutations concurrent with maintenance. Cloudflare cancels database queries in flight during Time Travel; that does not establish cancellation of an entire Worker handler that can issue another query afterward. [Time Travel behavior](https://developers.cloudflare.com/d1/reference/time-travel/#restore-a-database)

   Scope the guarantee explicitly to **registry restores with the labels database intact**.

6. **Fix-now — An unjournaled renewal does not necessarily fail closed after restore.**  
   **References:** §3.1 renew; screen 6; plan 2.6.

   The picker calculates expiry from today and permits a shorter selection than an existing expiry. A link with 90 days remaining could be “renewed” to three days; restoring its earlier row brings back the longer authorization.

   Either make renewal monotonically extend expiry, with the actual resulting expiry included in the signed action, or durably record shortening changes. Add before-expiry, after-expiry and restored-renewal tests. The current evidence does not cover the full M4 renewal promise.

7. **Fix-now — The Face ID and action-swap claims exceed the mechanism.**  
   **References:** outcome 3; D3; §3.4; UI wording.

   WebAuthn user verification can use a PIN or another supported verification method; the UV flag does not prove Face ID specifically. [WebAuthn authentication model](https://www.w3.org/TR/webauthn-3/#sctn-use-cases)

   Server-side challenge binding proves that the accepted action matches the action stored for that challenge. It does **not** prove that the page showed that action: a compromised script could request a challenge for B while displaying A. D3 covers changing an action after challenge creation, not arbitrary dishonest same-origin UI.

   Describe those limits accurately, render confirmation from the frozen canonical action, and invalidate confirmation when inputs change. Recovery also removes credentials, not physical devices: a replacement passkey synced to a credential store still accessible from the lost phone can become available there. Avoid promising that recovery alone makes the lost device unusable.

8. **Fix-now — The emergency route toggle is conditional, not yet a complete stop.**  
   **References:** §3.4; outcome 6; M8.

   Cloudflare documents that disabling `workers.dev` does not disable version, preview or deployment URLs. It also documents that Wrangler can re-enable `workers.dev` on the next deploy. This does not prove alternate addresses are currently exposed, but it disproves treating one toggle alone as a universal cutoff. [Cloudflare routing documentation](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev)

   Require the C7 drill to discover and test every reachable gate address, using both held cookies and fresh link requests. Measure cutoff time instead of promising “seconds.”

   The procedure also needs an explicit deployment hold while the emergency stop is temporary, and confirmation that journaled pause has reached the registry before re-enabling any address. Daily detection is not enforcement of the emergency stop. The route is a plausible recovery method; its guarantees remain unproven.

9. **Fix-now — The proposed evidence can pass without establishing several outcomes.**  
   **References:** outcomes 3–9; proposed C4a–C4c split.

   Strengthen the acceptance contract as follows:

   - Exercise production routes, the actual D1 adapter and real WebAuthn verification; inject storage failures and controlled interleavings underneath them.
   - Expand single-statement crash tests to cover concurrent handlers and uncertain commit results described above.
   - Run Stage C against every final action route, including reopen and enrollment completion. C4a’s stub proves the primitive, not that C4b consistently applies it.
   - Serve the actual generated dashboard pages for browser testing. Separate WebKit rendering evidence from Chromium virtual-authenticator evidence.
   - Capture application logs and error paths when testing label/token leakage. Scanning database tables proves absence from those tables; source grep and response-header checks do not prove “nowhere else.”
   - Check the shown-once page through back navigation and restoration, not just its initial response.

   C4 can define these tests now and execute them during the build. Live deployment and actual iPhone persistence appropriately remain C7/C8 evidence.

10. **Refinement gap — The dependency choice needs a complete deploy-transition contract.**  
    **References:** §3.1 dependencies/deploy path; plan 2.5.4.

    Using established libraries is defensible. The supplied workflow also supports the claim that changed package hashes stop deployment before the deploy step. That refusal should remain intact.

    However, adopting the packages deliberately makes subsequent deployments fail until the workflow pins change. C7 must explicitly own the replacement hashes, reviewed lockfile, runtime/bundling compatibility evidence and paired configuration changes. A gate import-graph test alone does not establish that the dashboard bundles under the pinned deployment toolchain.

    Record the deployment interruption and recovery route in the revised plan. Moving “C4 going real” into C7 must be part of the identified approved rewrite, rather than treated as already authorized by the existing plan.

11. **Drift — The proposed split still exceeds its stated fit and contains an undecided scope transfer.**  
    **References:** §3.5; plan section 5.

    C4a is estimated up to 220 lines and C4c up to 250, despite the plan’s explicit requirement to stop and re-split above 200. These are not yet convincingly sized replacement cards.

    Moving the restore wizard into C5 later changes an expressly named C4 deliverable and C5’s fit. Decide that placement in the concrete split, preserve every original outcome, and refine each replacement before Defined. A decision approving a split should not silently authorize a future scope transfer.

12. **Refinement gap — Adding another passkey needs an explicit disposition.**  
    **References:** plan 2.4; §3.2; §6.

    The plan expressly includes adding a passkey. It does not require a separate screen, so reusing the enrollment screen is sufficient; the refinement must identify a reachable entry point and its acceptance test. “The mockup has neither” is not sufficient grounds to omit an approved capability.

    I find no comparable explicit C4 promise requiring a per-app pause screen in the supplied excerpts. Its omission alone is not a finding.

13. **Refinement gap — Mockup approval and the split are not the only prerequisites.**  
    **References:** §§4 and 9; plan section 5.

    C3b-1’s credential-scope results and C3b-2’s restore behavior remain dependencies. In particular, release-key listing ability neither proves nor disproves secret-write authority. The required negative capability results must exist before building against that boundary.

    The revised plan must also incorporate the workflow relocation and emergency procedure. Definition readiness cannot be reduced to the two UI/split decisions while those dependencies remain outstanding.

What this means: the design preserves useful boundaries—separate labels storage, journal-first revocation, generation mismatch refusal, and protected deployment—but does not yet establish its concurrency and recovery promises. Address findings 1–9 and resolve the identified refinement and scope gaps before marking the replacement cards Defined.

Ready to be marked Defined once the mockup is approved and the split is decided: **no**.  
**fix-now count: 9**