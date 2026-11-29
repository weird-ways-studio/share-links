# Codex build review bundle: card C6a, round 2 (recheck)

Recheck of your round-1 review (section R1, verbatim): for each finding say resolved or still open, with the reason;
review the diff since round 1 (section D) and its consequential effects for new fix-now findings. Same classes as
round 1. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R1

The Outcome is not fully met: two **fix-now** findings remain.

1. **Fix-now — protocol-relative URLs escape the lexical check.**  
   In `scripts/publish/eligible.mjs`, `URL_RE` detects only URLs containing `://`; protocol-relative checks run only on extracted HTML/CSS/import references. Consequently, a valid bundle containing `fetch("//cdn.test/x")` passes this check.

   **Reason:** item 2 explicitly forbids protocol-relative outside references. This misses the P6 tripwire; CSP still provides containment, but the app can be accepted with a broken dependency. Add text-wide detection and a planted refusal for this JS literal.

2. **Fix-now — existing frozen copies can contain symlinks.**  
   In `scripts/publish/freeze.mjs`, existing-copy validation uses `fs.statSync()` and `fs.readFileSync()`, which follow symlinks. Replace a frozen `app.js` with a symlink to a file containing identical bytes: the validation accepts it. The target can subsequently change independently of the frozen directory.

   **Reason:** the frozen-file contract forbids symlinks, and accepting this copy weakens the promised snapshot integrity. Validate the existing tree with `lstat`, reject symlinks throughout it, and add a regression test for a symlink whose target initially matches.

The manifest and child-environment work are justified dependencies of freezing; I found no additional scope drift requiring a decision.

Verification limits: these are static findings against the supplied diff. Execution tools were blocked, so I did not independently reproduce them or rerun the reported 272 passing tests. Independent `/verify` also remains outstanding.

**What it means:** the supplied evidence supports ordinary pushed-tag freezing and ledger refusals, but eligibility and existing-copy integrity need the fixes above before this becomes C6’s release source.

Ready to merge: no
## D. Diff since round 1 (df7efa6 -> HEAD)

```diff
diff --git a/scripts/publish/eligible.mjs b/scripts/publish/eligible.mjs
index cb691c5..eeefebd 100644
--- a/scripts/publish/eligible.mjs
+++ b/scripts/publish/eligible.mjs
@@ -9,6 +9,7 @@ const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/;
 const NAMESPACES = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml',
   'http://www.w3.org/XML/1998/namespace'];
 const URL_RE = /\b(?:https?|wss?):\/\/[^\s"'`<>()\\]*/gi;
+const PROTO_REL = /["'`(=]\s*(\/\/[A-Za-z0-9-]+\.[A-Za-z0-9.-]+)/g; // a quoted or url()'d //host anywhere in a text file
 const REFUSED = [['service worker', /navigator\s*\.\s*serviceWorker/], ['importScripts', /\bimportScripts\b/],
   ['new Worker', /\bnew\s+(?:Shared)?Worker\b/], ['SharedWorker', /\bSharedWorker\b/], ['WebSocket', /\bWebSocket\b/],
   ['EventSource', /\bEventSource\b/], ['RTCPeerConnection', /\bRTCPeerConnection\b/], ['sendBeacon', /\bsendBeacon\b/],
@@ -65,6 +66,7 @@ export function eligibility(files, { sizeCap = SIZE_CAP } = {}) {
     for (const u of text.match(URL_RE) || []) {
       if (!NAMESPACES.includes(u)) reasons.push(`${path}: outside URL "${u.slice(0, 80)}"`);
     }
+    for (const m of text.matchAll(PROTO_REL)) reasons.push(`${path}: protocol-relative reference "${m[1].slice(0, 80)}" (outside the app)`);
     for (const [name, re] of REFUSED) if (re.test(text)) reasons.push(`${path}: uses ${name}`);
     for (const [kind, re] of REFS) {
       for (const m of text.matchAll(re)) {
diff --git a/scripts/publish/freeze.mjs b/scripts/publish/freeze.mjs
index e82578b..4cdce8b 100644
--- a/scripts/publish/freeze.mjs
+++ b/scripts/publish/freeze.mjs
@@ -63,8 +63,9 @@ export function freeze({ app, version, repo, outDir, state, sizeCap }) {
   const dir = path.join(state, 'frozen', app, version), src = path.join(state, 'frozen', app, `${version}.source.json`);
   fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
   if (fs.existsSync(dir)) {
-    const held = fs.readdirSync(dir, { recursive: true }).filter((p) => fs.statSync(path.join(dir, p)).isFile());
-    const same = fs.existsSync(src) && fs.readFileSync(src, 'utf8') === JSON.stringify(id) && held.length === files.size
+    const kinds = fs.readdirSync(dir, { recursive: true }).map((p) => [p, fs.lstatSync(path.join(dir, p))]);
+    const held = kinds.filter(([, st]) => st.isFile()), odd = kinds.some(([, st]) => !st.isFile() && !st.isDirectory());
+    const same = !odd && fs.existsSync(src) && fs.readFileSync(src, 'utf8') === JSON.stringify(id) && held.length === files.size
       && [...files].every(([p, b]) => fs.existsSync(path.join(dir, p)) && fs.readFileSync(path.join(dir, p)).equals(b));
     if (!same) refuse(`a frozen copy of ${version} exists with different bytes or source`);
   } else {
diff --git a/test/publish-eligible.test.mjs b/test/publish-eligible.test.mjs
index 4090682..3e2141a 100644
--- a/test/publish-eligible.test.mjs
+++ b/test/publish-eligible.test.mjs
@@ -66,6 +66,9 @@ test('references must be relative and stay inside the bundle', () => {
   refused({ ...ok, 'index.html': '<img srcset="ok.png 1x, /big.png 2x">', 'ok.png': '', 'big.png': '' }, /"\/big\.png" is root-relative/);
   refused({ ...ok, 'index.html': '<a href="javascript:alert(1)">x</a>' }, /has a scheme/);
   refused({ ...ok, 'index.html': '<img src=//cdn.test/x.png>' }, /protocol-relative/);
+  refused({ ...ok, 'a.js': 'fetch("//cdn.test/x")' }, /a\.js: protocol-relative reference "\/\/cdn\.test/);
+  refused({ ...ok, 'a.js': 'const u = `//evil.example.com/beacon`' }, /protocol-relative reference/);
+  assert.equal(eligibility(bundle({ ...ok, 'a.js': '// a comment naming example.com\nconst x = 1; // and another' })).ok, true);
   // allowed: fragments, data: URIs, query strings on in-bundle files, a sub-directory index, method calls named import
   assert.equal(eligibility(bundle({ ...ok, 'index.html': '<a href="#top"></a><img src="data:image/png;base64,AA"><link href="s.css?v=1"><a href="sub/">s</a>',
     'sub/index.html': '', 'a.js': 'loader.import("x"); const e="k"; f(`vocals/${e}.wav`)' })).ok, true);
diff --git a/test/publish-freeze.test.mjs b/test/publish-freeze.test.mjs
index 474cb6a..cb664bb 100644
--- a/test/publish-freeze.test.mjs
+++ b/test/publish-freeze.test.mjs
@@ -88,6 +88,15 @@ test('refused: a frozen copy altered on disk', () => {
   fs.writeFileSync(path.join(state, 'frozen/hello/1/app.js'), 'document.title = "hello"');
   fs.writeFileSync(path.join(state, 'frozen/hello/1/planted.js'), 'x');
   refuses(() => run('1'), /different bytes or source/);
+  fs.rmSync(path.join(state, 'frozen/hello/1/planted.js'));
+  run('1'); // restored: accepted again
+  const outside = path.join(root, 'same-bytes.js');
+  fs.writeFileSync(outside, 'document.title = "hello"');
+  fs.rmSync(path.join(state, 'frozen/hello/1/app.js'));
+  fs.symlinkSync(outside, path.join(state, 'frozen/hello/1/app.js')); // identical bytes today, a symlink all the same
+  refuses(() => run('1'), /different bytes or source/);
+  fs.writeFileSync(path.join(state, 'frozen/hello/1/pad.js'), 'x'); // a planted file making the regular-file count match
+  refuses(() => run('1'), /different bytes or source/);
 });
 
 test('refused: an ineligible release, with its reasons, and nothing frozen or recorded', () => {
```

## Evidence

```
✔ a small relative bundle passes (7.12759ms)
✔ the hostile release fixture is refused, naming each class of reason (2.414067ms)
✔ paths: missing index, bad segments, characters, length, extension, count (11.859692ms)
✔ size cap: the placeholder refuses one byte over, and a measured cap can be passed in (1.717119ms)
✔ outside URLs are refused; only the fixed XML namespace identifiers are allowed (1.106357ms)
✔ references must be relative and stay inside the bundle (1.917774ms)
✔ refused APIs are named (1.623951ms)
✔ beat-em as built today (root-relative /assets/) is refused; the same bundle with a relative base passes (1.348846ms)
✔ freezes exactly the tagged output directory, records the identity once, and is idempotent (1478.191052ms)
✔ a dirty or later working tree changes nothing: the commit is read, not the checkout (1405.000447ms)
✔ the canonical manifest has sorted keys and no whitespace (924.645452ms)
✔ refused: a tag only local, a tag not anywhere, names the gate cannot serve (1008.76665ms)
✔ refused: local and origin tags naming different commits (1510.880446ms)
✔ refused: a moved tag, even after the frozen copy is pruned (the ledger is never pruned) (1634.492188ms)
✔ refused: a frozen copy altered on disk (1355.892477ms)
✔ refused: an ineligible release, with its reasons, and nothing frozen or recorded (1369.564833ms)
✔ refused: a symlink in the output directory; a missing output directory (1903.190845ms)
✔ git children never inherit the caller environment beyond PATH, HOME and LANG (789.468755ms)
✔ the command line refuses with exit 2 and prints no stack (1310.245773ms)
ℹ tests 19
ℹ pass 19
ℹ fail 0

Mutation: removing the `!odd` (non-regular entry) condition -> publish-freeze tests "# fail 1"; removing the PROTO_REL scan -> publish-eligible tests "# fail 1".
```
