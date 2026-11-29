<!-- Reviewer: Claude Fable (model "fable"), a fresh agent with separate context (not the r1 agent), given only
docs/reviews/C5a-build-r2-bundle.md and read-only access to build/c5a @cf13fea (code = 55c0d50). Narrowed recheck.
Same-family review under Ben's one-action exception (rules.7.7) to instruction.cross-model-review-security-architecture
("A same-family review never counts as the other-family review"); Ben, chat 2026-11-29, relayed by the coordinator:
"Just use anthropic models for the review. Different level models with separate context." Result: 0 fix-now; aligned.
Condensed by the builder: every row, class, status and fix kept; reasons shortened. -->
# C5a build review, round r2 (narrowed recheck)

npm test 303/303 (browser fixture included). Mutation script not re-run by the reviewer (it rewrites files); its list
read and found to include the HTML-injection, applied-only cancel, skew and catch mutants.

| r1 # | Class | Status | Note / fix |
|---|---|---|---|
| 1 | fix-now | Resolved | listeners in open() (test/dashboard-pages.test.mjs:80-81), plants for both engines, assertions on errors at the end |
| 2 | later | Resolved in code; C7 note not seen in the worktree | add the C7 go-live line |
| 3 | gap | Resolved; residual new-a | |
| 4 | later | Resolved | |
| 5 | gap | Resolved | |
| 6 | later | Resolved | |
| 7 | later | Partly resolved | new-b, new-c |
| 8 | later | Resolved | |
| 9 | gap | Deferred; C4d note not verifiable here | confirm the note says "compare revoked with the journal" |
| 10 | drift | Accepted | |
| new-a | gap | Open | cancel_at is the journal row's created_at (the request time, updated in place to applied), not the landing time; a long-pending cancel closes the window early. Accept and note, or record an applied time later |
| new-b | later | Open | the static STATS scan cuts at the first ';' and skips matches within 300 chars; scan each line with STATS |
| new-c | later | Open | proxy route loop stops at early refusals; apply paths covered only by the static RELEASES check; optional: proxy on the Chromium env |
| new-d | later | Open | ignore_check_constraints left on in the WebKit fixture; turn it off after the plant |

Consequential effects checked: skew, applied-only cancel_at, names catch scope, attrOk argument, request listener
(an injected same-origin img is still caught by CSP console error, the img count and the error cap), fixture counts.

Ready to merge (after Ben's merge ask): yes
Open fix-now count: 0
