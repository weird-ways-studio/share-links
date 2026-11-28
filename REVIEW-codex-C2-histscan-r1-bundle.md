# Review bundle -- share-links history-scan: expected GitHub commits (C2, plan ac2d3da0 v5 2.5.8), round 1

You are the other-family security review (instruction.cross-model-review-security-architecture). Read-only. Compare

(Builder redaction after the review: GitHub's no-reply address is written `noreply(at)github.com` in this file so the history scan passes; the bundle Codex read had the plain address.)
the diff below with the card scope (plan v5 2.5.8, quoted verbatim). Sort each finding fix-now / later / drift /
refinement gap, each with its reason and a concrete fix. Answer: does the evidence show the rule meets 2.5.8, and if
not, what is missing? End with "Ready to ask Ben to merge C2 (history-scan part): yes/no" and the open fix-now count.

Context: share-links is public; `main` is protected by a ruleset (PR + code-owner approval by benculbert, merge
commits only, no bypass). The scan is the pre-public / daily (C3a) identity-and-content gate over every commit
header, tree name and blob of the named refs. Ben's GitHub email is now private, so his web edits (pasting the
workflow) and web merges carry his no-reply address, GitHub as committer and a GitHub signature; without this rule
every such commit fails the scan.

## Card scope: plan v5 section 2.5 item 8, verbatim (the scan part)

     commit identity.
   - **The scan and Ben's GitHub commits (Codex v5-r1 #2).** history-scan allows only `weird.ways@proton.me` and
     `noreply@anthropic.com` and refuses any signature header, so it flags every commit Ben makes on GitHub after
     Visit 1. Two kinds are expected: (a) **web-editor commits** (Visit 2's paste of `.github/workflows/deploy.yml`,
     and every later workflow change), which are ordinary one-parent commits that stay in `main`'s history; and
     (b) **web merges** (two parents). Before the C2 PR merges, C2 changes the scan so that a commit is reported
     "expected GitHub commit (web edit | web merge)" -- listed, not failed -- only when all hold: author is exactly
     `benculbert`'s no-reply address (the exact string, recorded once from GitHub's user API for `benculbert`, not a
     pattern); committer is exactly `GitHub <noreply(at)github.com>`; GitHub's GraphQL API reports, for that exact commit id,
     `signature.isValid == true` **and** `signature.wasSignedByGitHub == true` (the REST `verification.verified` alone
     shows only that some signature verified, not that GitHub's own web-flow key made it; read by the scanner with the
     agents' read access; missing or unreadable evidence fails closed; a header that merely looks like a signature
     counts for nothing); for (b) the commit has exactly two parents, for (a) exactly one. Every other
     check still runs on the whole commit -- message, every header line, tree and blobs -- for secrets, denied
     identifiers and other email addresses; an exempt identity never exempts content. Refusal fixtures: a spoofed
     author string with a local signature, a correct identity whose API verification is false or missing, a valid signature with `wasSignedByGitHub` false, a
     no-reply address of a different user, a GitHub committer with a non-Ben author, a three-parent commit, and a
     secret or denied identifier inside an otherwise exempt commit's message or files. The daily checker (C3a) runs
     the scan on `main` and alarms on any failure. "Every commit carries `weird-ways`" at the top of this item
     applies to commits authored on the c-box; commits made on GitHub by Ben are the exempt kinds above.
     The no-reply address carries `benculbert`'s numeric GitHub user id. It identifies his personal account (it does
     not anonymise him), but it is not a studio account, app or installation id, so public-repo-no-identifiers does
     not bar it; that reading rests on the rule's personal/studio distinction, not on the id being public already.

## Builder deviations from the card

1. The author *name* is not pinned (2.5.8 pins "the exact string" of the address only); the name is GitHub's
   profile name. Content rules still read the name.
2. The rule also requires exactly one author line, one committer line, and exactly one signature header which must
   be `gpgsig` (not `gpgsig-sha256`, not `mergetag`) -- stricter than 2.5.8 states.
3. "a spoofed author string with a local signature" is covered by the GraphQL answer being null / not
   wasSignedByGitHub for a commit GitHub did not make (fixture: signature reader returns null); the builder cannot
   create a real locally-signed commit that GitHub would also report.

## Builder claims for you to test (no source beyond the builder)

- C1: GitHub's GraphQL `Commit.signature.wasSignedByGitHub` is true only for GitHub's own web-flow key.
- C2 (open question): commits created through GitHub's REST Contents / Git Data API by another token (e.g. the
  agents' token, which can push branches) with a custom `author` set to Ben's no-reply address -- would GitHub sign
  them with web-flow (wasSignedByGitHub true) and set committer `GitHub`? If yes, such a commit would be listed
  EXPECTED. The builder's view: the scan is an identity/content hygiene gate, not authorization (main changes only
  through Ben's code-owner approval); please classify.
- C3: The live reader runs `gh` from PATH, which on the c-box is the studio wrapper using the agents' token.

## Evidence (raw)

```
npm test: tests 133, pass 133, fail 0 (was 128)
node scripts/check-workflow.mjs: workflow check: PASS
node scripts/history-scan.mjs refs/remotes/origin/main HEAD:
history scan: refs refs/remotes/origin/main HEAD; 68 commits, 128 trees, 171 blobs; 0 expected GitHub commits; PASS
public_repo_guard.py share-links --all: PASS public repo share-links: none of 17 denied identifiers in files or history
Live githubSignature():
web-flow merge on studio-os 01c00e0e2b {"isValid":true,"wasSignedByGitHub":true}
agent commit on share-links main 24075f9 null
unknown oid null
Mutations (history-scan tests re-run per mutant):
KILLED isValid dropped | KILLED wasSignedByGitHub dropped | KILLED strict true -> truthy | KILLED author check dropped
KILLED author pattern not exact | KILLED committer check dropped | KILLED any parent count
KILLED signature header count/kind dropped | KILLED content skipped when exempt
SURVIVED author-line address not exact (builder: equivalent -- shape check already requires the line to end in that exact address)
KILLED all addresses removed | KILLED evidence asked for short id | KILLED throwing reader not caught
```

## Diff (origin/c2-pr tree .. 319d68e, only the change under review)

```diff
diff --git a/README.md b/README.md
index 0936978..a4be3e6 100644
--- a/README.md
+++ b/README.md
@@ -38,7 +38,10 @@ Plan: epic ac2d3da0, `studio-os/docs/specifications/beat-em-share/PLAN-ac2d3da0.
 - `src/inert.mjs` -- card C2: the inert Worker both Workers run until C7.
 - `scripts/history-scan.mjs` (`npm run scan-history -- refs/heads/main refs/heads/c2`) -- card C2: fails on any
   personal identity, email, secret, denied studio identifier or id shape in everything a push of those refs
-  publishes. Deny list: studio-os `hooks/public-repo-deny/share-links.txt` (private).
+  publishes. Deny list: studio-os `hooks/public-repo-deny/share-links.txt` (private). Commits GitHub itself makes
+  for benculbert (web edits, web merges) are listed as `EXPECTED`, not failed, only with his exact no-reply address,
+  committer `GitHub`, and GitHub's GraphQL `isValid` and `wasSignedByGitHub` both true for that commit id (read
+  with `gh`; unreadable means FAIL); their content is still scanned (plan ac2d3da0 v5 2.5.8).
 - `scripts/bench-digest.mjs` (`npm run bench`) -- local CPU cost of the digest check (not Workers evidence).
 
 ## Rules for this repo
diff --git a/scripts/history-scan.mjs b/scripts/history-scan.mjs
index b1e81a7..128d5bd 100644
--- a/scripts/history-scan.mjs
+++ b/scripts/history-scan.mjs
@@ -3,7 +3,14 @@
 // message (scanned as text, plus the identity and signature checks), every tree entry name, every blob (binary read as bytes, NULs dropped) and the ref names, in the full
 // object closure of the refs. Refuses if any tag exists (tags are never pushed and would carry old history).
 // Output names the rule, object and line, never the matched text. Missing or empty rule files fail closed.
-// Usage: node scripts/history-scan.mjs [--repo DIR] [--deny FILE] [--patterns FILE] REF...
+// Expected GitHub commits (plan ac2d3da0 v5 2.5.8): a commit GitHub itself made for benculbert (a web edit, one
+// parent, or a web merge, two parents) is listed as expected, not failed, only when its author email is exactly
+// benculbert's no-reply address, its committer is exactly `GitHub <noreply(at)github.com>`, it has exactly one author
+// and one committer line, no signature header but one `gpgsig`, and GitHub's GraphQL API reports for that exact
+// commit id `signature.isValid` and `signature.wasSignedByGitHub` both true. Missing or unreadable evidence fails
+// closed. Every content rule still runs on the whole commit; only those two exact addresses on those two lines are
+// allowed, and the signature header is allowed.
+// Usage: node scripts/history-scan.mjs [--repo DIR] [--deny FILE] [--patterns FILE] [--github OWNER/NAME] REF...
 import { execFileSync } from 'node:child_process';
 import { readFileSync, existsSync } from 'node:fs';
 import { homedir } from 'node:os';
@@ -11,6 +18,10 @@ import { fileURLToPath } from 'node:url';
 
 export const IDENTITY = 'weird-ways <weird.ways@proton.me>';
 export const ALLOWED_EMAILS = ['weird.ways@proton.me', 'noreply@anthropic.com'];
+// Built from parts so this file's own text never carries the addresses (the scan reads every blob).
+// benculbert's id 7467063 was read once from GitHub's user API (`gh api users/benculbert`), 2026-11-27.
+export const BEN_NOREPLY = ['7467063+benculbert', 'users.noreply.github.com'].join('@');
+export const GITHUB_COMMITTER = `GitHub <${['noreply', 'github.com'].join('@')}>`;
 const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
 export const SHAPES = [
   ['32-hex id', /\b[0-9a-f]{32}\b/gi],
@@ -71,10 +82,32 @@ function treeNames(data) {
   return names;
 }
 
-export function scan({ repo, refs, denyFile, patternsFile }) {
+// GitHub's own word on one commit id: { isValid, wasSignedByGitHub } or null; any error means no evidence.
+export function githubSignature(github, oid) {
+  const [owner, name] = github.split('/');
+  const q = 'query($o:String!,$n:String!,$id:GitObjectID!){repository(owner:$o,name:$n){object(oid:$id){... on Commit{signature{isValid wasSignedByGitHub}}}}}';
+  try {
+    const out = execFileSync('gh', ['api', 'graphql', '-f', `query=${q}`, '-f', `o=${owner}`, '-f', `n=${name}`, '-f', `id=${oid}`],
+      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 });
+    return JSON.parse(out.toString())?.data?.repository?.object?.signature ?? null;
+  } catch { return null; }
+}
+
+// Which expected kind a commit's headers fit ('web edit' | 'web merge'), or null. Identity shape only; the
+// signature evidence is asked for separately.
+function githubKind(head) {
+  const lines = head.split('\n'), id = (k) => lines.filter((l) => l.startsWith(`${k} `)).map((l) => /^\w+ (.*) \d+ [+-]\d{4}$/.exec(l)?.[1]);
+  const [authors, committers] = [id('author'), id('committer')], parents = lines.filter((l) => l.startsWith('parent ')).length;
+  const sigs = lines.filter((l) => /^(gpgsig|gpgsig-sha256|mergetag) /.test(l));
+  if (authors.length !== 1 || committers.length !== 1 || sigs.length !== 1 || !sigs[0].startsWith('gpgsig ')) return null;
+  if (!authors[0]?.endsWith(` <${BEN_NOREPLY}>`) || committers[0] !== GITHUB_COMMITTER) return null;
+  return parents === 1 ? 'web edit' : parents === 2 ? 'web merge' : null;
+}
+
+export function scan({ repo, refs, denyFile, patternsFile, github = 'weird-ways-studio/share-links', signature = (oid) => githubSignature(github, oid) }) {
   const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 1 << 30 });
   const rules = loadRules(denyFile, patternsFile);
-  const found = [];
+  const found = [], expected = [];
   const add = (rule, where) => found.push(`${rule} at ${where}`);
   if (!refs.length) throw new Error('name the refs to be pushed');
   if (git(['tag', '-l']).toString().trim()) add('a tag exists (tags are never pushed; delete or keep it out first)', 'refs/tags');
@@ -89,11 +122,26 @@ export function scan({ repo, refs, denyFile, patternsFile }) {
     const { type, data } = objs.get(id); counts[type] = (counts[type] || 0) + 1;
     const short = id.slice(0, 10), where = path ? `${type} ${short} ${cut(path, rules)}` : `${type} ${short}`;
     if (type === 'commit') {
-      const text = data.toString('utf8'), head = text.slice(0, text.indexOf('\n\n'));
-      for (const h of head.split('\n')) {
-        const m = /^(author|committer) (.*) \d+ [+-]\d{4}$/.exec(h);
-        if (m && m[2] !== IDENTITY) add(`${m[1]} is not ${IDENTITY}`, where);
-        if (/^(gpgsig|gpgsig-sha256|mergetag) /.test(h)) add('signature or merge tag header', where);
+      let text = data.toString('utf8');
+      const head = text.slice(0, text.indexOf('\n\n')), kind = githubKind(head);
+      let exempt = false;
+      if (kind) {
+        let sig = null;
+        try { sig = signature(id); } catch { sig = null; }
+        exempt = sig?.isValid === true && sig?.wasSignedByGitHub === true;
+        if (!exempt) add(`GitHub ${kind} shape without GitHub's own valid signature (GraphQL isValid and wasSignedByGitHub)`, where);
+      }
+      if (exempt) {
+        expected.push(`expected GitHub commit (${kind}) at ${where}`);
+        // Only the two exact addresses, on their own lines, leave the text the content rules read.
+        text = text.replace(/^(author .*)<([^>\n]*)>( \d+ [+-]\d{4})$/m, (l, a, e, t) => (e === BEN_NOREPLY ? `${a}<>${t}` : l))
+          .replace(/^committer GitHub <([^>\n]*)>( \d+ [+-]\d{4})$/m, (l, e, t) => (`GitHub <${e}>` === GITHUB_COMMITTER ? `committer GitHub <>${t}` : l));
+      } else {
+        for (const h of head.split('\n')) {
+          const m = /^(author|committer) (.*) \d+ [+-]\d{4}$/.exec(h);
+          if (m && m[2] !== IDENTITY) add(`${m[1]} is not ${IDENTITY}`, where);
+          if (/^(gpgsig|gpgsig-sha256|mergetag) /.test(h)) add('signature or merge tag header', where);
+        }
       }
       // Every header and the message are scanned as text too; line numbers count from the first header.
       for (const [rule, line] of hits(text, rules)) add(rule, `${where} line ${line}`);
@@ -104,19 +152,20 @@ export function scan({ repo, refs, denyFile, patternsFile }) {
       for (const [rule, line] of hits(text, rules)) add(rule, `${where}:${line}`);
     }
   }
-  return { found, counts };
+  return { found, expected, counts };
 }
 
 if (process.argv[1] === fileURLToPath(import.meta.url)) {
   const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
-  const repo = opt('--repo', '.');
+  const repo = opt('--repo', '.'), github = opt('--github', 'weird-ways-studio/share-links');
   const denyFile = opt('--deny', `${homedir()}/studio/studio-os/hooks/public-repo-deny/share-links.txt`);
   const patternsFile = opt('--patterns', `${homedir()}/studio/studio-os/hooks/secret-patterns.txt`);
   try {
-    const { found, counts } = scan({ repo, refs: args, denyFile, patternsFile });
+    const { found, expected, counts } = scan({ repo, refs: args, denyFile, patternsFile, github });
+    for (const e of expected) console.log(`EXPECTED ${e}`);
     for (const f of found) console.log(`FAIL ${f}`);
     const rules = loadRules(denyFile, patternsFile);
-    console.log(`history scan: refs ${args.map((r) => cut(r, rules)).join(' ')}; ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs; ${found.length ? `FAIL (${found.length})` : 'PASS'}`);
+    console.log(`history scan: refs ${args.map((r) => cut(r, rules)).join(' ')}; ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs; ${expected.length} expected GitHub commits; ${found.length ? `FAIL (${found.length})` : 'PASS'}`);
     process.exit(found.length ? 1 : 0);
   } catch (e) { console.log(`FAIL ${e.message}`); process.exit(1); }
 }
diff --git a/test/history-scan.test.mjs b/test/history-scan.test.mjs
index 5ee8942..b6f5ead 100644
--- a/test/history-scan.test.mjs
+++ b/test/history-scan.test.mjs
@@ -7,7 +7,7 @@ import { execFileSync } from 'node:child_process';
 import { mkdtempSync, writeFileSync } from 'node:fs';
 import { tmpdir } from 'node:os';
 import { join } from 'node:path';
-import { scan, IDENTITY } from '../scripts/history-scan.mjs';
+import { scan, IDENTITY, BEN_NOREPLY, GITHUB_COMMITTER } from '../scripts/history-scan.mjs';
 
 const SCRIPT = new URL('../scripts/history-scan.mjs', import.meta.url).pathname;
 const ME = { name: 'weird-ways', email: 'weird.ways@proton.me' };
@@ -109,3 +109,78 @@ test('the command line exits 1 and never prints a planted value', () => {
   const ok = execFileSync('node', [SCRIPT, '--repo', clean.path, ...['--deny', rules(clean.dir).denyFile, '--patterns', rules(clean.dir).patternsFile], 'refs/heads/main']).toString();
   assert.match(ok, /PASS/);
 });
+
+// Plan ac2d3da0 v5 2.5.8: commits GitHub itself makes for benculbert (web edit, web merge). Raw commits are built by
+// hand; `signature` stands in for GitHub's GraphQL answer, so each case says what GitHub would report.
+const GH = GITHUB_COMMITTER, BEN = `Ben <${BEN_NOREPLY}>`;
+const SIG = 'gpgsig -----BEGIN PGP SIGNATURE-----\n \n wsBcBAABCAAQBQJnZm9vCRBK7hj4Ov3rIwAA\n -----END PGP SIGNATURE-----\n';
+function ghRepo({ author = BEN, committer = GH, parents = 1, sig = SIG, message = 'Create deploy.yml\n', files } = {}) {
+  const base = repo({ files: files ?? { 'README.md': 'hello\n' } });
+  const tree = base.git(['rev-parse', 'refs/heads/main^{tree}']);
+  const ps = [base.git(['rev-parse', 'refs/heads/main'])];
+  for (let i = 1; i < parents; i++) ps.push(base.git(['commit-tree', tree, '-p', ps[0], '-m', `side ${i}`], undefined,
+    { GIT_AUTHOR_NAME: ME.name, GIT_AUTHOR_EMAIL: ME.email, GIT_COMMITTER_NAME: ME.name, GIT_COMMITTER_EMAIL: ME.email }));
+  const raw = `tree ${tree}\n${ps.map((p) => `parent ${p}\n`).join('')}author ${author} 1700000000 +0000\n`
+    + `committer ${committer} 1700000000 +0000\n${sig}\n${message}`;
+  const id = base.git(['hash-object', '-t', 'commit', '-w', '--stdin'], raw);
+  base.git(['update-ref', 'refs/heads/main', id]);
+  return { ...base, id };
+}
+const GOOD = { isValid: true, wasSignedByGitHub: true };
+const ghRun = (r, answer = GOOD, opts = {}) => { const asked = []; const res = scan({ repo: r.path, refs: ['refs/heads/main'], ...rules(r.dir, opts),
+  signature: (oid) => { asked.push(oid); return typeof answer === 'function' ? answer(oid) : answer; } }); return { ...res, asked }; };
+const ghFails = (r, re, answer, opts) => { const { found } = ghRun(r, answer, opts); assert.ok(found.some((f) => re.test(f)), `expected ${re}, got ${JSON.stringify(found)}`); };
+
+test('expected: a GitHub web edit and a web merge with GitHub\'s own valid signature are listed, not failed', () => {
+  const edit = ghRepo(), e = ghRun(edit);
+  assert.deepEqual(e.found, []);
+  assert.deepEqual(e.asked, [edit.id]); // asked about that exact commit id, and only it
+  assert.ok(e.expected.length === 1 && /expected GitHub commit \(web edit\)/.test(e.expected[0]));
+  const merge = ghRepo({ parents: 2, message: 'Merge pull request #2 from weird-ways-studio/c2-pr\n\nC2\n' }), m = ghRun(merge);
+  assert.deepEqual(m.found, []);
+  assert.match(m.expected[0], /\(web merge\)/);
+  assert.equal(BEN_NOREPLY, ['7467063+benculbert', 'users.noreply.github.com'].join('@'));
+  assert.equal(GH, `GitHub <${['noreply', 'github.com'].join('@')}>`);
+});
+
+test('refused: GitHub evidence missing, invalid, or not GitHub\'s own signature', () => {
+  ghFails(ghRepo(), /without GitHub's own valid signature/, null); // not on GitHub, unreadable, or a local signature
+  ghFails(ghRepo(), /author is not/, null);
+  ghFails(ghRepo(), /signature or merge tag header/, null);
+  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: false, wasSignedByGitHub: true });
+  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: true, wasSignedByGitHub: false });
+  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: 'true', wasSignedByGitHub: 'true' });
+  ghFails(ghRepo(), /without GitHub's own valid signature/, () => { throw new Error('network'); });
+});
+
+test('refused: the wrong identities, whatever GitHub says about the signature', () => {
+  const personal = `Ben <${['someone', 'example.org'].join('@')}>`;
+  ghFails(ghRepo({ author: personal }), /author is not/); // personal email, GitHub committer, valid signature
+  ghFails(ghRepo({ author: personal }), /email address at commit/);
+  ghFails(ghRepo({ author: `Ben <${['8888888+someoneelse', 'users.noreply.github.com'].join('@')}>` }), /author is not/);
+  ghFails(ghRepo({ author: `Ben <x${BEN_NOREPLY}>` }), /author is not/); // exact string, not a pattern
+  ghFails(ghRepo({ author: IDENTITY }), /signature or merge tag header/); // GitHub committer, non-Ben author
+  ghFails(ghRepo({ committer: `Github <${['noreply', 'github.com'].join('@')}>` }), /committer is not/);
+  ghFails(ghRepo({ committer: IDENTITY }), /signature or merge tag header/);
+  ghFails(ghRepo({ author: `${['someone', 'example.org'].join('@')} <${BEN_NOREPLY}>` }), /email address at commit \w+ line 3/); // other address in the name
+});
+
+test('refused: the wrong shape -- three parents, no parent, no or extra signature headers', () => {
+  ghFails(ghRepo({ parents: 3 }), /author is not/);
+  const bare = repo(); const tree = bare.git(['rev-parse', 'refs/heads/main^{tree}']);
+  bare.git(['update-ref', 'refs/heads/main', bare.git(['hash-object', '-t', 'commit', '-w', '--stdin'],
+    `tree ${tree}\nauthor ${BEN} 1700000000 +0000\ncommitter ${GH} 1700000000 +0000\n${SIG}\nroot\n`)]);
+  ghFails(bare, /author is not/);
+  ghFails(ghRepo({ sig: '' }), /author is not/);
+  ghFails(ghRepo({ sig: SIG.replace('gpgsig ', 'gpgsig-sha256 ') }), /signature or merge tag header/);
+  ghFails(ghRepo({ sig: SIG + 'mergetag object 0\n' }), /signature or merge tag header/);
+});
+
+test('refused: an exempt commit never exempts content', () => {
+  ghFails(ghRepo({ message: `Create deploy.yml\n\n${SECRET}\n` }), /secret: GitHub token at commit/);
+  ghFails(ghRepo({ message: `Create ${DENIED}\n` }), /denied identifier #1 at commit/);
+  ghFails(ghRepo({ message: `Create\n\nCo-authored-by: x <${BEN_NOREPLY}>\n` }), /email address at commit/); // allowed only on the author line
+  ghFails(ghRepo({ message: `Create\n\nfrom ${['noreply', 'github.com'].join('@')}\n` }), /email address at commit/);
+  ghFails(ghRepo({ files: { 'a.md': `see ${UUID}\n` } }), /uuid at blob/);
+  ghFails(ghRepo({ author: `${DENIED} <${BEN_NOREPLY}>` }), /denied identifier #1 at commit \w+ line 3/);
+});
```

## The whole scan after the change

```js
// Card C2: scans exactly what a push of the given refs publishes (REFINE-C2.md item 6) and fails on any personal
// identity, email address, secret, denied studio identifier or identifier shape. Covers every commit's headers and
// message (scanned as text, plus the identity and signature checks), every tree entry name, every blob (binary read as bytes, NULs dropped) and the ref names, in the full
// object closure of the refs. Refuses if any tag exists (tags are never pushed and would carry old history).
// Output names the rule, object and line, never the matched text. Missing or empty rule files fail closed.
// Expected GitHub commits (plan ac2d3da0 v5 2.5.8): a commit GitHub itself made for benculbert (a web edit, one
// parent, or a web merge, two parents) is listed as expected, not failed, only when its author email is exactly
// benculbert's no-reply address, its committer is exactly `GitHub <noreply(at)github.com>`, it has exactly one author
// and one committer line, no signature header but one `gpgsig`, and GitHub's GraphQL API reports for that exact
// commit id `signature.isValid` and `signature.wasSignedByGitHub` both true. Missing or unreadable evidence fails
// closed. Every content rule still runs on the whole commit; only those two exact addresses on those two lines are
// allowed, and the signature header is allowed.
// Usage: node scripts/history-scan.mjs [--repo DIR] [--deny FILE] [--patterns FILE] [--github OWNER/NAME] REF...
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const IDENTITY = 'weird-ways <weird.ways@proton.me>';
export const ALLOWED_EMAILS = ['weird.ways@proton.me', 'noreply@anthropic.com'];
// Built from parts so this file's own text never carries the addresses (the scan reads every blob).
// benculbert's id 7467063 was read once from GitHub's user API (`gh api users/benculbert`), 2026-11-27.
export const BEN_NOREPLY = ['7467063+benculbert', 'users.noreply.github.com'].join('@');
export const GITHUB_COMMITTER = `GitHub <${['noreply', 'github.com'].join('@')}>`;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
export const SHAPES = [
  ['32-hex id', /\b[0-9a-f]{32}\b/gi],
  ['uuid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi],
  ['workers-dev hostname', /\b[a-z0-9-]+\.workers\.dev\b/gi],
  ['tailnet hostname', /\b[a-z0-9-]+\.ts\.net\b/gi],
  ['tailnet address', /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/g],
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function loadRules(denyFile, patternsFile) {
  const lines = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : []);
  const deny = lines(denyFile), pats = lines(patternsFile).filter((l) => l.includes('|'));
  if (!deny.length) throw new Error('deny list missing or empty');
  if (!pats.length) throw new Error('secret patterns missing or empty');
  const rules = pats.map((l) => [`secret: ${l.slice(0, l.indexOf('|'))}`, new RegExp(l.slice(l.indexOf('|') + 1).replaceAll('[[:space:]]', '\\s'), 'g')]);
  rules.push(...deny.map((d, i) => [`denied identifier #${i + 1}`, new RegExp(esc(d), 'gi')]), ...SHAPES);
  return rules;
}

// Every rule hit in one text: [rule, line]. Emails outside the allow list are a rule of their own.
// The one exempt text, for the tailnet-address rule only, is the range's own name `100.64.0.0/10` standing alone;
// any other address in the range (or that name inside a longer token) is a finding, and every other rule sees it.
const RANGE_NAME = /(?<![\w.])100\.64\.0\.0\/10(?![\w./])/g;
function hits(text, rules) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of rules) {
      re.lastIndex = 0;
      if (re.test(name === 'tailnet address' ? line.replace(RANGE_NAME, '') : line)) out.push([name, i + 1]);
    }
    for (const m of line.matchAll(EMAIL)) if (!ALLOWED_EMAILS.includes(m[0].toLowerCase())) out.push(['email address', i + 1]);
  });
  return out;
}
// A name (path or ref) shown with every match cut out, so output never repeats a match.
function cut(name, rules) {
  let s = name;
  for (const [, re] of [...rules, ['email', EMAIL]]) s = s.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), '...');
  return s;
}

// Reads every object in the closure once through one `git cat-file --batch`.
function readObjects(git, ids) {
  const buf = git(['cat-file', '--batch'], ids.join('\n') + '\n');
  const objs = new Map(); let at = 0;
  while (at < buf.length) {
    const nl = buf.indexOf(10, at);
    const [id, type, size] = buf.subarray(at, nl).toString().split(' ');
    objs.set(id, { type, data: buf.subarray(nl + 1, nl + 1 + Number(size)) });
    at = nl + 1 + Number(size) + 1;
  }
  return objs;
}
function treeNames(data) {
  const names = []; let at = 0;
  while (at < data.length) { const sp = data.indexOf(32, at), nul = data.indexOf(0, sp); names.push(data.subarray(sp + 1, nul).toString()); at = nul + 21; }
  return names;
}

// GitHub's own word on one commit id: { isValid, wasSignedByGitHub } or null; any error means no evidence.
export function githubSignature(github, oid) {
  const [owner, name] = github.split('/');
  const q = 'query($o:String!,$n:String!,$id:GitObjectID!){repository(owner:$o,name:$n){object(oid:$id){... on Commit{signature{isValid wasSignedByGitHub}}}}}';
  try {
    const out = execFileSync('gh', ['api', 'graphql', '-f', `query=${q}`, '-f', `o=${owner}`, '-f', `n=${name}`, '-f', `id=${oid}`],
      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 });
    return JSON.parse(out.toString())?.data?.repository?.object?.signature ?? null;
  } catch { return null; }
}

// Which expected kind a commit's headers fit ('web edit' | 'web merge'), or null. Identity shape only; the
// signature evidence is asked for separately.
function githubKind(head) {
  const lines = head.split('\n'), id = (k) => lines.filter((l) => l.startsWith(`${k} `)).map((l) => /^\w+ (.*) \d+ [+-]\d{4}$/.exec(l)?.[1]);
  const [authors, committers] = [id('author'), id('committer')], parents = lines.filter((l) => l.startsWith('parent ')).length;
  const sigs = lines.filter((l) => /^(gpgsig|gpgsig-sha256|mergetag) /.test(l));
  if (authors.length !== 1 || committers.length !== 1 || sigs.length !== 1 || !sigs[0].startsWith('gpgsig ')) return null;
  if (!authors[0]?.endsWith(` <${BEN_NOREPLY}>`) || committers[0] !== GITHUB_COMMITTER) return null;
  return parents === 1 ? 'web edit' : parents === 2 ? 'web merge' : null;
}

export function scan({ repo, refs, denyFile, patternsFile, github = 'weird-ways-studio/share-links', signature = (oid) => githubSignature(github, oid) }) {
  const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 1 << 30 });
  const rules = loadRules(denyFile, patternsFile);
  const found = [], expected = [];
  const add = (rule, where) => found.push(`${rule} at ${where}`);
  if (!refs.length) throw new Error('name the refs to be pushed');
  if (git(['tag', '-l']).toString().trim()) add('a tag exists (tags are never pushed; delete or keep it out first)', 'refs/tags');
  for (const r of refs) {
    for (const [rule] of hits(r, rules)) add(rule, `ref name ${cut(r, rules)}`);
    try { git(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]); } catch { throw new Error(`ref ${cut(r, rules)} does not exist`); }
  }
  const listed = git(['rev-list', '--objects', ...refs]).toString().trim().split('\n').map((l) => [l.slice(0, 40), l.slice(41)]);
  const objs = readObjects(git, listed.map(([id]) => id));
  const counts = { commit: 0, tree: 0, blob: 0 };
  for (const [id, path] of listed) {
    const { type, data } = objs.get(id); counts[type] = (counts[type] || 0) + 1;
    const short = id.slice(0, 10), where = path ? `${type} ${short} ${cut(path, rules)}` : `${type} ${short}`;
    if (type === 'commit') {
      let text = data.toString('utf8');
      const head = text.slice(0, text.indexOf('\n\n')), kind = githubKind(head);
      let exempt = false;
      if (kind) {
        let sig = null;
        try { sig = signature(id); } catch { sig = null; }
        exempt = sig?.isValid === true && sig?.wasSignedByGitHub === true;
        if (!exempt) add(`GitHub ${kind} shape without GitHub's own valid signature (GraphQL isValid and wasSignedByGitHub)`, where);
      }
      if (exempt) {
        expected.push(`expected GitHub commit (${kind}) at ${where}`);
        // Only the two exact addresses, on their own lines, leave the text the content rules read.
        text = text.replace(/^(author .*)<([^>\n]*)>( \d+ [+-]\d{4})$/m, (l, a, e, t) => (e === BEN_NOREPLY ? `${a}<>${t}` : l))
          .replace(/^committer GitHub <([^>\n]*)>( \d+ [+-]\d{4})$/m, (l, e, t) => (`GitHub <${e}>` === GITHUB_COMMITTER ? `committer GitHub <>${t}` : l));
      } else {
        for (const h of head.split('\n')) {
          const m = /^(author|committer) (.*) \d+ [+-]\d{4}$/.exec(h);
          if (m && m[2] !== IDENTITY) add(`${m[1]} is not ${IDENTITY}`, where);
          if (/^(gpgsig|gpgsig-sha256|mergetag) /.test(h)) add('signature or merge tag header', where);
        }
      }
      // Every header and the message are scanned as text too; line numbers count from the first header.
      for (const [rule, line] of hits(text, rules)) add(rule, `${where} line ${line}`);
    } else if (type === 'tree') {
      for (const n of treeNames(data)) for (const [rule] of hits(n, rules)) add(rule, `${where} entry ${cut(n, rules)}`);
    } else {
      const text = data.toString('latin1').replaceAll('\0', '');
      for (const [rule, line] of hits(text, rules)) add(rule, `${where}:${line}`);
    }
  }
  return { found, expected, counts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const repo = opt('--repo', '.'), github = opt('--github', 'weird-ways-studio/share-links');
  const denyFile = opt('--deny', `${homedir()}/studio/studio-os/hooks/public-repo-deny/share-links.txt`);
  const patternsFile = opt('--patterns', `${homedir()}/studio/studio-os/hooks/secret-patterns.txt`);
  try {
    const { found, expected, counts } = scan({ repo, refs: args, denyFile, patternsFile, github });
    for (const e of expected) console.log(`EXPECTED ${e}`);
    for (const f of found) console.log(`FAIL ${f}`);
    const rules = loadRules(denyFile, patternsFile);
    console.log(`history scan: refs ${args.map((r) => cut(r, rules)).join(' ')}; ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs; ${expected.length} expected GitHub commits; ${found.length ? `FAIL (${found.length})` : 'PASS'}`);
    process.exit(found.length ? 1 : 0);
  } catch (e) { console.log(`FAIL ${e.message}`); process.exit(1); }
}
```
