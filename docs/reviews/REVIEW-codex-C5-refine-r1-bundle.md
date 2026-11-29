# Codex review bundle: C5 refinement r1 (share links dashboard views), refinement v2

You are the other-family reviewer (instruction.cross-model-review-security-architecture; playbook.sprint step 3 classes).
Review the refinement in Part A against the plan excerpts and the live code in Parts B-C. It is a refinement, not a
build: there is no diff yet. Sort every finding as fix-now / later / drift / refinement gap, each with its reason:
- fix-now: the refinement would not deliver its outcomes, breaks a plan decision, standard or guarded threat, or
  introduces a reachable threat.
- later: real but not reachable or harmful here today.
- drift: the card grows past its Fit (size, scope, new machinery).
- refinement gap: the card missed something that matters.

Settled by Ben and not to be re-argued (decision 32363509, his signed page answer 86530ee5 on item 0c24182a, option B
"Leave the version off (recommended)"): the dashboard gets no releases KV binding; the app page says "Friends always
get the newest release" with no number; plan outcome 1 and M1's dashboard read are reworded; the checker's expected
dashboard bindings stay labels/registry/stats. Review whether the refinement carries that decision out correctly and
completely; the plan excerpts below are the pre-decision text, which the refinement's section 9 lists for change.

Check especially: XSS and validation of what still reaches the dashboard (T14); stats correctness against the section
1 definitions (open, day active, last seen, completeness/gaps); the stats-to-link join across three databases and
after a registry restore; the register action's cross-database ordering and authorization; M10 (labels and display
names never reach the gate); the honesty of the size estimate. Builder statements without a source are claims to test.
End with: "Ready to Define C5: yes/no" and the open fix-now count.

## Part A: the refinement (docs/reviews/C5-refine-design.md v2)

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

## Part B: plan v5 excerpts (sections 1, 2.1, 2.4, 2.10, 4; pre-decision 32363509 text)

## 1. Problem, outcomes, measures

**Problem.** Ben can share a studio app only on his tailnet (door 1). Friends off the tailnet cannot play, and each app
would need its own sharing setup.

**The nine outcomes (Ben, 2026-11-26, "Agreed on outcomes and both tensions and your recos on them"; record 573c1758,
verbatim):**
1. Catalog: one studio app on Ben's phone lists his apps and their current versions.
2. Hand out: pick an app, type a label, pick days; get a link to send.
3. Always current: every link opens that app's newest release; new releases reach live links automatically.
4. Control: revoke or renew any link in one tap; a revoke stops new requests within about a minute.
5. Friends need nothing: no account; one open keeps them in on that phone until the link expires.
6. Stats per link: opens, days active, last seen, counted at the gate.
7. Only Ben holds the keys: the app is behind his sign-in; no agent can make links, change the gate or open a public
   address on its own; a gate change goes live only on his tap.
8. Studio-safe: friends' traffic runs on Cloudflare, never the c-box; shared copies cannot reach anything of the studio.
9. Any app: adding an app to the catalog is one registration step; Beat-em first.

**Tensions settled:** (a) D-77 outcome 5 ("nothing is sent back to us"): stats come only from the gate counting link
opens; nothing from inside the game or a run is collected. (b) D-77 outcome 2 ("We store no names, emails or phone
numbers"): a label is Ben's private note, kept only in his dashboard, never in the shared copy or in Cloudflare's
request logs.

**Definitions used by the measures.**
- **Open**: an authorized request for an app's entry page (`/a/<app>/`) that the browser marks as a page load
  (`Sec-Fetch-Dest: document`) and as arriving from outside the app (`Sec-Fetch-Site: none` or `cross-site`), from a
  user agent not on the link-preview list (iMessage, WhatsApp, Slack, Facebook, Telegram, Discord, X preview fetchers;
  list kept in the gate's code). Asset requests are never opens; a release reloading or navigating its own page is
  never an open; every return visit from outside the app is. A preview fetch is counted separately as "preview" and
  never as an open. (v5: the `Sec-Fetch-Site` clause is item 466b348e option A, applied 2026-11-27 after Ben's signed
  note "I want to know not only new sessions or users but when people use it repeatedly"; C1b ships it as
  `OPEN_RULE=fetch-site`; Ben may overrule. Preview-fetcher header behaviour is proven in C7/C8.)
- **Day active**: a UTC calendar day with at least one open. The dashboard says "days are counted in UTC".
- **Last seen**: the time of the latest open (not of any asset request).
- **Completeness**: counts are a lower bound. If the gate cannot write a count it still serves the friend, and records a
  "gap" for that day in the stats database when it can; the dashboard marks days with gaps "may be incomplete" and says
  plainly that a failure to record the gap itself cannot be shown.

**Evidence classes**: **F** fixture (local tests with fakes), **L** live automated (the c-box checker, no dashboard or
label access), **B** Ben-only observation (his phone, his dashboard).

| # | Outcome | Observed | Class, source | Target / rule | Read |
|---|---|---|---|---|---|
| M1 | O1 | Catalog version per app equals the publisher's last completed release | L: checker reads the gate's public `/a/<app>/version` (version id only, behind a canary cookie); B: Ben's dashboard at each sitting | match | each release; each sitting |
| M2 | O2 | One form + one Face ID yields a link that opens on a second device | B, at go-live | holds first time | go-live; dashboard changes |
| M3 | O3 | After a release completes, a canary page load serves only the new version's files | L: checker from the c-box; F: eventually-consistent KV fake proves no mixed release in one page load | within 2 min; never mixed. Limit: L sees one Cloudflare location | each release |
| M4 | O4 | Revoke -> refused, for a fresh token and a held cookie; renew before and after expiry restores both | L: checker polls canary 2 every 5 s after Ben's revoke; F: cache and expiry tests | refused ≤ 60 s; renew works | go-live; each gate change |
| M5 | O5 | Open with no prompt; later reopen without the link still plays; refused after expiry; two apps on one phone stay separate | F + L: WebKit phone-sized session (not proof of iPhone persistence); B: Ben's iPhone, open, close Safari, reopen the next day | all hold; B pending until Ben checks | each gate change; B once |
| M6 | O6, tension a | (i) open/day/last-seen/preview rules; (ii) gate stores only link row id, day, counts, last seen, gap flag; (iii) every request a release makes is refused or recorded as nothing; (iv) dashboard counts equal the canary's scripted opens | F: (i)-(iii) schema and handler tests; L: (iii) Playwright request log with a hostile fixture release; B: (iv) Ben compares the dashboard with the checker's report once | exact in F; B matches | each gate change; (iii) each release |
| M7 | O7 | Refusal test (section 2.6 list) with every agent-readable credential and with none | L: planted attempts; GitHub's acceptance and the gate's result recorded separately | the gate holds for every attempt (an accepted review that satisfies nothing still passes); any gate failure = stop + urgent Ben item | setup; any credential, workflow or ruleset change; monthly |
| M8 | O8 | Every hostname the account serves, discovered from Cloudflare's API, answers without app bytes unless a link is held; no share hostname in any c-box tunnel config; gate bindings exactly {registry, stats, releases} | L: daily discovery + probe of every route kind | 100%; an app byte without a link or an unknown hostname = urgent Ben item | daily |
| M9 | O9 | Ben's steps to add an eligible app | B: "hello" and Beat-em | one dashboard action | each new app |
| M10 | tension b | No label in gate code, bindings, responses, shared copy; observability off on both Workers; public error text names no credential location | F: config and grep tests; L: probe responses | none present | each gate change |

## 2. Approach

### 2.1 Shape and trust boundaries

```
Friend's phone --link--> GATE Worker (trusted component; public; one workers.dev hostname; run_worker_first)
                           binds: registry D1 (reads; binding could write -- app-level restraint only)
                                  stats D1 (writes counts) ; releases KV (reads)
Ben's phone --Cloudflare Access (Ben only)--> DASHBOARD Worker (trusted component; door 2)
                           binds: registry D1 (rw), labels D1 (rw, also the revocation journal), stats D1 (read)
                           every link/app action needs a fresh passkey assertion over that exact action
c-box agents --release key (KV only)--> releases KV          [no tunnel; never serves friends]
private -> public repo weird-ways-studio/share-links --benculbert approves + merges PR, then approves the run--> deploys both Workers
```

**Trusted components, plainly.** Both Worker runtimes are trusted: if either's code is malicious, its checks mean
nothing. A compromised dashboard can read labels and write links directly; a compromised gate can serve anyone and could
write the registry through its binding. Neither holds a deployment key, so compromise of one does not by itself deploy
code. The only defence against malicious runtime code is the deploy boundary (2.5).

**Storage-enforced vs app checks.** Storage-enforced (by which Worker is bound to what, set in reviewed config, and by
Cloudflare key scopes): the gate has **no** binding to the labels database; the release key reaches KV only. App checks
(code in a trusted runtime): passkey verification, token and cookie checks, CSP and headers, the gate's read-only use of
the registry, stats definitions.

### 2.4 Dashboard (O1, O2, O4, O6, O9)

- Door 2: Cloudflare Access attached to the dashboard Worker across all its hostnames (DOCS), allowing only Ben; the
  Worker also verifies the Access token itself (front-desk `agent.ts` pattern).
- **Passkey registration ceremony (first enrollment, adding a passkey, lost-phone recovery).** It needs no existing
  credential, and it is a different path from signing actions with a registered passkey:
  1. With an Access session, Ben taps "Add a passkey" (or "Recover: replace all passkeys"). The Worker makes an
     enrollment request: a 128-bit random id (the **one-time code**), bound to that Access session (token subject and
     issue time), expiring in 30 minutes, state "waiting", and shows the code.
  2. Ben signs in to the Cloudflare dashboard with the share-account login (Elevated) and sets the dashboard Worker's
     secret `ENROLL_CODE` to that code. Only someone holding that login can approve. (Setting a secret makes a new
     Worker version with unchanged code; the checker compares the code hash, not the version id.)
  3. Back on the dashboard (a forced return: the code is made there), Ben taps "Continue". The Worker checks the secret
     equals a waiting, unexpired request bound to this same Access session, then issues a **registration** challenge
     (32 random bytes, 2 minutes, single use, bound to the request id and session), user verification required.
  4. The phone creates the passkey; the Worker verifies the registration response (challenge, origin, relying-party id,
     user-verified flag), and in one conditional update consumes the challenge, marks the request used and stores the
     public key. A recovery request also removes every older passkey in that same update.
  Registration challenges live in their own table and are accepted only by the registration check; action challenges
  only by the assertion check. A stolen Access session alone cannot enroll. Every page shows "passkeys: N, last changed
  <date>". C4 tests: first enrollment with no credential; recovery with the old credential unavailable, after which the
  old one is refused; and refusal of a missing or wrong secret, another Access session, an expired or used request, a
  replayed registration response, a registration challenge offered as an action challenge and the reverse, and a
  response without user verification.
- **Owner-action challenge** (signing with a registered passkey). For every mint, revoke, renew, pause, register,
  close-for-restore and reconcile, the dashboard
  Worker makes a fresh 32-byte random challenge and stores it with the canonical action (fixed field order, SHA-256 of
  its bytes), the current Access session (its token's subject and issue time) and an expiry of 2 minutes. Ben's page
  shows the action in plain words and asks for the passkey with user verification **required** (Face ID, not just
  presence). On return the Worker refuses unless: the challenge exists, is unexpired and unused; the submitted action is
  byte-identical to the stored one; the Access session is the same; the assertion verifies with the UV flag set. It
  consumes the challenge atomically (one conditional update that succeeds only while unused) before acting. C4 tests
  refusal of: replay, two concurrent submissions of one assertion (exactly one succeeds), an expired challenge, a
  changed action, a different Access session, and an assertion without user verification.
- **Revocation journal.** Revoke and pause are written to the journal (labels database, a separate D1) **first**; only
  after the journal write commits does the Worker set `revoked` in the registry, then mark the entry applied; Ben sees
  "revoked" only after both commits. If the registry write fails or the Worker stops between the two, the entry stays
  "pending", the page says "revoke not confirmed", and every later dashboard load re-applies pending entries. Applying
  an entry is idempotent (setting `revoked` again changes nothing).
- Release metadata is untrusted input: versions and names must match `^[0-9A-Za-z._-]{1,40}$` or show "invalid"; pages
  render text only (no `innerHTML`), under CSP `script-src 'self'` with no inline script.
- The new token is shown once; if lost, Ben mints a new link (call U1 offers the alternative).

### 2.10 The app contract behind "any app" (O9)

An app is **eligible** when its release is a static bundle that: loads all files by relative paths (works under
`/a/<app>/v/<version>/`); calls no server API and posts nothing; registers no service worker; contains no absolute
URLs or outside resources; keeps state on the device only; has files ≤ 25 MiB each (FROM MEMORY: KV value limit; C3b
checks). The publisher's eligibility check refuses anything else, and the hostile-release containment test runs on it.
Apps with a server side are listed "not eligible: needs a static export" and get their own adaptation card, launched by
Ben separately. **Registration**: the agent's adoption (publisher config, eligibility pass, other-family review) comes
first; Ben's part is the one dashboard action "Add app", which is the outcome-9 step.

## 4. Threats (who, past which control, what harm)

- **T1 Forwarded link**: holder plays until expiry or revoke (accepted, D-96); revoke stops every copy within ~30 s.
- **T2 Forgery**: 128-bit tokens, hashes only.
- **T3 Stats or label leakage**: no labels binding at the gate; observability off; token out of the URL after one
  redirect; schema tests (M6, M10).
- **T4 Agent approves as Ben**: agents are `weird-ways`; only `benculbert` can approve (R1); M7.
- **T5 Deploy-time injection**: pinned actions, exact commit, ignore-scripts, hosted runner, secret only in the last
  step, environment branch rule. Residual: a reviewed but subtly malicious change; Codex is the second eye.
- **T6 Release key leaked**: 2.3.5; detection by digest comparison; pause.
- **T7 Malicious release exfiltration**: CSP for every resource type; navigation remains open (stated).
- **T8 Mixed or partial release**: versioned paths, manifest check, digest check, fallback to previous.
- **T9 Quota exhaustion**: fails closed on run_worker_first routes (DOCS); C3b verifies the live routes take that path.
- **T10 Caching**: no-store everywhere; no Cloudflare cache use.
- **T11 Hidden hostname**: discovery from the API, not a hand list (M8).
- **T12 Stolen Access session**: cannot act without the passkey, cannot enroll without a code.
- **T13 Restore resurrects revoked links**: generation lock + journal reconcile.
- **T14 Dashboard XSS through release metadata**: validation, text-only rendering, CSP.
- **T15 Share-account login phished**: own mailbox and login, passkey, Elevated.


## Part C: live code at build/c4e 65c881c

### schema/registry.sql
```
-- Link registry (plan ac2d3da0 v4, 2.2 and 2.6). Written only by the dashboard (C4); read by the gate.
-- Stores token hashes only, never tokens or labels (labels live in the dashboard's own database).
CREATE TABLE state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  generation INTEGER NOT NULL CHECK (generation >= 0),
  closed INTEGER NOT NULL DEFAULT 0 CHECK (closed IN (0, 1)),
  paused_all INTEGER NOT NULL DEFAULT 0 CHECK (paused_all IN (0, 1)),
  pause_seq INTEGER NOT NULL DEFAULT 0 CHECK (pause_seq >= 0) -- card C4c: the journal sequence of the newest pause
  -- write; a stale write is a no-op whatever order handlers finish in. The gate never reads it.
);
CREATE TABLE apps (
  app TEXT PRIMARY KEY CHECK (length(app) BETWEEN 1 AND 40),
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1))
);
CREATE TABLE links (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  app TEXT NOT NULL REFERENCES apps(app),
  expires_at INTEGER NOT NULL CHECK (expires_at >= 0), -- unix milliseconds, absolute
  revoked INTEGER NOT NULL DEFAULT 0 CHECK (revoked IN (0, 1))
);
-- Card C4c: cancel tombstones. No foreign key, so a restore that removes a link or its app cannot make a cancel
-- fail; every link insert checks this table, so a cancel of a link the registry does not hold blocks a later insert.
-- The gate never reads it (a cancelled link's row also carries revoked = 1).
CREATE TABLE cancelled (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64)
);
```
### schema/stats.sql
```
-- Gate stats (plan ac2d3da0 v4, section 1 and M6). Written only by the gate; read by the dashboard (C5).
-- Only link row id, UTC day, counts, last seen and gap days: no user agent, address, path, query, label or token.
CREATE TABLE counts (
  link_id INTEGER NOT NULL,
  day TEXT NOT NULL CHECK (length(day) = 10), -- UTC calendar day, YYYY-MM-DD
  opens INTEGER NOT NULL DEFAULT 0 CHECK (opens >= 0),
  previews INTEGER NOT NULL DEFAULT 0 CHECK (previews >= 0),
  last_seen INTEGER, -- unix ms of the latest open that day; NULL if the day has only previews
  PRIMARY KEY (link_id, day)
);
CREATE TABLE gaps ( -- a day on which a count could not be written: the dashboard shows "may be incomplete"
  day TEXT PRIMARY KEY CHECK (length(day) = 10)
);
```
### schema/labels.sql
```
-- Dashboard database (plan ac2d3da0 v5 2.4; card C4, design docs/reviews/C4-refine-design.md). Bound only to the
-- dashboard Worker; the gate has no binding to it. Part C4a: passkeys and owner-action challenges. Later parts add
-- enrollment requests, labels, the journal and restore flows.
CREATE TABLE meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cred_rev INTEGER NOT NULL DEFAULT 0 CHECK (cred_rev >= 0) -- raised by every recovery (C4b)
);
INSERT INTO meta (id, cred_rev) VALUES (1, 0);
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 1366), -- base64url credential id
  public_key BLOB NOT NULL, -- COSE key
  counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0),
  created_at INTEGER NOT NULL
);
CREATE TABLE action_challenges (
  id TEXT PRIMARY KEY CHECK (length(id) = 32),
  challenge TEXT NOT NULL UNIQUE, -- base64url, 32 random bytes
  action TEXT NOT NULL, -- canonical action bytes (src/dash-passkeys.mjs canonicalAction)
  sub TEXT NOT NULL, -- Access session: token subject ...
  iat INTEGER NOT NULL, -- ... and issue time
  cred_rev INTEGER NOT NULL,
  expires_at INTEGER NOT NULL, -- unix ms
  used INTEGER NOT NULL DEFAULT 0 CHECK (used IN (0, 1)),
  claim TEXT, -- the single-use claim of the batch that consumed it
  committed_at INTEGER
);
-- Part C4b: enrollment requests (plan 2.4 ceremony; P1). The request id is the one-time code Ben sets as the
-- dashboard Worker's ENROLL_CODE secret. Mode is fixed when the request is made. The registration challenge lives on
-- the request row, so a request has at most one live challenge. One waiting request at a time.
CREATE TABLE enroll_requests (
  id TEXT PRIMARY KEY CHECK (length(id) = 32),
  mode TEXT NOT NULL CHECK (mode IN ('add', 'recover')),
  sub TEXT NOT NULL,
  iat INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'used', 'void')),
  expires_at INTEGER NOT NULL,
  challenge TEXT,
  challenge_expires INTEGER,
  claim TEXT
);
CREATE UNIQUE INDEX one_waiting_request ON enroll_requests (state) WHERE state = 'waiting';
-- Part C4c: private labels (never in the registry, the gate or a URL) and the journal of narrowing actions.
CREATE TABLE labels (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  app TEXT NOT NULL,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  expires_at INTEGER NOT NULL, -- unix ms, absolute (UTC midnight)
  state TEXT NOT NULL CHECK (state IN ('minting', 'shown', 'void')),
  claim TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE journal (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, -- only grows
  kind TEXT NOT NULL CHECK (kind IN ('cancel', 'pause')),
  token_hash TEXT, -- cancel: the immutable target (never a registry row id)
  app TEXT,
  value INTEGER NOT NULL CHECK (value IN (0, 1)), -- pause: 1 pause, 0 un-pause
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'applied')),
  claim TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
```
### src/stats.mjs
```
// Card C1b: gate-only stats (plan ac2d3da0 v4, section 1 definitions; REFINE-C1b.md item 8). Stored per (link row
// id, UTC day): opens, previews, last seen. Nothing else: no user agent, address, path, query, label or token.
// Counting runs after the response and its failure never changes what the friend gets. `t` is the request's arrival
// time, taken by the outer boundary before authorization (build r1 finding 3).
export const PREVIEW_UA = /facebookexternalhit|Facebot|Twitterbot|WhatsApp|Slackbot|Slack-ImgProxy|TelegramBot|Discordbot/i;
export const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
// A same-origin or same-site request is the release's own and is never a preview, even with a preview-looking
// User-Agent (WebKit lets a page's fetch() set one; build r1 finding 7). Preview fetchers are expected to send no
// fetch metadata or `cross-site`; that is unproven here and is checked with real fetchers at C7/C8.
const isPreview = (req) => PREVIEW_UA.test(req.headers.get('user-agent') || '') &&
  !['same-origin', 'same-site'].includes(req.headers.get('sec-fetch-site'));

// The open rule (REFINE-C1b.md item 8; Ben, item 466b348e, option A, 2026-11-26): the default is 'fetch-site' -- a
// document load of the entry counts only when Sec-Fetch-Site is `none` (typed, bookmarked, home screen) or
// `cross-site` (tapped from a message), so the app navigating itself is never an open. 'plan' (plan section 1's
// literal definition) stays selectable. Any other value counts no opens: a typo never silently changes the rule.
export const DEFAULT_OPEN_RULE = 'fetch-site';
export function isOpen(req, configured) {
  const rule = configured === undefined || configured === null || configured === '' ? DEFAULT_OPEN_RULE : configured;
  if (req.headers.get('sec-fetch-dest') !== 'document' || isPreview(req)) return false;
  if (rule === 'plan') return true;
  if (rule === 'fetch-site') return ['none', 'cross-site'].includes(req.headers.get('sec-fetch-site'));
  return false;
}

export function createCounter({ stats, openRule }) {
  const record = (kind, link, t) => Promise.resolve()
    .then(() => stats.add(link.id, utcDay(t), kind, t))
    .catch(() => stats.gap(utcDay(t)))
    .catch(() => {}); // a lost gap cannot be shown; the dashboard says so (C5)
  return {
    // A link request (?s=) that C1a authorized: counted only as a preview, never as an open.
    link(req, { link }, t) { return isPreview(req) ? record('preview', link, t) : null; },
    // A cookie-authorized request: only the entry /a/<app>/ is ever counted.
    entry(req, { app, link }, t) {
      if (new URL(req.url).pathname !== `/a/${app}/`) return null;
      if (isPreview(req)) return record('preview', link, t);
      return isOpen(req, openRule) ? record('open', link, t) : null;
    },
  };
}

const OPEN_SQL = `INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?1, ?2, 1, 0, ?3)
ON CONFLICT (link_id, day) DO UPDATE SET opens = opens + 1, last_seen = MAX(COALESCE(last_seen, 0), excluded.last_seen)`;
const PREVIEW_SQL = `INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?1, ?2, 0, 1, NULL)
ON CONFLICT (link_id, day) DO UPDATE SET previews = previews + 1`;
const GAP_SQL = 'INSERT INTO gaps (day) VALUES (?1) ON CONFLICT (day) DO NOTHING';

// The stats database over a Cloudflare D1 binding: each count is one atomic upsert.
export function d1Stats(db) {
  return {
    add: (linkId, day, kind, t) => (kind === 'open'
      ? db.prepare(OPEN_SQL).bind(linkId, day, t) : db.prepare(PREVIEW_SQL).bind(linkId, day)).run(),
    gap: (day) => db.prepare(GAP_SQL).bind(day).run(),
  };
}
```
### src/dash-links.mjs
```
// Card C4c: link actions -- make a link (shown once, U1 fd441f20), cancel it, pause or un-pause every link. Each is
// an owner action (dash-passkeys.mjs: one fresh passkey assertion over the exact action, consumed in the batch that
// writes the action's authorization record here). Then the registry (another database, no shared transaction):
// - make: labels row 'minting' -> registry insert (blocked by a cancel tombstone) -> 'shown'; the token is returned
//   only if 'shown' won. A 'minting' row older than 10 minutes is voided and its link cancelled on the next load.
// - cancel and pause: journal entry first ('pending'), then the registry, then 'applied'; every load re-applies
//   pending entries. Cancels are tombstoned; pauses carry their sequence so a stale one changes nothing.
// Renew is not offered (decisions 5713a8d9 and 737e70f6: when a link runs out, Ben makes a new one).
// Design: docs/reviews/C4-refine-design.md 3.1.
import { mintToken, hashToken } from './token.mjs';

const NOW = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
const APP = /^[a-z0-9-]{1,40}$/; // the gate's app-name rule
export const DAYS = [3, 14, 30];
export const MINT_STALE_MS = 10 * 60_000;
const DAY = 86_400_000;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
// A private label: 1-60 characters, not only spaces, no control or line-separator characters.
const goodLabel = (l) => typeof l === 'string' && l.trim() !== '' && l.length <= 60 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(l);
export const endOf = (now, days) => (Math.floor(now / DAY) + days) * DAY; // the UTC midnight `days` after today

const journalStmt = (db, c, from) => db.prepare(`INSERT INTO journal (kind, token_hash, app, value, claim, created_at)
  ${from} AND ${c.sql}`);
export function httpsOrigin(v) { // the gate's origin, needed to write a link out; anything else refuses making links
  try { const u = new URL(v); return u.protocol === 'https:' && u.origin === v; } catch { return false; }
}
const confirmIn = (db, table, c) => db.prepare(`SELECT 1 FROM ${table} WHERE claim = ?`).bind(c.claim);

export const LINK_ACTIONS = {
  mint: {
    fields: ['app', 'label', 'days'],
    ready: (env) => httpsOrigin(env.GATE_ORIGIN),
    valid: (f) => APP.test(f.app) && goodLabel(f.label) && DAYS.includes(f.days),
    async prepare(f, now) { const token = mintToken(); return { token, hash: await hashToken(token), expires: endOf(now, f.days) }; },
    completion: (db, c, f, x) => ({ effect: 0, confirm: confirmIn(db, 'labels', c), statements: [
      db.prepare(`INSERT INTO labels (token_hash, app, label, expires_at, state, claim, created_at)
        SELECT ?, ?, ?, ?, 'minting', ?, ${NOW} WHERE ${c.sql}`).bind(x.hash, f.app, f.label, x.expires, c.claim, ...c.params)] }),
    apply: (env, r, f) => finishMint(env, r.extra, f.app),
  },
  cancel: {
    fields: ['link'],
    valid: (f) => Number.isSafeInteger(f.link) && f.link > 0,
    completion: (db, c, f) => ({ effect: 0, confirm: confirmIn(db, 'journal', c), statements: [
      journalStmt(db, c, `SELECT 'cancel', token_hash, app, 1, ?, ${NOW} FROM labels WHERE id = ? AND state = 'shown'`)
        .bind(c.claim, f.link, ...c.params)] }),
    apply: (env, r) => confirmed(env, r.claim),
  },
  pause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 1), apply: (env, r) => confirmed(env, r.claim) },
  unpause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 0), apply: (env, r) => confirmed(env, r.claim) },
};

function pauseCompletion(db, c, value) {
  return { effect: 0, confirm: confirmIn(db, 'journal', c), statements: [
    journalStmt(db, c, `SELECT 'pause', NULL, NULL, ?, ?, ${NOW} WHERE 1`).bind(value, c.claim, ...c.params)] };
}

async function finishMint(env, { hash, token, expires }, app) {
  try {
    const [ins] = await env.REGISTRY.batch([env.REGISTRY.prepare(`INSERT INTO links (token_hash, app, expires_at, revoked)
      SELECT ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM cancelled WHERE token_hash = ?) ON CONFLICT(token_hash) DO NOTHING`)
      .bind(hash, app, expires, hash)]);
    if (ins.meta.changes !== 1) return { ok: false, why: 'not_made' };
    const shown = await env.LABELS.prepare("UPDATE labels SET state = 'shown' WHERE token_hash = ? AND state = 'minting'")
      .bind(hash).run();
    if (shown.meta.changes !== 1) return { ok: false, why: 'not_made' };
  } catch { return { ok: false, why: 'not_confirmed' }; } // the page says: if you did not see a link, cancel it
  return { ok: true, link: `${env.GATE_ORIGIN}/a/${app}/?s=${token}`, expires };
}

async function confirmed(env, claim) {
  await applyPending(env);
  const e = await env.LABELS.prepare('SELECT state FROM journal WHERE claim = ?').bind(claim).first();
  return { ok: true, confirmed: e?.state === 'applied' };
}

// Every dashboard load: void abandoned mints (cancelling their links), then re-apply pending journal entries.
// Returns how many entries are still pending. Every step is idempotent.
export async function applyPending({ LABELS: db, REGISTRY: reg }) {
  const stale = (await db.prepare(`SELECT id, token_hash, app FROM labels WHERE state = 'minting' AND created_at < ${NOW} - ?`)
    .bind(MINT_STALE_MS).all()).results;
  for (const m of stale) {
    const claim = hex(16);
    await db.batch([
      db.prepare("UPDATE labels SET state = 'void', claim = ? WHERE id = ? AND state = 'minting'").bind(claim, m.id),
      db.prepare(`INSERT INTO journal (kind, token_hash, app, value, claim, created_at) SELECT 'cancel', ?, ?, 1, ?, ${NOW}
        WHERE EXISTS (SELECT 1 FROM labels WHERE id = ? AND claim = ? AND state = 'void')`).bind(m.token_hash, m.app, claim, m.id, claim),
    ]);
  }
  let left = 0;
  for (const e of (await db.prepare("SELECT * FROM journal WHERE state = 'pending' ORDER BY seq").all()).results) {
    try {
      if (e.kind === 'cancel') {
        await reg.batch([reg.prepare('INSERT INTO cancelled (token_hash) VALUES (?) ON CONFLICT DO NOTHING').bind(e.token_hash),
          reg.prepare('UPDATE links SET revoked = 1 WHERE token_hash = ?').bind(e.token_hash)]);
      } else {
        await reg.batch([reg.prepare('UPDATE state SET paused_all = ?, pause_seq = ? WHERE id = 1 AND pause_seq < ?').bind(e.value, e.seq, e.seq)]);
        // Landed, or superseded by a newer pause (zero rows is legitimate then); a missing state row is neither.
        const st = await reg.prepare('SELECT pause_seq FROM state WHERE id = 1').first();
        if (!st || st.pause_seq < e.seq) { left++; continue; }
      }
      await db.prepare("UPDATE journal SET state = 'applied' WHERE seq = ? AND state = 'pending'").bind(e.seq).run();
    } catch { left++; }
  }
  return left;
}

// What the pages show: apps with active-link counts, an app's links (label, end, state), and the pause state.
export async function overview(env, app, now) {
  await applyPending(env);
  const db = env.LABELS;
  const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
  const apps = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
  const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, (SELECT j.state FROM journal j WHERE j.kind = 'cancel'
    AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results
    .map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at,
      state: l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended' : 'active' }));
  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
    apps: apps.map((a) => ({ app: a, active: rows.filter((l) => l.app === a && l.state === 'active').length })),
    links: typeof app === 'string' ? rows.filter((l) => l.app === app) : [] };
}
```
### src/dashboard.mjs
```
// Dashboard Worker entry (card C4; plan ac2d3da0 v5 2.4). Door 2: Cloudflare Access in front; this code checks the
// Access token itself on every request, the Origin on every write, and a fresh passkey assertion for every owner
// action. Bindings and variables (names only; values come from deploy-time configuration, never this repo):
//   LABELS (D1, schema/labels.sql)  REGISTRY (D1, schema/registry.sql; later parts)
//   ACCESS_TEAM_DOMAIN  ACCESS_AUD  OWNER_EMAIL  DASHBOARD_ORIGIN (relying-party id and expected origin)
//   ENROLL_CODE (secret, set only by Ben in the Cloudflare dashboard; card C4b)
//   GATE_ORIGIN (the gate's https origin, used only to write a new link out in full; card C4c)
// Owner actions: C4c's link actions (make, cancel, pause, un-pause). C4b adds enrollment. C4e serves the pages.
import { accessOf } from './dash-access.mjs';
import { createActionChallenge, authorizeAction } from './dash-passkeys.mjs';
import { startEnrollment, registrationChallenge, completeEnrollment } from './dash-enroll.mjs';
import { LINK_ACTIONS, overview } from './dash-links.mjs';
import { PAGE_HTML, PAGE_JS, PAGE_CSS } from './dash-page.mjs';

export const ACTIONS = LINK_ACTIONS;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; " +
  "form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  'content-security-policy': CSP, 'x-content-type-options': 'nosniff' };
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json' } });
const text = (status, body) =>
  new Response(body, { status, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } });

function relyingParty(env) {
  try {
    const u = new URL(env.DASHBOARD_ORIGIN);
    return u.protocol === 'https:' && u.origin === env.DASHBOARD_ORIGIN ? { id: u.hostname, origin: u.origin } : null;
  } catch { return null; }
}

export function createDashboard({ actions = ACTIONS, keys, now = () => Date.now() } = {}) {
  return async function fetch(request, env) {
    const rp = relyingParty(env);
    if (!rp || !env.LABELS) return text(503, 'This page is not available right now.');
    const who = await accessOf(request, env, keys);
    if (!who.ok) return text(403, 'Sign in to use this page.');
    const { pathname } = new URL(request.url);
    if (request.method === 'GET') { // the pages (card C4e), behind the same Access check
      const page = { '/': [PAGE_HTML, 'text/html'], '/app.js': [PAGE_JS, 'text/javascript'], '/app.css': [PAGE_CSS, 'text/css'] }[pathname];
      return page ? new Response(page[0], { headers: { ...HEADERS, 'content-type': `${page[1]}; charset=utf-8` } }) : text(404, 'Not found.');
    }
    if (request.method !== 'POST') return text(404, 'Not found.');
    if (request.headers.get('origin') !== rp.origin) return text(403, 'Refused.');
    let body;
    try { body = await request.json(); } catch { return json(400, { ok: false, why: 'bad_request' }); }
    if (typeof body !== 'object' || body === null) return json(400, { ok: false, why: 'bad_request' });
    const ctx = { session: who.session, rp, now: now(), kind: body.kind, fields: body.fields };
    const spec = typeof ctx.kind === 'string' && Object.hasOwn(actions, ctx.kind) ? actions[ctx.kind] : null;
    if (spec?.ready && !spec.ready(env) && (pathname === '/api/challenge' || pathname === '/api/act')) {
      return text(503, 'This page is not available right now.'); // e.g. making a link with no gate origin configured
    }
    if (pathname === '/api/challenge') {
      const r = await createActionChallenge(env.LABELS, actions, ctx);
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/act') {
      const r = await authorizeAction(env.LABELS, actions,
        { ...ctx, challengeId: body.challengeId, response: body.response });
      if (!r.ok) return json(403, r);
      const out = actions[ctx.kind].apply ? await actions[ctx.kind].apply(env, r, ctx.fields) : { ok: true };
      return json(200, out); // a refused second step is still an authorized action: 200 with ok false and why
    }
    if (pathname === '/api/overview') {
      if (!env.REGISTRY) return text(503, 'This page is not available right now.');
      return json(200, await overview(env, body.app, ctx.now));
    }
    if (pathname === '/api/enroll/start') {
      const r = await startEnrollment(env.LABELS, { ...ctx, mode: body.mode });
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/enroll/challenge') {
      const r = await registrationChallenge(env.LABELS, { ...ctx, requestId: body.requestId, enrollCode: env.ENROLL_CODE });
      return json(r.ok ? 200 : 403, r);
    }
    if (pathname === '/api/enroll/complete') {
      const r = await completeEnrollment(env.LABELS, { ...ctx, requestId: body.requestId, response: body.response });
      return json(r.ok ? 200 : 403, r);
    }
    return text(404, 'Not found.');
  };
}

let handler;
export default { fetch(request, env) { handler ??= createDashboard(); return handler(request, env); } };
```
### src/dash-client.mjs
```
// Card C4e: the dashboard's browser code -- the approved mockup v2 screens (decision 5713a8d9) over the dashboard's
// JSON routes. It runs in Ben's browser, not in the Worker: src/dash-page.mjs serves this function's own source text
// as /app.js (Function.prototype.toString), so the code stays real, tested JavaScript in a flat .mjs file (the deploy
// job checks out nothing else). Text only: every value is set as text (append of a string), never as HTML. A view
// counter drops any reply that arrives after Ben has moved on, and leaving the page clears it, so a shown-once link
// never comes back. The close-for-restore screen waits for card C4d; register an app is card C5's.
export function client() {
  'use strict';
  const main = () => document.getElementById('main');
  let view = 0, data = { apps: [], links: [], passkeys: { count: 0 } };
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'on') e.addEventListener('click', v); else if (k === 'cls') e.className = v; else e.setAttribute(k, v);
    }
    e.append(...kids.filter((k) => k !== null && k !== undefined));
    return e;
  }
  const btn = (cls, text, on) => el('button', { cls: `btn ${cls}`, on, type: 'button' }, text);
  const lnk = (text, on) => el('a', { cls: 'link', on, href: '#' }, text);
  const top = (left, right) => el('div', { cls: 'top' }, left || el('span'), right || el('span'));
  const center = (ico, big, sub) => el('div', { cls: 'center' }, el('div', { cls: 'ico' }, ico), el('p', { cls: 'big' }, big),
    el('p', { cls: 'sub' }, sub));
  const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  function show(...nodes) { view++; menu(false); main().replaceChildren(...nodes); window.scrollTo(0, 0); return view; }
  async function api(path, body) {
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
      return { status: r.status, ...(await r.json().catch(() => ({ ok: false, why: 'unavailable' }))) };
    } catch { return { status: 0, ok: false, why: 'offline' }; }
  }
  const fail = (why) => el('p', { cls: 'err' }, why === 'offline' ? 'No connection. Try again.' : 'That did not work. Try again.');
  const u2b = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const b2u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function load(app) { const r = await api('/api/overview', app ? { app } : {}); if (r.ok) data = r; return r; }

  async function home() {
    const v = show(el('h1', {}, 'Apps'));
    const r = await load();
    if (v !== view) return;
    const out = [top(null, lnk('Menu', () => menu(true))), el('h1', {}, 'Apps')];
    if (!r.ok) out.push(fail(r.why));
    else if (r.passkeys.count === 0) out.push(el('div', { cls: 'banner' }, 'No passkey yet. Every change needs one.', btn('full', 'Add your passkey', () => enroll('add'))));
    if (r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
    out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
    for (const a of r.apps || []) out.push(el('div', { cls: 'app' },
      el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.app), el('small', {}, a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
      btn('pill', 'New link', () => newLink(a.app))));
    main().replaceChildren(...out);
  }

  async function links(app) {
    const v = show(el('h1', {}, app));
    const r = await load(app);
    if (v !== view) return;
    const out = [top(lnk('‹ Apps', home), lnk('New link', () => newLink(app))), el('h1', {}, app)];
    if (!r.ok) return main().replaceChildren(...out, fail(r.why));
    const live = r.links.filter((l) => l.state !== 'cancelled'), gone = r.links.filter((l) => l.state === 'cancelled');
    if (!r.links.length) out.push(el('p', { cls: 'sub' }, 'No links yet.'), btn('full', 'New link', () => newLink(app)));
    for (const l of live) {
      const note = { active: `Ends ${day(l.expires_at)}`, ended: `Ended ${day(l.expires_at)}`, not_confirmed: 'Cancel not confirmed yet' }[l.state];
      out.push(el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, r.paused && l.state === 'active' ? `Paused · ${note}` : note)),
        l.state === 'active' ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
    }
    if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`),
      ...gone.map((l) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, 'Cancelled'))))));
    out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', mean)));
    main().replaceChildren(...out);
  }

  function newLink(app) {
    let days = 14;
    const who = el('input', { id: 'who', maxlength: '60', autocomplete: 'off' });
    const note = el('p', { cls: 'note' });
    const ends = () => { note.textContent = `Ends ${day((Math.floor(Date.now() / 864e5) + days) * 864e5)}. Only you see the name.`; };
    const chips = el('div', { cls: 'chips' }, ...[3, 14, 30].map((d) => el('span', { cls: d === days ? 'chip on' : 'chip', role: 'button',
      on: (e) => { days = d; for (const c of chips.children) c.classList.toggle('on', c === e.currentTarget); ends(); } }, `${d} days`)));
    ends();
    show(top(lnk('Close', () => links(app))), el('h1', {}, 'New link'), el('p', { cls: 'sub' }, app),
      el('label', { for: 'who' }, 'Who is it for?'), who, el('label', {}, 'How long?'), chips, note,
      btn('full', 'Make link', () => who.value.trim() && sign('mint', { app, label: who.value, days }, (r) => once(r, app, who.value, days), () => newLink(app))));
  }

  function words(action) {
    const [kind, ...f] = JSON.parse(action);
    if (kind === 'mint') return `Make a ${f[0]} link for ${f[1]}, ${f[2]} days`;
    if (kind === 'cancel') return `Cancel the link for ${(data.links.find((l) => l.id === f[0]) || {}).label || 'this person'}`;
    return kind === 'pause' ? 'Pause every link' : 'Un-pause every link';
  }

  // Ask the server for a challenge over this exact action, show the action in plain words, then sign it.
  async function sign(kind, fields, done, back) {
    const c = await api('/api/challenge', { kind, fields });
    if (!c.ok) return main().append(fail(c.why));
    const v = show(center('👤', 'Confirm with Face ID', words(c.action)),
      btn('full', 'Use Face ID', async () => {
        let cred;
        try {
          cred = await navigator.credentials.get({ publicKey: { ...c.options, challenge: u2b(c.options.challenge),
            allowCredentials: c.options.allowCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
        } catch { return main().append(fail('cancelled')); }
        const p = cred.response;
        const r = await api('/api/act', { kind, fields, challengeId: c.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
          clientExtensionResults: {}, response: { authenticatorData: b2u(p.authenticatorData), clientDataJSON: b2u(p.clientDataJSON),
            signature: b2u(p.signature), userHandle: p.userHandle ? b2u(p.userHandle) : undefined } } });
        if (v === view) done(r);
      }),
      btn('full quiet', 'Not now', back));
  }

  function once(r, app, label, days) {
    if (!r.ok) return show(center('!', 'No link shown', r.why === 'not_confirmed' ? 'Not confirmed. If you did not see a link, cancel it and make a new one.'
      : 'No link was made. Try again.'), btn('full quiet', 'Back to links', () => links(app)));
    const copy = btn('full', 'Copy link', async () => { await navigator.clipboard.writeText(r.link); copy.textContent = 'Copied'; });
    show(center('✓', 'Link ready', `${app} for ${label} · ${days} days`), el('div', { cls: 'code' }, r.link), copy,
      el('p', { cls: 'note' }, 'Shown once. Copy it now or cancel it and make a new one.'), el('div', { cls: 'foot' }, lnk('Done', () => links(app))));
  }

  function cancel(app, l) {
    const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Cancelled', 'Stops working within about a minute.')
      : r.ok ? center('…', 'Not confirmed yet', 'Saved; the switch-off has not landed. This page retries each time you open it.') : fail(r.why),
    btn('full quiet', 'Back to links', () => links(app)));
    show(top(lnk('‹ Back', () => links(app))), el('h1', {}, `Cancel ${l.label}?`),
      el('p', { cls: 'sub' }, 'It stops working within about a minute. This can\'t be undone; make a new link to let them back in.'),
      btn('full dark', 'Cancel link', () => sign('cancel', { link: l.id }, after, () => cancel(app, l))), btn('full quiet', 'Keep it', () => links(app)));
  }

  function pause() {
    const on = !data.paused;
    const after = (r) => show(center('❙❙', r.ok && r.confirmed ? (on ? 'Paused' : 'Un-paused') : 'Not confirmed yet',
      on ? 'Links stop within about a minute.' : 'Links work again within about a minute.'), btn('full quiet', 'Done', home));
    show(top(lnk('‹ Apps', home)), el('h1', {}, on ? 'Pause everything' : 'Un-pause everything'),
      el('p', { cls: 'sub' }, on ? 'Every link stops within about a minute. Nothing is deleted. Un-pause with Face ID.' : 'Every link that has not ended works again.'),
      btn('full dark', on ? 'Pause everything' : 'Un-pause', () => sign(on ? 'pause' : 'unpause', {}, after, pause)));
  }

  function enroll(mode) {
    const lost = mode === 'recover';
    const head = [top(lnk('‹ Apps', home)), el('h1', {}, lost ? 'Lost phone' : 'Add your passkey')];
    const bar = (n) => el('div', { cls: 'steps' }, ...[1, 2, 3].map((i) => el('i', { cls: i <= n ? 'd' : '' })));
    const step1 = () => show(...head, bar(1), el('p', { cls: 'sub' }, lost
      ? 'Replaces all your passkeys. Links already sent keep working. If someone may have the phone, sign it out of your password manager first. To stop every link at once without a passkey, use the stop steps in your go-live sheet.'
      : 'Every change needs Face ID, so a stolen sign-in alone can\'t change anything.'),
    btn('full', lost ? 'Start recovery' : 'Get a code', async () => { const r = await api('/api/enroll/start', { mode }); r.ok ? step2(r) : main().append(fail(r.why)); }));
    const step2 = (req) => {
      const copy = btn('full quiet', 'Copy code', async () => { await navigator.clipboard.writeText(req.code); copy.textContent = 'Copied'; });
      show(...head, bar(2), el('p', { cls: 'sub' }, 'One-time code, 30 minutes, one use.'), el('div', { cls: 'code' }, req.code), copy,
        el('p', { cls: 'note' }, 'In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.'),
        btn('full', 'I saved it', async () => {
          const c = await api('/api/enroll/challenge', { requestId: req.id });
          c.ok ? step3(req, c) : main().append(el('p', { cls: 'err' }, 'The code is not set yet, or does not match. Check the secret, then tap I saved it again.'));
        }));
    };
    const step3 = (req, c) => show(...head, bar(3), el('p', { cls: 'sub' }, lost ? 'On your new phone, create a new passkey.' : 'Create the passkey on this phone.'),
      btn('full', 'Use Face ID', async () => {
        let cred;
        const o = c.options;
        try {
          cred = await navigator.credentials.create({ publicKey: { ...o, challenge: u2b(o.challenge), user: { ...o.user, id: u2b(o.user.id) },
            excludeCredentials: o.excludeCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
        } catch { return main().append(fail('cancelled')); }
        const r = await api('/api/enroll/complete', { requestId: req.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
          clientExtensionResults: {}, response: { clientDataJSON: b2u(cred.response.clientDataJSON), attestationObject: b2u(cred.response.attestationObject),
            transports: cred.response.getTransports ? cred.response.getTransports() : [] } } });
        show(r.ok ? center('✓', lost ? 'Done' : 'Passkey added', lost ? 'Your old passkeys are refused from now on.' : 'You can now make links.') : center('!', 'Not added', 'Start again.'),
          el('p', { cls: 'note' }, 'Now delete the ENROLL_CODE secret in Cloudflare; it is used up.'), btn('full quiet', 'Go to my apps', home));
      }));
    step1();
  }

  function mean() {
    const d = [['Opened', 'Someone arrived from outside the app. Repeat visits count.'], ['Days active', 'Days with at least one open, counted in UTC.'],
      ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['May be incomplete', 'A count failed that day, so the real number could be higher.']];
    show(top(lnk('‹ Apps', home)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
  }

  function menu(open) {
    const m = document.getElementById('menu');
    if (!open) { m.hidden = true; return; }
    const pk = data.passkeys || { count: 0 };
    const item = (cls, text, on) => el('div', { cls, on: () => { menu(false); on(); } }, text, el('i', {}, '›'));
    m.replaceChildren(el('div', { cls: 'mi' }, el('span', { cls: 'mt' }, 'Menu'), lnk('Close', () => menu(false))),
      item('more lost', 'Lost your phone?', () => enroll('recover')), item('more', data.paused ? 'Un-pause everything' : 'Pause everything', pause),
      item('more', 'Passkey setup', () => enroll('add')), item('more', 'What do these mean?', mean),
      el('p', { cls: 'note' }, `Passkeys: ${pk.count}${pk.last ? `, last changed ${day(pk.last)}` : ''}`));
    m.hidden = false;
  }

  document.addEventListener('click', (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
  window.addEventListener('pagehide', () => { view++; main().replaceChildren(); }); // a shown link never survives leaving
  window.addEventListener('pageshow', (e) => { if (e.persisted) home(); });
  document.addEventListener('DOMContentLoaded', home);
}
```
### src/dash-passkeys.mjs canonicalAction
```
const NOW_SQL = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
// Canonical bytes: a JSON array in the fixed field order; the submitted object must hold exactly those fields.
export function canonicalAction(actions, kind, fields) {
  const spec = Object.hasOwn(actions, kind) ? actions[kind] : null;
  if (!spec || typeof fields !== 'object' || fields === null || Array.isArray(fields)) return null;
  const keys = Object.keys(fields);
  if (keys.length !== spec.fields.length || !spec.fields.every((k) => keys.includes(k))) return null;
  const values = spec.fields.map((k) => fields[k]);
  if (!values.every((v) => typeof v === 'string' ? v.length <= 200 : Number.isSafeInteger(v))) return null;
  if (spec.valid && !spec.valid(fields)) return null; // each action's own field rules, checked before any challenge
  return JSON.stringify([kind, ...values]);
}
```
### src/gate-auth.mjs app rule (excerpt)
```
9:const APP = /^[a-z0-9-]{1,40}$/;
101:    if (!m || !APP.test(m[1])) return text(404, 'Not found.');
```
### main 06afbd9 scripts/check/cloudflare.mjs (checker expected bindings, unchanged by this card)
```
export const PATHS = ['/', '/a/hello/', '/a/hello/version', '/a/hello/v/1/index.html', '/favicon.ico'];
// Canonical expectations (plan 2.1, 2.9 step 2); never taken from an answer.
const BINDINGS = { inert: { gate: [], dashboard: [] },
  live: { gate: ['registry:d1', 'releases:kv_namespace', 'stats:d1'], dashboard: ['labels:d1', 'registry:d1', 'stats:d1'] } };
const row = (name, state, detail, urgent = false) => ({ name, state, detail, ...(urgent ? { urgent: true } : {}) });
```

## Builder deviations from the card

Not applicable (refinement). The card body (v1) said "Size ~150 + tests" and "Ben moments: none"; this refinement estimates 140-175 and records one Ben call raised and already answered (C5-V, decision 32363509).
