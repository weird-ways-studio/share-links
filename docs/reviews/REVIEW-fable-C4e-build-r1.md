<!-- Build review r1 of card C4e part 1 (2ebca6c2), 2026-11-29, by Anthropic Fable (a fresh agent with separate
context, given only docs/reviews/C4e-build-r1-bundle.md and read-only access to build/c4e @3e5185f), acting as the
playbook.sprint step 3 reviewer. Same-family review under Ben's one-action exception (rules.7.7) to
instruction.cross-model-review-security-architecture ("A same-family review never counts as the other-family
review"): Ben, chat 2026-11-29, relayed by the coordinator: "Just use anthropic models for the review. Different level
models with separate context." Reason: Codex hit its usage limit. fix-now: 5; all five fixed in the next commit (see
the answers at the end). -->

C4e part 1 build review r1 (branch build/c4e @3e5185f, read-only; nothing run, nothing edited)

## Fix-now

**F1. The served script will likely break once the Worker is bundled (deviation 1).** src/dash-page.mjs:13
(`PAGE_JS = (${client.toString()})()`). The pinned wrangler 4.160.1 bundles with keep-names on by default
(`keepNames: config2.keep_names ?? true`); esbuild then wraps named inner functions in a `__name(...)` helper defined
at the top of the Worker bundle, so the text served as /app.js references a helper the browser lacks. The tests serve
the unbundled function, so they miss it. Fix: test against a bundled build, or add a `__name` shim.

**F2. Pause results and the paused banner claim more than is known (outcome 5).** src/dash-client.mjs:131-132 shows
"Not confirmed yet ... Links stop within about a minute" when the pause was refused or failed; the home banner and
"Paused ·" rows come from `r.paused` alone and never read `pause_confirmed`. Fix: the three-branch shape cancel uses,
and "not confirmed yet" on home when `pause_confirmed` is false.

**F3. A lost mint reply is told "No link was made" (UI contract item 5).** src/dash-client.mjs:113-114: only
`why === 'not_confirmed'` gets the U1 copy; offline, a non-JSON 5xx, and the authorization step's own lost reply get
"No link was made". Fix: "No link was made" only for definite refusals.

**F4. Outcome 4's page evidence is incomplete.** Back, Forward and a persisted `pageshow` are not exercised; only
reload and the late reply are.

**F5. Outcome 8's evidence is incomplete.** Only one hostile label; no `</script>`, long text or hostile app name;
no 60-character overflow check; WebKit leaves out seedable states (no-passkey banner, paused banner and rows,
Cancelled group, empty list, not-confirmed row, ended row, add-passkey step 2); several states never rendered in
either browser (not confirmed, no link shown, offline).

## Later

- L1 enrollment completion reply has no view guard; "used up" note shown even when not added.
- L2 no view guard after the challenge request; errors stack on repeat taps.
- L3 empty name does nothing with no message; label sent untrimmed.
- L4 a dropped late mint leaves an unexplained active row (harmless).
- L5 a cancel that fails offline says "That did not work" though it may have been saved.
- L6 an expired Access session shows the generic error with no sign-in hint.
- L7 tap targets built as div/span are not keyboard or VoiceOver buttons.
- L8 the confirm sheet's cancel wording takes the name from the cached list, not the server's action.
- L9 dead CSS rules copied from the mockup.

## Drift

- D1 (undisclosed): the definitions page and its entry points are built here, while design sections 2 and 6 mark
  them C5's; its back link reads "‹ Apps" where the mockup has "‹ Back". Ben decides cut or keep.
- D2 (disclosed): size 239 code lines against the 200 gate; the reason holds; long lines understate it.

## Refinement gaps

- G1 the card does not say how the browser script reaches the Worker, and no evidence line requires the tested
  script to be the bundled one.
- G2 section 6 item 8 does not say what home shows while a pause is unconfirmed, nor the un-pause wording.
- G3 "Back and Forward" for a one-document page should be defined as leaving and returning.

## Builder deviations and claims (reviewer's notes)

Deviation 2 (raw code) accepted; 3 (rows) matches section 6 item 2; 4 (lost-phone copy) matches design 3.4 word for
word; 6 (tolerated errors) acceptable. Client-server contract consistent by reading; text-only rendering holds by
reading; GET routes behind the same Access check. 287/287 and the 66 screenshots are builder claims.

Does the evidence show C4e part 1's outcomes are met: no. Missing: proof the bundled script runs (F1), truthful pause
and lost-mint states (F2, F3), the Back/Forward/bfcache evidence (F4), and the hostile-input and WebKit screen
evidence (F5).

fix-now count: 5

## Builder's answers (commit after 3e5185f)

- F1: confirmed by building src/dash-page.mjs with esbuild keepNames (37 `__name(` calls). Fixed with an identity
  shim (`var __name = (f) => f;`) prefixed to PAGE_JS; the browser test now serves a bundled build (esbuild, keep
  names, worker conditions) and asserts the bundle carries `__name(`. Planted on a throwaway copy: removing the shim
  fails the WebKit test.
- F2: pause and un-pause results have three branches (confirmed / saved not confirmed / refused or unknown); home
  shows "Pause saved, not confirmed yet" (or Un-pause) when `pause_confirmed` is false; "Paused ·" rows only when
  confirmed. Tested in Chromium with a registry fault.
- F3: "No link was made" only for a 403 or a 200 `not_made`; every other failure gets the U1 copy. Tested: aborted
  reply (U1 copy) and a 403 (no link made).
- F4: tests leave and return (about:blank, Back, Forward, Back) and dispatch a persisted pagehide/pageshow while a
  link is shown; no `?s=` survives.
- F5: tests add `</script>` and 60-character labels and a hostile app name; a no-sideways-scroll and wrap check at
  390 px (CSS: overflow-wrap on headings, rows and app names); WebKit now renders the no-passkey banner, add-passkey
  step 2, paused banner and rows, Cancelled group, empty list, not-confirmed row, ended row and the un-pause sheet;
  Chromium renders no-link-shown (both), pause not confirmed and home pause pending.
- Later fixed too: L1, L2 (view guards; one error slot), L3 (message; label trimmed), L5 (cancel unknown says "Not
  sure it was saved"), L6 (sign-in hint on Access 403). L4, L7, L8, L9 left as later.
- D1: kept: the coordinator's C4e instructions (2026-11-29) list "the definitions" among the screens to build; the
  back link now reads "‹ Back" and returns where Ben came from. For Ben's cut-or-keep via the coordinator.
- G1-G3: recorded on card 2ebca6c2 for C4e part 2's refinement.
