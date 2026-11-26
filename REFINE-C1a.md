# C1a refinement -- gate authorization

Card C1a, Brain task 2bef0db9 (kind: build), epic ac2d3da0 (studio share links). Launched under plan v4 (a3de040)
approval recorded on the epic. Refined 2026-11-26 against studio-os@8fa1299 (plan folder) and share-links@(new, empty).

## Problem

The gate has no authorization code that matches the approved plan. The spike proof (`worker.mjs`) used an HMAC-signed
pass with a deploy-time secret, a revocation list in an environment variable, and a site-wide cookie whose lifetime
was the link's; plan v4 replaces all of that (2.2). Still true: nothing exists in the new service.

## Outcome (with the evidence that will show it)

The gate's authorization layer, as a pure module with a fake registry, decides every friend request per plan 2.2:

1. A link is `/a/<app>/?s=<token>`, token = 128 random bits (22 base64url chars); the gate hashes it (SHA-256, hex)
   and looks up only the hash. Evidence: test that the fake registry is queried with the hash, never the token, and
   a test that the module's mint helper yields 128 bits.
2. A valid link answers 302 to `/a/<app>/`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and sets
   `s_<app>=<token>; Path=/a/<app>/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax` (host-only: no Domain).
   Evidence: header test.
3. Every later request under `/a/<app>/` is authorized by the `s_<app>` cookie, and the link row's app must equal the
   path's app. Evidence: app A's token presented as `s_b` on `/a/b/` is refused.
4. Registry reads are authoritative; a positive result is cached in memory for at most 30 s **from the moment the
   read started** (not when it returned), never extended by use. Evidence: with a fake clock, a request at t=29 s
   uses the cache, at t=30 s re-reads, and requests every 10 s for 60 s produce a read at least every 30 s (cache not
   sliding).
4a. Delayed and overlapping reads (r1 finding 2). A read that returns 30 s or more after it started authorizes
   nothing (503) and caches nothing. Each cache entry carries its read-start time; a result is stored only if it
   started later than the entry already held. A refusal stores a tombstone with its read-start time (and drops any
   positive entry), so an older positive read that returns late cannot overwrite a newer refusal; tombstones expire
   on the same 30 s bound. Evidence: tests with a controllable fake registry -- (a) a read that started before a
   revoke/pause/close and returns after a newer refusing read does not re-open the cache; (b) a read whose return
   is 30 s after its start is refused and not cached; (c) the same for pause and `closed`.
5. Absolute expiry is compared with the clock on every request, cached or not; allowed only while now < expiry.
   Evidence: boundary test at expiry-1 ms (allowed) and expiry (refused), with the entry still cached.
6. Revoked, unknown, expired, app mismatch, app not registered, app paused, all paused (`paused_all`), registry
   `closed`, or registry `generation` different from the deployed `REGISTRY_GENERATION` -> refused. Evidence: one
   test each; replay of a revoked token (link and cookie) refused once the cache window has passed, and immediately
   when the cache is cold.
6a. Renewal (plan 2.2.4; r1 finding 1). Changing only the registry expiry changes access: renewed before expiry, the
   cookie keeps working; renewed after expiry, the old cookie works again and the original link reopens; the new
   expiry is observed no later than 30 s after the read that cached the old one. Extending a revoked row's expiry
   never restores access. Evidence: fake-registry tests for each.
7. Fail closed: a thrown or malformed registry read, or a missing/invalid `REGISTRY_GENERATION`, answers 503 no-store
   even when a cached entry exists for that token (the cached entry is dropped when a read fails). Evidence: tests.
   (A fresh cache entry is used without a read, as the plan's 30 s bound allows.)
   **Registry row contract** (r1 note 3), shared with C4's writes. A read returns `null` (no state row: unavailable,
   503) or `{state:{generation, closed, paused_all}, app:{paused}|null, link:{id, app, expires_at, revoked}|null}`.
   `generation` and `expires_at` (unix ms) must be safe non-negative integers; `closed`, `paused_all`, `paused`,
   `revoked` must be exactly 0 or 1 (D1 integers) or booleans; `id` a non-empty string or integer; `app` a string.
   `link: null` or `app: null` is a legitimate "not found" (403); any other shape or type is malformed (503). Evidence:
   fixtures for missing state, invalid expiry, invalid generation, string or missing flags, each -> 503.
8. Error pages are plain text, `no-store`, `noindex`, `no-referrer`, the same text for every refusal reason (403) or
   for unavailability (503), and name no credential, vault, store or recovery route. Evidence (r1 note 4): tests
   assert the exact approved 403 and 503 bodies and headers across every refusal case, including a registry exception
   whose message contains sensitive-looking text (it must not appear); plus a deny-word scan of both bodies.
9. The D1 adapter reads one row-set per check (state + link + app), with `read replication` assumed off at config
   (C2 sets it); the schema stores only the token hash. Evidence: adapter test with a D1-shaped fake checking the SQL
   binds the hash and maps rows; schema has no token column.

Authorized requests are handed to a `serve` callback (C1b fills it); with none, the gate answers a fixed 404.

## Fit

**How it runs.** Nothing runs live in C1a. Later: the gate Worker (run_worker_first, one workers.dev hostname) calls
`authorize` before any asset; Cloudflare dispatch, real D1 behaviour and caching are proven in C3b/C7, not here.
Rollback lever: none needed (local only). The in-memory cache is per isolate; a deploy starts fresh isolates (2.6).

**Standards and plan sections.** Plan v4 2.1 (gate binds registry read-only by app restraint; no labels binding),
2.2 items 1-5 (this card), 2.6 (generation lock and `closed` flag, restore order), 2.8 (nothing on the c-box serves
friends), section 4 T1, T2, T13; section 5 C1a row. Rules: public-repo-no-identifiers (no ids; placeholders only),
never-commit-secrets, no-secret-location-disclosure (error text), app-exposure-doors (nothing exposed),
cross-model-review-security-architecture (this review and the build review), size-gates (~150 lines, stop past 200),
native-first (Web Crypto, node:test; zero dependencies). Studio stack: JavaScript ES modules on Workers, as the
spike; no TypeScript build step, which keeps the Worker deployable by wrangler without a toolchain (Lean).

**Threats that matter here.**
- T2 forgery: an outsider guesses tokens past the hash lookup -> 128 bits makes it infeasible; malformed tokens are
  refused before any read (no registry amplification from garbage).
- T1 forwarded link / revoked replay: a holder of a revoked link or cookie keeps playing past the cache window ->
  absolute 30 s bound from read; test.
- Cross-app cookie: a cookie minted for app A used against app B (crafted cookie name) -> app equality check; test.
- T13 restore resurrects revoked links -> generation lock and `closed`; tests.
- Registry outage or corrupted row turns into an open gate -> every error and unexpected shape is a refusal; tests.
- Error-page disclosure -> fixed text; deny-word test.
- Timing: the lookup is by hash in a database, so comparing secrets in code does not arise.
- Not reachable here (later cards): query-string stripping and headers on served files (C1b), stats (C1b), minting
  and revocation writes (C4), dispatch/quota behaviour (C3b).

**Size.** About 150 lines of code (gate-auth ~110, token ~15, D1 adapter ~25) plus tests.

## Epic outcome and dependents

Moves O4 (revoke lands within about a minute; here within 30 s of the read) and O5 (one open keeps the friend in until
expiry, two apps independent). C1b depends on it (serving calls `authorize`), C4 depends on the token/hash contract.

## Ben moments

Ben-free: yes -- local code and fixture tests only; no account, credential, exposure or product choice.

## Deviations from the plan

1. Cookie `Max-Age` is written as 34560000 (400 days), the plan's "browser cap".
2. Token hash input is the 22-character token string (ASCII), not its decoded bytes; the dashboard (C4) must use the
   exported `hashToken` so the contract is one function.
3. Per-app pause and pause-all are both in C1a (the plan names "pause" and the dashboard's "pause all"); stored as
   `apps.paused` and `state.paused_all`. An app with no `apps` row is refused.
4. A request carrying more than one `s_<app>` cookie is refused (ambiguous credential), rather than picking one.
5. Read replication off is a C2 configuration fact; C1a's adapter cannot enforce it and says so. Authoritative-read behaviour is pending live proof (C3b/C7) and is not claimed from the D1-shaped fake.
