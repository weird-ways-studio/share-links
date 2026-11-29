# Codex review bundle: C6 refinement, round 5 (narrowed; allowed by the owner)

The owner allowed one narrowed fifth round on this submission (chat 2026-11-28). Scope, and only this scope: (1) are
your two round-4 fix-now findings (section R4, verbatim) resolved by the v5 wording; (2) review only the wording changed
since round 4 (section D, the exact diff from the round-4 text) and its consequential effects for new fix-now findings,
including the recorded split into three cards. Everything else was reviewed in rounds 1-4 and is out of scope. For
context, section A gives items 4 and 10 of v5.1 in full. Same classes (fix-now, later, drift, refinement gap). End with
exactly one line: "Aligned: yes" (no fix-now open) or "Aligned: no".

## R4. Your round-4 review (verbatim)

C6 remains blocked from Defined. All three round-3 findings are resolved at refinement level, but two consequential fix-now findings remain.

This reviews supplied v4, using the stipulated card version 3. No implementation or tests were independently verified.

| Round-3 finding | Verdict | Reason |
|---|---|---|
| **R1-1: first-publication reconciliation** | **Resolved** | Items 4.2–4.4 explicitly retain an absent preimage, permit its ledger-charged retry, and name both required interruption fixtures. |
| **R2 new 2: fallback during publishing** | **Resolved** | The exact pending pointer may select its trusted previous snapshot within 30 minutes. The evidence covers that transition and expiry. Measures now explicitly identifies the routine unreadable exception. |
| **R3 new: rollback loses prior snapshot** | **Resolved** | `prior` retains the complete old state atomically with completion, including after reconciliation. The rollback fixture covers stale B, altered bytes and expiry. |

1. **Fix-now — interrupted republish has the wrong preimage.**  
   **Items 4.2, 4.4 and 9:** `--republish` starts with committed state A and an absent stored pointer after namespace deletion. Item 4.2 nevertheless requires the preimage to be A’s committed pointer bytes; `absent` is permitted only for first publication.

   If republish dies after prepare but before its pointer PUT, restart observes absence with a pointer preimage. Reconciliation refuses: “store reset: use the republish path.” Running `--republish` again encounters the same mandatory reconciliation before anything else, so it cannot proceed.

   Define an explicit absent preimage for this authorized reset transaction, retaining the trusted committed state. Ordinary transactions must continue refusing unexpected absence. Add fixtures for interruption before republish’s pointer PUT and successful republish followed by a cached-negative read; both must reconcile without changing the record from KV content and with ledger accounting intact.

2. **Fix-now — unreadable content can suppress an already observable mismatch.**  
   **Item 10, Measures and P9:** the exception classifies the entire observation as unreadable when **any asset** returns non-200. It does not explicitly preserve immediate failure for mismatches already established from readable components.

   Counterexample: the manifest route returns 200 with foreign `{current:X, previous:A, seq:10}` and its file map; fetching one advertised asset returns 503. The pointer mismatch is already observable, but the blanket exception permits routine handling until a later wholly readable observation. That contradicts the immediate unknown-pointer failure and P9’s detection claim.

   Require established mismatches to take precedence over unreadability elsewhere: unknown pointers, differing file maps and mismatching readable bytes remain urgent. Routine handling applies only where missing responses prevent establishing a mismatch. Test a foreign pointer plus an unreadable asset, and mismatching readable bytes plus another unreadable asset.

**What it means:** Assuming the owner approves the split, these two contract gaps still block Defined. The expanded snapshots and bounded acceptance rule otherwise address the three original findings. Round 4 ends with two open fix-now findings; the submission remains paused. C3b prerequisites remain Start gates.

Ready to mark Defined: no
## A. Items 4 and 10 of v5.1, in full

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
      publish and for a republish (item 9: an authorized reset transaction after a namespace deletion, which keeps the
      trusted committed state and never takes anything from KV). Ordinary publishes and rollbacks always carry the
      committed bytes, so for them an unexpected absence is still refused. Reconcile needs nothing from the original invocation.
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
   before the record update each reconcile -- including on an app's first publish and on a republish (death before the
   PUT; a successful PUT followed by a cached negative read) -- on rerun with no arguments beyond the app, to the same complete record, a
   passing item-10 comparison over the fake, and a usable rollback; a planted foreign pointer (including the same
   version with a lower `seq`, or a different `previous`) is refused; the published state is served by the real
   `createServe` over the eventually-consistent fake with no mixed release (C1b's randomized M3 test, now driven by the
   publisher).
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
    - **Established mismatches come first:** the route's pointer and file map, and every asset that did answer 200, are
      judged by the rule above even when other parts of the same observation are unreadable; an unknown pointer, a
      differing file map, or a readable byte mismatch is urgent at once regardless of what else could not be read.
    - **The one routine exception:** where missing answers prevent establishing any mismatch, an `unreadable` observation (the route or an asset answered non-200, or did not
      answer) is no observation of content: it is never hashed as release bytes, never accepted, and is reported
      non-clean under the C3b-1 timer's rule (routine on its second consecutive day). It is not a state, so it cannot
      hide a mismatch that the readable parts already show.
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
    bytes fail at once, B still selected after 10 minutes fails), r4's (a foreign pointer with one asset answering 503;
    a readable byte mismatch with another asset answering 503: both urgent), and a checker run immediately after `completed`. C7 wires it into the checker (dated note added to C7 f4671293 at this card's close).

## D. Exact diff since the round-4 text (f9528f0 -> HEAD)

```diff
diff --git a/docs/reviews/C6-refine-design.md b/docs/reviews/C6-refine-design.md
index 2154546..44baf27 100644
--- a/docs/reviews/C6-refine-design.md
+++ b/docs/reviews/C6-refine-design.md
@@ -1,4 +1,4 @@
-# C6 refinement -- the release publisher (v4, after Codex r3; not built)
+# C6 refinement -- the release publisher (v5.1: v5 after Codex r4 plus the applied split; for the narrowed r5; not built)
 
 Card C6, Brain task 6753bda2 (kind: build), epic ac2d3da0 (studio share links). Launched by Ben's plan approvals (L2
 for plan v5, then the C3b split ef7136fb); plan order C3b-1, C3b-2, C4, C5, **C6**, C7, C8. Refined early, on
@@ -13,6 +13,11 @@ Refined against: share-links `main` @06afbd9; studio-os `main` @7bb5402; plan
 Fact labels as in the plan: **DOCS** (provider documentation; live behaviour still proven by the named card),
 **VERIFIED** (checked this session on the c-box, read only), **FROM MEMORY** (not checked).
 
+**v5 changes (Codex r4: 2 fix-now; UNREVIEWED -- round 4 was the last round the studio rule allows on this
+submission, so these two fixes await the owner's decision on a narrowed round 5; answers in "r4 answers"):** a
+republish is a reset transaction whose preimage is `absent`; in the checker, an established mismatch takes precedence
+over any unreadable part of the same observation.
+
 **v4 changes (Codex r3: 3 fix-now; answers in "r3 answers"):** every transaction records its exact preimage (including
 "absent" for the first publish); the record keeps the full trusted prior state, not only its pointer bytes; the
 checker's accepted states are one rule over three known trusted states (committed, pending, prior), each allowing its
@@ -120,7 +125,9 @@ approves the split; otherwise the card stops at 200 code lines per plan 5 and th
       previous:{version,files,commit}|null}` from the local frozen files, the version ledger and the committed record
       only (never from KV) and write it into the record as `pending` = `{state, preimage, started}` (atomic write then
       rename) **before** the PUT, where `preimage` is the committed pointer bytes, or `absent` for an app's first
-      publish. Reconcile needs nothing from the original invocation.
+      publish and for a republish (item 9: an authorized reset transaction after a namespace deletion, which keeps the
+      trusted committed state and never takes anything from KV). Ordinary publishes and rollbacks always carry the
+      committed bytes, so for them an unexpected absence is still refused. Reconcile needs nothing from the original invocation.
    3. **Commit:** PUT the pointer bytes; read back (same deadline). Equal -> in one atomic record write: `prior` := the
       whole old committed state (pointer and both trusted snapshots; null on a first publish), `committed` :=
       `pending.state`, `pending` := null, `completed` := now. Because `committed` is still the old state until this
@@ -136,8 +143,8 @@ approves the split; otherwise the card stops at 200 code lines per plan 5 and th
    **Terminal results** of every run: `completed`; `refused <reason>`; `upload-uncertain` (no pointer write);
    `pointer-uncertain` (`pending` set). Evidence: fake-KV tests with a failure injected at every step and stale reads:
    no pointer write after any upload failure; a successful PUT with a lost response, a failed read-back and a death
-   before the record update each reconcile -- including on an app's first publish (death before the first PUT; a
-   successful first PUT followed by a cached negative read) -- on rerun with no arguments beyond the app, to the same complete record, a
+   before the record update each reconcile -- including on an app's first publish and on a republish (death before the
+   PUT; a successful PUT followed by a cached negative read) -- on rerun with no arguments beyond the app, to the same complete record, a
    passing item-10 comparison over the fake, and a usable rollback; a planted foreign pointer (including the same
    version with a lower `seq`, or a different `previous`) is refused; the published state is served by the real
    `createServe` over the eventually-consistent fake with no mixed release (C1b's randomized M3 test, now driven by the
@@ -220,10 +227,13 @@ approves the split; otherwise the card stops at 200 code lines per plan 5 and th
       a lower or higher `seq`, a different `previous` or `current` even when the selected release still matches), any
       file or byte not equal to the trusted snapshot of the state and version claimed, `pending` older than 30
       minutes ("stale publish transaction"), and a `prior` or fallback observation past its window.
-    - **The one routine exception:** an `unreadable` observation (the route or an asset answered non-200, or did not
+    - **Established mismatches come first:** the route's pointer and file map, and every asset that did answer 200, are
+      judged by the rule above even when other parts of the same observation are unreadable; an unknown pointer, a
+      differing file map, or a readable byte mismatch is urgent at once regardless of what else could not be read.
+    - **The one routine exception:** where missing answers prevent establishing any mismatch, an `unreadable` observation (the route or an asset answered non-200, or did not
       answer) is no observation of content: it is never hashed as release bytes, never accepted, and is reported
       non-clean under the C3b-1 timer's rule (routine on its second consecutive day). It is not a state, so it cannot
-      hide a mismatch: the next readable observation is judged by the rule above.
+      hide a mismatch that the readable parts already show.
     The comparison never skips; M3's own two-minute measurement (C7) is separate and starts at `completed`. Rejected
     alternatives: (b) a narrower read-only KV key -- a new credential, Ben's call (instruction.credential-vault-tier),
     and it reads the central store, not what is served; (c) the checker using the release key -- a new, unattended
@@ -235,7 +245,8 @@ approves the split; otherwise the card stops at 200 code lines per plan 5 and th
     file set; a foreign `{current:X, previous:A, seq:10}` that still selects A), r3's (the checker between the pointer
     PUT and local completion seeing the pending pointer select its previous, accepted, and after 30 minutes, urgent;
     publish A -> publish B -> rollback to A: an exact stale B pointer with B's trusted bytes is `propagating`, altered B
-    bytes fail at once, B still selected after 10 minutes fails), and a checker run immediately after `completed`. C7 wires it into the checker (dated note added to C7 f4671293 at this card's close).
+    bytes fail at once, B still selected after 10 minutes fails), r4's (a foreign pointer with one asset answering 503;
+    a readable byte mismatch with another asset answering 503: both urgent), and a checker run immediately after `completed`. C7 wires it into the checker (dated note added to C7 f4671293 at this card's close).
 11. **The "hello" app. [C6b]** `apps/hello/`: `index.html`, `app.js`, `style.css`, `version.txt`, a small PNG -- shows its
     committed version and a tap counter in `localStorage`; relative paths only; passes item 2; served by `createServe`
     over the fake after a fixture publish, it makes no request outside `/a/hello/v/<version>/` (Playwright, one engine,
@@ -349,11 +360,11 @@ PR link, Safari as `benculbert`, and the standard merge (and reject-the-run) ste
 b19a0ce0 changes it. No live publish in C6a, C6 or C6b; C6b's route goes live in C7's real deploy, which C7's sitting 3
 already holds.
 
-**The split call (new, routine, blocks only the start of this card's build, not any running work):** split C6 into
-C6a, C6 and C6b as tabled above and launch C6a and C6b in the order C6a, C6, C6b, before C7 (instruction.plan-approval-launches:
-a card the plan does not list needs Ben's go; plan 5's re-split). Named alternative: keep one card and give a bounded
-one-action exception to plan 5's 200-line stop for about 380 code lines reviewed whole. Draft item text is in the
-refining agent's report; the coordinator files it.
+**The split call -- answered.** Ben, chat 2026-11-28, "Yes -- Aligned with your recos here" (answering the
+coordinator's Q1, which also set aside the before-Defined review for C4 and C6 under rules.7.7, keeping the review
+before every merge ask, and asked for one narrowed Codex r5 on round 4's findings). Applied: C6a Brain task 23eaed7e
+(items 1-2), C6 6753bda2 (items 3-8), C6b 81a0ff6b (items 9-11), launched in the order C6a, C6, C6b, before C7; links
+C6 depends on C6a, C6b depends on C6, C7 depends on C6b.
 
 Not this card's moments: a wider release-key reach (C3b-1's item) and digest CPU not fitting (plan 7's owner decision
 via C3b-2). The served-manifest source needs no owner decision (item 10). Whether agents may push `share/*` tags to
@@ -409,6 +420,15 @@ Measures aligned. 3 (new, fix-now: rollback discards prior data) -> item 4 step
 state with both trusted snapshots, written in the same atomic record write as `committed`, recoverable on reconcile;
 the publish A -> B -> rollback A fixture.
 
+## r4 answers (REVIEW-codex-C6-refine-r4.md; UNREVIEWED)
+
+1 (fix-now: interrupted republish has the wrong preimage) -> item 4 step 2: a republish's preimage is `absent` (a reset
+transaction keeping the trusted committed state); ordinary transactions keep the committed bytes, so unexpected absence
+still refuses; fixtures extended to a republish (death before the PUT; a successful PUT then a cached negative read).
+2 (fix-now: unreadable content can suppress an observable mismatch) -> item 10: established mismatches from the
+readable parts (pointer, file map, any asset that answered) are urgent first; the routine exception applies only where
+missing answers prevent establishing a mismatch; fixtures for both r4 counterexamples.
+
 ## Builder deviations from the card
 
 The card (v2) lists the publisher and the hello app. This refinement adds a gate route (item 10) because the card's
```
