# Codex build review bundle: card C6, round 3 (recheck)

Recheck of your round-2 review (R2, verbatim): for each open finding say resolved or still open, with the reason; review the diff since round 2 (D) and its consequential effects for new fix-now findings. Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R2

Four **fix-now** findings remain open. The supplied evidence does not yet establish readiness to merge.

1. **R1-1 — Resolved.** `reconcile <app>` provides recovery without release inputs, and CLI publish reconciles before freezing. The supplied test removes the frozen store before recovery.

2. **R1-2 — Still open, fix-now: CLI reconciliation bypasses preflight.**  
   [publish.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish.mjs) calls `w.reconcile(app)` before freezing and reaching `publish()`’s write-count check. An oversized release can therefore be refused **after a recovery PUT**, contrary to the required preflight condition. The new test invokes `w.publish()` directly and misses this CLI path.

   The invocation can also exceed 200 writes if another publisher leaves a new pending transaction between the CLI’s reconciliation and `w.publish()` acquiring its lock: two reconciliation PUTs plus 197 blobs, manifest and pointer total **201**. Enforce the budget across the entire CLI invocation.

3. **R1-3 — Still open, fix-now: serialization does not fully guarantee spacing.**  
   [ledger.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/ledger.mjs) records `last[key]` before persisting the ledger and executing `send()`. If that interval stalls for over a second, the first request can dispatch late, finish quickly, and the next publisher can dispatch immediately because the recorded timestamp is already old.

   Holding the lock prevents overlap, but the test delays **after** recording the request’s start. Add a delay between timestamp recording and actual PUT dispatch, and enforce spacing from the actual request lifecycle, including failed or interrupted sends.

4. **R1-4 — Still open, fix-now: malformed snapshot maps still pass validation.**  
   In [writer.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/writer.mjs), `validSnap()` accepts `files: []`: arrays satisfy `typeof === 'object'`, and an empty array passes `.every()`. Replacing a valid snapshot’s files with `[]` therefore leaves `validRecord()` accepting it. `commit` also accepts any nonempty string.

   Validate the actual frozen-snapshot schema, including map shape and commit format, and test these parseable corruptions.

5. **R1-5 — Still open, fix-now; partially repaired.**  
   Re-PUT/read-back exceptions now preserve `pointer-uncertain`, and retention failures correctly remain `completed`. However, reconciliation’s initial `await kv.get(key)` remains outside its error handler. A transport failure there escapes to `locked()` as `refused` while persisted `pending` remains and the pointer outcome is unknown. Cover this failure point and preserve the uncertainty result.

6. **R1-6 — Resolved.** Read-back now sleeps the remaining deadline interval and performs the final read. The supplied delayed-visibility test covers the original early-stop failure.

7. **Refinement gap — Resolved in the supplied scope clarification.** Republish crash recovery belongs to C6b; C6’s absent-preimage evidence covers first publish. I could not independently verify the reported C6b note.

I could not independently rerun tests: shell startup failed, and alternate file access required unavailable approval. The supplied focused passes and mutation results support their covered paths; no updated `/verify` result was supplied.

What it means: app-only recovery and deadline handling are improved, but invocation-wide budgeting, actual dispatch spacing, record validation and one reconciliation error path still need correction.

Ready to merge: no
## Builder answers

R1-2 -> the CLI no longer reconciles before publishing: `publish` runs, under one app lock, the preflight (blobs + manifest + pointer + one possible re-PUT <= 200) and only then the reconcile and the upload; no other publisher can create a pending transaction while the lock is held, so one invocation writes at most 200. `reconcile <app>` remains the app-only recovery when a source cannot be frozen. R1-3 -> the ledger records the key time before the send (count reserved first) and again when the request ends, success or failure, all under the ledger lock; the next write to that key waits 1 s from the end of the previous request (test: a publisher stalling 3 s between reservation and dispatch, then two fast ones: dispatches >= 1 s apart, none overlapping). A crash mid-send leaves the pre-send time, the best the publisher can know. R1-4 -> snapshot schema: commit a 40- or 64-hex object id, created an integer, files a non-empty map whose keys pass the eligibility path rule (an array's "0" keys fail it) with 64-hex digests and integer sizes; four new parseable corruptions (files [] and {}, a bad commit, a "../" path). R1-5 -> reconcile's first read is inside the error path: a transport failure is pointer-uncertain with pending kept (test). Mutation checks, throwaway copy: commit format loosened -> fail 1; first read unguarded -> fail 1; spacing only from the reservation -> fail 1. Size now about 240 code lines (kv 40, ledger 25, writer 151, CLI +24).

## D. Diff since round 2

```diff
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
index 3bc10e6..df57260 100644
--- a/scripts/publish.mjs
+++ b/scripts/publish.mjs
@@ -40,11 +40,9 @@ try {
     const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => Date.now();
     const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); return lock(f, spawn); };
     const w = createWriter({ state, kv: kvApi({ token, account: cfg.account, namespace: cfg.namespace }), reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
-    let r = cmd === 'publish' ? await w.reconcile(app) : null; // an interrupted transaction first, before any source is read
-    if (!r || r.result === 'completed') {
-      r = await (cmd === 'init' ? w.init(app) : cmd === 'reconcile' ? w.reconcile(app)
-        : cmd === 'publish' ? w.publish(freeze({ app, version, repo: a.repo, outDir: a.outDir, state })) : w.rollback(app));
-    }
+    // publish freezes first; if the source cannot be frozen, `reconcile <app>` still finishes an interrupted transaction
+    const r = await (cmd === 'init' ? w.init(app) : cmd === 'reconcile' ? w.reconcile(app)
+      : cmd === 'publish' ? w.publish(freeze({ app, version, repo: a.repo, outDir: a.outDir, state })) : w.rollback(app));
     console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
     process.exit(r.result === 'completed' ? 0 : r.result === 'refused' ? 2 : 3);
   }
diff --git a/scripts/publish/ledger.mjs b/scripts/publish/ledger.mjs
index 7757da3..f78443a 100644
--- a/scripts/publish/ledger.mjs
+++ b/scripts/publish/ledger.mjs
@@ -22,10 +22,11 @@ export function writeLedger({ state, lock, now, sleep }) {
       if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
       const at = (l.last[key] ?? -Infinity) + SPACING;
       if (at > t) await sleep(at - t);
+      const put = () => { fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file); };
       l.count += 1; l.last[key] = now();
       for (const [k, v] of Object.entries(l.last)) if (v < now() - 86_400_000) delete l.last[k];
-      fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file); // counted before sending
-      return await send();
+      put(); // counted before sending
+      try { return await send(); } finally { l.last[key] = now(); put(); } // spacing runs from the end of the request
     } finally { await release(); }
   };
 }
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index 1ea34a9..23e57e2 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -6,6 +6,7 @@ import fs from 'node:fs';
 import path from 'node:path';
 import { createHash } from 'node:crypto';
 import { canonicalManifest, readLedger, Refused } from './freeze.mjs';
+import { badPath } from './eligible.mjs';
 
 export const PER_RUN = 200, DEADLINE = 60_000, KEEP = 3;
 const sha = (b) => createHash('sha256').update(b).digest('hex');
@@ -13,8 +14,9 @@ const same = (a, b) => (a === null || b === null ? a === b : Buffer.from(a).equa
 const pointerBytes = (current, previous, seq) => JSON.stringify({ current, previous, seq });
 const manifestOf = (s) => canonicalManifest(s.version, s.created, s.files);
 const isInt = (n) => Number.isSafeInteger(n) && n >= 0, isStr = (x) => typeof x === 'string' && x.length > 0;
-const validSnap = (s) => s && isStr(s.version) && isStr(s.commit) && isInt(s.created) && s.files && typeof s.files === 'object'
-  && Object.values(s.files).every((f) => /^[0-9a-f]{64}$/.test(f?.sha256) && isInt(f?.size));
+const validSnap = (s) => s && isStr(s.version) && /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(s.commit) && isInt(s.created)
+  && s.files && typeof s.files === 'object' && Object.keys(s.files).length > 0 // an array's keys fail badPath below
+  && Object.entries(s.files).every(([p, f]) => !badPath(p) && /^[0-9a-f]{64}$/.test(f?.sha256) && isInt(f?.size));
 function validState(t) { // a trusted state: its pointer bytes agree with its two snapshots
   if (!t || !isStr(t.pointer) || !validSnap(t.current) || !(t.previous === null || validSnap(t.previous))) return false;
   try { const p = JSON.parse(t.pointer); return t.pointer === pointerBytes(t.current.version, t.previous?.version ?? null, p.seq) && isInt(p.seq) && p.seq > 0; } catch { return false; }
@@ -67,7 +69,8 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
       if (await readBack(key, want, [rec.prior?.pointer].filter(Boolean))) return null;
       throw new Refused(want ? 'the stored pointer is absent or not the committed one: store reset (C6b --republish) or another writer (urgent)' : 'pointer still visible for a new app');
     }
-    const v = await kv.get(key);
+    let v;
+    try { v = await kv.get(key); } catch (e) { return { result: 'pointer-uncertain', reason: e.message }; }
     if (same(v, p.state.pointer)) return finish(rec);
     if (!same(v, p.preimage)) throw new Refused(v === null ? 'the stored pointer is absent: store reset (C6b --republish)' : 'another writer changed the pointer (urgent)');
     try {
diff --git a/test/publish-writer.test.mjs b/test/publish-writer.test.mjs
index 7ca3942..1cfa894 100644
--- a/test/publish-writer.test.mjs
+++ b/test/publish-writer.test.mjs
@@ -47,8 +47,9 @@ function release(version, files, app = 'hello') {
   const created = 1_700_000_000_000 + Number(version) * 1000;
   const manifest = canonicalManifest(version, created, digests);
   fs.mkdirSync(path.join(state, 'versions'), { recursive: true });
-  fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify({ version, commit: `c${version}`, tree: `t${version}`, manifest_sha256: sha(manifest) })}\n`);
-  return { app, version, commit: `c${version}`, created, files: digests, manifest, dir };
+  const commit = sha(`commit ${version}`).slice(0, 40);
+  fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify({ version, commit, tree: `t${version}`, manifest_sha256: sha(manifest) })}\n`);
+  return { app, version, commit, created, files: digests, manifest, dir };
 }
 const files = (v) => ({ 'index.html': `<script src="a.js"></script>${v}`, 'a.js': `v${v}`, 'img/x.png': 'PNG' });
 
@@ -72,7 +73,7 @@ test('publish writes blobs, then the manifest, then the pointer; the record hold
   assert.equal(kv.m.get('app/hello/v/1').toString(), r1.manifest);
   const r = rec();
   assert.equal(r.pending, null); assert.equal(r.prior, null);
-  assert.deepEqual(r.committed.current, { version: '1', files: r1.files, commit: 'c1', created: r1.created });
+  assert.deepEqual(r.committed.current, { version: '1', files: r1.files, commit: r1.commit, created: r1.created });
   const r2 = release('2', { ...files(2), 'img/x.png': 'PNG' }); // shares a blob with 1
   kv.puts = [];
   assert.deepEqual(await w.publish(r2), { result: 'completed', version: '2', seq: 2 });
@@ -275,7 +276,7 @@ test('the write ledger: reserved before sending, shared across apps under its lo
 
 test('two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow', async () => {
   const reserve = writeLedger(ledgerOpts), sent = [];
-  const slow = async () => { sent.push(['start', now()]); await sleep(5000); sent.push(['end', now()]); };
+  const slow = async () => { await sleep(3000); sent.push(['start', now()]); sent.push(['end', now()]); }; // stalls between reservation and dispatch
   const fast = async () => { sent.push(['start', now()]); sent.push(['end', now()]); };
   await Promise.all([reserve('blob/shared', slow), reserve('blob/shared', fast), reserve('blob/shared', fast)]);
   const starts = sent.filter(([k]) => k === 'start').map(([, t]) => t);
@@ -283,6 +284,19 @@ test('two publishers writing the same key: dispatches never overlap and are at l
   for (let i = 1; i < sent.length; i += 2) assert.equal(sent[i][0], 'end', 'a dispatch started before the previous one ended');
 });
 
+test('a transport failure on reconcile\'s first read keeps the transaction pointer-uncertain', async () => {
+  await w.publish(release('1', files(1)));
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
+  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
+  kv.before = () => {};
+  const get = kv.get.bind(kv);
+  kv.get = async (k) => { if (k === 'app/hello/pointer') throw new Error('no answer'); return get(k); };
+  const r = await w.reconcile('hello');
+  assert.equal(r.result, 'pointer-uncertain'); assert.ok(rec().pending);
+  kv.get = get;
+  assert.equal((await w.reconcile('hello')).result, 'completed');
+});
+
 test('read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted', async () => {
   const r1 = release('1', files(1)), t0 = clock;
   kv.stale = (key) => (key.startsWith('blob/') && clock - t0 < 40_000 ? null : undefined);
@@ -300,6 +314,10 @@ test('parseable but damaged records refuse', async () => {
     { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { 'a.js': { sha256: 'x', size: 1 } } } } },
     { ...good, pending: { state: good.committed, preimage: 'nope', started: 1 } },
     { ...good, completed: 'soon' },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: [] } } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: {} } } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, commit: 'not-a-commit' } } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { '../x.js': good.committed.current.files['a.js'] } } } },
   ];
   for (const b of bad) {
     fs.writeFileSync(f, JSON.stringify(b));
```

## Evidence

```
✔ publish writes blobs, then the manifest, then the pointer; the record holds the trusted state (121.594096ms)
✔ rollback points to previous with previous null, never naming the bad version (113.851626ms)
✔ rollback refuses, writing nothing, when the previous release is not complete in the store (92.000371ms)
✔ a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates (267.561558ms)
✔ a read-back that stays missing past the deadline ends upload-uncertain with no pointer write (58.73418ms)
✔ visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes (57.089556ms)
✔ lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record (233.339099ms)
✔ first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile (335.628355ms)
✔ a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written (311.677599ms)
✔ a foreign pointer while a transaction is pending is refused; the pending state is kept (233.639975ms)
✔ starting states: a record is never rebuilt from KV; a damaged record refuses (61.598861ms)
✔ one publisher per app: a held lock refuses at once and writes nothing (127.49031ms)
✔ a lock held by a publisher process that dies is released by the OS (123.56886ms)
✔ retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything (393.183403ms)
✔ the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing (62.845808ms)
✔ two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow (65.613691ms)
✔ a transport failure on reconcile's first read keeps the transaction pointer-uncertain (174.242094ms)
✔ read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted (75.642067ms)
✔ parseable but damaged records refuse (177.477912ms)
✔ reconcile needs only the app: an interrupted transaction finishes without the release inputs (158.252761ms)
✔ the write cap covers the whole invocation: an oversized release is refused before reconcile writes anything (166.864336ms)
✔ terminal results follow the persisted state: a failed reconcile re-PUT is pointer-uncertain; a retention failure after commit is still completed (205.201915ms)
✔ the KV wrapper: GET and PUT only, the key only in the header, every error redacted (84.221794ms)
✔ the lock child gets the allowlist environment only, never the release key (23.772101ms)
✔ the CLI removes the key from its environment and never prints it; the config must be 0600 (190.056754ms)
✔ M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix (2360.039792ms)
ℹ tests 26
ℹ suites 0
ℹ pass 26
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 6402.857421
```
