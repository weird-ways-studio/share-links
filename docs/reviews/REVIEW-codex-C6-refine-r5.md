Both round-4 fix-now findings are resolved at refinement level. No new fix-now findings arise from the supplied diff or the recorded split.

| Round-4 finding | Verdict | Reason |
|---|---|---|
| Interrupted republish has the wrong preimage | Resolved | Item 4.2 explicitly gives authorized republish an `absent` preimage while preserving trusted committed state. Ordinary transactions still refuse unexpected absence. The required pre-PUT interruption and cached-negative fixtures are specified; reconciliation retains ledger accounting. |
| Unreadability suppresses an observable mismatch | Resolved | Item 10 explicitly evaluates readable components first. Unknown pointers, differing file maps and readable byte mismatches remain immediately urgent despite unreadable components. Both counterexample fixtures are specified. |

The split preserves all numbered scope: C6a owns items 1–2, C6 owns 3–8, and C6b owns 9–11, with dependencies through C7. Separating republish and comparison work does not remove their required integration evidence from item 4; that evidence remains necessary to substantiate the completed publisher’s claims.

No additional later, drift or refinement-gap findings within this narrowed scope.

**What it means:** The two round-4 contract gaps no longer block refinement alignment. This reviews the supplied wording and split; it does not verify implementation, test results, Brain records or launch authority. Existing Start and merge gates remain applicable.

Aligned: yes