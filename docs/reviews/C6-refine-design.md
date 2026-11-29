# C6 refinement -- the release publisher (v2, after Codex r1; not built)

Card C6, Brain task 6753bda2 (kind: build), epic ac2d3da0 (studio share links). Launched by Ben's plan approvals (L2
for plan v5, then the C3b split ef7136fb); plan order C3b-1, C3b-2, C4, C5, **C6**, C7, C8. Refined early, on
2026-11-28, at the coordinator's direction (Ben asked to move share links forward without him). The build starts only
when its dependencies are done (C1b d3d6df3f; C3b-1 1cfdf029 and C3b-2 44f6ce5f) and the Start step (playbook.sprint
step 1) re-checks this refinement against everything that changed, especially the results marked **pending** below.

Refined against: share-links `main` @06afbd9; studio-os `main` @7bb5402; plan
`docs/specifications/beat-em-share/PLAN-ac2d3da0-v5.md` on studio-os branch `spec/share-links-plan-v5` @159919e
(sections 2.3, 2.7, 2.10, 5, 6, 7); beat-em `dist/` as built today (46 files, 2.0 MB, largest 397 KB).

Fact labels as in the plan: **DOCS** (provider documentation; live behaviour still proven by the named card),
**VERIFIED** (checked this session on the c-box, read only), **FROM MEMORY** (not checked).

**v2 changes (Codex r1, 6 fix-now, 4 gaps, 1 drift; answers in section "r1 answers"):** a pointer transaction that
survives a lost response or a crash; a bounded `pending` that never suppresses detection; blobs never overwritten;
deterministic manifests; the manifest route uses the entry's own selection and reports `seq`; root-relative and
escaping references refused; trusted-state contract for start, loss and recovery; stale-read tolerant read-back and a
cumulative daily write ledger; child processes never inherit the key; the size re-estimated honestly, which puts the
whole card over the 200-line stop, so **this refinement proposes splitting C6 into C6 (publisher core) and C6b
(recovery modes, the manifest route and the "hello" app)** -- a split that needs a new card launch, so it is Ben's
(instruction.do-it-yourself boundary; plan 5 "stops and is re-split").

## Problem

Nothing can put an app release into the releases store the gate reads (share-links `src/serve.mjs`, KV contract in
`REFINE-C1b.md`). Today only the test fake `test/fake-kv.mjs publish()` writes blobs, manifests and pointers. There is
no eligibility check that tells an app will work under `/a/<app>/v/<version>/`, no trusted publisher record for the
checker's digest comparison (`scripts/check/cloudflare.mjs compareDigests` reports `not-run ... (C6/C7)`), no live
source of the served manifest (dated note 2026-11-28 on this card: the discovery key cannot read KV), and no test app.
Still true at share-links@06afbd9.

## Outcome (what will be true, and the evidence)

All evidence is fixture evidence (class F) on the c-box: fakes for KV (including stale central reads) and the
Cloudflare API. **No live call and no live publish in C6 or C6b**; the first live publish of "hello" is C7 (plan 5),
under K2 (7f6cab59). Code goes in share-links: `scripts/publish.mjs` (command line), `scripts/publish/` (modules),
`test/publish*.test.mjs`; for C6b also `src/serve.mjs` (one route) and `apps/hello/`.

Items 1-8 are **C6 (publisher core)**; items 9-11 are **C6b** if Ben approves the split (otherwise all of them are C6,
and the card stops at 200 code lines per plan 5).

1. **Freeze from a tag, never the working tree.** `publish <app> <version>` builds nothing; the app's own build has
   run and its output is committed. It requires a git tag `share/<app>/<version>` in the app's configured repository,
   resolves it to a commit, requires that commit to be contained in a branch of the repository's `origin` (after a
   fetch; so a lost local tag is recreatable from the commit id), and copies exactly the files of the configured output
   directory in that commit's tree (read with `git ls-tree -r` and `git cat-file`, never the checkout) into the frozen
   store `<state>/frozen/<app>/<version>/`, with `source.json` = `{commit, tag, tree}`. Nothing is transformed: an app
   that shows its version carries it in a committed file. Refused: a frozen copy that exists with different bytes or a
   different commit (a moved tag is caught even when the bytes match). Evidence: tests -- a dirty working tree changes
   nothing; a moved tag, a reused version, a commit not on origin are refused.
2. **Eligibility check (plan 2.10), on the frozen files before any write.** Refuses unless: `index.html` exists; every
   path is a valid manifest path (no empty, `.` or `..` segment, no leading `/`, no backslash, no control, `%`, `?` or
   `#` character, at most 200 bytes), no symlink or special file; at most 500 files; each file at most the **size cap**;
   extensions only from the gate's content-type table (`src/serve.mjs TYPES`). Text files (`.html .js .mjs .css .json
   .svg .txt`) are scanned lexically, bounded:
   - **No outside reference:** no `http:`, `https:`, `ws:`, `wss:` URL or protocol-relative `//host` reference other
     than the fixed XML-namespace identifiers (`http://www.w3.org/2000/svg`, `.../1999/xlink`, `.../1999/xhtml`,
     `.../XML/1998/namespace`). VERIFIED: beat-em's built `dist/` contains only the SVG namespace string (31 times).
   - **Stays inside the version path:** every reference the check can read -- HTML `src`, `href`, `srcset`, `poster`,
     `data`, `action` attributes; CSS `url(...)` and `@import`; JS static `import`/`export ... from` and
     `import('literal')` -- must be relative (not starting with `/`), and must resolve, against the referring file's
     path, to a path inside the bundle (no `../` escape above the bundle root); a reference to a file not in the bundle is
     refused too. VERIFIED: beat-em's `dist/index.html` today uses root-relative `/assets/...` and `/favicon.png`, so it
     is refused as built (its adoption with a relative base is C7/C8's "Beat-em adoption and eligibility", plan 5).
   - **No refused API by name:** `navigator.serviceWorker`, `importScripts`, `new Worker`, `SharedWorker`, `WebSocket`,
     `EventSource`, `RTCPeerConnection`, `sendBeacon`, `<form`, `<base`, `<link rel="manifest"`, `<meta http-equiv`.
   **What this check is and is not:** a usefulness check (will the app work behind the gate) and a tripwire; lexical
   scanning cannot establish what arbitrary JavaScript does (computed URLs such as beat-em's
   `` `vocals/${e}.wav` `` are not checked). It is **not** a security control and is not counted toward any measure
   (instruction.control-must-refuse-unsafe-case); the gate's CSP and headers are the containment (plan 2.3.4).
   Evidence: refuses the hostile fixture release `test/hostile/release/` naming each reason (a real refusal); one planted
   refusal per rule, including `<script src="/app.js">`, CSS `url(/x.png)`, `import "/m.js"` and `../../x`; passes a
   generated fixture shaped like beat-em's `dist/` after a relative base (namespace strings, a 397 KB file; no beat-em
   bytes committed).
   **Size cap -- pending on C3b-2 (digest CPU on Free):** `min(KV value limit, the largest size C3b-2 measured within
   the Free CPU limit with margin)`. The 25 MiB value limit and the Free allowances are DOCS (Cloudflare KV limits and
   pricing pages, cited in REVIEW-codex-C6-refine-r1.md; C6 Start re-reads them); the CPU fit is not. Until C3b-2
   reports, the constant refuses anything over 1 MiB (tested); C6 Start sets the measured value. If C3b-2 finds that
   even beat-em's largest file does not fit, C6 still builds (fixture-only) and C7/C8 stay blocked by plan 7.
3. **Deterministic, immutable objects.** The manifest is `{"version","created","files":{path:{"sha256","size"}}}`
   exactly as `REFINE-C1b.md` defines and `src/serve.mjs validManifest` accepts, serialized canonically (keys sorted,
   no whitespace), with `created` = the source commit's committer time in ms -- so a rerun produces the same bytes. A
   blob key is the SHA-256 of its bytes. **Nothing is ever overwritten:** an existing blob or manifest whose bytes
   differ from what this release would write is refused and reported as a possible tamper (urgent, for the
   coordinator), with no repair path in C6; the gate meanwhile serves the incomplete page or `previous` for that app,
   never the wrong bytes.
4. **Write order, read-back and the pointer transaction (plan 2.3.1).** Under the lock (item 6):
   1. Upload each distinct blob that is absent (read first; equal bytes are skipped), then the manifest if absent; read
      each back and check bytes. **Read-back tolerates stale reads:** KV is eventually consistent and a REST read is
      not documented to be immediately authoritative (DOCS, KV "how it works"), so a missing or old value is retried
      with backoff for up to 60 s; a value that is *different* from the expected bytes is a refusal at once; still
      missing after 60 s ends the run "uncertain", before any pointer write.
   2. **Prepare:** compute the next pointer `{"current":<version>,"previous":<the committed current or null>,"seq":<committed
      seq + 1>}` (canonical bytes) and write it into the record as `pending` = `{pointer, started}` (atomic write then
      rename) **before** the PUT.
   3. **Commit:** PUT the pointer; read it back (same 60 s tolerance); when it reads back equal, move `pending` into
      `committed` and set `completed`. A failure *before* the PUT leaves no pointer write. A failure *during or after*
      the PUT (a lost response, a failed read-back, the process dying) leaves the outcome uncertain and `pending` set.
   4. **Reconcile, on every start under the lock:** read the stored pointer. Equal to `pending.pointer` -> finish step 3.
      Equal to the committed pointer (or a stale read of it) -> re-PUT the same `pending` bytes (idempotent), then step 3.
      Absent while a committed pointer exists -> refuse ("store reset: use the republish path"). Anything else -- a
      different version, a lower or higher `seq`, different `previous` -- -> refuse, "another writer", urgent for the
      coordinator; the record is never rewritten from what KV holds.
   Pointer writes keep at least 1 s between writes to the same key (DOCS: one write per second per key). Evidence:
   fake-KV tests with a failure injected at every step and stale reads: no pointer is written after a pre-commit failure;
   a successful PUT with a lost response, a failed read-back and a death before the record update each reconcile to the
   same final state on rerun; a planted foreign pointer (including the same version with a lower `seq`) is refused; the
   published state is served by the real `createServe` over the eventually-consistent fake with no mixed release (C1b's
   randomized M3 test, now driven by the publisher).
5. **Rollback** `publish --rollback <app>`: a pointer transaction (item 4) to `{"current":<committed previous>,
   "previous":null,"seq":+1}` -- the bad version is never `previous` (C1b r1 finding 2) -- after reading back the previous
   version's manifest and every blob. Refused when there is no previous. Evidence: test that rollback never names the
   bad version and goes through prepare/commit/reconcile.
6. **One publisher per app.** An exclusive, non-blocking advisory lock on `<state>/locks/<app>.lock` for the whole run,
   released by the OS when the process dies (`flock(1)` wrapping the process, native-first; the build may use an
   equivalent). A second run for the same app refuses at once and writes nothing (test).
7. **The trusted record, its starting states, retention.** `<state>/record/<app>.json` =
   `{"app","committed":{pointer,current:{version,files,commit},previous:{...}|null},"pending":{pointer,started}|null,"completed":<ms>}`,
   atomic writes. Its `{app, version, files}` for current is the `record` shape `compareDigests` and `probe` take.
   **Starting states:** (a) `publish --init <app>`: no record and no stored pointer -> an empty record (committed
   pointer null); the first publish writes `seq` 1 with `previous` null. (b) A record and a matching stored pointer ->
   ordinary publish. (c) No record but a stored pointer, or a damaged record -> refused; the record is never
   reconstructed from KV (an attacker with the key could have written it). Recovery from (c) and from a deleted
   namespace are C6b (item 9). `<state>` defaults to `~/.local/state/share-links/` (0700); the record and frozen store
   are **not** in the nightly backup; what survives the c-box is each release's source commit on its origin (item 1
   checks that), not the record. Retention: the frozen store keeps current, previous and the last three releases per app,
   pruned only after a completed publish; **nothing is ever deleted from KV** (blobs may be shared by versions and apps;
   a later prune card would delete only blobs no retained manifest of any app references); a test asserts the KV wrapper
   has no DELETE. Evidence: record shape, atomic write, the three starting states, pruning.
8. **Credential handling, quotas and identifiers.** The release key comes from the caller's environment (the checker's
   `CF_DISCOVERY_TOKEN` pattern; the public code never names where it is stored); at start the publisher copies it into
   a constant and deletes it from `process.env`; every child process (`git`, the lock) is spawned with an explicit
   allowlist environment (`PATH`, `HOME`, `LANG`, `GIT_*` only). It is sent only as an `Authorization` header, never in
   argv, a file, a log line or an error; every message passes a redactor (key, account id, namespace id, 32-hex shapes)
   tested on the returned text, and a test spawns a child through the same helper and asserts its environment has no key.
   **Writes:** a per-run cap (refuse to start a release needing more than 200 writes) and a cumulative daily ledger in
   `<state>/writes/<UTC day>` across every app and mode (publish, rollback, republish), refusing a run that would take the
   day past 800 of the Free 1,000 writes (DOCS). A failed write is never retried in a loop. Account id and namespace id
   come from a c-box config file outside the repository (0600); C6 commits no identifier. Before C7 first uses a live
   namespace id, it goes on studio-os `hooks/public-repo-deny/share-links.txt` (a go-live merge, Ben's yes, C7's).
   Evidence: redaction and child-environment tests; ledger tests; `history-scan` and `public_repo_guard --all` PASS.

**C6b (proposed new card; items 9-11):**

9. **Recovery modes.** `publish --republish <app>` (after a namespace deletion, pointer absent, record present):
   re-uploads committed current and previous from the frozen store, each re-checked against the record's digests, then a
   pointer transaction with `seq` = committed seq + 1. `publish --recover <app> <version>` (record lost or damaged):
   freezes the version from its tag/commit (item 1), reads the stored pointer **only** to choose a `seq` above it
   (contents and selection are never taken from KV), writes the release with `previous` null and starts a fresh record;
   the run is reported to the coordinator as a recovery. The drill steps and timing are **pending on C3b-2** (namespace
   deletion and redeploy). Evidence: fixtures for both modes, including a hostile stored pointer that recovery ignores
   for content.
10. **Served-manifest live source, decided here: a gate route, no new credential.** In `src/serve.mjs`, the entry's
    selection is factored into one function `select(app)` (one pointer read; current if its manifest is readable and
    valid, else previous, else none) used by both the entry and a new `GET /a/<app>/manifest`, authorized exactly like
    `/a/<app>/version` (C1a cookie or link; never an open; full header set), answering
    `{"version","seq","current","files"}` (the selected version, the pointer's `seq` and `current`, the selected
    manifest's files) or the incomplete page. The checker (wired in C7, with the canary links the owner approved for it,
    K3 1b97cd85) compares against the record: selected version and files equal to `committed.current` and `seq` equal to
    the committed `seq` = pass; while `pending` is set and younger than 30 minutes, equal to the pending pointer also
    passes; **anything else fails at once** -- a version that is neither, a `seq` lower than committed (regression) or
    higher with no pending (foreign writer), an extra or changed file; `pending` older than 30 minutes = fail, "stale
    publish transaction"; selected = `previous` while `current` = committed (the current manifest unreadable at this
    location) is `unreadable (serving previous)`, which the C3b-1 timer reports routine on its second consecutive day.
    The comparison never skips: the 30-minute pending window only widens what passes, and M3's own two-minute
    measurement (C7) is separate. Asset reads go through `/a/<app>/v/<version>/<path>`; a non-200 answer is
    `unreadable`, never hashed as release bytes. Rejected alternatives: (b) a narrower read-only KV key -- a new
    credential, Ben's call (instruction.credential-vault-tier), and it reads the central store, not what is served; (c)
    the checker using the release key -- a new, unattended reader of a key that can write releases ("when in doubt, it
    does not qualify", instruction.compliant-different-path); (d) the record alone -- cannot see what is served. The route
    shows a link holder only digests of files that link holder can already fetch. Evidence (fixtures): route tests
    (authorized, refused, incomplete, one pointer read, the same selection as the entry when current's manifest is
    missing and previous is valid, the header set); `compareDigests`-style tests fed from the route over the KV fake for
    every case above. C7 wires it (dated note added to C7 f4671293 at this card's close).
11. **The "hello" app.** `apps/hello/`: `index.html`, `app.js`, `style.css`, `version.txt`, a small PNG -- shows its
    committed version and a tap counter in `localStorage`; relative paths only; passes item 2; served by `createServe`
    over the fake after a fixture publish, it makes no request outside `/a/hello/v/<version>/` (Playwright, one engine,
    C1b's harness).

## Fit

### How it really runs

- **Where:** the c-box, run by an agent (`node scripts/publish.mjs ...`), never by a timer. Cloudflare KV REST API
  (`GET/PUT /accounts/{a}/storage/kv/namespaces/{n}/values/{key}`, DOCS per REVIEW-codex-C6-refine-r1.md). C6 calls
  only fakes; the KV operations' live behaviour is **pending on C3b-1 item 5** (its release-key scope experiment runs KV
  operations on a canary namespace; C6 Start reads its table before building the wrapper), and C7's first publish is the
  end-to-end live proof.
- **Live data shape:** the KV contract of `REFINE-C1b.md` (unchanged); the record shape of `compareDigests`.
- **Controls already in front of it:** the gate's mandatory per-file digest and size check and manifest validation
  (C1b); the gate's CSP and header set (C1b, containment); the deploy boundary (C6b's route goes live only through
  `benculbert`'s merge and run approval, in C7's real deploy). The release key's scope: granted KV Storage Edit;
  **observed** also to list Worker scripts (C3b-1 finding, 2026-11-28); its full reach is unresolved, **pending on
  C3b-1 item 5**. C6's fixture build does not depend on it; C7's live use does (a wider reach changes K2's residual and
  goes to Ben through C3b-1's item, never widened here).
- **Quotas (DOCS):** Workers Free KV 1,000 writes and 100,000 reads a day, 1 GB stored, 25 MiB per value, one write
  per second per key. A beat-em release is at most about 48 writes; the ledger (item 8) caps the day at 800.
- **Rollback lever:** `--rollback` (pointer to previous); Ben's dashboard pause (C4) for a bad release; `--republish`
  after a namespace deletion (C6b; drill pending on C3b-2).

### Standards that govern it

instruction.cross-model-review-security-architecture and instruction.review-rounds-until-aligned (Codex before Defined
and before the merge ask); instruction.credential-vault-tier and K2 (reader: the c-box publisher);
instruction.public-repo-no-identifiers and policy.no-secret-location-disclosure; instruction.never-commit-secrets;
instruction.control-must-refuse-unsafe-case; instruction.size-gates and plan 5's 200-line stop;
instruction.app-exposure-doors (D1: the gate is door 3; no new hostname); instruction.try-native-before-custom (`git`,
`flock`, Node `crypto` and `fetch`; no new dependency); principle.lean and principle.composable-over-clever; plan v5
2.3.1-2.3.5, 2.7, 2.10, 7 ("serving-time digest check is kept, with no fallback"); the KV contract in `REFINE-C1b.md`;
share-links `CLAUDE.md` (commit as weird-ways, named refs only, agents never merge) and its Release Checklist. No
project directive entry governs the publisher (decisions D-96 d1779690, 70655dd6, 573c1758 and D-77 f788628f are
plan-level and unchanged).

### What could go wrong that matters here

- **P1 release key leak** (log, error, argv, a child's environment) -> past env deletion, allowlist child env,
  header-only use, redaction and child-env tests -> harm: plan 2.3.5.
- **P2 a live identifier committed** -> past the out-of-repo config, `history-scan`, `public_repo_guard --all`.
- **P3 partial or mixed release** -> past write order, stale-tolerant read-back, prepare/commit/reconcile, the gate's
  checks -> harm: broken app (incomplete page), never wrong bytes.
- **P4 pointer regression or another writer** (two agents; an attacker with the key) -> past the lock, exact-bytes
  reconcile, never trusting KV for the record, and C6b's `seq`-aware comparison -> harm: an old or hostile release.
- **P5 an object overwritten or deleted** -> past "never overwrite", "no KV delete" -> harm: served bytes changed.
- **P6 an ineligible app published** -> past the eligibility tripwire -> harm: a broken app; outside requests still
  blocked by CSP; the residual is N1's (accepted).
- **P7 tampered source** -> past tag-to-commit freezing, origin containment, `source.json` -> harm: unreviewed bytes.
- **P8 the manifest route leaks** -> past `/version`-equal authorization and a fixed answer shape -> harm: none beyond
  digests a link holder can compute.
- **P9 false green or false alarm** -> past the never-skipping comparison, the 30-minute pending bound, the
  `serving previous` state -> harm: bounded.
- **P10 quota exhausted mid-publish** -> past the per-run cap, the daily ledger, stop-before-pointer.
- **P11 lost record** -> past refusal of state (c) and C6b's `--recover` that never trusts KV content.
- Not reachable here: spending (Workers Free has no billing), minting, reading any studio service. "Cannot deploy" with
  the release key is **pending on C3b-1 item 5**.

### Expected size (re-estimated after r1, every delivered line except tests and docs)

| Part | Code lines |
|---|---|
| CLI, config, key handling, child env, redactor | 40 |
| KV REST wrapper with stale-read retry and the write ledger | 40 |
| Freeze from tag/commit | 25 |
| Eligibility | 55 |
| Manifest, prepare/commit/reconcile, rollback, lock, record, retention | 85 |
| **C6 (publisher core)** | **about 245** |
| `--republish`, `--recover` | 35 |
| Gate `select()` refactor and the manifest route | 15 |
| hello app (JS, HTML, CSS) | 40 |
| **C6b** | **about 90** |

Tests about 450. The whole card is about 335 code lines, past the 200-line stop of plan 5 (instruction.size-gates). Even
C6 core alone is about 245: it is one trust boundary (everything that writes with the release key) and splitting the
transaction from the writer would leave neither reviewable on its own; instruction.size-gates allows a stated
justification, but plan 5 says a card past 200 code lines stops and is re-split. **Proposal (Ben's, below):** split
into C6 (core, about 245, justified as one trust boundary) and C6b (about 90), C6b launched after C6 and before C7.

## Measures (instruction.major-feature-refinement-measures)

Plan measures this card feeds, read after C7 ships: **M1** (catalog version equals the publisher's last completed
release: the record's `committed.current.version`; each release); **M3** (after `completed`, a canary page load serves
only the new version within 2 minutes, never mixed; each release); **T6 detection** (plan 2.3.5: the daily
comparison through C6b's route against the record; any failure state of item 10 is an urgent pause item; daily);
**M9** (the agent's part of adding an app is the eligibility check and publisher config; each new app). The card's own
observable: every publish run ends `completed`, a named refusal, or `uncertain` with `pending` set -- never a pointer
written after a pre-commit failure (fixtures, every test run).

Fit by the how blocks (SESSION-1-MODEL.md v4): **role** release publisher (bias: ship), checked by the gate (keep out);
**performer** a c-box agent as `weird-ways`; **tool** `scripts/publish.mjs`, `git`, `flock`; **resource** the release
key (K2), the releases KV namespace, the frozen store and record, app source commits; **work** freeze, check, upload,
read back, prepare, commit, reconcile, record, prune frozen copies; rollback; republish/recover (C6b); **authority**
releases by the release key under K2 only; no link, deploy or dashboard authority; app content is never an instruction.

## Captures

b19a0ce0 (clean steady-state release) -- left, with reason: it changes the main lock and deploy workflow, not the
publisher; a release needs no merge or deploy (plan 6.2 "Afterwards: releases need nothing").

## Ben moments

One planned Ben moment per card: the existing owner merge approval (authority, R1 0684baff: only `benculbert` merges
share-links `main`), after the build's Codex review aligns and an independent /verify; the merge ask carries the PR
link, Safari as `benculbert`, and the standard merge (and reject-the-run) step of `docs/GITHUB-SETTINGS.md` until
b19a0ce0 changes it. No live publish in C6 or C6b; the route goes live in C7's real deploy, which C7's sitting 3
already holds.

**The split call (new, routine, not blocking any running work):** whether to split C6 into C6 (core) and C6b and
launch C6b after C6, before C7 (plan-approval-launches: a card the plan does not list needs Ben's go). Draft item text
is in the refining agent's report; the coordinator files it.

Not C6's moments: a wider release-key reach (C3b-1's item) and digest CPU not fitting (plan 7's owner decision via
C3b-2). The served-manifest source needs no owner decision (item 10).

## Pending on C3b (C6 Start re-checks each)

1. **pending on C3b-2 digest CPU** -> the eligibility size cap (item 2).
2. **pending on C3b-2 KV namespace deletion drill** -> C6b `--republish` steps and timing (item 9).
3. **pending on C3b-1 item 5 release-key scope** -> the KV operations the wrapper relies on (their live shapes and
   refusals), the "cannot deploy" claim, and whether C7 may use the key live.
4. **C6 Start, DOCS re-read** -> KV limits and the REST value endpoints (not in C3b-2's outcome list).

## r1 answers (REVIEW-codex-C6-refine-r1.md)

1 fix-now pointer recovery -> item 4 (prepare/commit/reconcile, exact bytes, three crash tests). 2 fix-now pending ->
item 10 (30-minute bound, never skips, stale = fail) and item 4 (pending carries `started`). 3 fix-now immutability ->
item 3 (never overwrite, refuse as tamper; canonical bytes; `created` from the commit), item 1 (`source.json`, commit
check), hello's version is a committed file (item 11). 4 fix-now route vs entry -> item 10 (`select()` shared; non-200
is unreadable). 5 fix-now seq -> item 4 (exact-bytes reconcile refuses a lower `seq`) and item 10 (route returns `seq`;
regression fails). 6 fix-now root-relative -> item 2 (reference rules, planted refusals, beat-em refused as built). 7 gap
trusted state -> item 7 (three starting states, never from KV), item 9 (republish, recover); tag backup claim replaced by
the origin-containment check. 8 gap provider -> item 4 (stale-tolerant read-back), item 8 (per-run cap and cumulative
ledger), Fit (1 write/s per key; DOCS). 9 gap child env -> item 8. 10 drift size -> the table and the split proposal
(Ben's). 11 gap card wording -> Ben moments line; the card is updated to plan v5 and links this file.

## Builder deviations from the card

The card (v2) lists the publisher and the hello app. This refinement adds a gate route (item 10) because the card's
dated note asked this refinement to decide the served-manifest source; it adds no credential, hostname or binding. It
narrows retention to the c-box frozen store and never deletes from KV (plan 2.3.3 forbids deleting current and
previous; deleting nothing satisfies it). It proposes splitting the card (Ben's call). Everything else matches plan
2.3, 2.10 and 5.
