# Codex review bundle: C6 refinement, round 4 (recheck)

Round 4 on the same submission (the last before the studio's four-round stop). Section R3 is your round-3 review,
verbatim; section A is refinement v4, verbatim (its "v4 changes" paragraph and "r3 answers" section map each r3 finding
to its fix). Recheck: for each of r3's three open fix-now findings say resolved or still open, with the reason; review
the wording changed since r3 (item 4 steps 2-4 and its evidence, item 7's record shape, item 10's accepted-states rule,
its evidence, Measures, P9) and its consequential effects for new fix-now findings. Same classes and standard as before
(sections B-D of round 1 unchanged; the card is version 3 as reported in round 3). End with exactly one line: "Ready to
mark Defined: yes" or "Ready to mark Defined: no" (assume the owner's split decision is taken before the build; say
whether anything else blocks).

## R3. Your round-3 review (verbatim)

C6 is still blocked from Defined, even assuming the owner approves the split. Seven round-2 findings are resolved; two remain open, and the changed record contract introduces one additional fix-now finding.

This reviews supplied refinement v3 and its consequential effects. I independently read Brain card `6753bda2`, version 3. Local commands failed during sandbox initialization, so repository contents and tests remain independently unverified. Nothing was changed.

| Finding | Verdict | Reason |
|---|---|---|
| **R1-1** | **Still open — fix-now** | Full `pending.state` fixes reconstruction, but first-publication reconciliation has no accepted absent-pointer transition. See 1 below. |
| **R1-3** | **Resolved** | The never-pruned identity ledger covers pruning; item 3 explicitly acknowledges replacement after a stale miss and limits the guarantee to writing trusted bytes. This matches [Cloudflare’s documented write semantics](https://developers.cloudflare.com/kv/api/write-key-value-pairs/). |
| **R1-7** | **Resolved at refinement level** | The pushed tag is now the named recovery reference. Recovery explicitly disclaims trusted historical sequence continuity, reports that limitation urgently, and handles malformed pointers and exhaustion. Tag-push authority remains an explicit C7 prerequisite. |
| **R1-8** | **Resolved at refinement level** | The contract now names a refusal deadline, shared ledger locking, reservation before sending, cross-run spacing, rollover, reconciliation accounting and a publisher-only budget. The stated limits match [Cloudflare’s limits](https://developers.cloudflare.com/kv/platform/limits/). |
| **R1-10** | **Resolved, assuming the stipulated owner decision** | The proposed cards are approximately 90/195/95 lines, with an explicit stop if actual size exceeds 200. The estimate remains subject to build evidence. |
| **R1-11** | **Resolved** | Independently retrieved canonical card v3 names plan commit `159919e`, links refinement v3 at `4f69553`, and includes the revised scope, dependencies, size and owner moments. |
| **R2 new 1** | **Resolved for its original examples** | Whole-pointer equality and locally trusted pending snapshots reject both examples. The added S3 state has a separate snapshot problem; see 3 below. |
| **R2 new 2** | **Still open — fix-now** | S3 handles fallback after completion, but the same legitimate fallback fails during S2. Escalation wording also remains inconsistent. See 2 below. |
| **R2 new 3** | **Resolved** | `upload-uncertain` explicitly means no pointer write and no pending transaction; `pointer-uncertain` requires pending state. Measures now refers to those distinct results. |

1. **R1-1 — first-publication interruption cannot reconcile.**  
   **Items 4.4 and 7:** Start with an initialized empty record, prepare the first publication, then die before the pointer PUT. On restart, `pending` exists, `committed` is null and the stored pointer is absent.

   Reconciliation accepts pending pointer bytes or committed pointer bytes. Absence is addressed only when a committed pointer exists; otherwise “Anything else” refuses as another writer. There are no committed pointer bytes to match here.

   Define the initial transaction’s absent preimage explicitly. Test both death before the first PUT and a successful first PUT followed by a stale negative read. Recovery must preserve the complete trusted state and obey the write ledger. Negative lookups can be cached, so this case follows directly from [KV’s consistency model](https://developers.cloudflare.com/kv/concepts/how-kv-works/).

2. **R2 new 2 — ordinary fallback still causes an urgent false alarm during publishing.**  
   **Item 10, S2/S3:** Begin with committed A. Prepare and PUT `{current:B, previous:A, seq:2}`. Before the publisher updates its local committed record, a serving location sees that pointer but still cannot read B’s manifest, so shared `select()` returns A.

   This matches neither S1 nor S2: the pointer differs from committed A, while S2 requires selected B. S3 cannot recognize this pending transition because its committed pointer is still A. The checker therefore pauses the app for the same propagation condition that becomes acceptable immediately after local completion.

   Define bounded acceptance of the **exact pending pointer selecting its trusted previous snapshot**, with unchanged immediate failure for unknown pointers or mismatched content. Test the checker between pointer PUT and local completion, and after the deadline.

   Also reconcile the final `unreadable` sentence with Measures: non-200 assets follow the routine rule, while Measures makes every state outside S1–S3 urgent. State the intended exception and escalation explicitly.

3. **New — fix-now: S3 requires trusted prior data that rollback discards.**  
   **Items 4.3, 5, 7 and 10:** Suppose committed state is current B, previous A. Rollback completes with current A, previous null, and `prior` containing B’s old pointer bytes.

   S3 permits that prior pointer with B’s trusted snapshot. But the new record contains only A’s snapshot; `prior` stores pointer bytes alone. The frozen B directory is not the record snapshot that item 10 requires, and the contract defines no verified reconstruction path.

   Retain the full trusted prior state, or explicitly reconstruct its snapshot from retained local files validated against trusted identity metadata. This must survive interruption and remain available throughout S3.

   Add a publish-A → publish-B → rollback-A fixture: an exact stale B pointer verifies during S3, altered B bytes fail immediately, and persistent B selection fails after the deadline.

**What it means:** The split, canonical card alignment, accounting contract and explicit recovery limits address substantial round-2 concerns. The fixture-only boundary remains intact. The three transaction/checker findings above still block Defined independently of the owner’s split decision; the stated C3b prerequisites remain Start gates.

Ready to mark Defined: no
## A. Refinement v4 (verbatim)

# C6 refinement -- the release publisher (v4, after Codex r3; not built)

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

**v4 changes (Codex r3: 3 fix-now; answers in "r3 answers"):** every transaction records its exact preimage (including
"absent" for the first publish); the record keeps the full trusted prior state, not only its pointer bytes; the
checker's accepted states are one rule over three known trusted states (committed, pending, prior), each allowing its
current or its previous to be selected, with stated windows; `unreadable` observations are explicitly the routine
exception.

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
      only (never from KV) and write it into the record as `pending` = `{state, preimage, started}` (atomic write then
      rename) **before** the PUT, where `preimage` is the committed pointer bytes, or `absent` for an app's first
      publish. Reconcile needs nothing from the original invocation.
   3. **Commit:** PUT the pointer bytes; read back (same deadline). Equal -> in one atomic record write: `prior` := the
      whole old committed state (pointer and both trusted snapshots; null on a first publish), `committed` :=
      `pending.state`, `pending` := null, `completed` := now. Because `committed` is still the old state until this
      write, a crash before it leaves everything needed to set `prior` on reconcile. A failure during or after the PUT
      (a lost response, a failed read-back, the process dying) ends **`pointer-uncertain`** with `pending` set.
   4. **Reconcile, on every start under the lock, before anything else:** with `pending` set, read the stored pointer.
      Exactly the pending pointer bytes -> finish step 3. Exactly the `preimage` (the old committed bytes, or absence
      when the preimage is `absent`; legitimate, possibly a stale or cached-negative read) -> one re-PUT of the pending
      bytes in this run (reserved in the write ledger like any write), then step 3. Absent when the preimage is a
      pointer -> refuse ("store reset: use the republish path"). Anything else -> refuse, "another writer", urgent for
      the coordinator; the record is never rewritten from what KV holds. Without `pending`, the stored pointer must equal the
      committed bytes exactly (or be absent only in starting state (a)), else the same refusal.
   **Terminal results** of every run: `completed`; `refused <reason>`; `upload-uncertain` (no pointer write);
   `pointer-uncertain` (`pending` set). Evidence: fake-KV tests with a failure injected at every step and stale reads:
   no pointer write after any upload failure; a successful PUT with a lost response, a failed read-back and a death
   before the record update each reconcile -- including on an app's first publish (death before the first PUT; a
   successful first PUT followed by a cached negative read) -- on rerun with no arguments beyond the app, to the same complete record, a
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
   `{"app","committed":<state>|null,"prior":<state>|null,"pending":{state,preimage,started}|null,"completed":<ms>}`, where a
   state is `{pointer, current:{version,files,commit}, previous:{version,files,commit}|null}` (a trusted snapshot is a
   version's `{version, files, commit}`; all built locally, never read from KV),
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
    selected release's files and served bytes against a **trusted snapshot from the record**, by one rule over three
    known trusted states:
    - **The rule:** the observation is accepted when the served pointer equals a known state's pointer **exactly**
      (every field), and the selected version is that state's `current` or its `previous`, and the served files and
      every served byte equal that version's trusted snapshot in that state.
    - **Known states and their windows:** `committed` -- always, except that selecting its `previous` is accepted only
      within 10 minutes after `completed` (later: urgent, "committed release not served"); `pending.state` -- while
      `pending` is set and younger than 30 minutes (this covers the pointer already visible before the publisher
      records completion, selecting either the new current or, while its manifest is not yet visible there, its trusted
      previous); `prior` -- within 10 minutes after `completed` (the old pointer still visible at this location, after a
      publish or a rollback; `prior` holds the full old state, so its snapshots are trusted).
    - **Accepted inside a window** is labelled `propagating`; in `committed` selecting its current it is `pass`.
    - **Everything else fails at once, urgent (pause the app):** any pointer equal to no known state (another version,
      a lower or higher `seq`, a different `previous` or `current` even when the selected release still matches), any
      file or byte not equal to the trusted snapshot of the state and version claimed, `pending` older than 30
      minutes ("stale publish transaction"), and a `prior` or fallback observation past its window.
    - **The one routine exception:** an `unreadable` observation (the route or an asset answered non-200, or did not
      answer) is no observation of content: it is never hashed as release bytes, never accepted, and is reported
      non-clean under the C3b-1 timer's rule (routine on its second consecutive day). It is not a state, so it cannot
      hide a mismatch: the next readable observation is judged by the rule above.
    The comparison never skips; M3's own two-minute measurement (C7) is separate and starts at `completed`. Rejected
    alternatives: (b) a narrower read-only KV key -- a new credential, Ben's call (instruction.credential-vault-tier),
    and it reads the central store, not what is served; (c) the checker using the release key -- a new, unattended
    reader of a key that can write releases ("when in doubt, it does not qualify", instruction.compliant-different-path);
    (d) the record alone -- cannot see what is served. The route shows a link holder only the pointer and digests of
    files that link holder can already fetch. Evidence (fixtures): route tests (authorized, refused, incomplete, one
    pointer read, the entry's selection when current's manifest is missing and previous is valid, the header set);
    comparison tests over the KV fake for every accepted state and every failure, including r2's two examples (an untrusted pending
    file set; a foreign `{current:X, previous:A, seq:10}` that still selects A), r3's (the checker between the pointer
    PUT and local completion seeing the pending pointer select its previous, accepted, and after 30 minutes, urgent;
    publish A -> publish B -> rollback to A: an exact stale B pointer with B's trusted bytes is `propagating`, altered B
    bytes fail at once, B still selected after 10 minutes fails), and a checker run immediately after `completed`. C7 wires it into the checker (dated note added to C7 f4671293 at this card's close).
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
- **P9 false green or false alarm** -> past the never-skipping comparison against trusted snapshots of three known
  states with bounded windows -> harm: a needless pause within 10 minutes of a publish at worst; an unknown pointer is never accepted.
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
comparison through C6b's route against the record's trusted snapshots; every readable observation outside the
item-10 rule, or past its window, is an urgent pause item; an `unreadable` observation is the routine exception; daily);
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

## r3 answers (REVIEW-codex-C6-refine-r3.md)

1 (R1-1, fix-now: first publish cannot reconcile) -> item 4 steps 2 and 4: `pending.preimage` is the committed pointer
bytes or `absent`; observing the preimage (including absence on a first publish, or a cached negative read) allows the
one ledger-charged re-PUT; fixtures for death before the first PUT and a successful first PUT followed by a cached
negative read. 2 (R2 new 2, fix-now: fallback during publishing) -> item 10: one rule over known states, each allowing
its current or its previous; `pending.state` covers the pointer visible before local completion selecting its trusted
previous, bounded at 30 minutes; the `unreadable` routine exception stated with why it cannot hide a mismatch, and
Measures aligned. 3 (new, fix-now: rollback discards prior data) -> item 4 step 3 and item 7: `prior` is the whole old
state with both trusted snapshots, written in the same atomic record write as `committed`, recoverable on reconcile;
the publish A -> B -> rollback A fixture.

## Builder deviations from the card

The card (v2) lists the publisher and the hello app. This refinement adds a gate route (item 10) because the card's
dated note asked this refinement to decide the served-manifest source; it adds no credential, hostname or binding. It
narrows retention to the c-box frozen store and never deletes from KV (plan 2.3.3 forbids deleting current and
previous; deleting nothing satisfies it). It proposes splitting the card three ways (Ben's call). Everything else matches plan
2.3, 2.10 and 5.
