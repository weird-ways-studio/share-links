# Review bundle: C5 refinement r2 recheck (v3), narrowed (instruction.review-rounds-until-aligned)

You are the reviewer for round r2. Ben's one-action exception lets an Anthropic model with separate context do this
review in place of another family (recorded on card eb3fb448). Scope of this round, and nothing else:
(1) whether each r1 finding (Part B) is resolved by the v3 text; (2) all wording changed since v2 (Part C, the
diff); (3) consequential effects of those changes on the rest of the refinement. Do not re-review unchanged v2 text
except where a change affects it. Settled and not to be re-argued: decision 32363509 (no releases binding, no version
number). Drift findings are Ben's to decide; say whether v3 frames them correctly, not whether to split.

You may read any file in the git worktree /home/ben/studio/.worktrees/share-links-refine-c5 (branch refine/c5) to test
claims (src/, test/, schema/, docs/). Read-only: change nothing.

Classes: fix-now / later / drift / refinement gap (as in r1). Return a table: r1 # or "new", class, status
(resolved / open / new), reason. End with: "Ready to Define C5: yes/no" and the open fix-now count.

## Part A: refinement v3 (docs/reviews/C5-refine-design.md)

<!-- Refinement of card C5 (Brain task eb3fb448), share links dashboard views, epic ac2d3da0. v3, 2026-11-29.
v3 answers the Fable r1 review (REVIEW-fable-C5-refine-r1.md: 3 fix-now, 6 gaps, 2 drift, 4 later; section 10),
reviewed under Ben's one-action exception recorded on the card (exception_2026_11_29).
v2 folds in Ben's answer to call C5-V: decision 32363509 (signed page answer 86530ee5 on item 0c24182a, option B,
"Leave the version off (recommended)"): no releases binding on the dashboard, no version number shown. v1 c5b14d2.
Written against share-links build/c4e @65c881c (stacked: build/c4 b1fbcbf, build/c4b 0c91e37, build/c4c 9bc7d93),
main @06afbd9 (C3a-2 checker merged), and studio-os spec/share-links-plan-v5 (plan v5 + v5.1). Not yet reviewed by
another model family; the card cannot be Defined before that review aligns. -->
# C5 refinement: dashboard views (v3)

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
   **Row text, every row kind** (provisional wording, section 8): an active or paused link with opens: "Opened 23
   times on 5 days · last 2h ago" (paused prefixed "Paused · "), plus "· 2 previews" when previews > 0; with none:
   "Not opened yet · ends 12 Dec"; ended and cancelled: "Ended 12 Dec · opened 4 times on 2 days" / "Cancelled ·
   never opened" (the cancel date when the journal entry holds it); the "may be incomplete" tag and "Stats
   unavailable" apply to every row kind. Evidence: tests seed counts and gaps and assert the JSON and the rendered
   text for: no counts; opens on several days; previews only on a day (NULL `last_seen`, still "Not opened yet",
   previews shown apart); a gap inside, before and after the window, on the expiry day (outside) and after a
   cancel (outside); a label made at 23:59 UTC; a count row dated before the label's creation day (ignored); more
   than 100 labels for one app (chunking); two apps whose links never cross; cancelled, ended, paused and missing
   rows.
2. **Stats never pretend.** If `STATS` is unbound, or any stats or gaps read throws (the gaps read alone included),
   every row says "Stats unavailable" and no row says "Not opened yet"; the links, cancel and make actions still
   work. Each raw `counts` row is validated before aggregation: `day` matches `^\d{4}-\d{2}-\d{2}$`; `opens` and
   `previews` are non-negative safe integers; `last_seen` is NULL exactly when `opens = 0`, otherwise a non-negative
   safe integer no later than now; running totals stay safe integers. One bad row makes that link's row "Stats
   unavailable" (not the whole page). Evidence: fault tests through the fake's failing-statement wrapper (counts read,
   gaps read, registry id read) and planted rows: a real-valued count (`1e309`), a string count, `opens > 0` with
   NULL `last_seen`, a future `last_seen`, a bad `day`, and a valid preview-only row (stays valid).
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
   via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule, 1-40
   characters), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>"
   (and the client's `words()` gets an explicit `register` branch; its default branch, for any kind it does not
   know, shows the raw canonical action instead of falling through to "Un-pause every link").
   Order across the two databases, as C4c's: the authorization batch's one completion statement is an upsert into
   `app_names` (`INSERT ... SELECT ... WHERE <guard> ON CONFLICT(app) DO UPDATE SET name = excluded.name,
   state = 'pending', claim = excluded.claim, created_at = excluded.created_at`), which changes exactly one row
   whether the app is new or not (the one-row rule of src/dash-passkeys.mjs); then `INSERT INTO apps (app) VALUES
   (?) ON CONFLICT DO NOTHING` in the registry; then `state 'applied'`. **Re-registering is "rename and re-apply"**:
   it sets the display name and re-inserts the registry row if a restore removed it; there is no "Already
   registered" answer. `applyPending` re-applies pending registrations on load, but only those younger than 10
   minutes (the mint bound); an older pending one is marked `void` and the page says "Registration not confirmed --
   register again". An `applied` row whose app is missing from the registry is shown "Not in the link list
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
   `insertAdjacentHTML`, `document.write`, `eval` or `new Function`, and that every `el()` attribute value is a
   literal or a fixed-set value (no database value reaches `setAttribute`); a static test asserts no dashboard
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
- **Schema:** `schema/labels.sql` gains `app_names` (app PK, name CHECK 1-40, state pending/applied, claim,
  created_at). Nothing is deployed, so the schema file is the migration; C7 creates the databases from these files.
- **Bindings:** reads `STATS` (already planned for the dashboard: plan 2.1, checker live set). No new binding; no
  releases binding (decision 32363509); the checker's expected dashboard set is unchanged.
- **Deploy path:** none in C5; both Workers stay inert; C7's workflow change makes them real (the C4 transition note
  stands: the pinned workflow refuses until C7's pins).
- **Rollback lever:** git revert of the C5 merge; no state exists.
- **Dependencies:** none new.

### 3.2 Standards

Rules: cross-model-review-security-architecture (Codex before Defined and before the merge ask),
public-repo-no-identifiers, size-gates, never-commit-secrets, build-and-tests-before-done, verify-before-done,
mockup-first-ui (mockup v2 approved; the row and definitions wording changes are provisional picks, section 8).
Principles: Lean (no stats history view, no charts), Traceable, DRY (the one duplicated app rule is pinned equal by a
test, so the gate stays unchanged), Native-first (no new package). Project contracts (with the plan text decision 32363509 changes, section 9): plan 2.1 bindings, 2.4 (text-only rendering, CSP, metadata validation), 2.10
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
register sheet, menu item, `words()` branches, definitions 25-30; schema 8. **Total about 165-205.** At or past the
200-line gate. **Proposed split (for Ben; not applied):** C5a views (outcomes 1-3, 5, 6, 8's views part; about
110-130, read-only) and C5b register an app (outcome 4, 7, 8's register part; about 55-75, a new access-widening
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
outcome 5. Paused rows: "Paused · opened 9 times"; cancelled: "Cancelled · opened 4 times" (the mockup's "Cancelled
20 Nov" needs a cancel date the journal holds as `created_at`; shown when known).

## 7. Captures

Open captures on epic ac2d3da0: b19a0ce0 (clean steady-state release) -- left: deploy workflow, not this card.
Gap found here, not captured yet: the plan's per-app pause (2.3.5, T6: "until Ben pauses the app") has no route or
screen in C4 or C5; the global pause covers the emergency. Proposed as a capture for the coordinator to file.
Out of scope, stated: removing an app (renaming is re-registering, outcome 4).

## 8. Ben moments

1. **C5-V, the version source: answered.** Ben, signed page answer 86530ee5 on item 0c24182a, option B, "Leave the
   version off (recommended)"; recorded as decision 32363509. Nothing left to ask.
2. **Provisional picks (picks digest, not blocking):** the row wording of outcome 1 for every row kind (days
   active added to the mockup's rows, as outcome 6 requires; "· 2 previews" when previews > 0; ended and cancelled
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
- Codex review of this refinement: not yet run (Codex out of usage until about 05:24 UTC 2026-11-29); bundle at
  docs/reviews/REVIEW-codex-C5-refine-r1-bundle.md.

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

## Part B: the r1 review (REVIEW-fable-C5-refine-r1.md)

# Review: C5 refinement v2 (share links dashboard views), round r1

Reviewed `docs/reviews/C5-refine-design.md` v2 (the bundle's Part A matches the file at 3f67969) against the live code in worktree `share-links-refine-c5`. Read-only; no tests were run. Decision 32363509 is taken as settled and not re-argued.

Builder claims I tested and found true:
- **S5:** an unregistered app is denied (`src/gate-auth.mjs:38`, `!r.app`), and a registered app with no pointer gets "being updated" (`src/serve.mjs:25,44-62`).
- **Checker set:** the dashboard's expected bindings are labels/registry/stats.
- **Section 1:** no dashboard code reads `STATS`, and `mean()` lacks "Last seen" (`src/dash-client.mjs:172-176`).
- **Harness:** the fake has the fault hooks the evidence relies on (`test/fake-d1.mjs:4,39,44`).

## Findings

| # | Class | Finding | Reason | Suggested fix |
|---|---|---|---|---|
| 1 | fix-now | **The register state machine in outcome 4 cannot be built as written.** | `authorizeAction` succeeds only if the completion statement changes exactly one row (`src/dash-passkeys.mjs:89`). With `app_names.app` as primary key (3.1), a second register either throws, rolling back the batch and leaving the challenge unused (`:83-88`, answer `not_confirmed`), or changes zero rows (`refused`, challenge consumed). Neither gives "Already registered", and "changes neither database" is false once a challenge is consumed. The restore path ("register again") hits the same key conflict on the surviving `applied` row. "Already registered" is a fact held in the registry, which the LABELS batch cannot see. The restored-row behaviour has no evidence line, and "Not proven here" excludes restore. | Specify one of: (a) an upsert completion (`ON CONFLICT(app) DO UPDATE SET name, state='pending', claim`) with re-register defined as "rename and re-apply", "Already registered" dropped, registry insert staying `ON CONFLICT DO NOTHING`; or (b) a pre-challenge read that refuses when both databases hold the app, with the race stated. Either way, add tests for: second register; register over an `applied` row whose registry row is gone; the "Not in the link list" row. |
| 2 | fix-now | **A label with no registry link would read "Not opened yet".** | Outcome 1 joins `labels.token_hash` to registry `links.id` to `counts.link_id`. After a registry restore, a label stays `shown` while its link row is gone, so it has no id and no counts. Outcome 2 covers only `STATS` unbound, a throwing read, or bad values. This is the S3 harm (an outage read as "never opened") arriving through the S2 scenario. The row also still shows "active" from `overview()` (`src/dash-links.mjs:115-116`), though the gate denies it. | State that a shown label with no registry link gets "Stats unavailable" (or "Link missing (restored?)") and never "Not opened yet". Add that test. Note on C4d that such rows are its reconcile input. |
| 3 | fix-now | **Outcome 2's validation rule contradicts the schema and outcome 1, and does not say where it runs.** | `last_seen` is NULL by design on a preview-only day (`schema/stats.sql:8`; `src/stats.mjs:45`). "A `last_seen` that is not [a non-negative safe integer] makes that row Stats unavailable" would mark preview-only links unavailable, while outcome 1 requires "Not opened yet" with previews apart. If sums are done in SQL, a planted bad row disappears into `SUM`/`MAX`: `"1e309"` becomes a real infinity that passes `CHECK (opens >= 0)`, and `JSON.stringify` turns it into `null`. | Validate each raw `counts` row in JS before aggregating. Rule: `opens` and `previews` are non-negative safe integers; `last_seen` is NULL exactly when `opens = 0`, otherwise a non-negative safe integer no later than now; `day` matches `^\d{4}-\d{2}-\d{2}$`; totals stay safe integers. Add tests for a NULL `last_seen` on a preview-only day, `opens > 0` with NULL `last_seen`, and a real-valued count. |
| 4 | refinement gap | **The stats query plan across three databases is unspecified.** | No SQL join is possible: ids come from REGISTRY, then counts from STATS. Cancelled links accumulate, so an `IN (...)` list can pass D1's bound-parameter limit (100 per statement, from memory). That would throw and, per outcome 2, blank every row. Reading the whole `counts` table would grow without bound. | State the plan: ids by token hash in chunks, counts by `link_id` in chunks with `day >=` the earliest creation day, and one `gaps` read. Add a test with more than 100 labels for one app, and one where two apps' links do not cross. |
| 5 | refinement gap | **Paused, cancelled and ended rows show only "opened N times".** | O6 is "opens, days active, last seen" per link. Section 6 drops days, last seen, previews and the "may be incomplete" tag on those rows. The mockup is the UI contract, so this may be intended, but the card does not say so. Zero-opens wording for those rows is also unspecified. | State the choice. At minimum keep "may be incomplete" and "Stats unavailable" on every row kind and define the zero-opens text. Add it to the picks digest if days and last seen are dropped. |
| 6 | refinement gap | **Outcome 4 does not assert the confirm text, and the client's default would mislabel it.** | `words()` falls through to "Un-pause every link" for any unknown kind (`src/dash-client.mjs:89`). A missed branch would show Ben a false description of a signed action. | Add a browser assertion that the sheet reads "Register <app> as <name>". Make the default branch refuse or show the raw action. |
| 7 | refinement gap | **Decision 32363509 is carried out correctly in substance but not completely in text.** | Verified: no binding, no number, checker set unchanged, S7 controls, mockup line amended, sections 5 and 9 reworded. Leftovers: 3.2 still says "DRY (one app rule, one version rule)" and "2.4 (… metadata validation)" from v1. Section 9 omits that plan 2.4's name regex (`^[0-9A-Za-z._-]{1,40}$`) is replaced by the gate app rule, that M1's Observed text ("Catalog version per app…") needs rewording, and that 2.10's "Add app" is now "Register an app". | Remove the stale 3.2 phrases and add the three items to section 9. |
| 8 | drift | **The size estimate (140-175) looks optimistic.** | Not itemised: display-name merge and invalid-app rows in `overview`; the restored and pending app rows; a relative-time formatter; previews, plurals and tags; the "Cancelled 20 Nov when known" date (an extra journal field); the `words()` branch; chunked queries (finding 4); row validation (finding 3). `src/dash-client.mjs` is already 194 dense lines and `src/dash-links.mjs` 121. My estimate is 190-230. The two halves also differ in risk: read-only views versus a new access-widening owner action. | Split now into C5a (outcomes 1-3, 5, 6) and C5b (register, outcomes 4, 7), each with its own review, instead of waiting for the 200-line trip at Start. |
| 9 | drift | **The "shared app rule module both import" edits gate code.** | `src/gate-auth.mjs:9` would change, making C5 a gate change; M4, M5, M6 and M10 are read "each gate change" and the gate's code hash moves. The dashboard already has its own copy (`src/dash-links.mjs:13`). | Leave the gate untouched. Add a test that the two regex sources are equal. |
| 10 | refinement gap | **The static tests for outcomes 3 and 6 leave gaps.** | The import-graph test names only `serve.mjs` and `gate.mjs`. Importing `src/stats.mjs` (for `utcDay`) would bring the gate's write SQL (`:43-47`) into a Worker whose stats binding is "read" by restraint only (plan 2.1). The client test bans `innerHTML` and similar, but `el()` passes any prop to `setAttribute` (`src/dash-client.mjs:11-14`). Outcome 6 validates app names "read from the registry" only, not `app_names.app` from LABELS. | Forbid `gate-auth.mjs` and `stats.mjs` in the dashboard graph. Assert no `INSERT/UPDATE/DELETE` reaches `env.STATS` and no source mentions `RELEASES`. Assert no data-derived attribute values in the client. Validate `app_names.app` with the same rule and add it to the hostile-plant list. |
| 11 | later | **The S2 residual is understated.** | Re-making lost links on the day of a restore is the most likely case. A reused `INTEGER PRIMARY KEY` id (`schema/registry.sql:16`) then mixes the old link's same-day opens into the new link's total for good, not for "that one day". Not reachable today: restore is C4d and nothing is deployed. | Put a dated note on the C4d card. Candidates for C4d: fence stats by generation, or mark the first post-restore day "may be incomplete" for links made that day. |
| 12 | later | **A pending registration is re-applied on every load with no age limit.** | A mint is voided after 10 minutes (`src/dash-links.mjs:16,79-88`); a register would widen the registry whenever it next succeeds, including after C4d's close-for-restore. Harm is low because access still needs a minted link. | Add a stale bound mirroring mints. When building after C4d, make register honour the closed and generation state as mint does. |
| 13 | later | **The gap window is slightly too wide.** | `expires_at` is the UTC midnight after the last active day (`src/dash-links.mjs:18`), so "min(end day, today)" includes a day with no active time. Cancelled links keep collecting gap days until expiry. This errs on the conservative side. | Use `expires_at - 1 ms` for the end day and the cancel journal date for cancelled links, or state the over-marking. |
| 14 | later | **No way to rename or remove an app.** | A typo in the display name is permanent unless finding 1 takes fix (a). `apps.paused` stays unwritable (already captured in section 7). | State it as out of scope, or take fix (a). |

Checked with no finding:
- **Authorization:** register goes through the same Access, Origin, user-verified challenge path as other actions (`src/dashboard.mjs:44-63`); `valid()` runs before any challenge (`src/dash-passkeys.mjs:29`).
- **Cross-database order:** LABELS first, then registry, then `applied` matches C4c.
- **M10:** the display name lives only in LABELS (including `action_challenges.action`) and authenticated responses; the gate's only registry read (`src/d1-registry.mjs:4-9`) selects no name.
- **T14:** rendering is text-only under `script-src 'self'`, which also blocks inline handlers and `javascript:` URLs.
- **Definitions:** opens, days active (distinct UTC days with opens > 0) and last seen (max) match plan section 1, given finding 3.

## Does the evidence plan show the outcomes will be met?

Partly.

- **Met as planned:** outcome 3 (no release storage, no number), outcome 5 (definitions), outcome 7 (M10) and outcome 8 (integration).
- **Outcome 1 (stats rows):** needs tests for a label with no registry link, a NULL `last_seen` on a preview-only day, more than 100 links, no crossing between apps, creation at 23:59 UTC, and a gap on the expiry day.
- **Outcome 2 (never pretend):** needs the missing-link case, a failure of the `gaps` read alone (must not show clean numbers), and row validation before aggregation.
- **Outcome 4 (register):** the evidence cannot pass as written because the specified behaviour conflicts with the one-row completion pattern. Missing: a second register, register after the registry row is lost, the restored row's rendering, the confirm sheet's text, and a stale pending registration.
- **Outcome 6 (T14):** needs `app_names.app` planted hostile and the wider static checks in finding 10.
- **Measures (section 5):** adequate once the M1 wording item in finding 7 is listed.

Ready to Define C5: no
Open fix-now count: 3 (findings 1, 2, 3)

## Part C: diff v2 (3f67969) -> v3 of the refinement

```diff
diff --git a/docs/reviews/C5-refine-design.md b/docs/reviews/C5-refine-design.md
index d026cf5..342c3a5 100644
--- a/docs/reviews/C5-refine-design.md
+++ b/docs/reviews/C5-refine-design.md
@@ -1,10 +1,12 @@
-<!-- Refinement of card C5 (Brain task eb3fb448), share links dashboard views, epic ac2d3da0. v2, 2026-11-29.
+<!-- Refinement of card C5 (Brain task eb3fb448), share links dashboard views, epic ac2d3da0. v3, 2026-11-29.
+v3 answers the Fable r1 review (REVIEW-fable-C5-refine-r1.md: 3 fix-now, 6 gaps, 2 drift, 4 later; section 10),
+reviewed under Ben's one-action exception recorded on the card (exception_2026_11_29).
 v2 folds in Ben's answer to call C5-V: decision 32363509 (signed page answer 86530ee5 on item 0c24182a, option B,
 "Leave the version off (recommended)"): no releases binding on the dashboard, no version number shown. v1 c5b14d2.
 Written against share-links build/c4e @65c881c (stacked: build/c4 b1fbcbf, build/c4b 0c91e37, build/c4c 9bc7d93),
 main @06afbd9 (C3a-2 checker merged), and studio-os spec/share-links-plan-v5 (plan v5 + v5.1). Not yet reviewed by
 another model family; the card cannot be Defined before that review aligns. -->
-# C5 refinement: dashboard views (v2)
+# C5 refinement: dashboard views (v3)
 
 Card C5 (eb3fb448), kind build, epic ac2d3da0, launched by Ben's plan approval (L1 453d8a3a). Plan v5 sections used: 1
 (O1, O6, O9; M1, M6, M9, M10; the Open / Day active / Last seen / Completeness definitions), 2.1, 2.4, 2.10, 4 (T13,
@@ -42,38 +44,64 @@ each labelled with its browser. C5 deploys nothing.
 
 1. **Per-link stats in the rows.** `overview(env, app)` returns, for each shown label row of that app: `opens`
    (sum), `days` (count of distinct UTC days with opens > 0), `previews` (sum), `last_seen` (max of `last_seen`),
-   `incomplete` (true when any `gaps.day` lies between the label's UTC creation day and min(its end day, today)).
-   Join: `labels.token_hash` -> registry `links.id` -> `counts.link_id`, only counts with `day >=` the label's UTC
-   creation day (section 4, S2). Rows read: "Not opened yet · ends 12 Dec"; "Opened 23 times on 5 days · last 2h
-   ago" with the "may be incomplete" tag; paused and cancelled rows keep their state text and add "opened N times"
-   (mockup v2). Evidence: tests seed counts and gaps and assert the JSON and the rendered text for: no counts; opens
-   on several days; previews only (still "Not opened yet"; previews shown apart); a gap inside, before and after the
-   link's window; a count row dated before the label's creation day (ignored); cancelled and ended links.
-2. **Stats never pretend.** If `STATS` is unbound or a stats read throws, every row says "Stats unavailable" and no
-   row says "Not opened yet"; the links, cancel and make actions still work. A count value that is not a
-   non-negative safe integer, or a `last_seen` that is not one, makes that row "Stats unavailable". Evidence: fault
-   tests through the fake's failing-statement wrapper and planted bad rows.
+   `incomplete` (true when any `gaps.day` lies in the link's window: from the label's UTC creation day to the
+   earliest of the UTC day of `expires_at - 1 ms`, the UTC day of its cancel journal entry, and today).
+   **Query plan** (no join crosses databases): (a) the app's shown labels from `LABELS`; (b) registry
+   `SELECT id, token_hash FROM links WHERE token_hash IN (...)` in chunks of at most 50 bound values; (c) stats
+   `SELECT link_id, day, opens, previews, last_seen FROM counts WHERE day >= ? AND link_id IN (...)` in chunks of at
+   most 50, `day >=` the earliest creation day among them; (d) one `SELECT day FROM gaps WHERE day >= ?`. Raw rows are
+   validated in JS (outcome 2) and aggregated in JS, never by SQL `SUM`/`MAX`; a count row dated before its own
+   label's UTC creation day is ignored (S2). **A shown label with no registry link** (after a restore) gets state
+   `missing`, no numbers, and reads "Link missing (restored?)"; it is never "active" and never "Not opened yet".
+   **Row text, every row kind** (provisional wording, section 8): an active or paused link with opens: "Opened 23
+   times on 5 days · last 2h ago" (paused prefixed "Paused · "), plus "· 2 previews" when previews > 0; with none:
+   "Not opened yet · ends 12 Dec"; ended and cancelled: "Ended 12 Dec · opened 4 times on 2 days" / "Cancelled ·
+   never opened" (the cancel date when the journal entry holds it); the "may be incomplete" tag and "Stats
+   unavailable" apply to every row kind. Evidence: tests seed counts and gaps and assert the JSON and the rendered
+   text for: no counts; opens on several days; previews only on a day (NULL `last_seen`, still "Not opened yet",
+   previews shown apart); a gap inside, before and after the window, on the expiry day (outside) and after a
+   cancel (outside); a label made at 23:59 UTC; a count row dated before the label's creation day (ignored); more
+   than 100 labels for one app (chunking); two apps whose links never cross; cancelled, ended, paused and missing
+   rows.
+2. **Stats never pretend.** If `STATS` is unbound, or any stats or gaps read throws (the gaps read alone included),
+   every row says "Stats unavailable" and no row says "Not opened yet"; the links, cancel and make actions still
+   work. Each raw `counts` row is validated before aggregation: `day` matches `^\d{4}-\d{2}-\d{2}$`; `opens` and
+   `previews` are non-negative safe integers; `last_seen` is NULL exactly when `opens = 0`, otherwise a non-negative
+   safe integer no later than now; running totals stay safe integers. One bad row makes that link's row "Stats
+   unavailable" (not the whole page). Evidence: fault tests through the fake's failing-statement wrapper (counts read,
+   gaps read, registry id read) and planted rows: a real-valued count (`1e309`), a string count, `opens > 0` with
+   NULL `last_seen`, a future `last_seen`, a bad `day`, and a valid preview-only row (stays valid).
 3. **Catalog shows names, and the release line carries no number.** Home lists each registered app by its display
    name (fallback: its short name) with its active-link count; the app page shows "Friends always get the newest
    release." with no version (decision 32363509). The dashboard reads no release storage: the router and every
    module it imports never touch a `RELEASES` (or any KV) binding. Evidence: the overview and every route run with an
    env whose `RELEASES` is a Proxy that throws on any access, and pass; a static test asserts the dashboard's import
-   graph does not include src/serve.mjs or src/gate.mjs; the WebKit and Chromium screenshots show the line without a
+   graph (from src/dashboard.mjs) includes none of src/serve.mjs, src/gate.mjs, src/gate-auth.mjs, src/stats.mjs;
+   no dashboard source mentions `RELEASES`; the WebKit and Chromium screenshots show the line without a
    number.
 4. **Register an app.** Menu > "Register an app" opens the mockup's sheet ("Adds a finished static app to your
    list.", Short name, Name, Register). It is an owner action `register` with fields `[app, name]` (canonical action
    via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule, 1-40
-   characters), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>".
-   Order across the two databases, as C4c's: the authorization batch writes an `app_names` row (`app`, `name`,
-   `state 'pending'`, claim) in `LABELS`; then `INSERT INTO apps (app) VALUES (?) ON CONFLICT DO NOTHING` in the
-   registry; then `state 'applied'`. `applyPending` re-applies pending registrations on every load (idempotent). A
-   second registration of a registered app answers "Already registered" and changes neither database. An
-   `app_names` row whose app is missing from the registry after a restore is shown "Not in the link list (restored?)
-   -- register again"; it is never re-registered automatically (re-widening access after a restore is Ben's tap).
-   Evidence: happy path; replay, changed action, other Access session, no UV, expired challenge (Stage C rows for
-   the new action, same table as C4a-C4c); a registry failure leaves "pending" and the next load applies it; a lost
-   acknowledgement; a bad short name refused before any challenge; the gate then authorizes a minted link for the
-   new app (real gate code over the same registry).
+   characters), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>"
+   (and the client's `words()` gets an explicit `register` branch; its default branch, for any kind it does not
+   know, shows the raw canonical action instead of falling through to "Un-pause every link").
+   Order across the two databases, as C4c's: the authorization batch's one completion statement is an upsert into
+   `app_names` (`INSERT ... SELECT ... WHERE <guard> ON CONFLICT(app) DO UPDATE SET name = excluded.name,
+   state = 'pending', claim = excluded.claim, created_at = excluded.created_at`), which changes exactly one row
+   whether the app is new or not (the one-row rule of src/dash-passkeys.mjs); then `INSERT INTO apps (app) VALUES
+   (?) ON CONFLICT DO NOTHING` in the registry; then `state 'applied'`. **Re-registering is "rename and re-apply"**:
+   it sets the display name and re-inserts the registry row if a restore removed it; there is no "Already
+   registered" answer. `applyPending` re-applies pending registrations on load, but only those younger than 10
+   minutes (the mint bound); an older pending one is marked `void` and the page says "Registration not confirmed --
+   register again". An `applied` row whose app is missing from the registry is shown "Not in the link list
+   (restored?) -- register again"; it is never re-registered automatically (re-widening access after a restore is
+   Ben's tap). Evidence: happy path; a second register (renames, one row, challenge consumed, registry unchanged);
+   register over an `applied` row whose registry row is gone (re-inserted); the "Not in the link list" row; a
+   pending registration older than 10 minutes (voided, not applied); replay, changed action, other Access session,
+   no UV, expired challenge (Stage C rows for the new action, same table as C4a-C4c); a registry failure leaves
+   "pending" and the next load applies it; a lost acknowledgement; a bad short name refused before any challenge;
+   the confirm sheet's text in Chromium; the gate then authorizes a minted link for the new app (real gate code
+   over the same registry).
 5. **Definitions page.** Adds "Last seen: the time of the latest open, not of any file the app loads." and, under
    "May be incomplete", "If even that failure could not be written down, nothing here can show it." Days are counted
    in UTC (kept). Wording is a provisional pick (section 8).
@@ -81,12 +109,15 @@ each labelled with its browser. C5 deploys nothing.
    (src/dash-client.mjs `el()`), never `innerHTML`; the dashboard CSP stays `script-src 'self'` with no inline
    script. No release metadata reaches the dashboard at all (outcome 3); the untrusted inputs left are app names,
    display names and stats values. The server validates every app name read from the registry (gate app rule) before returning it; a row
-   that fails is returned as `{app: null, invalid: true}` and shown "Invalid app name" with no actions. Evidence:
+   that fails is returned as `{app: null, invalid: true}` and shown "Invalid app name" with no actions; the same
+   rule checks `app_names.app` read from `LABELS`, and the display name is checked with the label rule on read. Evidence:
    hostile values planted directly in each store (bypassing the write rules): an app name `<img src=x
-   onerror=...>` in `apps`, a display name with HTML or `</script>`, a count of
+   onerror=...>` in `apps` and in `app_names.app`, a display name with HTML or `</script>`, a count of
    `"1e309"` -- each renders as literal or "invalid" text in both browsers, no `pageerror`, no dialog, no request
    other than the dashboard's own; a static test asserts the client source contains no `innerHTML`, `outerHTML`,
-   `insertAdjacentHTML`, `document.write` or `eval`.
+   `insertAdjacentHTML`, `document.write`, `eval` or `new Function`, and that every `el()` attribute value is a
+   literal or a fixed-set value (no database value reaches `setAttribute`); a static test asserts no dashboard
+   statement against `env.STATS` contains `INSERT`, `UPDATE`, `DELETE`, `REPLACE` or `CREATE`.
 7. **M10 holds.** Display names live only in `LABELS` and Ben's authenticated responses; never in the registry, the
    gate, a URL or a log (the C4 leak harness, extended to the new route and fields).
 8. **Final integration.** C4e's outcome 10 re-run includes the `register` action and the new overview fields; the
@@ -101,8 +132,8 @@ restore (C4d).
 
 - **Code:** flat `src/*.mjs` (the deploy job checks out nothing else). Server: `src/dash-links.mjs` (overview stats,
   `register` action, `applyPending` gains registrations) or a new `src/dash-views.mjs` if dash-links would pass about
-  160 lines; the gate's app rule is shared from one small module both import (DRY; the dashboard must not import
-  src/serve.mjs or src/gate.mjs, outcome 3). Client: `src/dash-client.mjs` (rows, release line, register sheet, menu
+  160 lines. The gate is not touched: the dashboard keeps its own copy of the app rule (src/dash-links.mjs `APP`)
+  and a test asserts its source equals the gate's (src/gate-auth.mjs), so C5 is not a gate change. Client: `src/dash-client.mjs` (rows, release line, register sheet, menu
   item, definitions).
 - **Schema:** `schema/labels.sql` gains `app_names` (app PK, name CHECK 1-40, state pending/applied, claim,
   created_at). Nothing is deployed, so the schema file is the migration; C7 creates the databases from these files.
@@ -118,9 +149,10 @@ restore (C4d).
 Rules: cross-model-review-security-architecture (Codex before Defined and before the merge ask),
 public-repo-no-identifiers, size-gates, never-commit-secrets, build-and-tests-before-done, verify-before-done,
 mockup-first-ui (mockup v2 approved; the row and definitions wording changes are provisional picks, section 8).
-Principles: Lean (no stats history view, no charts), Traceable, DRY (one app rule, one version rule), Native-first
-(no new package). Project contracts (with the plan text decision 32363509 changes, section 9): plan 2.1 bindings, 2.4 (text-only rendering, CSP, metadata validation), 2.10
-(registration after adoption), section 1 definitions; C4 refinement v5 3.1 (one guard per batch, claim pattern),
+Principles: Lean (no stats history view, no charts), Traceable, DRY (the one duplicated app rule is pinned equal by a
+test, so the gate stays unchanged), Native-first (no new package). Project contracts (with the plan text decision 32363509 changes, section 9): plan 2.1 bindings, 2.4 (text-only rendering, CSP, metadata validation), 2.10
+(registration after adoption), section 1 definitions; 2.4's text-only rendering and CSP (its release-metadata bullet now covers app and display names only); C4
+refinement v5 3.1 (one guard per batch, claim pattern),
 section 6 (UI contract, screens 1, 2 and 7 have C5 parts). Decisions relied on: 5713a8d9, 32363509, 737e70f6,
 466b348e. No
 project directives page was found for studio-os share links; the decisions above are read in their place.
@@ -134,8 +166,10 @@ project directives page was found for studio-os share links; the decisions above
 - **S2 Stats attributed to the wrong link after a registry restore:** D1 Time Travel rolls the registry back; a new
   link reuses an `INTEGER PRIMARY KEY` id whose old counts still sit in the (unrestored) stats database; harm: Ben
   sees another friend's opens. Control: counts dated before the label's creation day are ignored (outcome 1).
-  Residual, stated: a reused id whose old link was also counted on the new link's creation day still mixes that
-  one day. Noted for C4d (which owns restore and may instead fence stats by generation).
+  Residual, stated plainly: links re-made on the day of a restore are the likely case, and then the old link's
+  same-day opens stay mixed into the new link's totals for good. Not reachable before C4d and C7. A dated note on
+  the C4d card (d031bf78) proposes the fix there (fence stats by generation, or mark that first day "may be
+  incomplete"); missing-link rows (outcome 1) are also C4d's reconcile input.
 - **S3 Stats outage read as "never opened":** harm: Ben cancels or re-sends wrongly. Control: outcome 2.
 - **S4 Register by a stolen Access session:** past Access; stopped by the per-action UV assertion (C4a), Stage C rows
   in outcome 4.
@@ -149,11 +183,13 @@ project directives page was found for studio-os share links; the decisions above
 
 ### 3.4 Size
 
-Code lines, tests excluded (estimate): stats join and validation in overview 40-50; register action, `app_names`
-and its re-apply 30-40; shared app rule 5; client rows, release line, register sheet, menu item, definitions 55-70;
-schema 8. **Total about 140-175.** Under the 200-line gate, close to it. If the build measures past
-200 at Start, the split is C5a (stats and catalog, outcomes 1-3, 5-6) and C5b (register, outcome 4), each its own
-review; not proposed now.
+Code lines, tests excluded (estimate, re-itemised after r1 finding 8): chunked reads, row validation and JS
+aggregation 45-55; display names, invalid and missing rows in overview 15-20; register upsert, re-apply with the
+10-minute bound, restored rows 35-45; client rows for every kind, relative time, plurals and tags 35-45; release line,
+register sheet, menu item, `words()` branches, definitions 25-30; schema 8. **Total about 165-205.** At or past the
+200-line gate. **Proposed split (for Ben; not applied):** C5a views (outcomes 1-3, 5, 6, 8's views part; about
+110-130, read-only) and C5b register an app (outcome 4, 7, 8's register part; about 55-75, a new access-widening
+owner action), each with its own review before Defined; C5b depends on C5a. The reviewer recommends splitting now.
 
 ## 4. Epic outcomes moved and dependents
 
@@ -187,15 +223,18 @@ outcome 5. Paused rows: "Paused · opened 9 times"; cancelled: "Cancelled · ope
 Open captures on epic ac2d3da0: b19a0ce0 (clean steady-state release) -- left: deploy workflow, not this card.
 Gap found here, not captured yet: the plan's per-app pause (2.3.5, T6: "until Ben pauses the app") has no route or
 screen in C4 or C5; the global pause covers the emergency. Proposed as a capture for the coordinator to file.
+Out of scope, stated: removing an app (renaming is re-registering, outcome 4).
 
 ## 8. Ben moments
 
 1. **C5-V, the version source: answered.** Ben, signed page answer 86530ee5 on item 0c24182a, option B, "Leave the
    version off (recommended)"; recorded as decision 32363509. Nothing left to ask.
-2. **Provisional picks (picks digest, not blocking):** row wording "Opened 23 times on 5 days · last 2h ago" (days
-   active added to the mockup's row; outcome 6 requires it) and "· 2 previews" when previews > 0; the two
-   definitions lines of outcome 5.
-3. **The merge ask** (standard, with its link).
+2. **Provisional picks (picks digest, not blocking):** the row wording of outcome 1 for every row kind (days
+   active added to the mockup's rows, as outcome 6 requires; "· 2 previews" when previews > 0; ended and cancelled
+   rows show opens and days, not last seen); the two definitions lines of outcome 5.
+3. **The split proposal (section 3.4; drift, Ben's call):** split C5 into C5a views and C5b register now, or keep one
+   card and re-split only if Start measures it past 200. Recommend: split now (the halves differ in risk).
+4. **The merge ask** (standard, with its link).
 No credential, spending, deploy or passkey step.
 
 ## 9. Pending
@@ -204,7 +243,28 @@ No credential, spending, deploy or passkey step.
   and their current versions" -> reworded so the catalog lists apps and friends always get the newest release, with
   no version shown; M1's "B: Ben's dashboard at each sitting" and its "each sitting" read dropped (L stays); 2.4's
   "Release metadata is untrusted input" bullet narrowed to app names and labels (no release metadata reaches the
-  dashboard); T14 likewise.
+  dashboard); T14 likewise; plan 2.4's name regex `^[0-9A-Za-z._-]{1,40}$` is replaced by the gate's app rule
+  `^[a-z0-9-]{1,40}$` for short names (display names follow the label rule); M1's Observed text ("Catalog version
+  per app ...") is reworded to the gate's version read; 2.10's "Add app" is named "Register an app".
 - C4e part 2 and C4d (restore): C5 builds on C4e's router; its own build Start re-checks against their heads.
 - Codex review of this refinement: not yet run (Codex out of usage until about 05:24 UTC 2026-11-29); bundle at
   docs/reviews/REVIEW-codex-C5-refine-r1-bundle.md.
+
+## 10. Fable r1 findings and answers (REVIEW-fable-C5-refine-r1.md)
+
+| # | Class | Answer |
+|---|---|---|
+| 1 | fix-now | Outcome 4: upsert completion (one row either way); re-register = rename and re-apply; "Already registered" dropped; tests for a second register, a restored registry row, the "Not in the link list" row |
+| 2 | fix-now | Outcome 1: a shown label with no registry link is `missing`, "Link missing (restored?)", never active or "Not opened yet"; test; noted on C4d as reconcile input |
+| 3 | fix-now | Outcome 2: raw rows validated in JS before JS aggregation, with the stated rule (NULL `last_seen` exactly when opens = 0); tests listed |
+| 4 | gap | Outcome 1 query plan (chunks of 50, `day >=`, one gaps read); >100-label and two-app tests; gaps read failure in outcome 2 |
+| 5 | gap | Outcome 1 row text for every row kind; tag and "Stats unavailable" on all; wording in the picks digest |
+| 6 | gap | Outcome 4: confirm text asserted; `words()` default shows the raw action |
+| 7 | gap | 3.2 cleaned; section 9 gains the 2.4 regex, M1 Observed and 2.10 naming items |
+| 8 | drift | Re-estimated 165-205; split proposed to Ben (sections 3.4, 8.3), not applied |
+| 9 | drift | Gate untouched; the dashboard keeps its app rule, pinned equal by a test |
+| 10 | gap | Outcome 3 and 6 static tests widened (import graph, `RELEASES`, `setAttribute` values, STATS writes); `app_names.app` validated and planted |
+| 11 | later | S2 residual restated; dated note on C4d d031bf78 |
+| 12 | later | Taken now: 10-minute bound on pending registrations (outcome 4); honouring closed/generation noted for C4d |
+| 13 | later | Taken now: window ends at the UTC day of `expires_at - 1 ms` or the cancel date (outcome 1) |
+| 14 | later | Rename via re-register (finding 1 fix a); removal out of scope (section 7) |
```
