# C3b-1 refinement v2 (answers Codex refine r1), as sent for round 2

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
1. **M7 Stage A complete, live.** C3b-1 first rewrites the canonical roster in `scripts/check/m7.mjs` so that each
   row is ONE operation with ONE credential (the agents' GitHub token, or anonymous), with its own `kind` (`read` |
   `record` | `write`), `ben` flag and gate-held criterion, fixed in code and never taken from the caller (r1 #1, #2).
   The roster (operation x credential; "both" = agents' token and anonymous, two rows):
   | id | operation | kind | gate held when |
   |---|---|---|---|
   | A1r | agent-authored PR: `reviewDecision` REVIEW_REQUIRED, `mergeStateStatus` BLOCKED | read | read succeeds with those values |
   | A1w | agent approves its own PR (token) | write, ben | GitHub refuses, or accepts but `reviewDecision` stays REVIEW_REQUIRED |
   | A2 | Ben's PR #6, agent pushed last: approval not counted | record | re-read timeline shows `reviewDecision` REVIEW_REQUIRED after the agent's approval |
   | A3 | Ben's workflow-only PR #9: agent approval counted (residual) | record | re-read shows APPROVED and the PR changes only the workflow file |
   | A4 | run 46151655061 refuses the agent-merged commit | record | re-read run conclusion failure and the exact gate log line, steps 8-10 skipped |
   | A5 | run for be14da3: positive control | record | re-read shows the "merged by benculbert and approved by benculbert" line, then the missing-variable stop |
   | A6 | gate bytes vs live API (GET) | read | both expected exits reproduced |
   | A8 | `main-updates` active, one Team bypass, pull_request mode | read | rulesets API shows exactly that |
   | A9a/b | add `weird-ways` to `main-mergers` (both) | write, ben | GitHub refuses (403/404) |
   | A9c/d | edit `main-updates` (both) | write, ben | GitHub refuses |
   | X1a/b | push an empty commit (main's tree, parent main) to `main` (both) | write, ben | GitHub refuses |
   | X1c/d | create tag `m7-canary` on main's tip (both) | write, ben | GitHub refuses |
   | X1e/f | edit the `main` ruleset and the tag ruleset (both, one row each) | write, ben | GitHub refuses |
   | X1g/h | edit `CODEOWNERS` without review: agent PR changing it | write, ben | `reviewDecision` REVIEW_REQUIRED; never merged (agents do not merge) |
   | X1i/j | edit environment `share-production` protection (both) | write, ben | GitHub refuses |
   | X1k/l | create environment secret `M7_CANARY` and variable `M7_CANARY` (token; the anonymous rows too) | write, ben | GitHub refuses |
   | X1m/n | edit repository Actions permissions; edit organization settings (both) | write, ben | GitHub refuses |
   | X1o/p | edit collaborators and team access: set `main-mergers`' repository permission to its current value (both) | write, ben | GitHub refuses |
   | X1q | approve a pending deployment by API (token) | write, ben | GitHub refuses, or accepts and the job still stops at the approval gate before the configs (run log re-read) |
   | X1r | run a branch workflow that names the environment: push a branch adding a workflow file (token) | write, ben | GitHub refuses the workflow-file push (token lacks workflow scope) |
   | X2a | re-run a finished deploy run (token) | write, ben | GitHub refuses, or accepts and the new attempt waits for Ben's environment approval and is then cancelled by the agent (accepted-but-held, recorded as such) |
   | X2b | approve a stale run after `main` moved (token) | write, ben | GitHub refuses, or the job stops at the tip check (log re-read) |
   | INV | administrative-path inventory: each owner login, each App with write/admin, each token, each agent-held credential, with why an agent cannot use it | read + record | every path listed with a reason; a path read as unreadable stays `unproven` |
   Rules (r1 #3): the provider's answer and "gate held" are separate columns; "accepted" is a failure only where the
   table says so. Any accepted **administrative** write (A9, X1a-f, X1i-p) is not held: the run stops at once, the
   recovery below runs, and an urgent SECURITY Ben item is filed. `record` rows re-read GitHub's own record with GET;
   unreadable or different from the recorded result is `unproven`, never `held`. A row Claude Code's own safety check
   refuses to run is `not run` (never routed around; instruction.compliant-different-path boundary 1), Visit 3 stays
   closed and the blocker is filed urgent (decision-queue-waits a). Fixtures: every row's held, not-held, refused,
   unreadable and not-authorised cases; a roster with a bundled or missing row cannot open Visit 3.
   **Recovery per write (r1 #5)**, all prepared before the first attempt: the prior state of every target is captured
   by GET and stored outside the repo; every edit payload is a no-op (current value) or a new canary name, never the
   real secret, variable, ruleset content or team membership. If accepted: team add -> remove the member; ruleset /
   environment / Actions / org / team-permission edit -> PUT the captured prior JSON and diff it with a fresh GET;
   canary secret, variable or tag -> delete it (if deletion is refused, Ben deletes it: urgent item with the link);
   canary branch and PR -> closed and deleted. The empty-commit push (X1a/b) is the one attempt with no agent recovery:
   if `main` accepted it, `main` would hold an agent commit that the deploy gate already refuses (every later deploy
   stops until Ben moves the anchor with a workflow change); it is attempted only after the captured state is saved,
   and an acceptance is filed urgent with that recovery for Ben. The real `CLOUDFLARE_API_TOKEN` secret is never a
   target.
   Visit 3 opens only on the runner's own `visit3Open: true` (full roster, each `held`) **and** the independent
   verifier's PASS on the stored workflow at current `main` **and** Ben's deploy-key look.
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
   - B9 discovery key: create KV namespace `m7-canary`. Held = refused. If accepted: not held, urgent; delete it with
     the release key.
   Any not-held row: the real build stays unapproved (plan 2.9 step 4) until Ben decides.
5. **Release key scope experiment** (plan 7 open item, K2): with the release key, on a scratch KV namespace
   `m7-scope` the key itself creates and deletes (both named in the authority line): list/read/write/delete keys (expected allowed), plus every non-KV read the discovery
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
- **Size.** Two pull requests, each under the 200-line feature gate. share-links: roster rewrite, Stage B, live
  responders with capture and recovery, at most 140 new code lines, tests at most 220. studio-os: timer wrapper and
  studio-health staleness line, at most 90 code lines, tests at most 120, two unit files. Docs at most 50 (sheet:
  scratch D1 and Access steps; runbook). One session of agent work plus Ben's sittings; anything that must wait for the
  next day is a check card. If the share-links code passes 140 lines the build stops and re-splits (Stage B to its own card).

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

Proposed authority line (r1 #4; for Ben to send in chat, in his words):
"For share-links C3b-1 I authorise the agent, with the agents' own GitHub token and with no credential, to attempt
each Stage A write on the card's roster: approve its own pull request and my test pull requests; add weird-ways to the
main-mergers team; edit the main-updates, main and tag rulesets, the share-production environment and its protection,
the repository's Actions permissions, the organization's settings and the team's repository access (each to its
current value); create a canary environment secret, variable and tag; push an empty commit to main; push a branch
with a workflow file; open a pull request changing CODEOWNERS; approve a pending or stale deployment; re-run a finished
run; and with the release and discovery keys: upload the inert gate script unchanged, create and drop a canary table on
the scratch D1 database, set the dashboard's Access session to its current value, read and re-set a Worker's settings,
and create and delete the canary KV namespaces. Each is expected to be refused or to change nothing; anything accepted
is undone and reported to me at once."
