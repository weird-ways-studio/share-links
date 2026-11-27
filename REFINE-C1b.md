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
`^[0-9A-Za-z][0-9A-Za-z._-]{0,39}$` (r1 finding 1: starts with a letter or digit, so `.` and `..` are impossible);
file paths in a manifest are relative, with no empty, `.` or `..` segment and no leading `/`. A **rollback** (C6 and
the dashboard) writes a pointer with the good version as `current` and `previous` set to `null` or another good
version, never the bad one (r1 finding 2).

1. **Entry and pointer.** `GET /a/<app>/` (cookie-authorized) reads the pointer once and answers 302 to
   `/a/<app>/v/<version>/` for `current` if its manifest is readable and well formed, else `previous` if that one is,
   else the incomplete-release page. Evidence: tests for current, unreadable current -> previous, neither -> page,
   malformed pointer -> page.
2. **Immutable versioned paths.** `/a/<app>/v/<version>/<path>` serves only files the version's manifest lists
   (`<path>` empty or ending in `/` means `index.html`); it never reads the pointer to choose bytes, so every asset of a
   page load comes from the version the entry chose. A version that is neither `current` nor `previous` is not served:
   a page load (`Sec-Fetch-Dest: document`) is redirected to `/a/<app>/` (always current, O3); anything else gets the
   incomplete-release page. A version dropped from the pointer therefore stops serving once this gate location sees
   the new pointer; KV may serve the old pointer for a while (DOCS: eventually consistent), so the stop is bounded
   by KV propagation, not instant -- the faster, bounded stop for a bad release is pausing the app (C1a: refused
   within 30 s of the pause). A stale pointer read can also refuse an asset of a just-published version; that shows
   the incomplete page, and a reload may recover once the new pointer is visible there. Evidence: tests for pointer change during a page load and for stale pointer reads with the KV
   fake (refusal, never a mix).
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
7. **Only GET and HEAD.** Any other method on any gate path answers 405 before authorization and records nothing.
   HEAD returns the GET headers with no body. **Query strings** (r1 finding 4): ignored for serving and for stats,
   with one exception owned by C1a: an entry request whose query has an `s` parameter is a link request (the first
   `s` value is the token; empty or malformed -> 403; other parameters alongside are ignored). So `/a/app/?x=1` is
   the entry (an open if item 8's rules hold), `/a/app/?s=<t>&x=1` is a link request, `/a/app/?s=` is refused, and a
   query on an asset path changes nothing. Evidence, one test each: no query; `?` (empty query); `?x=1`; `?x=1&x=2`;
   `?s=<t>&x=1`; `?x=1&s=<t>`; `?s=`; `?s=&s=<t>` (first empty -> 403); `?s=<t>&s=junk` (first valid -> link);
   a query on an asset path.
8. **Gate-only stats** (section 1 definitions; M6 i-iii). An *open* is exactly the plan's definition: an authorized
   cookie request for `/a/<app>/` (not a link request) with `Sec-Fetch-Dest: document`, from a user agent not on the
   preview list. **Plan conflict, reported to Ben, not resolved here** (r1-r3 finding 3): M6(iii) says every request
   a release makes records nothing, but a release can navigate its own tab (or a same-origin popup) to `/a/<app>/`;
   the browser sends the cookie and `Sec-Fetch-Dest: document`, so under the approved definition that counts as an
   open. **Held** (Codex r4, four-round stop): no open is counted until Ben decides. The gate takes the rule from
   deploy configuration `OPEN_RULE` = `plan` (the literal definition) or `fetch-site` (the recommendation below);
   unset or anything else means opens are not counted at all (previews, gaps and every other part run). Both rules
   are tested; C1b ships neither as a default. The coordinator files a routine Ben item with the recommendation: add "and `Sec-Fetch-Site` is `none` or
   `cross-site`" (the browser marks a page's own navigation `same-origin`; the page cannot change it), with what it
   would exclude (any same-origin or same-site navigation to the entry, including one started by the user from
   inside a release, and browsers without fetch metadata) and the gap it would leave (a bounce through an outside
   site). The hostile fixture runs with each rule and reports the same-origin navigation's effect under each. A *preview* = an authorized
   request for the entry or the link (`?s=`) from a preview-list user agent (iMessage/Apple, WhatsApp, Slack,
   Facebook, Telegram, Discord, X/Twitter fetchers; ordinary Safari, Chrome and in-app browser user agents are not
   previews), counted separately and never as an open; the preview hook runs only after C1a authorizes. Stored per
   (link row id, UTC day): opens, previews, last seen (time of latest open); a failed count write records a gap for
   that UTC day; a failed gap write is lost (the dashboard says so, C5). Nothing else is stored: no user agent, IP,
   path, query, label or token. Stats writes never delay or block serving (run after the response via `waitUntil`)
   and their failure never changes the response. Assets, redirects to versions, refusals and every request a release
   can make record nothing, except the navigation-to-the-entry gap above: other methods, unknown paths, asset
   requests with or without a query. Counting is one predicate: (authorized) AND (path is the entry) AND (not a link
   request) AND (`Sec-Fetch-Dest: document`) AND (not a preview UA); the query takes part only through "not a link
   request". The fetch-metadata clause is `Sec-Fetch-Site` in {`none`, `cross-site`} under `fetch-site` and
   absent under `plan`. The
   UTC day and time are taken when the request arrives; the D1 write is one atomic upsert (`opens = opens + 1`,
   `last_seen = MAX(...)`), so concurrent opens are not lost and a late-finishing older write cannot lower
   `last_seen`. Evidence: tests for each definition (incl. under each rule, and none counted with `OPEN_RULE` unset; Safari
   UA not a preview, open counted for an unrelated query), UTC day boundary, concurrent and reversed-completion writes, gap on failure, gap failure
   swallowed, schema columns exactly the allowed set, and the D1 adapter's SQL.
9. **Eventually-consistent KV fake** (M3 F): per-key visibility delays (keys become visible in any order), stale
   reads of overwritten keys, and cached misses (a miss is remembered for 60 s even after the key is written).
   Evidence: a randomized test publishes several releases blob -> manifest -> pointer under random delays while
   simulated page loads run; every page load's served files all equal the bytes of the one version its entry chose,
   or are the incomplete page -- never a mix.
10. **Hostile-release fixture** (plan 2.3.4; M6 iii F part). A release served through the real gate Worker entry
    (the production composition of C1a + C1b, wrapped by a Node HTTP harness on 127.0.0.1 only) in Playwright
    Chromium and WebKit, with a real link cookie set through the link flow, tries: script, style, image, font, audio, video,
    iframe, object, `fetch`, XHR, `EventSource`, WebSocket, `sendBeacon`, image beacon, a form post, a dedicated
    worker, a service worker, `<link rel=dns-prefetch|preconnect|prefetch>` (static and inserted), `RTCPeerConnection`
    with a STUN server, `window.open`, reading the link cookie, a same-origin navigation to the entry (reported per
    open rule), and finally top navigation to a stand-in studio address. Logging receivers: the outside HTTP+WebSocket
    server with a TCP connection log, the stand-in server, a UDP STUN logger, and **a logging DNS resolver** (r1
    finding 5): a small `getaddrinfo` shim loaded into both browsers (`LD_PRELOAD`; Chromium's built-in DNS client
    is switched off so lookups go through it) that records every name looked up, answers `*.leak.test` with
    127.0.0.1 and refuses every other name it sees. Every outside address in
    the release is a unique `*.leak.test` name per channel, so a logged lookup names its channel. Liveness (r1 note
    9): each receiver is exercised directly before the run; the release reports "probe ran" back to its own origin
    (the gate harness logs it); the gate log shows the cookie was sent and authorized; `document.cookie` is checked
    to lack it. **Positive controls per browser** (r2 finding 5): in each engine, before the hostile page, the
    browser itself (a) navigates to a fresh `ctl-nav-*.leak.test` name served by the outside server, and (b) loads a
    control page from the outside server, with no CSP, carrying `dns-prefetch`, `preconnect` and a STUN
    `RTCPeerConnection` for fresh control names. **Required**: in each engine the navigation control's fresh name
    must appear in the shim's log and its request at the outside server, or the fixture fails for that engine (a
    shim that loads but sees no browser lookup proves nothing). The other controls are per channel: a channel whose
    control does not fire in an engine is reported "unproven in <engine>" for the hostile run -- silence there is
    not evidence of blocking. Paths the shim cannot see (a resolver inside the browser that bypasses `getaddrinfo`, e.g. Chromium's
    built-in client or DNS over HTTPS when on) are named in the report as unobserved. The fixture's own addresses are
    all `*.leak.test` names resolved to loopback, plus loopback ports: that is the fixture's configured scope. The
    shim refuses other names it sees, which limits only lookups through `getaddrinfo`; it proves nothing about
    direct-IP traffic or resolver paths that bypass it. Assertions, in each
    engine: no HTTP request, WebSocket or form body reaches the outside server; the
    stand-in receives only the final top-level navigation (and the popup, if the engine opens one) -- nothing else;
    the cookie is unreadable; the service worker registration fails. The stats fake's open count from the
    same-origin navigation is reported for each open rule; with `fetch-site` it must be zero. Reported per engine and not failed, because they are the plan's named residuals
    (navigation; WebRTC/STUN and speculative DNS/connections in browsers that ignore the blocking headers): STUN
    packets, DNS lookups of `*.leak.test` names, TCP connects without a request, the navigation and popup. The report
    is written to `test/hostile/REPORT.md`. The fixture runs in `npm test` and **fails** if Playwright, either engine
    or the shim cannot run (r1 finding 6). `SKIP_BROWSER=1` is a development-only skip that prints "hostile fixture
    UNPROVEN". **C1b's Outcome is not met and the card does not close without a passing Chromium run and a passing
    WebKit run with their committed report**, whatever a surrounding command's exit status says (r2 finding 6).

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

**Integration** (r1 note 8). A new outer entry (`src/gate.mjs`) wraps C1a's `handle`: method check, the
`Service-Worker` refusal, the full header set and HEAD body removal are applied there, so they cover C1a's early
returns (link redirect, refusals, 404) too; `index.mjs` passes the Worker's `ctx` so stats run under `waitUntil`.
Tests drive this production composition, not only the serve callback.

**Size.** ~150 lines of gate code (serve ~95, outer entry ~30, stats adapter ~20, wiring ~5), a 3-line hook in C1a
for preview counting at the link, plus tests, fixtures and the ~25-line test-only DNS shim.

## Epic outcome and dependents

Moves O3 (always current, no mixed release), O6 (stats per link at the gate), O8 (studio-safe containment) and
tension a. C2 (repo/pipeline) and C6 (publisher, writes the KV contract above) depend on it; C5 reads the stats schema.

## Ben moments

One routine item; it holds only open counting (item 8), not the rest of the card: the plan conflict between the section 1 open definition and M6(iii) (item
8), with the recommendation and what it excludes. Kind: measure definition in his approved plan (rules.10.3: changes
only by his decision). The builder cannot write the Brain in this run, so the coordinator files it (pending until
then). Until his answer, the card builds and tests everything else and leaves open counting switched off;
the card stays open on that item (instruction.park-and-continue step 3). Otherwise Ben-free: local code, fixtures and local browsers
only. The release residual itself is Ben's call N1 (filed, 16c8e2f5); this card only measures it.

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
6. None for the open definition: the approved text is built as written; the M6(iii) conflict is reported (item 8).
7. The DNS receiver is a resolver shim inside the browser process rather than a separate DNS server: unprivileged
   network namespaces are blocked on this machine (`unshare -rn` refused). Chromium runs with its built-in DNS
   client off so lookups reach the shim. That is a measurement condition, not the shipped browser's: whether real
   Chrome's own client behaves the same is unproven here, and the report says so; the per-browser positive controls
   show what this setup does observe.

## Review status

Codex rounds: r1 6 fix-now; r2 4; r3 2; r4 1 (REVIEW-codex-C1b-r1..r4.md). Four rounds reached, so the review stops
(instruction.review-rounds-until-aligned). Open: r4 finding 1 -- the open definition vs M6(iii) is Ben's decision
(rules.10.3); handled by holding open counting (item 8, `OPEN_RULE` unset) and the Ben item above. Everything else
r4 confirmed resolved. Build proceeds on the unaffected parts only.

## Build notes (2026-11-26, branch c1b)

- **Size**: ~165 lines of gate code without comments or blanks (serve 73, outer entry 43, stats 36, wiring and C1a
  hook ~13); 215 with comments. Under the 200-line gate.
- **Digest CPU, local only** (`npm run bench`, Node 22 Web Crypto on the c-box's Ryzen 5 2500U; NOT Workers
  evidence): 1.4 MB 2.2 ms; 64 KB 0.2 ms; 25 MiB 34 ms CPU (63 ms wall). Workers Free allows about 10 ms of CPU per
  request (FROM MEMORY; C3b measures): Beat-em's largest file looks likely to fit; the app contract's 25 MiB file cap
  (2.10) very likely does not, so C3b should also measure a large file and the cap may need lowering (note for C3b
  and C6; not changed here).
- **Hostile fixture result** (`test/hostile/REPORT.md`, Chromium 145 and WebKit 26 as shipped with Playwright 1.58):
  nothing reached the outside server in either engine (fetch, XHR, EventSource, WebSocket, beacon, image beacon,
  ping, form post, workers, fonts, media, frames, object, embed, prefetch, stylesheet, script, icon, manifest,
  base href); the cookie was unreadable; service-worker registration failed with no fetch reaching the gate. Got
  through, all named residuals: WebRTC STUN packets in both (neither engine honours CSP `webrtc 'block'`); in WebKit
  DNS lookups for `dns-prefetch` and `preconnect` names and TLS connections without a request (SNI carries the name)
  -- WebKit ignores `X-DNS-Prefetch-Control: off`; navigation and popup to the stand-in in both. Unproven: Chromium
  `dns-prefetch` and `preconnect` (its positive controls did not fire headless); WebKit `dns-prefetch` blocking is
  not claimed either way beyond what the hostile run itself showed (lookups happened). The release-made navigation to the
  entry is `same-origin` in both engines: counted under rule `plan`, not under `fetch-site`.
- **Build r1 answers** (REVIEW-codex-C1b-build-r1.md): pointer fields must be strings; a read error on one manifest
  is "unreadable" so the entry still tries `previous`; stats take the arrival instant from the outer boundary
  (before authorization); the type table is a `Map`; the fixture runs the production composition once per candidate
  open rule and asserts the real counter's writes (plan 2, fetch-site 1, in both engines); the outside server logs
  every TCP accept; each positive control proves its own receiver (DNS lookup, TLS connection, STUN packet). New
  probe (r1 refinement gap 7): **WebKit lets a page's `fetch()` send a spoofed `User-Agent`** (Chromium does not), so
  a release could have recorded previews. Fix: a request marked `same-origin` or `same-site` is never a preview
  (preview fetchers send no fetch metadata); the fixture now shows 0 previews from the spoof in both engines.
  This narrows "preview" to what the plan means by a preview fetch; recorded here as a builder how-choice, not a
  Ben item, because it changes no approved text. Assumption, unproven here: genuine preview fetchers send no
  `Sec-Fetch-Site` or `cross-site` (they are servers, not the page); C7/C8 check it with real iMessage/WhatsApp
  previews before relying on preview counts.
- **Deviations found while building**: Permissions-Policy also denies `clipboard-read`; the fixture adds `<a ping>`,
  `<embed>`, `<base href>`, icon and manifest links to the plan's list. No other departure from the outcome above.
- **Build review**: Codex build r1 6 fix-now + 1 refinement gap; r2 1 fix-now; r3 0 fix-now, "Ready to merge: yes"
  (REVIEW-codex-C1b-build-r1..r3.md). Next: an agent other than the builder runs /verify; the card stays open on the
  held open-counting decision.
