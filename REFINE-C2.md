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
2. **Pinned deploy workflow** `.github/workflows/deploy.yml`:
   - `on: push` to `main` only. No `pull_request`, `pull_request_target`, `workflow_dispatch`, `schedule` or
     `workflow_run`. Top-level `permissions: {}`; each job `contents: read` only.
   - Job `test`: GitHub-hosted `ubuntu-24.04`, no environment, never sees the deploy secret; checks out
     `github.sha`, runs `npm test` with `SKIP_BROWSER=1` (the browser fixture is proven on the c-box before every
     merge ask; CI's run is a second net, stated as such).
   - Job `deploy`: `needs: test`, `environment: share-production`, `ubuntu-24.04`. Steps: checkout of exactly
     `github.sha` with `persist-credentials: false` and `fetch-depth: 1`; refuse unless `HEAD == GITHUB_SHA`,
     `GITHUB_REF == refs/heads/main`, and `GITHUB_SHA` is still the tip of `main` (read anonymously with
     `git ls-remote`; a re-run of an old run is refused, so a rollback goes through a revert PR or Cloudflare's
     version rollback, plan 2.6); `npm ci --ignore-scripts --no-audit --no-fund` from the committed lockfile
     (wrangler 4.160.1 exact); render the Wrangler configs (item 4); the **last step only** carries
     `CLOUDFLARE_API_TOKEN` from the environment secret and runs `wrangler deploy` for each Worker with the commit SHA
     as the version tag and message. No caches, no artifacts, no `actions/cache`, setup-node without `cache:`.
   - Every action pinned by full commit SHA with the tag in a comment: `actions/checkout@11bd719...` (v4.2.2),
     `actions/setup-node@49933ea...` (v4.4.0) (VERIFIED: `git ls-remote --tags` on 2026-11-26; both lightweight tags
     pointing at those commits).
   - `concurrency: share-production`, `cancel-in-progress: false`, so two deploys never interleave.
   Evidence: a workflow lint test (Node, no YAML dependency: line rules on the committed file) asserts triggers,
   permissions, the SHA pins, that the secret name appears exactly once and only in the deploy job's last step, that
   only the deploy job names the environment, and that no cache/artifact action is used.
3. **Inert bootstrap mode (plan 2.9 step 2).** `deploy/mode.json` (reviewed, committed) chooses each Worker's mode;
   C2 ships `{"gate": "inert", "dashboard": "inert"}`. `src/inert.mjs` answers every method and path with a fixed 404
   (fixed body, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `X-Content-Type-Options: nosniff`,
   `Referrer-Policy: no-referrer`), reads no request data and has no bindings. The inert config has no `d1_databases`,
   `kv_namespaces`, `vars`, `routes` or assets, and sets `preview_urls: false`, `workers_dev: true`, observability and
   logpush off. `real` mode exists for the gate only (bindings REGISTRY, STATS, RELEASES, var REGISTRY_GENERATION);
   `real` for the dashboard is refused until C4 writes it. Leaving inert is a reviewed PR that edits `mode.json`
   (C7, after plan 2.9 step 3). Evidence: tests on the inert Worker (methods, paths, headers, body) and on the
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
6. **History scan** `scripts/history-scan.mjs` (`npm run scan-history`): over every commit reachable from any ref
   (`git rev-list --all`), fails on (a) an author or committer identity other than `weird-ways
   <weird.ways@proton.me>`; (b) any email address in any blob, path or commit message except the allow list
   (`weird.ways@proton.me`, `noreply@anthropic.com`); (c) any studio secret pattern (studio-os
   `hooks/secret-patterns.txt`); (d) any deny-list literal (case-insensitive); (e) identifier shapes: 32-hex words,
   UUIDs, `*.workers.dev` / `*.ts.net` hostnames, 100.64.0.0/10 addresses. Missing or empty pattern or deny files fail
   closed. Output names commit, path and line and the rule, never the matched text. Evidence: tests in scratch repos,
   each planting one case (personal author, personal committer, email in a blob, email in a message, secret, deny
   literal, uuid, workers.dev name, missing deny list) and a clean repo that passes; then the real run on this repo.
7. **docs/GITHUB-SETTINGS.md**: the exact settings Ben applies as benculbert in mobile Safari, grouped by place,
   labelled FROM MEMORY (none are VERIFIED: the repo does not exist yet): make public (G1) only after the scan; the
   `main` ruleset (PR required, 1 approval, code-owner review, dismiss stale approvals, last-push approval, block
   force push, block deletion, no bypass list); Actions settings (workflow token read-only, Actions may not create or
   approve PRs, allow only the two pinned actions, require SHA pinning, approval for outside-contributor runs);
   environment `share-production` (required reviewer benculbert only, prevent self-review, no admin bypass,
   deployment branches `main` only, then the variables, then the secret last); and the D1 read-replication-off fact
   for C3b to check. It names the exact login (`benculbert`, Ben's personal GitHub, not in a studio vault: referred
   to only as "your personal GitHub sign-in").
8. **Author rewrite.** All branches rewritten (`git filter-branch --env-filter`, built in; git-filter-repo is not
   installed and installing it would be a new dependency) so every author and committer is `weird-ways
   <weird.ways@proton.me>`, dates kept; filter-branch's `refs/original/` backups removed with `git update-ref -d` so the
   scan sees only real refs. Old objects stay in the local reflog (never pushed; push sends reachable objects only).
   Evidence: `git log --all --format='%an <%ae> %cn <%ce>' | sort -u` shows one identity; scan PASS; `npm test` passes
   after the rewrite.
9. **Repo request text** for the front-desk `gh.repo.create` card (name `share-links`, private, description) and
   the `git remote add` / first push commands for after it exists, written here, not filed (no Brain writes in this
   session; the coordinator files the card).

## Fit

**How it runs.** Nothing deploys in C2. After the repo exists: an agent pushes `main` once to the empty private repo
(before any ruleset exists; the workflow runs, `test` passes, `deploy` waits on or fails at the environment -- the
environment does not exist yet, GitHub creates it unprotected, and no secret exists, so the deploy step fails closed
at the missing token check). Ben applies the settings in sitting 2 (protection first, secret last). The first deploy
that can succeed is the inert one (C3b). Rollback lever: revert PR (approved by benculbert) or Cloudflare's
previous-version rollback (plan 2.6).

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
  `github.sha`, HEAD and tip-of-main checks; a re-run of an old run is refused. Residual: a reviewed but malicious
  change (Codex is the second eye, plan T5).
- T5c The secret reaches code it should not: environment secret (released only to the approved `deploy` job), named
  only in the final step; `test` has no environment; no PR triggers, so fork code never runs here. Residual: an
  earlier step in the deploy job could write `$GITHUB_ENV` to influence the last step (for example `NODE_OPTIONS`);
  those steps are reviewed repo files and pinned actions; the last step clears `NODE_OPTIONS` and `NODE_PATH`.
  wrangler itself holds the token, as it must.
- T5d Supply chain: actions pinned by SHA; npm ci from a lockfile with integrity hashes, `--ignore-scripts`; wrangler
  pinned exact. Residual: a compromised wrangler 4.160.1 release (as published) would see the token.
- T5e Config injection: values from environment variables (Ben sets them), shape-validated; templates fixed.
  Whether an agent's token can edit environment variables is unknown; M7 (C3a/C3b) tests it. A swapped account or
  database id could only point the Worker at another resource the deploy key can reach (the share account only).
- T5f Leaving inert early: mode is a reviewed file; the real gate cannot render without its ids.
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
1. Two jobs (`test`, `deploy`) instead of plan 2.5.4's "one job": the test job runs repo tests without the
   environment, so test code never runs where the secret can be released. The deploy job runs no repo tests.
2. Deny list file named `share-links.txt`, not plan 2.5.5's `share-gate.txt`: the guard looks it up by repo name.
3. Version tagging: plan 2.5.4 "each deployed Worker version is tagged with the commit SHA". `wrangler deploy --tag
   <sha> --message <sha>` is FROM MEMORY; C3b's inert deploy confirms the SHA shows on the version; if the flags
   differ, C3b fixes them (one line).
4. Tip-of-main check added (not in the plan): refuses deploying a stale commit by re-run.
5. CI runs the tests with `SKIP_BROWSER=1`; the browser fixture is a c-box gate, stated.
6. The lockfile was generated before this refinement was written (same session, sandboxed, no code executed).

Refined 2026-11-26 against share-links@85d77a5.
