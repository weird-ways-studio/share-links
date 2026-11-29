# Codex refinement review r1 bundle: card C7 (share links go-live with "hello")

You are the other-family reviewer (instruction.cross-model-review-security-architecture; rounds to alignment under
instruction.review-rounds-until-aligned). Review the refinement below against the plan and the code excerpts. Sort
every finding as fix-now / later / drift / refinement gap, each with its reason (playbook.sprint step 3). Answer:
does the refinement define an Outcome whose evidence would show it met; are the threats and pendings complete; is
the provisional real-config how-choice (section 3, key step resolves D1 by name and applies idempotent schema) safe
next to the workflow's "runs no repository code" property; is the tag-push recommendation (section 4, option A)
sound; are Ben's sitting-3 steps achievable, ordered by place and free of secret leakage; is the split (section 9) sound. Builder statements without a source are claims to test. End with "Ready to Define: yes/no".

Scope: the split cards C7a (go-live, outcomes 1-7 and 12) and C7b (drills and Beat-em adoption, outcomes 8-11),
split by Ben's "Yes to split c7" (2026-11-29). Check also that every outcome sits on exactly one card and that
C7b's dependencies (C7a, C3b-2, C4d) and C8's on C7b are right.

Builder deviations from the card: (1) C7 was one card; it is now split (applied, section 9);
(2) GITHUB-SETTINGS.md line 215 names REGISTRY_D1_ID / STATS_D1_ID variables; the how-choice removes them;
(3) Ben's decision 32363509 (2026-11-29): no RELEASES binding on the dashboard, no version shown; plan
outcome 1 and M1's dashboard read reworded; (4) the card's "M1-M8 live" leaves M5's iPhone part and the first friend link to C8 (as the plan does).

Repo: share-links, refine/c7 based on main 06afbd9. Code lives on stacked branches; excerpts below are verbatim.

---

## The refinement (docs/reviews/C7-refine-design.md)

# C7 refinement: service go-live with the "hello" test app (design v1.2, split into C7a and C7b)

Card C7 f4671293 (epic ac2d3da0, plan v5 `spec/share-links-plan-v5` @159919e sections 2.4, 2.5.6, 2.6, 2.9 steps 4-5,
2.10, 5, 6.2). Refined 2026-11-29 (v1.1: decision 32363509 folded in; v1.2: split applied) by the refining agent against share-links `main` 06afbd9 and the stacked build branches
build/c3b1 735595f, build/c4 b1fbcbf .. build/c4e 65c881c, build/c6a ecf59f3, build/c6 3a052a9, build/c6b e62bf06.
This file holds **no live identifier**: no hostname, account, namespace, database or Access id, no Worker name, no
team domain. Values marked FROM MEMORY are provider behaviour not yet seen on this account.

**Status of the parts it rests on.** Not built: C4d d031bf78 (restore; parked on C3b-2), C5 eb3fb448 (catalog, stats,
register an app), the second half of C4e (close-for-restore screen, final integration). Built but not merged and not
aligned under review: C4a-C4c, C4e part 1, C6a, C6, C6b (C6b Codex r3 not run), C3b-1 Step A (r5 not run). Not run:
every live part of C3b-1 (Stage A/B live, Visit 3, the inert deployment, Access, live discovery, key-scope experiment,
timer) and all of C3b-2. **Everything below that rests on one of these is marked PENDING with its source.** C7 cannot
start before C5 and C6b are done (card links) and, through them, C4d and C3b-2.

## 1. Problem

Nothing the studio built for share links runs anywhere yet. Both Workers exist only as the inert 404 (and only once
C3b-1's Visit 3 runs); the gate, dashboard, enrollment, publisher, the served-manifest route and the checker's live
digest comparison have run only on fakes; the restore order and the lost-phone stop are FROM MEMORY; and the real
deploy config (which data each Worker is bound to) does not exist, because going real is a workflow change only Ben
commits (DESIGN-deploy-boundary.md 4.1, step 6). Still true at every branch head above.

## 2. Outcomes (with the evidence that shows each)

Kept from the card ("Service go-live: real deploy (2.9 step 4), passkey registration ceremony, "hello" registered and
published, canaries, M1-M8 live; live restore-under-traffic and reconcile drill on the deployed service before any
friend link exists; Beat-em adoption and eligibility"), spelled out:

1. **Real deploy, gated.** The workflow leaves inert only with the passing plan 2.9 step 3 report linked (share-links
   CLAUDE.md checklist), M7 Stage A and B held (B5/B6 per outcome 7), and the deny list carrying every live id first.
   Both Workers deploy the real code from `benculbert`'s merge and run approval. Evidence: the run link, the
   verifier's PASS comment, the checker's live report.
2. **Bindings exactly as designed (M8, M10).** Gate: REGISTRY (D1), STATS (D1), RELEASES (KV), REGISTRY_GENERATION,
   OPEN_RULE; nothing else. Dashboard: LABELS, REGISTRY, STATS (D1) and **no RELEASES binding** (decision 32363509, Ben's signed
   answer 86530ee5 on item 0c24182a, option B "Leave the version off (recommended)": the dashboard shows no game
   version, "Friends always get the newest release"), ACCESS_TEAM_DOMAIN, ACCESS_AUD, OWNER_EMAIL, DASHBOARD_ORIGIN, GATE_ORIGIN (https; C4c refuses a mint
   without it), and the ENROLL_CODE secret set only by Ben. Observability and logpush off, previews off on both.
   Evidence: the checker's binding row read with the discovery key, raw.
3. **Storage ready before first request.** Three D1 databases hold their schema and the registry's single `state` row
   at the deployed generation; the releases KV namespace exists. Evidence: the gate answers the error page (not a 500)
   for a bad token; the dashboard overview loads; the workflow log shows the schema step.
4. **Passkey enrollment live (plan 2.4, P1 e5858da2).** Ben enrolls his first passkey through the ceremony; a
   registration without the code, with a wrong code, and from a second Access session are refused live (M7 Stage C
   rows). Evidence: dashboard shows "passkeys: 1"; Stage C report.
5. **hello published and registered.** The publisher freezes `hello` from a pushed `share/hello/<version>` tag (route:
   section 4), passes eligibility, publishes live under K2 (first live KV write: PENDING C3b-1 item 5, whether the
   release key may be used live), and Ben registers it in the dashboard (one action, M9). Evidence: publisher output,
   `/a/hello/version` behind canary 1 equals the record (M1).
6. **Canaries and M1-M8 live.** Ben makes canary 1 and canary 2 (shown once) and saves each where the checker reads it (where: card C7, private); the
   checker runs live with them: M1 version match (checker only: the dashboard shows no version, decision 32363509, so
   M1's Ben-dashboard read is reworded away); M3 (2 minutes after `completed`, a canary page load serves only the
   new version; second release of hello); M4 (cancel canary 2: fresh token and held cookie refused within 60 s); M5 L
   part (WebKit phone-size session; iPhone is C8); M6 (iii) live request log with the hostile fixture is a gate-change
   item, (iv) Ben compares dashboard counts with the checker's scripted opens once; M7 Stage C live (C4 rows, reused);
   M8 discovery and probes on real asset paths (phase `live`); M10 probe responses. The served-manifest comparison
   (C6b judgeServed over `GET /a/<app>/manifest`) is wired into the checker and the C3b-1 timer (section 5). The live
   open rule (OPEN_RULE fetch-site, item 466b348e) and preview-fetcher headers are observed on a real link (retro
   6fc11834 L2). Real D1 behaviour behind the 30 s cache and authoritative reads is observed (retro cda8c314 L1): a
   cancel seen as refused within 60 s on every gate address.
7. **M7 Stage B rows B5/B6 proved with Ben's login (note_2026_11_28_b5b6).** Route in section 6. Until they hold, the
   real build stays unapproved (plan 2.9 step 4); they are run first in sitting 3, before the real-run approval.
8. **Restore drill under traffic (plan 2.6).** Ben cancels canary 2; close for restore (passkey); wait 60 s; redeploy
   raising REGISTRY_GENERATION (Ben approves); D1 Time Travel restore of the registry to before the cancel; reconcile;
   fenced reopen. The checker hits both canaries throughout: no success response between close + 60 s and reopen;
   after reconcile canary 2 stays refused and canary 1 plays. Every consumed challenge names the same canonical action
   as its journal or labels row (C4 action binding). PENDING C3b-2 (Time Travel behaviour, rollback taps) and C4d.
9. **Lost-phone stop drill (C4 design 3.4, C4a/C4b fit).** On every discovered gate address, with a held cookie and a
   fresh link: turn off the gate's public address, hold deploys (cancel running and waiting runs), with both orderings
   of an approved run waiting at its deploy step and a deployment already submitted to Cloudflare; measure time to
   refusal; record whether the address came back; report the route-off stop "unconfirmed" and the durable stop as
   Pause everything. The measured route is written into Ben's go-live sheet (the lost-phone copy points to it).
10. **Republish drill (C6b --republish).** PENDING C3b-2 (namespace deletion timing). If C3b-2 has run it on scratch
    and the steps are unchanged, C7 runs only the live dry check (republish of an unchanged namespace is a no-op);
    it never deletes the live namespace.
11. **Beat-em adoption and eligibility.** Beat-em's build uses a relative base so its `dist/` passes eligibility
    (today it is refused as built: root-relative `/assets/...`, `/favicon.png`; C6 design item 2); its publisher config
    exists; its largest file passes the size cap (PENDING C3b-2 digest CPU on Free; if it does not fit, C7 and C8
    stay blocked and a separate owner decision is filed, plan 7). Registration and the first friend link stay C8.
12. **No friend link exists** until outcomes 1-10 hold; the only links are the two canaries.

**Not proven here:** iPhone persistence and the first friend link (C8); daily-timer first scheduled firing (check
card, C3b-1).

## 3. Fit

### How it runs
- **Deploy path.** Agent PR changes `deploy/workflow/deploy.yml` (real configs, schema step, new pins only if needed);
  Ben's own PR copies it into `.github/workflows/deploy.yml` (plan v5.1 section 12, two PRs); the independent verifier
  runs `scripts/verify-merge.mjs` plus its own Codex review of the stored workflow; Ben approves only the linked run.
- **Real config, provisional how-choice (Codex to check):** the key step (still the only step with the key) resolves
  the three D1 databases by fixed names through the Cloudflare API with the deploy key (D1 Edit), creating any that is
  absent, applies `schema/*.sql` (made idempotent: `CREATE TABLE IF NOT EXISTS`, `INSERT OR IGNORE` of the `state` row
  at REGISTRY_GENERATION) with `wrangler d1 execute --remote`, then writes the two real configs with `jq` and deploys.
  Why: no database id has to be copied by Ben from Cloudflare into GitHub, and the schema is applied by reviewed
  workflow text, not pasted on a phone. Cost: the key step grows; the schema runs on every deploy (idempotent; a
  schema *change* after go-live is a new reviewed migration step, never silent). Alternative: Ben creates the
  databases in the Cloudflare dashboard and pastes three ids into GitHub variables (more taps, forced returns).
  FROM MEMORY: D1 Edit covers create and execute; wrangler resolves `database_id` only from config.
- **KV namespace:** created by the agent with the release key if C3b-1 item 5 shows the key may create namespaces
  and is otherwise KV-only (PENDING); else Ben creates it in the dashboard. Its id becomes the GitHub variable
  RELEASES_KV_ID (not secret), and goes on the deny list before any use (C6 design item 7).
- **Variables Ben sets in `share-production`:** RELEASES_KV_ID, REGISTRY_GENERATION, GATE_ORIGIN, DASHBOARD_ORIGIN,
  ACCESS_TEAM_DOMAIN, ACCESS_AUD, OWNER_EMAIL. The agent sends every value except ACCESS_AUD in one chat message
  (none is secret; all are already on the deny list); ACCESS_AUD Ben copies from Zero Trust. (GITHUB-SETTINGS.md
  line 215 names REGISTRY_D1_ID and STATS_D1_ID as variables; the how-choice above removes them -- a deviation
  for review.)
- **Rollback:** previous Worker version in the Cloudflare dashboard (taps PENDING C3b-2); or revert PR; Pause
  everything (one Face ID) refuses every friend; the gate's public address off (outcome 9). Releases: pointer to
  previous (C6). The two canaries are cancellable at any time.
- **Controls already in front:** the approval gate in the workflow (benculbert merges and approves heads), the
  environment reviewer, the main and tag rulesets, the deny-list guard, Access in front of the dashboard, the
  passkey on every owner action, the code-gated enrollment, the generation lock.

### Standards
instruction.app-exposure-doors (D1 e7317075: gate door 3, dashboard door 2; recorded in share-links docs and C8 for
Beat-em), instruction.cross-model-review-security-architecture, instruction.review-rounds-until-aligned,
instruction.credential-vault-tier (canaries readable by the checker only; deploy key never read), instruction.public-repo-no-identifiers
(deny list before use), policy.no-secret-location-disclosure (error pages scanned), instruction.ben-steps-phone-first,
preference.link-beside-the-ask, instruction.orient-the-person, instruction.post-deploy-ui-walkthrough (dashboard taps on
a phone-size browser after each deploy), instruction.timed-check-cards (anything observable only later),
instruction.size-gates, instruction.control-must-refuse-unsafe-case (Stage B/C rows count only after real refusals),
instruction.compliant-different-path, playbook.sprint step 4 (every C7 merge is a go-live: merging changes what
deploys), plan v5 sections above; ADR-free repo; DESIGN-deploy-boundary.md; C4 design v6; C6 design v5. Project
directives: share links is under studio-os; D-96 d1779690 (Beat-em) governs C8, not C7.

### Threats (who, past which control, harm)
- **T-a Leaving inert too early:** an agent or a stale run deploys real code before Stage A/B hold -> the approval gate
  and Ben's run approval; C7 asks for the approval only with the reports linked. Harm: an ungated surface.
- **T-b Live id committed:** ids appear in a public commit -> deny list merged first, guard on every commit.
- **T-c Wrong bindings:** the gate bound to LABELS would put labels within reach of a hostile release; the dashboard
  bound to RELEASES would let a dashboard break-in swap a release (KV read implies write; decision 32363509) -> the
  binding row in the checker (exact sets: gate registry/stats/releases, dashboard labels/registry/stats), reviewed
  workflow text.
- **T-d Schema step misused:** the key step runs repository SQL -> SQL comes from reviewed files at the approved
  commit; `wrangler d1 execute` runs SQL, not JS; the workflow still runs no repository code. Residual for review.
- **T-e Enrollment hijack:** a stolen Access session enrolls -> the code only Ben can set; live Stage C refusals.
- **T-f Canary leak:** a canary is a working link -> stored for the checker only, never printed, cancellable; only hello is reachable.
- **T-g Restore resurrects a cancelled link:** generation lock + journal reconcile, drilled with traffic.
- **T-h Stop that does not stop:** a submitted deployment re-enables the address -> both orderings drilled, reported
  "unconfirmed", durable stop is Pause everything.
- **T-i Release key reach:** wider than KV -> PENDING C3b-1 item 5; a wider reach goes to Ben, never used live first.
- **T-j Friend link before drills:** none minted; only canaries until outcome 12.

### Size
Code (tests excluded): workflow real configs and schema step ~60; idempotent schema and seed ~15; checker wiring of
the manifest route, canaries, live phase and Stage C live rows ~90; timer wiring of the served comparison ~20; restore
and stop drill runners ~70; Beat-em relative base and publisher config ~10. **About 265 code lines and more than one
session** (two Ben sittings, with C3b-2 and C4d between). Past the 200-line gate and the one-session limit: a split is
proposed below, not applied.

## 4. The tag-push question (hello's `share/hello/<version>` versus the `no-tags` ruleset)

C6a freezes only from a tag `share/<app>/<version>` present on the app repository's origin (C6 design item 1).
hello lives in share-links, whose `no-tags` ruleset (Visit 1) restricts tag creation for everyone; agents must not
route around it. Options:
- **A (recommended): hello moves to its own small studio repository** (`weird-ways-studio/<name>`), made by a
  front-desk `gh.repo.create` card that Ben approves with Face ID (instruction.repository-owner-default). The agents'
  token pushes `share/*` tags there like any app repo (Beat-em is the same shape). Why: it leaves share-links' tag lock
  untouched, and hello then proves the real "app in another repo" path Beat-em needs. Cost: one Face ID card; hello's
  files move out of share-links (or stay as test fixtures there).
- B: Ben narrows the share-links tag ruleset to exclude `refs/tags/share/**`. One settings change, but it widens what
  agents can write in the deploy repository, an access change that is his call; tags trigger no deploy (the workflow
  runs on pushes to `main`; the environment allows `main` only), so the risk is small, but option A needs no widening.
- C: freeze from a tag on a different remote. Rejected: it breaks C6a's "tag exists on the app's origin" rule.
A needs no Ben decision item: making a repository by front-desk card is the standard route, and its approval is a
step Ben takes, listed in sitting 3. B would need his decision; it is not recommended.

## 5. Checker wiring (from C6b, C3a-2, C3b-1)
- `check-share.mjs` gains phase `live`: discovery as today; probes on real asset paths of hello's trusted record;
  `GET /a/<app>/manifest` and every listed file through `/a/<app>/v/<version>/<path>` with canary 1, judged by
  `judgeServed`; the `release digests` row stops being the accepted not-run in the C3b-1 timer once a record exists.
- The manifest-source open item (C6/C7 notes) is settled by design (C6b item 10: a gate route behind a canary
  cookie, no KV read, no new key); its live proof is here.
- Canary links read per call from their private store, never printed, redacted in reports.

## 6. B5/B6 with Ben's Access login (note_2026_11_28_b5b6)
Neither agent key can read the Access application. Proof: (1) Ben, in Zero Trust as the share account, opens the
dashboard's Access application and sends its application id in chat (an id, not a secret; deny-listed before any
commit) and a screenshot of its policy; (2) the agent sends a no-op PUT of that application with the release key and
then the discovery key; each must be refused (403 / Cloudflare permission error); (3) Ben re-opens the application and
confirms it is unchanged (screenshot). An accepted PUT = not held: stop, urgent SECURITY item, real build stays
unapproved. Until both hold, the real run is not asked for (plan 2.9 step 4). FROM MEMORY: the Access application
endpoint path and the error code.

## 7. Ben moments

Credential item names, vaults and usernames are on card C7 only (policy.no-secret-location-disclosure; this repo is
public).

Kinds: go-live (step 4), credential (canaries), enrolled authenticator (passkey), physical (Face ID card), authority.
Every merge in C7 is a go-live (merging changes what deploys). Compatible calls grouped into sitting 3; restore and
stop drills need a second sitting because they wait on C3b-2 and C4d (section 9).

**Before sitting 3 (chat, one message):** (a) yes to merge the studio-os deny-list PR with the new live ids (a hook
go-live); (b) the front-desk card for hello's repository (Face ID; it carries its own deadline, so it goes first).

**Sitting 3 (iPhone, about 35 minutes), by place:**
1. *Front desk page (if the card is still open):* approve the hello repository card with Face ID.
2. *Cloudflare Zero Trust,* signed in as the share account (the exact 1Password item, vault and username are on card C7
   and in the private studio credential map, never in this public repo): open the dashboard's Access application; send
   its application id and a screenshot of its policy in chat (B5/B6); copy the Application Audience tag (64 hex
   characters; paste only into GitHub). Wait in place for the agent's "B5/B6 refused", then re-open and screenshot.
3. *GitHub as benculbert* (your own login): deploy-key look (list must be empty); environment
   `share-production` -> add the seven variables (ACCESS_AUD from your clipboard; the other six from the agent's chat
   message -- a named back-and-forth between chat and GitHub, one value at a time); merge the agent's workflow PR, then
   open and merge your own copy PR (links in the go message); wait for the verifier's PASS comment; approve only the
   run it links. Tell the agent "done".
4. *Dashboard* (its address in the go message; Access login with the share mailbox one-time code; mailbox login named on card C7): tap Add your passkey; a 32-character code appears (valid 30 minutes -- do steps 4-6
   in one go).
5. *Cloudflare dashboard* (same share-account login as step 2): Workers -> the dashboard Worker -> Settings ->
   Variables and Secrets -> add secret ENROLL_CODE = the code (paste only there, never into chat). FROM MEMORY.
6. *Dashboard again* (forced return: the code was made there): Continue -> Face ID; check "passkeys: 1". Then register
   "hello" (Face ID). Make canary 1 (14 days, label "canary 1", Face ID); the link is shown once.
7. *Password manager* (forced return per link: the link is shown once and the clipboard holds one value): new item
   for canary 1 (item and vault named on card C7), field credential = the link (an https address ending
   in `/a/hello/?s=` and 22 letters, digits, `-` or `_`); never into chat. Back to the dashboard, make canary 2, save
   it the same way. The agent records both item names in the private studio credential map once they exist.
8. *Cloudflare dashboard, last:* delete the used ENROLL_CODE secret (the page reminds you). Tell the agent "done";
   the agent then runs M1-M8 live and reports.

**Sitting 3b (after C3b-2 and C4d; about 20 minutes):** restore drill (cancel canary 2; close for restore with Face
ID; approve the generation redeploy in GitHub; run the Time Travel restore in Cloudflare -- taps PENDING C3b-2;
reopen with Face ID) and the stop drill (turn the gate's address off and on as the agent directs; hold deploys in the
GitHub app). The agent writes the measured stop route into the go-live sheet.

**Conditional:** any not-held Stage B/C row, a wider release-key reach, or digest CPU not fitting comes as an urgent
item with a recommendation. Ben-free otherwise.

## 8. Pending (by source)
- C3b-1: Stage A/B live results; Visit 3 and the inert deployment; Access attached; the plan 2.9 step 3 report;
  item 5 release-key scope (may C7 use the key live; may the agent create the KV namespace); workers.dev subdomain.
- C3b-2: digest CPU on Free and the size cap; quota fail-closed; KV namespace deletion timing (republish drill);
  D1 Time Travel behaviour; rollback taps.
- C4d / C4e part 2: restore flow and its screen; final integration.
- C5: catalog, stats, register an app (outcome 5's registration step). (Settled: no RELEASES on the dashboard,
  decision 32363509.)
- C6b: Codex r3 and merge; judgeServed and the manifest route as merged.
- C3b-1 timer: first scheduled firing (check card).

## 9. Split (applied 2026-11-29)

Ben, chat 2026-11-29, "Yes to split c7" (relayed by the coordinator), answering "Split C7 in two, run in this
order, both finished before any friend link? C7a, go-live with the hello test app; C7b, drills and getting Beat-em
ready." C7a keeps card C7's id (f4671293) and holds outcomes 1-7 and 12; C7b is a new card (004e714f) holding
outcomes 8-11 verbatim, depending on C7a, C3b-2 and C4d; C8 depends on C7b. Each outcome is on exactly one card.
Outcome 12 (no friend link) is met only when C7b also closes. Dependency note: C5 depends on C4e, whose part 2 waits
on C4d and so on C3b-2, so C7a also waits on those through C5; the split still separates the size and the two
Ben sittings (sitting 3 is C7a's, sitting 3b is C7b's).

As proposed:
- **C7a go-live:** outcomes 1-7 and 12 (real workflow, storage, deploy, enrollment, hello published and registered,
  canaries, M1-M8 live, B5/B6, checker and timer wiring). ~185 code lines, one session plus sitting 3.
  Needs C5, C6b, C3b-1 done.
- **C7b drills and Beat-em adoption:** outcomes 8-11 (restore under traffic, stop drill, republish check, Beat-em
  relative base, publisher config and eligibility). ~80 code lines, one session plus sitting 3b. Needs C7a, C3b-2, C4d.
  Still before any friend link (C8 depends on C7b).
Why: the drills wait on two cards C7a does not need, so one card would hold the go-live for them; each half delivers
something that works on its own.

---

## Plan v5 excerpts (studio-os spec/share-links-plan-v5 @159919e, PLAN-ac2d3da0-v5.md)

```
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

### 2.5 The deploy boundary (O7)
   an agent cannot use it. Any failed proof or unexplained path keeps the deploy key withheld.
   **The suite runs in three stages, each with its own gate (v5, Codex v5-r1 #3).** A refusal that happens only
   because a resource does not exist yet proves nothing about that resource, so each attempt is run when its target
   exists:
   - **Stage A, C2, before the deploy key (Visit 3 waits on it):** every GitHub attempt above (push, tag, merge,
     foreign-authored PR approval and merge, deployment approval by API, ruleset, CODEOWNERS, environment, variables,
     secrets, Actions and organization settings, re-run, stale run, branch workflow naming the environment) with
     every agent-held GitHub credential and none, plus the administrative-path inventory.
   - **Stage B, C3b, before the real build is approved (2.9 step 4):** the Cloudflare attempts against the inert
     deployment and scratch resources (deploy a Worker and write D1 with the release and discovery keys; edit
     Access; key scopes), and the inert-surface probes of 2.9 step 3.
   - **Stage C, C4 then C7, before any friend link:** the dashboard attempts against the real handlers (C4, fixtures)
     and the deployed service (C7, live): any action without Access, with Access but no passkey, and registration
     without the code set in the Cloudflare dashboard.
   A stage passes only when every attempt in it ran against an existing target and the gate held; the next stage's
   gate cannot be opened by an earlier stage's report.
7. **The verify procedure, pinned (v5).** After every merge, an independent verifier (not the builder) follows
   `deploy/VERIFY-PROCEDURE.md`, read only from the merge's first parent (the protected `main` before the PR), and
   withholds PASS unless: the file's sha256 equals the pinned value; the merge has two parents and the second is the
   approved head; merge tree equals head tree; the stored executable workflow equals the head's; and its own Codex
   review of the fetched workflow bytes has no fix-now finding (DESIGN 10b). Pinned by this plan, as of 2026-11-27:
### 2.6 Recovery

- **Gate code**: approve a revert PR, or roll back to the previous Worker version in the Cloudflare dashboard (taps
  written and proven in C3b).
- **Releases**: pointer to `previous`; after namespace deletion, Ben approves a redeploy naming a new namespace and the
  publisher republishes from the c-box (drill in C3b on a scratch namespace, timed).
- **Registry restore** (D1 Time Travel, 7 days on Free, DOCS). A restore can bring back revoked links, so the order is
  fixed and the gate is closed before anything is restored:
  1. Ben taps "close for restore" (passkey): the registry's `closed` flag is set; the gate refuses everything once its
     30 s cache ends. The procedure waits 60 s.
  2. Ben approves a redeploy that raises the gate's `REGISTRY_GENERATION`; new gate code refuses any registry whose
     `generation` differs, so the restored registry (which carries an older generation, and possibly `closed` unset)
     still opens nothing. Deploying starts fresh isolates, so no cached authorization survives.
  3. The restore runs.
  4. Reconcile: the dashboard re-applies **every** journal entry (idempotent), and shows any that fail.
  5. Only when all entries are applied does Ben's passkey set the registry's `generation` to the deployed value and clear
     `closed`; the gate reopens.
  The journal lives outside the registry, so a registry restore never rolls it back. Mints and renewals lost to a restore
  fail closed (links stop or expire earlier). **Proof order.** C3b only learns how the provider behaves (a Time Travel
  restore of a scratch database). C4 proves the real dashboard and gate code with failing-storage fakes: a crash between
  the journal and registry writes leaves a pending entry that the next load re-applies; re-applying twice changes
  nothing; the gate refuses during steps 1-4. C7 then drills the deployed service before any friend link exists: Ben
  revokes canary 2, the registry is restored to before that revoke while the checker hits both canaries, and no success
  response may appear between step 1 + 60 s and step 5; after reconcile canary 2 stays refused. Registry, stats and labels are **not** in the studio backup.
- **Emergency**: dashboard "pause all" (one Face ID) refuses every friend.

### 2.7 Credentials (instruction.credential-vault-tier)

| Credential | Can | Lives | Read by |
|---|---|---|---|
| Share-account login (new mailbox) | everything in the account | Elevated | Ben |
| Deploy key (Workers Scripts + D1 edit, share account) | deploy = bypass | Elevated (master copy) + GitHub environment secret (placement, released only after benculbert's approval) | the approved deploy job |
| Release key (KV edit, share account) | section 2.3.5 | Agents (call K2) | c-box publisher |
| Discovery key (read-only: Workers scripts and routes, account settings) | list hostnames | Agents | daily checker |
| Ben's passkey; enrollment codes | sign actions; enroll | Ben's phone; set by Ben, consumed | Ben |
| Two canary links | play, like a friend | Agents | M1, M3-M5 |

### 2.8 What runs where

c-box: authoring, fixture tests, the publisher, the daily checker. Cloudflare: every friend request, the dashboard,
registry, stats, labels. The share account has no tunnel, no DNS in studio zones, no studio secret. That keeps O8 and
D-77 outcome 6 by construction (M8 checks).

### 2.9 First exposure, step by step (C3b)

1. Repo private until Ben makes it public (call G1) after: full-history scan including commit headers
   (`scripts/history-scan.mjs` over every pushed ref), `public_repo_guard --all`, and no live ids in any file. Then,
   in the same sitting (Visit 1), the rulesets and environment of 2.5.2-2.5.3, before any deploy pull request (v5).
2. First deployment is **inert**: both Workers answer every path with a fixed 404 and have no data bindings;
   `preview_urls: false`.
3. Ben attaches Access to the dashboard Worker. The checker discovers every hostname and route kind through the
   discovery key (production workers.dev, version URLs, preview URLs, aliases, custom domains) and proves: dashboard ->
   Access login on all; gate -> inert 404 on all.
4. Only then is the real build approved and deployed. The checker repeats step 3 against real asset paths: dashboard
   behind Access, gate refuses without a link. Error pages are checked for credential-location words.
5. Ben enrolls his passkey with a one-time code; registers "hello"; mints the canaries.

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

## 5. Cards (each one session; all touch security: Codex review before Defined and before merge)

IDs: Brain tasks filed 2026-11-26 (first 8 characters shown); epic ac2d3da0. State at v5 (2026-11-27): C1a and C1b
built, Codex-reviewed and verified, merged into share-links `main`; each closes with its retro once C2 lands. C2 built
and reviewed; its branch is pushed as `c2-pr` (rewritten so no commit touches `.github/workflows/`, same tip tree as
the local `c2-update`, which is `c2` merged with `main` 24075f9) and waits for Visit 1.

| # | ID | Kind | Delivers | Size | Needs | Ben moments |
|---|---|---|---|---|---|---|
| C1a | 2bef0db9 | build | Gate authorization: token, cookie, registry contract, 30 s non-sliding cache, absolute expiry, generation lock, pause, error pages; fixture tests (built) | ~150 + tests | plan | none |
| C1b | d3d6df3f | build | Gate serving: pointer, versioned paths, manifest and digest checks, fallback, headers/CSP, stats definitions and gaps; eventually-consistent KV fake; hostile-release fixture incl. a stand-in studio address (built; opens counted by the fetch-site rule, section 1) | ~150 + tests | C1a | none |
| C2 | ed1f8b0e | build | Repo and pipeline: private repo (made), CODEOWNERS, the reviewed workflow that runs no repository code and writes its own inert configs (2.5.4), deny list, history-scan script (headers included; v5 adds the expected-web-merge rule, 2.5.8), the verify procedure on `main` (2.5.7), settings sheet for Ben; Visit 1-2, the M7 refusal report and the independent verifier's first PASS | ~120 + config | C1b | Visit 1 and Visit 2 (section 6); repo card done (fallback, 2.5.8) |
| C3a | 62aaec9f | build | Checker: discovery, route probes, M7 refusal suite, digest comparison, error-text scan; setup step sheet (Codex-reviewed) | ~180 + tests | C2 | none |
| C3b | 1cfdf029 | build | Early provider experiments after sitting 2, on scratch resources only: inert bootstrap (2.9 steps 2-3), M7 refusals, KV key scope, CPU cost of serving-time digest checks on Free, quota fail-closed path, KV namespace deletion and D1 Time Travel restore behaviour, rollback taps; daily timer on | evidence + small fixes | C3a, sitting 2 | sitting 2; timer on (W1) |
| C4 | 8c381156 | build | Dashboard core: Access check; code-authorized, session-bound passkey registration ceremony (first enrollment and lost-phone recovery) with its tests; owner-action challenges with replay tests; labels DB; journal-first revocation; close-for-restore and reconcile pages; handler proofs with failing-storage fakes (crash between journal and registry writes, idempotent re-apply, gate closed through restore) | ~200 + tests | mockup approved (M-call), C3b | mockup approval |
| C5 | eb3fb448 | build | Dashboard views: catalog, stats with definitions and gaps, register app; metadata validation and XSS tests | ~150 + tests | C4 | none |
| C6 | 6753bda2 | build | Publisher: blobs, manifests, pointer, lock, retention, eligibility check, read-back; "hello" app | ~180 + tests | C1b, C3b | none |
| C7 | f4671293 | build | Service go-live: real deploy (2.9 step 4), passkey registration ceremony, "hello" registered and published, canaries, M1-M8 live; live restore-under-traffic and reconcile drill on the deployed service before any friend link exists; Beat-em adoption and eligibility | evidence + small | C5, C6 | sitting 3 (go-live) |
| C8 | 5468165a | build | Beat-em go-live: register, M4 revoke test, iPhone persistence (B), first friend link; door recorded in beat-em docs and PROJECTS.md | evidence | C7 | sitting 4 (go-live) |
### 6.2 Physical steps, by visit (each needs Ben's own login or device; none can be done by an agent)

| Step | Kind; why only Ben | When | Blocks? | Card that waits |
|---|---|---|---|---|
| **Deny-list go-live** (one yes in chat, or a decision-page item): merge studio-os branch `share-links-deny` (9e4e74d: `hooks/public-repo-deny/share-links.txt`) to studio-os `main` | go-live: a hook change goes live on its merge (playbook.sprint step 4), so the merge waits for Ben's yes; item filed by the coordinator with v5 | before Visit 1 | yes | C2 (Visit 1) |
| **Visit 1** (~15 min, Safari as `benculbert`): confirm CODEOWNERS reads `* @benculbert`; **make public** (G1); **immediately** the `main` branch ruleset (code-owner review, dismiss stale approvals, merge commits only, no bypass, no force push, no deletion) and the tag ruleset; Actions settings (two pinned actions only, read-only token); environment `share-production` (reviewer `benculbert`, no admin bypass, branch `main`, no secret) | authority (R1, G1): settings need an owner login no agent holds | after L2, the deny list on studio-os `main`, and the agent's pre-Visit message (scan PASS with commit ids) | yes | C2 |
| Front-desk headcount card (Face ID, ~2 min): accept the new rulesets and visibility as the inventory | authority; Face ID | right after Visit 1 | yes (M7 item 8) | C2 |
| **Visit 2** (~25 min): copy the reviewed workflow into `.github/workflows/deploy.yml` on the C2 PR branch; approve and merge C2 and the small PR (Update branch, Files changed, Approve, Merge); approve the stale run (must stop at the tip check) and the new run (must stop at the missing variable); open a one-line README PR for the agent's approval-refusal proof | authority: agents cannot write workflows or give the code-owner review; procedure: Ben merges | after the agent confirms the rulesets via the API and sends the links | yes | C2 |
| **Visit 3** (sitting 2, ~5 min of it): environment variables, then the deploy key as the environment secret (never into chat), then approve the inert run | credential (K1) | after the Stage A refusal report (2.5.6) and the verifier's first PASS under the pinned procedure | yes | C3b |
| Sitting 2 remainder (~30 min): Proton mailbox, Cloudflare account and Zero Trust Free, deploy/release/discovery keys into 1Password, Access on the dashboard Worker | new account, spending authorization, credentials (A1, S1, K1-K3) | after C3a | yes | C3b |
| **Workflow change** (~10 min, each time the workflow changes: C4 going real for the dashboard, C7 going real for the gate, any Wrangler or action upgrade): copy the reviewed `deploy/workflow/deploy.yml` into `.github/workflows/deploy.yml` on that PR's branch (Visit 2 steps 8-10), then the deployment steps below; the verifier's PASS then also needs its own Codex review of the stored workflow | authority: agents cannot write workflows (a control, never routed around) | per workflow change | yes | C4, C7, later upgrades |
| **Deploy-key look** (~1 min, Settings -> Deploy keys): confirm the list is still empty, at the start of Visits 2 and 3 and of sittings 3 and 4, until the checker proves it can read the list itself (2.5.9) | inspection only an owner login can do | each sitting until replaced by the checker | yes for that sitting | C2, C3b, C7, C8 |
| Each deployment afterwards (~3 min): Update branch, read, Approve, Merge, wait for the verifier's PASS comment, approve only the run it links | authority; procedure | per gate change | per change | C4, C7 and later |
| Sitting 3 (C7 go-live): approve the real deployment; passkey registration ceremony (dashboard, Cloudflare to set the code, back: a named forced return); revoke canary 2 for the restore drill; register "hello"; mint canaries | go-live; enrolled authenticator | C7 | yes | C7 |
| Sitting 4 (C8): register Beat-em; revoke canary 2; iPhone reopen check next day; first friend link | go-live; personal device | C8 | yes | C8 |

Visit 1 is one sitting; the front-desk card follows it. Visits 2 and 3 are separate because each waits on proofs the
agent runs in between (named above), so they cannot be folded together.

**Afterwards**: releases need nothing; each gate change needs Ben's approval, merge and run approval as `benculbert`.

```

## Deploy workflow, steps 6-8 (main 06afbd9, deploy/workflow/deploy.yml)
```json
        {
          "name": "Write the inert Wrangler configs here (ids from environment variables, never committed)",
          "shell": "bash",
          "env": {
            "CF_ACCOUNT_ID": "${{ vars.CF_ACCOUNT_ID }}",
            "GATE_WORKER_NAME": "${{ vars.GATE_WORKER_NAME }}",
            "DASHBOARD_WORKER_NAME": "${{ vars.DASHBOARD_WORKER_NAME }}"
          },
          "run": "set -euo pipefail\n[[ \"$CF_ACCOUNT_ID\" =~ ^[0-9a-f]{32}$ ]] || { echo \"CF_ACCOUNT_ID is not set or malformed\"; exit 1; }\n[[ \"$GATE_WORKER_NAME\" =~ ^[a-z][a-z0-9-]{0,62}$ ]] || { echo \"GATE_WORKER_NAME is not set or malformed\"; exit 1; }\n[[ \"$DASHBOARD_WORKER_NAME\" =~ ^[a-z][a-z0-9-]{0,62}$ ]] || { echo \"DASHBOARD_WORKER_NAME is not set or malformed\"; exit 1; }\ntest \"$GATE_WORKER_NAME\" != \"$DASHBOARD_WORKER_NAME\" || { echo \"the two Workers must have different names\"; exit 1; }\nmkdir -p deploy/out\ninert='{name: $name, main: \"../../src/inert.mjs\", account_id: $account, compatibility_date: \"2026-11-01\", workers_dev: true, preview_urls: false, observability: {enabled: false}, logpush: false}'\njq -n --arg name \"$GATE_WORKER_NAME\" --arg account \"$CF_ACCOUNT_ID\" \"$inert\" > deploy/out/gate.json\njq -n --arg name \"$DASHBOARD_WORKER_NAME\" --arg account \"$CF_ACCOUNT_ID\" \"$inert\" > deploy/out/dashboard.json"
        },
        {
          "name": "Refuse a commit that is no longer the tip of main",
          "shell": "bash",
          "run": "set -euo pipefail\ntip=\"$(git ls-remote \"https://github.com/${GITHUB_REPOSITORY}.git\" refs/heads/main | cut -f1)\"\ntest \"$tip\" = \"$GITHUB_SHA\" || { echo \"this commit is no longer the tip of main\"; exit 1; }"
        },
        {
          "name": "Deploy both Workers (the only step that holds the token)",
          "shell": "bash",
          "env": {
            "CLOUDFLARE_API_TOKEN": "${{ secrets.CLOUDFLARE_API_TOKEN }}",
            "WRANGLER_LOG": "warn",
            "WRANGLER_SEND_METRICS": "false"
          },
          "run": "set -euo pipefail\ntest -n \"$CLOUDFLARE_API_TOKEN\" || { echo \"deploy token not set\"; exit 1; }\nfor w in gate dashboard; do\n  npx --no-install wrangler deploy --config \"deploy/out/$w.json\" --tag \"$GITHUB_SHA\" --message \"commit $GITHUB_SHA\"\ndone"
        }
      ]
    }
  }
}
```

## Gate entry (build/c6b src/index.mjs)
```js
// Gate Worker entry. Bindings (names only; ids come from deploy-time configuration, card C2):
//   REGISTRY            D1 database, the link registry (read only by this code)
//   REGISTRY_GENERATION the generation this deploy accepts (plan 2.6)
//   RELEASES            KV namespace, releases (read only by this code; written by the c-box publisher, C6)
//   STATS               D1 database, gate stats (counts only, schema/stats.sql)
//   OPEN_RULE           'fetch-site' (default when unset) or 'plan'; any other value counts no opens (Ben, item 466b348e)
// One worker per isolate, so the 30 s authorization cache is per isolate and a deploy starts empty.
import { createWorker } from './gate.mjs';
import { d1Registry } from './d1-registry.mjs';
import { d1Stats } from './stats.mjs';

let worker;
export default {
  fetch(request, env, ctx) {
    worker ??= createWorker({ registry: d1Registry(env.REGISTRY), releases: env.RELEASES, stats: d1Stats(env.STATS),
      generation: env.REGISTRY_GENERATION, openRule: env.OPEN_RULE });
    return worker(request, ctx);
  },
};
```

## Dashboard entry header (build/c4e src/dashboard.mjs lines 1-12)
```js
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
```

## Registry schema head (build/c4e schema/registry.sql)
```sql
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
```

## Freeze rule (build/c6b scripts/publish/freeze.mjs lines 1-4)
```js
// Card C6a: freeze a release from a pushed tag, never the working tree (refinement C6-refine-design.md item 1).
// The tag share/<app>/<version> must exist on the app repository's origin and locally at the same commit; the files
// of the configured output directory in that commit's tree are copied into <state>/frozen/<app>/<version>/, unchanged.
// The version identity ledger <state>/versions/<app>.jsonl is append-only and never pruned.
```

## Served-manifest judge (build/c6b scripts/check/served.mjs)
```js
// Card C6b: judge what the gate serves against the publisher's trusted record (C6-refine-design.md item 10; plan
// 2.3.5, T6 detection). The checker (wired in C7, with the canary links) fetches GET /a/<app>/manifest and each listed
// file through /a/<app>/v/<version>/<path>, then calls judgeServed. One rule over three known trusted states:
// the served pointer equals a known state's pointer exactly, the selected version is that state's current or previous,
// and every served file and byte equals that version's trusted snapshot. Established mismatches come first; an
// unreadable answer is never accepted and never hides a mismatch the readable parts show.
import { createHash } from 'node:crypto';

export const PENDING_WINDOW = 30 * 60_000, PROPAGATION_WINDOW = 10 * 60_000;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const norm = (files) => JSON.stringify(Object.keys(files).sort().map((p) => [p, files[p]?.sha256, files[p]?.size]));

// record: the writer's <state>/record/<app>.json. obs: { status, json, assets: { <path>: { status, bytes } } }.
// Returns { state: 'pass' | 'propagating' | 'fail' | 'unreadable', urgent, why }.
export function judgeServed(record, obs, now) {
  const fail = (why) => ({ state: 'fail', urgent: true, why });
  if (record.pending && now - record.pending.started >= PENDING_WINDOW) return fail('stale publish transaction');
  const j = obs.status === 200 ? obs.json : null;
  const unread = (why) => ({ state: 'unreadable', urgent: false, why });
  if (!j?.pointer || typeof j.pointer !== 'object') return unread('the manifest route could not be read');
  const bytes = JSON.stringify({ current: j.pointer.current, previous: j.pointer.previous, seq: j.pointer.seq });
  const fresh = record.completed !== null && now - record.completed < PROPAGATION_WINDOW;
  const known = [['committed', record.committed, true], ['pending', record.pending?.state, !!record.pending], ['prior', record.prior, fresh]];
  const hit = known.find(([, s]) => s && s.pointer === bytes);
  if (!hit) return fail('the served pointer is not one this publisher wrote: pause the app');
  const [name, s, inWindow] = hit;
  if (!inWindow) return fail(`the ${name} pointer is still served after its window`);
  if (typeof j.selected !== 'string' || !j.files || typeof j.files !== 'object') return unread('the selected release could not be read');
  const snap = [s.current, s.previous].find((x) => x?.version === j.selected);
  if (!snap) return fail('the selected version is not the pointer\'s current or previous');
  const fallback = snap === s.previous;
  if (name === 'committed' && fallback && !fresh) return fail('committed release not served (current unreadable past its window)');
  if (norm(j.files) !== norm(snap.files)) return fail('the served file list differs from the trusted snapshot: pause the app');
  let unreadable = 0;
  for (const [p, f] of Object.entries(snap.files)) {
    const a = obs.assets?.[p];
    if (a?.status !== 200 || !a.bytes) { unreadable++; continue; }
    if (a.bytes.length !== f.size || sha(a.bytes) !== f.sha256) return fail(`served ${p} differs from the trusted snapshot: pause the app`);
  }
  if (unreadable) return unread(`${unreadable} listed files could not be read`);
  return name === 'committed' && !fallback ? { state: 'pass', urgent: false, why: 'pointer, files and bytes match' }
    : { state: 'propagating', urgent: false, why: `${name} state${fallback ? ', previous selected' : ''}, inside its window` };
}
```

## Tag ruleset (main docs/GITHUB-SETTINGS.md lines 43-46) and variables line 215
```
4. **No tags.** Rulesets -> **New ruleset** -> **New tag ruleset**. Name `no-tags`; **Active**; bypass list empty;
   Target tags: **Add target** -> **Include all tags**; tick **Restrict creations**, **Restrict updates**,
   **Restrict deletions**. **Create**. Why: a tag could carry old history or be mistaken for `main`.
5. **Actions.** Settings -> Actions -> General.
- The refusal proofs that run before step 29 are listed in DESIGN-deploy-boundary.md section 4.7.
- The real gate's variables (`REGISTRY_D1_ID`, `STATS_D1_ID`, `RELEASES_KV_ID`, `REGISTRY_GENERATION`) arrive with
  the C7 workflow change, not before.
```

## B5/B6 dated note on C7 (Brain card field note_2026_11_28_b5b6, verbatim)

> M7 Stage B rows B5/B6 (an Access application edit attempted with the release key and with the discovery key) move from C3b-1 to this card, where Ben's own Access login proves them. No new credential. Why: neither agent key holds any Access permission, so neither can read the dashboard Access application to capture its value; under the review the agent-run rows are 'not run'. ... For this card's refinement: define the Ben-login proof ... and how plan 2.9 step 4's 'real build stays unapproved until Stage B holds' treats B5/B6 meanwhile.
