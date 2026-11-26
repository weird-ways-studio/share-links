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
- `test/` -- fixture tests with a fake registry: `npm test` (Node's built-in runner, no dependencies).

## Rules for this repo

- No live identifiers: no hostnames, account, namespace or database ids. Deploy-time values come from environment
  variables (studio rule `instruction.public-repo-no-identifiers`).
- No secrets. Error pages never say where a credential is kept.
