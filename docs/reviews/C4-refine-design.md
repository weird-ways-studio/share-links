<!-- Refinement of card C4 (Brain task 8c381156), share links dashboard core, epic ac2d3da0. v6, 2026-11-28.
v6 answers Codex r5 (REVIEW-codex-C4-refine-r5.md, 1 fix-now; section 14; UNREVIEWED). v5 answered Codex r4 (REVIEW-codex-C4-refine-r4.md, 2 fix-now; section 13; UNREVIEWED: r4 was the fourth round). v4 answered Codex r3 (REVIEW-codex-C4-refine-r3.md, 4 fix-now; section 12). v3 answered Codex r2 (REVIEW-codex-C4-refine-r2.md, 7 fix-now; section 11) and records Ben's approval of mockup v2
(chat 2026-11-28: "This looks much better. Let's roll with it"; item e5e94226 closed).
v1 (de67514) went to Codex r1 (REVIEW-codex-C4-refine-r1.md, 9 fix-now); v2 answers every r1 finding (section 10)
and moves the UI contract to the v2 mockup (Ben's feedback "It feels like a lot. Could it be a simpler cleaner
Design?"; not yet approved). Written early, before C3b-1 and C3b-2 close; the build Start step (playbook.sprint
step 1) re-checks every line against the state at that time. -->
# C4 refinement: dashboard core (v6)

Card C4 (8c381156), kind build, epic ac2d3da0. Plan: studio-os `docs/specifications/beat-em-share/PLAN-ac2d3da0-v5.md`
on branch `spec/share-links-plan-v5` @159919e (v5 with the v5.1 section 12 changes; v5.2 is the C3a and C3b splits,
which change no C4 text). Sections used: 1 (outcomes O2, O4, O7; M2, M4, M7, M10), 2.1, 2.2, 2.4, 2.6, 2.7, 5, 6.
Decisions: outcomes 573c1758; U1 fd441f20 (a link is shown once; lost means make a new one); P1 e5858da2 (recovery by
a one-time code Ben sets in the Cloudflare dashboard); D1 e7317075 (dashboard is door 2). UI contract: the v2
dashboard mockup, approved by Ben in chat 2026-11-28 ("This looks much better. Let's roll with it"; item e5e94226).

No live identifier appears in this file: hostnames, the Access team domain, Worker names and database ids are
deploy-time variables (instruction.public-repo-no-identifiers).

## 1. Problem

Nothing can make, cancel or restore a link yet. The gate (C1a, C1b) only reads the registry; no code writes it, no
code knows who Ben is, and the dashboard's safety promises -- a stolen sign-in alone cannot act or add a passkey, a
cancelled link stays cancelled through crashes and a database restore -- exist only as plan text. Still true at
share-links `main` 06afbd9: `src/` holds the gate only; `schema/registry.sql` is written by nothing.

## 2. Outcome and evidence

All evidence is class F (fixture tests on the c-box, `npm test`): C4 deploys nothing; C7 proves the same handlers
live. **Test harness (applies to every outcome):** tests drive the production router (`src/dashboard.mjs`'s
`fetch`) over the production D1 adapters running on `node:sqlite`; the real `@simplewebauthn/server` verification
runs against a software authenticator in the test (ES256 key, `none` attestation, real CBOR and signatures);
storage faults are injected under the adapter by a wrapper faithful to D1: a `batch` is one transaction (a failing
statement rolls the whole batch back; a conditional statement matching no row is not a failure and reports
`changes: 0`); the wrapper can (a) fail any statement, rolling back its batch, (b) commit a whole batch or single
statement and then lose the acknowledgement, and (c) hold a handler before any batch or single statement until
released, so independent handlers interleave between transactions, never inside one. `PRAGMA foreign_keys = ON`
matches D1's default enforcement. Every test collects every `console` call and every response (status,
headers, body) for the leak checks of outcome 9.

1. **Who is Ben.** Every dashboard request is refused unless it carries a Cloudflare Access token that verifies
   (RS256, the team's keys, issuer the team, audience the app, not expired) and names Ben's email. Identity never
   comes from `Host`, a query string or a cookie. Mutating requests also need `Origin` equal to `DASHBOARD_ORIGIN`.
   Evidence: no token, bad signature, wrong issuer, wrong audience, expired, another email, foreign `Origin`, good.
2. **Enrollment, adding a passkey and recovery (P1).** Plan 2.4's ceremony, with the commit contract of 3.1.
   Evidence: first enrollment with zero passkeys; adding a second passkey from Menu > Passkey setup; recovery with the
   old passkey unavailable, after which the old one is refused; refusal of: no `ENROLL_CODE`, a wrong code, another
   Access session (other subject or other issue time), an expired or used request, a mode other than the one the
   request was made for, a replayed registration response, **two valid registration responses for one request
   (exactly one success response and one passkey)**, **two concurrent recovery completions (exactly one wins; the loser stores
   nothing)**, a registration challenge offered as an action challenge and the reverse, a response without user
   verification, a fault at every statement of the completion batch (nothing partial survives), a valid recovery
   with zero and with several unused action challenges (both report success), and a lost acknowledgement after the
   whole batch commits (the read-back reports the true winner).
3. **Every owner action is signed over that exact action.** Mint, cancel, renew (only if Ben keeps it, section 9), pause all,
   un-pause, close for restore, reconcile and reopen each need a fresh challenge bound to the canonical action bytes,
   the Access session and the credential-set revision, consumed once in the same batch that makes the action's first
   durable write. Evidence: replay; two concurrent submissions of one assertion (exactly one succeeds); expired
   challenge; any one field of the action changed; another Access session; no user verification; an unknown
   passkey; **recovery interleaved with an action at each step (verification read, consume): an action whose passkey
   was removed before its consume commits is refused; one consumed before recovery committed stands; its
   authorization record (3.1 action table) says so.**
4. **A link is made with a private label and shown once (U1).** Only the token's SHA-256 is stored (via
   `src/token.mjs`); the token is in exactly one response, `no-store`. Permitted exposures of a token: the one dashboard mint response and the link shown on
   that page; on the friend's side, the link's own query string, the gate's single redirect and its `Set-Cookie`
   (C1a). Evidence: after a mint, no table of either database, no dashboard log line, URL, redirect, header or other
   dashboard response holds the token; the real gate (`createGate` over the same registry)
   authorizes it and refuses it after cancel; the shown-once page, after Back, Forward, reload and a `pageshow` from
   the back-forward cache, shows no token (the page holds it only in memory and clears it on `pagehide`), and a mint response that
   arrives after Ben has navigated away is dropped, never rendered.
5. **Cancel and pause are journal-first and correctly ordered.** Evidence: a fault between the journal and registry
   writes leaves the entry pending ("not confirmed yet" on the page) and the next load applies it; applying twice
   changes nothing; **an earlier un-pause stalled behind a later pause and then released leaves the registry paused**;
   **reconcile run concurrently with a new pause leaves the newest state**; Ben is told "cancelled" or "paused" only
   after both writes. If renew is kept: renew before expiry, after expiry with a held cookie and with
   the original link, refusal of a shorter expiry, two different extensions completing in reversed order (the later
   expiry wins), and a restore that loses an extension (the earlier expiry returns: fail closed).
6. **A registry restore cannot resurrect a link** (registry restored, labels database intact: the only restore C4
   covers). Evidence: the real gate code against a SQLite registry through the restore protocol of 3.1, with a crash
   and restart at every phase, two restore cycles in a row, a stale reconcile or reopen request from an earlier
   phase or flow, an earlier flow's re-close and then reopen statements delayed until a later flow is closed, before and after its restore (they open nothing), any action attempted while a flow is `reopening` (refused), a crash in `closing` before the close statement runs
   (the restart retries the close and reports neither reconciliation nor `open`), a
   cancel committed just before the reopen claim with its registry write stalled (forces another reconcile), a cancel
   attempted while the flow is `reopening` (refused, no journal entry), a cancel after `open` (ordinary), a delayed
   same-flow re-close after a successful reopen, with a restart and a lost acknowledgement (it changes nothing; the
   phase reads `open`), a restore to a
   point before an app existed (the cancel tombstone still lands), a gate deploy that succeeds with a failed
   dashboard deploy (the flow waits, the gate refuses), and a cancel, a pause and a mint arriving during maintenance: the gate refuses every request from
   close (after its 30 s cache) until reopen, and every link cancelled before or during the flow stays refused after.
7. **Stage C of M7 (fixtures half), route by route, each with its positive case** (so a handler refusing
   everything fails):

   | Route | Refused when | Accepted when |
   |---|---|---|
   | every owner action (outcome 3) | no Access; Access but no assertion; a stale, replayed or foreign assertion | Access + a fresh valid assertion over the stored action |
   | enrollment start | no Access | Access (no assertion: first enrollment and recovery need none) |
   | registration challenge | no Access; no or wrong `ENROLL_CODE`; another session; expired or used request | Access + the code set for this waiting request |
   | registration completion | no Access; anything outcome 2 refuses | Access + a valid registration response to the request's current challenge, winning the claim |

   The C7 live half reuses the rows.
8. **The pages match the v2 mockup** (section 6) and render text only. Evidence: the actual pages served by the
   router (not a copy) in Playwright WebKit at 390 x 844: every screen in section 6, no `pageerror` or console error
   (instruction.browser-first-ui-debug), a screenshot per screen for the review; separately, the passkey calls in
   Chromium with a virtual authenticator (WebKit in Playwright has none), each labelled with its browser; hostile
   labels and app names (`<img onerror>`, `</script>`, long text) appear as literal text.
9. **M10 for the dashboard.** Labels may appear only in authenticated dashboard page and JSON responses to Ben
   (the links list, the confirm sheet, the shown-once page), in `LABELS`, and in his POST bodies. A planted label
   never appears in a dashboard URL, query string, redirect, response header, log line (collected `console` output,
   error paths included), any registry or stats table, or any gate response. A planted token appears only in the
   exposures outcome 4 permits (the dashboard mint response and its page; the link's query string, the gate's
   redirect request and its `Set-Cookie`), never in a redirect `location`, another header, a log line or another
   response.
   This proves absence in what the tests can see; Cloudflare's own request logs are off by config (C7, M10).
10. **Final integration (owned by C4e, the last part):** outcomes 3, 4, 7 and 9 re-run over the completed router
    and pages, every final action route included; the earlier parts' rows are not enough on their own.
11. **The dashboard bundles under the pinned toolchain.** `wrangler deploy --dry-run` (the pinned 4.160.1) bundles
    `src/dashboard.mjs` with both packages; a test asserts the gate's import graph contains neither package.

Not proven here: anything live (C7); app versions in the catalog, per-link stats, register an app, the definitions
page (C5); the publisher (C6); iPhone persistence (C8).

## 3. Fit

### 3.1 How it really runs

- **Code**: new flat `.mjs` modules in `src/` (the deploy job checks out nothing else), entry `src/dashboard.mjs`.
  Pages, stylesheet and browser script are string constants served from the Worker's own origin.
- **Bindings** (names only): `REGISTRY` (D1, read/write), `LABELS` (D1, read/write: labels, passkeys, enrollment
  requests, challenges, journal, restore flows), `STATS` (D1, read; C5). No KV. Variables: `ACCESS_TEAM_DOMAIN`,
  `ACCESS_AUD`, `OWNER_EMAIL`, `DASHBOARD_ORIGIN` (relying-party id and expected origin; never from the request),
  `REGISTRY_GENERATION` (the same value the gate gets in the same run). Secret `ENROLL_CODE`, set only by Ben.
- **Deploy path**: none in C4; both Workers stay inert. C4's merge carries one workflow change (the package pins,
  below), as plan 6.2 lists; the dashboard's real config is C7's workflow change.
- **Dependencies**: `@simplewebauthn/server` 14.0.3 and `jose` 6.2.12, the versions the front desk runs in a Worker
  (instruction.try-native-before-custom; the hand-written alternative is about 130 lines of new cryptographic
  parsing). Installed with `sandbox-run --net` and `npm install --ignore-scripts`; the lockfile is reviewed whole.
  **Transition (corrected at build, 2026-11-28):** the repo's own workflow tests require the reviewed workflow's
  package pins to equal the committed package files, so adding the packages is a workflow change in C4 itself: the
  agent's PR moves the pins in `deploy/workflow/deploy.yml` (build/c4 642e8e7) and Ben's copy PR follows, as plan
  6.2 already lists for C4. Only the pins change; both Workers stay inert until C7, which still owns the dashboard's
  real config.
- **Two databases, no shared transaction.** Within one database each step is one D1 `batch` (all statements commit
  or none). A conditional statement that matches no row does not fail a batch, so every guarded batch has **exactly
  one guard, on one row, as its first statement**: it sets a fresh random, single-use claim value only if every
  condition holds; every later statement is conditional on that row carrying that claim (`WHERE EXISTS (SELECT 1
  ... claim = ?)`). No statement in a guarded batch writes anything unconditionally, so a lost guard leaves the
  whole batch without effect. **Success** is read from exactly two one-row results named per batch: the
  guard (`changes === 1`) and the batch's **completion effect**, a single-row statement (also `changes === 1`).
  Cleanup statements of variable cardinality (deleting older passkeys, voiding challenges) are never read for
  success. A lost acknowledgement after the whole batch commits is resolved by reading the guarded row back (its
  claim value says which handler won).
- **Enrollment completion** (one `LABELS` batch). The registration challenge lives on the request row itself
  (`challenge`, `challenge_expires`); issuing a challenge replaces the previous one, so a request has at most one
  live challenge. Completion effect: the passkey insert. Guard: claim the request (state waiting, unexpired, same session, same mode, `challenge` equal to
  the one the response signed, challenge unexpired) -> insert the passkey -> for mode `recover` only: delete every
  other passkey, increment the credential-set revision, and void every unused action challenge, all conditional on
  the claim. The mode (`add` or `recover`) is fixed when the request is made. One waiting request at a time; a new
  one voids the old.
- **Owner action authorization commit** (one `LABELS` batch): guard: claim the action challenge (unused, unexpired,
  same session, canonical bytes equal, stored credential-set revision equal to the current one, the asserting
  passkey still present, and for widening actions no restore flow active) -> update that passkey's sign counter ->
  the action's authorization record (table below), conditional on the claim. Verification happens before this
  batch; membership and revision are checked inside it, so a passkey removed between verification and commit is
  refused. An action committed before a recovery stands (it was authorized when it committed). The consumed
  challenge row keeps the canonical action and its commit time, so every action leaves a record even when it has no
  journal entry.

  | Action | Authorization record (same batch as the claim) | Success shown when | Interrupted (crash or lost reply) |
  |---|---|---|---|
  | mint | labels row `minting` | `shown` update changed one row | `minting` older than 10 min is voided and cancelled by reconcile |
  | cancel | journal entry `pending` | registry write done, entry `applied` | next load re-applies the entry |
  | pause / un-pause | journal entry `pending` with its sequence | registry write done, entry `applied` | next load re-applies; `pause_seq` drops stale writes |
  | renew (if kept) | consumed challenge (canonical action with the resulting expiry) | registry update changed one row | Ben sees "not confirmed"; retrying needs a new Face ID; never replayed by reconcile (a lost renewal fails closed) |
  | close, reconcile, reopen | `restore_flows` phase change | registry write done and read back | the next load resumes the phase recorded in `restore_flows` |
- **Journal and registry effects.** Journal entries have a sequence number from `LABELS` and an immutable target:
  link targets are `(token_hash, app)`, never `links.id` (a restored registry can reuse ids). Registry writes:
  - *Cancel*: one registry batch: `INSERT INTO cancelled (token_hash) VALUES (?) ON CONFLICT DO NOTHING`, then
    `UPDATE links SET revoked = 1 WHERE token_hash = ?`. `cancelled` is a new registry table with no foreign key (a
    restore that removes the link or its app cannot make the tombstone fail), which the gate does not read; every
    link insert is `INSERT ... SELECT ... WHERE NOT EXISTS (SELECT 1 FROM cancelled WHERE token_hash = ?)`, so a
    cancel of a link the registry does not (yet) hold blocks a later insert. No app row is ever created by a cancel.
  - *Pause all / un-pause*: `UPDATE state SET paused_all = ?, pause_seq = ? WHERE id = 1 AND pause_seq < ?` -- a
    stale write is a no-op whatever order handlers finish in. Registry schema additions: `state.pause_seq`, `state.maint_flow`
    and the `cancelled` table; the gate's query names its columns and ignores all three (compatible; the live
    schema does not exist yet).
  - *Renew* (only if Ben keeps it): extends only. The signed action carries the resulting absolute expiry; `UPDATE links SET
    expires_at = ? WHERE token_hash = ? AND revoked = 0 AND expires_at < ?`. Shortening is not offered (cancel and
    make a new link). A renewal lost to a restore leaves the earlier, shorter expiry: fail closed. Not journaled.
  - *Mint*: authorization batch writes the labels row `minting` (token hash, label, app, expiry) -> registry
    insert guarded by the `cancelled` tombstone and `ON CONFLICT(token_hash) DO NOTHING` -> `LABELS`: `UPDATE labels SET state = 'shown' WHERE id = ?
    AND state = 'minting'`; the token is returned only if that update changed one row. Cleanup of an abandoned mint
    (by reconcile, for `minting` rows older than 10 minutes): one batch `UPDATE labels SET state = 'void' WHERE id = ?
    AND state = 'minting'` plus a cancel journal entry conditional on it, then the cancel upsert. Either `shown` or
    `void` wins, never both; a late insert after `void` is blocked by the tombstone. A lost acknowledgement after `shown`
    commits means Ben may not have the link: the page says so, and U1 applies (cancel it, make a new one).
- **Restore protocol** (plan 2.6 made durable; registry restore with `LABELS` intact). A `restore_flows` row in
  `LABELS` holds the phase, the target generation and the journal sequence reconciled through. While a flow is not
  `open`, the authorization batch refuses mint, renew and un-pause (they would widen access); cancel and pause stay
  allowed (they only narrow, and are journaled).
  Only one flow is active at a time (a unique partial index in `LABELS`); flow numbers and target generations come
  from a counter in `LABELS` that only grows, so a later flow always has a larger number and a larger target than
  any earlier one, even after a registry restore.
  The registry's own `WHERE` fences every state-row write (`F` = this flow's number, `T` = its target):

  | Transition | Statement | An older flow's delayed copy |
  |---|---|---|
  | close (1) | `SET closed = 1, maint_flow = F WHERE id = 1 AND maint_flow < F` | cannot lower a newer `maint_flow` |
  | re-close after restore (4) | `SET closed = 1, maint_flow = F WHERE id = 1 AND (maint_flow < F OR (maint_flow = F AND generation <> T))` | cannot overwrite a newer fence, and cannot undo this flow's own completed reopen (after reopen `generation = T`) |
  | reopen (5) | `SET generation = T, closed = 0 WHERE id = 1 AND closed = 1 AND maint_flow = F AND generation <> T` | matches only while this flow's fence holds |

  Recovery dispatches on the phase recorded in `restore_flows` first, then the registry row: in `closing`, retry
  the close statement and finish its 60 s wait and read-back (nothing later is attempted or reported); in `closed`
  or `generation_raised`, wait for Ben's step; in `restored` or `reconciled`, the read-back below applies; in
  `reopening`, retry the fenced reopen. Within `restored`, `reconciled` and `reopening`, every reachable registry
  state has one answer: `maint_flow = F, generation = T, closed = 0`
  = reopened (phase becomes `open`); `maint_flow = F, generation <> T, closed = 1` = closed by this flow (resume
  the recorded phase); `maint_flow = F, generation = T, closed = 1` is unreachable by the fences above (a test
  asserts it never appears); `maint_flow < F` = restored row not yet re-closed (resume step 4); `maint_flow > F`
  = superseded (the request stops and says so). Old re-close then old reopen during a later flow: before the
  later flow's restore, `maint_flow` holds the later number, so both copies match nothing; after it, the gate runs
  the later target, so an older target opens nothing (generation lock, C1a).
  1. `closing`: Face ID; the close statement; after 60 s and a read-back the flow is `closed`. `T` = the next
     counter value (above every generation used before), shown to Ben for his redeploy.
  2. `closed` -> `generation_raised` when the dashboard's own `REGISTRY_GENERATION` equals the target. The workflow
     deploys the gate first and stops on its failure, so a dashboard carrying the new value means the gate upload in
     the same run succeeded. This is deployment-order evidence, not an observation of the
     running gate; the page tells Ben not to roll the gate back during a flow. Residual, stated: a gate not running
     the new generation (a Cloudflare-side rollback against the page's instruction) would accept a restored registry
     between the restore and step 4's re-close; C7 drills the order. New gate with a failed dashboard deploy: the
     flow keeps waiting and the gate refuses everything (registry generation older than the gate's); recovery is
     re-running the run (DESIGN-deploy-boundary 4.9).
  3. Ben runs the restore and taps "Restore done" -> `restored`.
  4. Reconcile: re-close (the fenced re-close statement, needed because the restore brought back an older row); re-apply every journal entry in sequence order (cancel upserts; pause by
     `pause_seq`); cancel every registry link with no labels row and every `minting` row older than 10 minutes;
     record the highest sequence applied; verify by reading back (every cancel target has its `cancelled` tombstone and
     its link row is absent or revoked; pause state equals the newest pause entry); any failure is listed and the flow stays `restored`.
  5. Reopen (Face ID): one `LABELS` batch claims the flow, moving it to `reopening`, only if phase `reconciled`, no
     journal entry is pending or failed, and no sequence is above the reconciled one; then the fenced reopen
     statement; then, after its read-back, the flow becomes `open`. **While a flow is `reopening`, the
     authorization batch refuses every action, cancel and pause included** (the page says "the gate is reopening;
     try again in a moment"); the window is one registry statement and a read-back. So no journal entry can commit
     between the claim and the physical reopen, and every entry committed before the claim is applied and verified:
     the gate never reopens over an unapplied cancel. A crash in `reopening` is resumed on the next load (the same
     fenced statement, then `open`). Stale requests carry the flow number and phase and are refused if either
     moved.
  Limit, stated: Time Travel cancels queries in flight, not handlers; a handler authorized before close that writes
  after the restore can only cancel, pause, insert a minted link (blocked by cleanup or shown legitimately) or
  extend a link that reconcile then checks; none reopens the gate.
- **Rollback lever**: none needed in C4 (nothing deployed); for code, revert the merge.

### 3.2 Standards

Rules: instruction.cross-model-review-security-architecture, instruction.review-rounds-until-aligned,
instruction.public-repo-no-identifiers, policy.no-secret-location-disclosure, instruction.app-exposure-doors (door 2,
D1), instruction.control-must-refuse-unsafe-case (Access and passkey count only after Stage C refusals),
instruction.mockup-first-ui, instruction.orient-the-person, instruction.browser-first-ui-debug,
instruction.size-gates and plan section 5's 200-code-line stop, instruction.quality-thresholds,
instruction.try-native-before-custom, instruction.cbox-scope-is-not-authority (`sandbox-run` for the install),
instruction.never-commit-secrets, instruction.project-directives-read-first (the renew conflict, section 9).
Principles: Lean (no per-app pause: neither the plan's C4 text nor the mockup asks for it), Traceable, Composable.
Repo contract: share-links `CLAUDE.md`. Patterns: front-desk Access check (`src/agent.ts`) and ceremonies
(`src/desk.ts`). DESIGN-deploy-boundary 4.9 (compatible steps): the one registry change (`pause_seq`) is additive.

### 3.3 Threats (who, past which control, what harm)

- **D1 Stolen Access session**: cannot act (fresh UV assertion per action) or enroll (code set with the Cloudflare
  login). Both stolen: the attacker holds the account owner login; accepted.
- **D2 Replay or race of an assertion or registration response**: claims (3.1).
- **D3 Action changed after the challenge**: canonical bytes stored with the challenge, compared byte for byte; the
  confirm sheet renders the server's frozen canonical action and is discarded if any input changes. Limit, stated:
  this does not defend against dishonest dashboard script; the dashboard runtime is a trusted component (plan 2.1),
  defended only by the deploy boundary.
- **D4 Cross-site request**: `Origin` check, and D3 (no assertion).
- **D5 Crash or stall between writes**: claims, journal-first, `pause_seq`, cancel upserts, mint `shown`/`void`.
- **D6 Restore resurrects a link**: generation lock (C1a), restore protocol (3.1).
- **D7 XSS through a label or app name**: `textContent` only, no `innerHTML`; CSP `default-src 'none'; script-src
  'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none';
  frame-ancestors 'none'`; label 1-60 characters, no control characters.
- **D8 Relying-party confusion**: RP id and origin from `DASHBOARD_ORIGIN` only.
- **D9 Another key sets `ENROLL_CODE`**: a key with Workers Scripts edit can set a Worker secret. The deploy key can
  (it is the deploy boundary). The release key was seen able to list scripts; listing neither proves nor disproves
  secret writes. **Prerequisite:** C3b-1's key-scope result must show the release and discovery keys cannot write a
  Worker secret or script before C4a is Defined; if either can, the ceremony goes back to Ben with a replacement-key
  recommendation.
- **D10 Supply chain**: exact versions, lockfile reviewed whole, installs without scripts, gate imports neither.
- **D11 Lost phone**: 3.4. "User verification" means Face ID or the device passcode: WebAuthn's UV flag does not say
  which; pages say "Face ID" because that is what Ben sees, the design claims only UV.

### 3.4 Stopping all friend access when Ben's passkey is unavailable

Plan 2.6's emergency stop, Pause everything, needs a passkey; the plan is silent on the lost phone. Route, using only
logins Ben already holds (no new credential, no spending, no new authority):

0. **Often nothing is lost.** A passkey in iCloud Keychain or 1Password syncs; on another device of his, Ben signs in
   through Access and taps Pause everything. The lost phone cannot use the passkey without its Face ID or passcode.
1. **Recover, then pause** (minutes; keeps the dashboard's record): first sign the lost phone out of his password
   store if he can (recovery removes credentials, not devices: a new passkey that syncs back to a store the lost
   phone can still open is usable there); then Access sign-in on any device -> Menu > Lost your phone? -> set
   `ENROLL_CODE` with the share-account Cloudflare login -> new passkey -> Pause everything.
2. **Immediate stop without the dashboard** (when friends must stop before step 1 can finish, or the dashboard is
   unreachable): signed in to Cloudflare with the share-account login, turn off every public address of the gate
   Worker (its workers.dev route; preview URLs are already off by config, `preview_urls: false`). Then hold deploys: in
   the GitHub app as `benculbert`, cancel any share-links deploy run that is running or waiting, and approve none
   until step 1 is done (a deploy turns workers.dev back on); wait until GitHub shows every share-links run finished or cancelled; then turn the address off
   again (a deploy that finished meanwhile turned it on) and check a held cookie and a fresh link are refused. Stated
   limit: no access Ben or an agent holds can prove that a deployment already submitted to Cloudflare will not
   finish later and turn the address back on, so **the route-off stop is always reported as "unconfirmed"**; Ben
   re-checks it after 10 minutes and the daily checker reports it. The durable stop is Pause everything (a deploy
   does not clear it), which is why step 1 follows at once; do step 1 and Pause everything; turn the
   route back on only after the dashboard shows the pause confirmed in the registry. The dashboard cannot see route
   state; the daily checker (M8) reports it, which is detection, not enforcement. The taps and the cutoff time are
   FROM MEMORY and unproven: **C7 drills them** on the deployed service before any friend link exists -- discover
   every reachable gate address, test a held cookie and a fresh link on each, measure the time to refusal, and
   include an approved run waiting at its deploy step and a deployment already submitted to Cloudflare when
   the route is turned off, finishing both before and after the check, and record whether the address came back -- and
   writes the measured route into Ben's go-live steps. Rejected: rolling the gate back to an inert version (kept as
   plan 2.6's backup; error-prone to pick on a phone); writing `paused_all` in the D1 console (bypasses the journal
   and the `pause_seq` fence, so a later reconcile or restore can undo it).

This is how-work inside approved decisions (P1, plan 2.6), so it is not a Ben decision. It is new plan text, so it
goes into the plan version of section 9. Mockup follow-on: the v2 Lost phone sheet says "The lost phone stops
working here" and "pause everything first if someone may have it"; both overclaim (pause needs a passkey; synced
passkeys can follow the phone). Ben approved v2 with that copy (2026-11-28); correcting it is a
factual-accuracy fix, not a taste change, so C4 uses the corrected copy below as a provisional pick in the share-links
picks digest (instruction.park-and-continue step 2: undoable, not Ben-gated), where Ben can overrule it. Copy: "Replaces all
your passkeys. Links already sent keep working. If someone may have the phone, sign it out of your password manager
first. To stop every link at once without a passkey, use the stop steps in your go-live sheet."

### 3.5 Size and the split

Anchors: C1a's whole authorization boundary is 120 code lines; C3a-2 came in at 252. Code lines only (tests
excluded), with r1's and r2's fences included:

| Part | Code lines |
|---|---|
| Access check; passkey store; action challenges; claim helper; assertion verification and authorization commit | 150-190 |
| Enrollment, add and recovery ceremonies; their two sheets | 140-180 |
| Labels and journal tables; mint, cancel, renew, pause, un-pause; ordering fences; `cancelled` tombstone | 160-195 |
| Restore protocol (flows, fenced close, generation, reconcile, verify, fenced reopen); its one screen | 160-195 |
| Pages: menu shell, apps list, links rows, new-link sheet, confirm sheet, shown-once, cancel, pause | 150-190 |
| **Total** | **760-950** |

Proposed re-cut into five cards, each under 200 at its upper estimate and one session, in this order, keeping
every C4 outcome (each outcome lands in exactly one card) and C5 depending on the last:

- **C4a -- who is Ben**: outcomes 1, 3 (on a stub action), 7 (its rows), 11.
- **C4b -- passkeys**: outcome 2 and its sheets, 7 (its rows).
- **C4c -- link actions**: outcomes 4 (server), 5, 9, 7 (its rows).
- **C4d -- restore**: outcome 6 and its screen, 7 (its rows).
- **C4e -- the pages and final integration**: outcomes 4 (page), 8, 10.
No scope moves to C5. A part measured over 200 at its own refinement is re-split then.

**Applied 2026-11-28** by Ben's "Yes" in chat (relayed by the coordinator), answering: "split C4 into five cards
launched in order (C4a "is it Ben?" built; C4b passkeys; C4c link actions; C4d restore; C4e mockup screens plus final
integration), and allow one narrowed Codex r5 on the C4 refinement's two r4 findings." Cards: C4a 8c381156 (C4's
id, history and exception), C4b 314b39a3, C4c 86cced8f, C4d d031bf78, C4e 2ebca6c2, each depending on the one
before; C5 eb3fb448 depends on C4e. Each card records the outcome numbers it owns; every outcome of section 2 is on
exactly one card. Ben's rules.7.7 exception (build before the refinement review aligns; the other-family review
before each merge ask still required) covers all five. The plan file is not re-versioned (a new version would end
the plan's launch delegation); the lost-phone route of 3.4 and the restore protocol of 3.1 live on the cards' Fit.

## 4. Epic outcomes moved and dependents

Moves O2 (hand out), O4 (control), O7 (the dashboard's half) and plan 2.6's restore promise; measures M2 and M4 (F
parts), M7 Stage C (fixtures half), M10 (dashboard). Depends on: C3b-1 (Access attached and probed; the key-scope
negative results, D9), C3b-2 (D1 Time Travel behaviour, mirrored by outcome 6's fake), the mockup approval, and the
plan change of section 9. The mockup is approved. Depended on by: C5 (views over C4's routes), C7 (live deploy, ceremony, drills).

## 5. Measures (instruction.major-feature-refinement-measures)

After C7 ships the dashboard: **M7 Stage C live** -- every negative case of outcome 7 refused and every positive case accepted on the
deployed service (the fixtures assert the same), read
at C7 and on every dashboard change; **action binding** -- every consumed challenge and its journal or labels row
name the same canonical action, read at C7's drill and by /verify on each dashboard change; **cancel lands** -- M4,
refused within 60 s, read by the checker at go-live and each gate change; **restore safety** -- in C7's drill, no
success response between close + 60 s and reopen, canary 2 stays refused; **emergency stop** -- C7 measures the
route-off cutoff time on every gate address.
Fit by the how blocks: role (Ben the sole issuer and approver; the dashboard Worker enforces his signature);
performer (Ben on iPhone Safari; the dashboard Worker); tool (dashboard pages; the Cloudflare dashboard for the code
and the emergency stop); resource (registry and labels D1, passkeys, enrollment codes); work (enroll once; per link
make, cancel; restore rarely); authority (Access + UV assertion per action; enrollment only with the Cloudflare
login; nothing delegated to agents). None is "does not apply".

## 6. UI contract (v2 mockup, approved by Ben 2026-11-28, item e5e94226)

Screens C4 builds, with the mockup's wording unless changed here:
1. **Apps** (home): each app with its active-link count and "New link"; tap an app for its links. (The release
   version line, "Friends always get the newest release, x", is C5's: the dashboard has no releases binding today.)
2. **Links for an app**: compact rows, each with its name, state and end date and a Cancel button; a "Cancelled (n)"
   group. The opens, last seen and "may be incomplete" parts of each row are C5's.
3. **New link sheet**: who is it for (label), 3 / 14 / 30 days ("Ends <date>", the UTC midnight that many days
   after today), "Make link".
4. **Confirm sheet**: names the action in plain words from the server's canonical action, "Use Face ID", "Not now".
5. **Link ready, shown once**: the link, "Copy link", "Shown once. Copy it now or cancel it and make a new one.",
   "Done"; plus, after a lost response, "If you did not see a link, cancel it and make a new one."
6. **Cancel**: confirm text, "Cancel link" / "Keep it", then "Cancelled" or "Not confirmed yet" (the pending state).
7. **Menu** (top right): Lost your phone? (first), Pause everything, Register an app (C5), Close for restore,
   Passkey setup (the entry point for adding a passkey, and for first enrollment when none exists), What do these
   mean? (C5).
8. **Pause everything**: the mockup text, then "Paused"; when paused, a banner and "Un-pause" (Face ID).
9. **Lost phone** and **Add your passkey**: the mockup's code / "I saved it" / "Use Face ID" sheets, with the copy
   change of 3.4, and the reminder to delete the used secret.
10. **Close for restore**: one screen showing the current phase and only the next allowed button (Close the gate;
    waiting for generation N; Restore done; Reconcile with its result; Reopen, locked until clean).
Every page keeps "Passkeys: N, last changed <date>" in the Menu. The exact 1Password item is never in the repo; it
goes in Ben's go-live steps in chat (policy.no-secret-location-disclosure).

## 7. Captures

Open captures linked to epic ac2d3da0 (Brain search 2026-11-28): **b19a0ce0** (clean steady-state release) -- left,
with reason: it changes the main lock and deploy workflow, is its own security-reviewed card, and C4 deploys
nothing; C4's merge asks use the merge route in force when they are made.

## 8. Ben moments

1. **Mockup approval**: done (Ben, chat 2026-11-28, "This looks much better. Let's roll with it").
2. **The split, the plan change and the renew question** (launch, plan, a conflict with outcome 4; section 9): one
   decision-page sitting with separately answerable items; blocking for Defined.
3. **Each merge** (authority; agents never merge): one standard merge ask per PR, with its link.
4. **The lost-phone copy** (provisional pick in the picks digest, 3.4): not blocking.
No deploy, credential, spending or passkey step in C4; the live ceremony is C7's sitting 3.

## 9. Pending (none of these is settled by this refinement)

- **Renew: RESOLVED 2026-11-28, dropped.** Ben approved mockup v2 after being told "no Renew button: when a link
  runs out, you make a new one" (decision 5713a8d9); the coordinator recorded the drop and Ben did not object. On
  the cards, epic outcome 4 reads "cancel any link in one tap" and M4's renew part does not apply; no renew route or
  button is built. The original question, kept for the record:
- **Renew vs the approved outcomes (superseded).** Outcome 4 (573c1758, Ben's words): "Control: revoke or renew any link in one
  tap". The v2 mockup Ben approved has no Renew. Approving a mockup is a taste decision and does not by itself say
  outcome 4 changes, so the conflict goes to Ben (instruction.project-directives-read-first), with both branches
  complete: **keep** -- C4c builds the extend-only renew route of 3.1 with outcome 5's renew cases, and C4e adds a
  Renew button to each link row (3 / 14 / 30 days, the confirm sheet naming the resulting end date), shown to Ben as
  a mockup change; **drop** -- no renew route or button is built, and the plan change rewrites outcome 4 to "cancel
  any link in one tap", removes renewal from M4 and from plan 2.2.4, and states that an expiring friend gets a new
  link. Recommendation: drop (Ben chose the simpler design; a new link is one sheet and one Face ID). C4c cannot be
  Defined until he answers; C4a, C4b and C4d do not depend on it.
- The plan change (superseded 2026-11-28: no plan version bump; the content lives on the cards' Fit), for Ben with the split: C4 replaced by C4a-C4e in order; the dashboard's real config stays in C7 (C4 carries only the pin change);
  plan 2.6 gains the lost-phone route of 3.4; plan 2.6's restore steps gain the durable protocol of 3.1.
- C3b-1 (open, card in sprint): Access attached and probed; release and discovery keys shown unable to write a
  Worker secret or script. C4a and C4b cannot be Defined before this result (D9).
- C3b-2 (not started): D1 Time Travel restore behaviour (what the fake of outcome 6 must mirror). C4d cannot be
  Defined before it.

## 10. Codex r1 findings and answers

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | Claim pattern (3.1); enrollment completion batch; mode fixed at request; outcome 2 adds two-response, concurrent-recovery and per-statement fault tests |
| 2 | fix-now | Credential-set revision and passkey presence checked inside the authorization commit; recovery voids challenges; interleaving tests (outcome 3) |
| 3 | fix-now | Mint `shown`/`void` race resolved by conditional updates; cancel upsert blocks a late insert; lost acknowledgement handled by U1 copy (3.1, screen 5) |
| 4 | fix-now | `pause_seq` fence; immutable `(token_hash, app)` targets; cancel upsert for an absent target; reversed-completion tests (outcome 5) |
| 5 | fix-now | Durable `restore_flows` in `LABELS`, fresh target generation, re-close, verify, reopen claim; mixed-pair residual stated; scope "labels intact"; crash, repeat, stale and concurrent tests (outcome 6) |
| 6 | fix-now | Renew extends only, resulting expiry signed; and renew itself is now a Ben question (section 9) |
| 7 | fix-now | Claims UV, not Face ID; D3 limit stated; confirm sheet from the frozen action; recovery copy no longer promises the device stops (3.4) |
| 8 | fix-now | Route stated as conditional and unproven; deploy hold; re-enable only after the pause is confirmed; C7 drills every address with cookie and fresh link and measures |
| 9 | fix-now | Harness at the top of section 2: production router, real adapters, real WebAuthn, fault and interleaving wrapper, console capture, back-forward checks, WebKit and Chromium evidence separated |
| 10 | gap | Transition stated in 3.1; C7 owns pins, lockfile, bundling and config; dry-run bundle in C4 (outcome 10); the C7 fold goes to Ben as a plan change |
| 11 | drift | Five parts each under 200 at the upper estimate; no transfer to C5 |
| 12 | gap | Menu > Passkey setup is the entry point; test in outcome 2 |
| 13 | gap | Prerequisites listed in sections 4 and 9 |

## 11. Codex r2 findings and answers

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | One guard per batch, on one row, first; no unconditional writes; success = guard and terminal effect; registration challenge moved onto the request row (one live challenge); two-response test asserts one success response |
| 2 | fix-now | Reopen boundary defined (5): entries before the claim are verified in the registry; entries after it are ordinary post-reopen operations with the ordinary promise; tests just before and after the claim with stalled registry writes |
| 3 | fix-now | Registry-side fence: `maint_flow` and expected generation in every state-row write's own `WHERE`; one active flow; flow ids and generations from a growing `LABELS` counter; new-gate/old-dashboard path stated; delayed old-flow test |
| 4 | fix-now | `cancelled` tombstone table with no foreign key; inserts check it; no app row created; restore-before-app test |
| 5 | fix-now | Deploy hold cancels running and waiting runs, then re-checks the route; C7 drill includes a waiting approved run |
| 6 | fix-now | Route-by-route Stage C matrix with positive cases (outcome 7) |
| 7 | fix-now | Harness models D1 batches as transactions, lost acknowledgements after commit, interleaving between transactions, foreign keys on; final integration owned by C4e (outcome 10); renew acceptance cases (outcome 5) |
| 8 | gap | Per-action authorization-record table (3.1) |
| 9 | gap | Permitted token and label exposures stated (outcomes 4, 9); late mint response dropped |
| 10 | gap | Both renew branches complete (section 9); mockup approved, lost-phone copy as a provisional pick |

## 12. Codex r3 findings and answers

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | Fence table: close `maint_flow < F`, re-close `maint_flow <= F`, reopen `maint_flow = F AND generation <> T`; done/superseded read-back; old re-close plus old reopen argued and tested |
| 2 | fix-now | `reopening` phase refuses every action until the fenced reopen is read back; no entry can commit between claim and physical reopen; outcome 6's promise unchanged |
| 3 | fix-now | Success read only from the guard and a named one-row completion effect (enrollment: the passkey insert); cleanup never read; lost acknowledgement resolved by reading the claim back; tests with zero and several voided challenges |
| 4 | fix-now | Emergency stop confirms the run finished and no newer Cloudflare deployment exists before declaring the cutoff; C7 drill adds a submitted deployment |
| 5 | gap | Outcome 9 separates label and token rules; token only in outcome 4's permitted exposures |
| 6 | gap | Read-back: tombstone present and link absent or revoked |
| 7 | gap | Measures: negatives refused and positives accepted |

## 13. Codex r4 findings and answers (unreviewed)

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | Re-close predicate `maint_flow < F OR (maint_flow = F AND generation <> T)` cannot undo a completed reopen; every reachable read-back state mapped to one answer; `g0` dropped; same-flow delayed re-close test |
| 2 | fix-now | Completion criterion is "every run finished or cancelled, then address off again and refusal verified"; the route-off stop is always reported "unconfirmed" because no held access proves a submitted deployment will not finish later; the durable stop is Pause everything; C7 drill covers both orderings |
| 3 | gap | Outcome 6 distinguishes pre-claim, during-`reopening` and post-`open` cancels |

## 14. Codex r5 findings and answers (unreviewed)

| # | Class | Answer |
|---|---|---|
| 1 | fix-now | Recovery dispatches on the recorded phase first; the registry read-back map applies only from `restored` on; crash-in-`closing` test (outcome 6). C4d's own refinement and review re-check this |
| 2 | drift | CLOSED 2026-11-28: Ben confirmed in chat ("Yes", relayed by the coordinator; decision 737e70f6, extending 5713a8d9): "in the plan's own wording, 'revoke or renew any link in one tap' becomes 'cancel any link in one tap', and links are never renewed? When a link runs out, you make a new one." C4c builds no renew |
| 3 | gap | Launch and exception authority rest on Ben's words held by the coordinator (recorded on each card with that limit); each card keeps its own refinement and review gates |
| 4 | gap | C4a's card fields reconciled with v5/v6 (pin change in C4; split applied) |

Refined 2026-11-28 against share-links@06afbd9 (main), studio-os@7bb5402 (main), plan spec/share-links-plan-v5@159919e,
front-desk@528b285 (patterns only), mockup v2 (scratch copy, 2026-11-28).
