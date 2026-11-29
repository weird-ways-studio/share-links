# Codex build review bundle: card C6, round 2 (recheck)

Recheck of your round-1 review (R1, verbatim): for each finding say resolved or still open, with the reason; review the diff since round 1 (D) and its consequential effects for new fix-now findings. Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R1

The evidence does **not** show C6’s Outcome is met. I found six **fix-now** issues in the supplied diff.

1. **Recovery cannot run with only the app, and freezing precedes reconciliation.**  
   In [publish.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish.mjs), `publish` requires a version and calls `freeze()` before entering the writer’s lock. `rollback <app>` reconciles and then immediately attempts a rollback; `init <app>` refuses an existing record. There is no recovery-only command satisfying item 4’s app-only restart requirement. A source/tag/eligibility failure can also prevent reconciliation of an already prepared transaction. Add an app-only recovery path and test it without the original release inputs.

2. **Reconciliation can exceed the 200-write run cap.**  
   In [writer.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/writer.mjs), `withRecord()` can re-PUT a pending pointer and then continue into `publish()`. The cap counts only the new release’s distinct blobs, manifest and pointer. A reconciliation write followed by 198 new blobs, a manifest and a pointer produces **201 writes**. An oversized release can likewise be refused only after reconciliation has already written. Account for every write in the invocation and enforce the card’s preflight condition.

3. **Reserved timestamps do not guarantee request spacing.**  
   In [ledger.mjs](/home/ben/studio/.worktrees/share-links-c6/scripts/publish/ledger.mjs), the ledger records a scheduled time, releases its lock and sleeps before the caller sends the PUT. A paused publisher can resume after another publisher’s scheduled request and send within one second of it. The current sequential fake-clock test cannot expose that interleaving. Synchronize actual request dispatch for shared keys and test delayed concurrent publishers.

4. **Parseable damaged records are accepted.**  
   `load()` checks only the app and the presence of `committed` and `pending`. For example, `{"app":"hello","committed":null,"pending":null}` is accepted despite lacking required record fields. Malformed nested states also pass this check. Item 7 requires damaged records to refuse, rather than proceed until some later operation happens to fail. Validate the record and its nested transaction/snapshot shapes before using them; add parseable-corruption cases.

5. **Terminal results can contradict the persisted transaction state.**  
   A failed reconcile re-PUT or read-back escapes into `locked()` and returns `refused`, even though `pending` remains and the pointer’s outcome is uncertain. Conversely, `finish()` saves the completed record before pruning; if pruning throws inside `transaction()`, its catch returns `pointer-uncertain` although persisted `pending` is already null. Keep transaction uncertainty tied to the persisted record, and handle post-commit retention failures separately. Test these failure points.

6. **Read-back stops before its stated deadline.**  
   `readBack()` sleeps for 1, 2, 4, 8 and 16 seconds, then returns false because the next 32-second wait would exceed 60 seconds. It therefore stops after approximately **31 seconds**, rejecting a value that becomes visible at 40 seconds. Sleep for the remaining deadline interval and make the final read. The current test checks only that elapsed time is *at most* 60 seconds.

There is also one **refinement gap**: item 4 requests republish crash-recovery evidence, while the supplied scope assigns republish to C6b. The tests show first-publish recovery, not recovery with an existing committed state and an absent preimage. Clarify that evidence boundary rather than counting republish as proven here.

The supplied 19 focused and 291 full-suite passes support the covered cases. I could not independently rerun them: shell startup failed, and alternate file access required unavailable approval. `/verify` remains outstanding as the bundle explicitly states.

What it means: the upload order and ordinary transaction paths have useful coverage, but recovery, write-limit enforcement and damaged-record refusal need fixes before this writer meets the refined card.

Ready to merge: no
## Builder answers

1 -> `reconcile <app>` (writer and CLI) needs only the app; the CLI `publish` reconciles before reading any source; test "reconcile needs only the app" removes the frozen store first. 2 -> publish preflight counts blobs + manifest + pointer + one possible re-PUT before any write (test: 198 blobs with a pending transaction: refused, zero writes); the unreachable per-write counter was removed (rollback and reconcile write at most two pointers). 3 -> the ledger now waits out the spacing and runs the send itself under the ledger lock (test: three concurrent dispatches on one key, one slow: never overlapping, >= 1 s apart). 4 -> strict record validation (types, digests, pointer bytes agreeing with both snapshots, preimage equal to the committed pointer or null); five parseable-damage cases. 5 -> a failed reconcile re-PUT/read-back is pointer-uncertain with pending kept; retention runs after the completed record is saved and its failure is reported as a reason on `completed` (test with an unwritable frozen store). 6 -> read-back sleeps the remaining interval and reads at the deadline (test: visible at 40 s, accepted). Refinement gap -> republish crash-recovery evidence is card C6b's (dated note on C6b); C6 proves the absent-preimage path for a first publish only.

Mutation checks of the new code, run in a throwaway copy (TAP "# fail N" of the writer tests): read-back ending before the deadline -> 1; record validation loosened -> 1; preflight removed -> 1; reconcile failure re-thrown -> 1; retention failure not separated -> 1; send dispatched after the ledger lock -> 1. Size: about 238 code lines now (kv 40, ledger 23, writer 149, CLI +26), up from 209 by these fixes.

## D. Diff since round 1 (df0bc0c -> HEAD)

```diff
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
index b991a49..3bc10e6 100644
--- a/scripts/publish.mjs
+++ b/scripts/publish.mjs
@@ -4,6 +4,7 @@
 //   init <app>                start an empty record for a new app (the stored pointer must be absent) (C6)
 //   publish <app> <version>   freeze, then upload and switch the pointer (C6)
 //   rollback <app>            point back to the previous release (C6)
+//   reconcile <app>           finish or report an interrupted transaction; needs nothing but the app (C6)
 // Config (outside the repository, mode 0600): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
 //   { "state": "<dir>", "account": "...", "namespace": "...", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
 // The release key comes from the caller's environment, SHARE_RELEASE_TOKEN; it is removed from the environment first.
@@ -22,8 +23,8 @@ const [cmd, app, version] = process.argv.slice(2);
 const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
 let red = redactor(token);
 try {
-  if (!['freeze', 'init', 'publish', 'rollback'].includes(cmd) || !app || (['freeze', 'publish'].includes(cmd) && !version)) {
-    throw new Refused('usage: publish.mjs freeze|publish <app> <version> | init|rollback <app>');
+  if (!['freeze', 'init', 'publish', 'rollback', 'reconcile'].includes(cmd) || !app || (['freeze', 'publish'].includes(cmd) && !version)) {
+    throw new Refused('usage: publish.mjs freeze|publish <app> <version> | init|rollback|reconcile <app>');
   }
   if ((fs.statSync(cfgPath).mode & 0o077) !== 0) throw new Refused('the publisher config must be readable by its owner only (0600)');
   const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
@@ -31,7 +32,7 @@ try {
   const state = cfg.state || path.join(os.homedir(), '.local/state/share-links');
   const a = cfg.apps?.[app];
   if (!a) throw new Refused(`no app "${app}" in the publisher config`);
-  const rel = ['freeze', 'publish'].includes(cmd) ? freeze({ app, version, repo: a.repo, outDir: a.outDir, state }) : null;
+  const rel = cmd === 'freeze' ? freeze({ app, version, repo: a.repo, outDir: a.outDir, state }) : null;
   if (cmd === 'freeze') {
     console.log(`FROZEN ${app} ${version}: ${Object.keys(rel.files).length} files, commit ${rel.commit.slice(0, 12)}, eligible`);
   } else {
@@ -39,7 +40,11 @@ try {
     const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => Date.now();
     const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); return lock(f, spawn); };
     const w = createWriter({ state, kv: kvApi({ token, account: cfg.account, namespace: cfg.namespace }), reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
-    const r = await (cmd === 'init' ? w.init(app) : cmd === 'publish' ? w.publish(rel) : w.rollback(app));
+    let r = cmd === 'publish' ? await w.reconcile(app) : null; // an interrupted transaction first, before any source is read
+    if (!r || r.result === 'completed') {
+      r = await (cmd === 'init' ? w.init(app) : cmd === 'reconcile' ? w.reconcile(app)
+        : cmd === 'publish' ? w.publish(freeze({ app, version, repo: a.repo, outDir: a.outDir, state })) : w.rollback(app));
+    }
     console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
     process.exit(r.result === 'completed' ? 0 : r.result === 'refused' ? 2 : 3);
   }
diff --git a/scripts/publish/ledger.mjs b/scripts/publish/ledger.mjs
index 2cc8cca..7757da3 100644
--- a/scripts/publish/ledger.mjs
+++ b/scripts/publish/ledger.mjs
@@ -10,20 +10,22 @@ export class BudgetError extends Error {}
 
 export function writeLedger({ state, lock, now, sleep }) {
   const file = path.join(state, 'writes.json');
-  return async function reserve(key) {
-    const release = await (async () => { for (let i = 0; i < 50; i++) { const r = await lock(`${file}.lock`); if (r) return r; await sleep(100); } })();
+  // reserve(key, send): counts the write, waits out the key's spacing and runs send() -- all under the ledger lock, so
+  // no other publisher can dispatch a write in between (the request is sent while the lock is held).
+  return async function reserve(key, send) {
+    const release = await (async () => { for (let i = 0; i < 600; i++) { const r = await lock(`${file}.lock`); if (r) return r; await sleep(100); } })();
     if (!release) throw new BudgetError('the write ledger stayed locked');
-    let at;
     try {
       const t = now(), day = new Date(t).toISOString().slice(0, 10);
       const l = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { day, count: 0, last: {} };
       if (l.day !== day) Object.assign(l, { day, count: 0 });
       if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
-      at = Math.max(t, (l.last[key] ?? -Infinity) + SPACING);
-      l.count += 1; l.last[key] = at;
-      for (const [k, v] of Object.entries(l.last)) if (v < t - 86_400_000) delete l.last[k];
-      fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file);
+      const at = (l.last[key] ?? -Infinity) + SPACING;
+      if (at > t) await sleep(at - t);
+      l.count += 1; l.last[key] = now();
+      for (const [k, v] of Object.entries(l.last)) if (v < now() - 86_400_000) delete l.last[k];
+      fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file); // counted before sending
+      return await send();
     } finally { await release(); }
-    if (at > now()) await sleep(at - now());
   };
 }
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index 8a82307..1ea34a9 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -12,12 +12,22 @@ const sha = (b) => createHash('sha256').update(b).digest('hex');
 const same = (a, b) => (a === null || b === null ? a === b : Buffer.from(a).equals(Buffer.from(b)));
 const pointerBytes = (current, previous, seq) => JSON.stringify({ current, previous, seq });
 const manifestOf = (s) => canonicalManifest(s.version, s.created, s.files);
+const isInt = (n) => Number.isSafeInteger(n) && n >= 0, isStr = (x) => typeof x === 'string' && x.length > 0;
+const validSnap = (s) => s && isStr(s.version) && isStr(s.commit) && isInt(s.created) && s.files && typeof s.files === 'object'
+  && Object.values(s.files).every((f) => /^[0-9a-f]{64}$/.test(f?.sha256) && isInt(f?.size));
+function validState(t) { // a trusted state: its pointer bytes agree with its two snapshots
+  if (!t || !isStr(t.pointer) || !validSnap(t.current) || !(t.previous === null || validSnap(t.previous))) return false;
+  try { const p = JSON.parse(t.pointer); return t.pointer === pointerBytes(t.current.version, t.previous?.version ?? null, p.seq) && isInt(p.seq) && p.seq > 0; } catch { return false; }
+}
+const validRecord = (r, app) => r?.app === app && (r.committed === null || validState(r.committed)) && (r.prior === null || validState(r.prior))
+  && (r.completed === null || isInt(r.completed)) && (r.pending === null || (validState(r.pending?.state) && isInt(r.pending.started)
+  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer)));
 
 export function createWriter({ state, kv, reserve, lock, now, sleep }) {
   const recFile = (app) => path.join(state, 'record', `${app}.json`);
   const load = (app) => {
     if (!fs.existsSync(recFile(app))) return null;
-    try { const r = JSON.parse(fs.readFileSync(recFile(app), 'utf8')); if (r.app === app && 'committed' in r && 'pending' in r) return r; } catch { /* below */ }
+    try { const r = JSON.parse(fs.readFileSync(recFile(app), 'utf8')); if (validRecord(r, app)) return r; } catch { /* below */ }
     throw new Refused('the publisher record is damaged; recovery is C6b (--recover)');
   };
   const save = (rec) => {
@@ -32,17 +42,23 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
       const v = await kv.get(key);
       if (same(v, want)) return true;
       if (v !== null && !stale.some((s) => same(v, s))) throw new Refused(`${key} holds bytes this publisher never wrote: possible tamper (urgent)`);
-      if (now() - t0 + wait > DEADLINE) return false;
-      await sleep(wait);
+      const left = DEADLINE - (now() - t0);
+      if (left <= 0) return false;
+      await sleep(Math.min(wait, left)); // the last read happens at the deadline
     }
   }
-  async function write(key, bytes) { await reserve(key); await kv.put(key, bytes); }
+  // PER_RUN is enforced before any write: publish's preflight counts its blobs, manifest, pointer and reconcile's one
+  // possible re-PUT; rollback and reconcile write at most two pointers.
+  const send = (key, fn) => reserve(key, fn);
+  const write = (key, bytes) => send(key, () => kv.put(key, bytes));
   const ptrKey = (app) => `app/${app}/pointer`;
 
   async function finish(rec) {
     Object.assign(rec, { prior: rec.committed, committed: rec.pending.state, pending: null, completed: now() });
-    save(rec); prune(rec);
-    return { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
+    save(rec);
+    const done = { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
+    try { prune(rec); } catch (e) { done.reason = `retention failed (the release is complete): ${e.message}`; }
+    return done;
   }
   async function reconcile(rec) {
     const key = ptrKey(rec.app), p = rec.pending;
@@ -54,17 +70,25 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     const v = await kv.get(key);
     if (same(v, p.state.pointer)) return finish(rec);
     if (!same(v, p.preimage)) throw new Refused(v === null ? 'the stored pointer is absent: store reset (C6b --republish)' : 'another writer changed the pointer (urgent)');
-    await write(key, p.state.pointer); // the one re-PUT of identical pending bytes this run
-    return (await readBack(key, p.state.pointer, [p.preimage].filter(Boolean))) ? finish(rec) : { result: 'pointer-uncertain' };
+    try {
+      await write(key, p.state.pointer); // the one re-PUT of identical pending bytes this run
+      if (await readBack(key, p.state.pointer, [p.preimage].filter(Boolean))) return finish(rec);
+    } catch (e) { if (e instanceof Refused) throw e; return { result: 'pointer-uncertain', reason: e.message }; }
+    return { result: 'pointer-uncertain' };
   }
   async function transaction(rec, next) {
-    await reserve(ptrKey(rec.app)); // charged before pending exists, so a refused reservation leaves no transaction
-    rec.pending = { state: next, preimage: rec.committed?.pointer ?? null, started: now() };
-    save(rec);
-    try {
-      await kv.put(ptrKey(rec.app), next.pointer);
+    let sent = false;
+    try { // reserved first: a refused reservation leaves no transaction; pending is saved before the PUT
+      await send(ptrKey(rec.app), async () => {
+        rec.pending = { state: next, preimage: rec.committed?.pointer ?? null, started: now() };
+        save(rec); sent = true;
+        await kv.put(ptrKey(rec.app), next.pointer);
+      });
       if (await readBack(ptrKey(rec.app), next.pointer, [rec.pending.preimage].filter(Boolean))) return finish(rec);
-    } catch (e) { if (e instanceof Refused) throw e; }
+    } catch (e) {
+      if (!sent || (e instanceof Refused && /tamper/.test(e.message))) throw e; // nothing sent, or a foreign value seen
+      return { result: 'pointer-uncertain', reason: e.message };
+    }
     return { result: 'pointer-uncertain' };
   }
   function prune(rec) { // keep current, previous, the prior state's versions and the last KEEP releases; never KV
@@ -89,7 +113,7 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     const rec = load(app);
     if (!rec) throw new Refused(`no record for ${app}: run init first`);
     const r = await reconcile(rec); // an unfinished transaction is finished (or reported) before anything new
-    return r && r.result !== 'completed' ? r : fn(rec);
+    return r && r.result !== 'completed' ? r : fn(rec, r);
   }
   async function complete(app, s) { // a release already in KV must read back equal to its frozen, trusted bytes
     for (const [p, f] of Object.entries(s.files)) {
@@ -99,16 +123,18 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     return readBack(`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s)));
   }
   return {
+    reconcile: (app) => locked(app, () => withRecord(app, async (rec, r) => r ?? { result: 'completed', reason: 'nothing pending' })),
     init: (app) => locked(app, async () => {
       if (load(app)) throw new Refused('a record already exists');
       if (await kv.get(ptrKey(app)) !== null) throw new Refused('a pointer exists but no record: never rebuilt from KV (C6b --recover)');
       save({ app, committed: null, prior: null, pending: null, completed: null });
       return { result: 'completed', version: null };
     }),
-    publish: (rel) => locked(rel.app, () => withRecord(rel.app, async (rec) => {
-      if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
+    publish: (rel) => locked(rel.app, () => {
       const blobs = new Map(Object.entries(rel.files).map(([p, f]) => [f.sha256, p]));
-      if (blobs.size + 2 > PER_RUN) throw new Refused(`${blobs.size + 2} writes needed, at most ${PER_RUN} a run`);
+      if (blobs.size + 3 > PER_RUN) throw new Refused(`up to ${blobs.size + 3} writes needed, at most ${PER_RUN} a run`); // before any write
+      return withRecord(rel.app, async (rec) => {
+      if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
       const uploads = [...blobs].map(([h, p]) => [`blob/${h}`, fs.readFileSync(path.join(rel.dir, p))]);
       uploads.push([`app/${rel.app}/v/${rel.version}`, Buffer.from(rel.manifest)]);
       for (const [key, bytes] of uploads) {
@@ -121,7 +147,8 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
       const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
       const prev = rec.committed?.current ?? null;
       return transaction(rec, { pointer: pointerBytes(rel.version, prev?.version ?? null, seq), current: snap, previous: prev });
-    })),
+      });
+    }),
     rollback: (app) => locked(app, () => withRecord(app, async (rec) => {
       const prev = rec.committed?.previous;
       if (!prev) throw new Refused('no previous release to roll back to');
diff --git a/test/publish-writer.test.mjs b/test/publish-writer.test.mjs
index f144ecb..7ca3942 100644
--- a/test/publish-writer.test.mjs
+++ b/test/publish-writer.test.mjs
@@ -255,14 +255,15 @@ test('retention: the frozen store keeps current, previous, the prior state and t
 test('the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing', async () => {
   const reserve = writeLedger(ledgerOpts), file = path.join(state, 'writes.json');
   fs.writeFileSync(file, JSON.stringify({ day: new Date(clock).toISOString().slice(0, 10), count: DAILY - 1, last: {} }));
-  const both = await Promise.allSettled([reserve('blob/a'), reserve('blob/b')]); // two publishers racing at the limit
+  const nop = async () => {};
+  const both = await Promise.allSettled([reserve('blob/a', nop), reserve('blob/b', nop)]); // two publishers racing at the limit
   assert.deepEqual(both.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
   assert.ok(both.find((x) => x.status === 'rejected').reason instanceof BudgetError);
   assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, DAILY);
   clock = Date.UTC(2027, 0, 11, 0, 0, 1); // next UTC day
-  await reserve('blob/c');
+  await reserve('blob/c', nop);
   assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, 1);
-  sleeps = []; await reserve('blob/c');
+  sleeps = []; await reserve('blob/c', nop);
   assert.ok(sleeps.reduce((a, b) => a + b, 0) >= 1000, 'same key spaced at least 1 s');
   // a publish whose PUT is lost still counted its reservation
   const c0 = JSON.parse(fs.readFileSync(file, 'utf8')).count;
@@ -272,6 +273,80 @@ test('the write ledger: reserved before sending, shared across apps under its lo
   assert.equal(new Set(Object.keys(createWriter({ state, kv, reserve, lock: lk, now, sleep }))).has('delete'), false);
 });
 
+test('two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow', async () => {
+  const reserve = writeLedger(ledgerOpts), sent = [];
+  const slow = async () => { sent.push(['start', now()]); await sleep(5000); sent.push(['end', now()]); };
+  const fast = async () => { sent.push(['start', now()]); sent.push(['end', now()]); };
+  await Promise.all([reserve('blob/shared', slow), reserve('blob/shared', fast), reserve('blob/shared', fast)]);
+  const starts = sent.filter(([k]) => k === 'start').map(([, t]) => t);
+  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 1000, `dispatch ${i} only ${starts[i] - starts[i - 1]} ms after the last`);
+  for (let i = 1; i < sent.length; i += 2) assert.equal(sent[i][0], 'end', 'a dispatch started before the previous one ended');
+});
+
+test('read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted', async () => {
+  const r1 = release('1', files(1)), t0 = clock;
+  kv.stale = (key) => (key.startsWith('blob/') && clock - t0 < 40_000 ? null : undefined);
+  assert.equal((await w.publish(r1)).result, 'completed');
+  assert.ok(clock - t0 >= 40_000);
+});
+
+test('parseable but damaged records refuse', async () => {
+  const f = path.join(state, 'record/hello.json');
+  await w.publish(release('1', files(1)));
+  const good = JSON.parse(fs.readFileSync(f, 'utf8'));
+  const bad = [
+    { app: 'hello', committed: null, pending: null },
+    { ...good, committed: { ...good.committed, pointer: '{"current":"9","previous":null,"seq":1}' } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { 'a.js': { sha256: 'x', size: 1 } } } } },
+    { ...good, pending: { state: good.committed, preimage: 'nope', started: 1 } },
+    { ...good, completed: 'soon' },
+  ];
+  for (const b of bad) {
+    fs.writeFileSync(f, JSON.stringify(b));
+    assert.match((await w.reconcile('hello')).reason, /record is damaged/, JSON.stringify(b).slice(0, 80));
+  }
+  fs.writeFileSync(f, JSON.stringify(good));
+  assert.deepEqual(await w.reconcile('hello'), { result: 'completed', reason: 'nothing pending' });
+});
+
+test('reconcile needs only the app: an interrupted transaction finishes without the release inputs', async () => {
+  await w.publish(release('1', files(1)));
+  kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost'); };
+  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
+  kv.after = () => {};
+  fs.rmSync(path.join(state, 'frozen'), { recursive: true }); // even with the source gone
+  const r = await w.reconcile('hello');
+  assert.equal(r.result, 'completed'); assert.equal(r.version, '2'); assert.equal(rec().committed.current.version, '2'); assert.equal(rec().pending, null);
+});
+
+test('the write cap covers the whole invocation: an oversized release is refused before reconcile writes anything', async () => {
+  await w.publish(release('1', files(1)));
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
+  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
+  kv.before = () => {}; kv.puts = [];
+  const big = Object.fromEntries(Array.from({ length: 198 }, (_, i) => [`f${i}.txt`, `x${i}`]));
+  const r = await w.publish(release('3', { 'index.html': 'i', ...big }));
+  assert.equal(r.result, 'refused'); assert.match(r.reason, /at most 200 a run/);
+  assert.deepEqual(kv.puts, [], 'refused before any write, the pending re-PUT included');
+  assert.equal(rec().pending.state.current.version, '2');
+});
+
+test('terminal results follow the persisted state: a failed reconcile re-PUT is pointer-uncertain; a retention failure after commit is still completed', async () => {
+  await w.publish(release('1', files(1)));
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
+  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
+  const again = await w.reconcile('hello');
+  assert.equal(again.result, 'pointer-uncertain'); assert.ok(rec().pending);
+  kv.before = () => {};
+  for (let v = 3; v <= 6; v++) release(String(v), files(v));
+  fs.chmodSync(path.join(state, 'frozen/hello'), 0o500); // pruning release 3 will fail
+  let r;
+  try { r = await w.reconcile('hello'); } finally { fs.chmodSync(path.join(state, 'frozen/hello'), 0o700); }
+  assert.equal(r.result, 'completed'); assert.match(r.reason, /retention failed \(the release is complete\)/);
+  assert.equal(rec().pending, null); assert.equal(rec().committed.current.version, '2');
+  assert.ok(fs.existsSync(path.join(state, 'frozen/hello/3')), 'the prune really failed');
+});
+
 test('the KV wrapper: GET and PUT only, the key only in the header, every error redacted', async () => {
   const calls = [];
   const fetch = async (url, init) => { calls.push({ url, init }); return new Response('nope', { status: 500 }); };
```

## Evidence

```
✔ publish writes blobs, then the manifest, then the pointer; the record holds the trusted state (125.759473ms)
✔ rollback points to previous with previous null, never naming the bad version (125.942248ms)
✔ rollback refuses, writing nothing, when the previous release is not complete in the store (94.119754ms)
✔ a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates (258.14549ms)
✔ a read-back that stays missing past the deadline ends upload-uncertain with no pointer write (55.106259ms)
✔ visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes (53.939561ms)
✔ lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record (233.964124ms)
✔ first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile (136.07266ms)
✔ a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written (116.312179ms)
✔ a foreign pointer while a transaction is pending is refused; the pending state is kept (94.147271ms)
✔ starting states: a record is never rebuilt from KV; a damaged record refuses (39.657501ms)
✔ one publisher per app: a held lock refuses at once and writes nothing (60.31663ms)
✔ a lock held by a publisher process that dies is released by the OS (86.972474ms)
✔ retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything (294.073885ms)
✔ the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing (49.771081ms)
✔ two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow (45.056653ms)
✔ read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted (52.952632ms)
✔ parseable but damaged records refuse (91.874006ms)
✔ reconcile needs only the app: an interrupted transaction finishes without the release inputs (97.710086ms)
✔ the write cap covers the whole invocation: an oversized release is refused before reconcile writes anything (126.340413ms)
✔ terminal results follow the persisted state: a failed reconcile re-PUT is pointer-uncertain; a retention failure after commit is still completed (113.362641ms)
✔ the KV wrapper: GET and PUT only, the key only in the header, every error redacted (40.971426ms)
✔ the lock child gets the allowlist environment only, never the release key (17.719927ms)
✔ the CLI removes the key from its environment and never prints it; the config must be 0600 (150.828732ms)
✔ M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix (1725.186281ms)
ℹ tests 25
ℹ suites 0
ℹ pass 25
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4407.353746
```

Full `npm test`: 297 pass, 0 fail (before the removal of the unreachable counter; publish tests 44/44 after).
