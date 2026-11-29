# Codex build review bundle: card C6a, round 1

You are the other-model-family reviewer of the build of card C6a (share links: freeze a release from its pushed tag,
version identity ledger, eligibility check). Read-only. Compare the build with the refined card; do not re-derive
context. Sort every finding, each with its reason: **fix-now** (the Outcome is not delivered; the build breaks
something the card names -- a standard, a decision, a guarded threat; or it introduces a reachable threat of its own);
**later** (real, not reachable or not harmful here today); **drift** (the build grew past its Fit); **refinement gap**
(the card missed something that matters). Builder statements without a source are claims for you to test. Answer:
does the evidence show the Outcome is met, and if not, what is missing? End with exactly one line: "Ready to merge:
yes" or "Ready to merge: no".

Context: the service is a public gate Worker that serves static app releases to link holders; this card is the
first, key-less part of the c-box publisher (C6a); the writer that uploads with the release key is the next card (C6).
The eligibility check is by design a usefulness check and tripwire, not a security control (the gate's CSP is the
containment). This repo goes public: no secrets, live identifiers or credential-storage locations may be committed.

## 1. The refined card

Brain task 23eaed7e (C6a), split from C6 by the owner on 2026-11-28. Its scope is items 1-2 of the refinement
(below, verbatim from share-links branch refine/c6, docs/reviews/C6-refine-design.md v5.1; Codex refinement rounds
r1-r5, r5 aligned). Size target from the card: about 90 code lines; plan rule: past 200 code lines the build stops.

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

Threats the card names for C6a: P6 (an ineligible app published -> past the eligibility tripwire -> harm: a broken app; outside requests still blocked by CSP) and P7 (tampered source -> past pushed-tag freezing and the never-pruned version ledger -> harm: unreviewed bytes). Also P1/P2 in part (no key here; children get an allowlist environment; no identifier committed).

## 2. The diff (main 06afbd9 -> build/c6a df7efa6)

```diff
diff --git a/README.md b/README.md
index 2970470..d0d08a5 100644
--- a/README.md
+++ b/README.md
@@ -35,6 +35,12 @@ Plan: epic ac2d3da0, `studio-os/docs/specifications/beat-em-share/PLAN-ac2d3da0.
   and the two workflow copies, pins the package files by hash, and writes the inert Wrangler configs itself.
   `scripts/check-workflow.mjs` is the c-box regression check; `scripts/verify-merge.mjs` is the independent
   verifier's anonymous record of each merge. GitHub settings and Ben's steps: `docs/GITHUB-SETTINGS.md`.
+- `scripts/publish.mjs`, `scripts/publish/` -- card C6a (Brain task 23eaed7e): the release publisher's first part.
+  `freeze <app> <version>` copies the app's output directory from the commit its pushed tag `share/<app>/<version>`
+  names (never the working tree) into the c-box frozen store, records the version's identity in a never-pruned
+  ledger, and runs the eligibility check (`scripts/publish/eligible.mjs`: a usefulness check and tripwire for plan
+  2.10, not a security control). Nothing is uploaded; the writer is C6. Config and state live outside the repository.
+  Refinement: branch `refine/c6`, `docs/reviews/C6-refine-design.md`.
 - `src/inert.mjs` -- card C2: the inert Worker both Workers run until C7.
 - `scripts/history-scan.mjs` (`npm run scan-history -- refs/heads/main refs/heads/c2`) -- card C2: fails on any
   personal identity, email, secret, denied studio identifier or id shape in everything a push of those refs
diff --git a/scripts/publish.mjs b/scripts/publish.mjs
new file mode 100644
index 0000000..1c178c5
--- /dev/null
+++ b/scripts/publish.mjs
@@ -0,0 +1,23 @@
+#!/usr/bin/env node
+// Card C6a: the release publisher's command line (refinement share-links refine/c6, C6-refine-design.md).
+// C6a ships only `freeze`: freeze a release from its pushed tag and run the eligibility check; nothing is uploaded.
+// Config (outside the repository): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
+//   { "state": "<dir, default ~/.local/state/share-links>", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
+import fs from 'node:fs';
+import os from 'node:os';
+import path from 'node:path';
+import { freeze, Refused } from './publish/freeze.mjs';
+
+const [cmd, app, version] = process.argv.slice(2);
+const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
+try {
+  if (cmd !== 'freeze' || !app || !version) throw new Refused('usage: publish.mjs freeze <app> <version>');
+  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
+  const a = cfg.apps?.[app];
+  if (!a) throw new Refused(`no app "${app}" in the publisher config`);
+  const r = freeze({ app, version, repo: a.repo, outDir: a.outDir, state: cfg.state || path.join(os.homedir(), '.local/state/share-links') });
+  console.log(`FROZEN ${app} ${version}: ${Object.keys(r.files).length} files, commit ${r.commit.slice(0, 12)}, eligible`);
+} catch (e) {
+  console.error(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${e.message.split('\n')[0]}`);
+  process.exit(e instanceof Refused ? 2 : 1);
+}
diff --git a/scripts/publish/eligible.mjs b/scripts/publish/eligible.mjs
new file mode 100644
index 0000000..cb691c5
--- /dev/null
+++ b/scripts/publish/eligible.mjs
@@ -0,0 +1,78 @@
+// Card C6a: the app eligibility check (plan v5 2.10; refinement share-links refine/c6, C6-refine-design.md item 2).
+// A usefulness check and a tripwire, NOT a security control: lexical scanning cannot know what arbitrary JavaScript
+// does (computed URLs are not seen). The gate's CSP and headers are the containment (plan 2.3.4).
+import { contentType } from '../../src/serve.mjs';
+
+export const SIZE_CAP = 1024 * 1024; // placeholder until C3b-2 measures digest CPU on Workers Free (pending)
+export const MAX_FILES = 500;
+const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/;
+const NAMESPACES = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml',
+  'http://www.w3.org/XML/1998/namespace'];
+const URL_RE = /\b(?:https?|wss?):\/\/[^\s"'`<>()\\]*/gi;
+const REFUSED = [['service worker', /navigator\s*\.\s*serviceWorker/], ['importScripts', /\bimportScripts\b/],
+  ['new Worker', /\bnew\s+(?:Shared)?Worker\b/], ['SharedWorker', /\bSharedWorker\b/], ['WebSocket', /\bWebSocket\b/],
+  ['EventSource', /\bEventSource\b/], ['RTCPeerConnection', /\bRTCPeerConnection\b/], ['sendBeacon', /\bsendBeacon\b/],
+  ['<form', /<form\b/i], ['<base', /<base\b/i], ['manifest link', /<link\b[^>]*\brel\s*=\s*["']?manifest/i],
+  ['<meta http-equiv', /<meta\b[^>]*\bhttp-equiv/i]];
+const REFS = [ // [kind, regex, group holding the reference]
+  ['html attribute', /\s(?:src|href|srcset|poster|data|action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi],
+  ['css url()', /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)/gi],
+  ['css @import', /@import\s+(?:"([^"]*)"|'([^']*)')/gi],
+  ['js import', /(?<![.\w$])(?:import|export)\b[^'"`;]*?\bfrom\s*(?:"([^"]*)"|'([^']*)')/g],
+  ['js import', /(?<![.\w$])import\s*(?:\(\s*)?(?:"([^"]*)"|'([^']*)')/g],
+];
+
+export function badPath(p) {
+  if (Buffer.byteLength(p) > 200) return 'path longer than 200 bytes';
+  if (/[\\%?#\u0000-\u001f\u007f]/.test(p)) return 'path has a backslash, control, %, ? or # character';
+  if (p.startsWith('/') || p.split('/').some((s) => s === '' || s === '.' || s === '..')) return 'path segment empty, . or ..';
+  if (contentType(p) === 'application/octet-stream') return 'extension the gate cannot serve';
+  return null;
+}
+
+// Resolves a relative reference from the file `from` inside the bundle; null when it leaves the bundle root.
+function resolve(from, ref) {
+  const parts = from.split('/').slice(0, -1);
+  for (const s of ref.split('/')) {
+    if (s === '..') { if (!parts.length) return null; parts.pop(); } else if (s !== '.' && s !== '') parts.push(s);
+  }
+  return parts.join('/');
+}
+
+function checkRef(path, ref, files, reasons, kind) {
+  const r = ref.trim();
+  if (r === '' || r.startsWith('#') || /^data:/i.test(r)) return;
+  const where = `${path}: ${kind} "${r.slice(0, 80)}"`;
+  if (r.startsWith('//')) return void reasons.push(`${where} is protocol-relative (outside the app)`);
+  if (r.startsWith('/')) return void reasons.push(`${where} is root-relative (escapes /a/<app>/v/<version>/)`);
+  if (/^[a-z][a-z0-9+.-]*:/i.test(r)) return void reasons.push(`${where} has a scheme (outside the app)`);
+  const target = resolve(path, r.split(/[?#]/)[0]);
+  if (target === null) return void reasons.push(`${where} resolves above the bundle root`);
+  if (target !== '' && !files.has(target) && !files.has(`${target}/index.html`)) reasons.push(`${where} names a file not in the bundle`);
+}
+
+// files: Map<path, Buffer>. Returns { ok, reasons } naming every reason found.
+export function eligibility(files, { sizeCap = SIZE_CAP } = {}) {
+  const reasons = [];
+  if (!files.has('index.html')) reasons.push('no index.html');
+  if (files.size > MAX_FILES) reasons.push(`${files.size} files, at most ${MAX_FILES}`);
+  for (const [path, bytes] of files) {
+    const bad = badPath(path);
+    if (bad) reasons.push(`${path}: ${bad}`);
+    if (bytes.length > sizeCap) reasons.push(`${path}: ${bytes.length} bytes, over the ${sizeCap}-byte cap`);
+    if (!TEXT.test(path)) continue;
+    const text = bytes.toString('utf8');
+    for (const u of text.match(URL_RE) || []) {
+      if (!NAMESPACES.includes(u)) reasons.push(`${path}: outside URL "${u.slice(0, 80)}"`);
+    }
+    for (const [name, re] of REFUSED) if (re.test(text)) reasons.push(`${path}: uses ${name}`);
+    for (const [kind, re] of REFS) {
+      for (const m of text.matchAll(re)) {
+        const v = m[1] ?? m[2] ?? m[3] ?? '';
+        const list = kind === 'html attribute' && /^\s*srcset/i.test(m[0]) ? v.split(',').map((c) => c.trim().split(/\s+/)[0]) : [v];
+        for (const ref of list) checkRef(path, ref, files, reasons, kind);
+      }
+    }
+  }
+  return { ok: reasons.length === 0, reasons };
+}
diff --git a/scripts/publish/freeze.mjs b/scripts/publish/freeze.mjs
new file mode 100644
index 0000000..e82578b
--- /dev/null
+++ b/scripts/publish/freeze.mjs
@@ -0,0 +1,82 @@
+// Card C6a: freeze a release from a pushed tag, never the working tree (refinement C6-refine-design.md item 1).
+// The tag share/<app>/<version> must exist on the app repository's origin and locally at the same commit; the files
+// of the configured output directory in that commit's tree are copied into <state>/frozen/<app>/<version>/, unchanged.
+// The version identity ledger <state>/versions/<app>.jsonl is append-only and never pruned.
+import { execFileSync } from 'node:child_process';
+import { createHash } from 'node:crypto';
+import fs from 'node:fs';
+import path from 'node:path';
+import { VERSION } from '../../src/serve.mjs';
+import { eligibility } from './eligible.mjs';
+
+const APP = /^[a-z0-9-]{1,40}$/; // the gate's app name rule (src/gate-auth.mjs)
+const sha = (b) => createHash('sha256').update(b).digest('hex');
+export class Refused extends Error {}
+const refuse = (why) => { throw new Refused(why); };
+
+// Children get an allowlist environment: never the caller's whole environment (C6 adds the release key to that).
+export const childEnv = () => Object.fromEntries(['PATH', 'HOME', 'LANG'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
+const git = (repo, args, raw = false) => {
+  const out = execFileSync('git', ['-C', repo, ...args], { env: childEnv(), maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
+  return raw ? out : out.toString().trim();
+};
+
+// The manifest exactly as REFINE-C1b.md defines it, keys sorted, no whitespace: the same bytes on every run.
+export function canonicalManifest(version, created, files) {
+  const sorted = Object.fromEntries(Object.keys(files).sort().map((p) => [p, { sha256: files[p].sha256, size: files[p].size }]));
+  return JSON.stringify({ created, files: sorted, version });
+}
+
+export function readLedger(state, app) {
+  const f = path.join(state, 'versions', `${app}.jsonl`);
+  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
+}
+
+// Returns { app, version, commit, tree, created, files: {path:{sha256,size}}, manifest, dir }, or throws Refused.
+export function freeze({ app, version, repo, outDir, state, sizeCap }) {
+  if (!APP.test(app) || !VERSION.test(version)) refuse('app or version name not allowed');
+  const tag = `refs/tags/share/${app}/${version}`;
+  const remote = git(repo, ['ls-remote', 'origin', tag, `${tag}^{}`]).split('\n').filter(Boolean).map((l) => l.split('\t'));
+  const onOrigin = (remote.find(([, r]) => r === `${tag}^{}`) || remote.find(([, r]) => r === tag))?.[0];
+  if (!onOrigin) refuse(`tag share/${app}/${version} is not on origin`);
+  let commit;
+  try { commit = git(repo, ['rev-parse', '--verify', '--quiet', `${tag}^{commit}`]); } catch { refuse('tag missing locally'); }
+  if (commit !== onOrigin) refuse('the local tag and the origin tag name different commits');
+  let tree;
+  try { tree = git(repo, ['rev-parse', '--verify', '--quiet', `${commit}:${outDir === '.' ? '' : outDir}`]); } catch { /* below */ }
+  if (!tree || git(repo, ['cat-file', '-t', tree]) !== 'tree') refuse(`no directory ${outDir} in that commit`);
+  const created = Number(git(repo, ['show', '-s', '--format=%ct', commit])) * 1000;
+  const files = new Map();
+  for (const entry of git(repo, ['ls-tree', '-r', '-z', tree], true).toString().split('\0').filter(Boolean)) {
+    const [meta, p] = [entry.slice(0, entry.indexOf('\t')), entry.slice(entry.indexOf('\t') + 1)];
+    const [mode, type, obj] = meta.split(' ');
+    if (type !== 'blob' || !['100644', '100755'].includes(mode)) refuse(`${p}: not a regular file (mode ${mode})`);
+    files.set(p, git(repo, ['cat-file', 'blob', obj], true));
+  }
+  const check = eligibility(files, { sizeCap });
+  if (!check.ok) refuse(`not eligible:\n- ${check.reasons.join('\n- ')}`);
+  const digests = Object.fromEntries([...files].map(([p, b]) => [p, { sha256: sha(b), size: b.length }]));
+  const manifest = canonicalManifest(version, created, digests);
+  const id = { version, commit, tree, manifest_sha256: sha(manifest) };
+  const known = readLedger(state, app).find((e) => e.version === version);
+  if (known && JSON.stringify(known) !== JSON.stringify(id)) refuse(`version ${version} was published before with a different identity`);
+  const dir = path.join(state, 'frozen', app, version), src = path.join(state, 'frozen', app, `${version}.source.json`);
+  fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
+  if (fs.existsSync(dir)) {
+    const held = fs.readdirSync(dir, { recursive: true }).filter((p) => fs.statSync(path.join(dir, p)).isFile());
+    const same = fs.existsSync(src) && fs.readFileSync(src, 'utf8') === JSON.stringify(id) && held.length === files.size
+      && [...files].every(([p, b]) => fs.existsSync(path.join(dir, p)) && fs.readFileSync(path.join(dir, p)).equals(b));
+    if (!same) refuse(`a frozen copy of ${version} exists with different bytes or source`);
+  } else {
+    const tmp = `${dir}.tmp-${process.pid}`;
+    fs.rmSync(tmp, { recursive: true, force: true });
+    for (const [p, b] of files) { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.writeFileSync(path.join(tmp, p), b); }
+    fs.writeFileSync(src, JSON.stringify(id));
+    fs.renameSync(tmp, dir);
+  }
+  if (!known) {
+    fs.mkdirSync(path.join(state, 'versions'), { recursive: true, mode: 0o700 });
+    fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify(id)}\n`);
+  }
+  return { app, version, commit, tree, created, files: digests, manifest, dir };
+}
diff --git a/test/publish-eligible.test.mjs b/test/publish-eligible.test.mjs
new file mode 100644
index 0000000..4090682
--- /dev/null
+++ b/test/publish-eligible.test.mjs
@@ -0,0 +1,95 @@
+// Card C6a: eligibility check (C6-refine-design.md item 2). Every rule has a planted refusal; the hostile release
+// fixture is refused for its real reasons; a bundle shaped like beat-em's built dist (after a relative base) passes.
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import fs from 'node:fs';
+import path from 'node:path';
+import { eligibility, SIZE_CAP, MAX_FILES } from '../scripts/publish/eligible.mjs';
+
+const B = (s) => Buffer.from(s);
+const bundle = (o) => new Map(Object.entries(o).map(([p, v]) => [p, Buffer.isBuffer(v) ? v : B(v)]));
+const ok = { 'index.html': '<!doctype html><link rel="stylesheet" href="s.css"><script src="./a.js"></script>', 's.css': 'body{}', 'a.js': '1' };
+const refused = (o, re, opts) => {
+  const r = eligibility(bundle(o), opts);
+  assert.equal(r.ok, false, `expected a refusal matching ${re}`);
+  assert.ok(r.reasons.some((x) => re.test(x)), `no reason matched ${re}: ${r.reasons.join(' | ')}`);
+};
+
+test('a small relative bundle passes', () => assert.deepEqual(eligibility(bundle(ok)), { ok: true, reasons: [] }));
+
+test('the hostile release fixture is refused, naming each class of reason', () => {
+  const dir = path.join(import.meta.dirname, 'hostile/release');
+  const files = new Map(fs.readdirSync(dir).map((f) => [f, fs.readFileSync(path.join(dir, f))]));
+  const r = eligibility(files);
+  assert.equal(r.ok, false);
+  for (const re of [/outside URL "https:\/\/script\.leak\.test/, /uses <base/, /uses <form/, /uses manifest link/,
+    /uses service worker/, /protocol-relative/, /has a scheme/]) {
+    assert.ok(r.reasons.some((x) => re.test(x)), `missing ${re}`);
+  }
+});
+
+test('paths: missing index, bad segments, characters, length, extension, count', () => {
+  refused({ 'a.js': '1' }, /no index\.html/);
+  refused({ ...ok, 'x/../y.js': '' }, /segment empty, \. or \.\./);
+  refused({ ...ok, 'x//y.js': '' }, /segment empty/);
+  refused({ ...ok, '/abs.js': '' }, /segment empty/);
+  for (const c of ['%', '?', '#', '\\', '\u0001']) refused({ ...ok, [`a${c}b.js`]: '' }, /backslash, control/);
+  refused({ ...ok, [`${'a'.repeat(198)}.js`]: '' }, /longer than 200 bytes/);
+  refused({ ...ok, 'run.exe': '' }, /extension the gate cannot serve/);
+  const many = { ...ok };
+  for (let i = 0; i < MAX_FILES; i++) many[`f${i}.txt`] = '';
+  refused(many, new RegExp(`at most ${MAX_FILES}`));
+});
+
+test('size cap: the placeholder refuses one byte over, and a measured cap can be passed in', () => {
+  refused({ ...ok, 'big.wav': Buffer.alloc(SIZE_CAP + 1) }, /over the 1048576-byte cap/);
+  assert.equal(eligibility(bundle({ ...ok, 'big.wav': Buffer.alloc(SIZE_CAP) })).ok, true);
+  refused({ ...ok, 'big.wav': Buffer.alloc(11) }, /over the 10-byte cap/, { sizeCap: 10 });
+});
+
+test('outside URLs are refused; only the fixed XML namespace identifiers are allowed', () => {
+  refused({ ...ok, 'a.js': 'fetch("https://evil.test/x")' }, /outside URL "https:\/\/evil\.test\/x"/);
+  refused({ ...ok, 'a.js': 'new URL("wss://evil.test")' }, /outside URL "wss:/);
+  refused({ ...ok, 'a.js': '"http://www.w3.org/2000/svg/../x"' }, /outside URL/);
+  const ns = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml', 'http://www.w3.org/XML/1998/namespace'];
+  assert.equal(eligibility(bundle({ ...ok, 'a.js': ns.map((n) => `createElementNS("${n}","g")`).join(';') })).ok, true);
+});
+
+test('references must be relative and stay inside the bundle', () => {
+  refused({ ...ok, 'index.html': '<script src="/app.js"></script>', 'app.js': '' }, /root-relative/);
+  refused({ ...ok, 's.css': 'a{background:url(/x.png)}', 'x.png': '' }, /css url\(\) "\/x\.png" is root-relative/);
+  refused({ ...ok, 's.css': '@import "/t.css";', 't.css': '' }, /css @import "\/t\.css" is root-relative/);
+  refused({ ...ok, 'a.js': 'import x from "/m.js"', 'm.js': '' }, /js import "\/m\.js" is root-relative/);
+  refused({ ...ok, 'a.js': 'import("/m.js")', 'm.js': '' }, /js import "\/m\.js"/);
+  refused({ ...ok, 'sub/a.js': 'import "../../x.js"' }, /above the bundle root/);
+  refused({ ...ok, 'a.js': 'import "./missing.js"' }, /not in the bundle/);
+  refused({ ...ok, 'index.html': '<img srcset="ok.png 1x, /big.png 2x">', 'ok.png': '', 'big.png': '' }, /"\/big\.png" is root-relative/);
+  refused({ ...ok, 'index.html': '<a href="javascript:alert(1)">x</a>' }, /has a scheme/);
+  refused({ ...ok, 'index.html': '<img src=//cdn.test/x.png>' }, /protocol-relative/);
+  // allowed: fragments, data: URIs, query strings on in-bundle files, a sub-directory index, method calls named import
+  assert.equal(eligibility(bundle({ ...ok, 'index.html': '<a href="#top"></a><img src="data:image/png;base64,AA"><link href="s.css?v=1"><a href="sub/">s</a>',
+    'sub/index.html': '', 'a.js': 'loader.import("x"); const e="k"; f(`vocals/${e}.wav`)' })).ok, true);
+});
+
+test('refused APIs are named', () => {
+  for (const [src, re] of [['navigator.serviceWorker.register("s.js")', /service worker/], ['importScripts("x")', /importScripts/],
+    ['new Worker("w.js")', /new Worker/], ['new SharedWorker("w.js")', /SharedWorker/], ['new WebSocket(u)', /WebSocket/],
+    ['new EventSource(u)', /EventSource/], ['new RTCPeerConnection()', /RTCPeerConnection/], ['navigator.sendBeacon(u)', /sendBeacon/]]) {
+    refused({ ...ok, 'a.js': src }, re);
+  }
+  refused({ ...ok, 'index.html': '<FORM>' }, /<form/);
+  refused({ ...ok, 'index.html': '<base href="x/">' }, /<base/);
+  refused({ ...ok, 'index.html': '<link rel=manifest href="m.json">', 'm.json': '{}' }, /manifest link/);
+  refused({ ...ok, 'index.html': '<meta http-equiv="refresh" content="0">' }, /http-equiv/);
+});
+
+test("beat-em as built today (root-relative /assets/) is refused; the same bundle with a relative base passes", () => {
+  const js = `${'x.createElementNS("http://www.w3.org/2000/svg","g");'.repeat(31)}const C=(e)=>({file:\`vocals/\${e}.wav\`});`;
+  const shape = (base) => ({
+    'index.html': `<!doctype html><link rel="icon" href="${base}favicon.png?v=0.3.19"><script type="module" src="${base}assets/index-B.js"></script><link rel="stylesheet" href="${base}assets/index-D.css">`,
+    'favicon.png': 'P', 'assets/index-B.js': js, 'assets/index-D.css': 'svg{fill:url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'/>")}',
+    'vocals/th-phrase.wav': Buffer.alloc(397_221),
+  });
+  refused(shape('/'), /root-relative/);
+  assert.deepEqual(eligibility(bundle(shape('./'))), { ok: true, reasons: [] });
+});
diff --git a/test/publish-freeze.test.mjs b/test/publish-freeze.test.mjs
new file mode 100644
index 0000000..474cb6a
--- /dev/null
+++ b/test/publish-freeze.test.mjs
@@ -0,0 +1,127 @@
+// Card C6a: freeze from a pushed tag (C6-refine-design.md item 1), against throwaway local git repositories.
+import { test, beforeEach } from 'node:test';
+import assert from 'node:assert/strict';
+import { execFileSync } from 'node:child_process';
+import { createHash } from 'node:crypto';
+import fs from 'node:fs';
+import os from 'node:os';
+import path from 'node:path';
+import { freeze, readLedger, canonicalManifest, childEnv, Refused } from '../scripts/publish/freeze.mjs';
+
+const sh = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', ...a], { cwd, stdio: 'pipe' }).toString().trim();
+let root, repo, state;
+const write = (rel, data) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), data); };
+const commitAll = (msg) => { sh(repo, 'add', '-A'); sh(repo, 'commit', '-q', '-m', msg); return sh(repo, 'rev-parse', 'HEAD'); };
+const tag = (v, { push = true, force = false } = {}) => {
+  sh(repo, 'tag', ...(force ? ['-f'] : []), '-a', '-m', v, `share/hello/${v}`);
+  if (push) sh(repo, 'push', '-q', ...(force ? ['-f'] : []), 'origin', `refs/tags/share/hello/${v}`);
+};
+const run = (v, extra = {}) => freeze({ app: 'hello', version: v, repo, outDir: 'dist', state, ...extra });
+const refuses = (fn, re) => assert.throws(fn, (e) => e instanceof Refused && re.test(e.message), `expected Refused ${re}`);
+
+beforeEach(() => {
+  root = fs.mkdtempSync(path.join(os.tmpdir(), 'c6a-'));
+  sh(root, 'init', '-q', '--bare', 'origin.git');
+  repo = path.join(root, 'app'); state = path.join(root, 'state');
+  sh(root, 'clone', '-q', path.join(root, 'origin.git'), 'app');
+  write('dist/index.html', '<!doctype html><script src="app.js"></script>');
+  write('dist/app.js', 'document.title = "hello"');
+  write('dist/img/dot.png', 'PNG');
+  write('src/notes.txt', 'not part of the release');
+  commitAll('v1'); sh(repo, 'push', '-q', 'origin', 'HEAD:main');
+});
+
+test('freezes exactly the tagged output directory, records the identity once, and is idempotent', () => {
+  tag('1');
+  const r = run('1');
+  assert.deepEqual(Object.keys(r.files).sort(), ['app.js', 'img/dot.png', 'index.html']);
+  assert.equal(r.files['app.js'].sha256, createHash('sha256').update('document.title = "hello"').digest('hex'));
+  assert.equal(fs.readFileSync(path.join(state, 'frozen/hello/1/img/dot.png'), 'utf8'), 'PNG');
+  assert.equal(r.manifest, canonicalManifest('1', r.created, r.files));
+  assert.ok(JSON.parse(r.manifest).created > 0 && r.created % 1000 === 0);
+  const again = run('1');
+  assert.equal(again.manifest, r.manifest);
+  assert.equal(readLedger(state, 'hello').length, 1);
+  assert.deepEqual(readLedger(state, 'hello')[0], { version: '1', commit: r.commit, tree: r.tree, manifest_sha256: createHash('sha256').update(r.manifest).digest('hex') });
+});
+
+test('a dirty or later working tree changes nothing: the commit is read, not the checkout', () => {
+  tag('1');
+  write('dist/app.js', 'EVIL'); write('dist/extra.js', 'x');
+  const r = run('1');
+  assert.equal(fs.readFileSync(path.join(state, 'frozen/hello/1/app.js'), 'utf8'), 'document.title = "hello"');
+  assert.equal(r.files['extra.js'], undefined);
+});
+
+test('the canonical manifest has sorted keys and no whitespace', () => {
+  assert.equal(canonicalManifest('v', 5, { 'b.js': { size: 1, sha256: 'bb' }, 'a.js': { sha256: 'aa', size: 2, x: 1 } }),
+    '{"created":5,"files":{"a.js":{"sha256":"aa","size":2},"b.js":{"sha256":"bb","size":1}},"version":"v"}');
+});
+
+test('refused: a tag only local, a tag not anywhere, names the gate cannot serve', () => {
+  tag('1', { push: false });
+  refuses(() => run('1'), /is not on origin/);
+  refuses(() => run('2'), /is not on origin/);
+  refuses(() => freeze({ app: 'Hello', version: '1', repo, outDir: 'dist', state }), /name not allowed/);
+  refuses(() => freeze({ app: 'hello', version: '../1', repo, outDir: 'dist', state }), /name not allowed/);
+  assert.equal(readLedger(state, 'hello').length, 0);
+});
+
+test('refused: local and origin tags naming different commits', () => {
+  tag('1');
+  write('dist/app.js', 'changed'); commitAll('v1b');
+  tag('1', { push: false, force: true });
+  refuses(() => run('1'), /different commits/);
+});
+
+test('refused: a moved tag, even after the frozen copy is pruned (the ledger is never pruned)', () => {
+  tag('1'); run('1');
+  fs.rmSync(path.join(state, 'frozen'), { recursive: true });
+  write('dist/app.js', 'changed'); commitAll('v1b'); tag('1', { force: true });
+  refuses(() => run('1'), /published before with a different identity/);
+});
+
+test('refused: a frozen copy altered on disk', () => {
+  tag('1'); run('1');
+  fs.writeFileSync(path.join(state, 'frozen/hello/1/app.js'), 'tampered');
+  refuses(() => run('1'), /frozen copy of 1 exists with different bytes/);
+  fs.writeFileSync(path.join(state, 'frozen/hello/1/app.js'), 'document.title = "hello"');
+  fs.writeFileSync(path.join(state, 'frozen/hello/1/planted.js'), 'x');
+  refuses(() => run('1'), /different bytes or source/);
+});
+
+test('refused: an ineligible release, with its reasons, and nothing frozen or recorded', () => {
+  write('dist/index.html', '<script src="/app.js"></script>'); commitAll('bad'); tag('1');
+  refuses(() => run('1'), /not eligible:[\s\S]*root-relative/);
+  assert.equal(fs.existsSync(path.join(state, 'frozen/hello/1')), false);
+  assert.equal(readLedger(state, 'hello').length, 0);
+});
+
+test('refused: a symlink in the output directory; a missing output directory', () => {
+  fs.symlinkSync('/etc/passwd', path.join(repo, 'dist/link.txt')); commitAll('link'); tag('1');
+  refuses(() => run('1'), /link\.txt: not a regular file \(mode 120000\)/);
+  tag('2');
+  refuses(() => run('2', { outDir: 'nope' }), /no directory nope/);
+});
+
+test('git children never inherit the caller environment beyond PATH, HOME and LANG', () => {
+  process.env.CF_RELEASE_TOKEN = 'planted-secret';
+  try {
+    assert.equal(Object.keys(childEnv()).every((k) => ['PATH', 'HOME', 'LANG'].includes(k)), true);
+    assert.equal(JSON.stringify(childEnv()).includes('planted-secret'), false);
+  } finally { delete process.env.CF_RELEASE_TOKEN; }
+});
+
+test('the command line refuses with exit 2 and prints no stack', () => {
+  const cli = path.join(import.meta.dirname, '../scripts/publish.mjs');
+  const cfg = path.join(root, 'cfg.json');
+  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo, outDir: 'dist' } } }));
+  const go = (...a) => { try { return { code: 0, out: execFileSync('node', [cli, ...a], { env: { ...childEnv(), SHARE_PUBLISH_CONFIG: cfg }, stdio: 'pipe' }).toString() }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
+  let r = go('freeze', 'hello', '1');
+  assert.equal(r.code, 2); assert.match(r.out, /^REFUSED: tag share\/hello\/1 is not on origin/);
+  tag('1');
+  r = go('freeze', 'hello', '1');
+  assert.equal(r.code, 0); assert.match(r.out, /^FROZEN hello 1: 3 files, commit [0-9a-f]{12}, eligible/);
+  assert.equal(go('upload', 'hello', '1').code, 2);
+  assert.equal(go('freeze', 'nope', '1').code, 2);
+});
```

## 3. Outcome evidence (exact commands and raw output)

`node --test --test-reporter=spec test/publish-eligible.test.mjs test/publish-freeze.test.mjs`

```
✔ a small relative bundle passes (18.353887ms)
✔ the hostile release fixture is refused, naming each class of reason (4.134818ms)
✔ paths: missing index, bad segments, characters, length, extension, count (15.990037ms)
✔ size cap: the placeholder refuses one byte over, and a measured cap can be passed in (1.336973ms)
✔ outside URLs are refused; only the fixed XML namespace identifiers are allowed (2.00284ms)
✔ references must be relative and stay inside the bundle (2.12199ms)
✔ refused APIs are named (1.984752ms)
✔ beat-em as built today (root-relative /assets/) is refused; the same bundle with a relative base passes (1.408141ms)
✔ freezes exactly the tagged output directory, records the identity once, and is idempotent (1550.674954ms)
✔ a dirty or later working tree changes nothing: the commit is read, not the checkout (1139.568875ms)
✔ the canonical manifest has sorted keys and no whitespace (1343.506522ms)
✔ refused: a tag only local, a tag not anywhere, names the gate cannot serve (1418.268615ms)
✔ refused: local and origin tags naming different commits (1791.345737ms)
✔ refused: a moved tag, even after the frozen copy is pruned (the ledger is never pruned) (1771.024143ms)
✔ refused: a frozen copy altered on disk (2394.124987ms)
✔ refused: an ineligible release, with its reasons, and nothing frozen or recorded (2057.054927ms)
✔ refused: a symlink in the output directory; a missing output directory (2068.315033ms)
✔ git children never inherit the caller environment beyond PATH, HOME and LANG (1227.769857ms)
✔ the command line refuses with exit 2 and prints no stack (1522.582487ms)
ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 18501.056578
```

`npm test` (full suite): `tests 272 / pass 272 / fail 0`. Mutation checks (each line: the check disabled, then the publish tests run; "# fail N" from the TAP reporter): ledger comparison -> fail 2; origin-tag check -> fail 2; symlink/mode check -> fail 1; planted extra file in a frozen copy -> fail 2; root-relative refusal -> fail 4; XML-namespace allowance -> fail 3; escape above the bundle root -> fail 2. `public_repo_guard.py share-links --all`: PASS (17 identifiers). `history-scan.mjs --deny <C3b-1 deny list, 39 lines> refs/heads/main refs/heads/build/c6a`: PASS.

## 4. /verify results

Not run yet (independent /verify follows this review, before the merge ask).

## 5. Builder deviations from the card

1. Size: 156 code lines (non-blank, non-comment: eligible.mjs 68, freeze.mjs 70, publish.mjs 18) against the card's
   ~90 estimate; under the 200-line stop.
2. The canonical manifest function (`canonicalManifest`, design item 3) is built here, not in C6, because the version
   identity ledger needs `manifest_sha256` at freeze time; C6 reuses it.
3. The child-environment allowlist (design item 8, C6) has its minimal form here (`childEnv`: PATH, HOME, LANG) because
   freeze spawns git; the design lists `GIT_*` too, which is left out (git needs none here). C6 extends it with the key
   removal from `process.env`.
4. The frozen copy's identity file is `<state>/frozen/<app>/<version>.source.json` beside the directory; the design
   item 1 text names the frozen directory and the ledger only.
5. The CLI reads app config from `$SHARE_PUBLISH_CONFIG` or `~/.config/share-links/publisher.json` (outside the repo).
6. Freezing writes the frozen copy and the ledger entry only after the eligibility check passes; an ineligible release
   leaves nothing on disk (the design says the check runs "on the frozen files before any write" -- meaning before any
   KV write; here it runs on the files read from git, before anything is written at all).
