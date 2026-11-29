<!-- Refinement of card C5 (Brain task eb3fb448), share links dashboard views, epic ac2d3da0. v2, 2026-11-29.
v2 folds in Ben's answer to call C5-V: decision 32363509 (signed page answer 86530ee5 on item 0c24182a, option B,
"Leave the version off (recommended)"): no releases binding on the dashboard, no version number shown. v1 c5b14d2.
Written against share-links build/c4e @65c881c (stacked: build/c4 b1fbcbf, build/c4b 0c91e37, build/c4c 9bc7d93),
main @06afbd9 (C3a-2 checker merged), and studio-os spec/share-links-plan-v5 (plan v5 + v5.1). Not yet reviewed by
another model family; the card cannot be Defined before that review aligns. -->
# C5 refinement: dashboard views (v2)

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
   `incomplete` (true when any `gaps.day` lies between the label's UTC creation day and min(its end day, today)).
   Join: `labels.token_hash` -> registry `links.id` -> `counts.link_id`, only counts with `day >=` the label's UTC
   creation day (section 4, S2). Rows read: "Not opened yet · ends 12 Dec"; "Opened 23 times on 5 days · last 2h
   ago" with the "may be incomplete" tag; paused and cancelled rows keep their state text and add "opened N times"
   (mockup v2). Evidence: tests seed counts and gaps and assert the JSON and the rendered text for: no counts; opens
   on several days; previews only (still "Not opened yet"; previews shown apart); a gap inside, before and after the
   link's window; a count row dated before the label's creation day (ignored); cancelled and ended links.
2. **Stats never pretend.** If `STATS` is unbound or a stats read throws, every row says "Stats unavailable" and no
   row says "Not opened yet"; the links, cancel and make actions still work. A count value that is not a
   non-negative safe integer, or a `last_seen` that is not one, makes that row "Stats unavailable". Evidence: fault
   tests through the fake's failing-statement wrapper and planted bad rows.
3. **Catalog shows names, and the release line carries no number.** Home lists each registered app by its display
   name (fallback: its short name) with its active-link count; the app page shows "Friends always get the newest
   release." with no version (decision 32363509). The dashboard reads no release storage: the router and every
   module it imports never touch a `RELEASES` (or any KV) binding. Evidence: the overview and every route run with an
   env whose `RELEASES` is a Proxy that throws on any access, and pass; a static test asserts the dashboard's import
   graph does not include src/serve.mjs or src/gate.mjs; the WebKit and Chromium screenshots show the line without a
   number.
4. **Register an app.** Menu > "Register an app" opens the mockup's sheet ("Adds a finished static app to your
   list.", Short name, Name, Register). It is an owner action `register` with fields `[app, name]` (canonical action
   via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule, 1-40
   characters), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>".
   Order across the two databases, as C4c's: the authorization batch writes an `app_names` row (`app`, `name`,
   `state 'pending'`, claim) in `LABELS`; then `INSERT INTO apps (app) VALUES (?) ON CONFLICT DO NOTHING` in the
   registry; then `state 'applied'`. `applyPending` re-applies pending registrations on every load (idempotent). A
   second registration of a registered app answers "Already registered" and changes neither database. An
   `app_names` row whose app is missing from the registry after a restore is shown "Not in the link list (restored?)
   -- register again"; it is never re-registered automatically (re-widening access after a restore is Ben's tap).
   Evidence: happy path; replay, changed action, other Access session, no UV, expired challenge (Stage C rows for
   the new action, same table as C4a-C4c); a registry failure leaves "pending" and the next load applies it; a lost
   acknowledgement; a bad short name refused before any challenge; the gate then authorizes a minted link for the
   new app (real gate code over the same registry).
5. **Definitions page.** Adds "Last seen: the time of the latest open, not of any file the app loads." and, under
   "May be incomplete", "If even that failure could not be written down, nothing here can show it." Days are counted
   in UTC (kept). Wording is a provisional pick (section 8).
6. **No script from data (T14).** Every value from any database or KV is rendered with `textContent`/`append`
   (src/dash-client.mjs `el()`), never `innerHTML`; the dashboard CSP stays `script-src 'self'` with no inline
   script. No release metadata reaches the dashboard at all (outcome 3); the untrusted inputs left are app names,
   display names and stats values. The server validates every app name read from the registry (gate app rule) before returning it; a row
   that fails is returned as `{app: null, invalid: true}` and shown "Invalid app name" with no actions. Evidence:
   hostile values planted directly in each store (bypassing the write rules): an app name `<img src=x
   onerror=...>` in `apps`, a display name with HTML or `</script>`, a count of
   `"1e309"` -- each renders as literal or "invalid" text in both browsers, no `pageerror`, no dialog, no request
   other than the dashboard's own; a static test asserts the client source contains no `innerHTML`, `outerHTML`,
   `insertAdjacentHTML`, `document.write` or `eval`.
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
  160 lines; the gate's app rule is shared from one small module both import (DRY; the dashboard must not import
  src/serve.mjs or src/gate.mjs, outcome 3). Client: `src/dash-client.mjs` (rows, release line, register sheet, menu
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
Principles: Lean (no stats history view, no charts), Traceable, DRY (one app rule, one version rule), Native-first
(no new package). Project contracts (with the plan text decision 32363509 changes, section 9): plan 2.1 bindings, 2.4 (text-only rendering, CSP, metadata validation), 2.10
(registration after adoption), section 1 definitions; C4 refinement v5 3.1 (one guard per batch, claim pattern),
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
  Residual, stated: a reused id whose old link was also counted on the new link's creation day still mixes that
  one day. Noted for C4d (which owns restore and may instead fence stats by generation).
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

Code lines, tests excluded (estimate): stats join and validation in overview 40-50; register action, `app_names`
and its re-apply 30-40; shared app rule 5; client rows, release line, register sheet, menu item, definitions 55-70;
schema 8. **Total about 140-175.** Under the 200-line gate, close to it. If the build measures past
200 at Start, the split is C5a (stats and catalog, outcomes 1-3, 5-6) and C5b (register, outcome 4), each its own
review; not proposed now.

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

## 8. Ben moments

1. **C5-V, the version source: answered.** Ben, signed page answer 86530ee5 on item 0c24182a, option B, "Leave the
   version off (recommended)"; recorded as decision 32363509. Nothing left to ask.
2. **Provisional picks (picks digest, not blocking):** row wording "Opened 23 times on 5 days · last 2h ago" (days
   active added to the mockup's row; outcome 6 requires it) and "· 2 previews" when previews > 0; the two
   definitions lines of outcome 5.
3. **The merge ask** (standard, with its link).
No credential, spending, deploy or passkey step.

## 9. Pending

- The plan text decision 32363509 changes, for the next plan version (not edited by this card): O1 "lists his apps
  and their current versions" -> reworded so the catalog lists apps and friends always get the newest release, with
  no version shown; M1's "B: Ben's dashboard at each sitting" and its "each sitting" read dropped (L stays); 2.4's
  "Release metadata is untrusted input" bullet narrowed to app names and labels (no release metadata reaches the
  dashboard); T14 likewise.
- C4e part 2 and C4d (restore): C5 builds on C4e's router; its own build Start re-checks against their heads.
- Codex review of this refinement: not yet run (Codex out of usage until about 05:24 UTC 2026-11-29); bundle at
  docs/reviews/REVIEW-codex-C5-refine-r1-bundle.md.
