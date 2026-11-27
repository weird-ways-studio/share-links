# share-links

The studio share-links service: labelled, expiring per-friend links to eligible static studio apps, handed out from
one Ben-only dashboard. A gate Worker on Cloudflare checks every friend request against a link registry; a dashboard
Worker (behind Cloudflare Access and Ben's passkey) makes and revokes links.

**Private and local until card C2** (Brain task ed1f8b0e), which creates the GitHub repository through a front-desk
card. Nothing here is deployed.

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
- `scripts/bench-digest.mjs` (`npm run bench`) -- local CPU cost of the digest check (not Workers evidence).

## Rules for this repo

- No live identifiers: no hostnames, account, namespace or database ids. Deploy-time values come from environment
  variables (studio rule `instruction.public-repo-no-identifiers`).
- No secrets. Error pages never say where a credential is kept.
