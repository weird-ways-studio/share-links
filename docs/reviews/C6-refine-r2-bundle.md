# Codex review bundle: C6 refinement, round 2 (recheck)

You reviewed the C6 refinement in round 1 (your review is section R1 below, verbatim). The refinement was revised to
v2 (section A, verbatim; its "r1 answers" section maps each finding to its fix). This is a recheck: for each r1
finding say resolved or still open, with the reason; review all wording changed since r1 (most of section A) and the
consequential effects of the changes for new fix-now findings. Use the same classes (fix-now, later, drift, refinement
gap) and the same standard and sources as round 1 (sections B-D are unchanged from round 1). Also answer: is the split
proposal (C6 core about 245 code lines justified as one trust boundary, plus C6b) a sound response to the size stop,
and is it correctly routed to the owner? End with exactly one line: "Ready to mark Defined: yes" or "Ready to mark
Defined: no" (assume the owner's split decision will be taken before the build; say whether anything else blocks).

## R1. Your round-1 review (verbatim)

C6 is not ready to mark Defined. The served-manifest route is a sound choice within the authority described; publication recovery, monitoring and several contracts need tightening.

This is a review of supplied sections A–D, supplemented by provider documentation. I changed nothing. Local commands could not start because the sandbox failed to initialize, so I independently verified no repository state or tests.

1. **Fix-now — interrupted pointer writes are not recoverable as specified.**  
   **A.3–6:** A pointer PUT can succeed, followed by a failed read-back or a crash before the local record advances. On rerun, the stored pointer then appears to be “another writer.” The promised idempotent recovery fails.

   Define reconciliation under the app lock: persist the intended transition before PUT, recognize that exact transition after interruption, and distinguish it from an unrelated pointer. Test a successful PUT whose response is lost, failed pointer read-back, and process death before the final record update. Qualify “stops before the pointer”: failures before commitment prevent a pointer write; failures during commitment can leave its outcome uncertain.

2. **Fix-now — `pending` can disable detection indefinitely.**  
   **A.6–7, P9:** The checker skips comparison whenever `pending` is set, with no expiry. A failed publish or crashed process can therefore suppress detection of a later hostile release indefinitely. The claimed bound “outside the window any mismatch fails” does not hold.

   Give pending transactions an observable age and bounded lifetime. A stale or unresolved transaction must produce a named failure through the existing coordinator/timer path. Test abandoned pending state and a foreign release appearing while it remains set. The post-completion grace period must also leave M3’s two-minute measurement active.

3. **Fix-now — immutable publication has conflicting rules.**  
   **A.1, A.3, A.9; plan 2.3.1:** Writing an existing blob when its contents differ contradicts the plan’s explicit “never overwritten.” Refuse and report that conflict unless a separately authorized repair operation applies.

   Also specify a stable manifest `created` value and serialization across reruns; otherwise a retry after manifest upload can conflict with its own immutable version. Retain the source commit identity so a moved tag is detectable even when output bytes happen to match. Finally, reconcile “copies exactly that tree’s files” with baking the hello version **at freeze**: the version should already be in the tagged output, or the transformation must be explicitly defined.

4. **Fix-now — the manifest route does not yet describe what entry serving selects.**  
   **A.7 versus `serve.mjs entry()`:** Entry serving falls back to `previous` when the current manifest is unavailable. The proposed route returns the current manifest or the incomplete page. Those observations can disagree during ordinary propagation.

   Use the same release-selection logic for both paths, with one pointer read. Test current-manifest absence with a valid previous release. Define the checker adapter’s treatment of non-200 asset responses: hashing a normal 503 body as release bytes creates a false mismatch, while silently ignoring persistent unavailability misses a broken release.

5. **Fix-now — sequence regression remains invisible to the checker.**  
   **A.4, A.7; plan 2.3.1:** The route returns version and files, and `compareDigests` compares those fields only. A pointer changed from sequence 10 to 9 with unchanged current version and files passes. The publisher’s proposed refusal also misses this case because it rejects only a **greater** remote sequence or a different current version.

   Specify how the observed pointer sequence reaches the checker and how regression is reported. C6 can supply the required observation; C7 can wire it. Add the unchanged-version/lower-sequence fixture.

6. **Fix-now — the eligibility rules admit a plainly ineligible bundle.**  
   **A.2; plan 2.10:** `<script src="/app.js">` passes the listed checks but escapes `/a/<app>/v/<version>/`. Root-relative CSS URLs and imports have the same problem. CSP permits same-origin requests, so it does not repair this usefulness failure.

   Add refusal evidence for root-relative resource references and define the bounded checks used to establish prefix compatibility. Retain the honest statement that lexical scanning is a tripwire; it cannot establish arbitrary JavaScript’s entire behavior. The current evidence proves only the listed checks and hello’s navigation behavior.

7. **Refinement gap — bootstrap and recovery lack a trusted-state contract.**  
   **A.4, A.6, Fit rollback lever:** State initialization, a missing or damaged publisher record, and `--republish` after namespace deletion are unspecified. Ordinary pointer reconciliation encounters an absent pointer during namespace recovery; the refinement must explain why that is an expected recovery state rather than an ordinary publish opportunity.

   Define the permitted starting states and recovery behavior. Git tags can recover release files, but do not by themselves establish the trusted current/previous selection or sequence. Do not reconstruct that authority automatically from potentially attacker-written KV. The assertion that the nightly push preserves the required tags also needs evidence before recovery relies on it.

8. **Refinement gap — the provider contract needs stronger evidence and accounting.**  
   **A.3, Fit quotas, Pending 4–5:** The GET/PUT endpoint shapes are documented, but that alone establishes no immediate, authoritative central-read guarantee. Cloudflare documents eventual consistency and warns against assuming immediate visibility. Obtain the relevant C3b evidence or make stale-read behavior explicit in the publisher contract and fixtures. [Cloudflare KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/), [REST value operations](https://developers.cloudflare.com/api/resources/kv/subresources/namespaces/subresources/values/).

   Comparing one release’s writes against 500 is a **per-run cap**, not a daily budget across apps, retries, rollback and republish. Rename that claim or specify cumulative accounting. Include the documented same-key write-rate limit in rapid rerun/rollback behavior. The published limits confirm 25 MiB values and the quoted Free daily allowances; they do not prove this deployment’s behavior. [KV limits](https://developers.cloudflare.com/kv/platform/limits/), [usage accounting](https://developers.cloudflare.com/kv/platform/pricing/).

9. **Refinement gap — credential evidence omits subprocess inheritance.**  
   **A.8:** Redaction tests cannot prove “never in … a child’s environment.” The publisher starts with the token in its environment and uses subprocesses for freezing and potentially locking.

   Specify removal or exclusion before spawning children, and test the environment received by a child. Keep token handling within the existing approved access; this needs no new credential.

10. **Drift — the size estimate excludes delivered code without an established exclusion.**  
    **Expected size:** The estimate excludes both tests **and hello’s files**, while the plan excludes tests. Hello is also the app intended for live publication in C7. Its functional code needs to be counted unless an existing convention clearly classifies it as an excluded fixture.

    Re-estimate the complete deliverable, including the recovery fixes. The forecast of 195 plus roughly 60 hello lines already raises a credible breach. Moving `--republish` into C7 is a proposed scope change, not an automatic escape from the gate; preserve the outcome and follow the required re-split authority.

11. **Refinement gap — the canonical card and Ben-moments wording need alignment.**  
    **B versus A:** The card still references plan v3 and says “Ben moments: none.” Section A requires an owner merge.

    Use: **“One planned Ben moment: the existing owner merge approval after review and independent verification; no live publish in C6.”** Link or incorporate the exact reviewed refinement on the card before marking Defined. The merge handoff must provide the concrete PR link and the required phone/login orientation when available.

On the three requested judgments:

1. **Served-manifest source:** **Sound and inside the authority described in the bundle**, subject to findings 4–5. Its risk is an additional authenticated route whose authorization and headers must be tested. The strongest alternative is a separate read-only KV credential, but that needs owner authorization and observes a different source. The proposed route adds no credential, binding or hostname and exposes information the authorized holder can already derive. It needs security review and the existing deployment approval, rather than a new credential decision.

2. **C3b dependencies:** **The pending subjects are appropriate; unfinished dependencies alone need not prevent Defined.** CPU measurements, namespace recovery and actual key capabilities can remain explicit Start prerequisites. Documentation checks belong to C6 Start rather than being attributed to C3b outcomes that do not contain them. However, first proving a capability in C7 is too late where C6’s implementation already depends on it. Also, Worker-script listing is an observed non-KV capability: describe it as observed, with its consequences unresolved, rather than continuing to call the key “KV only.” None of this authorizes widening access.

3. **Ben moments:** **Substantively close, but incorrectly labeled.** Fixture implementation needs no new owner action; owner merge remains one planned moment, and live deployment remains C7’s existing moment. Any materially changed credential residual or digest-design decision belongs to its existing C3b owner item. These dependencies do not create another C6 sitting by themselves.

The refinement covers the required sections and correctly preserves fixture-only scope. Its failure and recovery contracts need revision before it is a reliable build brief.

Ready to mark Defined: no
## A. The refinement under review, v2 (docs/reviews/C6-refine-design.md, verbatim)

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
