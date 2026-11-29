# Codex build review bundle: card C6a, round 3 (recheck)

Recheck of your round-2 review (section R2, verbatim): for each open finding say resolved or still open, with the reason; review the diff since round 2 (section D) and its consequential effects for new fix-now findings. Same classes. End with exactly one line: "Ready to merge: yes" or "Ready to merge: no".

## R2

The Outcome is not fully met: one round-1 finding remains open, and the recheck identifies one additional fix-now gap.

1. **R1-1 — Still open, fix-now: protocol-relative detection requires a dotted hostname.**  
   In `scripts/publish/eligible.mjs`, `PROTO_REL` catches the reported `fetch("//cdn.test/x")`, but misses valid protocol-relative URLs such as `fetch("//localhost/x")` and `fetch("//[::1]/x")`. I executed the supplied regex against these examples: neither matched.

   **Reason:** item 2 forbids protocol-relative outside references, including these host forms. Detect them without requiring a dotted hostname and add planted refusals. This remains an eligibility-contract failure; it does not establish a CSP escape.

2. **R1-2 — Resolved for the reported file-symlink case.**  
   The descendant `lstatSync()` checks classify symlinks as non-regular entries, and `!odd` refuses them before byte comparison. The added identical-byte regression and count-padding case cover the original finding.

3. **New fix-now — the frozen directory itself can still be a symlink.**  
   In `scripts/publish/freeze.mjs`, `readdirSync(dir, { recursive: true })` enumerates descendants; it never includes `dir` itself in `kinds`. Move the intact frozen directory elsewhere and replace it with a symlink to that location, leaving `.source.json` unchanged: the shown validation follows the directory link and sees matching regular files.

   **Reason:** this preserves the same independently mutable-target problem identified in round 1. Require `lstatSync(dir).isDirectory()` before traversal and add a regression for a symlink replacing the entire frozen directory.

No additional scope drift found in section D.

**Verification limits:** I checked the regex independently and reviewed the directory-validation logic statically. Shell execution failed at sandbox initialization, so I could not rerun the repository tests or reproduce the filesystem case. The reported 19 passing tests and mutation results remain builder evidence; independent `/verify` remains outstanding.

**What it means:** the original file-symlink example is addressed, but protocol-relative coverage and frozen-root validation still need fixes before C6a becomes C6’s release source.

Ready to merge: no
## D. Diff since round 2

```diff
diff --git a/scripts/publish/eligible.mjs b/scripts/publish/eligible.mjs
index eeefebd..f61858c 100644
--- a/scripts/publish/eligible.mjs
+++ b/scripts/publish/eligible.mjs
@@ -9,7 +9,7 @@ const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/;
 const NAMESPACES = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml',
   'http://www.w3.org/XML/1998/namespace'];
 const URL_RE = /\b(?:https?|wss?):\/\/[^\s"'`<>()\\]*/gi;
-const PROTO_REL = /["'`(=]\s*(\/\/[A-Za-z0-9-]+\.[A-Za-z0-9.-]+)/g; // a quoted or url()'d //host anywhere in a text file
+const PROTO_REL = /["'`(=]\s*(\/\/[^\s"'`)/\\]+)/g; // a quoted, url()'d or assigned //<any host> anywhere in a text file
 const REFUSED = [['service worker', /navigator\s*\.\s*serviceWorker/], ['importScripts', /\bimportScripts\b/],
   ['new Worker', /\bnew\s+(?:Shared)?Worker\b/], ['SharedWorker', /\bSharedWorker\b/], ['WebSocket', /\bWebSocket\b/],
   ['EventSource', /\bEventSource\b/], ['RTCPeerConnection', /\bRTCPeerConnection\b/], ['sendBeacon', /\bsendBeacon\b/],
diff --git a/scripts/publish/freeze.mjs b/scripts/publish/freeze.mjs
index 4cdce8b..4848a87 100644
--- a/scripts/publish/freeze.mjs
+++ b/scripts/publish/freeze.mjs
@@ -62,7 +62,10 @@ export function freeze({ app, version, repo, outDir, state, sizeCap }) {
   if (known && JSON.stringify(known) !== JSON.stringify(id)) refuse(`version ${version} was published before with a different identity`);
   const dir = path.join(state, 'frozen', app, version), src = path.join(state, 'frozen', app, `${version}.source.json`);
   fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
-  if (fs.existsSync(dir)) {
+  const realDir = (d) => { try { return fs.lstatSync(d).isDirectory(); } catch { return false; } };
+  if (![path.join(state, 'frozen'), path.dirname(dir)].every(realDir)) refuse('the frozen store is not a plain directory');
+  if (fs.existsSync(dir) || fs.lstatSync(dir, { throwIfNoEntry: false })) {
+    if (!realDir(dir)) refuse(`a frozen copy of ${version} exists with different bytes or source`);
     const kinds = fs.readdirSync(dir, { recursive: true }).map((p) => [p, fs.lstatSync(path.join(dir, p))]);
     const held = kinds.filter(([, st]) => st.isFile()), odd = kinds.some(([, st]) => !st.isFile() && !st.isDirectory());
     const same = !odd && fs.existsSync(src) && fs.readFileSync(src, 'utf8') === JSON.stringify(id) && held.length === files.size
diff --git a/test/publish-eligible.test.mjs b/test/publish-eligible.test.mjs
index 3e2141a..73b7928 100644
--- a/test/publish-eligible.test.mjs
+++ b/test/publish-eligible.test.mjs
@@ -68,6 +68,7 @@ test('references must be relative and stay inside the bundle', () => {
   refused({ ...ok, 'index.html': '<img src=//cdn.test/x.png>' }, /protocol-relative/);
   refused({ ...ok, 'a.js': 'fetch("//cdn.test/x")' }, /a\.js: protocol-relative reference "\/\/cdn\.test/);
   refused({ ...ok, 'a.js': 'const u = `//evil.example.com/beacon`' }, /protocol-relative reference/);
+  for (const h of ['//localhost/x', '//[::1]/x', '//10.0.0.1:8080/x', '//intranet/x']) refused({ ...ok, 'a.js': `fetch("${h}")` }, /protocol-relative reference/);
   assert.equal(eligibility(bundle({ ...ok, 'a.js': '// a comment naming example.com\nconst x = 1; // and another' })).ok, true);
   // allowed: fragments, data: URIs, query strings on in-bundle files, a sub-directory index, method calls named import
   assert.equal(eligibility(bundle({ ...ok, 'index.html': '<a href="#top"></a><img src="data:image/png;base64,AA"><link href="s.css?v=1"><a href="sub/">s</a>',
diff --git a/test/publish-freeze.test.mjs b/test/publish-freeze.test.mjs
index cb664bb..ef412e1 100644
--- a/test/publish-freeze.test.mjs
+++ b/test/publish-freeze.test.mjs
@@ -97,6 +97,15 @@ test('refused: a frozen copy altered on disk', () => {
   refuses(() => run('1'), /different bytes or source/);
   fs.writeFileSync(path.join(state, 'frozen/hello/1/pad.js'), 'x'); // a planted file making the regular-file count match
   refuses(() => run('1'), /different bytes or source/);
+  fs.rmSync(path.join(state, 'frozen/hello/1'), { recursive: true }); run('1'); // rebuilt from git
+  const moved = path.join(root, 'moved-copy');
+  fs.renameSync(path.join(state, 'frozen/hello/1'), moved);
+  fs.symlinkSync(moved, path.join(state, 'frozen/hello/1')); // the whole frozen directory replaced by a link to an intact copy
+  refuses(() => run('1'), /different bytes or source/);
+  fs.rmSync(path.join(state, 'frozen/hello/1'));
+  fs.renameSync(path.join(state, 'frozen/hello'), path.join(root, 'moved-app'));
+  fs.symlinkSync(path.join(root, 'moved-app'), path.join(state, 'frozen/hello'));
+  refuses(() => run('1'), /not a plain directory/);
 });
 
 test('refused: an ineligible release, with its reasons, and nothing frozen or recorded', () => {
```

## Evidence

```
✔ a small relative bundle passes (7.47596ms)
✔ the hostile release fixture is refused, naming each class of reason (2.220187ms)
✔ paths: missing index, bad segments, characters, length, extension, count (10.837704ms)
✔ size cap: the placeholder refuses one byte over, and a measured cap can be passed in (1.414148ms)
✔ outside URLs are refused; only the fixed XML namespace identifiers are allowed (0.806528ms)
✔ references must be relative and stay inside the bundle (1.978955ms)
✔ refused APIs are named (1.331316ms)
✔ beat-em as built today (root-relative /assets/) is refused; the same bundle with a relative base passes (0.950471ms)
✔ freezes exactly the tagged output directory, records the identity once, and is idempotent (1077.339983ms)
✔ a dirty or later working tree changes nothing: the commit is read, not the checkout (990.829017ms)
✔ the canonical manifest has sorted keys and no whitespace (741.635504ms)
✔ refused: a tag only local, a tag not anywhere, names the gate cannot serve (816.319184ms)
✔ refused: local and origin tags naming different commits (1296.594809ms)
✔ refused: a moved tag, even after the frozen copy is pruned (the ledger is never pruned) (1519.500872ms)
✔ refused: a frozen copy altered on disk (1378.616305ms)
✔ refused: an ineligible release, with its reasons, and nothing frozen or recorded (1301.526242ms)
✔ refused: a symlink in the output directory; a missing output directory (1514.679725ms)
✔ git children never inherit the caller environment beyond PATH, HOME and LANG (850.851415ms)
✔ the command line refuses with exit 2 and prints no stack (1528.191378ms)
ℹ tests 19
ℹ pass 19
ℹ fail 0

Mutation: disabling the root-directory check (if (!realDir(dir)) refuse) -> publish-freeze "# fail 1".
```
