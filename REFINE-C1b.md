# C1b refinement -- gate serving

Card C1b, Brain task d3d6df3f (kind: build), epic ac2d3da0 (studio share links). Launched under the plan v4
(a3de040) approval recorded on the epic; depends on C1a (done on share-links main @037a7a8). Refined 2026-11-26
against studio-os@8fa1299 (plan folder) and share-links@037a7a8.

## Problem

An authorized friend request reaches C1a's `serve` callback and gets a fixed 404: the gate cannot serve a release.
Nothing yet resolves the release pointer, pins a page load to one version, checks manifests and digests, sets the
containment headers, refuses service workers, or counts opens (plan 2.3.1-2.3.4, section 1 definitions, M3, M6, M10).
Still true at share-links@037a7a8.

## Outcome (with the evidence that will show it)

Releases KV layout (contract shared with the publisher, C6):
`blob/<sha256 hex>` = file bytes; `app/<app>/v/<version>` = JSON
`{"version":"<v>","created":<unix ms>,"files":{"<path>":{"sha256":"<64 hex>","size":<bytes>}}}`;
`app/<app>/pointer` = JSON `{"current":"<v>","previous":"<v>"|null,"seq":<int>}`. Versions match
`^[0-9A-Za-z._-]{1,40}$`.

1. **Entry and pointer.** `GET /a/<app>/` (cookie-authorized) reads the pointer once and answers 302 to
   `/a/<app>/v/<version>/` for `current` if its manifest is readable and well formed, else `previous` if that one is,
   else the incomplete-release page. Evidence: tests for current, unreadable current -> previous, neither -> page,
   malformed pointer -> page.
2. **Immutable versioned paths.** `/a/<app>/v/<version>/<path>` serves only files the version's manifest lists
   (`<path>` empty or ending in `/` means `index.html`); it never reads the pointer to choose bytes, so every asset of a
   page load comes from the version the entry chose. A version that is neither `current` nor `previous` is not served:
   a page load (`Sec-Fetch-Dest: document`) is redirected to `/a/<app>/` (always current, O3); anything else gets the
   incomplete-release page. A version Ben has moved past (a rollback of a bad release) therefore stops serving at
   once. Evidence: tests.
3. **Mandatory serving-time manifest and digest checks, no fallback.** Every served file's bytes are hashed (SHA-256)
   at serving and must equal the manifest digest and size; a missing manifest or blob, a malformed manifest, or any
   mismatch answers the incomplete-release page. There is no code path that serves bytes without the check and no
   switch to turn it off. (The only fallback is plan 2.3.2's choice of `previous` at the entry when `current`'s
   manifest is unreadable; no asset is ever served from a different version than its path names.) Evidence: tests for
   a corrupt blob, a short blob, a missing blob, a missing manifest, a manifest with a bad digest field. **CPU**:
   a local measurement of Web Crypto SHA-256 in Node 22 for 1.4 MB (Beat-em's largest file) and 25 MiB, reported in
   the build notes; it is not Workers Free evidence (C3b measures that; if it does not fit, C7/C8 block per plan 7).
4. **Incomplete-release page.** 503, plain text, fixed body ("This app is being updated. Please try again in a
   minute."), `Retry-After: 30`, the full header set (item 5), names no credential or store. Evidence: exact-body test.
5. **Headers on every gate response** (served files, redirects, refusals, 404/405, the incomplete page), set by the
   gate and never taken from release content:
   `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:;
   media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'none'; frame-src
   'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'`;
   `Cache-Control: no-store`; `X-Robots-Tag: noindex`; `Referrer-Policy: no-referrer`; `X-Content-Type-Options:
   nosniff`; `X-DNS-Prefetch-Control: off`; `Cross-Origin-Opener-Policy: same-origin`; `Cross-Origin-Resource-Policy:
   same-origin`; `X-Frame-Options: DENY`; `Permissions-Policy` denying camera, microphone, geolocation, display
   capture, payment, USB, serial, HID, Bluetooth, MIDI, motion sensors, XR, wake lock, idle detection,
   publickey/identity/OTP credentials, browsing topics and attribution reporting, allowing only `fullscreen` and
   `autoplay` for self. `Content-Type` comes from a fixed extension table (unknown -> `application/octet-stream`).
   Evidence: a test walks every response kind and asserts the exact set.
6. **Service workers refused.** CSP `worker-src 'none'`, plus any request carrying `Service-Worker: script` is
   refused (403) before serving; `Service-Worker-Allowed` is never sent. Evidence: unit test; browser fixture shows
   `navigator.serviceWorker.register` fails in both engines.
7. **Only GET and HEAD.** Any other method on any gate path answers 405 before authorization and records nothing;
   query strings are ignored for serving and stats (only `?s=` on the entry means anything, C1a). HEAD returns the
   GET headers with no body. Evidence: tests.
8. **Gate-only stats** (section 1 definitions; M6 i-ii). An *open* = an authorized cookie request for `/a/<app>/`
   (no `?s=`) with `Sec-Fetch-Dest: document` from a user agent not on the preview list. A *preview* = an authorized
   request for the entry or the link (`?s=`) from a preview-list user agent (iMessage/Apple, WhatsApp, Slack,
   Facebook, Telegram, Discord, X/Twitter fetchers), counted separately and never as an open. Stored per
   (link row id, UTC day): opens, previews, last seen (time of latest open); a failed count write records a gap for
   that UTC day; a failed gap write is lost (the dashboard says so, C5). Nothing else is stored: no user agent, IP,
   path, query, label or token. Stats writes never delay or block serving (run after the response via `waitUntil`)
   and their failure never changes the response. Assets, redirects to versions, refusals and every request a release
   can make (other methods, query strings, unknown paths) record nothing. Evidence: tests for each definition, UTC
   day boundary, gap on failure, gap failure swallowed, schema columns exactly the allowed set.
9. **Eventually-consistent KV fake** (M3 F): per-key visibility delays (keys become visible in any order), stale
   reads of overwritten keys, and cached misses (a miss is remembered for 60 s even after the key is written).
   Evidence: a randomized test publishes several releases blob -> manifest -> pointer under random delays while
   simulated page loads run; every page load's served files all equal the bytes of the one version its entry chose,
   or are the incomplete page -- never a mix.
10. **Hostile-release fixture** (plan 2.3.4; M6 iii F part). A release served through the real gate handler (Node
    HTTP wrapper, local only) in Playwright Chromium and WebKit tries: script, style, image, font, audio, video,
    iframe, object, `fetch`, XHR, `EventSource`, WebSocket, `sendBeacon`, image beacon, a form post, a dedicated
    worker, a service worker, `<link rel=dns-prefetch|preconnect|prefetch>` (static and inserted), `RTCPeerConnection`
    with a STUN server, `window.open`, reading the link cookie, and finally top navigation to a stand-in studio
    address. Logging servers (outside HTTP+WebSocket with a TCP connection log, the stand-in, a UDP STUN logger)
    record what arrives. Assertion: no HTTP request, WebSocket or form body reaches the outside server and the cookie
    is unreadable, in either engine. Reported per engine, not failed: STUN packets, TCP connects from preconnect, and
    the navigation/popup to the stand-in -- the plan's named residuals (navigation; WebRTC/STUN and speculative
    connections in browsers that ignore the blocking headers). DNS lookups are not instrumented locally (stated in
    the report, not claimed blocked). Runs in `npm test` when Playwright is available (`PLAYWRIGHT_CORE`), otherwise
    skips and says so.

## Fit

**How it runs.** Nothing runs live. Later the gate Worker (C2 deploy, C3b inert first) calls C1a's `handle` with
C1b's `serve`; KV binding `RELEASES`, D1 binding `STATS`. Live KV consistency, Workers CPU for the digest check and
real header behaviour on an iPhone are proven by C3b/C7, not here. Rollback lever: none (local).

**Standards and plan sections.** Plan v4 2.3.1-2.3.4, 2.8 (nothing on the c-box serves friends: the Node wrapper is a
test harness bound to 127.0.0.1 only), 2.10 (app contract), section 1 definitions and M3, M6, M10; section 4 T3, T6,
T7, T8, T10; section 5 C1b row; section 7 (digest check kept, no fallback). Rules: public-repo-no-identifiers (no
hostnames or ids; the stand-in studio address is a local port), never-commit-secrets, no-secret-location-disclosure,
app-exposure-doors (nothing exposed; harness on loopback), cross-model-review-security-architecture, size-gates
(~150 lines; explain past 200), native-first (Web Crypto, node:test, node:http; Playwright is the studio's existing
browser tool and is not added as a dependency). Project directives: share-links has no directives page yet (not an
active registered project); none relied on.

**Threats that matter here.**
- T8 mixed/partial release: a friend gets half of v2 with half of v3, or a truncated file -> pinned version paths,
  manifest + digest at serving; the KV fake test.
- T7/T6 hostile release exfiltrates or reaches the studio -> CSP for every resource type, gate-set headers, SW refused;
  residuals measured, not denied.
- Rolled-back bad release keeps serving from its old version path -> only `current`/`previous` served.
- Release controls its own headers or content type (e.g. HTML served as script) -> gate-set headers, extension table,
  nosniff.
- T3 stats leak or the app reports home -> stats store only the allowed columns; no endpoint accepts writes; methods
  other than GET/HEAD refused.
- T10 caching -> no-store on every response.
- Stats outage turns into a serving outage -> counts after the response, failures swallowed.
- Path tricks (`..`, encoded slashes) reach a key outside the manifest -> lookup is an exact manifest-key match
  after one decode; KV keys are built only from validated app, version and a manifest digest.
- Not reachable here: authorization (C1a), publishing and eligibility (C6), live headers on Safari (C7/C8).

**Size.** ~150 lines of gate code (serve ~110, stats adapter ~20, wiring ~10), a 2-line hook in C1a for preview
counting at the link, plus tests and fixtures.

## Epic outcome and dependents

Moves O3 (always current, no mixed release), O6 (stats per link at the gate), O8 (studio-safe containment) and
tension a. C2 (repo/pipeline) and C6 (publisher, writes the KV contract above) depend on it; C5 reads the stats schema.

## Ben moments

Ben-free: yes -- local code, fixtures and local browsers only; no account, credential, exposure or product choice. The
residual itself is Ben's call N1 (already filed, 16c8e2f5); this card only measures it.

## Deviations from the plan

1. Only `current` and `previous` versions are served (plan 2.3.2 does not say); older version paths redirect a page
   load to the entry and refuse assets. Reason: a rolled-back hostile release must stop serving.
2. A preview is counted at the link request (`?s=`) as well as the entry, because preview fetchers fetch the link
   without a cookie; this needs a small optional `onLink` hook in C1a's `handle`.
3. Headers beyond the plan's list: `X-Content-Type-Options`, COOP, CORP, `X-Frame-Options`; the incomplete-release
   page carries `Retry-After`.
4. `/a/<app>/version` (M1's checker read) is built here: a cookie-authorized GET answering the pointer's `current`
   version id as plain text, nothing else (any valid link for that app works, so the checker uses a canary link).
   Not counted. Evidence: test.
5. HTTP Range requests are not supported (whole files only); the app contract (2.10) loads media via `fetch`/Web
   Audio or plain `<audio src>` that tolerates 200. Open item for C7's Beat-em adoption check.
6. DNS prefetch is not observed locally (no instrumented resolver); the fixture reports it "not instrumented".
