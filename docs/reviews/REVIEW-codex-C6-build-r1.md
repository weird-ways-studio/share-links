The evidence does **not** show C6’s Outcome is met. I found six **fix-now** issues in the supplied diff.

1. **Recovery cannot run with only the app, and freezing precedes reconciliation.**  
   In [publish.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish.mjs), `publish` requires a version and calls `freeze()` before entering the writer’s lock. `rollback <app>` reconciles and then immediately attempts a rollback; `init <app>` refuses an existing record. There is no recovery-only command satisfying item 4’s app-only restart requirement. A source/tag/eligibility failure can also prevent reconciliation of an already prepared transaction. Add an app-only recovery path and test it without the original release inputs.

2. **Reconciliation can exceed the 200-write run cap.**  
   In [writer.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/writer.mjs), `withRecord()` can re-PUT a pending pointer and then continue into `publish()`. The cap counts only the new release’s distinct blobs, manifest and pointer. A reconciliation write followed by 198 new blobs, a manifest and a pointer produces **201 writes**. An oversized release can likewise be refused only after reconciliation has already written. Account for every write in the invocation and enforce the card’s preflight condition.

3. **Reserved timestamps do not guarantee request spacing.**  
   In [ledger.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/ledger.mjs), the ledger records a scheduled time, releases its lock and sleeps before the caller sends the PUT. A paused publisher can resume after another publisher’s scheduled request and send within one second of it. The current sequential fake-clock test cannot expose that interleaving. Synchronize actual request dispatch for shared keys and test delayed concurrent publishers.

4. **Parseable damaged records are accepted.**  
   `load()` checks only the app and the presence of `committed` and `pending`. For example, `{"app":"hello","committed":null,"pending":null}` is accepted despite lacking required record fields. Malformed nested states also pass this check. Item 7 requires damaged records to refuse, rather than proceed until some later operation happens to fail. Validate the record and its nested transaction/snapshot shapes before using them; add parseable-corruption cases.

5. **Terminal results can contradict the persisted transaction state.**  
   A failed reconcile re-PUT or read-back escapes into `locked()` and returns `refused`, even though `pending` remains and the pointer’s outcome is uncertain. Conversely, `finish()` saves the completed record before pruning; if pruning throws inside `transaction()`, its catch returns `pointer-uncertain` although persisted `pending` is already null. Keep transaction uncertainty tied to the persisted record, and handle post-commit retention failures separately. Test these failure points.

6. **Read-back stops before its stated deadline.**  
   `readBack()` sleeps for 1, 2, 4, 8 and 16 seconds, then returns false because the next 32-second wait would exceed 60 seconds. It therefore stops after approximately **31 seconds**, rejecting a value that becomes visible at 40 seconds. Sleep for the remaining deadline interval and make the final read. The current test checks only that elapsed time is *at most* 60 seconds.

There is also one **refinement gap**: item 4 requests republish crash-recovery evidence, while the supplied scope assigns republish to C6b. The tests show first-publish recovery, not recovery with an existing committed state and an absent preimage. Clarify that evidence boundary rather than counting republish as proven here.

The supplied 19 focused and 291 full-suite passes support the covered cases. I could not independently rerun them: shell startup failed, and alternate file access required unavailable approval. `/verify` remains outstanding as the bundle explicitly states.

What it means: the upload order and ordinary transaction paths have useful coverage, but recovery, write-limit enforcement and damaged-record refusal need fixes before this writer meets the refined card.

Ready to merge: no