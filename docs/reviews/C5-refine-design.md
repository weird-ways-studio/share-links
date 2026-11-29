<!-- Refinement of card C5 (Brain task eb3fb448), share links dashboard views, epic ac2d3da0. v4, 2026-11-29.
v4 folds in the Fable r2 recheck (REVIEW-fable-C5-refine-r2.md: 0 fix-now, aligned; its open gaps 7, the #8
boundary and new A-I, section 11). The v4 wording follows r2's own suggested fixes and has had no further round.
v3 answers the Fable r1 review (REVIEW-fable-C5-refine-r1.md: 3 fix-now, 6 gaps, 2 drift, 4 later; section 10),
reviewed under Ben's one-action exception recorded on the card (exception_2026_11_29).
v2 folds in Ben's answer to call C5-V: decision 32363509 (signed page answer 86530ee5 on item 0c24182a, option B,
"Leave the version off (recommended)"): no releases binding on the dashboard, no version number shown. v1 c5b14d2.
Written against share-links build/c4e @65c881c (stacked: build/c4 b1fbcbf, build/c4b 0c91e37, build/c4c 9bc7d93),
main @06afbd9 (C3a-2 checker merged), and studio-os spec/share-links-plan-v5 (plan v5 + v5.1). Not yet reviewed by
another model family; the card cannot be Defined before that review aligns. -->
# C5 refinement: dashboard views (v4)

Card C5 (eb3fb448), kind build, epic ac2d3da0, launched by Ben's plan approval (L1 453d8a3a). Plan v5 sections used: 1
(O1, O6, O9; M1, M6, M9, M10; the Open / Day active / Last seen / Completeness definitions), 2.1, 2.4, 2.10, 4 (T13,
T14), 5. Decisions: mockup v2 is the UI contract (5713a8d9), amended for the version line by 32363509 (the
dashboard shows no game version and has no release-storage binding); no renew (737e70f6); opens counted by the fetch-site
rule (466b348e option A, `OPEN_RULE=fetch-site`, shipped in C1b). C4e left two things for C5 (its card, status_note):
register an app (route and page) and the per-link stats in the rows.

No live identifier appears in this file (instruction.public-repo-no-identifiers).

## 1. Problem

Ben's dashboard can make, cancel and pause links, but it cannot show what he needs to judge them or add an app.
Still true at build/c4e 65c881c:
- **No stats.** The gate writes `counts` and `gaps` (schema/stats.sql, src/stats.mjs) but no dashboard code reads
  them; `overview()` (src/dash-links.mjs) returns label, end date and state only, and the router has no `STATS`
  binding use. Link rows say "Ends 12 Dec", never "Opened 23 times".
- **No release line, and a plan gap now settled.** The app page lacks the mockup's "Friends always get the newest
  release" line. Plan 2.1 and the merged checker (scripts/check/cloudflare.mjs, `BINDINGS.live.dashboard =
  ['labels:d1','registry:d1','stats:d1']`) give the dashboard no releases binding, while plan 1 (O1, "lists his apps
  and their current versions"), M1 (Ben's dashboard read) and 2.4 ("Release metadata is untrusted input") assumed it
  reads release data. Ben settled it (decision 32363509, option B): no releases binding, no version number; O1 and
  M1's dashboard read are reworded (section 9 lists the plan text to change); the checker set stays.
- **No register.** Nothing writes `apps`; the menu has no "Register an app"; outcome 9's one dashboard step does not
  exist.
- **Definitions page incomplete.** `mean()` lacks "Last seen" and the plan's required sentence that "a failure to
  record the gap itself cannot be shown".

## 2. Outcome and evidence

All class F (fixture tests, `npm test`), same harness as C4 (production router over the D1-faithful fakes on
`node:sqlite`, real passkey verification with the software passkey, console and response capture). Browser evidence
as C4e: Chromium with a virtual authenticator for flows, WebKit 390x844 for every non-ceremony screen, light and dark,
each labelled with its browser. C5 deploys nothing.

1. **Per-link stats in the rows.** `overview(env, app)` returns, for each shown label row of that app: `opens`
   (sum), `days` (count of distinct UTC days with opens > 0), `previews` (sum), `last_seen` (max of `last_seen`),
   `incomplete` (true when any `gaps.day` lies in the link's window: from the label's UTC creation day to the
   earliest of the UTC day of `expires_at - 1 ms`, the UTC day of its cancel journal entry, and today).
   **Query plan** (no join crosses databases): (a) the app's shown labels from `LABELS`; (b) registry
   `SELECT id, token_hash FROM links WHERE token_hash IN (...)` in chunks of at most 50 bound values; (c) stats
   `SELECT link_id, day, opens, previews, last_seen FROM counts WHERE day >= ? AND link_id IN (...)` in chunks of at
   most 50, `day >=` the earliest creation day among them; (d) one `SELECT day FROM gaps WHERE day >= ?`. Raw rows are
   validated in JS (outcome 2) and aggregated in JS, never by SQL `SUM`/`MAX`; a count row dated before its own
   label's UTC creation day is ignored (S2). **A shown label with no registry link** (after a restore) gets state
   `missing`, no numbers, and reads "Link missing (restored?)"; it is never "active" and never "Not opened yet".
   Precedence: cancelled (journal applied) and ended win over missing; `not_confirmed` (cancel pending) wins over
   missing; a missing row keeps its Cancel button (cancelling writes the tombstone that blocks a later re-insert).
   Home's per-app active counts use the same registry id read (chunked, across all shown labels), so Home never
   counts a missing link as active.
   **Row text, every row kind** (provisional wording, section 8): an active or paused link with opens: "Opened 23
   times on 5 days · last 2h ago" ("Paused · " prefixed while the global pause is on; there is no per-link pause), plus "· 2 previews" when previews > 0; with none:
   "Not opened yet · ends 12 Dec"; cancel pending: "Cancel not confirmed yet · opened 4 times on 2 days"; ended and
   cancelled: "Ended 12 Dec · opened 4 times on 2 days" / "Cancelled ·
   never opened" (the cancel date when the journal entry holds it); the "may be incomplete" tag and "Stats
   unavailable" apply to every row kind. Evidence: tests seed counts and gaps and assert the JSON and the rendered
   text for: no counts; opens on several days; previews only on a day (NULL `last_seen`, still "Not opened yet",
   previews shown apart); a gap inside, before and after the window, on the expiry day (outside) and after a
   cancel (outside); a label made at 23:59 UTC; a count row dated before the label's creation day (ignored); more
   than 100 labels for one app (chunking); two apps whose links never cross; cancelled, ended, paused and missing
   rows.
2. **Stats never pretend.** If `STATS` is unbound, or any stats or gaps read throws (the gaps read alone included),
   every row says "Stats unavailable" and no row says "Not opened yet"; the links, cancel and make actions still
   work. If the registry id read fails, every row says "Stats unavailable" and no row is called active or missing.
   Each raw `counts` row is validated before aggregation: `day` matches `^\d{4}-\d{2}-\d{2}$`; `opens` and
   `previews` are non-negative safe integers; `last_seen` is NULL exactly when `opens = 0`, otherwise a non-negative
   safe integer no later than now + 60 s (clock skew between the gate and the dashboard); a `day` after today's UTC
   day is a bad row; running totals stay safe integers. One bad row makes that link's row "Stats
   unavailable" (not the whole page). Evidence: fault tests (counts read, gaps
   read, registry id read) through a read-failure hook added to test/fake-d1.mjs for plain `.all()`/`.first()`
   reads (test code only; today the fake injects failures only inside `batch()`) and planted rows: a real-valued count (`1e309`), a string count, `opens > 0` with
   NULL `last_seen`, a `last_seen` 30 s ahead (valid) and 5 min ahead (bad), a bad `day`, tomorrow's `day`, and a valid preview-only row (stays valid).
3. **Catalog shows names, and the release line carries no number.** Home lists each registered app by its display
   name (fallback: its short name) with its active-link count; the app page shows "Friends always get the newest
   release." with no version (decision 32363509). The dashboard reads no release storage: the router and every
   module it imports never touch a `RELEASES` (or any KV) binding. Evidence: the overview and every route run with an
   env whose `RELEASES` is a Proxy that throws on any access, and pass; a static test asserts the dashboard's import
   graph (from src/dashboard.mjs) includes none of src/serve.mjs, src/gate.mjs, src/gate-auth.mjs, src/stats.mjs;
   no dashboard source mentions `RELEASES`; the WebKit and Chromium screenshots show the line without a
   number.
4. **Register an app.** Menu > "Register an app" opens the mockup's sheet ("Adds a finished static app to your
   list.", Short name, Name, Register). It is an owner action `register` with fields `[app, name]` (canonical action
   via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule's characters,
   1-40 long, on write and on read), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>"
   when the app is new, and "Rename <app> to <name>" when it is already in the loaded list (the client's `words()`
   gets an explicit `register` branch that consults `data.apps`, as the cancel branch consults `data.links`; its default branch, for any kind it does not
   know, shows the raw canonical action instead of falling through to "Un-pause every link").
   Order across the two databases, as C4c's: the authorization batch's one completion statement is an upsert into
   `app_names` (`INSERT ... SELECT ... WHERE <guard> ON CONFLICT(app) DO UPDATE SET name = excluded.name,
   state = 'pending', claim = excluded.claim, created_at = excluded.created_at`), which changes exactly one row
   whether the app is new or not (the one-row rule of src/dash-passkeys.mjs); then `INSERT INTO apps (app) VALUES
   (?) ON CONFLICT DO NOTHING` in the registry; then `state 'applied'`. **Re-registering is "rename and re-apply"**:
   it sets the display name and re-inserts the registry row if a restore removed it; there is no "Already
   registered" answer. `applyPending` re-applies pending registrations on load, but only those younger than 10
   minutes (the mint bound); an older pending one is marked `void` and the page says "Registration not confirmed --
   register again". A void row is not compensated (unlike a voided mint): if its registry insert had landed and only
   the `applied` write was lost, the app stays in the registry and shows by its short name with the "not confirmed"
   line, and a void row's name is never displayed. Accepted: registering grants nothing until a link is minted for
   it. An `applied` row whose app is missing from the registry is shown "Not in the link list
   (restored?) -- register again"; it is never re-registered automatically (re-widening access after a restore is
   Ben's tap). Evidence: happy path; a second register (renames, one row, challenge consumed, registry unchanged);
   register over an `applied` row whose registry row is gone (re-inserted); the "Not in the link list" row; a
   pending registration older than 10 minutes (voided, not applied); replay, changed action, other Access session,
   no UV, expired challenge (Stage C rows for the new action, same table as C4a-C4c); a registry failure leaves
   "pending" and the next load applies it; a lost acknowledgement; a bad short name refused before any challenge;
   the confirm sheet's text in Chromium; the gate then authorizes a minted link for the new app (real gate code
   over the same registry).
5. **Definitions page.** Adds "Last seen: the time of the latest open, not of any file the app loads." and, under
   "May be incomplete", "If even that failure could not be written down, nothing here can show it." Days are counted
   in UTC (kept). Wording is a provisional pick (section 8).
6. **No script from data (T14).** Every value from any database or KV is rendered with `textContent`/`append`
   (src/dash-client.mjs `el()`), never `innerHTML`; the dashboard CSP stays `script-src 'self'` with no inline
   script. No release metadata reaches the dashboard at all (outcome 3); the untrusted inputs left are app names,
   display names and stats values. The server validates every app name read from the registry (gate app rule) before returning it; a row
   that fails is returned as `{app: null, invalid: true}` and shown "Invalid app name" with no actions; the same
   rule checks `app_names.app` read from `LABELS`, and the display name is checked with the label rule on read. Evidence:
   hostile values planted directly in each store (bypassing the write rules): an app name `<img src=x
   onerror=...>` in `apps` and in `app_names.app`, a display name with HTML or `</script>`, a count of
   `"1e309"` -- each renders as literal or "invalid" text in both browsers, no `pageerror`, no dialog, no request
   other than the dashboard's own; a static test asserts the client source contains no `innerHTML`, `outerHTML`,
   `insertAdjacentHTML`, `document.write`, `eval` or `new Function`; `el()` gets an allow-list of attribute names
   (`id`, `for`, `maxlength`, `autocomplete`, `role`, `type`, and `href` fixed to `#`) and throws on any other, with a
   unit test that it rejects `src`, `style`, `on*` and any `href` but `#`; a static test asserts no dashboard
   statement against `env.STATS` contains `INSERT`, `UPDATE`, `DELETE`, `REPLACE` or `CREATE`.
7. **M10 holds.** Display names live only in `LABELS` and Ben's authenticated responses; never in the registry, the
   gate, a URL or a log (the C4 leak harness, extended to the new route and fields).
8. **Final integration.** C4e's outcome 10 re-run includes the `register` action and the new overview fields; the
   C4e browser suite passes unchanged except where this card changes a screen.

Not proven here: anything live (C7: M1, now the checker's gate read only, M6 (iv) Ben's comparison, M9 with "hello"); iPhone Safari (C8);
restore (C4d).

## 3. Fit

### 3.1 How it really runs

- **Code:** flat `src/*.mjs` (the deploy job checks out nothing else). Server: `src/dash-links.mjs` (overview stats,
  `register` action, `applyPending` gains registrations) or a new `src/dash-views.mjs` if dash-links would pass about
  160 lines. The gate is not touched: the dashboard keeps its own copy of the app rule (src/dash-links.mjs `APP`)
  and a test asserts its source equals the gate's (src/gate-auth.mjs), so C5 is not a gate change. Client: `src/dash-client.mjs` (rows, release line, register sheet, menu
  item, definitions).
- **Schema:** `schema/labels.sql` gains `app_names` (app PK, name CHECK 1-40, state pending/applied/void, claim,
  created_at). Nothing is deployed, so the schema file is the migration; C7 creates the databases from these files.
- **Bindings:** reads `STATS` (already planned for the dashboard: plan 2.1, checker live set). No new binding; no
  releases binding (decision 32363509); the checker's expected dashboard set is unchanged.
- **Deploy path:** none in C5; both Workers stay inert; C7's workflow change makes them real (the C4 transition note
  stands: the pinned workflow refuses until C7's pins).
- **Rollback lever:** git revert of the C5 merge; no state exists.
- **Dependencies:** none new.

### 3.2 Standards

Rules: cross-model-review-security-architecture (the pre-Defined review ran as Fable r1-r2 under Ben's recorded
one-action exception, which ends at this alignment; the review before the merge ask is the other family's again
unless Ben says otherwise),
public-repo-no-identifiers, size-gates, never-commit-secrets, build-and-tests-before-done, verify-before-done,
mockup-first-ui (mockup v2 approved; the row and definitions wording changes are provisional picks, section 8).
Principles: Lean (no stats history view, no charts), Traceable, DRY (the one duplicated app rule is pinned equal by a
test, so the gate stays unchanged), Native-first (no new package). Project contracts (with the plan text decision 32363509 changes, section 9): plan 2.1 bindings, 2.10
(registration after adoption), section 1 definitions; 2.4's text-only rendering and CSP (its release-metadata bullet now covers app and display names only); C4
refinement v5 3.1 (one guard per batch, claim pattern),
section 6 (UI contract, screens 1, 2 and 7 have C5 parts). Decisions relied on: 5713a8d9, 32363509, 737e70f6,
466b348e. No
project directives page was found for studio-os share links; the decisions above are read in their place.

### 3.3 Threats (who, past which control, what harm)

- **S1 XSS through app names, display names or stats values (plan T14):** a planted registry, labels or stats row
  (only a trusted runtime or Ben's own Cloudflare login writes these); past the validation and `textContent`
  rendering; harm: script in Ben's dashboard origin, which can request passkey assertions. Controls: outcome 6.
  The release-key path of T14 is closed by design: no release data reaches the dashboard (outcome 3).
- **S2 Stats attributed to the wrong link after a registry restore:** D1 Time Travel rolls the registry back; a new
  link reuses an `INTEGER PRIMARY KEY` id whose old counts still sit in the (unrestored) stats database; harm: Ben
  sees another friend's opens. Control: counts dated before the label's creation day are ignored (outcome 1).
  Residual, stated plainly: links re-made on the day of a restore are the likely case, and then the old link's
  same-day opens stay mixed into the new link's totals for good. Not reachable before C4d and C7. A dated note on
  the C4d card (d031bf78) proposes the fix there (fence stats by generation, or mark that first day "may be
  incomplete"); missing-link rows (outcome 1) are also C4d's reconcile input.
- **S3 Stats outage read as "never opened":** harm: Ben cancels or re-sends wrongly. Control: outcome 2.
- **S4 Register by a stolen Access session:** past Access; stopped by the per-action UV assertion (C4a), Stage C rows
  in outcome 4.
- **S5 Register of an unadopted app:** Ben registers a name the publisher never adopted; the gate answers
  "being updated" (no pointer), serves nothing; the plan 2.10 order (adoption first) is Ben's step, stated on the
  sheet's help text. No harm reachable.
- **S6 Display name leaks to friends (M10, tension b):** only in `LABELS`; leak harness (outcome 7).
- **S7 A later change quietly gives the dashboard release storage:** a KV binding also allows writes (the reason
  for 32363509). Controls: the checker's live binding set (C3a-2) and outcome 3's throwing-Proxy and import-graph
  tests.

### 3.4 Size

Code lines, tests excluded (estimate, re-itemised after r1 finding 8): chunked reads, row validation and JS
aggregation 45-55; display names, invalid and missing rows in overview 15-20; register upsert, re-apply with the
10-minute bound, restored rows 35-45; client rows for every kind, relative time, plurals and tags 35-45; release line,
register sheet, menu item, `words()` branches, definitions 25-30; schema 8; v4 additions (`el()` allow-list,
rename wording, missing-row precedence on Home) 10-15. **Total about 175-215; the r1 reviewer's own estimate was
190-230.** At or past the
200-line gate. **Proposed split (for Ben; not applied):** C5a views (outcomes 1-3, 5, 6, 8's views part, plus the `app_names`
schema, its read path and the M10 harness for the name field, with tests planting rows; about 115-135, read-only) and C5b register an app (outcome 4, outcome 7's register route, 8's register part; about 50-70, a new access-widening
owner action), each with its own review before Defined; C5b depends on C5a. The reviewer recommends splitting now.

## 4. Epic outcomes moved and dependents

Moves O1 (catalog, as reworded by 32363509: apps listed, newest release always served, no number shown), O6 (stats per link: the dashboard half; C1b counts), O9 (register:
the one dashboard step). Feeds M1 (B read), M6 (iv), M9, M10. Depends on C4e (both parts: part 2 waits on C4d, which
waits on C3b-2). Depended on by C7 ("hello" registered at go-live).

## 5. Measures (instruction.major-feature-refinement-measures)

After C7 ships: **M1** -- reworded by 32363509 to the checker's read only: the gate's `/a/<app>/version` equals the
publisher's last completed release, each release (the dashboard read is dropped; C5 adds nothing to it); **M6 (iv)** -- dashboard
counts equal the canary's scripted opens, Ben compares once at C7; **M9** -- adding "hello" takes one dashboard action
(Register) after adoption, counted at C7 and at Beat-em (C8); **stats honesty** -- in C7's drill with the stats
database unbound, every row says "Stats unavailable", read once at C7 and on any dashboard change.

Fit by the how blocks: **role** -- Ben registers and reads; the dashboard Worker shows and enforces; **performer** --
Ben on iPhone Safari, the dashboard Worker; **tool** -- the dashboard pages; **resource** -- registry, labels and stats
D1 (no release storage, 32363509); **work** -- per app register once, per visit read rows; **authority** -- register is a
UV-signed owner action; reading needs Access only; nothing delegated to agents. None is "does not apply".

## 6. UI contract (mockup v2, decision 5713a8d9)

Screens with C5 parts: (1) Apps -- display names; (2) Links for an app -- "Friends always get the newest release."
with no number (32363509 amends the mockup's "..., 0.3.26."), stats in each row, "may be
incomplete" tag; (7) Menu -- "Register an app"; Register sheet as mockup; What these mean -- plus the two lines of
outcome 5. Row text for every row kind is outcome 1's (it extends the mockup's rows; a cancel date comes from the
journal entry's `created_at`).

## 7. Captures

Open captures on epic ac2d3da0: b19a0ce0 (clean steady-state release) -- left: deploy workflow, not this card.
Gap found here, not captured yet: the plan's per-app pause (2.3.5, T6: "until Ben pauses the app") has no route or
screen in C4 or C5; the global pause covers the emergency. Proposed as a capture for the coordinator to file.
Out of scope, stated: removing an app (renaming is re-registering, outcome 4).

## 8. Ben moments

1. **C5-V, the version source: answered.** Ben, signed page answer 86530ee5 on item 0c24182a, option B, "Leave the
   version off (recommended)"; recorded as decision 32363509. Nothing left to ask.
2. **Provisional picks (picks digest, not blocking):** the row wording of outcome 1 for every row kind (days
   active added to the mockup's rows, as epic outcome O6 requires; "· 2 previews" when previews > 0; ended and cancelled
   rows show opens and days, not last seen); the two definitions lines of outcome 5.
3. **The split proposal (section 3.4; drift, Ben's call):** split C5 into C5a views and C5b register now, or keep one
   card and re-split only if Start measures it past 200. Recommend: split now (the halves differ in risk).
4. **The merge ask** (standard, with its link).
No credential, spending, deploy or passkey step.

## 9. Pending

- The plan text decision 32363509 changes, for the next plan version (not edited by this card): O1 "lists his apps
  and their current versions" -> reworded so the catalog lists apps and friends always get the newest release, with
  no version shown; M1's "B: Ben's dashboard at each sitting" and its "each sitting" read dropped (L stays); 2.4's
  "Release metadata is untrusted input" bullet narrowed to app names and labels (no release metadata reaches the
  dashboard); T14 likewise; plan 2.4's name regex `^[0-9A-Za-z._-]{1,40}$` is replaced by the gate's app rule
  `^[a-z0-9-]{1,40}$` for short names (display names follow the label rule); M1's Observed text ("Catalog version
  per app ...") is reworded to the gate's version read; 2.10's "Add app" is named "Register an app".
- C4e part 2 and C4d (restore): C5 builds on C4e's router; its own build Start re-checks against their heads.
- Refinement review: done under Ben's exception (Fable r1, 3 fix-now; r2, 0 fix-now, aligned). The v4 text applies
  r2's own suggested fixes and has had no further round. Codex was not used (out of usage at the time).

## 10. Fable r1 findings and answers (REVIEW-fable-C5-refine-r1.md)

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | Outcome 4: upsert completion (one row either way); re-register = rename and re-apply; "Already registered" dropped; tests for a second register, a restored registry row, the "Not in the link list" row |
| 2 | fix-now | Outcome 1: a shown label with no registry link is `missing`, "Link missing (restored?)", never active or "Not opened yet"; test; noted on C4d as reconcile input |
| 3 | fix-now | Outcome 2: raw rows validated in JS before JS aggregation, with the stated rule (NULL `last_seen` exactly when opens = 0); tests listed |
| 4 | gap | Outcome 1 query plan (chunks of 50, `day >=`, one gaps read); >100-label and two-app tests; gaps read failure in outcome 2 |
| 5 | gap | Outcome 1 row text for every row kind; tag and "Stats unavailable" on all; wording in the picks digest |
| 6 | gap | Outcome 4: confirm text asserted; `words()` default shows the raw action |
| 7 | gap | 3.2 cleaned; section 9 gains the 2.4 regex, M1 Observed and 2.10 naming items |
| 8 | drift | Re-estimated 165-205; split proposed to Ben (sections 3.4, 8.3), not applied |
| 9 | drift | Gate untouched; the dashboard keeps its app rule, pinned equal by a test |
| 10 | gap | Outcome 3 and 6 static tests widened (import graph, `RELEASES`, `setAttribute` values, STATS writes); `app_names.app` validated and planted |
| 11 | later | S2 residual restated; dated note on C4d d031bf78 |
| 12 | later | Taken now: 10-minute bound on pending registrations (outcome 4); honouring closed/generation noted for C4d |
| 13 | later | Taken now: window ends at the UTC day of `expires_at - 1 ms` or the cancel date (outcome 1) |
| 14 | later | Rename via re-register (finding 1 fix a); removal out of scope (section 7) |

## 11. Fable r2 recheck and v4 answers (REVIEW-fable-C5-refine-r2.md: 0 fix-now, aligned)

| # | Class | Answer in v4 |
|---|---|---|
| 7 | gap | 3.2's stale 2.4 clause removed; the review route stated once in 3.2 and section 9 |
| 8 | drift (boundary) | C5a owns the `app_names` schema, read path and M10 for names; C5b keeps the writer |
| A | gap | Home's counts use the registry id read; never counts a missing link |
| B | gap | Precedence stated; missing rows keep Cancel; failed registry read -> Stats unavailable everywhere |
| C | gap | 60 s skew allowance; a future `day` is a bad row; tests |
| D | gap | Section 6 points at outcome 1 |
| E | gap | `not_confirmed` row text; paused is the global pause; "O6" |
| F | gap | `void` in the schema; uncompensated void stated and accepted (no link exists) |
| G | gap | Read-failure hook added to the test fake |
| H | later | Taken: `el()` attribute allow-list with a unit test |
| I | later | Taken: "Rename <app> to <name>" when the app is already listed |
| note | -- | Name length 1-40 on write and read |

## 12. Split applied (2026-11-29)

Ben, chat 2026-11-29, "Yes to both" (relayed by the coordinator, which holds his words), answering: "Split C5 into two
cards and let it build now, the same way as C4 and C6? C5a, stats views (read-only, ~125 lines); C5b, register an app
(~60 lines). 'Build now' means building while the before-merge review runs alongside, as you allowed for C4 and C6.
Nothing merges without you." Each outcome sits on exactly one card; outcomes 7 and 8 are split into named parts:

| Outcome | Card |
|---|---|
| 1 per-link stats rows (incl. missing rows, Home counts) | C5a (eb3fb448) |
| 2 stats never pretend | C5a |
| 3 display names (read from `app_names`), release line with no number, no release storage | C5a |
| 4 register an app (sheet, menu item, owner action, upsert, re-apply, void, rename text, `words()` register branch and raw-action default) | C5b |
| 5 definitions page | C5a |
| 6 no script from data (incl. `el()` allow-list, `app_names.app` validated on read, hostile plants) | C5a |
| 7a M10 for display names in overview responses and `app_names` (rows planted by tests) | C5a |
| 7b M10 for the register route (challenge action, POST body, responses, logs) | C5b |
| 8a C4e suite and final-integration re-run over C5a's overview fields | C5a |
| 8b final-integration re-run including the `register` action | C5b |

The `app_names` schema (table and states) is C5a's; its only writer is C5b's. C5b depends on C5a; C7a depends on C5b.
