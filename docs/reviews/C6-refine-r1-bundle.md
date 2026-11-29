# Codex review bundle: C6 refinement, round 1

You are the other-model-family security and architecture reviewer for the refinement of card C6 (the release
publisher) of the studio share-links service. The service: a public gate Worker on Cloudflare serves static app
releases to friends who hold an expiring per-friend link; the c-box (an always-on studio Linux machine) publishes
releases into a KV namespace with a release key that can write KV only (pending a scope experiment). Read-only review.

Review the refinement (section A) against the refined-card standard and the sources below. Sort every finding with its
reason as:
- fix-now: the planned Outcome would not be delivered; the plan would break something the card names (a standard, a
  decision, a guarded threat); or it introduces a reachable threat of its own; or a claim is unsupported in a way the
  build would rely on.
- later: real, but not reachable or not harmful here today.
- drift: the card grows past its Fit (size, scope, new machinery).
- refinement gap: the card misses something that matters.
Then answer: (1) is the served-manifest live-source decision (Outcome item 7) sound and inside existing authority,
or does it truly need the owner (a new credential or widened key is the owner's call)? (2) Are the items marked
"pending on C3b" the right ones, and does any of them make the card unready to be marked Defined now? (3) Is the
Ben-moments line right? End with exactly one line: "Ready to mark Defined: yes" or "Ready to mark Defined: no".

Refinement standard (studio playbook.sprint, Refinement): Problem (one line, still true?); Outcome with the evidence
that will show it; Fit naming how it really runs (deploy path, live data shape, controls already in front of it,
rollback lever), the standards that govern it, what could go wrong (each threat by who triggers it, past which
control, with what harm, or "none reachable"), expected size; Captures; Ben moments (each decision, approval or
physical step the card needs from the owner, the rule reserving it, or "Ben-free: yes" with the reason); refined-against
commits. Studio rules that bind here: a card that touches security gets an other-family review before Defined; a
deterministic control counts only after it refused a real unsafe case; never commit a secret or a live studio
identifier (account, namespace, database ids, live hostnames) to this repo, which goes public; public text never says
where a credential is stored; a new credential or widened access is the owner's decision; size gate: past 200 code
lines (tests excluded) the build stops and is re-split.

## A. The refinement under review (docs/reviews/C6-refine-design.md, verbatim)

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

## B. The card as it stands (Brain task 6753bda2, v2)

Title: Share links C6: release publisher (blobs, manifests, pointer last, lock, retention, eligibility check, read-back) and the "hello" test app.
Body: Kind: build. Epic ac2d3da0. Plan v3 sections 2.3, 2.10 and 5. Delivers: the c-box publisher -- immutable versioned blobs, manifests with digests, pointer switched last, publisher lock, complete previous release retained, app eligibility check (static GET-only bundle), read-back; a tiny "hello" app to prove the service. Size ~180 + tests. Needs: C1b, C3b. Ben moments: none (K2 decides where the release key lives). Codex review before Defined and before merge.
Dated note 2026-11-28: the checker's digest comparison (plan 2.3) has no live source of the served manifests yet; the discovery key cannot read KV (verified read-only 2026-11-28: KV list refused). Decide at C6 refinement how the checker obtains served manifests (for example a gate route that returns the manifest digests, a narrower read-only KV key, or the publisher's own record only); a new credential or widened key is Ben's call. The checker files nothing; C3b's timer files urgent rows.

Dependencies and what they will and will not prove:
- C1b (gate serving): built, Codex-reviewed, verified, merged into main. Local digest CPU in Node: 1.4 MB 2.2 ms, 25 MiB 34 ms ("the 25 MiB cap likely exceeds Workers Free CPU").
- C3b-1 (in build): inert deployment, live discovery and probes, M7 refusals, release-key scope experiment on a canary namespace (KV ops and every non-KV read, as a table; any write outside KV goes to the owner), daily timer. Finding already recorded: the release key, granted only "Workers KV Storage Edit", can LIST Worker scripts. Not proven by C3b-1: real-release digests, served-manifest live source (C6/C7), M3/M4 (C7/C8).
- C3b-2 (not started): CPU cost of serving-time digest checks on Workers Free for the largest first-app file, quota fail-closed path, KV namespace deletion and redeploy drill (timed), D1 Time Travel restore, rollback taps. If digest CPU does not fit, C7 and C8 stay blocked and an owner decision is filed; no fallback.
- Owner calls already answered: K2 (release key held by the c-box publisher, residual accepted), K3 (read-only discovery key and two canary links for the checker), N1 (accept the hostile-release residual: tab navigation, small WebRTC/DNS leaks in some browsers), R1 (benculbert the only approver/merger of main), D1 (gate door 3).

## C. Plan v5 excerpts (sections 2.3, 2.10, 5 row C6 and size note, 7 digest paragraph)

### 2.3 Releases: versioned, complete, contained (O3, O8)

1. **Content-addressed, versioned.** The c-box publisher stores each file under `blob/<sha256>` (never overwritten) and a
   manifest `app/<app>/v/<version>` (path -> digest, sizes, created time). The pointer `app/<app>/pointer` =
   `{current, previous, seq}`. The publisher writes blobs, then the manifest, reads both back, then writes the pointer.
   One publisher per app at a time (c-box file lock); a pointer with a lower `seq` than the one it replaces is a
   publisher bug the checker reports.
2. **One release per page load.** `/a/<app>/` resolves the pointer once and redirects to `/a/<app>/v/<version>/`; every
   asset loads from that immutable path. KV is eventually consistent, including cached misses (DOCS), so at serving the
   gate refuses to start a page load on a version whose manifest it cannot read, falling back to `previous`; for an
   asset it recomputes the SHA-256 and serves only on a match with the manifest, else 503 no-store. This detects
   incomplete or corrupt uploads. It does **not** authenticate a release: whoever holds the release key writes both
   blobs and manifest.
3. **Retention.** The publisher never deletes blobs of `current` or `previous`, and keeps the last three frozen
   releases per app on the c-box (each rebuildable from its git tag, which the nightly push backs up).
4. **Browser containment, honestly.** The gate sets every header itself; release content cannot change them:
   `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:;
   media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'none'; frame-src
   'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, plus no-store, noindex,
   no-referrer, `Permissions-Policy` denying camera, microphone, geolocation and every other feature the app contract
   does not need, `X-DNS-Prefetch-Control: off`, and the CSP `webrtc 'block'` directive. The last two are honoured only
   by some browsers (FROM MEMORY; C1b records which). `worker-src 'none'` blocks service
   workers (which would also break "newest release"). The gate accepts only GET/HEAD for manifest paths and the entry,
   drops every query string except `?s=` on the entry, and stores nothing but counts. **What CSP cannot stop:** a
   malicious release can navigate the friend's tab, or open a link, to any address that browser can reach, with data in
   the URL (CSP has no navigation control). That includes studio addresses reachable from that device: public ones
   such as the Brain's address, and tailnet pages if the phone is on the tailnet (Ben's own phone is). **Channels CSP
   does not fully govern:** WebRTC (a peer connection can contact a STUN or TURN server of the page's choosing) and
   speculative DNS (prefetch and preconnect hints cause lookups whose names can carry data). The two headers above close
   them only in browsers that honour them. **The real containment:** the shared copy holds no studio credential and no
   studio data, only the game and its on-device state; it cannot read the HttpOnly cookie; it cannot read any response
   from another origin; ordinary subresource requests (fetch, images, scripts, styles, fonts, media, frames, forms,
   WebSocket, workers) to other origins are blocked by CSP. **Residual:** it can send the browser visibly to any
   reachable address, where that address's own door (Access, the tailnet, its sign-in) applies; and, in browsers that
   ignore the blocking headers, it can send small amounts of page data silently to an outside server through WebRTC/STUN
   or DNS lookups. Outcome 8 is met within this containment; the residual is Ben's to accept in call N1. The
   hostile-release fixture (C1b) runs in WebKit and Chromium against a logging outside server, a logging DNS name, a
   STUN server and a stand-in studio address, and tries every subresource type, `fetch`, image beacons, form posting,
   WebSocket, service workers, `<link rel=dns-prefetch>`, `<link rel=preconnect>`, `<link rel=prefetch>`,
   `RTCPeerConnection` with ICE servers, and navigation. Its report lists, per browser, what was blocked and what got
   through; nothing outside the stated residual may get through.
5. **What a leaked release key can do:** replace any app's content with hostile static pages under the gate's hostname
   (for example a fake sign-in that navigates away with what is typed) until Ben pauses the app or the key is revoked;
   navigate friends' browsers as in item 4; delete the releases namespace (DOCS), which stops every app until a redeploy
   and republish; use the residual channels in item 4. It cannot spend (Workers Free has no billing), mint, deploy, or
   read any studio service. Detection: the daily checker compares each served manifest's
   digest with the publisher's own record; a mismatch is an urgent Ben item to pause. Recommendation (call K2): keep it
   in the agents' credential store so releases stay automatic (O3), after card C3b proves namespace-deletion recovery; the named
   alternative is Ben-only custody with a Face ID tap per release.

### 2.10 The app contract behind "any app" (O9)

An app is **eligible** when its release is a static bundle that: loads all files by relative paths (works under
`/a/<app>/v/<version>/`); calls no server API and posts nothing; registers no service worker; contains no absolute
URLs or outside resources; keeps state on the device only; has files ≤ 25 MiB each (FROM MEMORY: KV value limit; C3b
checks). The publisher's eligibility check refuses anything else, and the hostile-release containment test runs on it.
Apps with a server side are listed "not eligible: needs a static export" and get their own adaptation card, launched by
Ben separately. **Registration**: the agent's adoption (publisher config, eligibility pass, other-family review) comes
first; Ben's part is the one dashboard action "Add app", which is the outcome-9 step.

| C6 | 6753bda2 | build | Publisher: blobs, manifests, pointer, lock, retention, eligibility check, read-back; "hello" app | ~180 + tests | C1b, C3b | none |
| C7 | f4671293 | build | Service go-live: real deploy (2.9 step 4), passkey registration ceremony, "hello" registered and published, canaries, M1-M8 live; live restore-under-traffic and reconcile drill on the deployed service before any friend link exists; Beat-em adoption and eligibility | evidence + small | C5, C6 | sitting 3 (go-live) |
Size gate: C1a, C4 and C6 sit at or near the 200-line feature gate because each is one trust boundary that must be
reviewed whole; any card that grows past 200 lines of code (tests excluded) stops and is re-split. Provider capabilities
the architecture depends on are proven in C3b before the dashboard and publisher are built against them.
**Serving-time digest check is kept, with no fallback.** C3b measures its CPU cost on the Free plan for the largest
file of each first app (Beat-em's vocals, ~1.4 MB). If it does not fit, C7 and C8 are blocked, and the agent files a
separate owner decision (for example the Workers Paid plan, or a different serving design) that gets its own narrowed
cross-model review; publication-time or checker-only digests are never substituted.


## D. Code the publisher must match (share-links main 06afbd9)

### src/serve.mjs

```js
// Card C1b: release serving (plan ac2d3da0 v4, 2.3.1-2.3.2; contract in REFINE-C1b.md). Called only for requests
// C1a has authorized. The entry resolves the pointer once and redirects to an immutable versioned path; a versioned
// path serves only files its manifest lists, and only after the bytes' SHA-256 and size match the manifest. That
// check is mandatory: there is no path that serves unchecked bytes (plan 7, "no fallback").
import { sha256Hex } from './token.mjs';

export const VERSION = /^[0-9A-Za-z][0-9A-Za-z._-]{0,39}$/;
const HEX = /^[0-9a-f]{64}$/;
export const INCOMPLETE_TEXT = 'This app is being updated. Please try again in a minute.';
const TYPES = new Map(Object.entries({
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
}));
export const contentType = (path) => TYPES.get(/\.([a-z0-9]+)$/.exec(path)?.[1]) ?? 'application/octet-stream';

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNat = (v) => Number.isSafeInteger(v) && v >= 0;
const isVersion = (v) => typeof v === 'string' && VERSION.test(v);
const goodPath = (p) => p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
const plain = (status, body, extra = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...extra } });
export const incomplete = () => plain(503, INCOMPLETE_TEXT, { 'retry-after': '30' });
const notFound = () => plain(404, 'Not found.');
const redirect = (location) => new Response(null, { status: 302, headers: { location } });

function validPointer(p) {
  return isObj(p) && isVersion(p.current) && (p.previous === null || isVersion(p.previous)) && isNat(p.seq);
}
function validManifest(m, version) {
  if (!isObj(m) || m.version !== version || !isNat(m.created) || !isObj(m.files)) return false;
  return Object.entries(m.files).every(([path, f]) =>
    goodPath(path) && isObj(f) && typeof f.sha256 === 'string' && HEX.test(f.sha256) && isNat(f.size));
}

export function createServe({ releases }) {
  async function readJson(key) {
    const t = await releases.get(key);
    if (t == null) return null;
    try { return JSON.parse(t); } catch { return null; }
  }
  const pointer = async (app) => { const p = await readJson(`app/${app}/pointer`); return validPointer(p) ? p : null; };
  const manifest = async (app, v) => { // a read error counts as unreadable, so the entry can still try previous
    try { const m = await readJson(`app/${app}/v/${v}`); return validManifest(m, v) ? m : null; } catch { return null; }
  };

  async function entry(app) {
    const p = await pointer(app);
    if (!p) return incomplete();
    for (const v of [p.current, p.previous]) {
      if (v !== null && await manifest(app, v)) return redirect(`/a/${app}/v/${v}/`);
    }
    return incomplete();
  }

  async function file(request, app, v, rawPath) {
    let path;
    try { path = decodeURIComponent(rawPath); } catch { return notFound(); }
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const p = await pointer(app);
    if (!p) return incomplete();
    if (v !== p.current && v !== p.previous) {
      return request.headers.get('sec-fetch-dest') === 'document' ? redirect(`/a/${app}/`) : incomplete();
    }
    const m = await manifest(app, v);
    if (!m) return incomplete();
    const f = Object.hasOwn(m.files, path) ? m.files[path] : null;
    if (!f) return notFound();
    const bytes = await releases.get(`blob/${f.sha256}`, 'arrayBuffer');
    if (!bytes || bytes.byteLength !== f.size || await sha256Hex(bytes) !== f.sha256) return incomplete();
    return new Response(bytes, { status: 200, headers: { 'content-type': contentType(path) } });
  }

  return async function serve(request, { app }) {
    const rest = new URL(request.url).pathname.slice(`/a/${app}/`.length);
    try {
      if (rest === '') return await entry(app);
      if (rest === 'version') { const p = await pointer(app); return p ? plain(200, p.current) : incomplete(); }
      const m = /^v\/([^/]+)\/(.*)$/.exec(rest);
      return m && VERSION.test(m[1]) ? await file(request, app, m[1], m[2]) : notFound();
    } catch {
      return incomplete(); // a KV error never serves anything
    }
  };
}
```

### src/gate.mjs (routing and headers)

```js
// Card C1b: the gate's outer request boundary (plan ac2d3da0 v4, 2.3.4). Every response the gate sends -- served
// files, redirects, C1a's refusals, 404, 405, the incomplete page -- leaves through secure(), which sets the full
// header set; release content never chooses a header. Only GET and HEAD; service-worker fetches are refused.
import { createGate } from './gate-auth.mjs';
import { createServe } from './serve.mjs';
import { createCounter } from './stats.mjs';

export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
  "media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'none'; " +
  "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'";
const DENY = ['accelerometer', 'ambient-light-sensor', 'attribution-reporting', 'bluetooth', 'browsing-topics',
  'camera', 'clipboard-read', 'display-capture', 'geolocation', 'gyroscope', 'hid', 'identity-credentials-get',
  'idle-detection', 'magnetometer', 'microphone', 'midi', 'otp-credentials', 'payment', 'publickey-credentials-create',
  'publickey-credentials-get', 'screen-wake-lock', 'serial', 'usb', 'web-share', 'xr-spatial-tracking'];
export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'permissions-policy': ['autoplay=(self)', 'fullscreen=(self)', ...DENY.map((f) => `${f}=()`)].join(', '),
  'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off', 'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
};

function secure(res, head) {
  const h = new Headers(res.headers);
  h.delete('service-worker-allowed');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return new Response(head ? null : res.body, { status: res.status, headers: h });
}
const plain = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export function createWorker({ registry, releases, stats, generation, openRule, now = () => Date.now() }) {
  const gate = createGate({ registry, generation, now });
  const serve = createServe({ releases });
  const counter = createCounter({ stats, openRule });
  return async function fetch(request, ctx) {
    const t = now(); // arrival time: the UTC day and last seen never depend on how long authorization took
    const later = (p) => { if (p) ctx?.waitUntil?.(p); };
    const { method, headers } = request;
    let res;
    if (method !== 'GET' && method !== 'HEAD') res = plain(405, 'Method not allowed.');
    else if (headers.has('service-worker') || headers.get('sec-fetch-dest') === 'serviceworker') {
      res = plain(403, 'Not allowed.');
    } else {
      res = await gate.handle(request,
        (req, info) => { later(counter.entry(req, info, t)); return serve(req, info); },
        (req, info) => later(counter.link(req, info, t)));
    }
    return secure(res, method === 'HEAD');
  };
}
```

### test/fake-kv.mjs

```js
// Test-only stand-in for Cloudflare KV with eventual consistency (plan 2.3.2, DOCS: KV is eventually consistent,
// including cached misses). Each write becomes visible after its own delay, so keys can appear in any order; an
// overwritten key keeps answering its older value until the newer one is visible; and a read that misses is
// remembered for MISS_TTL even after the key is written.
import { sha256Hex } from '../src/token.mjs';

export const MISS_TTL = 60_000;

export class EventualKV {
  constructor(now) { this.now = now; this.writes = new Map(); this.misses = new Map(); this.fail = null; this.gets = 0; }
  put(key, value, delay = 0) {
    if (!this.writes.has(key)) this.writes.set(key, []);
    this.writes.get(key).push({ value, visibleAt: this.now() + delay });
  }
  async get(key, type = 'text') {
    this.gets++;
    if (this.fail) throw this.fail;
    const t = this.now();
    if ((this.misses.get(key) ?? -1) > t) return null;
    const seen = (this.writes.get(key) ?? []).filter((w) => w.visibleAt <= t);
    if (seen.length === 0) { this.misses.set(key, t + MISS_TTL); return null; }
    const v = seen.reduce((a, b) => (b.visibleAt >= a.visibleAt ? b : a)).value;
    if (type === 'arrayBuffer') return typeof v === 'string' ? new TextEncoder().encode(v).buffer : v.slice(0);
    return typeof v === 'string' ? v : new TextDecoder().decode(v);
  }
}

// Publishes a release the way the publisher (C6) will: blobs, then the manifest, then the pointer.
// files: { path: string | Uint8Array }. delays: { blob, manifest, pointer } visibility delays in ms.
export async function publish(kv, app, version, files, { previous = null, seq = 1, created = 1, delays = {} } = {}) {
  const manifest = { version, created, files: {} };
  for (const [path, content] of Object.entries(files)) {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    const sha256 = await sha256Hex(bytes);
    manifest.files[path] = { sha256, size: bytes.byteLength };
    kv.put(`blob/${sha256}`, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      typeof delays.blob === 'function' ? delays.blob(path) : delays.blob ?? 0);
  }
  kv.put(`app/${app}/v/${version}`, JSON.stringify(manifest), delays.manifest ?? 0);
  kv.put(`app/${app}/pointer`, JSON.stringify({ current: version, previous, seq }), delays.pointer ?? 0);
  return manifest;
}
```

### scripts/check/cloudflare.mjs (compareDigests and probe record shape, excerpt)

```js
// Unauthenticated probes, no cookie, no redirect followed. record (optional): the trusted publisher record
// { app, version, files: { path: { sha256, size } } } -- its digests recognise app bytes; its paths are the real assets.
// A body read with a size bound and a deadline; null when it is too big or does not finish (never its contents).
async function bounded(f, url, ms) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
  const late = new Promise((ok) => ac.signal.addEventListener('abort', () => ok(null)));
  try {
    return await Promise.race([late, (async () => {
      const r = await f(url, { redirect: 'manual', signal: ac.signal }), parts = [];
      let n = 0;
      for await (const c of r.body || []) { n += c.length; if (n > MAX_BODY) { ac.abort(); return null; } parts.push(c); }
      return { status: r.status, location: r.headers.get('location'), body: Buffer.concat(parts) };
    })()]);
  } finally { clearTimeout(timer); }
}

export async function probe({ fetch: f = fetch, hosts, phase, complete, record, timeoutMs = 10000 }) {
  const appDigests = new Set(Object.values(record?.files || {}).map((x) => x.sha256)), bodies = [];
  const real = record ? Object.keys(record.files).map((p) => `/a/${record.app}/v/${record.version}/${p}`) : [];
  async function run(name, paths) {
    const plan = hosts.flatMap((h) => paths.map((p) => [h, p]));
    if (!hosts.length) return row(name, 'not-run', 'no hostname discovered');
    if (!paths.length) return row(name, 'not-run', 'no trusted publisher record yet (C6/C7)');
    if (plan.length > MAX_PROBES) return row(name, 'not-run', `${plan.length} requests needed, bound ${MAX_PROBES}: none sent`);
    const seen = { app: 0, unknown: 0, ok: 0 };
    for (const [h, p] of plan) {
      let c = 'unknown';
      try {
        const r = await bounded(f, `https://${h.host}${p}`, timeoutMs);
        if (r) { c = classify({ role: h.role, phase, ...r, appDigests }); bodies.push(r.body.toString()); }
      } catch { /* no answer: unknown */ }
      seen[c]++;
    }
    const d = `${plan.length} requests on ${hosts.length} hostnames`;
    if (seen.app) return row(name, 'fail', `${seen.app} answered with app bytes and no link (${d})`, true);
    if (seen.unknown) return row(name, 'unreadable', `${seen.unknown} answers were not a recognised refusal (${d})`);
    return complete ? row(name, 'pass', `every answer a recognised refusal (${d})`) : row(name, 'not-run', `discovery incomplete; no app bytes on the hostnames found (${d})`);
  }
  return { rows: [await run('probes, sample paths', PATHS), await run('probes, real asset paths', real)], bodies };
}

// M10 (part): no credential-location word in any public error text the probes saw, nor in the gate's fixed texts.
export function errorScan(bodies, words) {
  if (!words.length) return row('public error text (part of M10)', 'not-run', 'the word list is empty');
  const texts = [...bodies, INERT_BODY, DENY_TEXT, UNAVAILABLE_TEXT, INCOMPLETE_TEXT].map((t) => t.toLowerCase());
  const hit = words.find((w) => texts.some((t) => t.includes(w)));
  if (hit) return row('public error text (part of M10)', 'fail', `a public text contains the listed word "${hit}"`);
  return bodies.length ? row('public error text (part of M10)', 'pass', `${bodies.length} probe answers and the fixed texts carry no listed word`)
    : row('public error text (part of M10)', 'not-run', 'no probe answer to scan (fixed texts are clean)');
}

// Plan 2.3.5: the served release equals the publisher's record -- version, the exact file set, and every file's bytes.
export async function compareDigests({ record, servedVersion, servedManifest, served }) {
  const n = 'release digests (plan 2.3.5)';
  if (!record || !servedVersion || !servedManifest || !served) return row(n, 'not-run', 'no publisher record or served-release reader yet (C6/C7)');
  const files = Object.entries(record.files);
  if (files.length > MAX_FILES) return row(n, 'not-run', `${files.length} files, bound ${MAX_FILES}`);
  try {
    const v = await servedVersion(), m = await servedManifest();
    if (typeof v !== 'string' || !isObj(m) || !isObj(m.files)) return row(n, 'unreadable', 'the served version or manifest could not be read');
    const norm = (fs) => JSON.stringify(Object.keys(fs).sort().map((p) => [p, fs[p]?.sha256, fs[p]?.size]));
    if (v !== record.version || m.version !== record.version || norm(m.files) !== norm(record.files)) return row(n, 'fail', 'the served release differs from the publisher record: urgent, pause the app', true);
    for (const [p, x] of files) {
      const b = await served(p);
      if (!b) return row(n, 'unreadable', 'a listed file could not be read');
      if (b.length !== x.size || sha(b) !== x.sha256) return row(n, 'fail', 'a served file differs from the publisher record: urgent, pause the app', true);
    }
    return row(n, 'pass', `version, file set and ${files.length} files match`);
  } catch { return row(n, 'unreadable', 'the served release could not be read'); }
}
```
