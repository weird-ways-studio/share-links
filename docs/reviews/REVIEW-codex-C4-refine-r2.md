<!-- Codex refinement recheck r2 of card C4 (8c381156), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: r1 review text, docs/reviews/C4-refine-design.md v2 at 37a34e0, v2 mockup text, and the r1 bundle's plan, decision, code and workflow excerpts). fix-now: 7 (r1: 9). -->

**No—v2 resolves several r1 findings, but seven fix-now findings remain, chiefly around restore concurrency and the acceptance contract.**

This reviews the supplied design and source excerpts. The schedules below are design counterexamples, not observed incidents. Local file access was unavailable; I did not execute tests, inspect the complete historical diff, or write a review file.

The disposition of all 13 r1 findings is:

| r1 | Disposition in v2 |
|---|---|
| 1 Enrollment atomicity | **Partly resolved.** Dependent SQL writes address the main concern, but the enrollment success criterion is wrong for a batch with two guards. See finding 1. |
| 2 Recovery versus in-flight assertions | **Resolved at design level.** Membership and credential-set revision are checked inside the authorization batch; pre-recovery authorization is explicitly preserved. |
| 3 Mint versus cleanup | **Resolved at design level.** Conditional `shown`/`void` transitions, a transactionally dependent cancellation entry, and the cancellation tombstone exclude the original schedule. Lost acknowledgement is correctly distinguished from delivery. |
| 4 Journal ordering and durable targets | **Partly resolved.** `pause_seq` addresses reversed completion; hash/app targets avoid reused integer IDs. The absent-target tombstone has a foreign-key problem. See finding 4. |
| 5 Durable restore protocol | **Partly resolved.** External flow records and explicit phases help, but reopening still races new mutations and older registry writes. See findings 2–3. |
| 6 Renewal after restore | **Mechanism resolved; evidence incomplete.** Extend-only expiry removes the shortening counterexample. Required renewal tests remain unspecified. See finding 7. |
| 7 Face ID, action display and recovery claims | **Resolved at design level**, including the specified pre-approval copy corrections. UV does not identify the verification method; the dishonest-script and synced-credential limitations are now explicit. [WebAuthn specification](https://www.w3.org/TR/webauthn-3/) |
| 8 Emergency cutoff | **Partly resolved.** Address discovery, measured cutoff and confirmed pause are appropriate. The deployment hold misses already-running work. See finding 5. |
| 9 Outcome evidence | **Partly resolved.** Production routes, real verification, logs and browser separation are improvements. The refusal matrix and fixture/integration contracts still need changes. See findings 6–7. |
| 10 Dependency/deployment transition | **Resolved as a refinement contract.** C7 explicitly owns pins, lockfile review, bundling/config changes and the deployment interruption; the transfer requires Ben’s plan approval. Actual compatibility remains build evidence. |
| 11 Size and scope drift | **Resolved as a proposed re-cut.** All five upper estimates are below 200; restore stays in C4. Individual refinement and review remain prerequisites. Final integration ownership needs clarification under finding 7. |
| 12 Add another passkey | **Resolved.** There is a reachable menu entry and a stated acceptance case. |
| 13 Additional prerequisites | **Resolved as an enumeration.** Sections 4 and 9 retain the provider results and plan changes. This review does not establish that those prerequisites have passed. |

1. **Fix-now — The first claim’s `meta.changes` cannot establish enrollment success.**  
   **References:** §3.1 claim pattern and enrollment completion; outcome 2.

   Two valid challenges can exist for one request. Completion A consumes the request and stores its credential. Completion B can subsequently claim its own unused challenge, but fail to claim the already-used request. Its credential insert correctly does nothing—yet its **first statement changed one row**.

   Thus “read `meta.changes` of the first statement” cannot distinguish successful enrollment from this losing completion. It also disproves the blanket statement that losing a claim makes the *whole* batch a no-op: the earlier challenge update can still commit.

   Define success from the complete guard chain and successful terminal effect. Explicitly make claims single-use and condition every recovery deletion, revision change and challenge invalidation on both enrollment claims. The two-response test must assert **one successful response**, not merely one stored credential.

   D1 returns results per statement; transaction rollback does not turn a zero-row conditional statement into an error. [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch), [return objects](https://developers.cloudflare.com/d1/worker-api/return-object/)

2. **Fix-now — Reopen still has a journal-boundary race.**  
   **References:** §3.1 restore steps 4–5; outcome 6.

   The following schedule remains allowed:

   1. Reopen’s LABELS batch checks the reconciled sequence and claims the flow.
   2. A cancel or pause commits a new journal entry; both remain allowed during maintenance.
   3. Its registry application stalls.
   4. Reopen clears REGISTRY’s `closed` flag.

   The gate can now serve before the newly accepted narrowing operation reaches the registry. Checking the sequence inside the earlier LABELS transaction does not protect the later write to a different database.

   Specify an enforceable reopening boundary: which mutations may commit after the claim, how their registry effects are ordered against reopening, and what happens after an uncertain commit. The boundary must exclude this schedule, rather than rely on another load noticing pending work.

   Add explicit interleavings immediately **after the reopen claim and before the registry write**.

3. **Fix-now — Flow/phase checks do not fence delayed registry effects from an older flow.**  
   **References:** §3.1 restore protocol, especially reopen’s SQL and retry rule.

   A concrete schedule follows from the promised crash recovery:

   1. Two recovery handlers resume F1’s registry reopen.
   2. One succeeds and F1 becomes open.
   3. F2 closes the registry, before deploying its next generation.
   4. The other F1 handler’s delayed SQL executes:

      `UPDATE state SET generation = F1_target, closed = 0 WHERE ... closed = 1`

   It matches F2’s closure and reopens the gate at the currently deployed generation. A prior LABELS phase check cannot stop SQL already dispatched or delayed afterward.

   Registry effects need a durable operation/flow fence checked **by the registry write itself**, including retrying reopen and reconcile’s re-close. Define single-active-flow rules, phase transitions, completion after lost acknowledgements, and generation allocation across interrupted flows.

   The dashboard’s generation is also deployment-order evidence, conditional on the stated no-rollback assumption—not an independent observation of the active gate. Preserve a specific fail-closed recovery path for “new gate, old dashboard,” and test it alongside delayed old handlers.

   Time Travel cancels in-flight queries; its documentation does not establish cancellation of subsequent work by the Worker handler. [Time Travel behavior](https://developers.cloudflare.com/d1/reference/time-travel/#restore-a-database)

4. **Fix-now — The cancellation tombstone fails when restore removes the app’s parent row.**  
   **References:** §3.1 cancel upsert and reconcile; supplied `schema/registry.sql`.

   `links.app` references `apps(app)`. Consider restoring REGISTRY to before an app was registered, while LABELS retains a cancellation for one of its links. The cancellation upsert attempts to insert a link referencing a nonexistent app and fails its foreign-key constraint.

   This leaves a legitimate restore unable to finish reconciliation. The same problem affects the promise that an absent target always receives a tombstone.

   Define how durable cancellation survives absence of **both** the link and its app, without accidentally registering or enabling an app. Add that restore case with foreign-key enforcement enabled. D1 enforces these constraints by default. [D1 foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/)

5. **Fix-now — “Approve no deploy run” does not stop an already-approved deployment.**  
   **References:** §3.4 emergency stop.

   An approved job can stall before deploying the gate. Ben disables its addresses and approves nothing further; the existing job then deploys with `workers_dev: true`, restoring access.

   The emergency procedure must account for already-running or already-authorized gate-changing work, establish that it has stopped or finished, and verify cutoff afterward. Keep that hold until journaled pause is confirmed and addresses are deliberately restored.

   The proposed all-address drill and measured cutoff resolve the other parts of r1 #8. They should also exercise this deployment race. Wrangler can re-enable a dashboard-disabled `workers.dev` route on deployment. [Cloudflare routing documentation](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev)

6. **Fix-now — Stage C’s enrollment refusal requirements contradict the recovery ceremony.**  
   **References:** outcome 7 versus outcome 2 and plan §2.4.

   Outcome 7 includes enrollment start and completion among routes that must refuse “with Access but no assertion.”

   Enrollment deliberately requires **no existing passkey assertion**: otherwise first enrollment and lost-passkey recovery cannot work. Completion needs a valid registration response, following code-authorized challenge issuance; that response is not an assertion.

   Write a route-specific matrix:

   1. Owner actions require Access and a fresh valid assertion.
   2. Enrollment start permits an eligible Access session without an assertion.
   3. Registration-challenge issuance requires the matching code-authorized request.
   4. Completion requires the valid registration ceremony and winning request/challenge guards.

   Include positive cases, so a handler that refuses everything cannot pass Stage C.

7. **Fix-now — The revised evidence still needs a faithful transaction model and a final integration owner.**  
   **References:** section 2 harness; outcomes 3, 7–10; §3.5 split.

   Three changes are needed:

   1. **Specify real batch boundaries.** The harness currently permits faults “after any chosen statement commits.” Inside a D1 batch, statement failure rolls back the batch. Model statement execution failures with rollback, lost acknowledgement after the **whole transaction** commits, and independent handlers interleaving between transactions—not externally visible partial batch commits. Match foreign-key enforcement and per-statement change results too. [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)
   2. **Assign final integration evidence.** C4a proves outcome 3 on a stub; later cards add the actual actions and pages. Explicitly assign full action-binding, replay, recovery-interleaving and leakage checks over the completed router/pages to a final card. Fragmenting outcome 7’s rows does not establish that every final handler obeys outcome 3.
   3. **Specify renewal acceptance cases if retained.** Include renewal before expiry, after expiry with a held cookie and original token, refusal of shortening, reversed completion of different extensions, and restore losing an extension. The SQL is promising; the current evidence list does not establish M4.

   These are acceptance-contract corrections now; execution properly belongs to the builds.

8. **Refinement gap — Identify the authorization commit and retry disposition for every action.**  
   **References:** §3.1 owner-action authorization commit; outcome 3.

   The first durable action write is described as “a journal entry, or a mint row,” but renewal is explicitly unjournaled and restore actions mutate flow records. Outcome 3 also says pre-recovery accepted actions are shown in the journal, although not all actions have journal entries.

   Give each action its durable authorization/intent record, success criterion and interrupted-operation disposition. A consumed challenge could serve where sufficient; this does **not** require replaying renewals during restore. State the distinction explicitly.

9. **Refinement gap — Scope the leakage and shown-once assertions to the intended interfaces.**  
   **References:** outcomes 4 and 9; supplied `gate-auth.mjs`.

   Literally, “the token is in exactly one response” and never appears in a response header cannot hold across the whole system: the supplied gate intentionally places it in `Set-Cookie`, and the share link intentionally contains it in a query string.

   Specify the permitted exposures: the designated dashboard mint response and displayed share link, the friend’s initial link request, and the gate’s required cookie handling. Separately prohibit unintended dashboard URLs, redirects, logs, headers and unrelated responses. Define which authenticated dashboard responses may contain private labels.

   Keep the Back/Forward, reload and BFCache checks; include a delayed mint response arriving after navigation so clearing on `pagehide` cannot later be undone by a callback.

10. **Refinement gap — The UI contract is conditional, and both decision branches need a complete disposition.**  
    **References:** §§6, 8–9; v2 mockup.

    Handing the Renew conflict to Ben is correct. Keeping the route while withholding its button is acceptable while work is blocked; it does not satisfy the existing renewal outcome.

    If Renew stays, update and approve its reachable UI, resulting-expiry confirmation and acceptance cases. If it is dropped, explicitly update the affected outcome, M4 and plan text. Do not leave those promising renewal after removing the capability.

    The design’s frozen-action confirmation, corrected lost-phone copy and phase-aware restore screen override incomplete mockup text appropriately, provided those changes are incorporated **before** approval. The five-card split introduces no remaining scope drift by itself.

What it means: credential-recovery fencing, ordinary pause ordering, mint cleanup and extend-only renewal are substantially clearer. The restore protocol still permits unsafe reopening schedules, and several acceptance statements could either reject legitimate enrollment or validate only part of the eventual dashboard. Those issues remain beyond mockup approval and section 9’s existing prerequisites.

Ready to be marked Defined once the mockup is approved and the pending Ben decisions and prerequisites of section 9 are met: **no**.  
**fix-now count: 7**