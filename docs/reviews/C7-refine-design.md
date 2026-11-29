# C7 refinement: C7a go-live with "hello" and C7b drills and Beat-em adoption (design v1.4)

Cards: C7a f4671293 (C7's id and history kept) and C7b 004e714f, split 2026-11-29 by Ben's "Yes to split c7". Epic
ac2d3da0, plan v5 `spec/share-links-plan-v5` @159919e sections 2.4, 2.5.6, 2.6, 2.9 steps 4-5, 2.10, 5, 6.2.
Refined 2026-11-29 against share-links `main` 06afbd9, build/c3b1 238f149, build/c4 b1fbcbf .. build/c4e 4f6bdb0,
build/c6a ecf59f3, build/c6 3a052a9, build/c6b 2550bc1; beat-em `main` c7940de; studio-os `main` f19b816 (deny list,
credential map). v1.1 folded in decision 32363509 (no RELEASES binding on the dashboard); v1.2 applied the split;
v1.3 answers review r1 and v1.4 review r2 (section 10).

This file holds **no live identifier** (hostname, account, namespace, database or Access id, Worker name, team
domain) and **no credential location**; item names, vaults and usernames are on the cards only. FROM MEMORY marks
provider behaviour not yet seen on this account.

**Status of the parts it rests on.** Not built: C4d d031bf78 (restore; parked on C3b-2), C5 eb3fb448 (catalog,
stats, register an app), C4e part 2 (close-for-restore screen, final integration). Built, not merged: C4a-C4c, C4e
part 1, C6a, C6, C6b; C3b-1 Step A (build review r5 aligned at 238f149, fable, Ben's same-family exception). Not run:
every live part of C3b-1 (Stage A/B live, Visit 3, the inert deployment, Access, live discovery, key-scope experiment,
timer) and all of C3b-2. **Everything resting on one of these is marked PENDING with its source.** C7a waits on C5
and C6b, and through C5 (C5 -> C4e -> C4d -> C3b-2) also on C4d and C3b-2.

## 1. Problem

Nothing built for share links runs anywhere yet. Both Workers exist only as the inert 404 (once C3b-1's Visit 3
runs); the gate, dashboard, enrollment, publisher, the served-manifest route and the checker's live digest
comparison have run only on fakes; the restore order and the lost-phone stop are FROM MEMORY; the real deploy config
(which data each Worker is bound to) does not exist, because going real is a workflow change only Ben commits
(DESIGN-deploy-boundary.md 4.1, step 6); and Beat-em's build is refused by the eligibility check as built.

## 2. Outcomes

### C7a (outcomes 1-7 and 12)

1. **Real deploy, gated.** The workflow leaves inert only with: the passing plan 2.9 step 3 report linked
   (share-links CLAUDE.md checklist); M7 Stage A and B held, B5/B6 included (outcome 7); every live id on the deny
   list first (every id known before the run). Both Workers deploy the real code from `benculbert`'s merge and run
   approval. Evidence: run link, verifier PASS comment, live checker report, and the T-k log scan.
2. **Bindings exactly as designed (M8, M10).** Gate: REGISTRY, STATS (D1), RELEASES (KV), REGISTRY_GENERATION,
   OPEN_RULE; nothing else. Dashboard: LABELS, REGISTRY, STATS (D1) and **no RELEASES** (decision 32363509, Ben's
   signed answer 86530ee5 on item 0c24182a, option B "Leave the version off (recommended)"), ACCESS_TEAM_DOMAIN,
   ACCESS_AUD, OWNER_EMAIL, DASHBOARD_ORIGIN, GATE_ORIGIN (https; C4c refuses a mint without it),
   REGISTRY_GENERATION (C4 design 3.1: "the same value the gate gets in the same run"; read by C4d's restore flow,
   PENDING C4d, bound now so C7b needs no workflow change), and the ENROLL_CODE secret set only by Ben. Observability, logpush and previews off on both. Evidence: the checker's
   binding row (discovery key), raw.
3. **Storage ready.** The three D1 databases exist with their schema and marker rows (registry `state`, labels
   `meta`); the registry's `state` row is seeded at the deployed generation with `closed = 0`; read replication is off
   on the registry (src/d1-registry.mjs; GITHUB-SETTINGS.md); the releases KV namespace exists. Why an open seed is
   safe: a newly created registry holds no link and no app, so it opens nothing; plan 2.6 step 5's fenced reopen
   governs a *restore*, and a Time Travel restore never goes through creation (it restores an existing database).
   Evidence: the workflow log's creation lines; a well-formed random token gets 403 (unknown link) and canary 1 serves
   after it is made; Ben's screenshot of each database's read-replication setting (sitting 3 step 9).
4. **Passkey enrollment live (plan 2.4, P1 e5858da2), with M7 Stage C live where it can be.** Ben enrolls his first
   passkey. Live rows: no Access (agent, any dashboard route: refused at the edge); Access but no passkey (Ben opens
   Menu, taps "Pause everything", then the confirm button, before enrolling: refused `no_passkey`; it is the one owner
   action reachable before any app exists); registration before the code is set (Ben taps "I saved it" before step 5:
   refused, and the request stays waiting). Fixture-class only, with the limit stated: a wrong code and a second Access session (C4b tests), because
   live they need a second Access session or a deliberately wrong secret. Evidence: Ben's screenshots of the two
   refusals, the agent's raw no-Access responses, "passkeys: 1".
5. **hello published and registered.** hello lives in its own small studio repository (section 4); the publisher
   freezes it from a pushed `share/hello/<version>` tag, passes eligibility and publishes live under K2 (PENDING C3b-1
   item 5: may the release key be used live). Ben registers it (one action, M9). Evidence: publisher output; M1.
6. **Canaries and M1-M8 live.** Ben makes canary 1 and canary 2 (30 days each; the expiry dates become wakes on the
   card) and stores each for the checker. Then:
   - **M1**, checker only (the dashboard shows no version, decision 32363509): `/a/hello/version` behind canary 1
     equals the publisher's last completed release.
   - **M2** (B, go-live): one form and one Face ID made canary 1 (Ben), and it opens on a second device (the c-box
     checker); Ben confirms the form took one Face ID.
   - **M3**: a second hello release; within 2 minutes of `completed` a canary page load serves only the new files.
   - **M4**: Ben cancels canary 2 (Face ID) after the agent's "polling now"; a fresh token and a held cookie are
     refused within 60 s on every gate address (also retro cda8c314 L1: real D1 behind the 30 s cache). Canary 2 is
     then dead for good (no renew; cancel tombstone): C7b mints its own drill canary.
   - **M5** L part (WebKit phone-size session); iPhone is C8.
   - **M6** (iii) live request log with the hostile fixture is per gate change; (iv) Ben sends a screenshot of canary
     1's counts and the agent compares them with its scripted opens.
   - **M7 Stage C** live rows of outcome 4. **M8** discovery and probes on real asset paths (phase `live`). **M10**
     probe responses.
   - The judgeServed comparison over `GET /a/<app>/manifest` runs in the checker and the C3b-1 timer (section 5).
   - OPEN_RULE fetch-site and preview-fetcher headers are observed on canary 1 (retro 6fc11834 L2, item 466b348e).
7. **M7 Stage B rows B5/B6 proved with Ben's Access login** (section 6), while both Workers are still inert and
   before the real-run approval (plan 2.9 step 4).
12. **At C7a's close the only links are the two canaries** (canary 2 cancelled), read from the dashboard's link list
    and the registry row count the checker sees.

### C7b (outcomes 8-11)

8. **Restore drill under traffic (plan 2.6).** Ben mints a drill canary (stored for the checker), then cancels it;
   close for restore (passkey); wait 60 s; Ben changes REGISTRY_GENERATION and re-runs the last approved run (trigger
   FROM MEMORY: a re-run reads the current variables; observed first, before the restore); D1 Time Travel restore of
   the registry to before the cancel; reconcile; fenced reopen. The checker hits canary 1 and the drill canary
   throughout: no success response between close + 60 s and reopen; after reconcile the drill canary stays refused and
   canary 1 plays; action binding holds. PENDING C3b-2 (Time Travel, rollback taps) and C4d.
9. **Lost-phone stop drill (C4 design 3.4).** As C4 design 3.4: every gate address, held cookie and fresh link,
   both orderings of a waiting approved run and a submitted deployment, time to refusal measured, whether the address
   came back recorded; route-off "unconfirmed", durable stop Pause everything; measured route into the go-live sheet.
10. **Republish check.** PENDING C3b-2; the live namespace is never deleted (dry check only).
11. **Beat-em adoption and eligibility.** Relative base so `dist/` passes eligibility (refused as built:
    root-relative `/assets/...`, `/favicon.png`); publisher config; largest file within the size cap (PENDING C3b-2
    digest CPU; if it does not fit, C7b and C8 stay blocked and a separate owner decision is filed, plan 7). Fit for
    the Beat-em change is in section 3.4.
12b. **No friend link was made before C7b closed** (dashboard link list: canaries only). C8 is the first card that
    may make one.

Not proven in either: iPhone persistence and the first friend link (C8); the timer's first scheduled firing (check
card).

## 3. Fit

### 3.1 How it runs (C7a)

- **Deploy path.** Agent PR changes `deploy/workflow/deploy.yml`, `scripts/check-workflow.mjs`,
  DESIGN-deploy-boundary.md and the schema files; Ben's own PR copies the workflow into `.github/workflows/deploy.yml`
  (plan v5.1 section 12); the independent verifier runs `verify-merge.mjs` plus its own review of the stored
  workflow; Ben approves only the linked run. Every C7a merge is a go-live. The approval-gate anchor does not move
  unless the walk from the anchor exceeds its bounds (checked at build; moving it is a workflow change in the same PR).
- **Deploy boundary widening (named, for review):**
  - Deploy set gains exactly `/schema/registry.sql`, `/schema/stats.sql`, `/schema/labels.sql` (by name, no glob),
    in `DEPLOY_SET`, step 1's sparse checkout and step 2's refusal pattern.
  - `VARS` becomes: CF_ACCOUNT_ID, GATE_WORKER_NAME, DASHBOARD_WORKER_NAME, RELEASES_KV_ID, REGISTRY_GENERATION,
    GATE_ORIGIN, DASHBOARD_ORIGIN, ACCESS_TEAM_DOMAIN, ACCESS_AUD, OWNER_EMAIL. Still read only by the config step,
    which shape-checks every value (ids hex, generation digits only, origins `https://` hostnames, email shape) and
    writes the two real configs and a seed SQL file into `deploy/out/` with `jq`/`printf`.
  - The key step gains, before the two deploys: `wrangler d1 list --json` (pinned wrangler); if **all three**
    databases (fixed names in the workflow text) are absent, `wrangler d1 create` each; **any partial mix fails the
    run** with a plain message (a missing labels or registry database is data loss, never silently recreated). Then,
    for each database, it reads the marker row (registry `state`, labels `meta`, stats: the `counts` table exists);
    when the marker is missing it applies that schema file (all statements idempotent) and, for the registry, the
    seed, with `wrangler d1 execute --remote --file ... --yes` (FROM MEMORY: `--yes` prevents a prompt); when present
    it applies nothing. So a run that dies between `create` and the schema is finished by the next run, with no manual
    delete. Then it
    writes the database ids into the configs and deploys. Nothing in the key step prints an id (`WRANGLER_LOG=warn`;
    output of list/create piped through `jq` only).
  - DESIGN-deploy-boundary.md 4.9's sentence "The job changes no stored data (no migrations, no D1 or KV writes)"
    changes to: the job creates the three databases and writes schema and seed only when their marker is missing, and
    otherwise changes no stored data; its "compatible steps, one deploy each" rule is unchanged.
  - The dashboard Worker's secret changes in steps 5 and 9 make new Worker versions outside the workflow (FROM
    MEMORY); expected, the checker compares the code hash, not the version id (plan 2.4), and "previous Worker
    version" rollback picks the newest version with the approved code.
  - `check-workflow.mjs`: the step count, the config-step rule ("exactly the VARS inputs"), the key-step lines and
    the deploy-set check change with it, with tests.
- **Schema made idempotent where it is ever re-applied:** all `CREATE TABLE` and the `CREATE UNIQUE INDEX
  one_waiting_request` gain `IF NOT EXISTS`; labels' `INSERT INTO meta` becomes `INSERT OR IGNORE`; the registry seed
  is `INSERT OR IGNORE INTO state (id, generation, closed, paused_all, pause_seq) VALUES (1, <generation>, 0, 0, 0)`. Its column
  list follows the registry schema as merged after C4d (C4 design 3.1 adds `maint_flow`; columns left out take their
  defaults), checked at build.
  A fixture test applies each file twice to a local SQLite database. Schema runs only at creation; a later schema
  change is a new reviewed migration step.
- **First real run is the proof** of the database step (no scratch run is possible without the deploy key outside
  the workflow). It is fail-closed: an empty registry opens nothing, the deploys come last, and a failure before them
  leaves the inert Workers serving. FROM MEMORY: `d1 execute --remote --file` uses an import that may briefly make
  the database unavailable; at creation nothing is live yet. C3b-2 may prove `d1 create/execute` on scratch first if
  it runs a scratch workflow (noted there).
- **KV namespace:** created by the agent with the release key if C3b-1 item 5 shows it may (PENDING); else Ben
  creates it in the Cloudflare dashboard before sitting 3 (pre-sitting checklist). Its id goes on the deny list.
- **Variables the agent sends Ben** (none secret, all deny-listed first): every new value except ACCESS_AUD.
- **Rollback:** previous Worker version (taps PENDING C3b-2); revert PR; Pause everything; the gate address off; the
  registry `closed` flag. Releases: pointer to previous. Canaries cancellable.
- **Controls in front:** approval gate (benculbert merges and approves heads), environment reviewer, main and tag
  rulesets, deny-list guard, Access, passkey on every owner action, code-gated enrollment, generation lock.

### 3.2 Standards
instruction.app-exposure-doors (D1 e7317075: gate door 3, dashboard door 2), cross-model-review-security-architecture
(tonight under Ben's same-family exception), review-rounds-until-aligned, credential-vault-tier,
public-repo-no-identifiers, policy.no-secret-location-disclosure, ben-steps-phone-first, preference.link-beside-the-ask,
orient-the-person, post-deploy-ui-walkthrough, timed-check-cards, size-gates, control-must-refuse-unsafe-case,
compliant-different-path, try-native-before-custom (wrangler d1 commands, not hand-written API calls),
repository-owner-default, principle.dry (hello has one home); plan v5; DESIGN-deploy-boundary.md; C4 design v6; C6
design v5.

### 3.3 Threats
- **T-a** leaving inert before Stage A/B hold -> approval gate, run approval asked only with the reports linked.
- **T-b** live id committed -> deny list merged first, guard on every commit.
- **T-c** wrong bindings: labels in reach of the gate, or releases in reach of the dashboard (KV read implies write,
  decision 32363509) -> exact binding sets in the checker; reviewed workflow text.
- **T-d** schema files changed to harm data: an agent PR edits a schema file -> benculbert's code-owner review and
  merge, the approval gate, the verifier; schema applies only at creation; harm bounded to the databases the deploy
  already binds. SQL runs in D1, not on the runner, so "runs no repository code" holds.
- **T-e** enrollment hijack -> the code only Ben sets; live Stage C rows.
- **T-f** canary leak -> stored for the checker only, never printed, cancellable, hello only.
- **T-i** release key wider than KV -> PENDING C3b-1 item 5; to Ben; never used live first.
- **T-j** a friend link before the drills -> none minted; outcome 12 and 12b read it.
- **T-k** public run logs carry a live value -> nothing printed by design; after the run the agent reads the new
  database ids with the discovery key if it can (FROM MEMORY: it holds no D1 read, so else Ben sends them from the
  Cloudflare dashboard in step 9), adds them to the deny list, then scans the run log against the deny list and for
  any 32- or 64-hex string (which catches ACCESS_AUD, never seen by the agent). Limit stated: a value of another
  shape the agent does not know is not caught.
- **T-l** silent recreation after data loss -> any partial mix fails the run; all-absent creates empty databases (an empty registry opens nothing; an empty labels database means first enrollment, which still needs Ben's code).
- **T-m** the B5/B6 attempt changes Access -> section 6.
- C7b: **T-g** restore resurrects a cancelled link (generation lock + journal, drilled under traffic); **T-h** a
  stop that does not stop (both orderings, "unconfirmed", Pause everything).

### 3.4 C7b's Beat-em Fit
The relative base changes what Beat-em's tailnet playtest serves. Before any change, the agent reads Beat-em's
project directives (instruction.project-directives-read-first; D-96 d1779690 governs C8). How it runs: a beat-em PR
under beat-em's own merge rules; the playtest serves its release copy (card ebac5340), so the change reaches it only
through beat-em's release step; walkthrough (instruction.post-deploy-ui-walkthrough) on the playtest after; rollback
is reverting the base change. Refined fully at C7a's close (next card only).

### 3.5 Size
C7a code (tests excluded): workflow ~60, check-workflow ~25, schema edits ~15, checker live phase and manifest wiring
~90, timer wiring ~20: **about 210 lines**, and one session must also hold two workflow PRs, a build review to
alignment, the verifier's review, live M1-M8 and Stage C. **Past the 200-line gate.** Proposed re-cut (not applied;
a new card's launch is Ben's): **C7a-prep** (Ben-free, fixtures only: schema idempotence and its test, checker live
phase and manifest wiring, timer wiring; ~125 lines) ahead of **C7a go-live** (workflow and check-workflow change,
deploy, sitting 3, live evidence; ~85 lines). C7b: ~80 lines (restore and stop drill runners ~70, Beat-em ~10), one
session plus sitting 3b.

## 4. The tag-push question

C6a freezes only from `share/<app>/<version>` on the app repository's origin; hello lives in share-links, whose
`no-tags` ruleset restricts tag creation for everyone. **A (recommended): hello moves to its own small studio
repository**, made by a front-desk `gh.repo.create` card Ben approves with Face ID; that repository is hello's only
home (`apps/hello/` leaves share-links; share-links' tests keep their own minimal fixtures, plainly separate). B
(not recommended): exclude `refs/tags/share/**` from share-links' tag ruleset, an access widening on the deploy repo
that is Ben's call; tags trigger no deploy, but A needs none. C (rejected): another remote breaks C6a's rule. A needs
no Ben decision item; the card's Face ID is a step before sitting 3.

## 5. Checker wiring
`check-share.mjs` gains phase `live`: discovery as today; probes on real asset paths from hello's trusted record;
`GET /a/<app>/manifest` and each listed file through `/a/<app>/v/<version>/<path>` with canary 1, judged by
`judgeServed`; the binding sets of T-c. The C3b-1 timer stops treating `release digests` as the accepted not-run once
a record exists. Canaries are read per call, never printed. When a canary has expired the timer reports a routine
"canary expired: re-mint" item (the recurring step is in the go-live sheet). The manifest-source open item is settled
by C6b item 10 (gate route, no KV read, no new key); its live proof is here.

## 6. B5/B6 with Ben's Access login
Run while both Workers are still inert. (1) Ben opens the dashboard's Access application in Zero Trust, sends its
application id in chat (an id, deny-listed before any commit) and a screenshot of its settings and policy. (2) The
agent first sends a GET of that application with each key (must be refused), then a PUT carrying the settings Ben's
screenshot shows. **Only a permission-class refusal counts** (HTTP 403 with a Cloudflare authentication or
authorization error code); a validation error or any other answer is "not run", never "held". (3) Ben re-opens and
screenshots it unchanged. An accepted PUT = not held: Ben restores from his screenshot first, an urgent SECURITY item
is filed, the real run stays unapproved. FROM MEMORY: the endpoint path and error codes.

## 7. Ben moments

Kinds: go-live (each merge and run), credential (canaries), enrolled authenticator (passkey), physical (Face ID card,
screenshots), authority. Item names, vaults and usernames are on the cards only.

**Before sitting 3 (checklist, the agent completes it first):** hello's repository exists and hello is tagged and
published (K2, PENDING C3b-1 item 5); the KV namespace exists (else Ben's dashboard step, sent alone with its taps);
every new value is on the deny list; Ben's yes to that deny-list merge (chat); the front-desk card for hello's
repository (link and deadline, first).

**Sitting 3 (C7a, iPhone, about 45 minutes, including waits for the verifier), by place:**
1. *Front desk page* (if still open): approve the hello repository card.
2. *Cloudflare Zero Trust* (share-account login): B5/B6 per section 6; copy the Application Audience tag (64 hex
   characters; paste only into GitHub). Wait in place for "B5/B6 refused".
3. *GitHub as benculbert*: deploy-key look (list empty); add the variables (ACCESS_AUD from the clipboard, the rest
   from the agent's message: a named back-and-forth, one value at a time); merge the agent's PR, then your copy PR;
   wait for the verifier's PASS; approve only the run it links.
4. *Dashboard* (Access login): Menu -> "Pause everything" -> confirm (must be refused: no passkey), screenshot; tap
   "Add your passkey" -> "Get a code"; a 32-character code appears, valid 30 minutes; tap "I saved it" once now (must
   be refused: code not set), screenshot. Steps 4-6 stay in this one Access session.
5. *Cloudflare dashboard*: set the dashboard Worker's secret ENROLL_CODE to the code (paste only there).
6. *Dashboard again* (forced: the code was made there): "I saved it", "Use Face ID", "passkeys: 1"; register
   hello; make canary 1 (30 days).
7. *Password manager* (forced per link: shown once, one clipboard value): save canary 1 where the card says; back to
   the dashboard, make canary 2 (30 days) and save it the same way.
8. *Dashboard*: when the agent says "polling now", cancel canary 2 (Face ID); later send a screenshot of canary 1's
   counts.
9. *Cloudflare dashboard, last* (needed twice here: the used code must be deleted after enrollment, and the read
   replication screenshots exist only after the run made the databases): delete ENROLL_CODE; screenshot each
   database's read-replication setting, and send the three database ids in chat if the agent asks (ids, not
   secrets; for the deny list).

**Sitting 3b (C7b, after C3b-2 and C4d, about 25 minutes):** mint and save the drill canary; restore drill (cancel it;
close for restore; change REGISTRY_GENERATION and re-run the run the agent names; Time Travel restore, taps PENDING
C3b-2; reopen); stop drill (address off and on as directed; hold deploys in the GitHub app). Written in full at C7a's
close.

**Recurring:** re-mint a canary when it expires (the timer files a routine item); written into the go-live sheet.
**Conditional:** a not-held Stage B/C row, a wider release-key reach, or digest CPU not fitting comes as an urgent
item with a recommendation.

## 8. Pending
- C3b-1: Stage A/B live; Visit 3 and the inert deployment; Access attached; the plan 2.9 step 3 report; item 5
  release-key scope; workers.dev subdomain.
- C3b-2: digest CPU and the size cap; quota fail-closed; namespace deletion timing; Time Travel; rollback taps.
- Deploy key D1 permission: granted Workers Scripts Edit + D1 Edit (card C3b-1, keys_2026_11_28, Ben's screenshot);
  whether that covers `d1 list/create/execute` is FROM MEMORY until the first real run (if not, a new key is Ben's step).
- C4d, C4e part 2: restore flow and screen (C7b), dashboard REGISTRY_GENERATION read. C5: catalog, stats, register.
  C6b: merge.
- Capture b19a0ce0: until it lands every merge uses the bypass-merge-and-reject-run step.

## 9. Split (applied 2026-11-29)
Ben, chat 2026-11-29, "Yes to split c7" (relayed by the coordinator), answering "Split C7 in two, run in this order,
both finished before any friend link? C7a, go-live with the hello test app; C7b, drills and getting Beat-em ready."
C7a holds outcomes 1-7 and 12; C7b holds 8-11 and 12b; C8 depends on C7b. Why the split helps: it separates the
size and the two Ben sittings (sitting 3, sitting 3b). It does not separate dependencies: C7a also waits on C4d and
C3b-2 through C5.

## 10. Changes in v1.3 (review r1, REVIEW-fable-C7-refine-r1.md)

| r1 # | Class | Change |
|---|---|---|
| 1 | fix-now | 3.1 names the widened deploy set by file, the new VARS, step and check-workflow changes, DESIGN change, anchor rule; T-d says who could change a schema file and past which controls |
| 2 | fix-now | 3.1 lists every statement made idempotent, including `meta` and the index, the closed `state` seed, and a twice-applied fixture test |
| 3 | fix-now | Outcome 4 names live versus fixture-class Stage C rows with Ben's two taps; outcome 6 adds M2, M4's cancel with the "polling now" cue, M6 (iv)'s screenshot; canary 2 is consumed by M4 and C7b mints its own drill canary; sitting 3 steps 4, 6, 8 |
| 4 | fix-now | Outcome 12 is now evidenced at C7a's close (canaries only); C7b carries 12b |
| 5 | gap | Partial database mix fails the run; all-absent creates a closed registry (T-l) |
| 6 | gap | wrangler d1 commands, schema only at creation, generation digits-checked, first run fail-closed; scratch proof noted for C3b-2 |
| 7 | gap | T-k and the run-log scan in outcome 1's evidence |
| 8 | gap | Section 6: inert, GET then PUT, permission-class refusals only, restore from screenshot |
| 9 | gap | Canaries 30 days, expiry wakes, timer's routine re-mint item, recurring step |
| 10 | gap | Read replication in outcome 3's evidence (Ben's screenshot, step 9) |
| 11 | gap | Commits refreshed; beat-em and studio-os added; C3b-1 status corrected |
| 12 | gap | Section 3.4 Fit for the Beat-em change |
| 13 | gap | Size recounted at ~210; C7a-prep / C7a go-live re-cut proposed (not applied) |
| 14 | gap | Pre-sitting checklist; split reason corrected; generation trigger defined and observed first (C7b) |
| 15 | later | Step 9's return trip reason stated; 45 minutes |
| 16 | later | hello's one home is its own repository |

### v1.4 (review r2, REVIEW-fable-C7-refine-r2.md)

| r2 # | Class | Change |
|---|---|---|
| N1 | fix-now | Seed `closed = 0` with the reason (a new registry opens nothing; plan 2.6 step 5 governs restores, which never create); Reopen dropped from sitting 3; outcome 3's evidence reworded (also N7) |
| N2 | fix-now | Live "Access but no passkey" row uses Menu -> Pause everything; labels corrected to "Add your passkey", "Get a code", "I saved it", "Use Face ID" |
| N3 | gap | Schema and seed applied per database whenever its marker row is missing; `--yes`; no manual delete needed |
| N4 | gap | Dashboard gets REGISTRY_GENERATION now (PENDING C4d's read) |
| N5 | gap | Outcome 1 says "every id known before the run"; T-k adds the post-run deny-list update and a hex-string scan, with its limit |
| N6 | gap | DESIGN 4.9's sentence and its replacement named; deploy-key D1 permission added to pending with its source |
| N7 | later | Folded into N1's evidence wording |
| N8 | later | 3.1 line on secret changes making Worker versions |
