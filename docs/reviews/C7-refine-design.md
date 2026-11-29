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
