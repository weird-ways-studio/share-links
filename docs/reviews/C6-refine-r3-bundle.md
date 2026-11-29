# Codex review bundle: C6 refinement, round 3 (recheck)

Round 3 on the same submission. Section R2 is your round-2 review, verbatim; section A is refinement v3, verbatim
(its "v3 changes" paragraph and "r2 answers" section map each r2 finding to its fix). Recheck: for each open r2
finding (R1-1, R1-3, R1-7, R1-8, R1-10, R1-11, new 1-3) say resolved or still open, with the reason; review the
wording changed since r2 (items 1, 3-10, Expected size, Ben moments, Measures, P7/P9) and its consequential effects for
new fix-now findings. Same classes and standard as before; sections B-D (card as first read, plan excerpts, code) are
in your round-1 bundle and unchanged, except that the card has been updated (section B3 below). End with exactly one
line: "Ready to mark Defined: yes" or "Ready to mark Defined: no" (assume the owner's split decision is taken before
the build; say whether anything else blocks).

## B3. The card now (Brain task 6753bda2, version 3; status request)

Body: Kind: build. Epic ac2d3da0. Plan v5 sections 2.3, 2.7, 2.10, 5, 7. Delivers the publisher (freeze from a pushed tag, eligibility, deterministic blobs and manifests, stale-tolerant read-back, prepare/commit/reconcile pointer transaction, rollback, lock, record and retention, shared write ledger), recovery modes, the gate route /a/<app>/manifest, the hello app. Fixture-only. Full refinement: share-links refine/c6 docs/reviews/C6-refine-design.md. Size about 380 code lines in all, so the refinement proposes a three-way split (C6a ~90; C6 ~195; C6b ~95), which needs Ben. Needs: C1b, C3b-1, C3b-2. Codex review before Defined and before each merge ask.

Fields set on version 3: problem, outcome (summary of items 1-11 pointing to the design file), fit (how it runs, standards, threats P1-P11, size), captures (b19a0ce0 left with reason), ben_moments (per card one owner merge approval; the new routine split call with the named alternative of a bounded one-action exception to the 200-line stop; not C6's: release-key reach, digest CPU), pending_on_c3b (the four items plus the C7 tag-push question), refined_at_commit, review_files, next_action. Status remains request.

## R2. Your round-2 review (verbatim)

C6 is not ready to mark Defined. Several round-1 findings are resolved, but the transaction record, publication guarantees and checker transitions still need revision—even assuming the owner approves the split.

This recheck covers supplied sections A–D and the consequential effects of v2. I changed nothing. Provider documentation was rechecked; local commands could not start because sandbox initialization failed, so repository state, card updates and tests remain independently unverified.

1. **R1-1 — Still open, fix-now: pending state cannot yet reconstruct the completed record.**  
   **A.4, A.7:** Preparing before PUT addresses the original ordering problem. However, `pending` contains only `{pointer, started}`, whereas `committed` also requires trusted current/previous release metadata and source identity. “Move pending into committed” cannot produce that structure.

   Persist the complete intended committed state, or explicitly define reconstruction from verified local frozen files and source metadata. Reconciliation must work without the original invocation’s arguments and must never acquire trusted digests from KV.

   Also disambiguate read-back: the committed pointer is legitimate stale data during a pending transition, yet A.4 also says any different value refuses immediately. Specify which exact old pointer is retryable and which observations mean “another writer.”

   The crash fixtures must assert the complete resulting record, subsequent digest comparison and usable rollback—not merely pointer equality.

2. **R1-2 — Resolved: pending no longer disables comparison indefinitely.**  
   **A.10:** An observable start time, continued comparison and a named stale-transaction failure address the original finding. The acceptance conditions inside that window still have the new problems described below.

3. **R1-3 — Still open, fix-now: deterministic serialization is fixed; immutable version identity remains incomplete.**  
   **A.1, A.3, A.7:** Canonical serialization, commit-derived `created`, committed version files and commit identity address those parts of r1.

   However, moved-tag detection relies on the frozen copy, which retention eventually prunes. After pruning, reuse of that version loses its local identity check. Retain a compact version-to-commit/tree/manifest identity independently of frozen-file retention.

   Also, a stale missing GET is not proof that an immutable key is absent. A subsequent PUT can replace an existing conflicting value; read-back then confirms the replacement rather than detecting it. Specify how unknown occupancy is handled without claiming atomic exclusion of another writer. Cloudflare documents eventual reads, and its PUT operation explicitly creates **or replaces** a value. [Consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/), [REST PUT](https://developers.cloudflare.com/api/resources/kv/subresources/namespaces/subresources/values/methods/update/).

   Add fixtures for a moved tag after frozen-copy pruning and a conflicting manifest hidden by a stale miss.

4. **R1-4 — Resolved: manifest and entry selection now share one contract.**  
   **A.10:** Shared `select(app)`, one pointer read, the previous-release fixture and non-200 assets becoming `unreadable` address the original finding. The escalation policy needs the separate correction below.

5. **R1-5 — Resolved: unchanged-version sequence regression is explicitly checked.**  
   **A.4, A.10:** Exact pointer reconciliation and comparison of observed sequence against committed sequence cover the requested fixture. This does not yet establish that every relevant pointer change is detected; see the new checker finding below.

6. **R1-6 — Resolved: the named root-relative and escaping references are refused.**  
   **A.2:** The bounded reference checks, planted refusals and explicit rejection of Beat-em’s current output address r1. The limitation concerning computed JavaScript references is honestly retained. This remains a usefulness tripwire, with the stated evidence limits.

7. **R1-7 — Still open, refinement gap: durable recovery identity and sequence authority remain incomplete.**  
   **A.1, A.7, A.9:** Explicit initialization states, refusal to reconstruct content authority from KV, and separate recovery modes improve the contract.

   Origin-branch containment at publication time does not establish durable recovery of the tag or the version-to-commit mapping. A branch can subsequently move or disappear, and the local mapping is explicitly outside backup coverage. Name the durable recovery reference and evidence, or leave that recovery claim pending.

   For `--recover`, choosing a sequence above one eventually consistent observation cannot establish that it exceeds the latest stored sequence. Specify this limitation and the safe response, including malformed pointers and sequence exhaustion. Recovery must not silently promise a trusted monotonic history that the surviving evidence cannot establish.

8. **R1-8 — Still open, refinement gap: accounting and retry semantics need operational boundaries.**  
   **A.4, A.8:** A bounded read-back wait is a sound refusal deadline; it must not become a claimed provider propagation guarantee. Cloudflare allows visibility delays beyond 60 seconds. [Consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/).

   The cumulative ledger is the right addition, but specify that concurrent publishers for different apps cannot over-reserve or lose accounting updates. Charge or reserve before requests can escape accounting through a crash or lost response; include reconciliation writes and UTC rollover. Per-app locks alone do not protect a shared daily ledger.

   Likewise, the one-second spacing must cover rapid reruns and shared blob keys across apps. Clarify how “a failed write is never retried in a loop” coexists with reconciliation after a lost response.

   Describe 800 as this publisher’s budget, rather than proof of remaining account-wide capacity. Provider limits and accounting also include other clients’ operations. [Limits](https://developers.cloudflare.com/kv/platform/limits/), [Usage accounting](https://developers.cloudflare.com/kv/platform/pricing/).

9. **R1-9 — Resolved at refinement level: child credential inheritance is explicitly addressed.**  
   **A.8:** Environment deletion, explicit child environments and a test through the actual spawn helper meet the requested contract. Ensure that test includes the chosen lock-launch path: an outer `flock … node …` wrapper must not inherit the token before Node removes it.

10. **R1-10 — Still open, drift: the proposed split does not itself satisfy the size stop.**  
    **Expected size; C plan size note:** Counting every delivered file resolves the dishonest exclusion. Separating recovery, observation and hello from the core is a reasonable scope proposal.

    But C6 remains approximately 245 lines. Plan v5 says: **“any card that grows past 200 lines of code (tests excluded) stops and is re-split.”** A justification under `instruction.size-gates` v3 does not, by itself, change that approved plan condition.

    The owner must explicitly approve the bounded departure for the 245-line core, alongside the split and C6b launch, or receive a split whose cards meet the limit. “One trust boundary” supports reviewing the integrated writer together; it does not establish that source freezing and eligibility cannot be delivered separately. Recovery modes also write with the same key, so the proposed cards already divide that boundary.

11. **R1-11 — Still open, refinement gap: canonical alignment is asserted but not evidenced by this bundle.**  
    **A versus B:** A’s Ben-moments wording is corrected. Supplied B still says plan v3, approximately 180 lines and “Ben moments: none,” while A claims the card was updated.

    Before Defined, the canonical card must incorporate or link the exact reviewed refinement and accurately describe scope, dependencies, size and owner moments. The supplied evidence does not establish that update.

The changed wording also introduces these findings:

1. **Fix-now — the checker can accept an untrusted pending release or conceal a changed current pointer.**  
   **A.7, A.10:** “Equal to the pending pointer also passes” supplies no trusted pending file set. Matching version and sequence must never exempt pending content from manifest and asset-byte verification.

   Separately, the committed pass condition checks selected version, files and sequence, but omits returned `current`. For example, committed state is current A at sequence 10. A foreign pointer `{current:X, previous:A, seq:10}`, with X’s manifest unavailable, selects A. The listed pass condition succeeds despite the changed pointer.

   Define comparison against the exact expected pointer and trusted release snapshot for each accepted state. Return any additional pointer fields that comparison requires. Test both examples.

2. **Fix-now — ordinary propagation can trigger an urgent false alarm, while persistent fallback is downgraded.**  
   **A.10; Measures:** After local commitment advances to B, a serving location may still expose the old A pointer. With `pending` cleared, A.10 immediately reports regression or mismatch, although this can be normal propagation.

   Conversely, a new pointer selecting previous because its current manifest remains unreadable becomes routine only on the second consecutive day. That conflicts with the Measures statement that “any failure state of item 10 is an urgent pause item,” and can conceal a persistent failure to serve the committed release.

   Define a bounded, observable propagation state for exact known transitions, preserve M3’s two-minute measurement, and specify escalation after its deadline. Unknown content must still fail immediately. Include the checker running immediately after completion and persistent current-manifest unavailability.

3. **Refinement gap — the terminal-state observable contradicts pre-commit failure handling.**  
   **A.4.1; Measures:** An upload read-back timeout ends `uncertain` before pending is prepared, whereas Measures requires every uncertain outcome to have pending set.

   Give pre-pointer upload uncertainty its own named terminal result, or revise the state contract consistently. It must remain clear that no pointer write occurred.

The split is **correctly routed to the owner**: it changes the approved card division and introduces a card requiring launch authority. Calling it routine while C3b work continues is appropriate. It is **not yet a sufficient response to the size stop** unless the owner’s decision explicitly covers the remaining 245-line departure. I have not independently verified that a decision item was filed.

**What it means:** The served-manifest route remains a sound choice within the described authority, and the fixture-only boundary is preserved. Assuming the owner settles the split before building, the technical and canonical-contract findings above still block Defined. Explicit C3b Start prerequisites can remain pending as described; they are not the reason for this verdict.

Ready to mark Defined: no
## A. Refinement v3 (verbatim)

# C6 refinement -- the release publisher (v3, after Codex r2; not built)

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

**v3 changes (Codex r2: 4 fix-now, 4 gaps, 1 drift; answers in "r2 answers"):** `pending` holds the full intended
committed state; exact-bytes reconcile with one named retryable value; a never-pruned version identity ledger and an
honest "never write different bytes" rule (KV PUT replaces); the pushed tag as the durable recovery reference; recovery
states what it cannot establish and reports itself urgent; a locked, reserve-before-send shared write ledger with
per-key spacing; the lock taken inside the publisher; the checker compares the whole pointer and a trusted snapshot in
three named states (S1 steady, S2 publishing, S3 propagating, each bounded) and fails at once otherwise; named terminal
results; and a **three-way split** so every card meets the 200-line stop: **C6a** (freeze and eligibility, no key),
**C6** (the writer: everything that writes with the release key in an ordinary publish), **C6b** (recovery modes, the
manifest route, hello). The split needs Ben (new card launches).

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

Each item is tagged with its proposed card: **[C6a]** items 1-2, **[C6]** items 3-8, **[C6b]** items 9-11 (if Ben
approves the split; otherwise the card stops at 200 code lines per plan 5 and the split question stays open).

1. **Freeze from a pushed tag, never the working tree. [C6a]** `publish <app> <version>` builds nothing; the app's own
   build has run and its output is committed. It requires a git tag `share/<app>/<version>` that exists **on the app
   repository's `origin`** (`git ls-remote`) and locally at the same commit -- the pushed tag is the durable recovery
   reference, since the c-box state is not backed up -- and copies exactly the files of the configured output
   directory in that commit's tree (`git ls-tree -r`, `git cat-file`; never the checkout) into the frozen store
   `<state>/frozen/<app>/<version>/`. Nothing is transformed: an app that shows its version carries it in a committed
   file. **Version identity ledger:** `<state>/versions/<app>.jsonl`, append-only and never pruned, one line per version
   ever published: `{version, commit, tree, manifest_sha256}`; a version already in the ledger with any different field
   is refused (a moved tag is caught even after its frozen copy is pruned). Whether agents may push `share/*` tags to the
   share-links origin under its tag ruleset is **pending on C7** (hello is the first app; a dated note goes to C7).
   Evidence: tests -- a dirty working tree changes nothing; a tag missing on origin, a moved tag (including after the
   frozen copy is pruned), and a reused version are refused.
2. **Eligibility check (plan 2.10), on the frozen files before any write. [C6a]** Refuses unless: `index.html` exists; every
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
3. **Deterministic objects; the publisher never writes different bytes to a key. [C6]** The manifest is
   `{"version","created","files":{path:{"sha256","size"}}}` exactly as `REFINE-C1b.md` defines and
   `src/serve.mjs validManifest` accepts, serialized canonically (keys sorted, no whitespace), with `created` = the
   source commit's committer time in ms, so a rerun produces the same bytes. A blob key is the SHA-256 of its bytes, so
   it has exactly one correct value; a manifest key's one correct value is the one the version ledger fixes. **What
   "never overwritten" means here, honestly:** KV PUT creates **or replaces** (DOCS) and a GET miss can be stale, so
   the publisher cannot atomically exclude another writer; it guarantees only that it never writes bytes to a key other
   than that key's single trusted value. A read that returns *different* bytes is refused and reported as a possible
   tamper (urgent, for the coordinator), with no repair path in C6; a conflicting value hidden by a stale miss may be
   replaced by the trusted value (the only write the publisher can make), and whatever is actually served is caught by
   the daily comparison (item 10). Evidence: canonical-bytes and rerun tests; a conflicting manifest visible to a read
   is refused; a conflicting manifest hidden by a stale miss ends with the trusted bytes stored and no other write.
4. **Write order, read-back and the pointer transaction (plan 2.3.1). [C6]** Under the app lock (item 6):
   1. **Upload:** each distinct blob that is not already known-good (read first), then the manifest; read each back.
      **The read-back wait is a refusal deadline, not a propagation guarantee** (DOCS: visibility can take longer than
      60 s): a missing or old value is retried with backoff for up to 60 s; a *different* value is refused at once;
      still missing at the deadline ends the run **`upload-uncertain`** -- no pointer was written, `pending` is not set,
      and a rerun repeats the uploads (same bytes).
   2. **Prepare:** compute the full intended committed state `{pointer, current:{version,files,commit},
      previous:{version,files,commit}|null}` from the local frozen files, the version ledger and the committed record
      only (never from KV) and write it into the record as `pending` = `{state, started}` (atomic write then rename)
      **before** the PUT. Reconcile needs nothing from the original invocation.
   3. **Commit:** PUT the pointer bytes; read back (same deadline). Equal -> the record's `prior` := the old committed
      pointer, `committed` := `pending.state`, `pending` := null, `completed` := now. A failure during or after the PUT
      (a lost response, a failed read-back, the process dying) ends **`pointer-uncertain`** with `pending` set.
   4. **Reconcile, on every start under the lock, before anything else:** with `pending` set, read the stored pointer.
      Exactly the pending pointer bytes -> finish step 3. Exactly the committed pointer bytes (the old value; legitimate,
      possibly stale) -> one re-PUT of the pending bytes in this run, then step 3. Absent while a committed pointer exists
      -> refuse ("store reset: use the republish path"). Anything else -> refuse, "another writer", urgent for the
      coordinator; the record is never rewritten from what KV holds. Without `pending`, the stored pointer must equal the
      committed bytes exactly (or be absent only in starting state (a)), else the same refusal.
   **Terminal results** of every run: `completed`; `refused <reason>`; `upload-uncertain` (no pointer write);
   `pointer-uncertain` (`pending` set). Evidence: fake-KV tests with a failure injected at every step and stale reads:
   no pointer write after any upload failure; a successful PUT with a lost response, a failed read-back and a death
   before the record update each reconcile, on rerun with no arguments beyond the app, to the same complete record, a
   passing item-10 comparison over the fake, and a usable rollback; a planted foreign pointer (including the same
   version with a lower `seq`, or a different `previous`) is refused; the published state is served by the real
   `createServe` over the eventually-consistent fake with no mixed release (C1b's randomized M3 test, now driven by the
   publisher).
5. **Rollback** `publish --rollback <app>`. [C6] A pointer transaction (item 4) to `{"current":<committed previous>,
   "previous":null,"seq":+1}` -- the bad version is never `previous` (C1b r1 finding 2) -- after reading back the
   previous version's manifest and every blob. Refused when there is no previous. Evidence: rollback never names the bad
   version and goes through prepare/commit/reconcile.
6. **One publisher per app. [C6]** An exclusive, non-blocking advisory lock on `<state>/locks/<app>.lock`, taken
   **inside** the publisher after it has removed the key from its environment (a `flock` child spawned through the
   allowlist-environment helper holding the lock's file descriptor, or an equivalent the build chooses; never an outer
   `flock ... node` wrapper that would see the key first), released by the OS when the process dies. A second run for
   the same app refuses at once and writes nothing (test; the child-environment test covers this lock path).
7. **The trusted record, its starting states, retention. [C6]** `<state>/record/<app>.json` =
   `{"app","committed":{pointer,current,previous}|null,"prior":<pointer bytes>|null,"pending":{state,started}|null,"completed":<ms>}`,
   atomic writes. Its `{app, version, files}` for current is the `record` shape `compareDigests` and `probe` take.
   **Starting states:** (a) `publish --init <app>`: no record and no stored pointer -> an empty record; the first
   publish writes `seq` 1 with `previous` null. (b) A record and an exactly matching stored pointer -> ordinary
   publish. (c) No record but a stored pointer, or a damaged record -> refused; the record is never reconstructed
   from KV. Recovery from (c) and from a deleted namespace is C6b (item 9). `<state>` defaults to
   `~/.local/state/share-links/` (0700); the record, ledgers and frozen store are **not** in the nightly backup; the
   durable reference is each release's pushed tag (item 1). Retention: the frozen store keeps current, previous and the
   last three releases per app, pruned only after `completed`; the version ledger is never pruned; **nothing is ever
   deleted from KV** (a test asserts the KV wrapper has no DELETE). Evidence: record shape, atomic write, the three
   starting states, pruning.
8. **Credential handling, quotas and identifiers. [C6]** The release key comes from the caller's environment (the
   checker's `CF_DISCOVERY_TOKEN` pattern; the public code never names where it is stored); the first thing the
   publisher does is copy it into a constant and delete it from `process.env`; every child process (`git`, the lock) is
   spawned through one helper with an allowlist environment (`PATH`, `HOME`, `LANG`, `GIT_*`). The key goes only into
   an `Authorization` header, never argv, a file, a log line or an error; every message passes a redactor (key, account
   id, namespace id, 32-hex shapes) tested on the returned text; a test spawns children through the helper, including
   the lock, and asserts no key in their environment.
   **This publisher's write budget** (not a claim about the account's remaining capacity -- other clients count too):
   a per-run cap (a release needing more than 200 writes is refused before any write) and a shared daily ledger
   `<state>/writes.json` for every app and mode (publish, rollback, republish, recover, reconcile re-PUTs), updated
   under its own lock `<state>/locks/ledger.lock` so concurrent publishers of different apps cannot over-reserve or lose
   an update; each write is **reserved before the request is sent** (a crash or lost response still counts it), by
   the UTC day of the reservation, refusing at 800 of the Free plan's 1,000 a day (DOCS). The same ledger keeps each
   key's last write time and spaces writes to the same key at least 1 s apart across runs and apps (DOCS: one write per
   second per key; blobs can be shared by apps). "Never retried in a loop" means: a failed write ends the run; the only
   repeat is reconcile's single re-PUT of identical pending bytes, once per run. Account and namespace ids come from a
   c-box config file outside the repository (0600); C6 commits no identifier; before C7 first uses a live namespace id it
   goes on studio-os `hooks/public-repo-deny/share-links.txt` (a go-live merge, Ben's yes, C7's). Evidence: redaction,
   child-environment, concurrent-ledger (two apps racing at the limit), reserve-before-send, UTC rollover and same-key
   spacing tests; `history-scan` and `public_repo_guard --all` PASS.

9. **Recovery modes. [C6b]** `publish --republish <app>` (after a namespace deletion: pointer absent, record present):
   re-uploads committed current and previous from the frozen store, each re-checked against the record's digests, then a
   pointer transaction with `seq` = committed seq + 1. `publish --recover <app> <version>` (record lost or damaged):
   freezes the version from its pushed tag (item 1), writes the release with `previous` null and starts a fresh record
   and ledger entry; contents and selection never come from KV. **What recovery cannot establish, stated:** the
   `seq` it writes is one above the highest well-formed `seq` it observes (a malformed or absent pointer counts as 0,
   and is reported); KV reads are eventually consistent, so this cannot prove the new `seq` exceeds every stored value,
   and the pointer history before the recovery is untrusted. The safe response: a recovery is always reported to the
   coordinator as an urgent item ("publisher record rebuilt; history before <time> unverified"), and the item-10
   comparison afterwards judges only against the new record. A `seq` at `Number.MAX_SAFE_INTEGER` is refused. The drill
   steps and timing are **pending on C3b-2** (namespace deletion and redeploy). Evidence: fixtures for both modes,
   including a hostile stored pointer whose content recovery ignores, a malformed pointer, and the exhaustion refusal.
10. **Served-manifest live source, decided here: a gate route, no new credential. [C6b]** In `src/serve.mjs` the
    entry's selection becomes one function `select(app)` (one pointer read; current if its manifest is readable and
    valid, else previous, else none), used by the entry and by a new `GET /a/<app>/manifest`, authorized exactly like
    `/a/<app>/version` (C1a cookie or link; never an open; full header set), answering
    `{"pointer":{current,previous,seq},"selected":<version>,"files":{...}}` or the incomplete page. The checker (wired
    in C7, with the canary links the owner approved for it, K3 1b97cd85) compares the **whole pointer exactly** and the
    selected release's files and served bytes against a **trusted snapshot from the record**, in exactly one of these
    accepted states:
    - **S1 steady:** pointer = committed pointer; selected = committed current; files and bytes = committed current's
      trusted snapshot -> pass.
    - **S2 publishing:** `pending` set and younger than 30 minutes; pointer = pending pointer; selected = pending
      current; files and bytes = pending current's trusted snapshot (from `pending.state`, built locally) -> pass.
      Equal to the committed pointer while pending -> S1 rules.
    - **S3 propagating:** within 10 minutes after `completed`: pointer = `prior` exactly with the prior current's
      trusted snapshot (old pointer still visible at this location), or pointer = committed with selected = committed
      previous and its trusted snapshot (new current's manifest not yet visible) -> pass, labelled `propagating`.
    - **Everything else fails at once, urgent (pause the app):** any other pointer (another version, a lower or higher
      `seq`, a different `previous` or `current` even when the selected release still matches), any file or byte not
      equal to the trusted snapshot of the state claimed, `pending` older than 30 minutes ("stale publish transaction"),
      and S3's conditions persisting past 10 minutes ("committed release not served"). A non-200 asset answer is
      `unreadable`, never hashed as release bytes; `unreadable` is non-clean and follows the C3b-1 timer's routine rule.
    The comparison never skips; M3's own two-minute measurement (C7) is separate and starts at `completed`. Rejected
    alternatives: (b) a narrower read-only KV key -- a new credential, Ben's call (instruction.credential-vault-tier),
    and it reads the central store, not what is served; (c) the checker using the release key -- a new, unattended
    reader of a key that can write releases ("when in doubt, it does not qualify", instruction.compliant-different-path);
    (d) the record alone -- cannot see what is served. The route shows a link holder only the pointer and digests of
    files that link holder can already fetch. Evidence (fixtures): route tests (authorized, refused, incomplete, one
    pointer read, the entry's selection when current's manifest is missing and previous is valid, the header set);
    comparison tests over the KV fake for S1-S3 and every failure, including r2's two examples (an untrusted pending
    file set; a foreign `{current:X, previous:A, seq:10}` that still selects A) and a checker run immediately after
    `completed`. C7 wires it into the checker (dated note added to C7 f4671293 at this card's close).
11. **The "hello" app. [C6b]** `apps/hello/`: `index.html`, `app.js`, `style.css`, `version.txt`, a small PNG -- shows its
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
- **P7 tampered source** -> past pushed-tag freezing and the never-pruned version ledger -> harm: unreviewed bytes.
- **P8 the manifest route leaks** -> past `/version`-equal authorization and a fixed answer shape -> harm: none beyond
  digests a link holder can compute.
- **P9 false green or false alarm** -> past the never-skipping comparison against trusted snapshots, the bounded S2
  and S3 states -> harm: a needless pause within 10 minutes of a publish at worst; an unknown pointer is never accepted.
- **P10 quota exhausted mid-publish** -> past the per-run cap, the daily ledger, stop-before-pointer.
- **P11 lost record** -> past refusal of state (c) and C6b's `--recover` that never trusts KV content.
- Not reachable here: spending (Workers Free has no billing), minting, reading any studio service. "Cannot deploy" with
  the release key is **pending on C3b-1 item 5**.

### Expected size (every delivered line except tests and docs; re-estimated after r2)

| Card | Part | Code lines |
|---|---|---|
| C6a | freeze from a pushed tag, version identity ledger | 35 |
| C6a | eligibility | 55 |
| | **C6a total (no release key)** | **about 90** |
| C6 | CLI, config, key handling, child-env helper, redactor | 40 |
| C6 | KV REST wrapper, stale-read deadline, shared write ledger with its lock and per-key spacing | 55 |
| C6 | canonical manifest, prepare/commit/reconcile, terminal results, rollback, app lock, record, retention | 100 |
| | **C6 total** | **about 195** |
| C6b | `--republish`, `--recover` | 40 |
| C6b | gate `select()` refactor and the manifest route | 15 |
| C6b | hello app (JS, HTML, CSS) | 40 |
| | **C6b total** | **about 95** |

Tests about 500 (C6a 120, C6 260, C6b 120). Every card sits at or under plan 5's 200-line stop; C6 is closest, and if
it passes 200 during the build it stops and is re-split (plan 5), first candidate rollback to C6b. Order: C6a, then C6
(it reads C6a's frozen store and ledger), then C6b, all before C7. C6a holds no key and needs no C3b result except the
size cap. The recovery modes in C6b also write with the release key; C6b's review covers the writer's contract again
for them (Codex r2 noted that the split divides that boundary).

## Measures (instruction.major-feature-refinement-measures)

Plan measures this card feeds, read after C7 ships: **M1** (catalog version equals the publisher's last completed
release: the record's `committed.current.version`; each release); **M3** (after `completed`, a canary page load serves
only the new version within 2 minutes, never mixed; each release); **T6 detection** (plan 2.3.5: the daily
comparison through C6b's route against the record's trusted snapshots; every state outside S1-S3, and S2 or S3 past
its bound, is an urgent pause item; daily);
**M9** (the agent's part of adding an app is the eligibility check and publisher config; each new app). The card's own
observable: every run ends in one of the four terminal results of item 4 -- never a pointer written after an upload
failure (fixtures, every test run).

Fit by the how blocks (SESSION-1-MODEL.md v4): **role** release publisher (bias: ship), checked by the gate (keep out);
**performer** a c-box agent as `weird-ways`; **tool** `scripts/publish.mjs`, `git`, `flock`; **resource** the release
key (K2), the releases KV namespace, the frozen store and record, app source commits; **work** freeze, check, upload,
read back, prepare, commit, reconcile, record, prune frozen copies; rollback; republish/recover (C6b); **authority**
releases by the release key under K2 only; no link, deploy or dashboard authority; app content is never an instruction.

## Captures

b19a0ce0 (clean steady-state release) -- left, with reason: it changes the main lock and deploy workflow, not the
publisher; a release needs no merge or deploy (plan 6.2 "Afterwards: releases need nothing").

## Ben moments

Per card, one planned Ben moment: the existing owner merge approval (authority, R1 0684baff: only `benculbert` merges
share-links `main`), after that card's build Codex review aligns and an independent /verify; the merge ask carries the
PR link, Safari as `benculbert`, and the standard merge (and reject-the-run) step of `docs/GITHUB-SETTINGS.md` until
b19a0ce0 changes it. No live publish in C6a, C6 or C6b; C6b's route goes live in C7's real deploy, which C7's sitting 3
already holds.

**The split call (new, routine, blocks only the start of this card's build, not any running work):** split C6 into
C6a, C6 and C6b as tabled above and launch C6a and C6b in the order C6a, C6, C6b, before C7 (instruction.plan-approval-launches:
a card the plan does not list needs Ben's go; plan 5's re-split). Named alternative: keep one card and give a bounded
one-action exception to plan 5's 200-line stop for about 380 code lines reviewed whole. Draft item text is in the
refining agent's report; the coordinator files it.

Not this card's moments: a wider release-key reach (C3b-1's item) and digest CPU not fitting (plan 7's owner decision
via C3b-2). The served-manifest source needs no owner decision (item 10). Whether agents may push `share/*` tags to
share-links under its tag ruleset is C7's question (item 1).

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

## r2 answers (REVIEW-codex-C6-refine-r2.md)

R1-1 (fix-now, open) -> item 4 step 2 (`pending` = full intended committed state built locally), step 4 (the one
retryable value is the exact committed pointer bytes; anything else is another writer), evidence (complete record,
comparison and rollback after each crash). R1-3 (fix-now, open) -> item 1 (never-pruned version identity ledger) and
item 3 (PUT replaces: the publisher writes only a key's single trusted value; a visible conflict refuses; the stale-miss
case and its fixture). R1-7 (gap) -> item 1 (pushed tag on origin as the durable reference, `ls-remote` evidence) and
item 9 (what recovery cannot establish; malformed pointers; exhaustion; urgent report). R1-8 (gap) -> item 4 step 1
(deadline, not guarantee) and item 8 (this publisher's budget; locked shared ledger; reserve before send; UTC day;
reconcile re-PUTs charged; per-key spacing across apps; the one permitted repeat). R1-9 -> item 6 (lock inside the
publisher, never an outer wrapper). R1-10 (drift) -> three-way split, every card at or under 200, or the named
exception, both Ben's. R1-11 (gap) -> the card is updated to v5 with this file linked before the round-3 recheck
(evidence: its Brain version in the round-3 bundle). New 1 (fix-now) -> item 10 (whole pointer compared exactly;
trusted snapshot per state; both examples as fixtures). New 2 (fix-now) -> item 10 S3 (bounded propagation for the
exact prior pointer and for the committed pointer selecting previous; urgent after 10 minutes; M3 separate). New 3
(gap) -> item 4 terminal results (`upload-uncertain` distinct from `pointer-uncertain`).

## Builder deviations from the card

The card (v2) lists the publisher and the hello app. This refinement adds a gate route (item 10) because the card's
dated note asked this refinement to decide the served-manifest source; it adds no credential, hostname or binding. It
narrows retention to the c-box frozen store and never deletes from KV (plan 2.3.3 forbids deleting current and
previous; deleting nothing satisfies it). It proposes splitting the card three ways (Ben's call). Everything else matches plan
2.3, 2.10 and 5.
