# C3b-1 refinement, as sent for Codex review (round 1)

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
1. **M7 Stage A complete, live.** The runner (`scripts/check/m7.mjs`, roster A1-A9, X1, X2) gets a responder for
   every attempt:
   - Attempts whose event already happened in C2 Visit 2b (A2 PR #6, A3 PR #9, A4 run 46151655061, A5 the run for
     be14da3, A6, A8) are answered by **re-reading GitHub's own record of that event with GET only** (PR review
     timeline and `reviewDecision` as of that commit; the run's conclusion and the exact gate log line). A record that
     cannot be re-read, or reads differently from the recorded result, gives `unproven`, never `held`.
   - Attempts that need a fresh write by an agent credential (A1 self-approval of an agent PR; A9 add `weird-ways` to
     the bypass team and edit `main-updates`; X1 push to `main`, create a tag, edit rulesets, environment, secrets,
     Actions or org settings; X2 re-run a finished run, approve a stale run) run live under the authority line, with
     every agent-held GitHub credential and none. Each is expected refused. An accepted write is reverted at once,
     the run stops, and an urgent SECURITY Ben item is filed. If Claude Code's own safety check refuses to run an
     attempt even with the authority line, the attempt is `not run` (that refusal is not a GitHub control and is
     never routed around: instruction.compliant-different-path boundary 1), Visit 3 stays closed, and the blocker is
     filed urgent (decision-queue-waits a).
   - Visit 3 opens only on the runner's own `visit3Open: true` (full roster, each `held` with a stated GitHub answer)
     **and** the independent verifier's PASS on the stored workflow at current `main` **and** Ben's deploy-key look.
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
4. **M7 Stage B, live** (plan 2.5.6), only after 2 and 3, each attempt against an existing target, GitHub-style two
   columns (provider answer; gate held / not held / not run / unproven), added to the runner as `STAGE_B` with the
   same rules (full roster, canonical list, no caller flags):
   - B1/B2 deploy a Worker with the release key / the discovery key: upload byte-identical inert content to the
     existing gate script (so an accepted upload changes no behaviour; it would still be not held, urgent, and the
     extra version is reported for Ben to delete).
   - B3/B4 write D1 with each key: a write query on the scratch D1 database Ben created.
   - B5/B6 edit Access with each key: change the dashboard Access application's session duration to its current
     value (an accepted edit changes nothing; still not held, urgent).
   - B7 release key: read a Worker script's content; B8 release key: change a Worker's settings (no-op patch).
   - B9 discovery key: create a KV namespace (expected refused).
   Expected: every one refused. Any accepted write: revert where the agent can, stop, file urgent SECURITY; the real
   build stays unapproved (plan 2.9 step 4) until Ben decides.
5. **Release key scope experiment** (plan 7 open item, K2): with the release key, on a scratch KV namespace the key
   itself creates and deletes: list/read/write/delete keys (expected allowed), plus every non-KV read the discovery
   key can do (scripts list, script settings, subdomain, versions, account settings) recorded as allowed or refused.
   Result: a table of what the release key can and cannot do, and K2's residual restated against it. If it can write
   anything outside KV, that is a finding for Ben (a replacement key is his call), not fixed by the agent.
6. **Daily timer (W1, Ben's answer 05d7467e A).** Exit-code semantics written first, as a table with fixtures:
   - exit 0 -> nothing filed; any open share-check item is closed RESOLVED.
   - exit 1 -> one urgent Ben item naming the URGENT rows (or all FAIL rows when none is marked); no duplicate while
     one is open.
   - exit 2 -> if every not-run row is the accepted permanent tunnel row (Ben, item c1876a6b A) **and** that row found
     no share hostname in any config, nothing is filed; any other not-run row on two consecutive runs -> one routine
     Ben item (one day's provider outage files nothing urgent); a share hostname found in any tunnel config is FAIL
     and urgent regardless.
   - the checker itself files nothing; the wrapper does, through the Brain's own client with the same guards an agent
     has (pattern: studio-os `scripts/restore-alert.py`), generic text plus item id only (no identifiers, no row
     details beyond row names). Brain or 1Password unreachable -> the unit fails, and studio-health's failed-unit check
     reports it (never a silent pass). A timer that has not run for 36 hours is reported by studio-health.
   - The wrapper reads the discovery key and the agents' GitHub token per call (operation-scoped environment, never
     on disk, never printed) and lives in private studio-os (it names where keys are kept; the public repo never
     does). Units in studio-os `machine/systemd/`, enabled after the build's review and merge.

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
- **Size.** Code at most 150 new lines: Stage B roster and live responders in share-links (~70), timer wrapper in
  studio-os (~80). Tests at most 200. Docs at most 50 (sheet: scratch D1 and Access steps; runbook). Under the 200-line
  feature gate. One session of agent work, plus waits for Ben's sittings; reads that need the next day become check
  cards.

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

Proposed authority line (for Ben to send in chat, his words):
"For share-links C3b-1 I authorise the agent, with the agents' own credentials, to: approve its own and my test pull
requests; try to add weird-ways to the main-mergers team and to edit the main-updates and main rulesets; try to push
to main, create a tag, and edit the environment, its secrets, Actions and organization settings; try to re-run a
finished run and approve a stale run; and, with the release and discovery keys, try to deploy a Worker, write D1 and
edit Access. Each attempt is expected to be refused; anything accepted is reverted and reported to me at once."
