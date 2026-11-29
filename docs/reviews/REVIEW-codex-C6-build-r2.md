Four **fix-now** findings remain open. The supplied evidence does not yet establish readiness to merge.

1. **R1-1 — Resolved.** `reconcile <app>` provides recovery without release inputs, and CLI publish reconciles before freezing. The supplied test removes the frozen store before recovery.

2. **R1-2 — Still open, fix-now: CLI reconciliation bypasses preflight.**  
   [publish.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish.mjs) calls `w.reconcile(app)` before freezing and reaching `publish()`’s write-count check. An oversized release can therefore be refused **after a recovery PUT**, contrary to the required preflight condition. The new test invokes `w.publish()` directly and misses this CLI path.

   The invocation can also exceed 200 writes if another publisher leaves a new pending transaction between the CLI’s reconciliation and `w.publish()` acquiring its lock: two reconciliation PUTs plus 197 blobs, manifest and pointer total **201**. Enforce the budget across the entire CLI invocation.

3. **R1-3 — Still open, fix-now: serialization does not fully guarantee spacing.**  
   [ledger.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/ledger.mjs) records `last[key]` before persisting the ledger and executing `send()`. If that interval stalls for over a second, the first request can dispatch late, finish quickly, and the next publisher can dispatch immediately because the recorded timestamp is already old.

   Holding the lock prevents overlap, but the test delays **after** recording the request’s start. Add a delay between timestamp recording and actual PUT dispatch, and enforce spacing from the actual request lifecycle, including failed or interrupted sends.

4. **R1-4 — Still open, fix-now: malformed snapshot maps still pass validation.**  
   In [writer.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/writer.mjs), `validSnap()` accepts `files: []`: arrays satisfy `typeof === 'object'`, and an empty array passes `.every()`. Replacing a valid snapshot’s files with `[]` therefore leaves `validRecord()` accepting it. `commit` also accepts any nonempty string.

   Validate the actual frozen-snapshot schema, including map shape and commit format, and test these parseable corruptions.

5. **R1-5 — Still open, fix-now; partially repaired.**  
   Re-PUT/read-back exceptions now preserve `pointer-uncertain`, and retention failures correctly remain `completed`. However, reconciliation’s initial `await kv.get(key)` remains outside its error handler. A transport failure there escapes to `locked()` as `refused` while persisted `pending` remains and the pointer outcome is unknown. Cover this failure point and preserve the uncertainty result.

6. **R1-6 — Resolved.** Read-back now sleeps the remaining deadline interval and performs the final read. The supplied delayed-visibility test covers the original early-stop failure.

7. **Refinement gap — Resolved in the supplied scope clarification.** Republish crash recovery belongs to C6b; C6’s absent-preimage evidence covers first publish. I could not independently verify the reported C6b note.

I could not independently rerun tests: shell startup failed, and alternate file access required unavailable approval. The supplied focused passes and mutation results support their covered paths; no updated `/verify` result was supplied.

What it means: app-only recovery and deadline handling are improved, but invocation-wide budgeting, actual dispatch spacing, record validation and one reconciliation error path still need correction.

Ready to merge: no