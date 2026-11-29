<!-- Refinement of card C4 (Brain task 8c381156), share links dashboard core, epic ac2d3da0. v1, 2026-11-28.
Written early, before C3b-1 and C3b-2 close, at Ben's request to move share links as far as possible without him.
The build Start step (playbook.sprint step 1) re-checks every line below against the state at that time. -->
# C4 refinement: dashboard core (v1)

Card C4 (8c381156), kind build, epic ac2d3da0. Plan: studio-os `docs/specifications/beat-em-share/PLAN-ac2d3da0-v5.md`
on branch `spec/share-links-plan-v5` @159919e (v5 with the v5.1 section 12 changes; v5.2 is the C3a and C3b splits,
which change no C4 text). Sections used: 1 (M2, M4, M7, M10), 2.1, 2.2, 2.4, 2.6, 2.7, 5, 6. Decisions: U1 fd441f20
(a link is shown once; lost means make a new one), P1 e5858da2 (recovery by a one-time code Ben sets in the
Cloudflare dashboard), 466b348e (open-count rule; C1b and C5 only, nothing here). UI contract: the dashboard mockup
under Ben's approval item e5e94226 (section 6 below lists the screens C4 builds).

No live identifier appears in this file: hostnames, the Access team domain, Worker names and database ids are
deploy-time variables (instruction.public-repo-no-identifiers).

## 1. Problem

Nothing can make, end or restore a link yet. The gate (C1a, C1b) only reads the registry; no code writes it, no code
knows who Ben is, and the plan's three safety promises for the dashboard -- a stolen sign-in alone cannot act, a stolen
sign-in alone cannot add a passkey, and a database restore cannot bring a revoked link back -- exist only as plan text.
Still true at share-links `main` 06afbd9: `src/` holds the gate only; `schema/registry.sql` is written by nothing.

## 2. Outcome (what is true when C4 is done) and its evidence

All evidence is class F (fixture tests on the c-box, `npm test`), because C4 deploys nothing. C7 proves the same
handlers live.

1. **Who is Ben.** Every dashboard request is refused unless it carries a Cloudflare Access token that verifies
   (RS256 against the team's published keys, issuer the team, audience the app, not expired) and names Ben's email;
   the Worker never trusts the `Host` header, a query string or a cookie for identity. Evidence: tests with a local
   key pair for: no token, bad signature, wrong issuer, wrong audience, expired, another email, and a good token.
2. **First enrollment and recovery (P1).** The ceremony of plan 2.4 works with no existing credential and refuses
   every shortcut. Evidence: tests for first enrollment with zero passkeys; recovery with the old passkey unavailable,
   after which an assertion by the old passkey is refused; and refusal of: no `ENROLL_CODE` secret, a wrong code, a
   code for another Access session (other subject, or other issue time), an expired request, a used request, a
   replayed registration response, a registration challenge offered as an action challenge and the reverse, and a
   response without user verification.
3. **Every owner action is signed by Face ID over that exact action.** Mint, revoke, renew, pause all, un-pause,
   close for restore, reconcile and reopen each need a fresh challenge bound to the canonical action bytes and the
   Access session, consumed once by one conditional update. Evidence: tests for replay, two concurrent submissions of
   one assertion (exactly one succeeds), an expired challenge, a changed action (any one field), another Access
   session, an assertion without user verification, an assertion by an unknown or removed passkey, and a request with
   a foreign `Origin`.
4. **Links are made with a private label and shown once (U1).** Mint stores the label in the labels database and only
   the token's SHA-256 in the registry (via `src/token.mjs`, the gate's own contract); the token appears in exactly one
   response, marked `no-store`, and nowhere else. Evidence: a test reads every table of both databases after a mint
   and finds no token; a test proves the gate (`createGate` over the same SQLite registry) authorizes the minted
   token and refuses it after revoke.
5. **Revocation is journal-first (plan 2.4) and survives a crash.** Evidence, with a failing-storage fake that can
   stop after any chosen statement: a stop between the journal write and the registry write leaves the entry
   "pending" and the page says "revoke not confirmed"; the next dashboard load re-applies it; applying twice changes
   nothing; Ben is told "revoked" only after both writes.
6. **Restore cannot resurrect a link (plan 2.6).** Close for restore, reconcile and reopen run in the plan's fixed
   order and refuse to skip a step; reopen is refused while any journal entry is pending or failed. Evidence: a test
   drives the real gate code against a SQLite registry through steps 1-5 -- close, raise the generation, restore an
   older copy of the registry (closed flag unset, revoked flag lost), reconcile, reopen -- and asserts the gate refuses
   every request from step 1 (after its 30 s cache) until step 5, and that the revoked link stays refused after.
7. **Stage C of M7 (fixtures half).** The plan's Stage C attempts against the real handlers: every action route
   without Access, with Access but no passkey assertion, and a registration with no code set in the Cloudflare
   dashboard. Evidence: one test file whose rows are those attempts, each with the expected refusal; the C7 live half
   reuses the rows.
8. **The pages match the approved mockup** (section 6) and render text only. Evidence: a Playwright WebKit run at
   phone size (390 x 844) walks every C4 screen against a local fake of the dashboard Worker with fake passkeys
   (a virtual authenticator in Chromium for the WebAuthn calls, since WebKit has none in Playwright), records any
   `pageerror` or console error (instruction.browser-first-ui-debug), and screenshots each screen for the review; a
   test feeds hostile labels and app names (`<img onerror>`, `</script>`, very long text) and asserts they appear as
   literal text.
9. **M10 for the dashboard.** No label in any URL, query string, response header or log line; observability stays
   off (config, C7). Evidence: a grep test over `src/` and a handler test that inspects every response's headers and
   location for a planted label.

Not proven here (each named with its card): anything live (C7), the catalog, stats, register-app and metadata views
(C5), the publisher (C6), iPhone persistence (C8).

## 3. Fit

### 3.1 How it really runs

- **Code**: new modules in `src/` (flat, `.mjs` only: the deploy job checks out nothing else), entry
  `src/dashboard.mjs`. The dashboard's pages, stylesheet and browser script are string constants in `.mjs` modules,
  served from the Worker's own origin, because the deploy file set has no other file type.
- **Bindings** (names only): `REGISTRY` (D1, read and write), `LABELS` (D1, read and write: labels, passkeys,
  enrollment requests, challenges, the journal), `STATS` (D1, read; used by C5). No KV binding. Variables:
  `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `OWNER_EMAIL`, `DASHBOARD_ORIGIN` (the relying-party id and expected origin
  come from this variable, never from the request), `REGISTRY_GENERATION` (the same value the gate gets). Secret:
  `ENROLL_CODE`, set only by Ben in the Cloudflare dashboard.
- **Deploy path**: none in C4. The deployed dashboard stays inert. The real dashboard config (bindings and variables
  above) is written by the workflow, so going real is a workflow change; C4 folds that change into C7's (one
  workflow-change visit for Ben, not two). This is a deviation from plan 6.2's list ("C4 going real for the
  dashboard") that removes a Ben sitting and changes no outcome; noted on C7.
- **Dependencies**: `@simplewebauthn/server` 14.0.3 and `jose` 6.2.12, the versions the front desk already runs in a
  Worker (studio-os front-desk `src/desk.ts`, `src/agent.ts`). Chosen over hand-written CBOR and COSE parsing
  (instruction.try-native-before-custom; the hand-written route is about 130 lines of new cryptographic parsing).
  Installed with `sandbox-run --net` (instruction.cbox-scope-is-not-authority) and `--ignore-scripts`; the lockfile
  is reviewed whole. Consequence: `package.json` and the lockfile change, so the workflow's pinned hashes no longer
  match and every deploy run after C4's merge refuses at the pin step until C7's workflow change moves the pins. That
  is fail-closed, and between C4 and C7 no deploy is needed: both Workers are inert and the Cloudflare rollback (plan
  2.6) does not use the workflow. The gate bundle does not import either package (a test asserts the gate's import
  graph).
- **Storage writes and their order** (D1 has no transaction across two databases; within one database each step is
  one statement or one `batch`):
  - *Mint*: labels row `minting` with the token hash, label, app, expiry -> registry `INSERT` link -> labels row
    `shown`; the token is returned only after the last write. A `minting` row found later means the token was never
    shown: reconcile revokes that link (journal-first) and marks the row `void`.
  - *Revoke, pause all, un-pause*: journal entry `pending` (sequence number, kind, target, value) -> registry update
    -> journal entry `applied`.
  - *Renew*: refused for a revoked link (journal or registry); else one registry update of `expires_at`. Renewals
    are not journaled: one lost to a restore fails closed (the link ends earlier).
  - *Reconcile*: re-applies every journal entry in sequence order (revoke final; pause state ends at the latest
    entry); revokes every registry link that has no labels row (an unknown link); revokes every `minting` link.
  - *Close / reopen*: close sets registry `state.closed = 1`; reopen, only after a reconcile in the same restore flow
    leaves zero pending, zero failed and zero unknown, sets `state.generation` to the dashboard's
    `REGISTRY_GENERATION` and `closed = 0` in one statement.
- **Registry schema**: unchanged (`schema/registry.sql` already has `closed`, `paused_all`, `generation`), so the
  gate-dashboard contract does not change in C4 (DESIGN-deploy-boundary 4.9's compatible-steps rule holds trivially).
  New: `schema/labels.sql`. Applying it to the live database is C7's.
- **Rollback lever**: none needed in C4 (nothing deployed). For the code: revert the merge.

### 3.2 Standards

Rules in force: instruction.cross-model-review-security-architecture, instruction.review-rounds-until-aligned,
instruction.public-repo-no-identifiers, policy.no-secret-location-disclosure (dashboard error text names no
credential location), instruction.app-exposure-doors (dashboard is door 2, decision D1 e7317075),
instruction.control-must-refuse-unsafe-case (Access and passkey count only after their Stage C refusals),
instruction.mockup-first-ui, instruction.orient-the-person (every page says where Ben is and what comes next),
instruction.browser-first-ui-debug, instruction.size-gates and plan section 5's 200-code-line stop,
instruction.quality-thresholds, instruction.try-native-before-custom, instruction.cbox-scope-is-not-authority
(dependency install in `sandbox-run`), instruction.never-commit-secrets. Principles: Lean (no per-app pause screen,
no extra-passkey screen: the mockup has neither), Traceable, Composable. Repo contract: share-links `CLAUDE.md`
(agents never write `.github/workflows/`, never merge; commit identity; history scan and guard before every push).
Patterns: front-desk Access check (`src/agent.ts`) and passkey ceremonies (`src/desk.ts`). Directives: this is a
studio project with no Project Directives page entries that C4 relies on beyond the decisions named above.

### 3.3 Threats (who, past which control, what harm)

- **D1 Stolen Access session** (a copied cookie or a phone left unlocked): past Access; cannot act (every action
  needs a fresh UV assertion bound to the challenge), cannot enroll (needs the code set with the Cloudflare login).
  Harm if both are stolen: an attacker with Ben's Cloudflare login already owns the account; accepted.
- **D2 Replay or race of an assertion**: refused by the single conditional consume (`UPDATE ... WHERE used = 0`,
  `meta.changes === 1`).
- **D3 Action swap**: the page asks for Face ID for "revoke A" while a script submits "revoke B": refused, the
  canonical action is stored with the challenge and compared byte for byte.
- **D4 Cross-site request**: a foreign page posts to the dashboard with Ben's Access cookie: refused by the `Origin`
  check and, independently, by D3 (it has no assertion).
- **D5 Crash between two databases**: journal-first and mint-first-in-labels orders above; reconcile repairs.
- **D6 Restore resurrects a revoked link**: generation lock (gate, C1a) + journal reconcile + reopen gated on zero
  pending; unknown registry links are revoked.
- **D7 XSS through a label or app name**: text-only rendering (`textContent`, no `innerHTML`), dashboard CSP
  `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'none';
  base-uri 'none'; frame-ancestors 'none'`, validation (label 1-60 characters, no control characters).
- **D8 Relying-party confusion**: RP id and origin from `DASHBOARD_ORIGIN`, never from the request.
- **D9 Another key sets `ENROLL_CODE`**: a Cloudflare key with Workers Scripts edit can set a Worker secret. The
  deploy key can (it is the deploy boundary, plan 2.5); the release key must not: C3b-1 found it can list scripts,
  and its key-scope experiment must show it cannot write a secret. **Pending on C3b-1**; if it can, C4's ceremony
  is not sound and goes back to Ben with a replacement-key recommendation.
- **D10 Supply chain**: two new packages and their dependencies run inside a trusted runtime. Exact versions, the
  lockfile reviewed whole, installs without scripts, the gate does not import them.
- **D11 Lost phone (the "Pause all needs a passkey" gap)**: see 3.4.

### 3.4 Stopping all friend access when Ben's passkey is unavailable

Plan 2.6 gives one emergency stop, "pause all", and it needs a passkey; the plan does not say what Ben does when the
phone holding it is gone. Route, in order of preference (no new credential, no spending, no new authority; every
step uses logins Ben already holds):

0. **Often nothing is lost.** A passkey saved to iCloud Keychain or 1Password syncs to Ben's other devices; on any of
   them he signs in through Access and taps Pause all as usual. The lost phone cannot use the passkey without its
   Face ID or passcode.
1. **Recover, then pause** (minutes; keeps the dashboard's own record): on any device, Access sign-in -> "Recover:
   replace all passkeys" -> set `ENROLL_CODE` with the share-account Cloudflare login -> new passkey -> Pause all.
   Recovery removes every old passkey in the same update.
2. **Immediate stop without the dashboard** (seconds; for "friends must stop now" or "the dashboard is unreachable"):
   in the Cloudflare dashboard, signed in with the share-account login, turn off the gate Worker's workers.dev route.
   Every friend request then fails at Cloudflare's edge, before any studio code. Then do step 1 and Pause all, and
   only then turn the route back on (the gate then refuses everyone because of the pause). Stated limits: the next
   deploy turns the route on again (the configs say `workers_dev: true`), so Pause all must be set before any deploy;
   the dashboard cannot see the route state, the daily checker (M8) does. The exact taps are FROM MEMORY: C7 proves
   them on the deployed service before any friend link exists, and writes them into the go-live steps.
   Rejected alternatives: rolling the gate back to an inert version (works too, but picking the right version among
   many on a phone is error-prone; kept as the backup in plan 2.6); writing `paused_all` by hand in the D1 console
   (bypasses the journal, so a later restore could undo it silently, and a typing slip on a phone could break the
   state row).

This is how-work inside approved decisions (P1, plan 2.6 recovery by the Cloudflare dashboard), so it is not a Ben
decision. Two follow-ons: the mockup's recovery screen says "use the close-for-restore steps or the Cloudflare
sign-in", but close for restore needs a passkey too; the C4 pages use the route above instead (copy in section 6),
and the mockup should be corrected to match before Ben approves it. And the lost-phone route goes into C7's go-live
steps sheet, with the route-toggle drill.

### 3.5 Size and the split

Measured anchors: C1a's whole authorization boundary is 120 code lines; C3a-2 came in at 252. Estimate for C4 as
written, code lines only (tests excluded):

| Part | Code lines |
|---|---|
| Access check (`jose`) | 30-40 |
| Passkey ceremonies and verification (`@simplewebauthn/server`) | 60-80 |
| Enrollment requests, challenges, passkey store, canonical action encoding | 80-100 |
| Labels schema, mint, revoke, renew, pause, journal, reconcile, close, reopen | 120-150 |
| Router, origin and response helpers | 40-50 |
| Pages, stylesheet and browser script for the section 6 screens | 200-250 |
| **Total** | **530-670** |

That is about three times plan section 5's 200-code-line stop and more than one session. Proposed re-cut (each part
is one session, keeps C4's outcome and order, and C5 then depends on the last part):

- **C4a -- who is Ben** (about 170-220): Access check; enrollment and recovery ceremonies; the owner-action challenge
  primitive and its verification; `schema/labels.sql` tables for passkeys, enrollment requests and challenges;
  outcomes 1, 2, 3 and the matching Stage C rows (outcome 7), proven on a stub action.
- **C4b -- what Ben can do** (about 160-200): labels and journal tables; mint, revoke, renew, pause all, un-pause,
  reconcile, close and reopen as JSON routes behind C4a's primitive; outcomes 4, 5, 6, 9 and the rest of 7.
- **C4c -- the pages** (about 200-250): the section 6 screens over C4b's routes; outcome 8. If it measures over 200
  at its own refinement, the restore wizard moves to C5.

A split creates new cards, so it is Ben's decision (as for C3b, item ef7136fb). Until he answers, C4 stays one card,
not Defined.

## 4. Epic outcomes moved and dependents

Moves O2 (hand out), O4 (control), O7 (only Ben holds the keys: the dashboard's half) and the plan 2.6 recovery
promise; measures M2 and M4 (their F parts), M7 Stage C (fixtures half), M10 (dashboard). Depends on: C3b-1 (Access
attached and probed; the release-key secret-write result, D9), C3b-2 (D1 Time Travel behaviour, which outcome 6's
fake must mirror), the mockup approval (e5e94226). Cards that depend on C4: C5 (views over C4's routes and
primitive), C7 (live deploy, ceremony and drills).

## 5. Measures (instruction.major-feature-refinement-measures)

C4 changes who can approve what, so it states its measures. After C7 ships the dashboard:
- **M7 Stage C live**: every attempt in outcome 7 refused on the deployed service, read at C7 and on every dashboard
  change (live rows reuse C4's fixture rows).
- **Action binding**: for every owner action in a live session, the journal or labels row and the consumed challenge
  name the same canonical action; read by C7's drill and by /verify on every dashboard change.
- **Revoke lands**: M4, refused within 60 s after Ben's revoke, read by the checker at go-live and each gate change.
- **Restore safety**: in C7's drill, no success response between close + 60 s and reopen; canary 2 stays refused.
Fit by the how blocks: role (Ben = sole link issuer and approver; dashboard Worker = enforcer of his signature),
performer (Ben on iPhone Safari; the dashboard Worker), tool (dashboard pages; Cloudflare dashboard for the code and
the emergency route toggle), resource (registry, labels D1; passkeys; enrollment codes), work (enroll once; per link
mint, revoke, renew; restore rarely), authority (Access + passkey per action; code set only with the Cloudflare
login; nothing delegated to agents). None of the six is "does not apply".

## 6. UI contract (from the mockup under item e5e94226)

C4 builds these screens, with the mockup's wording unless changed below. Every page carries the footer "Passkeys: N,
last changed <date>" and a "Where you are / what next" line.

1. **First-time setup**, steps 1-3 plus done: add a passkey (0 on file) -> one-time code (30 minutes, one use) with
   the three Cloudflare steps and the "never into a chat" warning -> "I saved it, continue" -> Face ID -> "Passkey
   added", with the reminder to delete the used secret. The mockup's placeholder for the 1Password item stays out of
   the public repo: the page says "the share-account Cloudflare login" and the exact item name goes in Ben's go-live
   steps in chat (policy.no-secret-location-disclosure).
2. **Make a link**: app, private label, 3/14/30/90 days ("Ends <date>, 00:00 UTC", the UTC midnight that many days
   after today), the shown-once note -> "Make link (Face ID)".
3. **Link made, shown once**: the link, "Copy link", the send-only-to-them note, "I copied it, show my links".
4. **Links for an app** (C4's minimal list): label, state (active, paused, revoked, "revoke not confirmed"), end
   date, Revoke and Renew. The opens, days active, last seen, previews and "may be incomplete" columns and their
   definitions are C5's.
5. **Revoke one**: confirm text, "Revoke (Face ID)", and the two result states ("Revoke not confirmed yet" / "Revoked").
6. **Renew**: days picker as in 2, "Renew (Face ID)".
7. **Pause all / un-pause**: the mockup's emergency-stop text; "Pause everything (Face ID)"; when paused, a banner
   and "Un-pause (Face ID)".
8. **Recovery**, steps 1-4 plus done, as the mockup, with one copy change: "Links already sent keep working. If you
   fear someone has the phone and you cannot use a passkey on another device, finish this recovery and then tap
   Pause all; to stop friends at once, turn off the gate's address in Cloudflare (steps in your go-live sheet)."
9. **Close for restore**: the five-step wizard, "Close the gate (Face ID)", the step-2 wait for the raised
   generation, "Restore done, reconcile", the reconcile result ("N of N entries applied, 0 failed", plus unknown and
   never-shown links revoked), and "Reopen the gate (Face ID)", locked until the result is clean.

Not in C4: My apps catalog with versions, stats, register an app (C5). The mockup's "Your phone asks for Face ID to
approve exactly ..." is kept, but the words are shown on the page; the Face ID sheet itself shows only the site name.

## 7. Captures

Open captures linked to epic ac2d3da0 (Brain search 2026-11-28): **b19a0ce0** (clean steady-state release: merge in
the GitHub app, deploy prompt only when the service changes) -- left, with reason: it changes the main lock and the
deploy workflow, is its own security-reviewed card, and C4 deploys nothing, so C4's merge asks use the merge route in
force when they are made. The C3b-1 card's notes that touch C4: Access is attached in C3b-1; the Access team domain is
in the deny list (never committed here); the release key can list Worker scripts (D9).

## 8. Ben moments

1. **Mockup approval** (taste; instruction.mockup-first-ui; item e5e94226): before the build starts; blocking.
2. **The split** (launch; plan section 5 and playbook.sprint refinement): approve C4a, C4b, C4c in order, replacing
   C4; blocking for Defined; item drafted by this refinement, filed by the coordinator.
3. **Each merge** (authority; repo procedure: agents never merge): one standard merge ask per C4 pull request (link,
   Safari, the current merge route; reject the run it starts, since the pins refuse it and nothing would change).
No deploy, credential, spending or passkey step in C4: the live ceremony is C7's sitting 3. Grouped: 1 and 2 can be
answered in one decision-page sitting.

## 9. Pending

- Mockup approval (e5e94226), with the recovery copy change of section 6 item 8 folded into the mockup first.
- Ben's split decision (section 3.5).
- C3b-1: Access attached and probed on the inert dashboard; release-key secret-write result (D9).
- C3b-2: D1 Time Travel restore behaviour, mirrored by outcome 6's fake.
- Plan text: 2.6 gains the lost-phone route of 3.4 and 6.2 loses "C4 going real" (C7 carries it), in the next plan
  version.

Refined 2026-11-28 against share-links@06afbd9 (main), studio-os@7bb5402 (main), plan spec/share-links-plan-v5@159919e,
front-desk@528b285 (patterns only).
