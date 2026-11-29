C6 remains blocked from Defined. All three round-3 findings are resolved at refinement level, but two consequential fix-now findings remain.

This reviews supplied v4, using the stipulated card version 3. No implementation or tests were independently verified.

| Round-3 finding | Verdict | Reason |
|---|---|---|
| **R1-1: first-publication reconciliation** | **Resolved** | Items 4.2–4.4 explicitly retain an absent preimage, permit its ledger-charged retry, and name both required interruption fixtures. |
| **R2 new 2: fallback during publishing** | **Resolved** | The exact pending pointer may select its trusted previous snapshot within 30 minutes. The evidence covers that transition and expiry. Measures now explicitly identifies the routine unreadable exception. |
| **R3 new: rollback loses prior snapshot** | **Resolved** | `prior` retains the complete old state atomically with completion, including after reconciliation. The rollback fixture covers stale B, altered bytes and expiry. |

1. **Fix-now — interrupted republish has the wrong preimage.**  
   **Items 4.2, 4.4 and 9:** `--republish` starts with committed state A and an absent stored pointer after namespace deletion. Item 4.2 nevertheless requires the preimage to be A’s committed pointer bytes; `absent` is permitted only for first publication.

   If republish dies after prepare but before its pointer PUT, restart observes absence with a pointer preimage. Reconciliation refuses: “store reset: use the republish path.” Running `--republish` again encounters the same mandatory reconciliation before anything else, so it cannot proceed.

   Define an explicit absent preimage for this authorized reset transaction, retaining the trusted committed state. Ordinary transactions must continue refusing unexpected absence. Add fixtures for interruption before republish’s pointer PUT and successful republish followed by a cached-negative read; both must reconcile without changing the record from KV content and with ledger accounting intact.

2. **Fix-now — unreadable content can suppress an already observable mismatch.**  
   **Item 10, Measures and P9:** the exception classifies the entire observation as unreadable when **any asset** returns non-200. It does not explicitly preserve immediate failure for mismatches already established from readable components.

   Counterexample: the manifest route returns 200 with foreign `{current:X, previous:A, seq:10}` and its file map; fetching one advertised asset returns 503. The pointer mismatch is already observable, but the blanket exception permits routine handling until a later wholly readable observation. That contradicts the immediate unknown-pointer failure and P9’s detection claim.

   Require established mismatches to take precedence over unreadability elsewhere: unknown pointers, differing file maps and mismatching readable bytes remain urgent. Routine handling applies only where missing responses prevent establishing a mismatch. Test a foreign pointer plus an unreadable asset, and mismatching readable bytes plus another unreadable asset.

**What it means:** Assuming the owner approves the split, these two contract gaps still block Defined. The expanded snapshots and bounded acceptance rule otherwise address the three original findings. Round 4 ends with two open fix-now findings; the submission remains paused. C3b prerequisites remain Start gates.

Ready to mark Defined: no