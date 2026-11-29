<!-- Codex build review r4 (narrowed recheck of r3 + all changes since; fourth and last round under instruction.review-rounds-until-aligned) of card C3b-1 Step A, 2026-11-28. Same invocation. Reviewed share-links 1671495, studio-os f25edaa (full suite 1254 passed). Stop rule reached: 5 fix-now open; submission paused for Ben. -->

**Step A is not ready: 5 fix-now findings remain.** Recovery improved, but the new persistence wrapper introduces a safety regression, and evidence and output containment still have reachable gaps.

Review basis: all supplied r4 changes, full supplied implementations, builder responses and reported results. Independent execution failed before commands ran: `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. I did not independently verify heads or rerun tests. No live writes were performed.

1. **Fix-now — The save wrapper defeats the required prior-state persistence check.**  
   Location: `responders.mjs`, `evidence()`, both stage factories and their `rec()` helpers.

   Both factories now pass the swallowing `ev.save` into `withRecovery()`. When `${id}.prior` cannot be written, that wrapper marks the row but returns normally. Consequently, `withRecovery()` never sets its own `evidenceLost` flag and proceeds with the mutation despite having no saved recovery capture.

   Marking the returned result unproven happens **after** the mutation. It cannot replace the prerequisite, especially for operations whose restoration requires Ben.

   Preserve a fallible, required prior-state save while keeping post-mutation evidence saves recovery-safe. Add a stage-factory regression where `.prior` fails and assert that **no mutation request is sent**. The existing direct `withRecovery()` test does not exercise this composition.

2. **Fix-now — Uncertain approvals still treat a possibly stale observation as reconciliation.**  
   Location: `responders.mjs`, `approve()`.

   Comparing environment identities fixes the same-count/different-environment counterexample. It does not establish that an approval failed to land: after an uncertain POST, the first GET can still return the same pending environments before the committed approval becomes visible. This branch returns without `stop` or `reconciled: false`, allowing subsequent rows to run.

   The observation also remains untied to `run_attempt`. Require evidence sufficient to reconcile the expected attempt, or conservatively stop on the uncertain approval. Add delayed-visibility and wrong-attempt fixtures.

   X2a’s new-attempt polling and same-attempt cancellation confirmation address their supplied r3 counterexamples.

3. **Fix-now — B1/B2 can still upload inert code over a deployment already visible in their recovery capture.**  
   Location: `responders.mjs`, B1/B2’s content read and `gateState()`.

   Settings now correctly come from `prior`, and deployment changes are included in reconciliation. However, the content used to establish “exactly inert” is fetched **before** that capture.

   Counterexample: content reads inert version V1; another deployment installs non-inert V2 with empty bindings; `gateState()` captures V2’s versions, settings and deployments; `attempt(prior)` accepts the old content observation and uploads inert code over V2. The later stop detects the change after the overwrite.

   Tie the inspected content to the deployment/version accepted by the recovery capture, and decline inconsistent observations. Test this interleaving; the current fixture changes deployment only during the PUT.

4. **Fix-now — Required evidence can still disappear while a row reports held.**  
   Location: `responders.mjs`, `invResponder()`, `journaled()` and `logHas()`.

   Two concrete gaps remain:

   1. INV calls `journaled(f, journal)` without a loss callback. Journal failures are swallowed, and INV can return `gate: held` without `evidenceLost`. The driver also swallows its row-marker failure.
   2. A4/A5 search the complete downloaded log, but the journal retains only its first 65,536 characters. A required matching line beyond that prefix can make the row held without retaining the evidence that established it. No matched excerpt or offset is saved.

   Propagate INV persistence failures into its verdict. Retain the evidence used for log judgments, with explicit truncation metadata where applicable. Add INV journal-failure and match-beyond-prefix fixtures.

   B3/B4 target identities, journal coverage for the Cloudflare list and direct downloads, and ordinary responder save-failure marking are addressed.

5. **Fix-now — Reused hard-linked files still bypass the repository boundary.**  
   Location: `m7-run.mjs`, `put()`.

   The supplied symlink case is fixed. A reused output file hard-linked to an existing checkout file is nevertheless a regular file and passes `lstat().isFile()`. `O_NOFOLLOW` rejects symbolic links; it does not reject this shared-inode case. Opening with `O_TRUNC` can therefore erase the checkout file before raw evidence is written into it. [Node filesystem flags](https://nodejs.org/api/fs.html#file-system-constants)

   Use fresh exclusive files, or validate the opened descriptor—including link count—before truncation or writing. Add a same-filesystem hard-link fixture and verify that the checkout target’s bytes and permissions remain unchanged.

The r3 disposition is:

| r3 finding | r4 result |
|---|---|
| 1 — Saves interrupt cleanup | Cleanup saves now continue; required prior saves regressed: finding 1. |
| 2 — Workflow uncertainty | X2a counterexamples addressed; approval reconciliation remains finding 2. |
| 3 — Grace/CLI termination | Explicit forced exit removed; subprocess timeouts added; recovery handoff exercised through `drive()`. Actual CLI behavior remains untested by the supplied fixture. |
| 4 — B1/B2 preservation | Captured settings and deployment tracking addressed; stale content remains finding 3. |
| 5 — Evidence completeness | Improved; finding 4 remains, alongside finding 1’s prerequisite regression. |
| 6 — Reused output boundary | Symlink case addressed; hard-link consequence remains finding 5. |
| 7 — Forged snooze suppresses alert | Supplied field-level and record-level suppression cases addressed. |

**Refinement gaps remain.** B5/B6 still do not perform their specified permission experiments. State-loss orphan identification and resolution remain undelivered under the changed acceptance. The new policy of replacing even an authenticated Ben snooze—and requiring timer disablement instead—also needs an explicit acceptance decision; closing the forged-snooze hole does not settle that behavior.

**Drift remains.** The card-specific stop-and-re-split condition still lacks an accepted re-cut or Ben’s identified exception. Recording it for the coordinator does not resolve it.

**Later:** no additional later-only findings identified.

**What it means:** The reported results support that fake-based suites passed at the stated heads. They do **not** establish Step A’s complete recovery and retained-evidence outcome. The fourth-round limit is reached: the affected submission stays paused, with unresolved findings returned to the coordinator for Ben’s decision. This review authorizes no live execution, Visit 3, Stage B approval, merge or timer activation.

fix-now count: 5