<!-- Build review r5 (narrowed) of card C3b-1 Step A, 2026-11-29. Reviewer: a fresh Anthropic agent on model "fable" (the builder is Claude Opus 5.5; fable did not build this code), given only docs/reviews/REVIEW-codex-C3b1-build-r5-bundle.md and a read-only detached checkout at 735595f, none of the builder's context. Same-family review under Ben's one-action exception (rules.7.7), chat 2026-11-29, his words as relayed by the coordinator: "Just use anthropic models for the review. Different level models with separate context." The exception sets aside instruction.cross-model-review-security-architecture ("A same-family review never counts as the other-family review") and its rounds rule for tonight's pending reviews (C3b-1 r5, C6b, C4e, C5, C7, studio-os PR #95), ending when each aligns. Rounds r1-r4 were Codex (gpt) reviews. -->

# Review r5 (narrowed): card C3b-1 Step A, share-links 013c2e5..a437b6d

**Verdict: all five r4 fix-now findings are resolved in the changed code, each with a test that shows it; no new fix-now finding on the changed lines.**

How I checked: read the bundle in full and the four source files at the commit, then ran `node --test test/m7.test.mjs test/responders.test.mjs`.
- In the read-only checkout: 34 pass, 2 fail (tests 31 and 36). Both fail with `EACCES` because they create files inside or beside the checkout, which is read-only here. That is the review setup, not the code.
- In a writable copy under the scratchpad: **36 pass, 0 fail**, including the three new r4 tests (34, 35, 36).
- One extra probe of my own (fake fetch, no network): Stage B's B8 with a failing `.prior` save returned `notRun: 'the prior state could not be saved'` and sent only the one settings GET, no PATCH.

## The five r4 findings

| # | r4 finding | Status | Reason |
|---|---|---|---|
| 1 | Save wrapper defeats the required prior-state save | **Resolved** | Both factories' `rec()` route `<id>.prior` to the raw, fallible `save0` (`responders.mjs` lines 110, 323). `withRecovery` then sets `evidenceLost` and returns not run before `absent()` or `attempt()` (`m7.mjs` 135-136). Test 34 shows no PUT for a ruleset row and no POST for B9. Stage B's `rec()` path is not in the committed test (see finding 1); my probe confirmed it. |
| 2 | Uncertain approval reconciled from a possibly stale read | **Resolved** | The reconciliation read is deleted. Any non-2xx, non-refusal answer returns `not-held, reconciled: false, stop: true` (line 278). With no read-based reconciliation, the delayed-visibility and wrong-attempt cases cannot arise. Test 24 asserts a 500 now gives `['not-held', true]`. |
| 3 | B1/B2 could upload inert code over a deployment visible in the capture | **Resolved** | Content is read only inside `gateState()`, between two deployment reads; if they differ, nothing is captured (lines 332-337). The attempt compares `prior.content` (sha256) with the local inert module and builds metadata from `prior.settings` only. Test 28 shows a deployment change between the two reads gives not run and no PUT. A window remains between the second deployment read and the PUT; it cannot be closed without a conditional write, and the after-capture detects it and stops. |
| 4 | Required evidence can disappear while a row reports held | **Resolved** | INV passes a loss callback to `journaled` and returns `evidenceLost` (lines 399-400, 433); the runner turns a held row with `evidenceLost` into unproven (`m7.mjs` 100). `logHas` saves `<row>.log-match` with log length, the 65,536 journal prefix size, and each match's offset and excerpt, through the row-marking save (lines 129-131). Test 35 shows both, with a match at offset 70,000. |
| 5 | Reused hard-linked file bypasses the repository boundary | **Resolved** | `put()` opens without `O_TRUNC`, then requires a regular file with `nlink === 1` on the descriptor before `fchmod`, `ftruncate` or write (`m7-run.mjs` 33-44). Test 36 shows exit code 5 and the checkout file's bytes and 0644 mode unchanged; it passed in the writable copy. |

## New findings

1. **later** — Stage B's `rec()` change has no committed regression test. Test 34's Stage B half uses B9, which calls `save0` directly and never goes through `rec()`. The line is identical to Stage A's and my probe showed it works, so the risk is only a future regression in B1/B2/B8 going unnoticed. Add a B8 or B1 case with a failing `.prior` save.

2. **later** — `logHas` names its evidence file from a shared `current` variable (lines 131, 137-143) instead of taking the row id as an argument. If A4 hangs past the runner's timeout (10 minutes in the driver) and finishes late while A5 runs, A4's match data is saved as `A5.log-match`. It needs a 10-minute hang, and the journal still holds the true calls, so no verdict is wrongly held. Passing the id into `logHas` removes it.

3. **later** — A row-marker journal write that fails is still swallowed in the driver (`m7-run.mjs` line 64). For a row that makes no journaled call (A6 runs the gate in bash), nothing marks it lost. Only the row delimiter is lost and A6's own evidence goes through `save`, so it is not harmful here. This is the last unaddressed part of r4 #4's sentence about the driver.

4. **refinement gap (unverified, fails closed)** — B1/B2 hash the whole body of `GET .../content/v2` and compare it with the hash of `src/inert.mjs`. The tests fake that endpoint as raw module text. If the live endpoint returns a multipart body for a module Worker, as I believe it does but could not check without the network, the hashes never match. B1/B2 would then always be "not run" and Stage B could never be all held. The comparison existed before r5 (only the hashing is new) and it fails safe, so it is not a risk. Confirm it with one live read before Step B.

5. **later** — The comment "Every row writes." at `m7.mjs` line 47 is now stale: B5/B6 are excluded. Cosmetic.

I looked at the B5/B6 exclusion only for direct effects, since the move to C7 is settled by Ben. Excluded rows are skipped before any authority or responder check, are not counted, and the roster and responder tests were updated to match. No finding.

## What it means

The five holes r4 found are closed, and each fix is the conservative kind: when a recovery capture cannot be saved, when an approval answer is unclear, when the gate's deployment moves during the read, or when an evidence file is linked elsewhere, the code now declines or stops and no longer proceeds. The cost is that an unclear approval answer now always stops the run, even when nothing landed, which matches what Ben accepted. For this scope the evidence shows the outcome is met. What is still not shown is anything live: every test uses fakes, so finding 4 (the real shape of Cloudflare's content answer) should be checked with one read before Stage B is run for real, or B1/B2 may simply never run. Findings 1, 2, 3 and 5 are small backlog items.

fix-now count: 0
