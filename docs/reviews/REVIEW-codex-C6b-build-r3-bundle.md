# Codex build review bundle: card C6b, round 3 (recheck)

Recheck of your round-2 review (R2, verbatim): for each open finding say resolved or still open, with the reason; review the diff since round 2 (D) and its consequential effects for new fix-now findings. Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R2

Four R1 findings are resolved; the recovery-warning finding remains **fix-now**.

1. **Resolved — pointer mismatch precedence.** `judgeServed` now rejects unknown or expired pointers before checking selection and file-list readability. The added fixtures cover the reported case.

2. **Resolved — resumable recovery upload.** The saved recovery preparation retains the sequence and preimage, and `recover` accepts that incomplete record. The fixture covers upload uncertainty followed by resumption.

3. **Still open — recovery warning can be lost after a crash (fix-now).** `finish` saves `recovery.reported = true` before the caller delivers the result. A crash between that save and printing leaves subsequent reconciliation silent—the new test explicitly expects silence once marked reported. Persisting the history helps, but marking it reported before delivery does not satisfy the stated “always reported urgently” requirement. Preserve an outstanding warning until delivery is acknowledged, or provide a durable urgent notification.

4. **Resolved — malformed-pointer sequence.** `wellFormed` checks the complete three-field shape before using its sequence. The fixtures cover numeric-only, exhausted-but-malformed, and extra-field pointers.

5. **Resolved — every frozen snapshot checked.** `upload` verifies every snapshot’s files before digest deduplication. The shared-blob corruption fixture covers the skipped-copy case.

**New fix-now finding:** In `writer.mjs:finish`, a `prune` failure replaces `done.reason`, erasing the required recovery timestamp and unverified-history warning while the saved record already says it was reported. Append the retention error while preserving the recovery warning, and add a recovery-completion fixture with failing retention.

The supplied output shows **19 tests passed, 0 failed**. Shell startup failed with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`, so I could not inspect files or rerun checks. D contains no gate implementation changes; the authorization and shared-selection test results support those behaviors, but do not establish an independent gate review. Independent `/verify` remains pending.

**What it means:** Recovery now resumes and validates its inputs more reliably, but its mandatory history warning can still disappear. The evidence does not establish the full Outcome.

Ready to merge: no
## Builder answers

R1-3 (warning lost after a crash) -> the record keeps `recovery.reported: false` after the recovery commits; every
command on that app (reconcile, publish, rollback, republish, recover) adds `urgent: true` and the URGENT reason to
its result while that holds; `reported` becomes true only through `acknowledge(app)`, which the CLI calls after it
has written the result out. A crash anywhere before the acknowledgement means the next command reports it again:
at least once, never lost (fixture: completion reports urgent, the next reconcile reports it again, after
acknowledge it is silent). New (prune replacing the reason) -> retention runs first and sets its reason; the urgent
warning is then prefixed to any existing reason, never replacing it (fixture: recovery completing while the frozen
store is unwritable: urgent, reason "URGENT: ...; retention failed (the release is complete)"). On the gate-review
note: the gate code itself (src/serve.mjs) is unchanged since round 1, where it was reviewed with its route and
shared-selection tests. Mutation checks, throwaway copy: acknowledge a no-op -> fail 1; warning not repeated -> fail
5; retention replacing the warning -> fail 1. Full `npm test` passes (320).

## D. Diff since round 2

```diff
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
index e8d4127..8b6e00e 100644
--- a/scripts/publish.mjs
+++ b/scripts/publish.mjs
@@ -47,6 +47,7 @@ try {
     const r = await ({ init: () => w.init(app), reconcile: () => w.reconcile(app), publish: () => w.publish(frozen()),
       rollback: () => w.rollback(app), republish: () => w.republish(app), recover: () => w.recover(frozen()) })[cmd]();
     console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
+    if (r.urgent) await w.acknowledge(app); // only after the report above was written out
     process.exit(r.result === 'completed' ? (r.urgent ? 4 : 0) : r.result === 'refused' ? 2 : 3);
   }
 } catch (e) {
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index 865a6c6..faff629 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -65,10 +65,6 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
   async function finish(rec) {
     Object.assign(rec, { prior: rec.committed, committed: rec.pending.state, pending: null, completed: now() });
     const done = { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
-    if (rec.recovery && !rec.recovery.reported) { // whoever finishes a recovery reports it, even after a crash
-      Object.assign(done, { urgent: true, reason: `URGENT: publisher record rebuilt at ${new Date(rec.recovery.at).toISOString()} (${rec.recovery.note}); history before it unverified` });
-      rec.recovery.reported = true; // in the same atomic save as the commit (residual: a crash before printing)
-    }
     save(rec);
     try { prune(rec); } catch (e) { done.reason = `retention failed (the release is complete): ${e.message}`; }
     return done;
@@ -136,7 +132,13 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     const release = await lock(path.join(state, 'locks', `${app}.lock`));
     if (!release) return { result: 'refused', reason: 'another publisher holds this app' };
     try {
-      return await fn();
+      const res = await fn();
+      let rec = null; try { rec = load(app); } catch { /* reported by the next command */ }
+      if (rec?.recovery && !rec.recovery.reported && rec.committed) { // repeated on every command until acknowledged
+        const urgent = `URGENT: publisher record rebuilt at ${new Date(rec.recovery.at).toISOString()} (${rec.recovery.note}); history before it unverified`;
+        Object.assign(res, { urgent: true, reason: res.reason ? `${urgent}; ${res.reason}` : urgent });
+      }
+      return res;
     } catch (e) {
       return { result: 'refused', reason: e.message };
     } finally { await release(); }
@@ -155,6 +157,12 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     return readBack(`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s)));
   }
   return {
+    // The caller acknowledges an urgent recovery report only after it has delivered it (at least once, never lost).
+    acknowledge: (app) => locked(app, async () => {
+      const rec = load(app);
+      if (rec?.recovery && rec.committed) { rec.recovery.reported = true; save(rec); }
+      return { result: 'completed', reason: 'acknowledged' };
+    }),
     reconcile: (app) => locked(app, () => withRecord(app, async (rec, r) => r ?? { result: 'completed', reason: 'nothing pending' })),
     init: (app) => locked(app, async () => {
       if (load(app)) throw new Refused('a record already exists');
diff --git a/test/publish-recovery.test.mjs b/test/publish-recovery.test.mjs
index 8c647fb..7962163 100644
--- a/test/publish-recovery.test.mjs
+++ b/test/publish-recovery.test.mjs
@@ -134,11 +134,27 @@ test('recover: an uncertain upload resumes on the next recover; a crash after th
   kv.after = () => {};
   const r = await w.reconcile('hello');
   assert.equal(r.result, 'completed'); assert.equal(r.urgent, true); assert.match(r.reason, /^URGENT: publisher record rebuilt/);
+  assert.equal(rec().recovery.reported, false, 'not acknowledged yet');
+  const again = await w.reconcile('hello');
+  assert.equal(again.urgent, true, 'reported again until acknowledged (a crash before delivery loses nothing)');
+  await w.acknowledge('hello');
   assert.equal(rec().recovery.reported, true);
-  assert.equal((await w.reconcile('hello')).urgent, undefined, 'reported once');
+  assert.equal((await w.reconcile('hello')).urgent, undefined, 'silent once acknowledged');
   assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
 });
 
+test('a retention failure on the recovery\'s completion keeps the urgent warning and adds its own reason (r2)', async () => {
+  fs.rmSync(recFile());
+  for (let v = 4; v <= 7; v++) release(String(v));
+  const r3 = release('3');
+  fs.chmodSync(path.join(state, 'frozen/hello'), 0o500);
+  let r;
+  try { r = await w.recover(r3); } catch (e) { fs.chmodSync(path.join(state, 'frozen/hello'), 0o700); throw e; }
+  fs.chmodSync(path.join(state, 'frozen/hello'), 0o700);
+  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true);
+  assert.match(r.reason, /^URGENT: publisher record rebuilt .*; retention failed \(the release is complete\)/);
+});
+
 test('recover reads a seq only from a well-formed pointer (r1)', async () => {
   for (const [bytes, seq] of [['{"seq":41}', 1], [JSON.stringify({ seq: Number.MAX_SAFE_INTEGER }), 1], [JSON.stringify({ current: 'x', previous: null, seq: 7, extra: 1 }), 1]]) {
     fs.rmSync(recFile(), { force: true }); fs.rmSync(path.join(state, 'record'), { recursive: true, force: true });
```

## Evidence

```
✔ republish after a namespace deletion writes current and previous again with seq + 1 (178.030125ms)
✔ republish refuses when the store was not reset, and an ordinary publish refuses a reset store (117.892281ms)
✔ republish: death before the PUT, and a successful PUT then a cached negative read, both reconcile with the ledger intact (226.561878ms)
✔ republish refuses when a frozen copy changed on disk (contents come only from trusted local bytes) (94.072272ms)
✔ recover after a lost record: seq above the stored one, previous null, contents from the tag, reported urgent (129.054949ms)
✔ recover ignores a hostile stored pointer for content, reports a malformed one, refuses an exhausted seq (186.741502ms)
✔ recover: an uncertain upload resumes on the next recover; a crash after the PUT still reports urgent on reconcile (r1) (151.607199ms)
✔ a retention failure on the recovery's completion keeps the urgent warning and adds its own reason (r2) (133.599943ms)
✔ recover reads a seq only from a well-formed pointer (r1) (214.727546ms)
✔ republish rechecks every frozen file of both releases, even a blob they share (r1) (105.496635ms)
✔ recover refuses while the record is intact (101.683788ms)
✔ an interrupted recover reconciles: its preimage is the observed stored pointer (144.662039ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1900.308881
```
