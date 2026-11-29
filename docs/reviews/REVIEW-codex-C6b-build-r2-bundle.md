# Codex build review bundle: card C6b, round 2 (recheck)

Recheck of your round-1 review (R1, verbatim): for each finding say resolved or still open, with the reason; review the diff since round 1 (D) and its consequential effects for new fix-now findings (the gate route included). Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R1

The evidence does **not** establish the full Outcome. Five **fix-now** findings remain:

1. **The checker can downgrade an established mismatch to routine unreadability.** In `scripts/check/served.mjs`, the initial shape check returns `unreadable` before judging a readable pointer. For example, a 200 response containing a foreign pointer and `selected: "2"`, but missing `files`, returns `urgent: false`. Item 10 explicitly requires an unknown pointer to fail immediately despite other unreadable parts. Judge the available pointer before returning unreadable, and add this fixture.

2. **An interrupted recovery upload leaves recovery unable to resume.** In `writer.mjs:recover`, the empty replacement record is saved **before** uploading. If upload returns `upload-uncertain`, the next `recover` refuses because that empty record is considered intact. No pending transaction records the intended recovery release. This breaks recovery precisely when uploads are uncertain. Persist a resumable recovery preparation state, or defer installing the replacement record until the transaction can resume safely.

3. **Recovery’s urgent warning does not survive a crash.** The recovery marker exists only in the returned result; the saved record and pending transaction contain no recovery provenance. If the process dies after saving pending or writing the pointer, a later `reconcile` can complete without the required urgent history warning. Item 9 says recovery is **always** reported urgently. Persist the recovery timestamp and warning obligation, and retain them through reconciliation.

4. **Recovery accepts the sequence from a malformed pointer.** `recover` validates only `p.seq`. A stored `{"seq":41}` therefore produces sequence 42, although item 9 says a malformed pointer counts as zero and is reported. A malformed pointer carrying an exhausted sequence also unnecessarily prevents recovery. Validate the complete pointer shape before using its sequence; add malformed-but-numeric fixtures.

5. **Republish does not recheck every frozen snapshot.** `blobsOf(current, previous)` deduplicates by digest before reading local files, retaining only one snapshot/path for each digest. If both releases share `img/x.png`, corruption in the current frozen copy is skipped when the previous copy supplies that digest. This breaks item 9’s requirement to recheck both releases against their recorded digests. Verify every frozen file first, then deduplicate uploads.

The supplied tests support the normal recovery flows, gate authorization and shared selection, and hello app behavior. Independent `/verify` remains pending. I could not inspect local files or rerun the suite because shell execution failed during sandbox startup; the findings above follow from the supplied code.

Ready to merge: no
## Builder answers

1 -> the judge reads the pointer first: an unknown pointer, or a known one outside its window, fails urgent before
anything else; a missing selection or file list is `unreadable` only after the pointer matched (fixtures: a foreign
pointer with no file list = fail; a known pointer with no file list = unreadable).
2 -> the replacement record is saved with `recovery: {at, note, seq, preimage, reported:false}` before any write; a
later `recover` of that app resumes it (an empty record with a recovery is not "intact") using the recorded seq and
preimage, and an interrupted recovery transaction reconciles (fixture: upload-uncertain, then recover resumes).
3 -> the obligation lives in the record: whichever command finishes the recovery transaction (recover, reconcile,
publish's reconcile) returns `urgent` with the URGENT reason and sets `reported` in the same atomic save as the
commit (fixture: a lost pointer response during recover, then `reconcile` reports urgent, once). Residual stated in
the code: a crash between that save and printing the result loses the printed report, not the record.
4 -> the seq is read only from a pointer with exactly current, previous and seq of the right types; anything else
counts as 0 and is reported malformed; exhaustion is checked only on a well-formed pointer (fixtures: {"seq":41},
{"seq":MAX}, an extra field).
5 -> `upload` checks every frozen file of every snapshot against its recorded digest before deduplicating (fixture:
a blob shared by releases 1 and 2, corrupted only in 2's frozen copy, refuses with no write).

Mutation checks of the fixes, throwaway copy: unreadable-before-pointer -> fail 1; recover not resumable -> fail 1;
report not durable -> fail 4; seq from any pointer -> fail 1; dedup before checking -> fail 1. Full `npm test` passes.

## D. Diff since round 1

```diff
diff --git a/scripts/check/served.mjs b/scripts/check/served.mjs
index 6bd8876..0f5a6ff 100644
--- a/scripts/check/served.mjs
+++ b/scripts/check/served.mjs
@@ -16,9 +16,8 @@ export function judgeServed(record, obs, now) {
   const fail = (why) => ({ state: 'fail', urgent: true, why });
   if (record.pending && now - record.pending.started >= PENDING_WINDOW) return fail('stale publish transaction');
   const j = obs.status === 200 ? obs.json : null;
-  if (!j?.pointer || typeof j.selected !== 'string' || !j.files || typeof j.files !== 'object') {
-    return { state: 'unreadable', urgent: false, why: 'the manifest route could not be read' };
-  }
+  const unread = (why) => ({ state: 'unreadable', urgent: false, why });
+  if (!j?.pointer || typeof j.pointer !== 'object') return unread('the manifest route could not be read');
   const bytes = JSON.stringify({ current: j.pointer.current, previous: j.pointer.previous, seq: j.pointer.seq });
   const fresh = record.completed !== null && now - record.completed < PROPAGATION_WINDOW;
   const known = [['committed', record.committed, true], ['pending', record.pending?.state, !!record.pending], ['prior', record.prior, fresh]];
@@ -26,6 +25,7 @@ export function judgeServed(record, obs, now) {
   if (!hit) return fail('the served pointer is not one this publisher wrote: pause the app');
   const [name, s, inWindow] = hit;
   if (!inWindow) return fail(`the ${name} pointer is still served after its window`);
+  if (typeof j.selected !== 'string' || !j.files || typeof j.files !== 'object') return unread('the selected release could not be read');
   const snap = [s.current, s.previous].find((x) => x?.version === j.selected);
   if (!snap) return fail('the selected version is not the pointer\'s current or previous');
   const fallback = snap === s.previous;
@@ -37,7 +37,7 @@ export function judgeServed(record, obs, now) {
     if (a?.status !== 200 || !a.bytes) { unreadable++; continue; }
     if (a.bytes.length !== f.size || sha(a.bytes) !== f.sha256) return fail(`served ${p} differs from the trusted snapshot: pause the app`);
   }
-  if (unreadable) return { state: 'unreadable', urgent: false, why: `${unreadable} listed files could not be read` };
+  if (unreadable) return unread(`${unreadable} listed files could not be read`);
   return name === 'committed' && !fallback ? { state: 'pass', urgent: false, why: 'pointer, files and bytes match' }
     : { state: 'propagating', urgent: false, why: `${name} state${fallback ? ', previous selected' : ''}, inside its window` };
 }
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index dcf52ce..865a6c6 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -24,7 +24,12 @@ function validState(t) { // a trusted state: its pointer bytes agree with its tw
 }
 const validRecord = (r, app) => r?.app === app && (r.committed === null || validState(r.committed)) && (r.prior === null || validState(r.prior))
   && (r.completed === null || isInt(r.completed)) && (r.pending === null || (validState(r.pending?.state) && isInt(r.pending.started)
-  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer || (r.committed === null && isStr(r.pending.preimage)))));
+  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer || (r.committed === null && isStr(r.pending.preimage)))))
+  && (r.recovery === undefined || (isInt(r.recovery.at) && isStr(r.recovery.note) && isInt(r.recovery.seq) && r.recovery.seq > 0
+    && (r.recovery.preimage === null || isStr(r.recovery.preimage)) && typeof r.recovery.reported === 'boolean'));
+// A stored pointer is well formed only with exactly these three fields (recover reads nothing else from it).
+const wellFormed = (p) => p && typeof p === 'object' && Object.keys(p).sort().join() === 'current,previous,seq' && isStr(p.current)
+  && (p.previous === null || isStr(p.previous)) && isInt(p.seq);
 const blobsOf = (...snaps) => new Map(snaps.filter(Boolean).flatMap((s) => Object.entries(s.files).map(([p, f]) => [f.sha256, [s, p]])));
 
 export function createWriter({ state, kv, reserve, lock, now, sleep }) {
@@ -59,8 +64,12 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
 
   async function finish(rec) {
     Object.assign(rec, { prior: rec.committed, committed: rec.pending.state, pending: null, completed: now() });
-    save(rec);
     const done = { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
+    if (rec.recovery && !rec.recovery.reported) { // whoever finishes a recovery reports it, even after a crash
+      Object.assign(done, { urgent: true, reason: `URGENT: publisher record rebuilt at ${new Date(rec.recovery.at).toISOString()} (${rec.recovery.note}); history before it unverified` });
+      rec.recovery.reported = true; // in the same atomic save as the commit (residual: a crash before printing)
+    }
+    save(rec);
     try { prune(rec); } catch (e) { done.reason = `retention failed (the release is complete): ${e.message}`; }
     return done;
   }
@@ -84,6 +93,9 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
   // Uploads each snapshot's blobs and manifest (absent ones only), reading each back; bytesOf(snapshot, path) gives the
   // trusted local bytes. Returns null, or the upload-uncertain result (no pointer written).
   async function upload(app, snaps, bytesOf) {
+    for (const s of snaps.filter(Boolean)) { // every frozen file of every snapshot is checked, before any dedup
+      for (const [p, f] of Object.entries(s.files)) if (sha(bytesOf(s, p)) !== f.sha256) throw new Refused(`frozen ${p} of ${s.version} changed on disk`);
+    }
     const items = [...blobsOf(...snaps)].map(([h, [s, p]]) => [`blob/${h}`, bytesOf(s, p), p]);
     for (const s of snaps.filter(Boolean)) items.push([`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s))]);
     for (const [key, bytes, p] of items) {
@@ -180,21 +192,25 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     recover: (rel) => locked(rel.app, async () => {
       let rec = null;
       try { rec = load(rel.app); } catch { /* damaged: recovered below */ }
-      if (rec) throw new Refused('the record is intact: use publish');
+      if (rec && !(rec.committed === null && rec.recovery)) throw new Refused('the record is intact: use publish');
+      if (rec?.pending) return (await reconcile(rec)) ?? { result: 'completed' }; // an interrupted recovery finishes
       const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
       if (manifestOf(snap) !== rel.manifest) throw new Refused('the frozen manifest does not match its files');
       preflight(blobsOf(snap).size + 2);
-      const seen = await kv.get(ptrKey(rel.app));
-      let seen_seq = 0, note = 'no stored pointer';
-      try { const p = JSON.parse(seen); if (isInt(p.seq)) { seen_seq = p.seq; note = `stored seq ${p.seq}`; } else note = 'malformed stored pointer'; } catch { if (seen) note = 'malformed stored pointer'; }
-      if (seen_seq >= Number.MAX_SAFE_INTEGER - 1) throw new Refused('the stored seq is exhausted');
-      if (fs.existsSync(recFile(rel.app))) fs.renameSync(recFile(rel.app), `${recFile(rel.app)}.damaged-${now()}`);
-      rec = { app: rel.app, committed: null, prior: null, pending: null, completed: null };
-      save(rec);
+      if (!rec) { // first attempt: observe the stored pointer once, then record the recovery before any write
+        const seen = await kv.get(ptrKey(rel.app));
+        let p = null; try { p = JSON.parse(seen); } catch { /* malformed */ }
+        const ok = wellFormed(p), seq = ok ? p.seq : 0;
+        if (ok && seq >= Number.MAX_SAFE_INTEGER - 1) throw new Refused('the stored seq is exhausted');
+        if (fs.existsSync(recFile(rel.app))) fs.renameSync(recFile(rel.app), `${recFile(rel.app)}.damaged-${now()}`);
+        const note = !seen ? 'no stored pointer' : ok ? `stored seq ${seq}` : 'malformed stored pointer';
+        rec = { app: rel.app, committed: null, prior: null, pending: null, completed: null,
+          recovery: { at: now(), note, seq: seq + 1, preimage: seen ? seen.toString() : null, reported: false } };
+        save(rec);
+      }
       const up = await upload(rel.app, [snap], (s, p) => fs.readFileSync(path.join(rel.dir, p)));
-      if (up) return up;
-      const r = await transaction(rec, { pointer: pointerBytes(rel.version, null, seen_seq + 1), current: snap, previous: null }, seen ? seen.toString() : null);
-      return { ...r, urgent: true, reason: `URGENT: publisher record rebuilt at ${new Date(now()).toISOString()} (${note}); history before it unverified` };
+      if (up) return up; // the recovery stays recorded; recover again to resume
+      return transaction(rec, { pointer: pointerBytes(rel.version, null, rec.recovery.seq), current: snap, previous: null }, rec.recovery.preimage);
     }),
     rollback: (app) => locked(app, () => withRecord(app, async (rec) => {
       const prev = rec.committed?.previous;
diff --git a/test/publish-recovery.test.mjs b/test/publish-recovery.test.mjs
index c0a1478..8c647fb 100644
--- a/test/publish-recovery.test.mjs
+++ b/test/publish-recovery.test.mjs
@@ -122,6 +122,43 @@ test('recover ignores a hostile stored pointer for content, reports a malformed
   assert.match((await w.recover(release('5'))).reason, /seq is exhausted/);
 });
 
+test('recover: an uncertain upload resumes on the next recover; a crash after the PUT still reports urgent on reconcile (r1)', async () => {
+  fs.rmSync(recFile());
+  const r3 = release('3');
+  kv.stale = (k) => (k.startsWith('blob/') && kv.m.get(k)?.toString() === 'v3' ? null : undefined);
+  assert.equal((await w.recover(r3)).result, 'upload-uncertain');
+  assert.equal(rec().recovery.seq, 3);
+  kv.stale = () => undefined;
+  kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost response'); };
+  assert.equal((await w.recover(r3)).result, 'pointer-uncertain', 'resumed: not refused as an intact record');
+  kv.after = () => {};
+  const r = await w.reconcile('hello');
+  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true); assert.match(r.reason, /^URGENT: publisher record rebuilt/);
+  assert.equal(rec().recovery.reported, true);
+  assert.equal((await w.reconcile('hello')).urgent, undefined, 'reported once');
+  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
+});
+
+test('recover reads a seq only from a well-formed pointer (r1)', async () => {
+  for (const [bytes, seq] of [['{"seq":41}', 1], [JSON.stringify({ seq: Number.MAX_SAFE_INTEGER }), 1], [JSON.stringify({ current: 'x', previous: null, seq: 7, extra: 1 }), 1]]) {
+    fs.rmSync(recFile(), { force: true }); fs.rmSync(path.join(state, 'record'), { recursive: true, force: true });
+    kv.m.set('app/hello/pointer', Buffer.from(bytes));
+    const v = String(10 + seq + Math.floor(Math.random() * 1e6));
+    const r = await w.recover(release(v));
+    assert.equal(r.result, 'completed', bytes); assert.match(r.reason, /malformed stored pointer/, bytes);
+    assert.equal(ptr().seq, seq, bytes);
+  }
+});
+
+test('republish rechecks every frozen file of both releases, even a blob they share (r1)', async () => {
+  wipe();
+  fs.writeFileSync(path.join(state, 'frozen/hello/2/img/x.png'), 'XXX'); // shared with release 1, which is intact
+  kv.puts = [];
+  const r = await w.republish('hello');
+  assert.equal(r.result, 'refused'); assert.match(r.reason, /frozen img\/x\.png of 2 changed on disk/);
+  assert.equal(kv.puts.length, 0);
+});
+
 test('recover refuses while the record is intact', async () => {
   kv.puts = [];
   assert.match((await w.recover(release('3'))).reason, /record is intact: use publish/);
diff --git a/test/served.test.mjs b/test/served.test.mjs
index 56a4e88..e2e9e14 100644
--- a/test/served.test.mjs
+++ b/test/served.test.mjs
@@ -111,6 +111,10 @@ test('established mismatches come first; unreadable is the routine exception onl
   }
   r = judgeServed(base, obs(P('2', '1', 2), '2', { status: { 'a.js': 503 } }), later);
   assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
+  r = judgeServed(base, { status: 200, json: { pointer: P('X', '2', 3), selected: '2' }, assets: {} }, later);
+  assert.deepEqual([r.state, r.urgent], ['fail', true], 'a foreign pointer with the file list missing (r1)');
+  r = judgeServed(base, { status: 200, json: { pointer: P('2', '1', 2), selected: '2' }, assets: {} }, later);
+  assert.deepEqual([r.state, r.urgent], ['unreadable', false], 'a known pointer with the file list missing');
   r = judgeServed(base, { status: 503, json: null, assets: {} }, later);
   assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
 });
```

## Evidence

```
✔ republish after a namespace deletion writes current and previous again with seq + 1 (174.148106ms)
✔ republish refuses when the store was not reset, and an ordinary publish refuses a reset store (104.919449ms)
✔ republish: death before the PUT, and a successful PUT then a cached negative read, both reconcile with the ledger intact (260.746505ms)
✔ republish refuses when a frozen copy changed on disk (contents come only from trusted local bytes) (97.630881ms)
✔ recover after a lost record: seq above the stored one, previous null, contents from the tag, reported urgent (140.497309ms)
✔ recover ignores a hostile stored pointer for content, reports a malformed one, refuses an exhausted seq (191.302807ms)
✔ recover: an uncertain upload resumes on the next recover; a crash after the PUT still reports urgent on reconcile (r1) (217.746123ms)
✔ recover reads a seq only from a well-formed pointer (r1) (226.701174ms)
✔ republish rechecks every frozen file of both releases, even a blob they share (r1) (100.271301ms)
✔ recover refuses while the record is intact (97.271757ms)
✔ an interrupted recover reconciles: its preimage is the observed stored pointer (147.053592ms)
✔ the manifest route: authorized like /version, the selected manifest's files, the whole pointer, the full header set, never an open (56.949229ms)
✔ the route uses the entry's own selection: current's manifest missing -> previous; neither -> incomplete; one pointer read (9.317948ms)
✔ S1 steady: the committed pointer with its current's trusted bytes passes (2.379005ms)
✔ everything outside the rule fails at once, urgent (3.506523ms)
✔ S2 publishing: the pending pointer with its trusted snapshot, either selection, inside 30 minutes; an untrusted pending file set fails (2.413576ms)
✔ S3 propagating after publish A -> B -> rollback A (r3 example) (1.741912ms)
✔ established mismatches come first; unreadable is the routine exception only when nothing mismatches (r4) (1.77809ms)
✔ a checker run immediately after completion: the new pointer passes; the old one is propagating (1.147563ms)
ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1893.326817
```
