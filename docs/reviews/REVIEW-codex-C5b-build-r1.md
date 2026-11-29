<!-- Reviewer: Codex (other model family), codex exec -s read-only, given only docs/reviews/C5b-build-r1-bundle.md
(build/c5b @ the bundle commit). 2026-11-29 05:45 UTC. Verbatim output below. Open fix-now: 2. -->
C5b is not ready to merge: two fix-now findings against outcome 4.

1. **Fix-now — the ten-minute limit is not enforced at the registry write.** In [dash-links.mjs](/home/ben/studio/.worktrees/share-links-c5b/src/dash-links.mjs), `applyPending()` voids stale rows, selects pending rows, then awaits each registry insert without a deadline guard. A registration selected at 9:59 can remain delayed until after ten minutes and still insert. Another load could meanwhile mark it `void`; the final LABELS update then changes nothing, but the registry insert has landed. This differs from the accepted case where an insert landed *before* expiry and only its acknowledgement was lost. Add deadline enforcement at the registry insert and a delayed-write test.

2. **Fix-now — restored-away apps get the wrong confirmation text.** In [dash-client.mjs](/home/ben/studio/.worktrees/share-links-c5b/src/dash-client.mjs), `words()` excludes entries with `a.gone` when deciding whether to say “Rename.” An applied app removed from the registry remains in `data.apps` with `gone: 'missing'`, yet its confirmation says “Register.” The card explicitly requires “Rename” when the app is already in the loaded list. Match that condition and test re-registration from the restored-away state.

The supplied diff follows the required authorization-completion → registry insert → applied order. It also preserves applied-row restore behavior and keeps display names out of the new registry write. The supplied Stage C, M10, and browser tests provide useful coverage, but miss these two cases.

Independent verification was unavailable: the shell sandbox failed before execution, and file access required approval unavailable in this session. The reported **310 passing tests** remain builder evidence; I did not independently reproduce them. No files changed.

**What it means:** Outcome 4 is not fully met. The supplied evidence supports 7b and 8b, subject to the verification limit above; it does not establish all C5b outcomes as delivered.

Ready to merge (after Ben's merge ask): no  
Open fix-now count: 2