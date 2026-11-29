Four R1 findings are resolved; the recovery-warning finding remains **fix-now**.

1. **Resolved — pointer mismatch precedence.** `judgeServed` now rejects unknown or expired pointers before checking selection and file-list readability. The added fixtures cover the reported case.

2. **Resolved — resumable recovery upload.** The saved recovery preparation retains the sequence and preimage, and `recover` accepts that incomplete record. The fixture covers upload uncertainty followed by resumption.

3. **Still open — recovery warning can be lost after a crash (fix-now).** `finish` saves `recovery.reported = true` before the caller delivers the result. A crash between that save and printing leaves subsequent reconciliation silent—the new test explicitly expects silence once marked reported. Persisting the history helps, but marking it reported before delivery does not satisfy the stated “always reported urgently” requirement. Preserve an outstanding warning until delivery is acknowledged, or provide a durable urgent notification.

4. **Resolved — malformed-pointer sequence.** `wellFormed` checks the complete three-field shape before using its sequence. The fixtures cover numeric-only, exhausted-but-malformed, and extra-field pointers.

5. **Resolved — every frozen snapshot checked.** `upload` verifies every snapshot’s files before digest deduplication. The shared-blob corruption fixture covers the skipped-copy case.

**New fix-now finding:** In `writer.mjs:finish`, a `prune` failure replaces `done.reason`, erasing the required recovery timestamp and unverified-history warning while the saved record already says it was reported. Append the retention error while preserving the recovery warning, and add a recovery-completion fixture with failing retention.

The supplied output shows **19 tests passed, 0 failed**. Shell startup failed with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`, so I could not inspect files or rerun checks. D contains no gate implementation changes; the authorization and shared-selection test results support those behaviors, but do not establish an independent gate review. Independent `/verify` remains pending.

**What it means:** Recovery now resumes and validates its inputs more reliably, but its mandatory history warning can still disappear. The evidence does not establish the full Outcome.

Ready to merge: no