<!-- Reviewer: Claude Fable (Anthropic), a fresh agent with none of the builder's context, given only the round-3 bundle
(REVIEW-codex-C6b-build-r3-bundle.md) and a read-only checkout of build/c6b at e62bf06. Under Ben's one-action exception
(rules.7.7), chat 2026-11-29: "Just use anthropic models for the review. Different level models with separate context."
Rule set aside for tonight's pending reviews until each aligns: instruction.cross-model-review-security-architecture v2,
"A same-family review never counts as the other-family review." Rounds 1-2 were Codex (OpenAI); round 3 was not run by
Codex because its usage limit was reached. Recorded on Brain task 81a0ff6b (exception_2026_11_29_review). -->
# Build review: card C6b, round 3 (recheck at build/c6b e62bf06)

**Verdict: 0 fix-now findings.** Both round-2 fix-now findings are resolved, and the round-3 diff introduces no new fix-now.

The reviewer read the code at the commit, not only the bundle, and left the checkout unchanged.

## Round-2 findings

1. Pointer mismatch precedence: resolved (unchanged since round 2). `scripts/check/served.mjs:24-27` rejects an unknown or out-of-window pointer before the selection or the file list is read.
2. Resumable recovery upload: resolved (unchanged). `writer.mjs:203-221` keeps the recovery's seq and preimage in the saved record and resumes from it.
3. Recovery warning lost after a crash (was fix-now): resolved.
   - `finish` no longer sets `reported`, so the record keeps `recovery.reported: false` after the commit.
   - `locked` (`writer.mjs:131-145`) re-reads the record after every command and adds `urgent: true` and the URGENT text while that holds.
   - Only `acknowledge` (`writer.mjs:161-165`) sets `reported: true`, and the CLI calls it after the `console.log` (`publish.mjs:49-50`).
   - A crash before the acknowledgement, a refused command, or a failed acknowledgement (lock held, save error) leaves the warning outstanding, and the next command reports it again.
   - Mutation check: marking `reported` when the warning is attached, rather than on acknowledgement, fails the r1 recovery fixture (1 fail).
4. Malformed-pointer seq: resolved (unchanged). `wellFormed` at `writer.mjs:31-32`.
5. Every frozen snapshot checked before dedup: resolved (unchanged). `writer.mjs:92-94`.
6. Retention failure replacing the warning (new fix-now in round 2): resolved. `finish` sets only the retention reason, and `locked` then prefixes the URGENT text to whatever reason exists. Mutation check: letting the existing reason win fails the new r2 fixture (1 fail).

## Round-3 diff: new findings (none fix-now)

- **later.** The CLI's acknowledge line has no test.
  - Deleting `publish.mjs:50` leaves every test passing (47 pass, 0 fail). That direction only over-reports, which is safe.
  - The dangerous mutation, acknowledging before the print, is equally unguarded: the at-least-once ordering lives in that one untested line.
  - A CLI fixture should cover urgent exit 4, the record acknowledged only after the output, and a second run exiting 0.
- **later.** An urgent warning on a non-completed result is acknowledged but exits 3, not 4.
  - `locked` attaches the warning to any returned result, including `upload-uncertain` and `pointer-uncertain`. The CLI then prints it, acknowledges it and exits 3.
  - This is reachable only when an earlier delivery was missed (a crash before the acknowledgement) and the next command ends uncertain.
  - The "URGENT:" text is still printed, but a caller that keys only on exit 4 would miss it.
  - Fix: acknowledge only on exit 4, or give this case its own exit code.
- **later.** "Delivered" means "console.log returned". Node's console swallows stream errors, so with stdout closed (EPIPE) the CLI acknowledges a warning nobody received. This is not reachable in the planned use, where a coordinator reads the output; it is a note for C7, which wires the publisher to a real caller.
- **Checked consequential effects, no finding:**
  - A thrown `Refused` skips the warning but leaves it outstanding.
  - A recovery that has not committed (`committed === null`) shows no urgent warning yet; it reports on completion through any path, including reconcile and publish.
  - `acknowledge` goes through `locked` and does not re-flag itself.
  - The record schema still validates.
  - The extra `load` in `locked` swallows a damaged record without masking the command's own result.
- **Not drift.** The diff is 18 lines in the writer and 1 in the CLI.

## Gate route, looked at again (`src/serve.mjs`, unchanged since round 1): no finding

- **Authorization:** `GET /a/<app>/manifest` is reached only through `gate.handle`, like every other `/a/<app>/...` path. Tests show 403 with no cookie and with a wrong cookie.
- **Headers and opens:** the response leaves through `secure()` with the full header set, including no-store and nosniff, and records no open even with `sec-fetch-dest: document`.
- **Selection:** the route shares `select(app)` with the entry and reads the pointer once.
- **Disclosure:** only the pointer and the selected manifest's digests, which a link holder can already fetch. Nothing is added for an unauthenticated caller.
- **Collisions:** release files live under `v/<version>/`, so nothing collides with the route name.
- **Errors:** a KV error gives the incomplete page.

## Evidence and Outcome

- `SKIP_BROWSER=1` run of publish-recovery, served and hello: 21 pass, 1 skipped (the browser test), 0 fail.
- Full `npm test` with the browser test: 321 pass, 0 fail, 0 skipped. The builder stated 320 in one place; the one-test difference is unexplained and not material.
- Two of the builder's three mutation claims reproduced: the retention one, and premature reporting in a variant. The reviewer did not run the third (a no-op `acknowledge`); it ran the CLI-line deletion above instead.

The evidence shows the Outcome is met as far as fixtures can show it:
- Item 9: both recovery modes; the hostile, malformed and exhausted pointers; the republish reconcile fixtures; and an urgent report that stays durable until acknowledged.
- Item 10: the route, and the judgement over every accepted state and every failure.
- Item 11: the hello app, with its browser test.

Still pending, as the card says: the drill timing (C3b-2), the live checker wiring (C7), and the independent /verify.

**What it means:** a recovery's "history unverified" warning can no longer disappear in a crash or behind a retention error; it repeats until the CLI has printed it. The three "later" items are about how a future caller consumes that warning. They belong with C7's wiring and do not hold this merge.

Ready to merge: yes
