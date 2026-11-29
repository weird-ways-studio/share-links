Two **fix-now** findings remain open.

1. **R1-2 — Resolved in the supplied bundle.** The CLI no longer reconciles separately before `publish()`. The single app lock and preflight allowance for one recovery PUT address the invocation-wide budget issue. The supplied test covers refusal before reconciliation writes.

2. **R1-3 — Still open, fix-now: interrupted sends can violate spacing.** Recording completion in `finally` fixes successful and throwing sends, including delayed dispatch. Process termination skips `finally`, however. For example: reserve at 0 s, dispatch at 3 s, terminate at 3.01 s; the next publisher sees the persisted 0 s timestamp and can dispatch immediately. Persist an unfinished-send marker and impose a conservative recovery delay before another same-key dispatch. Test actual process interruption after delayed dispatch.

3. **R1-4 — Still open, fix-now: schema validation still accepts incorrect types.** The added checks reject the four supplied corruptions, but regular expressions coerce values to strings. Consequently, both `commit: ["<40 hex characters>"]` and `sha256: ["<64 hex characters>"]` pass these checks. I independently confirmed both coercions. Require string types explicitly before matching, and test these parseable corruptions.

4. **R1-5 — Resolved.** The initial pending-pointer read now catches transport failures and returns `pointer-uncertain` without clearing pending state. The supplied test exercises failure and subsequent recovery.

R1-1, R1-6 and the scope clarification remain resolved within the previously reviewed scope. I found no additional fix-now finding in the supplied diff beyond the remaining spacing and validation gaps.

Independent repository inspection and test execution remain unavailable: shell startup failed, and the alternate file tool required approval unavailable in this session. The supplied evidence reports **26/26 tests passing**; no updated `/verify` result was supplied.

What it means: invocation budgeting and reconciliation error handling are repaired, but interrupted-send spacing and strict snapshot validation still prevent readiness.

Ready to merge: no