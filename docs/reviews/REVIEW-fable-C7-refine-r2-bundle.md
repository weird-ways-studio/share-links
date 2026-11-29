# Review r2 bundle (narrowed recheck): C7 refinement, split cards C7a and C7b

You are a fresh, independent reviewer (rounds to alignment under instruction.review-rounds-until-aligned). Scope of
this recheck: (1) each r1 finding below, especially the four fix-now (1-4): is it resolved by design v1.3; (2) all
wording changed since r1 (design v1.3 was rewritten; read it whole); (3) consequential effects of those changes,
especially: the widened deploy set and VARS, the all-or-nothing database creation and the closed registry seed (does
the Reopen step in sitting 3 exist as a route, PENDING C4d), the Stage C live/fixture split, canary 2 consumed by M4,
and the C7a-prep re-cut proposal. Sort findings fix-now / later / drift / refinement gap with reasons. A gap the
design states as PENDING on another card is not fix-now by itself. Verify against code where you can (read-only git
in this repository; refs origin/main, origin/build/c3b1, origin/build/c4e, origin/build/c6b). End with the count of
open fix-now findings and the line "Ready to Define: yes" or "Ready to Define: no".

Note: the refinement's own size section says C7a is ~210 code lines, past the 200-line gate, and proposes a re-cut
that only Ben can launch. Judge whether that is stated honestly; the Define decision itself waits on Ben's call.

---

## Design v1.3 (docs/reviews/C7-refine-design.md)

# C7 refinement: C7a go-live with "hello" and C7b drills and Beat-em adoption (design v1.3)

Cards: C7a f4671293 (C7's id and history kept) and C7b 004e714f, split 2026-11-29 by Ben's "Yes to split c7". Epic
ac2d3da0, plan v5 `spec/share-links-plan-v5` @159919e sections 2.4, 2.5.6, 2.6, 2.9 steps 4-5, 2.10, 5, 6.2.
Refined 2026-11-29 against share-links `main` 06afbd9, build/c3b1 238f149, build/c4 b1fbcbf .. build/c4e 4f6bdb0,
build/c6a ecf59f3, build/c6 3a052a9, build/c6b 2550bc1; beat-em `main` c7940de; studio-os `main` f19b816 (deny list,
credential map). v1.1 folded in decision 32363509 (no RELEASES binding on the dashboard); v1.2 applied the split;
v1.3 answers review r1 (section 10).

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
   list first. Both Workers deploy the real code from `benculbert`'s merge and run approval. Evidence: run link,
   verifier PASS comment, live checker report, and a scan of the run's public log against the deny list showing no
   live value (T-k).
2. **Bindings exactly as designed (M8, M10).** Gate: REGISTRY, STATS (D1), RELEASES (KV), REGISTRY_GENERATION,
   OPEN_RULE; nothing else. Dashboard: LABELS, REGISTRY, STATS (D1) and **no RELEASES** (decision 32363509, Ben's
   signed answer 86530ee5 on item 0c24182a, option B "Leave the version off (recommended)"), ACCESS_TEAM_DOMAIN,
   ACCESS_AUD, OWNER_EMAIL, DASHBOARD_ORIGIN, GATE_ORIGIN (https; C4c refuses a mint without it), and the
   ENROLL_CODE secret set only by Ben. Observability, logpush and previews off on both. Evidence: the checker's
   binding row (discovery key), raw.
3. **Storage ready, fail-closed.** The three D1 databases exist with their schema; the registry's `state` row is
   seeded at the deployed generation **with `closed = 1`**, so the gate refuses everything until Ben's passkey reopen
   (plan 2.6 step 5); read replication is off on the registry (src/d1-registry.mjs; GITHUB-SETTINGS.md); the releases
   KV namespace exists. Evidence: the workflow log's creation lines; the gate refuses a canary before reopen and
   serves after; Ben's screenshot of each database's read-replication setting (sitting 3 step 9).
4. **Passkey enrollment live (plan 2.4, P1 e5858da2), with M7 Stage C live where it can be.** Ben enrolls his first
   passkey. Live rows: no Access (agent, any dashboard route: refused at the edge); Access but no passkey (Ben taps
   "Make a link" before enrolling: refused); registration before the code is set (Ben taps Continue before step 6:
   refused). Fixture-class only, with the limit stated: a wrong code and a second Access session (C4b tests), because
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
    databases (fixed names in the workflow text) are absent, `wrangler d1 create` each, then `wrangler d1 execute
    --remote --file` each schema file and the seed; if all exist, it applies nothing; **any other mix fails the run**
    with a plain message (a missing labels or registry database is data loss, never silently recreated). Then it
    writes the database ids into the configs and deploys. Nothing in the key step prints an id (`WRANGLER_LOG=warn`;
    output of list/create piped through `jq` only).
  - `check-workflow.mjs`: the step count, the config-step rule ("exactly the VARS inputs"), the key-step lines and
    the deploy-set check change with it, with tests.
- **Schema made idempotent where it is ever re-applied:** all `CREATE TABLE` and the `CREATE UNIQUE INDEX
  one_waiting_request` gain `IF NOT EXISTS`; labels' `INSERT INTO meta` becomes `INSERT OR IGNORE`; the registry seed
  is `INSERT OR IGNORE INTO state (id, generation, closed, paused_all, pause_seq) VALUES (1, <generation>, 1, 0, 0)`.
  A fixture test applies each file twice to a local SQLite database. Schema runs only at creation; a later schema
  change is a new reviewed migration step.
- **First real run is the proof** of the database step (no scratch run is possible without the deploy key outside
  the workflow). It is fail-closed: the registry is seeded closed, the deploys come last, and a failure before them
  leaves the inert Workers serving. FROM MEMORY: `d1 execute --remote --file` uses an import that may briefly make
  the database unavailable; at creation nothing is live yet. C3b-2 may prove `d1 create/execute` on scratch first if
  it runs a scratch workflow (noted there).
- **KV namespace:** created by the agent with the release key if C3b-1 item 5 shows it may (PENDING); else Ben
  creates it in the Cloudflare dashboard before sitting 3 (pre-sitting checklist). Its id goes on the deny list.
- **Variables the agent sends Ben** (none secret, all deny-listed first): every new value except ACCESS_AUD.
- **Rollback:** previous Worker version (taps PENDING C3b-2); revert PR; Pause everything; the gate address off; the
  registry `closed` flag. Releases: pointer to previous. Canaries cancellable.
- **Controls in front:** approval gate (benculbert merges and approves heads), environment reviewer, main and tag
  rulesets, deny-list guard, Access, passkey on every owner action, code-gated enrollment, generation lock, closed
  seed.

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
- **T-k** public run logs carry a live value -> nothing printed by design; the agent scans the run log against the
  deny list after the run.
- **T-l** silent recreation after data loss -> any partial mix fails the run; all-absent creates a closed registry.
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
4. *Dashboard* (Access login): tap "Make a link" (must be refused: no passkey), screenshot; tap Add your passkey;
   a 32-character code appears, valid 30 minutes; tap Continue once now (must be refused: code not set), screenshot.
   Steps 4-6 stay in this one Access session.
5. *Cloudflare dashboard*: set the dashboard Worker's secret ENROLL_CODE to the code (paste only there).
6. *Dashboard again* (forced: the code was made there): Continue, Face ID, "passkeys: 1"; Reopen (Face ID; the
   registry starts closed); register hello; make canary 1 (30 days).
7. *Password manager* (forced per link: shown once, one clipboard value): save canary 1 where the card says; back to
   the dashboard, make canary 2 (30 days) and save it the same way.
8. *Dashboard*: when the agent says "polling now", cancel canary 2 (Face ID); later send a screenshot of canary 1's
   counts.
9. *Cloudflare dashboard, last* (needed twice here: the used code must be deleted after enrollment, and the read
   replication screenshots exist only after the run made the databases): delete ENROLL_CODE; screenshot each
   database's read-replication setting.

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
- C4d, C4e part 2: restore flow, screen, reopen route (C7a's step 6 Reopen uses it). C5: catalog, stats, register.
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

---

## Review r1 (docs/reviews/REVIEW-fable-C7-refine-r1.md), verbatim

# Review r1: C7 refinement (C7a go-live, C7b drills and Beat-em adoption)

Reviewed: `/home/ben/studio/.worktrees/share-links-refine-c7/docs/reviews/REVIEW-codex-C7-refine-r1-bundle.md` at refine/c7 @058013c. Read-only; no network, no credentials, no Brain reads.

Class rule I used for a refinement review: **fix-now** means the card cannot be Defined as written (an outcome's evidence cannot be produced, or the design contradicts the code it rests on). **Refinement gap** means the card missed something that matters and should be written in, but it does not by itself block Defined.

## 1. Findings

| # | Class | Finding | Reason | Suggested fix |
|---|---|---|---|---|
| 1 | fix-now | The schema step cannot run inside today's deploy boundary, and the Fit does not say the boundary widens. | Verified on origin/main `deploy/workflow/deploy.yml`: step 1 sparse-checks out only `package.json`, the lockfile, `src/*.mjs` and the two workflow copies, and step 2 refuses "a file outside the deploy set". `schema/*.sql` is never on the runner. `scripts/check-workflow.mjs` also fixes `DEPLOY_SET`, `VARS` (three inert names), exactly 9 steps, and "vars may be read only by step 7". The how-choice changes all of these; the design lists only "real configs, schema step ~60". This is a deploy-boundary change (share-links CLAUDE.md checklist) and T-d does not cover it. The approval-gate anchor is also not mentioned. | In Fit, name: the three schema files added to the deploy set by exact file name (not `schema/*.sql`), the step-2 refuse pattern, the `check-workflow.mjs` and DESIGN-deploy-boundary.md changes, the new variable list, and whether the anchor moves. Add to T-d: who could change a schema file and past which control. |
| 2 | fix-now | "Made idempotent" is incomplete against the real schema files. | Verified on build/c4e: `schema/labels.sql` has a plain `INSERT INTO meta (id, cred_rev) VALUES (1, 0)` and `CREATE UNIQUE INDEX one_waiting_request`; `schema/registry.sql` has no `state` seed at all today. The design names only `CREATE TABLE IF NOT EXISTS` and the `state` row. As written, the second deploy fails on the `meta` insert, which blocks every later deploy, including the generation-raising redeploy the restore needs. | List every statement: `IF NOT EXISTS` on all tables and the index, `INSERT OR IGNORE` for both `meta` and `state`. Add a fixture test that applies each file twice. |
| 3 | fix-now | Evidence for outcomes 4 and 6 needs Ben actions that are in no sitting, and canary 2 does not survive the split. | (a) M4 needs Ben to cancel canary 2 while the checker polls; M6 (iv) needs Ben to compare dashboard counts; M2 (plan table: Ben-only, at go-live) is absent from outcome 6 altogether. Sitting 3 ends at "the agent then runs M1-M8 live". (b) Stage C live rows "without the code, wrong code, second Access session" need an Access session, which only Ben has; no step produces them. (c) Verified in build/c4e `src/dash-links.mjs`: "Renew is not offered" and a cancel leaves a tombstone, so canary 2 cancelled for M4 in C7a is dead for good. C7b's outcome 8 starts "Ben cancels canary 2" and outcome 9 needs a held cookie; sitting 3b has no mint-and-save step. Without this the card stalls or needs an unplanned sitting (playbook.sprint Ben moments line; instruction.no-extra-sittings). | Add to sitting 3: the M4 cancel (Face ID) with the agent's "polling now" cue, the M6 (iv) count read, M2. Say which Stage C rows are live with Ben (for example, one tap on Continue before the code is set), which the agent runs (no Access), and which stay fixture-class with the limit stated. Decide canary 2's life: M4 uses a throwaway third link, or sitting 3b mints and saves a new canary 2. |
| 4 | fix-now | Outcome 12 sits on C7a but cannot be shown at C7a's close. | The design itself says "Outcome 12 ... is met only when C7b also closes". A card whose outcome cannot be evidenced at its close fails the bundle's own question, and "each outcome on exactly one card" holds only on paper. | C7a: "at close, the only links are the two canaries" (checker or dashboard read). C7b: "no friend link was made before this card closed". C8's dependency on C7b carries the rest. Also correct "until outcomes 1-10 hold" to match. |
| 5 | refinement gap | "Creating any that is absent" on every deploy hides data loss. | If the labels database is ever missing, the step silently makes an empty one: passkeys 0, journal gone, first-enrollment mode. If the registry is missing, the seed writes the current generation with `closed = 0`, skipping the passkey reopen of plan 2.6 step 5. Harm is bounded (enrollment still needs Ben's code; an empty registry opens nothing), so not fix-now. | Create only on an explicit first-run signal; afterwards an absent database fails the deploy with a plain message. |
| 6 | refinement gap | The how-choice's first real execution is the go-live run, on provider behaviour marked FROM MEMORY. | Deploy-key database creation, name lookup and `wrangler d1 execute --remote` have never run on this account. My own FROM MEMORY: `d1 execute --file` on a remote database uses an import path that can make the database briefly unavailable and may prompt; on every deploy that means a short gate refusal each time. Not checked against wrangler 4.160.1. | Prove the step on scratch databases first (fits C3b-1/C3b-2 or a C7a pre-step). Prefer the pinned `wrangler d1 list/create` over hand-written API calls (instruction.try-native-before-custom). Apply schema only at creation, with later migrations as explicit reviewed steps. Check `REGISTRY_GENERATION` is digits before it enters SQL. |
| 7 | refinement gap | Public run logs are not covered by T-b. | The repo is public, so Actions logs are too. The new step handles database ids, the KV id, both origins, the team domain, the audience tag and the owner email. `WRANGLER_LOG=warn` is set today (verified), but new lookup output and error paths are new exposure. The deny-list guard watches commits only. | Add a threat row and an evidence row: after the real run, the agent scans the run log against the deny list; the key step prints no value. |
| 8 | refinement gap | B5/B6 "no-op PUT" cannot be built, and "refused" needs a class. | Neither key can read the application, so the agent cannot form a true no-op body. A refusal for a malformed body proves nothing (instruction.control-must-refuse-unsafe-case). An accepted partial PUT would change the control in front of the dashboard. | State: run while both Workers are still inert; count only a permission-class refusal, never a validation error; if accepted, Ben restores from his screenshot before anything else. Consider a refused read plus a refused write to a scratch application as the lower-risk proof. |
| 9 | refinement gap | Canary lifetime and upkeep are not addressed. | Verified: `DAYS = [3, 14, 30]`, no renew. Canaries are minted at 14 days; C7b waits on C3b-2 and C4d and may start after they expire; the daily timer's served comparison loses canary 1 on expiry. That is a recurring Ben step (mint plus save) nobody has named. | Mint at 30 days; record the expiry as a wake; say what the timer reports when its canary has ended; name the recurring step in the go-live sheet. |
| 10 | refinement gap | Read replication "off" has no evidence row. | origin/main `src/d1-registry.mjs` and GITHUB-SETTINGS.md both say it must be off and is "proven live in C3b/C7". The workflow now creates the registry, and outcomes 2-3 do not read the setting. | Add the read to outcome 3's evidence, with which key reads it. |
| 11 | refinement gap | Stale and missing "refined against" facts. | Verified: build/c3b1 is at 238f149 (design says 735595f) and its newer commit is "build review r5 ... 0 fix-now, aligned", while the design says "r5 not run". build/c4e is at 3e5185f (design says 65c881c). Both stated commits are ancestors. C7b touches the Beat-em repo and C7a touches studio-os (deny list), with no commit recorded for either. | Refresh the status paragraph and commits; add beat-em and studio-os. |
| 12 | refinement gap | C7b has no Fit for the Beat-em change. | Switching Beat-em to a relative base changes what its current tailnet playtest serves. There is no deploy path, rollback, walkthrough or directive read for that repo; "D-96 governs C8, not C7" does not cover a build-config change made in C7b. | Add how-it-runs, rollback and the Beat-em directive entries relied on to C7b's Fit, or move the base change to C8. |
| 13 | refinement gap | Size is under-counted for C7a. | 185 lines excludes the `check-workflow.mjs` and DESIGN changes from finding 1. "One session" must hold two workflow PRs, a build review to alignment, the verifier's own review, live M1-M8 and Stage C. The Ben moments rule says re-cut before Defined when the size does not fit one session. | Recount. If it is over 200 lines or one session, cut a Ben-free prep card (schema idempotence, checker live phase, timer wiring, scratch proof of finding 6) ahead of the go-live card. |
| 14 | refinement gap | Pre-sitting order and the split's reason are loose. | (a) The KV namespace and hello's publish must exist before sitting step 6 and before the real run needs `RELEASES_KV_ID`; if the release key cannot create namespaces, "Ben creates it" is an unlisted step. (b) "The drills wait on two cards C7a does not need" contradicts the design's own note that C7a waits on C4d and C3b-2 through C5. The split still helps size and sittings; the stated reason is wrong. (c) Nothing says what triggers the generation-raising redeploy (a commit, or a re-run after a variable change) or whether a re-run reads the new value. | Add a "before sitting 3" checklist with the conditional Ben step. Correct the reason. Define the redeploy trigger and observe it once in C7a. |
| 15 | later | Sitting 3 polish. | Step 8 returns to Cloudflare without the stated reason the phone-first rule asks for. The verifier's own review runs while Ben waits in step 3, so 35 minutes is optimistic. Six chat-to-GitHub round trips could shrink (both origins derive from one subdomain value; the generation could be reviewed repo text). | Name the reason in step 8; state the wait honestly or move the workflow merge to its own short visit; consider fewer variables. |
| 16 | later | hello would live in two places under option A. | "Move out ... or stay as test fixtures" leaves two copies (principle.dry). Verified: `apps/hello/` is on build/c6b. | Pick one home; fixtures generate from it or are plainly a different, minimal fixture. |

No drift findings: option A adds a repository, but it is justified and uses the standard route.

## 2. Answers to the bundle's questions

1. **Does the refinement define an Outcome whose evidence would show it met?** Mostly, but not yet. Outcomes 1-3, 5 and 7 have real evidence. Outcome 4 (Stage C live), outcome 6 (M4, M6 iv, M2) and outcome 12 cannot be evidenced as written (findings 3 and 4).
2. **Are the threats and pendings complete?** No. Missing threats: the deploy-set widening (1), public run logs (7), silent re-creation (5), the B5/B6 attempt itself (8). Missing pendings: scratch proof of the database step (6), read replication (10), canary expiry (9), the redeploy trigger (14c).
3. **Is the provisional how-choice safe next to "runs no repository code"?** Yes in principle, with conditions.
   - SQL executes in D1, not on the runner, and the existing checker pattern would still pass.
   - The deploy key already ships repository code with those same bindings, so schema SQL adds no reach.
   - It is safe only if the files join the deploy set by exact name, the checker and design change with it, creation is not silent, the generation is validated, and the step is proven on scratch first.
   - As written it fails on the second deploy (finding 2).
   - Removing `REGISTRY_D1_ID` and `STATS_D1_ID` is a reasonable deviation; note the third database (labels) was never in GITHUB-SETTINGS line 215 either.
4. **Is the tag-push recommendation (option A) sound?** Yes. Verified: `freeze.mjs` requires the tag on the app repository's `origin`, and the publisher config takes a repository path per app, so a separate hello repository fits with no code change. It leaves share-links' `no-tags` ruleset alone and proves the Beat-em shape. Option B's claim that tags trigger no deploy is also verified (trigger is push to `main` only, enforced by the checker). A needs no Ben decision beyond the Face ID card. Settle where hello lives (16).
5. **Are Ben's sitting-3 steps achievable, ordered by place and free of secret leakage?**
   - Achievable: not as listed; evidence steps are missing (3) and pre-sitting conditions are unstated (14a).
   - Ordered by place: mostly. Forced returns are named except step 8 (15).
   - Secret leakage: none found in the steps. The enrollment code and canary links are paste-only with shapes given, and no credential location is in the public file. The one exposure is public run logs (7).
   - Enrollment detail: the request is bound to the Access session's subject and issue time (verified in `dash-enroll.mjs`), so steps 4-6 must stay in one Access session; say so in the step.
6. **Is the split sound?** As a size and sitting split, yes. Outcomes 1-7 and 12 on C7a and 8-11 on C7b are each listed once. Caveats: outcome 12 (4), canary 2 across the two cards (3c), the wrong stated reason (14b), and C7b's missing Beat-em Fit (12). C7b's dependencies (C7a, C3b-2, C4d) match what outcomes 8, 10 and 11 need. C8 depending on C7b is right by the plan's "before any friend link".

**Claims I checked against code:** workflow steps and trigger; deploy set; `check-workflow.mjs` constraints; wrangler pin 4.160.1; all three schema files; gate entry bindings; the generation string-to-number handling in `gate-auth.mjs`; the `manifest` and `version` routes in `serve.mjs`; `judgeServed`; the freeze rule and publisher config; no-renew and tombstones; the enrollment code and session binding; dashboard env reads; branch heads and ancestry; `apps/hello` location; GITHUB-SETTINGS line 215 and the replication note.

**Not checked:** anything in the Brain (card links, decisions 32363509 and 5713a8d9, the C5-to-C4e dependency, C8-to-C7b); plan v5 text beyond the bundle's excerpts; all Cloudflare and wrangler provider behaviour; C5 and C4d, which are not built.

## 3. Open fix-now findings

**4** (findings 1, 2, 3, 4).

Ready to Define: no
---

## Code excerpts

### check-workflow.mjs constraints (origin/main lines 18-26, 60-100)
```js
  'actions/checkout': '11bd71901bbe5b1630ceea73d27597364c9af683', // v4.2.2
  'actions/setup-node': '49933ea5288caeca8642d1e84afbd3f7d6820020', // v4.4.0
};
export const DEPLOY_SET = ['/package.json', '/package-lock.json', '/src/*.mjs', `/${LIVE}`, `/${STAGING}`];
export const VARS = ['CF_ACCOUNT_ID', 'GATE_WORKER_NAME', 'DASHBOARD_WORKER_NAME'];
const NAMES = ['checkout', 'refuse', 'pins', 'node', 'install', 'approval', 'configs', 'tip', 'deploy'];
// The approval gate (RCA 9eb56fd4, plan v5.1 section 12): its anchor and owner lines, and the lines that make it refuse.
export const OWNER = 'owner=benculbert';
export const ANCHOR = /^anchor=[0-9a-f]{40}$/;
  if (!same(job.permissions, { contents: 'read', 'pull-requests': 'read' })) p.push('job permissions must be contents: read and pull-requests: read only');
  const steps = Array.isArray(job.steps) ? job.steps : [];
  if (steps.length !== NAMES.length) p.push(`expected exactly ${NAMES.length} steps`);
  steps.forEach((s, i) => {
    if (!keysOnly(s, STEP_KEYS)) p.push(`step ${i + 1} has keys outside ${STEP_KEYS.join(', ')}`);
    if (s.uses !== undefined) {
      const m = /^([\w.-]+\/[\w.-]+)@([0-9a-f]{40})$/.exec(s.uses);
      if (!m || PINNED[m[1]] !== m[2]) p.push(`step ${i + 1} uses an action not pinned to the reviewed SHA`);
    }
    if (s.run !== undefined && s.shell !== 'bash') p.push(`step ${i + 1} must run in bash`);
    if (s.with && JSON.stringify(s.with).includes('cache')) p.push(`step ${i + 1} uses a cache`);
  });
  const [checkout, refuse, pins, node, install, approval, configs, tip, deploy] = steps;
  if (checkout?.uses?.split('@')[0] !== 'actions/checkout' || !same(checkout.with, { ref: '${{ github.sha }}',
    'persist-credentials': false, 'fetch-depth': 1, 'sparse-checkout': DEPLOY_SET.join('\n') + '\n', 'sparse-checkout-cone-mode': false }))
    p.push('step 1 must check out exactly github.sha, only the deploy file set, without persisted credentials');
  if (!has(refuse, 'set -euo pipefail', 'test "$GITHUB_REF" = refs/heads/main', 'test "$(git rev-parse HEAD)" = "$GITHUB_SHA"', TIP, TIPTEST)
    || !refuse.run.includes('-type l -print') || !refuse.run.includes('a file outside the deploy set')
    || !refuse.run.includes(`cmp -s ${LIVE} ${STAGING} ||`))
    p.push('step 2 must refuse another ref, a commit that is not the tip, links, files outside the deploy set and a differing workflow');
  if (!pins?.run?.includes('sha256sum --check --strict') || !/ package\.json /.test(pins.run) || !/ package-lock\.json /.test(pins.run))
    p.push('step 3 must pin package.json and package-lock.json by sha256');
  if (node?.uses?.split('@')[0] !== 'actions/setup-node' || !same(node.with, { 'node-version': '22.23.4' })) p.push('step 4 must be setup-node 22.23.4 only');
  if (install?.run !== 'npm ci --ignore-scripts --no-audit --no-fund') p.push('step 5 must be npm ci --ignore-scripts');
  if (!same(configs?.env, Object.fromEntries(VARS.map((v) => [v, `\${{ vars.${v} }}`]))) || !configs.run.includes('jq -n'))
    p.push('step 7 must map exactly the three inert inputs from vars and write the configs with jq');
  if (!same(approval?.env, { GH_TOKEN: '${{ github.token }}' }) || !has(approval, ...GATE_LINES)
    || approval.run.split('\n').filter((l) => ANCHOR.test(l)).length !== 1 || /\|\|\s*true|continue|set \+e/.test(approval.run.replace('read -r base head extra <<<"$parents" || true', '')))
    p.push('step 6 must be the approval gate (before the configs, so it runs without variables): one anchor, owner benculbert, the workflow token only, nothing made harmless');
  if (!has(tip, 'set -euo pipefail', TIP, TIPTEST))
    p.push('step 8 must be the tip-of-main check');
  if (!same(Object.keys(deploy?.env || {}), ['CLOUDFLARE_API_TOKEN', 'WRANGLER_LOG', 'WRANGLER_SEND_METRICS'])
    || deploy.env.CLOUDFLARE_API_TOKEN !== '${{ secrets.CLOUDFLARE_API_TOKEN }}'
    || !has(deploy, 'test -n "$CLOUDFLARE_API_TOKEN" || { echo "deploy token not set"; exit 1; }', 'for w in gate dashboard; do',
      '  npx --no-install wrangler deploy --config "deploy/out/$w.json" --tag "$GITHUB_SHA" --message "commit $GITHUB_SHA"', 'done'))
    p.push('step 9 must hold the token, refuse when it is empty, and deploy both Workers tagged with the SHA');
  if ((text.match(/secrets\./g) || []).length !== 1) p.push('the secret must be named exactly once (step 9)');
  if ((text.match(/github\.token/g) || []).length !== 1 || /GITHUB_TOKEN|\bsecrets\[/.test(text)) p.push('the workflow token may be named once (step 6 env); no indexed secrets');
  if ((text.match(/vars\./g) || []).length !== VARS.length) p.push('vars may be read only by step 7');
  const runs = steps.map((s) => s.run || '').join('\n');
  if (/(^|[\s;&|(])(node|sh|bash|source|\.)\s+(\.\/)?(scripts|src|test|deploy)\//m.test(runs) || /\bnpm (run|test|exec|start)\b/.test(runs))
```
### schema files (origin/build/c4e)
#### schema/registry.sql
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
#### schema/stats.sql
```sql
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
#### schema/labels.sql
```sql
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
### deploy workflow steps 1-2 and 7-9 (origin/main deploy/workflow/deploy.yml)
```json
      "steps": [
        {
          "name": "Check out only the deploy file set of the pushed commit (actions/checkout v4.2.2)",
          "uses": "actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683",
          "with": {
            "ref": "${{ github.sha }}",
            "persist-credentials": false,
            "fetch-depth": 1,
            "sparse-checkout": "/package.json\n/package-lock.json\n/src/*.mjs\n/.github/workflows/deploy.yml\n/deploy/workflow/deploy.yml\n",
            "sparse-checkout-cone-mode": false
          }
        },
        {
          "name": "Refuse anything but the tip of main, the deploy file set and the reviewed workflow",
          "shell": "bash",
          "run": "set -euo pipefail\ntest \"$GITHUB_REF\" = refs/heads/main\ntest \"$(git rev-parse HEAD)\" = \"$GITHUB_SHA\"\ntip=\"$(git ls-remote \"https://github.com/${GITHUB_REPOSITORY}.git\" refs/heads/main | cut -f1)\"\ntest \"$tip\" = \"$GITHUB_SHA\" || { echo \"this commit is no longer the tip of main\"; exit 1; }\ntest -z \"$(find . -path ./.git -prune -o -type l -print)\" || { echo \"a symbolic link was checked out\"; exit 1; }\ntest -z \"$(find . -path ./.git -prune -o ! -type d -print | grep -Ev '^\\./(package\\.json|package-lock\\.json|src/[A-Za-z0-9_-]+\\.mjs|\\.github/workflows/deploy\\.yml|deploy/workflow/deploy\\.yml)$' || true)\" || { echo \"a file outside the deploy set was checked out\"; exit 1; }\ncmp -s .github/workflows/deploy.yml deploy/workflow/deploy.yml || { echo \"this workflow differs from the reviewed copy deploy/workflow/deploy.yml\"; exit 1; }"
        },
        {
          "name": "Refuse any dependency tree but the reviewed one (package.json and lockfile pinned here)",
          "shell": "bash",
          "run": "set -euo pipefail\nprintf '%s  %s\\n' b1b1ef9a3475973113dee882e44b8c3bfd1753cb9fc63a0f607ad141b1c5ef64 package.json c21df33860abdf378f218cbc71a027dd8578649a1370a56d27228606597fe3ab package-lock.json | sha256sum --check --strict --quiet"
        },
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
