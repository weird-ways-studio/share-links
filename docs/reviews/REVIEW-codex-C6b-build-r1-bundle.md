# Codex build review bundle: card C6b, round 1

You are the other-model-family reviewer of the build of card C6b of the share-links service. Read only. It adds:
(a) the publisher's recovery modes, which write with the release key; (b) **gate code**: a new public, link-authorized
route `GET /a/<app>/manifest` in the gate Worker's serving module, sharing the entry's release selection; (c) the
checker's judgement of what is served against the publisher's trusted record (wired into the live checker in a later
card); (d) the static "hello" test app. Compare the build with the refined card; do not re-derive context. Sort every
finding with its reason: **fix-now** (the Outcome is not delivered; the build breaks something the card names -- a
standard, a decision, a guarded threat; or it introduces a reachable threat of its own, which for the gate route
includes anything a link holder or an unauthenticated caller could do that it could not before); **later**;
**drift**; **refinement gap**. Builder statements without a source are claims to test. Answer: does the evidence show
the Outcome is met? End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

Context: the gate (src/gate.mjs, unchanged) authorizes every `/a/<app>/...` request by link cookie or token before
calling the serving module, sets the full security header set on every response, accepts GET/HEAD only, and counts
only document loads of `/a/<app>/` as opens. The writer (card C6, reviewed to alignment) records committed, prior and
pending states locally; its transaction, reconcile and ledger are reused here. The repo goes public.

## 1. The refined card: items 9-11 of the refinement (share-links refine/c6, docs/reviews/C6-refine-design.md v5.1, Codex refine r1-r5 aligned), verbatim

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
11. **The "hello" app. [C6b]** `apps/hello/`: `index.html`, `app.js`, `style.css`, `version.txt`, a small PNG -- shows its
    committed version and a tap counter in `localStorage`; relative paths only; passes item 2; served by `createServe`
    over the fake after a fixture publish, it makes no request outside `/a/hello/v/<version>/` (Playwright, one engine,
    C1b's harness).


Also carried to this card (Codex refine r5 note): the republish reconcile fixtures from item 4's evidence (death
before the republish PUT; a successful PUT then a cached negative read, preimage absent, ledger accounting intact).

## 2. The diff (build/c6 3a052a9 -> build/c6b HEAD)

```diff
diff --git a/README.md b/README.md
index 4b14d3e..9ef4b30 100644
--- a/README.md
+++ b/README.md
@@ -48,6 +48,11 @@ Plan: epic ac2d3da0, `studio-os/docs/specifications/beat-em-share/PLAN-ac2d3da0.
   publisher's daily budget and per-key spacing; locks are `flock(1)` children released when the publisher dies. The
   release key comes from `SHARE_RELEASE_TOKEN` and is removed from the environment first. Fixtures only so far: the
   first live publish is card C7.
+- Card C6b (Brain task 81a0ff6b): the publisher's recovery modes (`republish <app>` after a namespace deletion,
+  `recover <app> <version>` after a lost record, reported urgent), the gate's `GET /a/<app>/manifest` (in
+  `src/serve.mjs`, sharing the entry's selection: the checker's live source of what is served),
+  `scripts/check/served.mjs` (judges what is served against the publisher's trusted record; wired into the checker in
+  C7), and `apps/hello/`, the static test app.
 - `src/inert.mjs` -- card C2: the inert Worker both Workers run until C7.
 - `scripts/history-scan.mjs` (`npm run scan-history -- refs/heads/main refs/heads/c2`) -- card C2: fails on any
   personal identity, email, secret, denied studio identifier or id shape in everything a push of those refs
diff --git a/apps/hello/app.js b/apps/hello/app.js
new file mode 100644
index 0000000..8066960
--- /dev/null
+++ b/apps/hello/app.js
@@ -0,0 +1,11 @@
+// The share-links "hello" test app (card C6b): shows its committed version and a tap counter kept on this device
+// only. Everything it loads is a relative path inside /a/hello/v/<version>/; it sends nothing anywhere.
+const count = document.getElementById('count');
+const read = () => { try { return Number(localStorage.getItem('hello.taps')) || 0; } catch { return 0; } };
+count.textContent = String(read());
+document.getElementById('tap').addEventListener('click', () => {
+  const n = read() + 1;
+  try { localStorage.setItem('hello.taps', String(n)); } catch { /* storage blocked: show the tap anyway */ }
+  count.textContent = String(n);
+});
+fetch('version.txt').then((r) => (r.ok ? r.text() : '?')).then((v) => { document.getElementById('version').textContent = v.trim(); });
diff --git a/apps/hello/index.html b/apps/hello/index.html
new file mode 100644
index 0000000..84ef956
--- /dev/null
+++ b/apps/hello/index.html
@@ -0,0 +1,20 @@
+<!doctype html>
+<html lang="en">
+<head>
+<meta charset="utf-8">
+<meta name="viewport" content="width=device-width, initial-scale=1">
+<title>hello</title>
+<link rel="stylesheet" href="style.css">
+<link rel="icon" href="icon.png">
+</head>
+<body>
+<main>
+  <img src="icon.png" alt="" width="48" height="48">
+  <h1>hello</h1>
+  <p>The share-links test app, version <span id="version">?</span>.</p>
+  <button id="tap" type="button">Tap</button>
+  <p>Taps on this phone: <span id="count">0</span></p>
+</main>
+<script src="app.js"></script>
+</body>
+</html>
diff --git a/apps/hello/style.css b/apps/hello/style.css
new file mode 100644
index 0000000..fbcae05
--- /dev/null
+++ b/apps/hello/style.css
@@ -0,0 +1,5 @@
+:root { color-scheme: light dark; --bg: #f7f5f0; --fg: #1d1b18; --accent: #3d6b5a; }
+@media (prefers-color-scheme: dark) { :root { --bg: #1b1a18; --fg: #ece8df; --accent: #8cc7ad; } }
+body { margin: 0; background: var(--bg); color: var(--fg); font: 18px/1.5 system-ui, sans-serif; }
+main { max-width: 28rem; margin: 0 auto; padding: 2rem 16px; text-align: center; }
+button { font: inherit; padding: 0.75rem 2rem; border: 0; border-radius: 999px; background: var(--accent); color: var(--bg); }
diff --git a/apps/hello/version.txt b/apps/hello/version.txt
new file mode 100644
index 0000000..d00491f
--- /dev/null
+++ b/apps/hello/version.txt
@@ -0,0 +1 @@
+1
diff --git a/scripts/check/served.mjs b/scripts/check/served.mjs
new file mode 100644
index 0000000..6bd8876
--- /dev/null
+++ b/scripts/check/served.mjs
@@ -0,0 +1,43 @@
+// Card C6b: judge what the gate serves against the publisher's trusted record (C6-refine-design.md item 10; plan
+// 2.3.5, T6 detection). The checker (wired in C7, with the canary links) fetches GET /a/<app>/manifest and each listed
+// file through /a/<app>/v/<version>/<path>, then calls judgeServed. One rule over three known trusted states:
+// the served pointer equals a known state's pointer exactly, the selected version is that state's current or previous,
+// and every served file and byte equals that version's trusted snapshot. Established mismatches come first; an
+// unreadable answer is never accepted and never hides a mismatch the readable parts show.
+import { createHash } from 'node:crypto';
+
+export const PENDING_WINDOW = 30 * 60_000, PROPAGATION_WINDOW = 10 * 60_000;
+const sha = (b) => createHash('sha256').update(b).digest('hex');
+const norm = (files) => JSON.stringify(Object.keys(files).sort().map((p) => [p, files[p]?.sha256, files[p]?.size]));
+
+// record: the writer's <state>/record/<app>.json. obs: { status, json, assets: { <path>: { status, bytes } } }.
+// Returns { state: 'pass' | 'propagating' | 'fail' | 'unreadable', urgent, why }.
+export function judgeServed(record, obs, now) {
+  const fail = (why) => ({ state: 'fail', urgent: true, why });
+  if (record.pending && now - record.pending.started >= PENDING_WINDOW) return fail('stale publish transaction');
+  const j = obs.status === 200 ? obs.json : null;
+  if (!j?.pointer || typeof j.selected !== 'string' || !j.files || typeof j.files !== 'object') {
+    return { state: 'unreadable', urgent: false, why: 'the manifest route could not be read' };
+  }
+  const bytes = JSON.stringify({ current: j.pointer.current, previous: j.pointer.previous, seq: j.pointer.seq });
+  const fresh = record.completed !== null && now - record.completed < PROPAGATION_WINDOW;
+  const known = [['committed', record.committed, true], ['pending', record.pending?.state, !!record.pending], ['prior', record.prior, fresh]];
+  const hit = known.find(([, s]) => s && s.pointer === bytes);
+  if (!hit) return fail('the served pointer is not one this publisher wrote: pause the app');
+  const [name, s, inWindow] = hit;
+  if (!inWindow) return fail(`the ${name} pointer is still served after its window`);
+  const snap = [s.current, s.previous].find((x) => x?.version === j.selected);
+  if (!snap) return fail('the selected version is not the pointer\'s current or previous');
+  const fallback = snap === s.previous;
+  if (name === 'committed' && fallback && !fresh) return fail('committed release not served (current unreadable past its window)');
+  if (norm(j.files) !== norm(snap.files)) return fail('the served file list differs from the trusted snapshot: pause the app');
+  let unreadable = 0;
+  for (const [p, f] of Object.entries(snap.files)) {
+    const a = obs.assets?.[p];
+    if (a?.status !== 200 || !a.bytes) { unreadable++; continue; }
+    if (a.bytes.length !== f.size || sha(a.bytes) !== f.sha256) return fail(`served ${p} differs from the trusted snapshot: pause the app`);
+  }
+  if (unreadable) return { state: 'unreadable', urgent: false, why: `${unreadable} listed files could not be read` };
+  return name === 'committed' && !fallback ? { state: 'pass', urgent: false, why: 'pointer, files and bytes match' }
+    : { state: 'propagating', urgent: false, why: `${name} state${fallback ? ', previous selected' : ''}, inside its window` };
+}
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
index df57260..e8d4127 100644
--- a/scripts/publish.mjs
+++ b/scripts/publish.mjs
@@ -5,6 +5,8 @@
 //   publish <app> <version>   freeze, then upload and switch the pointer (C6)
 //   rollback <app>            point back to the previous release (C6)
 //   reconcile <app>           finish or report an interrupted transaction; needs nothing but the app (C6)
+//   republish <app>           after a namespace deletion: write the committed current and previous again (C6b)
+//   recover <app> <version>   the record is lost or damaged: start again from the pushed tag (C6b; reported urgent)
 // Config (outside the repository, mode 0600): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
 //   { "state": "<dir>", "account": "...", "namespace": "...", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
 // The release key comes from the caller's environment, SHARE_RELEASE_TOKEN; it is removed from the environment first.
@@ -23,8 +25,8 @@ const [cmd, app, version] = process.argv.slice(2);
 const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
 let red = redactor(token);
 try {
-  if (!['freeze', 'init', 'publish', 'rollback', 'reconcile'].includes(cmd) || !app || (['freeze', 'publish'].includes(cmd) && !version)) {
-    throw new Refused('usage: publish.mjs freeze|publish <app> <version> | init|rollback|reconcile <app>');
+  if (!['freeze', 'init', 'publish', 'rollback', 'reconcile', 'republish', 'recover'].includes(cmd) || !app || (['freeze', 'publish', 'recover'].includes(cmd) && !version)) {
+    throw new Refused('usage: publish.mjs freeze|publish|recover <app> <version> | init|rollback|reconcile|republish <app>');
   }
   if ((fs.statSync(cfgPath).mode & 0o077) !== 0) throw new Refused('the publisher config must be readable by its owner only (0600)');
   const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
@@ -41,10 +43,11 @@ try {
     const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); return lock(f, spawn); };
     const w = createWriter({ state, kv: kvApi({ token, account: cfg.account, namespace: cfg.namespace }), reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
     // publish freezes first; if the source cannot be frozen, `reconcile <app>` still finishes an interrupted transaction
-    const r = await (cmd === 'init' ? w.init(app) : cmd === 'reconcile' ? w.reconcile(app)
-      : cmd === 'publish' ? w.publish(freeze({ app, version, repo: a.repo, outDir: a.outDir, state })) : w.rollback(app));
+    const frozen = () => freeze({ app, version, repo: a.repo, outDir: a.outDir, state });
+    const r = await ({ init: () => w.init(app), reconcile: () => w.reconcile(app), publish: () => w.publish(frozen()),
+      rollback: () => w.rollback(app), republish: () => w.republish(app), recover: () => w.recover(frozen()) })[cmd]();
     console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
-    process.exit(r.result === 'completed' ? 0 : r.result === 'refused' ? 2 : 3);
+    process.exit(r.result === 'completed' ? (r.urgent ? 4 : 0) : r.result === 'refused' ? 2 : 3);
   }
 } catch (e) {
   console.error(red(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${String(e?.message).split('\n')[0]}`));
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
index 08c45b7..dcf52ce 100644
--- a/scripts/publish/writer.mjs
+++ b/scripts/publish/writer.mjs
@@ -24,7 +24,8 @@ function validState(t) { // a trusted state: its pointer bytes agree with its tw
 }
 const validRecord = (r, app) => r?.app === app && (r.committed === null || validState(r.committed)) && (r.prior === null || validState(r.prior))
   && (r.completed === null || isInt(r.completed)) && (r.pending === null || (validState(r.pending?.state) && isInt(r.pending.started)
-  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer)));
+  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer || (r.committed === null && isStr(r.pending.preimage)))));
+const blobsOf = (...snaps) => new Map(snaps.filter(Boolean).flatMap((s) => Object.entries(s.files).map(([p, f]) => [f.sha256, [s, p]])));
 
 export function createWriter({ state, kv, reserve, lock, now, sleep }) {
   const recFile = (app) => path.join(state, 'record', `${app}.json`);
@@ -80,11 +81,26 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
     } catch (e) { if (e instanceof Refused) throw e; return { result: 'pointer-uncertain', reason: e.message }; }
     return { result: 'pointer-uncertain' };
   }
-  async function transaction(rec, next) {
+  // Uploads each snapshot's blobs and manifest (absent ones only), reading each back; bytesOf(snapshot, path) gives the
+  // trusted local bytes. Returns null, or the upload-uncertain result (no pointer written).
+  async function upload(app, snaps, bytesOf) {
+    const items = [...blobsOf(...snaps)].map(([h, [s, p]]) => [`blob/${h}`, bytesOf(s, p), p]);
+    for (const s of snaps.filter(Boolean)) items.push([`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s))]);
+    for (const [key, bytes, p] of items) {
+      if (key.startsWith('blob/') && sha(bytes) !== key.slice(5)) throw new Refused(`frozen ${p} changed on disk`);
+      const v = await kv.get(key);
+      if (v !== null && !same(v, bytes)) throw new Refused(`${key} holds different bytes: possible tamper (urgent)`);
+      if (v === null) { await write(key, bytes); if (!await readBack(key, bytes)) return { result: 'upload-uncertain', reason: key }; }
+    }
+    return null;
+  }
+  const frozen = (app) => (s, p) => fs.readFileSync(path.join(state, 'frozen', app, s.version, p));
+  const preflight = (n) => { if (n > PER_RUN) throw new Refused(`up to ${n} writes needed, at most ${PER_RUN} a run`); };
+  async function transaction(rec, next, preimage = rec.committed?.pointer ?? null) {
     let sent = false;
     try { // reserved first: a refused reservation leaves no transaction; pending is saved before the PUT
       await send(ptrKey(rec.app), async () => {
-        rec.pending = { state: next, preimage: rec.committed?.pointer ?? null, started: now() };
+        rec.pending = { state: next, preimage, started: now() };
         save(rec); sent = true;
         await kv.put(ptrKey(rec.app), next.pointer);
       });
@@ -135,24 +151,51 @@ export function createWriter({ state, kv, reserve, lock, now, sleep }) {
       return { result: 'completed', version: null };
     }),
     publish: (rel) => locked(rel.app, () => {
-      const blobs = new Map(Object.entries(rel.files).map(([p, f]) => [f.sha256, p]));
-      if (blobs.size + 3 > PER_RUN) throw new Refused(`up to ${blobs.size + 3} writes needed, at most ${PER_RUN} a run`); // before any write
-      return withRecord(rel.app, async (rec) => {
-      if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
-      const uploads = [...blobs].map(([h, p]) => [`blob/${h}`, fs.readFileSync(path.join(rel.dir, p))]);
-      uploads.push([`app/${rel.app}/v/${rel.version}`, Buffer.from(rel.manifest)]);
-      for (const [key, bytes] of uploads) {
-        if (key.startsWith('blob/') && sha(bytes) !== key.slice(5)) throw new Refused(`frozen ${blobs.get(key.slice(5))} changed on disk`);
-        const v = await kv.get(key);
-        if (v !== null && !same(v, bytes)) throw new Refused(`${key} holds different bytes: possible tamper (urgent)`);
-        if (v === null) { await write(key, bytes); if (!await readBack(key, bytes)) return { result: 'upload-uncertain', reason: key }; }
-      }
-      const seq = rec.committed ? JSON.parse(rec.committed.pointer).seq + 1 : 1;
       const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
-      const prev = rec.committed?.current ?? null;
-      return transaction(rec, { pointer: pointerBytes(rel.version, prev?.version ?? null, seq), current: snap, previous: prev });
+      if (manifestOf(snap) !== rel.manifest) throw new Refused('the frozen manifest does not match its files');
+      preflight(blobsOf(snap).size + 3); // blobs, manifest, pointer and reconcile's one possible re-PUT; before any write
+      return withRecord(rel.app, async (rec) => {
+        if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
+        const up = await upload(rel.app, [snap], (s, p) => fs.readFileSync(path.join(rel.dir, p)));
+        if (up) return up;
+        const seq = rec.committed ? JSON.parse(rec.committed.pointer).seq + 1 : 1, prev = rec.committed?.current ?? null;
+        return transaction(rec, { pointer: pointerBytes(rel.version, prev?.version ?? null, seq), current: snap, previous: prev });
       });
     }),
+    // C6b: after a namespace deletion (record intact, pointer absent) -- a reset transaction whose preimage is absent.
+    republish: (app) => locked(app, async () => {
+      const rec = load(app);
+      if (!rec?.committed) throw new Refused('no committed release to republish');
+      if (rec.pending) return (await reconcile(rec)) ?? { result: 'completed' }; // an interrupted republish finishes here
+      const { current, previous } = rec.committed;
+      preflight(blobsOf(current, previous).size + 3);
+      if (await kv.get(ptrKey(app)) !== null) throw new Refused('the store still holds a pointer: not reset, nothing republished');
+      const up = await upload(app, [current, previous], frozen(app));
+      if (up) return up;
+      const seq = JSON.parse(rec.committed.pointer).seq + 1;
+      return transaction(rec, { pointer: pointerBytes(current.version, previous?.version ?? null, seq), current, previous }, null);
+    }),
+    // C6b: the record is lost or damaged. Contents and selection come only from the pushed tag (frozen by the caller);
+    // the stored pointer is read only to choose a seq above it, which cannot prove it exceeds every stored value.
+    recover: (rel) => locked(rel.app, async () => {
+      let rec = null;
+      try { rec = load(rel.app); } catch { /* damaged: recovered below */ }
+      if (rec) throw new Refused('the record is intact: use publish');
+      const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
+      if (manifestOf(snap) !== rel.manifest) throw new Refused('the frozen manifest does not match its files');
+      preflight(blobsOf(snap).size + 2);
+      const seen = await kv.get(ptrKey(rel.app));
+      let seen_seq = 0, note = 'no stored pointer';
+      try { const p = JSON.parse(seen); if (isInt(p.seq)) { seen_seq = p.seq; note = `stored seq ${p.seq}`; } else note = 'malformed stored pointer'; } catch { if (seen) note = 'malformed stored pointer'; }
+      if (seen_seq >= Number.MAX_SAFE_INTEGER - 1) throw new Refused('the stored seq is exhausted');
+      if (fs.existsSync(recFile(rel.app))) fs.renameSync(recFile(rel.app), `${recFile(rel.app)}.damaged-${now()}`);
+      rec = { app: rel.app, committed: null, prior: null, pending: null, completed: null };
+      save(rec);
+      const up = await upload(rel.app, [snap], (s, p) => fs.readFileSync(path.join(rel.dir, p)));
+      if (up) return up;
+      const r = await transaction(rec, { pointer: pointerBytes(rel.version, null, seen_seq + 1), current: snap, previous: null }, seen ? seen.toString() : null);
+      return { ...r, urgent: true, reason: `URGENT: publisher record rebuilt at ${new Date(now()).toISOString()} (${note}); history before it unverified` };
+    }),
     rollback: (app) => locked(app, () => withRecord(app, async (rec) => {
       const prev = rec.committed?.previous;
       if (!prev) throw new Refused('no previous release to roll back to');
diff --git a/src/serve.mjs b/src/serve.mjs
index a4dcc6f..a2e112e 100644
--- a/src/serve.mjs
+++ b/src/serve.mjs
@@ -46,13 +46,27 @@ export function createServe({ releases }) {
     try { const m = await readJson(`app/${app}/v/${v}`); return validManifest(m, v) ? m : null; } catch { return null; }
   };
 
-  async function entry(app) {
+  // One pointer read, then current if its manifest is readable and valid, else previous, else none. The entry and
+  // the manifest route (card C6b: the checker's live source of what is served) share this one selection.
+  async function select(app) {
     const p = await pointer(app);
-    if (!p) return incomplete();
+    if (!p) return null;
     for (const v of [p.current, p.previous]) {
-      if (v !== null && await manifest(app, v)) return redirect(`/a/${app}/v/${v}/`);
+      const m = v !== null ? await manifest(app, v) : null;
+      if (m) return { pointer: p, selected: v, manifest: m };
     }
-    return incomplete();
+    return null;
+  }
+  async function entry(app) {
+    const s = await select(app);
+    return s ? redirect(`/a/${app}/v/${s.selected}/`) : incomplete();
+  }
+  async function served(app) { // the pointer and the selected manifest's files: digests a link holder can fetch anyway
+    const s = await select(app);
+    if (!s) return incomplete();
+    const { current, previous, seq } = s.pointer;
+    return new Response(JSON.stringify({ pointer: { current, previous, seq }, selected: s.selected, files: s.manifest.files }),
+      { status: 200, headers: { 'content-type': 'application/json' } });
   }
 
   async function file(request, app, v, rawPath) {
@@ -77,6 +91,7 @@ export function createServe({ releases }) {
     const rest = new URL(request.url).pathname.slice(`/a/${app}/`.length);
     try {
       if (rest === '') return await entry(app);
+      if (rest === 'manifest') return await served(app);
       if (rest === 'version') { const p = await pointer(app); return p ? plain(200, p.current) : incomplete(); }
       const m = /^v\/([^/]+)\/(.*)$/.exec(rest);
       return m && VERSION.test(m[1]) ? await file(request, app, m[1], m[2]) : notFound();
diff --git a/test/hello.test.mjs b/test/hello.test.mjs
new file mode 100644
index 0000000..45e952a
--- /dev/null
+++ b/test/hello.test.mjs
@@ -0,0 +1,54 @@
+// Card C6b: the "hello" test app (C6-refine-design.md item 11). It passes the eligibility check, and served by the
+// real gate serving code over the KV fake it loads, counts taps on the device and requests nothing outside
+// /a/hello/v/<version>/. Needs Playwright (Chromium); SKIP_BROWSER=1 is a development-only skip, leaving it unproven.
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import http from 'node:http';
+import fs from 'node:fs';
+import path from 'node:path';
+import { eligibility } from '../scripts/publish/eligible.mjs';
+import { createServe } from '../src/serve.mjs';
+import { EventualKV, publish } from './fake-kv.mjs';
+import { loadPlaywright } from './hostile/harness.mjs';
+
+const DIR = path.join(import.meta.dirname, '../apps/hello');
+const files = () => new Map(fs.readdirSync(DIR).map((f) => [f, fs.readFileSync(path.join(DIR, f))]));
+
+test('hello passes the eligibility check and carries its version in a committed file', () => {
+  assert.deepEqual(eligibility(files()), { ok: true, reasons: [] });
+  assert.match(fs.readFileSync(path.join(DIR, 'version.txt'), 'utf8'), /^[0-9A-Za-z][0-9A-Za-z._-]{0,39}\n$/);
+});
+
+test('hello in a browser: loads, counts taps on the device, requests nothing outside its version path', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
+  const pw = await loadPlaywright();
+  assert.ok(pw, 'Playwright is required (SKIP_BROWSER=1 skips, leaving this unproven)');
+  const kv = new EventualKV(() => Date.now());
+  const version = fs.readFileSync(path.join(DIR, 'version.txt'), 'utf8').trim();
+  await publish(kv, 'hello', version, Object.fromEntries([...files()].map(([p, b]) => [p, new Uint8Array(b)])));
+  const serve = createServe({ releases: kv });
+  const seen = [];
+  const server = http.createServer(async (req, res) => {
+    seen.push(req.url);
+    const r = await serve(new Request(`http://local${req.url}`, { headers: { 'sec-fetch-dest': req.headers['sec-fetch-dest'] ?? '' } }), { app: 'hello' });
+    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
+  });
+  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
+  const origin = `http://127.0.0.1:${server.address().port}`;
+  const browser = await pw.chromium.launch();
+  try {
+    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
+    const outside = [], errors = [];
+    page.on('request', (r) => { if (!r.url().startsWith(origin)) outside.push(r.url()); });
+    page.on('pageerror', (e) => errors.push(e.message));
+    await page.goto(`${origin}/a/hello/`);
+    assert.equal(new URL(page.url()).pathname, `/a/hello/v/${version}/`);
+    await page.waitForFunction((v) => document.getElementById('version').textContent === v, version);
+    await page.click('#tap'); await page.click('#tap');
+    assert.equal(await page.textContent('#count'), '2');
+    await page.reload();
+    assert.equal(await page.textContent('#count'), '2', 'kept on the device');
+    assert.deepEqual(outside, []); assert.deepEqual(errors, []);
+    const bad = seen.filter((u) => u !== '/a/hello/' && !u.startsWith(`/a/hello/v/${version}/`));
+    assert.deepEqual(bad, [], 'every request after the entry stays inside the version path');
+  } finally { await browser.close(); server.close(); }
+});
diff --git a/test/publish-recovery.test.mjs b/test/publish-recovery.test.mjs
new file mode 100644
index 0000000..c0a1478
--- /dev/null
+++ b/test/publish-recovery.test.mjs
@@ -0,0 +1,138 @@
+// Card C6b: the publisher's recovery modes (C6-refine-design.md item 9) and the republish reconcile evidence carried
+// from item 4 (Codex refine r5 note): republish after a namespace deletion, recover after a lost or damaged record.
+import { test, beforeEach } from 'node:test';
+import assert from 'node:assert/strict';
+import { spawn } from 'node:child_process';
+import { createHash } from 'node:crypto';
+import fs from 'node:fs';
+import os from 'node:os';
+import path from 'node:path';
+import { createWriter } from '../scripts/publish/writer.mjs';
+import { writeLedger } from '../scripts/publish/ledger.mjs';
+import { lock } from '../scripts/publish/kv.mjs';
+import { canonicalManifest } from '../scripts/publish/freeze.mjs';
+
+const sha = (b) => createHash('sha256').update(b).digest('hex');
+class FakeKV { // the REST store; before/after hooks fail a PUT before or after storing; stale(key) overrides a read
+  constructor() { this.m = new Map(); this.puts = []; this.before = () => {}; this.after = () => {}; this.stale = () => undefined; }
+  async get(key) { const s = this.stale(key); if (s !== undefined) return s; return this.m.has(key) ? Buffer.from(this.m.get(key)) : null; }
+  async put(key, bytes) { this.before(key); this.m.set(key, Buffer.from(bytes)); this.puts.push(key); this.after(key); }
+}
+let state, kv, clock, w;
+const now = () => clock, sleep = async (ms) => { clock += ms; };
+const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); return lock(f, spawn); };
+const mk = () => createWriter({ state, kv, reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
+const ptr = () => JSON.parse(kv.m.get('app/hello/pointer'));
+const recFile = () => path.join(state, 'record/hello.json');
+const rec = () => JSON.parse(fs.readFileSync(recFile(), 'utf8'));
+function release(version) { // a frozen release as C6a leaves it
+  const files = { 'index.html': `<script src="a.js"></script>${version}`, 'a.js': `v${version}`, 'img/x.png': 'PNG' };
+  const dir = path.join(state, 'frozen/hello', version), digests = {};
+  for (const [p, c] of Object.entries(files)) {
+    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), c);
+    digests[p] = { sha256: sha(Buffer.from(c)), size: Buffer.byteLength(c) };
+  }
+  const created = 1_700_000_000_000 + Number(version) * 1000, manifest = canonicalManifest(version, created, digests);
+  const commit = sha(`commit ${version}`).slice(0, 40);
+  fs.mkdirSync(path.join(state, 'versions'), { recursive: true });
+  fs.appendFileSync(path.join(state, 'versions/hello.jsonl'), `${JSON.stringify({ version, commit, tree: 't', manifest_sha256: sha(manifest) })}\n`);
+  return { app: 'hello', version, commit, created, files: digests, manifest, dir };
+}
+const wipe = () => { for (const k of [...kv.m.keys()]) kv.m.delete(k); }; // the namespace was deleted
+
+beforeEach(async () => {
+  state = fs.mkdtempSync(path.join(os.tmpdir(), 'c6b-')); kv = new FakeKV(); clock = Date.UTC(2027, 0, 10, 12); w = mk();
+  await w.init('hello'); await w.publish(release('1')); await w.publish(release('2'));
+});
+
+test('republish after a namespace deletion writes current and previous again with seq + 1', async () => {
+  const before = rec().committed;
+  wipe(); kv.puts = [];
+  const r = await w.republish('hello');
+  assert.deepEqual(r, { result: 'completed', version: '2', seq: 3 });
+  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 3 });
+  for (const v of ['1', '2']) assert.equal(kv.m.get(`app/hello/v/${v}`).toString(), canonicalManifest(v, before[v === '2' ? 'current' : 'previous'].created, before[v === '2' ? 'current' : 'previous'].files));
+  assert.equal(kv.puts.at(-1), 'app/hello/pointer');
+  assert.deepEqual(rec().committed.current, before.current);
+});
+
+test('republish refuses when the store was not reset, and an ordinary publish refuses a reset store', async () => {
+  kv.puts = [];
+  assert.match((await w.republish('hello')).reason, /not reset, nothing republished/);
+  assert.deepEqual(kv.puts, []);
+  wipe();
+  assert.match((await w.publish(release('3'))).reason, /absent or not the committed one/);
+});
+
+test('republish: death before the PUT, and a successful PUT then a cached negative read, both reconcile with the ledger intact', async () => {
+  wipe();
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('died before the PUT'); };
+  assert.equal((await w.republish('hello')).result, 'pointer-uncertain');
+  assert.equal(rec().pending.preimage, null);
+  kv.before = () => {};
+  const count = () => JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).count;
+  const c0 = count();
+  assert.equal((await w.republish('hello')).result, 'completed');
+  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 3 });
+  assert.equal(count(), c0 + 1, 'the re-PUT was reserved');
+
+  wipe();
+  kv.stale = (k) => (k === 'app/hello/pointer' ? null : undefined); // the PUT lands; reads stay negative
+  assert.equal((await w.republish('hello')).result, 'pointer-uncertain');
+  let n = 1; kv.stale = (k) => (k === 'app/hello/pointer' && n-- > 0 ? null : undefined);
+  kv.puts = [];
+  assert.equal((await w.reconcile('hello')).result, 'completed');
+  assert.deepEqual(kv.puts, ['app/hello/pointer']);
+  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 4 });
+});
+
+test('republish refuses when a frozen copy changed on disk (contents come only from trusted local bytes)', async () => {
+  wipe();
+  fs.writeFileSync(path.join(state, 'frozen/hello/2/a.js'), 'tampered');
+  assert.match((await w.republish('hello')).reason, /changed on disk/);
+  assert.equal(kv.m.has('app/hello/pointer'), false);
+});
+
+test('recover after a lost record: seq above the stored one, previous null, contents from the tag, reported urgent', async () => {
+  const stored = kv.m.get('app/hello/pointer').toString();
+  fs.rmSync(recFile());
+  assert.match((await w.publish(release('3'))).reason, /no record/);
+  const r = await w.recover(release('3'));
+  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true);
+  assert.match(r.reason, /^URGENT: publisher record rebuilt at .*\(stored seq 2\); history before it unverified$/);
+  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
+  assert.equal(rec().committed.current.version, '3'); assert.equal(rec().prior, null);
+  assert.notEqual(stored, kv.m.get('app/hello/pointer').toString());
+});
+
+test('recover ignores a hostile stored pointer for content, reports a malformed one, refuses an exhausted seq', async () => {
+  fs.writeFileSync(recFile(), '{damaged');
+  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: 'evil', previous: 'evil2', seq: 41 })));
+  let r = await w.recover(release('3'));
+  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 42 });
+  assert.equal(rec().committed.previous, null, 'nothing taken from the hostile pointer but its seq');
+  assert.ok(fs.readdirSync(path.join(state, 'record')).some((n) => n.startsWith('hello.json.damaged-')), 'the damaged record is kept aside');
+  fs.rmSync(recFile());
+  kv.m.set('app/hello/pointer', Buffer.from('not json'));
+  r = await w.recover(release('4'));
+  assert.match(r.reason, /malformed stored pointer/); assert.deepEqual(ptr(), { current: '4', previous: null, seq: 1 });
+  fs.rmSync(recFile());
+  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: 'x', previous: null, seq: Number.MAX_SAFE_INTEGER })));
+  assert.match((await w.recover(release('5'))).reason, /seq is exhausted/);
+  assert.match((await w.recover(release('5'))).reason, /seq is exhausted/);
+});
+
+test('recover refuses while the record is intact', async () => {
+  kv.puts = [];
+  assert.match((await w.recover(release('3'))).reason, /record is intact: use publish/);
+  assert.deepEqual(kv.puts, []);
+});
+
+test('an interrupted recover reconciles: its preimage is the observed stored pointer', async () => {
+  fs.rmSync(recFile());
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
+  assert.equal((await w.recover(release('3'))).result, 'pointer-uncertain');
+  kv.before = () => {};
+  assert.equal((await w.reconcile('hello')).result, 'completed');
+  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
+});
diff --git a/test/served.test.mjs b/test/served.test.mjs
new file mode 100644
index 0000000..56a4e88
--- /dev/null
+++ b/test/served.test.mjs
@@ -0,0 +1,122 @@
+// Card C6b: the gate's manifest route (shared selection with the entry) and the checker's judgement of what is served
+// against the publisher's trusted record (C6-refine-design.md item 10).
+import { test, beforeEach } from 'node:test';
+import assert from 'node:assert/strict';
+import { createHash } from 'node:crypto';
+import { createWorker, SECURITY_HEADERS } from '../src/gate.mjs';
+import { INCOMPLETE_TEXT } from '../src/serve.mjs';
+import { FakeRegistry } from './fake-registry.mjs';
+import { EventualKV, publish } from './fake-kv.mjs';
+import { judgeServed, PENDING_WINDOW, PROPAGATION_WINDOW } from '../scripts/check/served.mjs';
+
+const sha = (s) => createHash('sha256').update(s).digest('hex');
+const T0 = Date.UTC(2027, 0, 10, 12), ORIGIN = 'https://gate.example';
+let clock, kv, reg, token, worker, stats;
+const now = () => clock;
+const get = (p, cookie = token, headers = {}) => worker(new Request(ORIGIN + p, { headers: { ...(cookie ? { cookie: `s_hello=${cookie}` } : {}), ...headers } }), { waitUntil() {} });
+
+beforeEach(async () => {
+  clock = T0; kv = new EventualKV(now); reg = new FakeRegistry({ generation: 7 }); reg.addApp('hello');
+  token = await reg.addLink('hello', T0 + 86_400_000 * 30, 5);
+  stats = { rows: [], add(...a) { this.rows.push(a); }, gap() {} };
+  worker = createWorker({ registry: reg, releases: kv, stats, generation: '7', openRule: 'fetch-site', now });
+});
+
+test('the manifest route: authorized like /version, the selected manifest\'s files, the whole pointer, the full header set, never an open', async () => {
+  await publish(kv, 'hello', '1', { 'index.html': 'one', 'a.js': 'A1' });
+  await publish(kv, 'hello', '2', { 'index.html': 'two', 'a.js': 'A2' }, { previous: '1', seq: 2 });
+  const res = await get('/a/hello/manifest', token, { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' });
+  assert.equal(res.status, 200);
+  assert.deepEqual(await res.json(), { pointer: { current: '2', previous: '1', seq: 2 }, selected: '2',
+    files: { 'index.html': { sha256: sha('two'), size: 3 }, 'a.js': { sha256: sha('A2'), size: 2 } } });
+  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(res.headers.get(k), v, k);
+  assert.equal((await get('/a/hello/manifest', null)).status, 403);
+  assert.equal((await get('/a/hello/manifest', 'A'.repeat(22))).status, 403);
+  assert.deepEqual(stats.rows, []);
+});
+
+test('the route uses the entry\'s own selection: current\'s manifest missing -> previous; neither -> incomplete; one pointer read', async () => {
+  await publish(kv, 'hello', '1', { 'index.html': 'one' });
+  await publish(kv, 'hello', '2', { 'index.html': 'two' }, { previous: '1', seq: 2, delays: { manifest: 120_000 } });
+  const m = await (await get('/a/hello/manifest')).json();
+  assert.equal(m.selected, '1'); assert.deepEqual(m.pointer, { current: '2', previous: '1', seq: 2 });
+  assert.match((await get('/a/hello/')).headers.get('location'), /\/v\/1\/$/);
+  const g0 = kv.gets; await get('/a/hello/manifest');
+  assert.equal(kv.gets - g0, 3, 'pointer once, then the two manifests tried'); // pointer, v2 (missing), v1
+  const empty = new EventualKV(now); worker = createWorker({ registry: reg, releases: empty, stats, generation: '7', openRule: 'fetch-site', now });
+  const r = await get('/a/hello/manifest');
+  assert.equal(r.status, 503); assert.equal(await r.text(), INCOMPLETE_TEXT);
+});
+
+// ---- judgeServed: snapshots and states as the writer records them
+const snap = (v, files) => ({ version: v, commit: sha(`c${v}`).slice(0, 40), created: 1, files: Object.fromEntries(Object.entries(files).map(([p, c]) => [p, { sha256: sha(c), size: c.length }])) });
+const S = { 1: snap('1', { 'index.html': 'one', 'a.js': 'A1' }), 2: snap('2', { 'index.html': 'two', 'a.js': 'A2' }), 3: snap('3', { 'index.html': 'three' }) };
+const B = { 1: { 'index.html': 'one', 'a.js': 'A1' }, 2: { 'index.html': 'two', 'a.js': 'A2' }, 3: { 'index.html': 'three' } };
+const ptrBytes = (c, p, seq) => JSON.stringify({ current: c, previous: p, seq });
+const state = (c, p, seq) => ({ pointer: ptrBytes(c, p, seq), current: S[c], previous: p ? S[p] : null });
+const obs = (pointer, selected, { files = S[selected].files, bytes = B[selected], status = {} } = {}) => ({
+  status: 200, json: { pointer, selected, files },
+  assets: Object.fromEntries(Object.keys(files).map((p) => [p, { status: status[p] ?? 200, bytes: bytes[p] !== undefined ? Buffer.from(bytes[p]) : null }])),
+});
+const P = (c, p, seq) => ({ current: c, previous: p, seq });
+const base = { app: 'hello', committed: state('2', '1', 2), prior: state('1', null, 1), pending: null, completed: T0 };
+
+test('S1 steady: the committed pointer with its current\'s trusted bytes passes', () => {
+  assert.equal(judgeServed(base, obs(P('2', '1', 2), '2'), T0 + PROPAGATION_WINDOW * 3).state, 'pass');
+});
+
+test('everything outside the rule fails at once, urgent', () => {
+  const later = T0 + PROPAGATION_WINDOW * 3;
+  for (const [why, o] of [
+    ['another version', obs(P('3', '2', 3), '3')],
+    ['lower seq', obs(P('2', '1', 1), '2')],
+    ['higher seq, no pending', obs(P('2', '1', 9), '2')],
+    ['different previous', obs(P('2', null, 2), '2')],
+    ['foreign pointer still selecting the trusted release (r2 example)', obs(P('X', '2', 2), '2')],
+    ['an extra file in the served manifest', obs(P('2', '1', 2), '2', { files: { ...S[2].files, 'evil.html': { sha256: sha('e'), size: 1 } }, bytes: { ...B[2], 'evil.html': 'e' } })],
+    ['changed bytes', obs(P('2', '1', 2), '2', { bytes: { ...B[2], 'a.js': 'EVIL' } })],
+    ['prior pointer past its window', obs(P('1', null, 1), '1')],
+    ['committed falling back to previous past its window', obs(P('2', '1', 2), '1')],
+  ]) {
+    const r = judgeServed(base, o, later);
+    assert.equal(r.state, 'fail', why); assert.equal(r.urgent, true, why);
+  }
+});
+
+test('S2 publishing: the pending pointer with its trusted snapshot, either selection, inside 30 minutes; an untrusted pending file set fails', () => {
+  const rec = { ...base, pending: { state: state('3', '2', 3), preimage: base.committed.pointer, started: T0 + 1000 } };
+  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '3'), T0 + 2000).state, 'propagating');
+  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '2'), T0 + 2000).state, 'propagating', 'pointer visible, new manifest not yet');
+  assert.equal(judgeServed(rec, obs(P('2', '1', 2), '2'), T0 + 2000).state, 'pass', 'the committed pointer still served');
+  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '3', { files: { 'index.html': { sha256: sha('x'), size: 1 } }, bytes: { 'index.html': 'x' } }), T0 + 2000).state, 'fail');
+  const stale = judgeServed(rec, obs(P('2', '1', 2), '2'), T0 + 1000 + PENDING_WINDOW);
+  assert.equal(stale.state, 'fail'); assert.match(stale.why, /stale publish transaction/);
+});
+
+test('S3 propagating after publish A -> B -> rollback A (r3 example)', () => {
+  const rolled = { app: 'hello', committed: state('1', null, 3), prior: state('2', '1', 2), pending: null, completed: T0 };
+  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2'), T0 + 60_000).state, 'propagating', 'stale B pointer with B\'s trusted bytes');
+  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2', { bytes: { ...B[2], 'a.js': 'ALTERED' } }), T0 + 60_000).state, 'fail');
+  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2'), T0 + PROPAGATION_WINDOW).state, 'fail', 'B still selected after 10 minutes');
+  assert.equal(judgeServed(rolled, obs(P('1', null, 3), '1'), T0 + 60_000).state, 'pass');
+});
+
+test('established mismatches come first; unreadable is the routine exception only when nothing mismatches (r4)', () => {
+  const later = T0 + PROPAGATION_WINDOW * 3;
+  let r = judgeServed(base, obs(P('X', '1', 7), '2', { status: { 'a.js': 503 } }), later);
+  assert.equal(r.state, 'fail', 'a foreign pointer with one asset answering 503');
+  for (const [bad, down] of [['index.html', 'a.js'], ['a.js', 'index.html']]) { // whichever is read first
+    r = judgeServed(base, obs(P('2', '1', 2), '2', { bytes: { ...B[2], [bad]: 'EVIL' }, status: { [down]: 503 } }), later);
+    assert.equal(r.state, 'fail', `a readable byte mismatch in ${bad} with ${down} answering 503`);
+  }
+  r = judgeServed(base, obs(P('2', '1', 2), '2', { status: { 'a.js': 503 } }), later);
+  assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
+  r = judgeServed(base, { status: 503, json: null, assets: {} }, later);
+  assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
+});
+
+test('a checker run immediately after completion: the new pointer passes; the old one is propagating', () => {
+  assert.equal(judgeServed(base, obs(P('2', '1', 2), '2'), T0).state, 'pass');
+  assert.equal(judgeServed(base, obs(P('1', null, 1), '1'), T0).state, 'propagating');
+  assert.equal(judgeServed(base, obs(P('2', '1', 2), '1'), T0).state, 'propagating', 'new current\'s manifest not yet visible');
+});
```

(apps/hello/icon.png: a 48x48 solid-colour PNG generated by a script, 124 bytes.)

## 3. Outcome evidence

```
✔ hello passes the eligibility check and carries its version in a committed file (7.202179ms)
✔ hello in a browser: loads, counts taps on the device, requests nothing outside its version path (1373.446099ms)
✔ republish after a namespace deletion writes current and previous again with seq + 1 (188.629808ms)
✔ republish refuses when the store was not reset, and an ordinary publish refuses a reset store (108.622846ms)
✔ republish: death before the PUT, and a successful PUT then a cached negative read, both reconcile with the ledger intact (244.24014ms)
✔ republish refuses when a frozen copy changed on disk (contents come only from trusted local bytes) (96.580383ms)
✔ recover after a lost record: seq above the stored one, previous null, contents from the tag, reported urgent (162.342852ms)
✔ recover ignores a hostile stored pointer for content, reports a malformed one, refuses an exhausted seq (286.678674ms)
✔ recover refuses while the record is intact (107.999792ms)
✔ an interrupted recover reconciles: its preimage is the observed stored pointer (155.452375ms)
✔ the manifest route: authorized like /version, the selected manifest's files, the whole pointer, the full header set, never an open (73.629539ms)
✔ the route uses the entry's own selection: current's manifest missing -> previous; neither -> incomplete; one pointer read (11.99099ms)
✔ S1 steady: the committed pointer with its current's trusted bytes passes (3.051717ms)
✔ everything outside the rule fails at once, urgent (5.061891ms)
✔ S2 publishing: the pending pointer with its trusted snapshot, either selection, inside 30 minutes; an untrusted pending file set fails (3.046898ms)
✔ S3 propagating after publish A -> B -> rollback A (r3 example) (1.842624ms)
✔ established mismatches come first; unreadable is the routine exception only when nothing mismatches (r4) (2.104599ms)
✔ a checker run immediately after completion: the new pointer passes; the old one is propagating (1.391938ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1554.671536
```

Full `npm test`: 317 pass, 0 fail (Chromium and WebKit fixtures ran). Mutation checks, each in a throwaway copy (TAP
"# fail N" of the recovery and served tests): republish without the not-reset check -> 1; republish preimage not
absent -> 1; recover seq fixed at 1 -> 3; recover exhaustion check removed -> 1; recover with an intact record -> 1;
judge comparing a pointer field from the record instead of the served one -> 6; unreadable before mismatches -> 1;
pending window removed -> 1; committed-fallback window removed -> 1; file-list comparison removed -> 1; entry not
using the shared selection -> 1. `public_repo_guard --all` PASS; `history-scan` with the private deny list PASS.

## 4. /verify results

Not run yet for C6b (an independent agent runs it after this review aligns). C6a and C6 independent /verify: PASS.

## 5. Builder deviations from the card

1. The upload loop is factored out of `publish` into `upload(app, snapshots, bytesOf)` and reused by republish and
   recover; `publish` now also refuses a frozen release whose manifest does not match its files.
2. `republish` with a pending transaction only reconciles it (an interrupted republish finishes there).
3. `recover` keeps the damaged record aside as `<record>.damaged-<ms>`; its result carries `urgent: true` and an
   `URGENT:` reason, and the CLI exits 4 for it.
4. The record validator accepts a pending preimage that is any string when nothing is committed (only `recover`
   creates that: its preimage is the observed stored pointer).
5. The judge returns `{state, urgent, why}` with states pass / propagating / fail / unreadable; the live checker row
   and the C3b-1 timer wiring are C7's.
6. hello shows its version by fetching its own committed `version.txt` (a relative same-origin request).
7. Size: about 119 delivered code lines (writer +38, serve +13, judge 33, CLI +1, hello JS 9, HTML 20, CSS 5) against
   the card's ~95.
