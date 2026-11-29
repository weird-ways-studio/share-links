<!-- Reviewer: Codex (other model family), codex exec -s read-only, given only docs/reviews/C5b-build-r2-bundle.md. 2026-11-29. Narrowed recheck. Verbatim output below. Open fix-now: 0; aligned. Codex could not run commands in its sandbox; tests and mutants stay builder evidence until the independent /verify. -->
C5b r2 clears both r1 fix-now findings. No new findings in the supplied changes or their consequential effects.

1. **Resolved — registry-write deadline.** The registry now checks the deadline within the `INSERT` statement. A write executed after expiry inserts nothing; the subsequent presence check prevents marking an absent app applied. The delayed-write test covers that case and its later transition to `void`.

2. **Resolved — restored-away confirmation.** The confirmation now checks whether the app is in the loaded list, including entries marked `gone`. The added WebKit flow explicitly checks “Rename zed to Zed two.”

The added registry read preserves retries when an earlier insert succeeded but its acknowledgement was lost. Registration failures remain isolated from the cancellation and pause processing below. The FakeD1 change supports delaying execution before the write.

**Verification limit:** Independent file inspection and test execution were unavailable: the shell failed before execution, and the alternate file tool required unavailable approval. The **311 passing tests** and **13/13 killed mutants** remain builder evidence. No files changed.

**What it means:** The supplied diff resolves the two outcome-4 defects identified in r1. This verdict covers only the narrowed r2 scope and does not independently re-establish every C5b outcome.

Ready to merge (after Ben's merge ask): yes  
Open fix-now count: 0