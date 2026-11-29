# C6 refinement -- the release publisher and the "hello" app (v1, for Codex review; not built)

Card C6, Brain task 6753bda2 (kind: build), epic ac2d3da0 (studio share links). Launched by Ben's plan approvals (L2
for plan v5, then the C3b split ef7136fb); plan order C3b-1, C3b-2, C4, C5, **C6**, C7, C8. Refined early, on
2026-11-28, at the coordinator's direction (Ben asked to move share links forward without him). The build starts only
when its dependencies are done (C1b d3d6df3f; C3b-1 1cfdf029 and C3b-2 44f6ce5f) and the Start step (playbook.sprint
step 1) re-checks this refinement against everything that changed, especially the C3b results marked **pending**
below.

Refined against: share-links `main` @06afbd9; studio-os `main` @7bb5402; plan
`docs/specifications/beat-em-share/PLAN-ac2d3da0-v5.md` on studio-os branch `spec/share-links-plan-v5` @159919e
(sections 2.3, 2.7, 2.10, 5, 6, 7); beat-em `dist/` as built today (46 files, 2.0 MB, largest 397 KB).

Fact labels as in the plan: **DOCS** (provider documentation; live behaviour still proven by the named card),
**VERIFIED** (checked this session on the c-box, read only), **FROM MEMORY** (not checked; the named step checks it
before anything depends on it).

## Problem

Nothing can put an app release into the releases store the gate reads (share-links `src/serve.mjs`, KV contract in
`REFINE-C1b.md`). The gate serves only what a publisher wrote -- blobs, a manifest, a pointer -- and today only the
test fake `test/fake-kv.mjs publish()` writes them. There is also no app to prove the service with, no eligibility
check that tells an app will work under `/a/<app>/v/<version>/`, no trusted publisher record for the checker's digest
comparison (`scripts/check/cloudflare.mjs compareDigests` reports `not-run: no publisher record or served-release
reader yet (C6/C7)`), and no live source of the served manifest (dated note 2026-11-28 on this card: the discovery key
cannot read KV). Still true at share-links@06afbd9.

## Outcome (what will be true, and the evidence)

All evidence is fixture evidence (class F) on the c-box: fakes for KV and the Cloudflare API. **C6 makes no live call
and publishes nothing live**; the first live publish of "hello" is C7 (plan 5), with the release key the owner
approved (K2 7f6cab59). Code goes in share-links: `scripts/publish.mjs` (command line), `scripts/publish/` (modules),
`apps/hello/` (the test app), `test/publish*.test.mjs`.

1. **Freeze from a tag, never the working tree.** `publish <app> <version>` builds nothing. It takes the app's
   configured source repository and output directory (the app's own build has already run), and requires a git tag
   `share/<app>/<version>` in that repository pointing at a commit whose tree contains the output directory; it
   copies exactly that tree's files (`git archive` of the tag, not the checkout) into the frozen store
   `<state>/frozen/<app>/<version>/` on the c-box, refusing if the frozen copy already exists with different bytes.
   Evidence: tests -- a dirty working tree does not change what is published; a moved tag or a reused version with
   different bytes is refused.
2. **Eligibility check (plan 2.10), run on the frozen files before any write.** Refuses unless: `index.html` exists;
   every path is a valid manifest path (no empty, `.` or `..` segment, no leading `/`, no backslash, no control or
   percent character, at most 200 bytes), no symlink or special file; at most 500 files; each file at most the
   **size cap** (below); file extensions only from the gate's content-type table (`src/serve.mjs TYPES`); and text
   files (`.html .js .mjs .css .json .svg .txt`) contain none of: an absolute or protocol-relative URL
   (`http:`, `https:`, `ws:`, `wss:`, `//host`) other than the fixed XML-namespace identifiers
   (`http://www.w3.org/2000/svg`, `http://www.w3.org/1999/xlink`, `http://www.w3.org/1999/xhtml`,
   `http://www.w3.org/XML/1998/namespace`), `navigator.serviceWorker`, `importScripts`, `WebSocket`,
   `EventSource`, `RTCPeerConnection`, `sendBeacon`, a `<form`, `<base`, `<link rel="manifest"`, or
   `<meta http-equiv`. VERIFIED today: beat-em's built `dist/` contains only the SVG namespace string, 31 times; a
   naive "no absolute URL" rule would refuse it. **What this check is and is not:** it is a usefulness check (will
   the app work behind the gate) and a tripwire, **not** a security control; the gate's CSP and headers are the
   containment (plan 2.3.4), and the check is not counted toward any measure (instruction.control-must-refuse-unsafe-case).
   Evidence: it refuses the hostile fixture release `test/hostile/release/` (a real refusal, naming each reason) and
   one planted case per rule; it passes `apps/hello/` and a copy of beat-em's `dist/` structure (generated fixture
   with the namespace strings and a 397 KB file; no beat-em bytes committed).
   **Size cap: pending on C3b-2 (digest CPU on Free).** The cap is `min(KV value limit, the largest size C3b-2
   measured within the Free CPU limit with margin)`. KV value limit 25 MiB is FROM MEMORY (plan 2.10; C3b-2 or C6
   Start confirms from DOCS). C1b's local numbers (1.4 MB in 2.2 ms, 25 MiB in 34 ms in Node, not Workers) suggest
   25 MiB does not fit a 10 ms Free CPU budget (FROM MEMORY). Until C3b-2 reports, the constant is a refusal of
   anything over 1 MiB, tested; C6 Start sets the measured value. If C3b-2 finds digest CPU does not fit even beat-em's
   largest file, C6 still builds (fixture-only) but C7/C8 stay blocked by plan 7; never a publication-time or
   checker-only digest instead.
3. **Write order and read-back (plan 2.3.1).** Under the lock (item 5): (a) compute the manifest
   `{"version","created","files":{path:{sha256,size}}}` exactly as `REFINE-C1b.md` defines and the gate validates
   (`src/serve.mjs validManifest`); (b) for each distinct blob, read `blob/<sha256>`; write it only if absent or
   different; read back every blob and check SHA-256 and size; (c) refuse if `app/<app>/v/<version>` already exists
   with different content (versions are immutable), else write it and read it back byte-equal; (d) only then write
   the pointer `{"current":<version>,"previous":<the prior current>,"seq":<local seq + 1>}` and read it back. Any
   failed write or read-back stops before the pointer; a rerun is idempotent (blobs already present are skipped).
   **Read-back proves the store's central copy only** (KV REST reads, FROM MEMORY); edge visibility is M3, read by
   the checker through the gate in C7. Evidence: fake-KV tests with a failure injected at every step (no pointer is
   ever written after a failure); a rerun after a failure completes with no duplicate writes; the published state is
   served by the real `createServe` over the eventually-consistent fake with no mixed release (reusing C1b's
   randomized M3 test, now driven by the publisher instead of `fake-kv.mjs publish()`).
4. **Pointer discipline.** The publisher's local record (item 6) holds the authoritative `seq`; it reads the stored
   pointer first and refuses (and reports "another writer", an urgent finding for the coordinator) when the stored
   pointer's `seq` is greater than the local one or its `current` is not the local record's current. `previous` is
   always the prior `current`, which is complete (it passed read-back when it was published). **Rollback**
   `publish --rollback <app>`: writes `{"current":<previous>,"previous":null,"seq":+1}` -- the bad version is never
   `previous` (C1b r1 finding 2) -- after reading back the previous version's manifest and blobs. Evidence: tests for
   seq monotonic, a planted foreign pointer refused, rollback never names the bad version.
5. **One publisher per app.** An exclusive, non-blocking lock on `<state>/locks/<app>.lock` held for the whole run
   (the OS's `flock(1)` wrapping the process, or an equivalent advisory lock released when the process dies; the
   build chooses, native-first). A second publisher for the same app refuses at once. Evidence: a test with a held
   lock refuses and writes nothing.
6. **Trusted publisher record and retention (plan 2.3.3).** `<state>/record/<app>.json` =
   `{"app","seq","current":{version,files},"previous":{version,files}|null,"pending":<version>|null,"completed":<ms>}`,
   written atomically (write then rename): `pending` is set before the pointer write and cleared, with `current`
   moved, only after the pointer read-back. Its `{app, version, files}` for `current` is exactly the `record` shape
   `compareDigests` and `probe` already take. Retention: the frozen store keeps `current`, `previous` and the last
   three releases per app, oldest pruned only after a successful publish; **nothing is ever deleted from KV in C6**
   (blobs are content-addressed and may be shared by versions and apps; a later prune card would delete only blobs no
   retained manifest of any app references). `<state>` defaults to `~/.local/state/share-links/` (mode 0700); it is
   not in the nightly backup (no `.studio-backup.toml`), and each frozen release is rebuildable from its git tag,
   which `studio-backup-push` pushes. Evidence: tests for the record shape, the atomic write, pruning to three plus
   current and previous, and no KV delete call anywhere in the publisher (a test asserts the API wrapper has no
   DELETE method).
7. **Served-manifest live source, decided here (dated note 2026-11-28): a gate route, no new credential.** The gate
   gains `GET /a/<app>/manifest`, authorized exactly like the existing `/a/<app>/version` (C1a cookie or link; never
   an open; full header set), answering `{"version":<current>,"files":{...}}` from **one** pointer read and the same
   validated manifest the gate would serve, or the incomplete page. The checker (in C7, with the canary links the
   owner approved for it, K3 1b97cd85) derives `servedVersion` and `servedManifest` from that one answer and reads each
   file through `/a/<app>/v/<version>/<path>`, so the comparison is of what friends are actually served at that
   Cloudflare location. Rejected: (b) a narrower read-only KV key -- a new credential, Ben's call
   (instruction.credential-vault-tier), and it reads the central store, not what is served; (c) giving the checker
   the release key -- a new, unattended reader of a key that can write releases, and "when in doubt, it does not
   qualify" (instruction.compliant-different-path); (d) the publisher's record alone -- cannot see what is served.
   The route exposes to a link holder only digests of files that link holder can already fetch. **Publish window:**
   while the record has `pending` set, or within 10 minutes of `completed` and the served version equals the
   record's `previous`, the comparison reports `not-run (publish in progress)`, never a false urgent mismatch.
   Evidence (C6, fixtures): route tests (authorized, refused, incomplete, one pointer read, header set) and a
   `compareDigests` test fed from the route's answer over the KV fake: match = pass; an extra path in the served
   manifest, a changed blob, a foreign pointer = fail. **C6 does not wire the checker or hold canaries**; that is
   C7 (dated note to be added to C7 f4671293 at C6 close).
8. **Credential handling and identifiers.** The release key is read per run into memory from the caller's environment (the
   checker's `CF_DISCOVERY_TOKEN` pattern; the public code never names where it is stored), sent only as an `Authorization` header, never in argv, a child's environment, a
   file, a log line or an error; every message passes a redactor (key, account id, namespace id, 32-hex shapes) that is
   tested on the returned text. Account id and namespace id come from a c-box config file outside the repository
   (`<config>/publisher.env`, 0600); the public repo names neither the values nor where the key is stored
   (instruction.public-repo-no-identifiers, policy.no-secret-location-disclosure). Before C7 first uses a live namespace
   id, it is added to studio-os `hooks/public-repo-deny/share-links.txt` (a go-live merge, Ben's yes) -- C6 commits
   no identifier, so it needs no deny-list change. Evidence: redaction tests; `history-scan` and
   `public_repo_guard --all` PASS on the branch.
9. **The "hello" app.** `apps/hello/`: `index.html`, `app.js`, `style.css`, a small PNG -- shows its version (baked in
   at freeze, from the tag) and a tap counter kept in `localStorage`; relative paths only; passes item 2. Evidence: it
   passes eligibility; served by `createServe` over the fake after a publish, it loads with no request outside
   `/a/hello/v/<version>/` (Playwright, one engine, same harness as C1b).

## Fit

### How it really runs

- **Where:** the c-box, run by an agent (`node scripts/publish.mjs ...`), never by a timer in C6. Cloudflare KV REST
  API v4 (`GET/PUT /accounts/{a}/storage/kv/namespaces/{n}/values/{key}`, FROM MEMORY; endpoints proven live in C7's
  first publish, read-only shapes recheckable at Start from DOCS). C6 itself calls only fakes.
- **Live data shape:** the KV contract of `REFINE-C1b.md` (unchanged); the record shape of `compareDigests`.
- **Controls already in front of it:** the gate's mandatory digest and size check per file and manifest validation
  (C1b); the gate's CSP and header set (C1b, containment); the release key's scope (KV only -- **pending on C3b-1
  item 5**: the key already lists Worker scripts, a finding on C3b-1's card; if C3b-1 shows it can do more than KV,
  K2's residual changes and C7's live use waits on Ben; C6's fixture build is unaffected); the deploy boundary
  (any gate change, including item 7's route, goes live only through `benculbert`'s merge and run approval).
- **Quotas (FROM MEMORY, C6 Start confirms from DOCS):** Workers Free KV about 1,000 writes and 100,000 reads a day,
  1 GB stored, 25 MiB per value. A beat-em release is at most about 48 writes (46 blobs, manifest, pointer), fewer
  with blob dedupe; the publisher refuses to start when a release needs more writes than a configured daily budget
  (default 500) and never retries a failed write in a loop.
- **Rollback lever:** `publish --rollback <app>` (pointer to previous); the owner's dashboard "pause" (C4) for a bad
  release; after a namespace deletion, republish from the frozen store (`publish --republish <app>` writes current
  and previous again) -- the drill itself is **pending on C3b-2** (KV namespace deletion and redeploy, timed); if
  C3b-2 changes the recovery steps, C6 Start folds them in.

### Standards that govern it

instruction.cross-model-review-security-architecture and instruction.review-rounds-until-aligned (Codex before
Defined and before the merge ask); instruction.credential-vault-tier and K2 (reader: the c-box publisher); instruction.public-repo-no-identifiers and policy.no-secret-location-disclosure; instruction.never-commit-secrets;
instruction.control-must-refuse-unsafe-case (eligibility is not a control; refusals in tests are real refusals of
the publisher's own rules); instruction.size-gates; instruction.app-exposure-doors (D1: the gate is door 3; C6 adds
no hostname); instruction.try-native-before-custom (`git archive`, `flock`, Node `crypto`, `fetch`; no new
dependency); principle.lean and principle.composable-over-clever; plan v5 2.3.1-2.3.5, 2.7, 2.10, 7 ("serving-time
digest check is kept, with no fallback"); the KV contract in `REFINE-C1b.md`; share-links `CLAUDE.md` rules (commit
as weird-ways, push named refs only, agents never merge); the Release Checklist in share-links `CLAUDE.md`. No
project directive entry for share links governs the publisher (studio-os project; decisions D-96 d1779690, 70655dd6,
573c1758 and D-77 f788628f are plan-level and unchanged).

### What could go wrong that matters here

- **P1 release key leak from the publisher** (an agent's log, an error, argv, a crash dump) -> past per-call reads,
  header-only use, redaction tests -> harm: plan 2.3.5 (hostile pages under the gate until paused).
- **P2 a live identifier committed to the public repo** (account or namespace id in a test or config) -> past the
  out-of-repo config, `history-scan`, `public_repo_guard --all` -> harm: rule breach, account targeting.
- **P3 partial or mixed release** (failed upload, pointer before blobs) -> past write order, read-back, idempotent
  rerun, the gate's own checks -> harm: broken app (the gate shows the incomplete page, never wrong bytes).
- **P4 pointer regression or two writers** (two agents publish at once; an attacker with the key writes a pointer)
  -> past the lock, local seq, the foreign-pointer refusal, and the daily digest comparison (C7) -> harm: an old or
  hostile release served.
- **P5 retention deletes something served** -> past "no KV delete in C6" and frozen-store pruning only of releases
  that are neither current nor previous -> harm: the app stops; recovery by republish.
- **P6 an ineligible app published** (absolute URL, service worker) -> past the eligibility check (tripwire) -> harm:
  a broken app; any outside request is still blocked by CSP (plan 2.3.4); the residual is N1's, accepted.
- **P7 tampered source** (an uncommitted or later edit) -> past tag-only freezing and the frozen-copy byte check ->
  harm: unreviewed bytes reach friends.
- **P8 the served-manifest route leaks something** -> past authorization identical to `/version` and the fixed answer
  shape -> harm: none beyond digests a link holder can already compute.
- **P9 false alarm or false green in the digest comparison** (publish window, KV propagation) -> past the pending /
  10-minute rule -> harm: a needless urgent pause, or a missed swap (bounded: outside the window any mismatch fails).
- **P10 KV quota exhausted mid-publish** -> past the write budget and stop-before-pointer -> harm: delayed release only.
- Not reachable here: spending (Workers Free has no billing), minting, deploying, reading any studio service -- the
  release key cannot (plan 2.3.5), **pending on C3b-1 item 5** for "cannot deploy".

### Expected size

Code (tests, the hello app's files and docs excluded): publisher CLI and modules about 150 lines, eligibility about
35, the gate route about 10 -- **about 195 lines**, at the 200-line feature gate (plan 5 names C6 as a card sitting
there because it is one trust boundary reviewed whole). Tests about 300 lines; hello app about 60. Past 200 code
lines the build stops and is re-split (plan 5); the first thing to move out would be `--republish`, to C7.

## Measures (instruction.major-feature-refinement-measures; the publisher is a new component of the service)

The plan's measures this card feeds, read after C7 ships: **M1** (catalog version equals the publisher's last
completed release: the record's `current.version` is the comparison side; each release); **M3** (after a release
completes, a canary page load serves only the new version within 2 minutes, never mixed: the publisher's
`completed` time starts the clock; each release); **T6 detection** (plan 2.3.5: the daily comparison of the served
manifest, via item 7's route, with the record; any mismatch outside the publish window = urgent pause item; daily);
**M9** (Ben's steps to add an eligible app = one dashboard action: the eligibility check and publisher config are the
agent's part; each new app). C6's own observable: every publish run ends with PASS (pointer read back, record
completed) or a named refusal, and never with a pointer written after a failed step (fixture, every run of the test
suite).

Fit by the how blocks (SESSION-1-MODEL.md v4): **role** release publisher (bias: ship), checked by the gate (bias:
keep out); **performer** a c-box agent as `weird-ways`; **tool** `scripts/publish.mjs`, `git archive`, `flock`;
**resource** the release key (K2), the releases KV namespace, the frozen store and record on the c-box, app
source tags; **work** freeze, check, upload, read back, switch the pointer, record, prune frozen copies; rollback;
republish; **authority** releases by the release key under K2 only; no link, deploy or dashboard authority; the
publisher takes no instruction from app content.

## Captures

Open captures linked to this epic: b19a0ce0 (clean steady-state release: merge in the GitHub app, deploy prompt only
when the service changes) -- left, with reason: it changes the main lock and deploy workflow, not the publisher; a
release through C6 needs no merge or deploy at all (plan 6.2 "Afterwards: releases need nothing"), so C6 neither needs
nor changes it.

## Ben moments

Ben-free for the build: yes, with one standard exchange. Reasons: K2 (7f6cab59) already answered where the release
key lives; the served-manifest source is decided inside existing authority (item 7, no new credential); C6 makes no
live call; the eligibility rules, the size-cap mechanism and the record format are how-choices (instruction.do-it-yourself).
- **Merge ask** (authority, R1 0684baff: only `benculbert` can merge share-links `main`): one PR, after Codex aligns on
  the build and an independent /verify; Safari as `benculbert`, the standard merge (and reject-the-run) step of
  `docs/GITHUB-SETTINGS.md` until b19a0ce0 changes it. The gate route (item 7) goes live only in C7's real deploy,
  which C7's sitting 3 already holds; C6 adds no sitting.
- **Conditional, filed by the coordinator if it happens, not planned:** C3b-1 finds the release key reaches beyond
  KV (K2's residual changes; replacement key is Ben's call), or C3b-2 finds digest CPU does not fit (plan 7 owner
  decision). Both are C3b's items, not C6's; C6's fixture build continues.

## Pending on C3b (C6 Start re-checks each)

1. **pending on C3b-2 digest CPU** -> the eligibility size cap (item 2).
2. **pending on C3b-2 KV namespace deletion drill** -> the `--republish` recovery steps and timing (Fit, rollback lever).
3. **pending on C3b-1 item 5 release-key scope** -> P1/"not reachable" claims and whether C7 may use the key live; not
   the C6 code.
4. **pending on C3b-2 or C6 Start (DOCS)** -> KV value limit and Free quotas (Fit, quotas); not in C3b-2's outcome
   list, so C6 Start checks the provider documentation and C7's first publish proves them live.
5. **pending on C3b-1/C3b-2 live API shapes** -> the KV REST endpoints the publisher wraps (FROM MEMORY; C7's first
   publish is their live proof; C3b-1's release-key scope experiment exercises KV operations on a canary namespace and
   its table is read at Start).

## Builder deviations from the card

The card (v2) lists "lock, retention, eligibility check, read-back; hello app". This refinement adds item 7 (a gate
route) because the card's dated note asked C6's refinement to decide the served-manifest source, and the decision
needs about 10 lines of gate code; it adds no new credential, hostname or binding. It narrows "retention" to the
c-box frozen store and never deletes from KV (plan 2.3.3 only forbids deleting current and previous; deleting nothing
satisfies it). Everything else matches plan 2.3, 2.10 and 5.
