# Codex build review bundle: card C6, round 4 (recheck)

Recheck of your round-3 review (R3, verbatim): for each of the two open findings say resolved or still open, with the reason; review the diff since round 3 (D) and its consequential effects for new fix-now findings. Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R3

Two **fix-now** findings remain open.

1. **R1-2 — Resolved in the supplied bundle.** The CLI no longer reconciles separately before `publish()`. The single app lock and preflight allowance for one recovery PUT address the invocation-wide budget issue. The supplied test covers refusal before reconciliation writes.

2. **R1-3 — Still open, fix-now: interrupted sends can violate spacing.** Recording completion in `finally` fixes successful and throwing sends, including delayed dispatch. Process termination skips `finally`, however. For example: reserve at 0 s, dispatch at 3 s, terminate at 3.01 s; the next publisher sees the persisted 0 s timestamp and can dispatch immediately. Persist an unfinished-send marker and impose a conservative recovery delay before another same-key dispatch. Test actual process interruption after delayed dispatch.

3. **R1-4 — Still open, fix-now: schema validation still accepts incorrect types.** The added checks reject the four supplied corruptions, but regular expressions coerce values to strings. Consequently, both `commit: ["<40 hex characters>"]` and `sha256: ["<64 hex characters>"]` pass these checks. I independently confirmed both coercions. Require string types explicitly before matching, and test these parseable corruptions.

4. **R1-5 — Resolved.** The initial pending-pointer read now catches transport failures and returns `pointer-uncertain` without clearing pending state. The supplied test exercises failure and subsequent recovery.

R1-1, R1-6 and the scope clarification remain resolved within the previously reviewed scope. I found no additional fix-now finding in the supplied diff beyond the remaining spacing and validation gaps.

Independent repository inspection and test execution remain unavailable: shell startup failed, and the alternate file tool required approval unavailable in this session. The supplied evidence reports **26/26 tests passing**; no updated `/verify` result was supplied.

What it means: invocation budgeting and reconciliation error handling are repaired, but interrupted-send spacing and strict snapshot validation still prevent readiness.

Ready to merge: no
## Builder answers

R1-3 -> before each send the ledger saves `inflight: <key>` (with the count and the key time) under its lock; a normal end, success or failure, clears it and stamps the key at the end. The ledger lock is held for the whole send, so a later reserve that finds `inflight` set knows its publisher died mid-request (the flock child exits with it); the dead request could have reached the store at any moment up to its death, which is before this discovery, so that key's spacing restarts from the discovery time. Test: a real child process reserves, dispatches, is SIGKILLed with its key time backdated 10 s; the next same-key dispatch comes >= 1 s after the dead send is found, and `inflight` is cleared. R1-4 -> `isHex` requires a string and an exact length before matching (commit 40 or 64, sha256 64); two new corruptions (an array commit and an array sha256) refuse. Mutation, throwaway copy: removing the dead-send handling -> fail 1. (Dropping only the `typeof` leaves the length check, which an array already fails, so that mutation does not fail a test.) `npm test` passes.

## D. Diff since round 3

```diff
diff --git a/scripts/publish/ledger.mjs b/scripts/publish/ledger.mjs
index f78443a..5c8fbf8 100644
--- a/scripts/publish/ledger.mjs
+++ b/scripts/publish/ledger.mjs
@@ -19,14 +19,17 @@ export function writeLedger({ state, lock, now, sleep }) {
       const t = now(), day = new Date(t).toISOString().slice(0, 10);
       const l = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { day, count: 0, last: {} };
       if (l.day !== day) Object.assign(l, { day, count: 0 });
+      // A send left unfinished means its publisher died mid-request (the lock is free only once it is gone): its write
+      // may have landed up to now, so that key's spacing restarts from now.
+      if (l.inflight) { l.last[l.inflight] = Math.max(l.last[l.inflight] ?? 0, t); delete l.inflight; }
       if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
       const at = (l.last[key] ?? -Infinity) + SPACING;
       if (at > t) await sleep(at - t);
       const put = () => { fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file); };
-      l.count += 1; l.last[key] = now();
+      l.count += 1; l.last[key] = now(); l.inflight = key;
       for (const [k, v] of Object.entries(l.last)) if (v < now() - 86_400_000) delete l.last[k];
       put(); // counted before sending
-      try { return await send(); } finally { l.last[key] = now(); put(); } // spacing runs from the end of the request
+      try { return await send(); } finally { l.last[key] = now(); delete l.inflight; put(); } // spacing from the request's end
     } finally { await release(); }
   };
 }
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index 23e57e2..08c45b7 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -14,9 +14,10 @@ const same = (a, b) => (a === null || b === null ? a === b : Buffer.from(a).equa
 const pointerBytes = (current, previous, seq) => JSON.stringify({ current, previous, seq });
 const manifestOf = (s) => canonicalManifest(s.version, s.created, s.files);
 const isInt = (n) => Number.isSafeInteger(n) && n >= 0, isStr = (x) => typeof x === 'string' && x.length > 0;
-const validSnap = (s) => s && isStr(s.version) && /^([0-9a-f]{40}|[0-9a-f]{64})$/.test(s.commit) && isInt(s.created)
+const isHex = (x, ...lens) => typeof x === 'string' && /^[0-9a-f]+$/.test(x) && lens.includes(x.length); // no coercion
+const validSnap = (s) => s && isStr(s.version) && isHex(s.commit, 40, 64) && isInt(s.created)
   && s.files && typeof s.files === 'object' && Object.keys(s.files).length > 0 // an array's keys fail badPath below
-  && Object.entries(s.files).every(([p, f]) => !badPath(p) && /^[0-9a-f]{64}$/.test(f?.sha256) && isInt(f?.size));
+  && Object.entries(s.files).every(([p, f]) => !badPath(p) && isHex(f?.sha256, 64) && isInt(f?.size));
 function validState(t) { // a trusted state: its pointer bytes agree with its two snapshots
   if (!t || !isStr(t.pointer) || !validSnap(t.current) || !(t.previous === null || validSnap(t.previous))) return false;
   try { const p = JSON.parse(t.pointer); return t.pointer === pointerBytes(t.current.version, t.previous?.version ?? null, p.seq) && isInt(p.seq) && p.seq > 0; } catch { return false; }
diff --git a/test/publish-writer.test.mjs b/test/publish-writer.test.mjs
index 1cfa894..c756721 100644
--- a/test/publish-writer.test.mjs
+++ b/test/publish-writer.test.mjs
@@ -297,6 +297,24 @@ test('a transport failure on reconcile\'s first read keeps the transaction point
   assert.equal((await w.reconcile('hello')).result, 'completed');
 });
 
+test('a publisher killed mid-send: the next write to that key waits 1 s from when the dead send is found', async () => {
+  const ledgerUrl = new URL('../scripts/publish/ledger.mjs', import.meta.url).href, kvUrl = new URL('../scripts/publish/kv.mjs', import.meta.url).href;
+  fs.mkdirSync(state, { recursive: true });
+  const child = spawn('node', ['--input-type=module', '-e', `import { writeLedger } from ${JSON.stringify(ledgerUrl)}; import { lock } from ${JSON.stringify(kvUrl)};
+    import { spawn } from 'node:child_process';
+    const r = writeLedger({ state: ${JSON.stringify(state)}, lock: (f) => lock(f, spawn), now: Date.now, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) });
+    await r('blob/k', async () => { console.log('dispatched'); await new Promise(() => {}); });`], { stdio: ['ignore', 'pipe', 'inherit'] });
+  await new Promise((ok) => child.stdout.once('data', ok));
+  const backdated = JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8'));
+  backdated.last['blob/k'] -= 10_000; fs.writeFileSync(path.join(state, 'writes.json'), JSON.stringify(backdated)); // as if reserved long ago
+  child.kill('SIGKILL'); await new Promise((ok) => child.once('exit', ok));
+  const real = writeLedger({ state, lock: lk, now: Date.now, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) });
+  const t0 = Date.now(); let at;
+  await real('blob/k', async () => { at = Date.now(); });
+  assert.ok(at - t0 >= 900, `dispatched ${at - t0} ms after finding the dead send`);
+  assert.equal(JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).inflight, undefined);
+});
+
 test('read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted', async () => {
   const r1 = release('1', files(1)), t0 = clock;
   kv.stale = (key) => (key.startsWith('blob/') && clock - t0 < 40_000 ? null : undefined);
@@ -317,6 +335,8 @@ test('parseable but damaged records refuse', async () => {
     { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: [] } } },
     { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: {} } } },
     { ...good, committed: { ...good.committed, current: { ...good.committed.current, commit: 'not-a-commit' } } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, commit: [good.committed.current.commit] } } },
+    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { ...good.committed.current.files, 'a.js': { sha256: [good.committed.current.files['a.js'].sha256], size: 2 } } } } },
     { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { '../x.js': good.committed.current.files['a.js'] } } } },
   ];
   for (const b of bad) {
```

## Evidence

```
✔ publish writes blobs, then the manifest, then the pointer; the record holds the trusted state (172.2274ms)
✔ rollback points to previous with previous null, never naming the bad version (141.418014ms)
✔ rollback refuses, writing nothing, when the previous release is not complete in the store (97.90407ms)
✔ a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates (233.462674ms)
✔ a read-back that stays missing past the deadline ends upload-uncertain with no pointer write (47.912901ms)
✔ visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes (48.291161ms)
✔ lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record (222.89156ms)
✔ first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile (125.349269ms)
✔ a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written (117.293909ms)
✔ a foreign pointer while a transaction is pending is refused; the pending state is kept (91.531536ms)
✔ starting states: a record is never rebuilt from KV; a damaged record refuses (32.884372ms)
✔ one publisher per app: a held lock refuses at once and writes nothing (62.12184ms)
✔ a lock held by a publisher process that dies is released by the OS (87.945184ms)
✔ retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything (235.075241ms)
✔ the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing (38.337025ms)
✔ two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow (39.216328ms)
✔ a transport failure on reconcile's first read keeps the transaction pointer-uncertain (101.317425ms)
✔ a publisher killed mid-send: the next write to that key waits 1 s from when the dead send is found (1096.571016ms)
✔ read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted (58.299564ms)
✔ parseable but damaged records refuse (113.12501ms)
✔ reconcile needs only the app: an interrupted transaction finishes without the release inputs (102.519604ms)
✔ the write cap covers the whole invocation: an oversized release is refused before reconcile writes anything (117.064411ms)
✔ terminal results follow the persisted state: a failed reconcile re-PUT is pointer-uncertain; a retention failure after commit is still completed (116.491363ms)
✔ the KV wrapper: GET and PUT only, the key only in the header, every error redacted (37.145043ms)
✔ the lock child gets the allowlist environment only, never the release key (16.544504ms)
✔ the CLI removes the key from its environment and never prints it; the config must be 0600 (146.61372ms)
✔ M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix (1737.907426ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5561.700358
```
