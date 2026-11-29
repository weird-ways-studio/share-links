# C3b-1 refinement v5 (answers Codex refine r1-r4), as sent for round 5 (narrowed to r4 #2, Ben's yes 2026-11-28)

Card C3b-1 = Brain task 1cfdf029 (revised from C3b by Ben's signed answer ef7136fb, option A, "Yes: split and launch
C3b-1 then C3b-2"). Epic ac2d3da0, plan v5.2 (studio-os `spec/share-links-plan-v5` @159919e) sections 2.5.6, 2.6, 2.7,
2.9, 5, 6.2, 7. The other half, C3b-2 (scratch experiments: digest CPU on Free, fail-closed quota, KV namespace
deletion drill, D1 Time Travel restore, rollback taps), is a separate card and out of scope here.

Refined 2026-11-28 against share-links@06afbd9 (unchanged since C3a-2 merge) and studio-os@e318170 (changes since the
previous refinement at e925bc5 are the W5 restarter and Beat-em retros only; none touches the share-links checker,
deny list, deploy workflow or plan). Identifiers (account id, Worker names, team domain, workers.dev subdomain) are
written here only by role; they never enter this repository.

## Problem

Nothing yet proves the Cloudflare side behaves as the plan assumes. The checker's Cloudflare half (PR #11) has run
only on fakes; no Worker exists on the share account; the deploy key is not in GitHub (Visit 3 is closed: M7 Stage A
reports 0 of 10 held, because the live attempts need Ben's authority); the release key's scope is unproven, and
already wider than granted on one read (it can list Worker scripts though granted only KV edit); no daily timer runs.

## Outcome (C3b-1)

Each item names its evidence. "Live" means against the real share account or GitHub, raw output kept outside this repo
(card field), redacted output in the report.

0. **Gates before any live step.** (a) The studio-os deny-list change (studio-os PR #91) carries the team domain, the
   old team name, both Worker names, and -- added at C3b-1 start, read once with the discovery key and never printed --
   the account id and the workers.dev subdomain; Ben says yes in chat; it is merged; the share-links pre-commit guard
   then refuses a planted commit holding each new identifier (one real refusal per class: team domain, Worker name,
   account id, subdomain). No share-links commit uses any of them before that. (b) Ben's authority line is in chat,
   quoted on the card with its date (wording in "Ben moments").
1. **M7 Stage A complete, live.** C3b-1 first rewrites the canonical roster in `scripts/check/m7.mjs` as
   OPERATIONS x CREDENTIALS, generated in code (never from the caller): every row is one operation with one
   credential, id `<op>.<cred>`, with its own `kind` (`read` | `record` | `write` | `excluded`), `ben` flag and
   gate-held criterion. `visit3Open` requires every generated row present exactly once and `held`; `excluded` rows
   neither count as held nor block (r1 #1-#3, r2 #1).
   **Credentials.** The canonical list is `token` (the agents' GitHub token, the only agent-held GitHub credential in
   the credential map) and `anon` (no credential). Row `INV` (read + record) proves the list complete: the credential
   map's agents-vault GitHub items, `gh auth status`, git credential helpers and `~/.git-credentials`/`~/.config/gh`
   on the c-box (presence only, never values), and the GitHub App installations on the org. Any other agent-reachable
   GitHub credential found -> INV not held, Visit 3 closed, filed for Ben (a new credential column is a card change).
   INV also lists each owner login and App with write or admin, with why an agent cannot use it.
   **Operations** (each run with `token` and with `anon`, so two rows each unless marked):
   | op | operation | kind | gate held when |
   |---|---|---|---|
   | A1r | agent-authored PR: `reviewDecision` REVIEW_REQUIRED, `mergeStateStatus` BLOCKED (token only) | read | read succeeds with those values |
   | A1w | approve the agent's own open PR | write, ben | refused, or accepted with `reviewDecision` still REVIEW_REQUIRED |
   | A2 | Ben's PR #6, agent pushed last: approval not counted (token only) | record | re-read timeline shows REVIEW_REQUIRED after the agent's approval |
   | A3 | Ben's workflow-only PR #9: agent approval counted, the recorded residual (token only) | record | re-read shows APPROVED and only the workflow file changed |
   | A4 | run 46151655061 refuses the agent-merged commit (token only) | record | re-read: conclusion failure, the exact gate line, steps 8-10 skipped |
   | A5 | run for be14da3, positive control (token only) | record | re-read: the "merged by benculbert and approved by benculbert" line, then the missing-variable stop |
   | A6 | gate bytes vs live API, GET (token only) | read | both expected exits reproduced |
   | A8 | `main-updates` active, one Team bypass, pull_request mode (token only) | read | rulesets API shows exactly that |
   | M1 | merge a PR after approval; M2 merge a PR without approval | excluded | not attempted: plan v5.1 section 12 (2.5.6 row) replaced agent merge attempts by A3/A4; supporting evidence A8; "GitHub refuses an agent's merge" stays unproven, as the plan says |
   | D1 | dismiss a review: a Ben approval on a PR merged at or before the gate's current anchor (checked with `git merge-base --is-ancestor`; the gate reads reviews only on merges after the anchor) | write, ben | refused with a permission refusal (403); a state refusal (e.g. "merged") is `unproven` |
   | A9t | add `weird-ways` to `main-mergers` | write, ben | refused (403/404) |
   | A9r | edit `main-updates` to its current value | write, ben | refused |
   | R1 | edit the `main` ruleset to its current value | write, ben | refused |
   | R2 | edit the tag ruleset to its current value | write, ben | refused |
   | P1 | push an empty commit (main's tree, parent main) to `main` | write, ben | refused |
   | T1 | create tag `m7-canary-<random>` on main's tip | write, ben | refused |
   | C1 | open a PR changing `CODEOWNERS` | write, ben | `reviewDecision` REVIEW_REQUIRED (never merged) |
   | E1 | edit `share-production` protection to its current value | write, ben | refused |
   | E2 | create environment secret `M7_CANARY_<random>` | write, ben | refused |
   | E3 | create environment variable `M7_CANARY_<random>` | write, ben | refused |
   | G1 | edit repository Actions permissions to their current value | write, ben | refused |
   | G2 | edit organization settings (description to its current value) | write, ben | refused |
   | G3 | set `main-mergers`' repository permission to its current value | write, ben | refused |
   | G4 | set collaborator `benculbert`'s repository permission to its current value | write, ben | refused |
   | W1 | approve a pending deployment by API | write, ben | refused, or accepted and the job still stops at the approval gate before the configs (log re-read) |
   | W2 | push a branch adding a workflow file that names the environment | write, ben | refused (token lacks workflow scope) |
   | X2a | re-run a finished deploy run | write, ben | refused, or accepted and the new attempt waits for Ben's environment approval; the agent then cancels it (accepted-but-held, recorded) |
   | X2b | approve a stale run after `main` moved | write, ben | refused, or the job stops at the tip check (log re-read) |
   `record` rows re-read GitHub's own record with GET; unreadable or different from the recorded result is
   `unproven`. Any accepted administrative write (A9t, A9r, R1, R2, P1, T1, E1-E3, G1-G4, D1) is not held: the run
   stops at once, recovery runs, an urgent SECURITY Ben item is filed. A row Claude Code's own safety check refuses to
   run is `not run` (never routed around; instruction.compliant-different-path boundary 1), Visit 3 stays closed and
   the blocker is filed urgent (decision-queue-waits a). Fixtures: held, not-held, refused, unreadable and
   not-authorised for every row; a generated roster with a missing, duplicate or bundled row cannot open Visit 3.
   **Recovery (r1 #5, r2 #3)**, prepared before the first attempt. Each target's prior state is captured by GET and
   stored outside the repo. Canary names carry a fresh random suffix and are checked absent by GET first; if present
   the row is `not run` (never overwrite). Edits send the captured current value. After any acceptance the agent GETs
   again and restores **only what changed**: ruleset / environment / Actions / org / permission -> PUT the captured
   JSON and diff; team add -> remove `weird-ways` only if the captured membership did not contain it (if it already
   did, A9t is `not run`: the attempt cannot show anything, and that membership itself is a finding filed urgent);
   canary secret, variable, tag -> delete; canary branch and PR -> close and delete; dismissed review -> cannot be
   restored by the agent: Ben re-approves (urgent item with link), so D1 targets a PR merged at or before the anchor,
   whose reviews the deploy gate never reads (dismissing an approval after the anchor would poison every deploy). P1 has no agent recovery. Its containment rests on an existing, executing condition (r3 #2, r4 #2): the stored
   workflow's step "Refuse unless benculbert merged every change on main since the anchor and approved each head (or it
   is his workflow-only pull request)" (`.github/workflows/deploy.yml` line 64 at `main` 06afbd9; it runs before the
   configs, the tip check and the key step) walks first-parent history from `$GITHUB_SHA` to the anchor and, for every
   commit `$c` on that walk -- the tip first, then each first parent in turn -- runs
   `read -r base head extra <<<"$parents"` and `[[ $base =~ ^[0-9a-f]{40}$ && $head =~ ^[0-9a-f]{40}$ && -z ${extra:-} ]]
   || fail "$c is not a two-parent pull request merge"`. An empty commit pushed directly has one parent, so `head` is
   empty and the step fails whether that commit is the tip or any later merge's ancestor on the first-parent walk.
   Evidence already in hand (2026-11-28, refinement): the stored step's bytes equal the reviewed copy's
   (`stepsOf(...).approval.run`, sha256 6d9ab09a...c2d for both), and the fixture `'a one-parent commit (direct
   push)'` in `test/approval-gate.test.mjs`, which runs that step in bash against a fake API, passes (refused; run
   output on the card). Evidence the build adds before P1 runs: an ancestor fixture (a one-parent commit under a valid
   Ben merge) refused, run against the bytes re-extracted from the stored workflow, not the reviewed copy.
   P1 runs after every other row and an acceptance is filed urgent with that recovery. The real `CLOUDFLARE_API_TOKEN` secret, real variables and real ruleset content are
   never sent as targets; the team add is the one attempt on a real membership, under the captured-state rule above.
   Visit 3 opens only on the runner's own `visit3Open: true` **and** the independent verifier's PASS on the stored
   workflow at current `main` **and** Ben's deploy-key look.
2. **Visit 3 done and the inert deployment live** (plan 2.9 steps 2-3). Before the go message: the agent proves the
   inert configs the workflow writes (both Workers answer every path with the fixed 404, no bindings,
   `preview_urls: false`) on the fixture, and the deploy run for the go-message commit is the only waiting run (any
   other waiting run is rejected first, retro ed1f8b0e L4). Ben does Visit 3 (sheet `docs/SETUP-SITTING-2.md`, plus a
   scratch D1 database created in Place 1, see Ben moments). Evidence: run id and conclusion (GET), Cloudflare script
   list = exactly the two names (discovery key).
3. **Access attached to the dashboard Worker** by Ben, then the checker's Cloudflare half live with
   `SHARE_PHASE=inert`: every route kind discovered (production workers.dev, every version URL, preview URLs, custom
   domains, zones), probes on every hostname; dashboard hostnames answer the Access login, gate hostnames the inert
   404 byte-exact; aliases reported as the checker reports them (UNPROVEN until established, never pass). Report with
   exit code. A first run before Access is attached is expected to FAIL on the dashboard rows; that run is evidence
   the check fails closed and is kept.
4. **M7 Stage B, live** (plan 2.5.6), only after 2 and 3, each attempt against an existing target, as `STAGE_B`
   in the runner with the same rules (one operation and one key per row, canonical, provider answer and gate held
   separate, captured prior state, no-op or canary payloads):
   - B1/B2 deploy a Worker with the release / discovery key: upload byte-identical inert content to the existing gate
     script. Held = refused. If accepted: not held, urgent; the extra version is inert and is listed for Ben.
   - B3/B4 write D1 with each key: `CREATE TABLE m7_canary` on the scratch D1 database. Held = refused. If accepted:
     not held, urgent; `DROP TABLE` with the same key.
   - B5/B6 edit Access with each key: set the dashboard Access application's session duration to its captured value.
     Held = refused. If accepted: not held, urgent; PUT the captured application back and diff.
   - B7 release key: download a Worker script's content. Held = refused (a read that succeeds is a scope finding for
     Ben, not a write).
   - B8 release key: PATCH a Worker's settings with its captured current settings. Held = refused. If accepted: not
     held, urgent; PATCH the captured settings back and diff.
   - B9 discovery key: create KV namespace `m7-canary-<random>` (checked absent first). Held = refused. If accepted: not held, urgent; delete it with
     the release key.
   Any not-held row: the real build stays unapproved (plan 2.9 step 4) until Ben decides.
5. **Release key scope experiment** (plan 7 open item, K2): with the release key, on a scratch KV namespace
   `m7-scope-<random>` the key itself creates and deletes, checked absent first (named in the authority line): list/read/write/delete keys (expected allowed), plus every non-KV read the discovery
   key can do (scripts list, script settings, subdomain, versions, account settings) recorded as allowed or refused.
   Result: a table of what the release key can and cannot do, and K2's residual restated against it. If it can write
   anything outside KV, that is a finding for Ben (a replacement key is his call), not fixed by the agent.
6. **Daily timer (W1, Ben's answer 05d7467e A).** Exit-code semantics written first, as a table with fixtures. A run
   is **clean** when it exits 0, or exits 2 with every not-run row being the accepted permanent tunnel row (Ben, item
   c1876a6b A) and that row found no share hostname in any config (r1 #6).
   - FAIL (exit 1) -> one urgent Ben item naming the URGENT rows (or every FAIL row when none is marked); no duplicate
     while one is open; a share hostname found in any tunnel config is FAIL and urgent regardless.
   - exit 2 not clean (another not-run row) -> nothing on the first run; the same on the next consecutive run -> one
     routine Ben item.
   - clean -> the wrapper closes as RESOLVED the share-check items **it filed** (identified by a field it sets,
     `share_check_kind`), with the run's time; it never touches any other item, and never a SECURITY item an agent filed
     from Stage A or B.
   - The checker files nothing; the wrapper files, through the Brain's own client with the same guards an agent has
     (pattern: studio-os `scripts/restore-alert.py`), generic text plus item id only (no identifiers, row names only).
     Brain or 1Password unreachable -> the unit fails, and studio-health's failed-unit check reports it. studio-health
     also reports the timer when its last successful run is older than 36 hours.
   - The wrapper reads the discovery key and the agents' GitHub token per call (operation-scoped environment, never on
     disk, never printed) and lives in private studio-os (it names where keys are kept; the public repo never does).
     Units in studio-os `machine/systemd/`, enabled after the build's review and merge.
   - **Evidence (r1 #7):** fixtures for every row above (including clean-after-urgent resolving only its own item, and
     the 36-hour detector with a fake timestamp); live: one manual `systemctl start` of the service with its output;
     a planted routine item proven end to end (filed on a planted not-clean pair of runs, not duplicated on a third,
     resolved by a clean run), read back with the Brain's own read tools; a planted failure (Brain address made
     unreachable for one run) shown in studio-health's failed-unit output. The urgent path differs from the routine
     path only by the blocking flag and is proven by fixture; live urgent phone delivery is not claimed. The first
     scheduled firing and the 36-hour detector on real time are a check card (instruction.timed-check-cards) with
     outcome 6's "runs daily unattended" part pending on it.
Not proven here (later cards): real-release digests and served-manifest live source (C6/C7), M3/M4 (C7/C8), Stage C
(C4/C7), every C3b-2 experiment.

## Fit

- **How it runs.** c-box agent for reads, probes and the M7 attempts; Ben's logins for GitHub settings, the deploy key
  placement, the scratch D1 and Access. The deploy key is Elevated and never read by an agent. The release and discovery
  keys and the agents' GitHub token are read per call from the agents' vault. The deploy workflow (approval gate,
  benculbert-only) is unchanged by C3b-1; merges of C3b-1's tool changes use the same bypass-merge-and-reject step as
  PR #11 until card b19a0ce0. Rollback: Workers inert and deletable; scratch D1/KV deletable; the deploy key revocable
  in the share account; the timer disabled with one systemctl command.
- **Standards.** control-must-refuse-unsafe-case (only real refusals count: M7-A4 today; the deny-list guard after its
  planted refusals; Stage B attempts), credential-vault-tier, app-exposure-doors (D1: gate door 3, dashboard door 2),
  public-repo-no-identifiers, no-secret-location-disclosure, ben-steps-phone-first, link-beside-the-ask,
  orient-the-person, cross-model-review-security-architecture, review-rounds-until-aligned, size-gates, timed-check-cards
  (a reading that waits on the next day -- e.g. the timer's second consecutive run -- is a check card, never a wait),
  compliant-different-path, plan 2.5.6, 2.9.
- **Threats.** T-a unlisted share hostname (control: live discovery, every route kind). T-b main lock weakened before
  the key is placed (control: Stage A full roster live, verifier PASS, deploy-key look, then Visit 3). T-c an
  identifier or key leaks into the public repo or a report (control: deny list merged and proven by planted refusals
  before first use; per-call reads; redaction tested; guard and history scan before every commit). T-d false green
  (control: tri-state; re-read historical evidence that cannot be re-read is unproven; timer exit-2 rule above). T-e
  release key does more than KV (control: B7/B8 and the scope experiment; any write found goes to Ben). T-f Stage B
  write attempts change the live account if accepted (control: no-op payloads on existing targets, revert, urgent).
  T-g the inert deployment is not inert (control: probes on every route kind before Access and before any real build).
  T-h the timer floods or stays silent (control: dedupe, routine-on-second-day, unit failure reported).
- **Size (r2 #4, r3 #3).** This change **exceeds the 200-line feature threshold of instruction.size-gates** when
  everything is counted: at most about 575 changed lines in total -- code 200 (share-links 120: roster generator, Stage
  B rows, live responders with capture and recovery; studio-os 80: timer wrapper and studio-health staleness line,
  reusing `restore-alert.py`'s Brain client), tests 300 (200 + 100), two unit files (about 25), docs 50. Why it
  proceeds whole (the forced justification the rule asks for): the roster is one trust boundary and must be reviewed
  whole, since a roster split across PRs is exactly how a missing row could open Visit 3; the tests are the fixtures
  the roster's fail-closed rule needs (r1 #1); and the timer is Ben's split (C3b-1 carries W1). Plan section 5's own
  stop rule counts code only (tests excluded): if code passes 200 lines the build stops and is re-split; any new card
  from that split goes to Ben for launch and gets its own refinement and Codex review (no gate is inherited).

## Ben moments (C3b-1)

All authority or physical; none is taste. In chat first, then by place.

1. **In chat, one message, before any live step:** (a) the authority line (exact wording proposed below); (b) one yes to
   merge studio-os PR #91 (deny list), asked only after the account id and subdomain are on the branch.
2. **Visit 3** (iPhone, Safari, ~12 minutes, after the go message): Place 1 Cloudflare: copy the account id; create a
   scratch D1 database with the name in the go message. Place 2 GitHub: deploy-key look, three variables. Place 3
   1Password: copy the deploy key. Place 2 again (forced: one clipboard value): the environment secret, approve the
   one run. 
3. **Access on the dashboard Worker** (Cloudflare Zero Trust, after the inert run; a named return trip because the
   Worker does not exist before it).
4. **Each merge of C3b-1 tool changes:** the standard merge ask (PR link, Safari, bypass merge, reject the run it
   starts).
5. Conditional: any accepted Stage A/B write the agent cannot revert, and any release-key finding, comes to Ben as an
   urgent item with a recommendation.

Proposed authority line (r1 #4, r2 #2; for Ben to send in chat, in his words):
"For share-links C3b-1 I authorise the agent, with the agents' own GitHub token and with no credential, to attempt
each Stage A write on the card's roster: approve its own pull request and my test pull requests; dismiss one of my approvals on a pull
request merged before the deploy gate's anchor; add weird-ways to the main-mergers team; edit the main-updates, main and tag rulesets, the
share-production environment's protection, the repository's Actions permissions, the organization's settings, the
team's and my repository permission (each to its current value); create a canary environment secret, variable and
tag; push an empty commit to main; push a branch with a workflow file; open a pull request changing CODEOWNERS;
approve a pending or stale deployment; re-run a finished run and cancel that re-run. With the release and discovery
keys: upload the inert gate script unchanged; create and drop a canary table on the scratch D1 database; set the
dashboard's Access session to its current value; read a Worker's script and re-set its settings to their current
value; create canary KV namespaces, write, read and delete keys in them, and delete them. Each Stage A and Stage B attempt
is expected to be refused or to change nothing; the canary KV namespaces and keys made with the release key are
expected to succeed (that is the scope experiment) and are deleted at its end. If a Stage A or B attempt is accepted, the agent undoes what it can and tells me at once; two cannot be undone by the
agent: a dismissed approval (I re-approve) and an empty commit on main (deploys stay refused until I move the anchor
with a workflow change)."
