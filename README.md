# share-links

The studio share-links service: labelled, expiring per-friend links to eligible static studio apps, handed out from
one Ben-only dashboard. A gate Worker on Cloudflare checks every friend request against a link registry; a dashboard
Worker (behind Cloudflare Access and Ben's passkey) makes and revokes links.

Deployed only by the GitHub workflow Ben commits (card C2, Brain task ed1f8b0e): a push to `main` (which only a
pull request approved by benculbert can make; Ben merges) runs one job that waits for benculbert's approval on the
`share-production` environment. The first deployments are inert (fixed 404, no bindings). Nothing is deployed yet.

Plan: epic ac2d3da0, `studio-os/docs/specifications/beat-em-share/PLAN-ac2d3da0.md` v4 (a3de040).

## What is here

- `src/gate-auth.mjs` -- card C1a: gate authorization (link token, app-bound cookie, registry contract, 30 s
  non-sliding cache, absolute expiry, generation lock, pause, fail closed).
- `src/token.mjs` -- 128-bit link tokens and their SHA-256 (the registry stores only the hash).
- `src/d1-registry.mjs`, `schema/registry.sql` -- the registry contract over Cloudflare D1.
- `src/serve.mjs` -- card C1b: release serving (pointer, immutable versioned paths, mandatory serving-time manifest
  and digest check, incomplete-release page, `/a/<app>/version`). Releases KV contract in REFINE-C1b.md.
- `src/gate.mjs` -- card C1b: the outer request boundary (GET/HEAD only, service workers refused, CSP and the full
  security header set on every response) composing C1a and C1b. `src/index.mjs` is the Worker entry.
- `src/stats.mjs`, `schema/stats.sql` -- card C1b: gate-only stats (opens, previews, UTC days, last seen, gap days).
  Opens are counted by the `fetch-site` rule by default (Ben, item 466b348e, 2026-11-26): only a document load
  of the entry with Sec-Fetch-Site `none` or `cross-site`; `OPEN_RULE=plan` selects the literal plan rule; any other
  value counts no opens.
- `test/` -- fixture tests with fakes (registry, eventually-consistent KV, stats; real SQLite for the D1 SQL) and
  the hostile-release fixture in Playwright Chromium and WebKit (`test/hostile/`, report in
  `test/hostile/REPORT.md`): `npm test` (Node's built-in runner, no dependencies). The browser fixture needs
  Playwright (found via `PLAYWRIGHT_CORE`, an installed `playwright-core`, or the Python Playwright driver), `gcc`
  and `openssl`; it fails without them. `SKIP_BROWSER=1` skips it for development only and leaves it unproven.
- `.github/CODEOWNERS`, `deploy/workflow/deploy.yml` (the reviewed workflow, JSON-form YAML), and
  `.github/workflows/deploy.yml` (the same bytes, committed by Ben only) -- card C2: the deploy boundary
  (DESIGN-deploy-boundary.md). The deploy job runs no repository code: it checks out only the package files, `src/`
  and the two workflow copies, pins the package files by hash, and writes the inert Wrangler configs itself.
  `scripts/check-workflow.mjs` is the c-box regression check; `scripts/verify-merge.mjs` is the independent
  verifier's anonymous record of each merge. GitHub settings and Ben's steps: `docs/GITHUB-SETTINGS.md`.
- `scripts/publish.mjs`, `scripts/publish/` -- card C6a (Brain task 23eaed7e): the release publisher's first part.
  `freeze <app> <version>` copies the app's output directory from the commit its pushed tag `share/<app>/<version>`
  names (never the working tree) into the c-box frozen store, records the version's identity in a never-pruned
  ledger, and runs the eligibility check (`scripts/publish/eligible.mjs`: a usefulness check and tripwire for plan
  2.10, not a security control). Nothing is uploaded; the writer is C6. Config and state live outside the repository.
  Refinement: branch `refine/c6`, `docs/reviews/C6-refine-design.md`.
- `scripts/publish/writer.mjs`, `scripts/publish/kv.mjs`, `scripts/publish/ledger.mjs` -- card C6 (Brain task
  6753bda2): the release writer. `init <app>`, `publish <app> <version>` and `rollback <app>` upload blobs, then the
  manifest, read them back, then switch the pointer through a prepare / commit / reconcile transaction recorded in
  the c-box state (never rebuilt from KV); the KV wrapper has GET and PUT only; a shared write ledger keeps this
  publisher's daily budget and per-key spacing; locks are `flock(1)` children released when the publisher dies. The
  release key comes from `SHARE_RELEASE_TOKEN` and is removed from the environment first. Fixtures only so far: the
  first live publish is card C7.
- Card C6b (Brain task 81a0ff6b): the publisher's recovery modes (`republish <app>` after a namespace deletion,
  `recover <app> <version>` after a lost record, reported urgent), the gate's `GET /a/<app>/manifest` (in
  `src/serve.mjs`, sharing the entry's selection: the checker's live source of what is served),
  `scripts/check/served.mjs` (judges what is served against the publisher's trusted record; wired into the checker in
  C7), and `apps/hello/`, the static test app.
- `src/inert.mjs` -- card C2: the inert Worker both Workers run until C7.
- `scripts/history-scan.mjs` (`npm run scan-history -- refs/heads/main refs/heads/c2`) -- card C2: fails on any
  personal identity, email, secret, denied studio identifier or id shape in everything a push of those refs
  publishes. Deny list: studio-os `hooks/public-repo-deny/share-links.txt` (private). Commits GitHub itself makes
  for benculbert (web edits, web merges) are listed as `EXPECTED`, not failed, only with his exact no-reply address,
  committer `GitHub`, and GitHub's GraphQL `isValid` and `wasSignedByGitHub` both true for that commit id (read
  with `gh`; unreadable means FAIL); their content is still scanned (plan ac2d3da0 v5 2.5.8).
- `scripts/bench-digest.mjs` (`npm run bench`) -- local CPU cost of the digest check (not Workers evidence).

## Rules for this repo

- No live identifiers: no hostnames, account, namespace or database ids. Deploy-time values come from environment
  variables (studio rule `instruction.public-repo-no-identifiers`).
- Every commit is authored as `weird-ways <weird.ways@proton.me>` (repo-local git config); the history scan refuses
  any other identity.
- Push only named refs (`git push origin main`, a branch); never `--all`, `--mirror` or `--tags`.
- No secrets. Error pages never say where a credential is kept.
 
