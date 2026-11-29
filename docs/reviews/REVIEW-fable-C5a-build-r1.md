<!-- Reviewer: Claude Fable (model "fable"), a fresh agent with separate context, given only
docs/reviews/C5a-build-r1-bundle.md and read-only access to build/c5a @9ecaff1. Codex refused at 05:14 UTC
2026-11-29 (usage limit). Same-family review under Ben's one-action exception (rules.7.7) to
instruction.cross-model-review-security-architecture ("A same-family review never counts as the other-family
review"): Ben, chat 2026-11-29, relayed by the coordinator, "Just use anthropic models for the review. Different level
models with separate context." Build round r1. Open fix-now: 1. Condensed by the builder from the returned review:
every row, class and suggested fix kept; reasons shortened. -->
# C5a build review, round r1

Reviewer ran: `npm test` 302/302; `node --test test/dashboard-c5a.test.mjs` 15/15; own in-memory probes of
overview(). Not re-run: the mutation run (mut.py not in the tree; "14/14 killed" stays a builder claim).

| # | Class | Finding | Suggested fix |
|---|---|---|---|
| 1 | fix-now (evidence) | Outcome 6's browser evidence is partly absent: no dialog listener, no request listener (test/dashboard-pages.test.mjs:74-78); Chromium plants none of C5a's new untrusted inputs; hostile app_names.app and 1e309 tested only as JSON. Code reads correct; the gap is the proof of a guarded threat. | page.on('dialog') -> errors; page.on('request') fails on any foreign URL; plant hostile app_names.app, a </script> display name and a 1e309 count in WebKit; repeat name plants in Chromium |
| 2 | later | A failed app_names read (or a pre-C5a LABELS without the table) throws the whole overview (src/dash-views.mjs:67) | try/catch, fall back to short names; add "apply app_names" to C7 go-live steps |
| 3 | refinement gap | The incomplete window closes at a PENDING cancel's day though the gate still serves and counts (src/dash-views.mjs:38,71) | apply the cancel bound only when applied |
| 4 | later | Previews dropped on ended, cancelled and cancel-pending rows (src/dash-client.mjs:70-75) | append prev there too |
| 5 | refinement gap | "tomorrow" day is bad while last_seen gets 60 s skew: a gate clock slightly ahead at midnight blanks a link for a minute | accept day <= utcDay(now + SKEW_MS) |
| 6 | later | attrOk is a free identifier supplied by a string literal; a minifying bundler would break the page | pass attrOk into client() as a parameter |
| 7 | later | Tests weaker than wording: STATS-write check is runtime only; RELEASES proxy covers two routes; import walk misses import( | scan src/dash-*.mjs for write verbs near STATS; run challenge/act/enroll routes under the proxy; match import( |
| 8 | later | Rendered text not asserted for: "Cancelled <date> · never opened", "Cancel not confirmed yet · opened N", preview-only active, unknown row, "Link count unavailable" | add to the WebKit walk |
| 9 | refinement gap | registry revoked = 1 with no journal entry shows active; a registry restored to before a cancel shows cancelled while live | add to the C4d reconcile note: compare revoked with the journal |
| 10 | drift (small, acceptable) | 149 added / 32 removed vs ~125; second app-rule copy (pinned); unknown state | record deviations 1-5 as accepted |

Outcomes: 1 met (thin: 4, 8; edge 3); 2 met; 3 met (test strength 7); 5 met; 6 control delivered, evidence
incomplete (1); 7a met; 8a met.

Ready to merge (after Ben's merge ask): no
Open fix-now count: 1
