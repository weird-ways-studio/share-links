# Codex build review bundle: card C6 (the release writer), round 1

You are the other-model-family reviewer of the build of card C6 of the share-links service: the c-box writer that
uploads app releases into the releases KV namespace with the release key (blobs, manifest, then the pointer). Read
only. Compare the build with the refined card; do not re-derive context. Sort every finding with its reason:
**fix-now** (the Outcome is not delivered; the build breaks something the card names -- a standard, a decision, a
guarded threat; or it introduces a reachable threat of its own); **later**; **drift**; **refinement gap**. Builder
statements without a source are claims to test. Answer: does the evidence show the Outcome is met? End with exactly
one line: "Ready to merge: yes" or "Ready to merge: no".

Context: the gate Worker (already built, share-links src/serve.mjs) reads `app/<app>/pointer`, `app/<app>/v/<v>`
and `blob/<sha256>` from KV and checks every served file's digest; the writer must never produce a mixed or partial
release, must never trust KV for its own record, must keep the key out of logs, argv, files and child environments,
and makes no live call in this card (fakes only; the first live publish is a later card). The repo goes public. The
freeze and eligibility step (card C6a, already reviewed) sits below this card; this diff is C6a's head -> C6's head.
The owner accepted the size: about 209 code lines, 9 over the 200-line gate, divided inside the card into two commits.

## 1. The refined card: items 3-8 of the refinement (share-links refine/c6, docs/reviews/C6-refine-design.md v5.1, Codex refine r1-r5 aligned), verbatim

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


## 2. The diff (build/c6a ecf59f3 -> build/c6 df0bc0c)

```diff
diff --git a/README.md b/README.md
index d0d08a5..4b14d3e 100644
--- a/README.md
+++ b/README.md
@@ -41,6 +41,13 @@ Plan: epic ac2d3da0, `studio-os/docs/specifications/beat-em-share/PLAN-ac2d3da0.
   ledger, and runs the eligibility check (`scripts/publish/eligible.mjs`: a usefulness check and tripwire for plan
   2.10, not a security control). Nothing is uploaded; the writer is C6. Config and state live outside the repository.
   Refinement: branch `refine/c6`, `docs/reviews/C6-refine-design.md`.
+- `scripts/publish/writer.mjs`, `scripts/publish/kv.mjs`, `scripts/publish/ledger.mjs` -- card C6 (Brain task
+  6753bda2): the release writer. `init <app>`, `publish <app> <version>` and `rollback <app>` upload blobs, then the
+  manifest, read them back, then switch the pointer through a prepare / commit / reconcile transaction recorded in
+  the c-box state (never rebuilt from KV); the KV wrapper has GET and PUT only; a shared write ledger keeps this
+  publisher's daily budget and per-key spacing; locks are `flock(1)` children released when the publisher dies. The
+  release key comes from `SHARE_RELEASE_TOKEN` and is removed from the environment first. Fixtures only so far: the
+  first live publish is card C7.
 - `src/inert.mjs` -- card C2: the inert Worker both Workers run until C7.
 - `scripts/history-scan.mjs` (`npm run scan-history -- refs/heads/main refs/heads/c2`) -- card C2: fails on any
   personal identity, email, secret, denied studio identifier or id shape in everything a push of those refs
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
index 1c178c5..b991a49 100644
--- a/scripts/publish.mjs
+++ b/scripts/publish.mjs
@@ -1,23 +1,49 @@
 #!/usr/bin/env node
-// Card C6a: the release publisher's command line (refinement share-links refine/c6, C6-refine-design.md).
-// C6a ships only `freeze`: freeze a release from its pushed tag and run the eligibility check; nothing is uploaded.
-// Config (outside the repository): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
-//   { "state": "<dir, default ~/.local/state/share-links>", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
+// The release publisher's command line (cards C6a and C6; refinement share-links refine/c6, C6-refine-design.md).
+//   freeze <app> <version>    freeze from the pushed tag and check eligibility; nothing uploaded (C6a)
+//   init <app>                start an empty record for a new app (the stored pointer must be absent) (C6)
+//   publish <app> <version>   freeze, then upload and switch the pointer (C6)
+//   rollback <app>            point back to the previous release (C6)
+// Config (outside the repository, mode 0600): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
+//   { "state": "<dir>", "account": "...", "namespace": "...", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
+// The release key comes from the caller's environment, SHARE_RELEASE_TOKEN; it is removed from the environment first.
+import { spawn } from 'node:child_process';
 import fs from 'node:fs';
 import os from 'node:os';
 import path from 'node:path';
 import { freeze, Refused } from './publish/freeze.mjs';
+import { kvApi, lock, redactor } from './publish/kv.mjs';
+import { writeLedger } from './publish/ledger.mjs';
+import { createWriter } from './publish/writer.mjs';
 
+const token = process.env.SHARE_RELEASE_TOKEN;
+delete process.env.SHARE_RELEASE_TOKEN;
 const [cmd, app, version] = process.argv.slice(2);
 const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
+let red = redactor(token);
 try {
-  if (cmd !== 'freeze' || !app || !version) throw new Refused('usage: publish.mjs freeze <app> <version>');
+  if (!['freeze', 'init', 'publish', 'rollback'].includes(cmd) || !app || (['freeze', 'publish'].includes(cmd) && !version)) {
+    throw new Refused('usage: publish.mjs freeze|publish <app> <version> | init|rollback <app>');
+  }
+  if ((fs.statSync(cfgPath).mode & 0o077) !== 0) throw new Refused('the publisher config must be readable by its owner only (0600)');
   const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
+  red = redactor(token, cfg.account, cfg.namespace);
+  const state = cfg.state || path.join(os.homedir(), '.local/state/share-links');
   const a = cfg.apps?.[app];
   if (!a) throw new Refused(`no app "${app}" in the publisher config`);
-  const r = freeze({ app, version, repo: a.repo, outDir: a.outDir, state: cfg.state || path.join(os.homedir(), '.local/state/share-links') });
-  console.log(`FROZEN ${app} ${version}: ${Object.keys(r.files).length} files, commit ${r.commit.slice(0, 12)}, eligible`);
+  const rel = ['freeze', 'publish'].includes(cmd) ? freeze({ app, version, repo: a.repo, outDir: a.outDir, state }) : null;
+  if (cmd === 'freeze') {
+    console.log(`FROZEN ${app} ${version}: ${Object.keys(rel.files).length} files, commit ${rel.commit.slice(0, 12)}, eligible`);
+  } else {
+    if (!token || !cfg.account || !cfg.namespace) throw new Refused('the release key, account or namespace is not configured');
+    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => Date.now();
+    const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); return lock(f, spawn); };
+    const w = createWriter({ state, kv: kvApi({ token, account: cfg.account, namespace: cfg.namespace }), reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
+    const r = await (cmd === 'init' ? w.init(app) : cmd === 'publish' ? w.publish(rel) : w.rollback(app));
+    console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
+    process.exit(r.result === 'completed' ? 0 : r.result === 'refused' ? 2 : 3);
+  }
 } catch (e) {
-  console.error(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${e.message.split('\n')[0]}`);
+  console.error(red(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${String(e?.message).split('\n')[0]}`));
   process.exit(e instanceof Refused ? 2 : 1);
 }
diff --git a/scripts/publish/kv.mjs b/scripts/publish/kv.mjs
new file mode 100644
index 0000000..fcacc6a
--- /dev/null
+++ b/scripts/publish/kv.mjs
@@ -0,0 +1,49 @@
+// Card C6: the releases KV wrapper (Cloudflare KV REST values API, DOCS). GET and PUT only: there is deliberately no
+// DELETE (C6-refine-design.md item 7). The key goes only into the Authorization header; errors never carry it.
+import { childEnv } from './freeze.mjs';
+
+const API = 'https://api.cloudflare.com/client/v4';
+export class KvError extends Error {}
+
+// Redacts the key, the ids and any 32-hex or longer run from text that leaves the publisher (item 8).
+export const redactor = (...secrets) => (text) => {
+  let t = String(text);
+  for (const s of secrets.filter((x) => typeof x === 'string' && x.length >= 8)) t = t.split(s).join('[redacted]');
+  return t.replace(/[0-9a-f]{32,}/gi, '[redacted]');
+};
+
+export function kvApi({ token, account, namespace, fetch: f = fetch }) {
+  const red = redactor(token, account, namespace);
+  const url = (key) => `${API}/accounts/${account}/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`;
+  const call = async (method, key, body) => {
+    let r;
+    try { r = await f(url(key), { method, body, headers: { authorization: `Bearer ${token}` } }); }
+    catch (e) { throw new KvError(red(`${method} ${key}: no answer (${e?.message ?? e})`)); }
+    return r;
+  };
+  return {
+    async get(key) { // Buffer, or null when the store answers 404 (which may be a stale miss)
+      const r = await call('GET', key);
+      if (r.status === 404) return null;
+      if (r.status !== 200) throw new KvError(red(`GET ${key}: answered ${r.status}`));
+      return Buffer.from(await r.arrayBuffer());
+    },
+    async put(key, bytes) {
+      const r = await call('PUT', key, bytes);
+      if (r.status !== 200) throw new KvError(red(`PUT ${key}: answered ${r.status}`));
+    },
+  };
+}
+
+// The app lock and the ledger lock: an exclusive non-blocking flock(1) held by a child whose stdin is a pipe from
+// this process, so the lock is released when this process dies. The child gets the allowlist environment only.
+export async function lock(file, spawn) {
+  const child = spawn('flock', ['-n', '-x', file, '-c', 'echo held; exec cat >/dev/null'], { env: childEnv(), stdio: ['pipe', 'pipe', 'ignore'] });
+  const held = await new Promise((ok) => {
+    child.stdout.once('data', () => ok(true));
+    child.once('exit', () => ok(false));
+    child.once('error', () => ok(false));
+  });
+  if (!held) return null;
+  return () => new Promise((ok) => { child.once('exit', ok); child.stdin.end(); });
+}
diff --git a/scripts/publish/ledger.mjs b/scripts/publish/ledger.mjs
new file mode 100644
index 0000000..2cc8cca
--- /dev/null
+++ b/scripts/publish/ledger.mjs
@@ -0,0 +1,29 @@
+// Card C6: this publisher's shared daily KV write budget (C6-refine-design.md item 8). One file for every app and mode,
+// changed only under its own lock; each write is reserved before its request is sent, so a crash or lost response
+// still counts it. Writes to the same key are spaced at least 1 s apart across runs and apps (DOCS: 1 write/s/key).
+// 800 is this publisher's budget, not a claim about the account's remaining capacity (other clients count too).
+import fs from 'node:fs';
+import path from 'node:path';
+
+export const DAILY = 800, SPACING = 1000;
+export class BudgetError extends Error {}
+
+export function writeLedger({ state, lock, now, sleep }) {
+  const file = path.join(state, 'writes.json');
+  return async function reserve(key) {
+    const release = await (async () => { for (let i = 0; i < 50; i++) { const r = await lock(`${file}.lock`); if (r) return r; await sleep(100); } })();
+    if (!release) throw new BudgetError('the write ledger stayed locked');
+    let at;
+    try {
+      const t = now(), day = new Date(t).toISOString().slice(0, 10);
+      const l = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { day, count: 0, last: {} };
+      if (l.day !== day) Object.assign(l, { day, count: 0 });
+      if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
+      at = Math.max(t, (l.last[key] ?? -Infinity) + SPACING);
+      l.count += 1; l.last[key] = at;
+      for (const [k, v] of Object.entries(l.last)) if (v < t - 86_400_000) delete l.last[k];
+      fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file);
+    } finally { await release(); }
+    if (at > now()) await sleep(at - now());
+  };
+}
diff --git a/scripts/publish/writer.mjs b/scripts/publish/writer.mjs
new file mode 100644
index 0000000..8a82307
--- /dev/null
+++ b/scripts/publish/writer.mjs
@@ -0,0 +1,133 @@
+// Card C6: the release writer (C6-refine-design.md items 3-7). Order: blobs, manifest, read-back, then the pointer as a
+// prepare / commit / reconcile transaction recorded in <state>/record/<app>.json. The record is built only from local,
+// trusted data (C6a's frozen store and version ledger) and is never rebuilt from what KV holds.
+// Terminal results: completed | refused | upload-uncertain (no pointer write) | pointer-uncertain (pending kept).
+import fs from 'node:fs';
+import path from 'node:path';
+import { createHash } from 'node:crypto';
+import { canonicalManifest, readLedger, Refused } from './freeze.mjs';
+
+export const PER_RUN = 200, DEADLINE = 60_000, KEEP = 3;
+const sha = (b) => createHash('sha256').update(b).digest('hex');
+const same = (a, b) => (a === null || b === null ? a === b : Buffer.from(a).equals(Buffer.from(b)));
+const pointerBytes = (current, previous, seq) => JSON.stringify({ current, previous, seq });
+const manifestOf = (s) => canonicalManifest(s.version, s.created, s.files);
+
+export function createWriter({ state, kv, reserve, lock, now, sleep }) {
+  const recFile = (app) => path.join(state, 'record', `${app}.json`);
+  const load = (app) => {
+    if (!fs.existsSync(recFile(app))) return null;
+    try { const r = JSON.parse(fs.readFileSync(recFile(app), 'utf8')); if (r.app === app && 'committed' in r && 'pending' in r) return r; } catch { /* below */ }
+    throw new Refused('the publisher record is damaged; recovery is C6b (--recover)');
+  };
+  const save = (rec) => {
+    fs.mkdirSync(path.dirname(recFile(rec.app)), { recursive: true, mode: 0o700 });
+    const tmp = `${recFile(rec.app)}.tmp`, fd = fs.openSync(tmp, 'w', 0o600);
+    fs.writeSync(fd, JSON.stringify(rec)); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(tmp, recFile(rec.app));
+  };
+  // Waits for the stored value to equal want: a refusal deadline, not a propagation guarantee. `stale` lists values
+  // that may legitimately still be seen (old pointers); anything else that differs refuses at once.
+  async function readBack(key, want, stale = []) {
+    for (let wait = 1000, t0 = now(); ; wait *= 2) {
+      const v = await kv.get(key);
+      if (same(v, want)) return true;
+      if (v !== null && !stale.some((s) => same(v, s))) throw new Refused(`${key} holds bytes this publisher never wrote: possible tamper (urgent)`);
+      if (now() - t0 + wait > DEADLINE) return false;
+      await sleep(wait);
+    }
+  }
+  async function write(key, bytes) { await reserve(key); await kv.put(key, bytes); }
+  const ptrKey = (app) => `app/${app}/pointer`;
+
+  async function finish(rec) {
+    Object.assign(rec, { prior: rec.committed, committed: rec.pending.state, pending: null, completed: now() });
+    save(rec); prune(rec);
+    return { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
+  }
+  async function reconcile(rec) {
+    const key = ptrKey(rec.app), p = rec.pending;
+    if (!p) {
+      const want = rec.committed?.pointer ?? null;
+      if (await readBack(key, want, [rec.prior?.pointer].filter(Boolean))) return null;
+      throw new Refused(want ? 'the stored pointer is absent or not the committed one: store reset (C6b --republish) or another writer (urgent)' : 'pointer still visible for a new app');
+    }
+    const v = await kv.get(key);
+    if (same(v, p.state.pointer)) return finish(rec);
+    if (!same(v, p.preimage)) throw new Refused(v === null ? 'the stored pointer is absent: store reset (C6b --republish)' : 'another writer changed the pointer (urgent)');
+    await write(key, p.state.pointer); // the one re-PUT of identical pending bytes this run
+    return (await readBack(key, p.state.pointer, [p.preimage].filter(Boolean))) ? finish(rec) : { result: 'pointer-uncertain' };
+  }
+  async function transaction(rec, next) {
+    await reserve(ptrKey(rec.app)); // charged before pending exists, so a refused reservation leaves no transaction
+    rec.pending = { state: next, preimage: rec.committed?.pointer ?? null, started: now() };
+    save(rec);
+    try {
+      await kv.put(ptrKey(rec.app), next.pointer);
+      if (await readBack(ptrKey(rec.app), next.pointer, [rec.pending.preimage].filter(Boolean))) return finish(rec);
+    } catch (e) { if (e instanceof Refused) throw e; }
+    return { result: 'pointer-uncertain' };
+  }
+  function prune(rec) { // keep current, previous, the prior state's versions and the last KEEP releases; never KV
+    const keep = new Set([rec.committed, rec.prior].flatMap((s) => [s?.current?.version, s?.previous?.version]).filter(Boolean));
+    for (const e of readLedger(state, rec.app).slice(-KEEP)) keep.add(e.version);
+    const dir = path.join(state, 'frozen', rec.app);
+    for (const n of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
+      const v = n.replace(/\.source\.json$/, '');
+      if (!keep.has(v) && !n.includes('.tmp-')) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
+    }
+  }
+  async function locked(app, fn) {
+    const release = await lock(path.join(state, 'locks', `${app}.lock`));
+    if (!release) return { result: 'refused', reason: 'another publisher holds this app' };
+    try {
+      return await fn();
+    } catch (e) {
+      return { result: 'refused', reason: e.message };
+    } finally { await release(); }
+  }
+  async function withRecord(app, fn) {
+    const rec = load(app);
+    if (!rec) throw new Refused(`no record for ${app}: run init first`);
+    const r = await reconcile(rec); // an unfinished transaction is finished (or reported) before anything new
+    return r && r.result !== 'completed' ? r : fn(rec);
+  }
+  async function complete(app, s) { // a release already in KV must read back equal to its frozen, trusted bytes
+    for (const [p, f] of Object.entries(s.files)) {
+      const b = fs.readFileSync(path.join(state, 'frozen', app, s.version, p));
+      if (sha(b) !== f.sha256 || !await readBack(`blob/${f.sha256}`, b)) return false;
+    }
+    return readBack(`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s)));
+  }
+  return {
+    init: (app) => locked(app, async () => {
+      if (load(app)) throw new Refused('a record already exists');
+      if (await kv.get(ptrKey(app)) !== null) throw new Refused('a pointer exists but no record: never rebuilt from KV (C6b --recover)');
+      save({ app, committed: null, prior: null, pending: null, completed: null });
+      return { result: 'completed', version: null };
+    }),
+    publish: (rel) => locked(rel.app, () => withRecord(rel.app, async (rec) => {
+      if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
+      const blobs = new Map(Object.entries(rel.files).map(([p, f]) => [f.sha256, p]));
+      if (blobs.size + 2 > PER_RUN) throw new Refused(`${blobs.size + 2} writes needed, at most ${PER_RUN} a run`);
+      const uploads = [...blobs].map(([h, p]) => [`blob/${h}`, fs.readFileSync(path.join(rel.dir, p))]);
+      uploads.push([`app/${rel.app}/v/${rel.version}`, Buffer.from(rel.manifest)]);
+      for (const [key, bytes] of uploads) {
+        if (key.startsWith('blob/') && sha(bytes) !== key.slice(5)) throw new Refused(`frozen ${blobs.get(key.slice(5))} changed on disk`);
+        const v = await kv.get(key);
+        if (v !== null && !same(v, bytes)) throw new Refused(`${key} holds different bytes: possible tamper (urgent)`);
+        if (v === null) { await write(key, bytes); if (!await readBack(key, bytes)) return { result: 'upload-uncertain', reason: key }; }
+      }
+      const seq = rec.committed ? JSON.parse(rec.committed.pointer).seq + 1 : 1;
+      const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
+      const prev = rec.committed?.current ?? null;
+      return transaction(rec, { pointer: pointerBytes(rel.version, prev?.version ?? null, seq), current: snap, previous: prev });
+    })),
+    rollback: (app) => locked(app, () => withRecord(app, async (rec) => {
+      const prev = rec.committed?.previous;
+      if (!prev) throw new Refused('no previous release to roll back to');
+      if (!await complete(app, prev)) throw new Refused(`${prev.version} is not complete in the store; nothing written`);
+      const seq = JSON.parse(rec.committed.pointer).seq + 1;
+      return transaction(rec, { pointer: pointerBytes(prev.version, null, seq), current: prev, previous: null });
+    })),
+  };
+}
diff --git a/test/publish-freeze.test.mjs b/test/publish-freeze.test.mjs
index ef412e1..0420b1d 100644
--- a/test/publish-freeze.test.mjs
+++ b/test/publish-freeze.test.mjs
@@ -133,7 +133,7 @@ test('git children never inherit the caller environment beyond PATH, HOME and LA
 test('the command line refuses with exit 2 and prints no stack', () => {
   const cli = path.join(import.meta.dirname, '../scripts/publish.mjs');
   const cfg = path.join(root, 'cfg.json');
-  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo, outDir: 'dist' } } }));
+  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo, outDir: 'dist' } } }), { mode: 0o600 });
   const go = (...a) => { try { return { code: 0, out: execFileSync('node', [cli, ...a], { env: { ...childEnv(), SHARE_PUBLISH_CONFIG: cfg }, stdio: 'pipe' }).toString() }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
   let r = go('freeze', 'hello', '1');
   assert.equal(r.code, 2); assert.match(r.out, /^REFUSED: tag share\/hello\/1 is not on origin/);
diff --git a/test/publish-writer.test.mjs b/test/publish-writer.test.mjs
new file mode 100644
index 0000000..f144ecb
--- /dev/null
+++ b/test/publish-writer.test.mjs
@@ -0,0 +1,335 @@
+// Card C6: the release writer (C6-refine-design.md items 3-8) against a fake KV REST store with failure injection,
+// stale and cached-negative reads; real flock(1) locks in a throwaway state directory; a fake clock.
+import { test, beforeEach } from 'node:test';
+import assert from 'node:assert/strict';
+import { spawn, execFileSync } from 'node:child_process';
+import { createHash } from 'node:crypto';
+import fs from 'node:fs';
+import os from 'node:os';
+import path from 'node:path';
+import { createWriter, DEADLINE } from '../scripts/publish/writer.mjs';
+import { writeLedger, DAILY, BudgetError } from '../scripts/publish/ledger.mjs';
+import { kvApi, lock, redactor } from '../scripts/publish/kv.mjs';
+import { canonicalManifest } from '../scripts/publish/freeze.mjs';
+import { createServe } from '../src/serve.mjs';
+import { EventualKV } from './fake-kv.mjs';
+
+const sha = (b) => createHash('sha256').update(b).digest('hex');
+class Crash extends Error {}
+// The central store as the REST API shows it, with hooks: before(key) throws before storing (failed request);
+// after(key) throws after storing (lost response); stale(key) returns a value to show instead (stale or negative read).
+class FakeKV {
+  constructor() { this.m = new Map(); this.puts = []; this.before = () => {}; this.after = () => {}; this.stale = () => undefined; this.mirror = null; }
+  async get(key) { const s = this.stale(key); if (s !== undefined) return s; return this.m.has(key) ? Buffer.from(this.m.get(key)) : null; }
+  async put(key, bytes) {
+    this.before(key);
+    this.m.set(key, Buffer.from(bytes)); this.puts.push(key); this.mirror?.(key, Buffer.from(bytes));
+    this.after(key);
+  }
+}
+
+let root, state, kv, clock, sleeps, w, ledgerOpts;
+const now = () => clock;
+const sleep = async (ms) => { sleeps.push(ms); clock += ms; };
+const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); return lock(f, spawn); };
+const mk = () => createWriter({ state, kv, reserve: writeLedger(ledgerOpts), lock: lk, now, sleep });
+const ptr = () => JSON.parse(kv.m.get('app/hello/pointer'));
+const rec = () => JSON.parse(fs.readFileSync(path.join(state, 'record/hello.json'), 'utf8'));
+// A frozen release as C6a leaves it: files in <state>/frozen/<app>/<version>/ and a version ledger line.
+function release(version, files, app = 'hello') {
+  const dir = path.join(state, 'frozen', app, version);
+  const digests = {};
+  for (const [p, c] of Object.entries(files)) {
+    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
+    fs.writeFileSync(path.join(dir, p), c);
+    digests[p] = { sha256: sha(Buffer.from(c)), size: Buffer.byteLength(c) };
+  }
+  const created = 1_700_000_000_000 + Number(version) * 1000;
+  const manifest = canonicalManifest(version, created, digests);
+  fs.mkdirSync(path.join(state, 'versions'), { recursive: true });
+  fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify({ version, commit: `c${version}`, tree: `t${version}`, manifest_sha256: sha(manifest) })}\n`);
+  return { app, version, commit: `c${version}`, created, files: digests, manifest, dir };
+}
+const files = (v) => ({ 'index.html': `<script src="a.js"></script>${v}`, 'a.js': `v${v}`, 'img/x.png': 'PNG' });
+
+beforeEach(async () => {
+  root = fs.mkdtempSync(path.join(os.tmpdir(), 'c6-'));
+  state = path.join(root, 'state');
+  kv = new FakeKV(); clock = Date.UTC(2027, 0, 10, 12); sleeps = [];
+  ledgerOpts = { state, lock: lk, now, sleep };
+  w = mk();
+  assert.equal((await w.init('hello')).result, 'completed');
+});
+
+test('publish writes blobs, then the manifest, then the pointer; the record holds the trusted state', async () => {
+  const r1 = release('1', files(1));
+  assert.deepEqual(await w.publish(r1), { result: 'completed', version: '1', seq: 1 });
+  assert.equal(kv.puts.at(-1), 'app/hello/pointer');
+  assert.equal(kv.puts.at(-2), 'app/hello/v/1');
+  assert.equal(kv.puts.filter((k) => k.startsWith('blob/')).length, 3);
+  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });
+  assert.equal(JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).count, kv.puts.length, 'every write, the pointer too, was reserved');
+  assert.equal(kv.m.get('app/hello/v/1').toString(), r1.manifest);
+  const r = rec();
+  assert.equal(r.pending, null); assert.equal(r.prior, null);
+  assert.deepEqual(r.committed.current, { version: '1', files: r1.files, commit: 'c1', created: r1.created });
+  const r2 = release('2', { ...files(2), 'img/x.png': 'PNG' }); // shares a blob with 1
+  kv.puts = [];
+  assert.deepEqual(await w.publish(r2), { result: 'completed', version: '2', seq: 2 });
+  assert.equal(kv.puts.filter((k) => k.startsWith('blob/')).length, 2, 'the shared blob is not written again');
+  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 2 });
+  assert.equal(rec().prior.current.version, '1');
+  assert.equal((await w.publish(r2)).reason, 'already current');
+});
+
+test('rollback points to previous with previous null, never naming the bad version', async () => {
+  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
+  assert.equal((await w.rollback('hello')).result, 'completed');
+  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 3 });
+  assert.equal(rec().prior.current.version, '2', 'the prior state keeps the bad version\'s trusted snapshot');
+  assert.match((await w.rollback('hello')).reason, /no previous release/);
+});
+
+test('rollback refuses, writing nothing, when the previous release is not complete in the store', async () => {
+  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
+  kv.m.delete(`blob/${sha(Buffer.from('v1'))}`); kv.puts = [];
+  const r = await w.rollback('hello');
+  assert.equal(r.result, 'refused'); assert.match(r.reason, /not complete in the store/);
+  assert.deepEqual(kv.puts, []);
+});
+
+test('a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates', async () => {
+  const r1 = release('1', files(1));
+  const keys = [...new Set(Object.values(r1.files).map((f) => `blob/${f.sha256}`)), 'app/hello/v/1'];
+  for (const k of keys) {
+    kv = new FakeKV(); w = mk(); fs.rmSync(path.join(state, 'record'), { recursive: true }); await w.init('hello');
+    kv.before = (key) => { if (key === k) throw new Error('503'); };
+    const r = await w.publish(r1);
+    assert.equal(r.result, 'refused', k);
+    assert.equal(kv.m.has('app/hello/pointer'), false, `pointer written after a failure at ${k}`);
+    assert.equal(rec().pending, null);
+    kv.before = () => {}; const before = new Set(kv.puts); kv.puts = [];
+    assert.equal((await w.publish(r1)).result, 'completed');
+    assert.ok(kv.puts.every((p) => !before.has(p) || p === 'app/hello/pointer'), 'nothing written twice');
+  }
+});
+
+test('a read-back that stays missing past the deadline ends upload-uncertain with no pointer write', async () => {
+  const r1 = release('1', files(1));
+  kv.stale = (key) => (key.startsWith('blob/') ? null : undefined);
+  const r = await w.publish(r1);
+  assert.equal(r.result, 'upload-uncertain');
+  assert.equal(kv.m.has('app/hello/pointer'), false); assert.equal(rec().pending, null);
+  assert.ok(sleeps.reduce((a, b) => a + b, 0) <= DEADLINE);
+  kv.stale = () => undefined;
+  assert.equal((await w.publish(r1)).result, 'completed');
+});
+
+test('visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes', async () => {
+  const r1 = release('1', files(1));
+  kv.m.set('app/hello/v/1', Buffer.from('{"forged":true}'));
+  let r = await w.publish(r1);
+  assert.equal(r.result, 'refused'); assert.match(r.reason, /possible tamper/);
+  assert.equal(kv.m.get('app/hello/v/1').toString(), '{"forged":true}', 'never overwritten when seen');
+  let hide = true;
+  kv.stale = (key) => (key === 'app/hello/v/1' && hide ? (hide = false, null) : undefined);
+  r = await w.publish(r1);
+  assert.equal(r.result, 'completed');
+  assert.equal(kv.m.get('app/hello/v/1').toString(), r1.manifest, 'only the trusted value is ever written');
+});
+
+test('lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record', async () => {
+  const r1 = release('1', files(1)); await w.publish(r1);
+  const r2 = release('2', files(2));
+  const expected = async () => { kv.after = () => {}; kv.stale = () => undefined; kv.before = () => {}; };
+  const cases = {
+    lost: () => { kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost'); }; },
+    readback: () => { kv.stale = (k) => (k === 'app/hello/pointer' ? Buffer.from(JSON.stringify({ current: '1', previous: null, seq: 1 })) : undefined); },
+    death: () => { kv.after = (k) => { if (k === 'app/hello/pointer') throw new Crash('process died'); }; },
+  };
+  const snap = fs.cpSync.bind(fs);
+  const base = path.join(root, 'base'); snap(state, base, { recursive: true }); const baseKv = new Map(kv.m);
+  let final = null;
+  for (const [name, arrange] of Object.entries(cases)) {
+    fs.rmSync(state, { recursive: true }); snap(base, state, { recursive: true }); kv.m = new Map(baseKv);
+    arrange();
+    const r = await w.publish(r2);
+    assert.equal(r.result, 'pointer-uncertain', name);
+    assert.equal(rec().pending.state.current.version, '2', name);
+    await expected();
+    const again = await w.rollback('hello'); // any command reconciles first; this one then rolls back
+    assert.equal(again.result, 'completed', name);
+    const after = rec();
+    assert.equal(after.prior.current.version, '2', `${name}: reconcile finished 2 before the rollback`);
+    assert.deepEqual(ptr(), { current: '1', previous: null, seq: 3 }, name);
+    final ??= after.committed; assert.deepEqual(after.committed, final, name);
+  }
+});
+
+test('first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile', async () => {
+  const r1 = release('1', files(1));
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Crash('died before the PUT'); };
+  assert.equal((await w.publish(r1)).result, 'pointer-uncertain');
+  assert.equal(rec().pending.preimage, null);
+  kv.before = () => {};
+  assert.equal((await w.publish(r1)).result, 'completed');
+  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });
+
+  fs.rmSync(state, { recursive: true }); kv = new FakeKV(); w = mk(); await w.init('hello');
+  const r1b = release('1', files(1));
+  kv.stale = (k) => (k === 'app/hello/pointer' ? null : undefined); // the PUT lands, reads stay negative
+  assert.equal((await w.publish(r1b)).result, 'pointer-uncertain');
+  let n = 1; kv.stale = (k) => (k === 'app/hello/pointer' && n-- > 0 ? null : undefined);
+  kv.puts = [];
+  assert.equal((await w.publish(r1b)).result, 'completed');
+  assert.deepEqual(kv.puts, ['app/hello/pointer'], 'one re-PUT of the same pending bytes');
+  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });
+});
+
+test('a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written', async () => {
+  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
+  for (const forged of [{ current: '9', previous: '2', seq: 3 }, { current: '2', previous: '1', seq: 1 }, { current: '2', previous: null, seq: 2 }]) {
+    kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify(forged))); kv.puts = []; sleeps = [];
+    const r = await w.publish(release('3', files(3)));
+    assert.equal(r.result, 'refused', JSON.stringify(forged));
+    assert.match(r.reason, /never wrote/, 'refused at once, not after waiting out the deadline');
+    assert.deepEqual(sleeps, []);
+    assert.deepEqual(kv.puts, []);
+    fs.rmSync(path.join(state, 'frozen/hello/3'), { recursive: true }); // the release helper re-adds it
+  }
+  kv.m.delete('app/hello/pointer');
+  assert.match((await w.publish(release('4', files(4)))).reason, /absent or not the committed one/);
+});
+
+test('a foreign pointer while a transaction is pending is refused; the pending state is kept', async () => {
+  await w.publish(release('1', files(1)));
+  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
+  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
+  kv.before = () => {};
+  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: '9', previous: '1', seq: 2 }))); kv.puts = [];
+  const r = await w.publish(release('2', files(2)));
+  assert.equal(r.result, 'refused'); assert.match(r.reason, /another writer/);
+  assert.deepEqual(kv.puts, []);
+  assert.equal(rec().pending.state.current.version, '2');
+});
+
+test('starting states: a record is never rebuilt from KV; a damaged record refuses', async () => {
+  kv.m.set('app/other/pointer', Buffer.from('{"current":"1","previous":null,"seq":1}'));
+  assert.match((await w.init('other')).reason, /never rebuilt from KV/);
+  assert.match((await w.publish(release('1', files(1), 'nope'))).reason, /no record for nope/);
+  assert.match((await w.init('hello')).reason, /already exists/);
+  fs.writeFileSync(path.join(state, 'record/hello.json'), '{not json');
+  assert.match((await w.publish(release('1', files(1)))).reason, /record is damaged/);
+});
+
+test('one publisher per app: a held lock refuses at once and writes nothing', async () => {
+  const release1 = await lk(path.join(state, 'locks/hello.lock'));
+  try {
+    const r = await w.publish(release('1', files(1)));
+    assert.deepEqual(r, { result: 'refused', reason: 'another publisher holds this app' });
+    assert.deepEqual(kv.puts, []);
+  } finally { await release1(); }
+  assert.equal((await w.publish(release('1', files(1)))).result, 'completed');
+});
+
+test('a lock held by a publisher process that dies is released by the OS', async () => {
+  const f = path.join(state, 'locks/x.lock');
+  const kvUrl = new URL('../scripts/publish/kv.mjs', import.meta.url).href;
+  const holder = spawn('node', ['--input-type=module', '-e', `import { lock } from ${JSON.stringify(kvUrl)}; import { spawn } from 'node:child_process';
+    await lock(${JSON.stringify(f)}, spawn); console.log('held'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
+  await new Promise((ok) => holder.stdout.once('data', ok));
+  assert.equal(await lk(f), null, 'held while the publisher lives');
+  holder.kill('SIGKILL'); await new Promise((ok) => holder.once('exit', ok));
+  let rel = null;
+  for (let i = 0; i < 50 && !rel; i++) { rel = await lk(f); if (!rel) await new Promise((ok) => setTimeout(ok, 20)); }
+  assert.ok(rel, 'released after the publisher died'); await rel();
+});
+
+test('retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything', async () => {
+  for (let v = 1; v <= 7; v++) await w.publish(release(String(v), files(v)));
+  const kept = fs.readdirSync(path.join(state, 'frozen/hello')).filter((n) => !n.endsWith('.json')).sort();
+  assert.deepEqual(kept, ['5', '6', '7']);
+  for (let v = 1; v <= 7; v++) assert.ok(kv.m.has(`app/hello/v/${v}`));
+});
+
+test('the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing', async () => {
+  const reserve = writeLedger(ledgerOpts), file = path.join(state, 'writes.json');
+  fs.writeFileSync(file, JSON.stringify({ day: new Date(clock).toISOString().slice(0, 10), count: DAILY - 1, last: {} }));
+  const both = await Promise.allSettled([reserve('blob/a'), reserve('blob/b')]); // two publishers racing at the limit
+  assert.deepEqual(both.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
+  assert.ok(both.find((x) => x.status === 'rejected').reason instanceof BudgetError);
+  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, DAILY);
+  clock = Date.UTC(2027, 0, 11, 0, 0, 1); // next UTC day
+  await reserve('blob/c');
+  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, 1);
+  sleeps = []; await reserve('blob/c');
+  assert.ok(sleeps.reduce((a, b) => a + b, 0) >= 1000, 'same key spaced at least 1 s');
+  // a publish whose PUT is lost still counted its reservation
+  const c0 = JSON.parse(fs.readFileSync(file, 'utf8')).count;
+  kv.before = () => { throw new Error('lost'); };
+  await w.publish(release('1', files(1)));
+  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, c0 + 1);
+  assert.equal(new Set(Object.keys(createWriter({ state, kv, reserve, lock: lk, now, sleep }))).has('delete'), false);
+});
+
+test('the KV wrapper: GET and PUT only, the key only in the header, every error redacted', async () => {
+  const calls = [];
+  const fetch = async (url, init) => { calls.push({ url, init }); return new Response('nope', { status: 500 }); };
+  const token = 'tok_SECRET_value_123456', account = 'a'.repeat(32), namespace = 'b'.repeat(32);
+  const api = kvApi({ token, account, namespace, fetch });
+  assert.deepEqual(Object.keys(api).sort(), ['get', 'put']);
+  await assert.rejects(api.put('blob/x', Buffer.from('1')), (e) => !e.message.includes(token) && !e.message.includes(account) && !e.message.includes(namespace));
+  await assert.rejects(api.get('app/x/pointer'), (e) => /answered 500/.test(e.message));
+  assert.ok(calls.every((c) => !c.url.includes(token) && c.init.headers.authorization === `Bearer ${token}`));
+  const thrower = kvApi({ token, account, namespace, fetch: async () => { throw new Error(`boom ${token} ${account}`); } });
+  await assert.rejects(thrower.get('k'), (e) => !e.message.includes(token) && !e.message.includes(account));
+  assert.equal(redactor(token)(`x ${token} ${'c'.repeat(40)}`), 'x [redacted] [redacted]');
+});
+
+test('the lock child gets the allowlist environment only, never the release key', async () => {
+  process.env.SHARE_RELEASE_TOKEN = 'planted-secret';
+  let seen;
+  try {
+    const spy = (cmd, args, opts) => { seen = opts.env; return spawn(cmd, args, opts); };
+    const rel = await lock(path.join(state, 'locks/env.lock'), spy); await rel();
+  } finally { delete process.env.SHARE_RELEASE_TOKEN; }
+  assert.equal(JSON.stringify(seen).includes('planted-secret'), false);
+  assert.ok(Object.keys(seen).every((k) => ['PATH', 'HOME', 'LANG'].includes(k)));
+});
+
+test('the CLI removes the key from its environment and never prints it; the config must be 0600', () => {
+  const cli = path.join(import.meta.dirname, '../scripts/publish.mjs'), cfg = path.join(root, 'cfg.json');
+  const go = (env) => { try { execFileSync('node', [cli, 'init', 'hello'], { env: { PATH: process.env.PATH, SHARE_PUBLISH_CONFIG: cfg, ...env }, stdio: 'pipe' }); return { code: 0, out: '' }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
+  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo: root, outDir: '.' } } }), { mode: 0o644 });
+  assert.match(go({}).out, /0600/);
+  fs.chmodSync(cfg, 0o600);
+  const r = go({ SHARE_RELEASE_TOKEN: 'tok_planted_secret_99' });
+  assert.equal(r.code, 2); assert.match(r.out, /not configured/); assert.equal(r.out.includes('tok_planted_secret_99'), false);
+});
+
+test('M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix', async () => {
+  let seed = 20261128;
+  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
+  const ev = new EventualKV(now);
+  kv.mirror = (key, bytes) => ev.put(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), Math.floor(rand() * 90_000));
+  const paths = ['index.html', 'a.js', 'img/x.png'];
+  const content = (v, p) => `${v}:${p}`;
+  const serve = createServe({ releases: { get: (k, t) => ev.get(k, t) } });
+  await w.publish(release('1', Object.fromEntries(paths.map((p) => [p, content(1, p)]))));
+  let version = 1, full = 0, refused = 0;
+  for (let step = 0; step < 300; step++) {
+    clock += Math.floor(rand() * 20_000);
+    if (rand() < 0.08) { version++; assert.equal((await w.publish(release(String(version), Object.fromEntries(paths.map((p) => [p, content(version, p)]))))).result, 'completed'); }
+    const entry = await serve(new Request('https://g/a/hello/'), { app: 'hello' });
+    if (entry.status !== 302) { refused++; continue; }
+    const v = /\/v\/([^/]+)\/$/.exec(entry.headers.get('location'))[1];
+    let ok = 0;
+    for (const p of paths) {
+      clock += Math.floor(rand() * 3_000);
+      const res = await serve(new Request(`https://g/a/hello/v/${v}/${p}`), { app: 'hello' });
+      if (res.status === 200) { assert.equal(await res.text(), content(v, p)); ok++; } else assert.equal(res.status, 503);
+    }
+    if (ok === paths.length) full++; else refused++;
+  }
+  assert.ok(version >= 15 && full > 50 && refused > 5, `version=${version} full=${full} refused=${refused}`);
+});
```

## 3. Outcome evidence

`node --test --test-reporter=spec test/publish-writer.test.mjs`

```
✔ publish writes blobs, then the manifest, then the pointer; the record holds the trusted state (137.329785ms)
✔ rollback points to previous with previous null, never naming the bad version (121.176059ms)
✔ rollback refuses, writing nothing, when the previous release is not complete in the store (157.877224ms)
✔ a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates (372.389636ms)
✔ a read-back that stays missing past the deadline ends upload-uncertain with no pointer write (79.455752ms)
✔ visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes (78.929079ms)
✔ lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record (270.636224ms)
✔ first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile (139.000877ms)
✔ a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written (128.190986ms)
✔ a foreign pointer while a transaction is pending is refused; the pending state is kept (111.917063ms)
✔ starting states: a record is never rebuilt from KV; a damaged record refuses (40.167666ms)
✔ one publisher per app: a held lock refuses at once and writes nothing (63.238401ms)
✔ a lock held by a publisher process that dies is released by the OS (104.797375ms)
✔ retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything (358.652141ms)
✔ the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing (56.751823ms)
✔ the KV wrapper: GET and PUT only, the key only in the header, every error redacted (62.334027ms)
✔ the lock child gets the allowlist environment only, never the release key (25.655211ms)
✔ the CLI removes the key from its environment and never prints it; the config must be 0600 (279.091627ms)
✔ M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix (2354.443093ms)
ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5102.010003
```

`npm test` (full): tests 291, pass 291, fail 0. Mutation checks, each run in a throwaway copy of the tree (TAP "# fail
N" of the writer tests): pending-path foreign pointer -> 1; read-back tamper refusal -> 1; upload tamper refusal -> 1;
rollback naming the bad version as previous -> 2; prior state not kept -> 3; upload read-back ignored -> 1; rollback
completeness check removed -> 1; daily budget removed -> 1; per-key spacing 0 -> 1; pointer write not reserved -> 1.
`public_repo_guard.py share-links --all`: PASS. `history-scan` with the private deny list: PASS.

## 4. /verify results

Not run yet for C6 (an independent agent runs it after this review aligns).

## 5. Builder deviations from the card

1. Per-run cap: counts distinct blobs + 2 (manifest, pointer) before any read, an upper bound.
2. Without a pending transaction, reconcile also tolerates the exact `prior` pointer bytes as a stale read until the
   60 s deadline (the card said the stored pointer must equal the committed bytes exactly; a just-completed publish can
   still read the old value).
3. Publishing the version already current returns `completed` with reason "already current".
4. Every command first finishes or reports an unfinished transaction, then continues with what was asked.
5. Retention also keeps the versions of the `prior` state (item 10 of the refinement needs its snapshots; frozen
   bytes back rollback's completeness check).
6. The CLI refuses a config file readable by group or others (0600 rule, item 8).
7. The pointer write is reserved in the ledger before `pending` is saved, so a refused reservation leaves no
   transaction.
8. Rollback re-reads the previous release's blobs and manifest against the frozen copy (the trusted bytes) and refuses
   if any is not complete in the store.
