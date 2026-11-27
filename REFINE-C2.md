# C2 refinement -- repo and deploy pipeline

Card C2, Brain task ed1f8b0e (kind: build), epic ac2d3da0 (studio share links). Launched under the plan v4 (a3de040)
approval recorded on the epic; depends on C1b (merged on share-links main @ab55e2b). Ben's answers that bind this card:
R1 0684baff ("benculbert as the only approver"), G1 de6e8d00 ("public after the history scan"), and item 466b348e
option A (OPEN_RULE defaults to `fetch-site`, applied on main @85d77a5 before this card). Card note
note_2026_11_26_author: rewrite every commit's author and committer to `weird-ways <weird.ways@proton.me>` before the
repo leaves the c-box. Refined 2026-11-26 against share-links@85d77a5 and studio-os@8fa1299 (plan folder).

## Problem

The service code (C1a, C1b) exists only on the c-box. There is no reviewed path from a commit to a Cloudflare deploy:
no code-owner rule, no pinned workflow, no inert first deployment, no way to supply account, KV and D1 ids without
committing them, no deny list for the public-repo guard, and no check that the history is fit to publish (7 of 24
commits carry Ben's personal email). Still true at 85d77a5.

## Outcome (with the evidence that will show it)

1. **Code owner.** `.github/CODEOWNERS` is exactly `* @benculbert`, so every path, including `.github/` and
   `CODEOWNERS` itself, needs benculbert's review once the ruleset (Ben, item 7) requires code-owner review.
   Evidence: file content; a test asserts the exact text.
2. **Pinned deploy workflow** `.github/workflows/deploy.yml`, the only file in `.github/workflows/`:
   - Written in the JSON subset of YAML (r1 #9): no anchors, aliases, multiline scalars or alternative
     representations exist, so the lint test parses it exactly with `JSON.parse` (no YAML dependency) and asserts the
     semantics on the parsed object; the file must equal its own canonical re-serialization
     (`JSON.stringify(parsed, null, 2)`), which refuses duplicate keys (r2); keys at every level are checked against
     an allowlist of the GitHub workflow keys this workflow uses (a schema-lite; no validator dependency), with refusal fixtures for an extra trigger, an extra job, a second workflow file,
     an unpinned action, the secret outside the last step, and `vars` not mapped. Whether GitHub accepts the JSON form
     is FROM MEMORY (JSON is valid YAML 1.2); if GitHub rejects it, no run starts (fails closed). **Acceptance
     check (r2):** the C2 merge's own run must start and reach the environment wait (or the empty-token refusal); the
     agent records that run before sitting 2. Until then the pipeline is "built, acceptance pending".
   - `"on": {"push": {"branches": ["main"]}}` only. No `pull_request`, `pull_request_target`, `workflow_dispatch`,
     `schedule` or `workflow_run`. Top-level `permissions: {}`; the job `contents: read` only.
   - **One job** `deploy` (plan 2.5.4, r1 #10): `environment: share-production`, GitHub-hosted `ubuntu-24.04`. It runs
     no repo tests (tests are the c-box gate: `npm test` incl. the browser fixture, /verify, and an independent
     /verify before every merge ask). Steps: checkout of exactly `github.sha` (`persist-credentials: false`,
     `fetch-depth: 1`); refuse unless `HEAD == GITHUB_SHA` and `GITHUB_REF == refs/heads/main`; setup-node 22 (no
     `cache:`); `npm ci --ignore-scripts --no-audit --no-fund` from the committed lockfile (wrangler 4.160.1 exact);
     render the Wrangler configs with every input mapped explicitly at step level (`CF_ACCOUNT_ID: ${{
     vars.CF_ACCOUNT_ID }}` and so on, r1 #2); a tip-of-main check (`git ls-remote`, anonymous) placed immediately
     before the deploy; the **last step only** carries `CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}`,
     refuses if it is empty, and runs `wrangler deploy` for each Worker with the commit SHA as version tag and message.
     No caches, no artifacts.
   - **What is guaranteed (r1 #1, r2).** The guarantee is: *only a commit that reached `main` (which the ruleset
     admits only through a benculbert-approved PR) and whose exact SHA Ben then approved on the deployment screen is
     deployed.* The tip check is a narrowing, not a guarantee: it refuses a re-run of an old run and most stale
     approvals, but `main` can advance between the check and the deploy, so an approved SHA can become stale while it
     deploys and stays deployed until a later deployment succeeds; nothing promises that a later run is approved or
     succeeds. `concurrency: share-production` (`cancel-in-progress: false`) only keeps two runs of this one workflow
     from deploying at the same time (the lint test asserts exactly one workflow). Delayed approvals, re-runs and a
     push during a deployment are live behaviour: added to C3b's M7 list, not claimed from local tests.
   - Every action pinned by full commit SHA with the tag in the step name (JSON has no comments): `actions/checkout` 11bd719...
     (v4.2.2), `actions/setup-node` 49933ea... (v4.4.0) (VERIFIED: `git ls-remote --tags` on 2026-11-26; lightweight
     tags pointing at those commits).
   - **Trust inventory (r1 #6).** Every step of the deploy job shares one runner and workspace, so all of it is
     trusted with the token: the two pinned actions, npm and Node from setup-node, the locked dependency tree (install
     scripts not run; wrangler and its dependencies run in the last step), and the repo's renderer. Naming the secret
     only in the last step keeps it out of earlier steps' environment; it is not process isolation.
   - **Version flags checked now (r1 #10).** `wrangler deploy --help` of the pinned 4.160.1, run in `sandbox-run`, is
     recorded in the build notes, and `wrangler deploy --dry-run` validates each rendered config (fake ids, no
     network). C3b confirms the SHA shows on the live version.
3. **Inert bootstrap mode (plan 2.9 step 2).** `deploy/mode.json` (reviewed, committed) chooses each Worker's mode;
   C2 ships `{"gate": "inert", "dashboard": "inert"}`. `src/inert.mjs` answers every method and path with a fixed 404
   (fixed body, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `X-Content-Type-Options: nosniff`,
   `Referrer-Policy: no-referrer`), reads no request data and has no bindings. The inert config has no `d1_databases`,
   `kv_namespaces`, `vars`, `routes` or assets, and sets `preview_urls: false`, `workers_dev: true`, observability and
   logpush off. The renderer checks each rendered config against a **key allowlist per mode** (r1 #7): the inert
   configs may contain only `name`, `main`, `account_id`, `compatibility_date`, `workers_dev`, `preview_urls`,
   `observability`, `logpush`; any other key (any binding type -- services, R2, Durable Objects, queues, AI, assets,
   routes, triggers -- or `vars`) is refused. The real gate adds exactly `d1_databases`, `kv_namespaces`, `vars` with
   fixed binding names. Refusal fixtures render a template with each extra key (a service binding, R2, a Durable
   Object, `assets`, `routes`, `vars` in inert) and assert refusal (r2). `real` mode exists for the gate only (bindings REGISTRY, STATS, RELEASES, var REGISTRY_GENERATION);
   `real` for the dashboard is refused until C4 writes it. Leaving inert is a reviewed PR that edits `mode.json`; C2 cannot
   enforce that plan 2.9 step 3 passed first. Noted for C7 (r1 #7, r2): C7 does not ask Ben to approve the real-mode
   PR or its deployment unless the checker's step-3 report records **passing** Access coverage on every dashboard
   hostname and inert 404 on every gate hostname that discovery found for the actual deployed Workers. Evidence: tests on the inert Worker (methods, paths, headers, body) and on the
   rendered inert configs (no binding keys).
4. **Config as a template, no live ids committed.** `deploy/gate.inert.json`, `deploy/gate.real.json`,
   `deploy/dashboard.inert.json` hold `${NAME}` placeholders. `scripts/render-wrangler.mjs` fills them from
   environment variables only (`CF_ACCOUNT_ID`, `GATE_WORKER_NAME`, `DASHBOARD_WORKER_NAME`, and for real mode
   `REGISTRY_D1_ID`, `STATS_D1_ID`, `RELEASES_KV_ID`, `REGISTRY_GENERATION`), validates each value's shape (account
   and KV ids 32 lowercase hex, D1 ids UUID, names `^[a-z][a-z0-9-]{0,62}$` and different from each other, generation a
   positive integer), refuses a missing or malformed value, an unknown placeholder, or a placeholder left after
   rendering, and writes to the git-ignored `deploy/out/`. Values live as GitHub environment variables on
   `share-production` (not secrets: they are identifiers, not credentials; set by Ben). Evidence: render tests for
   every refusal and both modes; the existing "no live identifiers" test is extended to `deploy/` and `.github/`.
5. **Deny list** for `public_repo_guard.py`: studio-os `hooks/public-repo-deny/share-links.txt` (private), naming the
   studio identifiers this repo must never carry: Ben's personal email, the tailnet name and c-box tailnet addresses,
   the studio's live hostname domains, the front desk's workers.dev subdomain, the Access login domains and the main
   Cloudflare account id (copied from the front-desk list). The share account's own ids are added when sitting 2
   creates them, before anything uses them. Committed on a studio-os branch (studio-os main is another repo's
   reviewed change). Evidence: `public_repo_guard.py share-links --all` passes on the rewritten history and refuses a
   planted denied identifier in a scratch clone.
6. **History scan** `scripts/history-scan.mjs` (`npm run scan-history -- <ref>...`) scans exactly what the first push
   publishes (r1 #4). The push is explicit: `git push origin refs/heads/main:refs/heads/main` and
   `refs/heads/c2:refs/heads/c2` only, never `--all`, `--mirror` or `--tags`. The scan takes those refs and fails if
   any is missing, if the repo has any tag at all (none exist; tags are not pushed), or on any finding in the full
   object closure `git rev-list --objects <refs>`: (a) every commit's author and committer identity other than
   `weird-ways <weird.ways@proton.me>`, and any signature header; (b) any email address in any blob (binary blobs
   read as bytes, NULs dropped), tree entry name, ref name or commit message except the allow list
   (`weird.ways@proton.me`, `noreply@anthropic.com`); (c) any studio secret pattern (studio-os
   `hooks/secret-patterns.txt`); (d) any deny-list literal, case-insensitive; (e) identifier shapes: 32-hex words,
   UUIDs, `<label>.workers.dev` and `<label>.ts.net` hostnames, 100.64.0.0/10 addresses. Missing or empty pattern or
   deny files fail closed. Output names the object (commit or blob id), path and line and the rule; a path or ref
   name is printed with the match replaced by `...`, never the matched text. Evidence: refusal tests in scratch repos,
   one per case (personal author, personal committer, email in a blob, in a binary blob, in a file name, in a message,
   a secret, a deny literal, a uuid, a workers.dev name, a tag present, a missing deny list), a clean repo that passes,
   and the output never containing the planted value; then the real run on this repo.
7. **docs/GITHUB-SETTINGS.md**: the exact settings Ben applies as benculbert in mobile Safari, grouped by place,
   labelled FROM MEMORY (none are VERIFIED: the repo does not exist yet): make public (G1) only after the scan; the
   `main` branch ruleset (PR required, 1 approval, code-owner review, dismiss stale approvals, last-push approval,
   block force push, block deletion, allowed merge method = merge commit only (r3), no bypass list); a **tag ruleset** on all tags (restrict creation, update and
   deletion, no bypass list), so no tag can exist (r1 #8.1); Actions settings (v1.4): the two pinned actions as the
   only selected outside actions, GitHub-authored and verified-creator allowances off -- which also admits the
   organization's own actions and reusable workflows (a relaxation, for Ben to see; compensated by the exact-workflow
   check and code-owner review), require SHA pinning,
   workflow token read-only, Actions may not create or approve PRs, approval for all outside-contributor runs;
   environment `share-production` (required reviewer benculbert only, prevent self-review, no admin bypass,
   deployment branches = selected **branch** `main` only, no tag rule; then the variables; the secret last). It says
   who merges (r1 #8.4): **an agent merges** after Ben's code-owner approval, so the run is initiated by `weird-ways`
   and Ben can approve the deployment despite self-review prevention; Ben never presses Merge. M7 additions for C3a
   (r1 #8.3, r2), each with its pass rule: an agent's token tries to edit an environment variable -- pass = refused;
   if it is accepted, the deploy secret is not added (or is removed) until Ben decides, filed for him; an agent tries
   to create a tag named `main` -- pass = refused (this proves the tag ruleset only); the environment's branch-only
   rule is proven separately by the existing M7 attempt "run a branch workflow that names the environment" -- pass =
   the job is refused the environment. And the D1 read-replication-off fact for C3b to check. It names the login as "your personal GitHub
   sign-in (benculbert)" -- a personal account, not in a studio vault.
8. **Author rewrite (r1 #5).** The repo has no tags (checked; the scan fails on any). Both refs to be pushed
   (`main`, `c2`) and the merged `c1b` are rewritten with `git filter-branch --env-filter ... -- --branches` (git's
   own; git-filter-repo is not installed and would be a new dependency) so every author and committer is
   `weird-ways <weird.ways@proton.me>`, dates kept; no commit is signed (checked with `%G?`). Before the rewrite the
   old `commit tree parents` list of each branch is saved; after it, a check proves for each branch the same number
   of commits, the same tree id at every position, and the same parent shape (each new commit's parents map to the
   new ids of the old parents); the old-to-new map is kept in the build notes. filter-branch's `refs/original/`
   backups are then removed with `git update-ref -d`. Old objects stay in the local reflog (never pushed; push sends
   only objects reachable from the pushed refs, which the scan covers). Evidence: the map check, one identity in
   `git log --branches --format='%an <%ae> %cn <%ce>' | sort -u`, scan PASS, `npm test` passes.
9. **Repo request text** for the front-desk `gh.repo.create` card (name `share-links`, private, description) and
   the `git remote add` / first push commands for after it exists, written here, not filed (no Brain writes in this
   session; the coordinator files the card).

## Fit

**How it runs.** Nothing deploys in C2. **Activation barrier (r1 #3, r2):** the first push carries `main` *without*
the workflow (C1a + C1b + the fetch-site change + `.github/CODEOWNERS`, rewritten -- CODEOWNERS is committed on
`main` before the push, so the C2 PR's base branch already names benculbert as owner of every path) and the `c2`
branch with the workflow. A push to `c2` starts no run
(the workflow triggers on `main` only), so no workflow exists on `main`, and no environment is auto-created, until
Ben has applied the ruleset, Actions settings and the protected environment and then approved the C2 PR as code
owner. The C2 merge's own run deploys nothing: the secret does not exist yet (sitting 2 adds it last), so the deploy
job either waits for Ben's approval, which he rejects, or fails at the empty-token check. Before Ben adds the secret
(sitting 2) the agent reports, by anonymous reads of the public repo: the ruleset and environment protection as
applied; the published bootstrap `main` SHA equals the **reviewed bootstrap SHA** (the rewritten main tip that this card's
Codex build review and the independent /verify name in their files, which also ran the scan on it; its code was
reviewed by Codex and an independent /verify in C1a/C1b, not by benculbert on GitHub -- it carries no workflow and
runs nowhere until a later PR Ben approves deploys it); the C2 merge is a **merge commit** (the ruleset allows only
that method, see Outcome 7) whose first parent is the bootstrap SHA, whose second parent is the PR head SHA Ben
approved, and whose tree equals that head's tree (the C2 branch is based on bootstrap `main`, so the merge adds
nothing); that merge SHA is the one the acceptance run checked out; and every run of the workflow is completed
(none queued, in progress or waiting for approval); the first deploy that can succeed is the inert
one (C3b). Rollback lever: revert PR (approved by benculbert) or Cloudflare's previous-version rollback (plan 2.6).

**Standards.** plan 2.5 (deploy boundary), 2.7 (credentials), 2.8, 2.9 (first exposure);
instruction.public-repo-no-identifiers (deny list in private studio-os; full history scan before public; the scan
never authorizes G1, Ben does); instruction.never-commit-secrets; policy.no-secret-location-disclosure (the inert 404
says nothing); instruction.credential-vault-tier (deploy key: Elevated master copy + environment secret, set by Ben);
instruction.repository-owner-default (weird-ways-studio via front-desk card); instruction.external-ui-grounding (FROM
MEMORY labels); instruction.ben-steps-phone-first (steps by place, exact login, secret pasted only into GitHub);
instruction.cbox-scope-is-not-authority (lockfile generated in `sandbox-run --net` with `--ignore-scripts`);
instruction.cross-model-review-security-architecture (Codex before Defined and before merge); Lean (no YAML or scan
dependency; Node built-ins only); Native-first (git's own filter-branch, the studio guard).

**Threats (who, past which control, what harm).**
- T5a A change to the workflow or deploy code lands without Ben: blocked by ruleset + CODEOWNERS (benculbert, a login
  no agent holds). Residual: the ruleset is Ben's step; until it exists, `main` is unprotected -- but the deploy secret
  does not exist either (secret last), so nothing can deploy. The settings sheet orders this.
- T5b An unreviewed or stale commit is deployed: `on: push` to main only, environment branch rule `main`, checkout of
  `github.sha`, HEAD check, Ben approves the exact SHA. The tip check narrows stale re-runs. Residuals: an approved
  SHA can be superseded on `main` while it deploys and stays live until a later deploy succeeds; a reviewed but
  malicious change (Codex is the second eye, plan T5).
- T5c The secret reaches code it should not: environment secret (released only to the approved `deploy` job), named
  only in the final step; the job runs no repo tests; no PR triggers, so fork code never runs here. Residual: an
  earlier step in the deploy job shares the runner and could tamper with the last step (r1 #6): every deploy-job
  step is in the trust inventory (Outcome 2) and is reviewed or pinned; wrangler itself holds the token, as it must.
- T5d Supply chain: actions pinned by SHA; npm ci from a lockfile with integrity hashes, `--ignore-scripts`; wrangler
  pinned exact. Residual: a compromised wrangler 4.160.1 release (as published) would see the token.
- T5e Config injection: values from environment variables (Ben sets them), shape-validated; templates fixed.
  Whether an agent's token can edit environment variables is unknown; M7 (C3a/C3b) tests it. A swapped account or
  database id could only point the Worker at another resource the deploy key can reach (the share account only).
- T5f Leaving inert early: mode is a reviewed file and the real gate cannot render without its ids, but neither proves
  plan 2.9 step 3 passed; that prerequisite is C7's (Ben is not asked to approve real mode without the passing
  report, Outcome 3).
- T5g Publication leaks (G1): personal email, studio ids or secrets in history -- the history scan plus the guard;
  residual: an identifier on neither list nor matching a shape (Tier 3).
- T5h GITHUB_TOKEN approves a PR: Actions may not create or approve PRs (setting), token read-only.

**Size.** Code: inert ~20, render ~80, history scan ~110, workflow lint test ~ (tests excluded). About 210 lines of
code plus ~70 lines of workflow and ~40 of templates: at the 200-line feature gate. Justification: the scan and the
renderer are each one boundary that must be reviewed whole; nothing else is added. Tests excluded.

**Epic outcome moved.** O7 (deploy boundary) and the precondition for G1 and C3a/C3b; C3a (checker) and C3b
(inert bootstrap) depend on it.

**Captures.** None open for this card.

**Ben moments.** One: the front-desk repo card (Face ID, time-limited) -- authority (repository-owner-default),
not blocking this build (filed by the coordinator when C2 closes). The settings sheet is used in sitting 2 (already
planned, plan section 6); C2 adds no new Ben call. Ben-free for everything else: all tests and the scan are run by
the agent.

**Deviations from the plan (stated, for review).**
1. (Withdrawn after r1 #10: the workflow is one job, as plan 2.5.4 says.)
2. Deny list file named `share-links.txt`, not plan 2.5.5's `share-gate.txt`: `public_repo_guard.py` reads
   `hooks/public-repo-deny/<repo>.txt` for the repo name it is given (VERIFIED in its source).
3. Version tagging: flags checked against the pinned wrangler's own `--help` in C2; C3b confirms the live result.
4. Tip-of-main check added (not in the plan): a narrowing against stale re-runs, not a guarantee (Outcome 2).
5. Workflow written in JSON-form YAML so it can be checked exactly without a YAML dependency.
6. The lockfile was generated before this refinement was written (same session, sandboxed, no package code run).
7. First push excludes the workflow from `main` (activation barrier); C2 lands on `main` only through a PR Ben
   approves.

## Changes after Codex r1 (v1.1)

r1 (REVIEW-codex-C2-r1.md): 1 guarantee restated, tip check is a narrowing (fix-now); 2 explicit `vars` mappings;
3 activation barrier: no workflow on `main` until protections exist and Ben approves the C2 PR (fix-now); 4 scan
covers the pushed refs' full object closure, ref names, file names, binary blobs, tags refused, no echo (fix-now);
5 rewrite with tree/parent preservation proof, tags and signatures checked (fix-now); 6 trust inventory, no
isolation claim; 7 key allowlist per mode, C7 transition evidence noted for C7; 8 tag ruleset, exact action
allowlist, merge by agent, M7 additions; 9 JSON-form workflow parsed exactly with refusal fixtures; 10 one job, as
the plan says (fix-now).

## Changes after Codex r2 (v1.2)

r2 (REVIEW-codex-C2-r2.md): r1 #1 no successor-deploy promise, stale-while-deploying residual stated, live race cases
to C3b's M7 (fix-now); r1 #3 CODEOWNERS on bootstrap `main`, SHA and run-state checks before the secret (fix-now);
r1 #7 refusal fixtures for extra keys, C7 requires a passing step-3 report; r1 #8 pass rules for the new M7 attempts;
r1 #9 canonical-form check (no duplicate keys), key allowlist, acceptance check on the C2 merge run.

## Changes after Codex r3 (v1.3)

r3 (REVIEW-codex-C2-r3.md): r1 #3 provenance (fix-now): the reviewed bootstrap SHA is named by the build review and
independent /verify and must equal the published `main`; merge method fixed to merge commit, checked by parents
(bootstrap, approved head) and tree equality, and that merge SHA is the acceptance run's.

## Change during the build (v1.4, from Codex build r1 #7)

Outcome 7's "allow only the two actions ... no reusable workflows" is not a setting GitHub offers as such (FROM
MEMORY): the narrowest option that admits outside actions, "Allow weird-ways-studio, and select
non-weird-ways-studio, actions and reusable workflows", always also admits actions and reusable workflows from
weird-ways-studio repositories. The card now says: the Actions setting admits the two pinned actions plus the
organization's own; the compensating controls that keep the workflow to exactly the two are the exact-workflow check
(`scripts/check-workflow.mjs` EXPECTED; one workflow file; any other `uses:` refused) and code-owner review of every
path. Residual: a reviewed change could add an organization action. C3a's sheet checks whether the live page offers
anything narrower and uses it if so.

Refined 2026-11-26 against share-links@85d77a5; v1.1 after Codex r1; v1.2 after Codex r2; v1.3 after Codex r3;
v1.4 during the build (build r1 #7).
