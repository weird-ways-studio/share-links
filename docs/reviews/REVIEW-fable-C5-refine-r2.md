<!-- Reviewer: Claude Fable (model "fable"), a fresh agent with separate context (not the r1 agent), given only
docs/reviews/REVIEW-fable-C5-refine-r2-bundle.md and read-only access to share-links refine/c5 @4a70927. Narrowed
recheck (instruction.review-rounds-until-aligned) of refinement v3. Same-family review under Ben's one-action
exception (rules.7.7) to instruction.cross-model-review-security-architecture ("A same-family review never counts as
the other-family review"): Ben, chat 2026-11-29, relayed by the coordinator, "Just use anthropic models for the
review. Different level models with separate context." Recorded on card eb3fb448 (exception_2026_11_29).
Result: 0 fix-now open; aligned. The returned review, condensed by the requesting agent (every row, class, status
and suggested fix kept; long reasons shortened). -->
# Review: C5 refinement v3, round r2 (narrowed recheck)

All three r1 fix-now findings are resolved by the v3 text, and no new fix-now was found. Twelve of the 14 r1 findings
are resolved; #7 is partly open and #8 (drift) is framed correctly but its split boundary is incomplete. The v3
changes introduce nine new items: seven refinement gaps and two later, all text-level.

| # | Class | Status | Reason / suggested fix |
|---|---|---|---|
| 1 | fix-now | resolved | Upsert completion changes exactly one row (src/dash-passkeys.mjs:89); WHERE avoids the upsert-after-SELECT parse ambiguity; tests listed |
| 2 | fix-now | resolved | missing state; see new A, B |
| 3 | fix-now | resolved | JS validation before JS aggregation matches the gate's writes (src/stats.mjs:43-46); see new C |
| 4 | gap | resolved | Query plan stated; chunks well under D1's limit |
| 5 | gap | resolved | Row text for every kind; see new D, E |
| 6 | gap | resolved | register branch, raw default, Chromium assertion |
| 7 | gap | open (partly) | 3.2 still says "2.4 (... metadata validation)" and has a second overlapping 2.4 clause; header/3.2/9 read as if Codex gates Defined. Fix: delete, merge, state the exception once and whether Codex is owed before the merge ask |
| 8 | drift | framed correctly; boundary gap | The split does not say which half owns app_names; M10 assigned to C5b though display names appear in C5a. Fix: C5a carries the app_names schema/read/M10 for names, or names move to C5b |
| 9 | drift | resolved | Gate untouched; test compares source text |
| 10 | gap | resolved | Today's dashboard graph is clean; see new H |
| 11 | later | resolved in text | C4d note not checkable from the worktree |
| 12 | later | resolved | Bound mirrors MINT_STALE_MS; see new F |
| 13 | later | resolved | |
| 14 | later | resolved | see new I |
| new A | gap | new | Home's active count is label-derived and can call a missing link active (src/dash-links.mjs:119). Fix: registry id read for all shown labels on Home, or state it |
| new B | gap | new | missing precedence vs cancelled/ended/not_confirmed; missing rows keep Cancel (writes the tombstone); a failed registry id read gives Stats unavailable on every row, no row active or missing |
| new C | gap | new | last_seen "no later than now" needs a skew allowance (~60 s); a day after today is a bad row |
| new D | gap | new | Section 6 row text contradicts outcome 1's; point section 6 at outcome 1 |
| new E | gap | new | Add not_confirmed row text; paused = the global pause on active rows; 8.2 should say O6 |
| new F | gap | new | void missing from 3.1's state list; a voided registration may still be in the registry -- state how it shows and that it is accepted (no link exists); a failed rename's name |
| new G | gap | new | test/fake-d1.mjs injects failures only in batch() (:32-45); plain reads have no hook. Fix: the fake gains a read-failure hook (test code), or reads go through batch |
| new H | later | new | "every el() attribute value is a literal" is hard to prove textually; give el() an attribute allow-list and test that |
| new I | later | new | rename and first registration share confirm text; read "Rename <app> to <name>" when the app is in data.apps |

Consequential effects checked with no finding: one-row rule and lost replies (concurrent register harmless); bad
short name refused before any challenge; M10; registry FK after a restore fails closed; query cost bounded per app;
name length: pick 40 for write and read (code label rule is 60, src/dash-links.mjs:19); S4, S5, S7, sections 4-5.

Ready to Define C5: yes -- provided the open gaps (7, the #8 boundary, new A-G) are folded into the text at Define;
none needs a design change.

Open fix-now count: 0
