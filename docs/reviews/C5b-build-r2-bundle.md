# Build review bundle: C5b, round r2 (narrowed recheck, instruction.review-rounds-until-aligned)

You are the reviewer from a different model family. Scope, and nothing else: (1) whether each r1 fix-now (Part A) is
resolved; (2) every change since r1 (Part C diff); (3) consequential effects of those changes. Classes as in r1. End with
"Ready to merge (after Ben's merge ask): yes/no" and the open fix-now count. The card and r1 context are in
docs/reviews/C5b-build-r1-bundle.md in /home/ben/studio/.worktrees/share-links-c5b if you need them.

## Part A: r1 (docs/reviews/REVIEW-codex-C5b-build-r1.md)

C5b is not ready to merge: two fix-now findings against outcome 4.

1. **Fix-now — the ten-minute limit is not enforced at the registry write.** In [dash-links.mjs](/home/ben/studio/.worktrees/share-links-c5b/src/dash-links.mjs), `applyPending()` voids stale rows, selects pending rows, then awaits each registry insert without a deadline guard. A registration selected at 9:59 can remain delayed until after ten minutes and still insert. Another load could meanwhile mark it `void`; the final LABELS update then changes nothing, but the registry insert has landed. This differs from the accepted case where an insert landed *before* expiry and only its acknowledgement was lost. Add deadline enforcement at the registry insert and a delayed-write test.

2. **Fix-now — restored-away apps get the wrong confirmation text.** In [dash-client.mjs](/home/ben/studio/.worktrees/share-links-c5b/src/dash-client.mjs), `words()` excludes entries with `a.gone` when deciding whether to say “Rename.” An applied app removed from the registry remains in `data.apps` with `gone: 'missing'`, yet its confirmation says “Register.” The card explicitly requires “Rename” when the app is already in the loaded list. Match that condition and test re-registration from the restored-away state.

The supplied diff follows the required authorization-completion → registry insert → applied order. It also preserves applied-row restore behavior and keeps display names out of the new registry write. The supplied Stage C, M10, and browser tests provide useful coverage, but miss these two cases.

Independent verification was unavailable: the shell sandbox failed before execution, and file access required approval unavailable in this session. The reported **310 passing tests** remain builder evidence; I did not independently reproduce them. No files changed.

**What it means:** Outcome 4 is not fully met. The supplied evidence supports 7b and 8b, subject to the verification limit above; it does not establish all C5b outcomes as delivered.

Ready to merge (after Ben's merge ask): no  
Open fix-now count: 2
## Part B: builder answers

1. The registry insert carries its own deadline: `INSERT INTO apps (app) SELECT ? WHERE <registry now> < created_at +
   10 min ON CONFLICT DO NOTHING`, so the bound is checked by the registry at the moment it writes. The row is marked
   applied only if the app is then in the registry; otherwise it stays pending and the next load voids it. Test: a
   pending row with 0.3 s left and the registry write held 0.8 s lands nothing, stays pending, then is voided. Residual,
   stated: the registry's clock and the dashboard's are both Cloudflare's; a write that lands before the bound and whose
   acknowledgement is lost is the card's accepted case.
2. "Rename" whenever the app is in the loaded list, `gone` included (card: "already in the loaded list"). Browser
   test (WebKit): re-registering the restored-away 'zed' shows "Rename zed to Zed two".

## Evidence

```
$ npm test
ℹ tests 311
ℹ pass 311
ℹ fail 0
$ (throwaway copy) python3 docs/reviews/C5b-mutants.py
13/13 killed
```

## Part C: diff since r1

```diff
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index 1cb3e90..c80634c 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -121,7 +121,7 @@ export function client(attrs, attrOk) {
     const [kind, ...f] = JSON.parse(action);
     if (kind === 'mint') return `Make a ${f[0]} link for ${f[1]}, ${f[2]} days`;
     if (kind === 'cancel') return `Cancel the link for ${(data.links.find((l) => l.id === f[0]) || {}).label || 'this person'}`;
-    if (kind === 'register') return (data.apps || []).some((a) => a.app === f[0] && !a.gone) ? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}`;
+    if (kind === 'register') return (data.apps || []).some((a) => a.app === f[0]) ? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}`;
     if (kind === 'pause') return 'Pause every link';
     if (kind === 'unpause') return 'Un-pause every link';
     return action; // a kind this page does not know: show exactly what is being signed
diff --git a/src/dash-links.mjs b/src/dash-links.mjs
index 1f88858..e38e81d 100644
--- a/src/dash-links.mjs
+++ b/src/dash-links.mjs
@@ -107,8 +107,10 @@ export async function applyPending({ LABELS: db, REGISTRY: reg }) {
   let left = 0;
   try { // registrations (card C5b); a failure here never stops the cancels and pauses below
     await db.prepare(`UPDATE app_names SET state = 'void' WHERE state = 'pending' AND created_at < ${NOW} - ?`).bind(MINT_STALE_MS).run();
-    for (const a of (await db.prepare("SELECT app, claim FROM app_names WHERE state = 'pending'").all()).results) {
-      await reg.prepare('INSERT INTO apps (app) VALUES (?) ON CONFLICT DO NOTHING').bind(a.app).run();
+    for (const a of (await db.prepare("SELECT app, claim, created_at FROM app_names WHERE state = 'pending'").all()).results) {
+      // The 10-minute bound is enforced by the registry write itself (Codex C5b r1 #1): a write delayed past it adds nothing.
+      await reg.prepare(`INSERT INTO apps (app) SELECT ? WHERE ${NOW} < ? ON CONFLICT DO NOTHING`).bind(a.app, a.created_at + MINT_STALE_MS).run();
+      if (!(await reg.prepare('SELECT 1 FROM apps WHERE app = ?').bind(a.app).first())) { left++; continue; } // voided on a later load
       await db.prepare("UPDATE app_names SET state = 'applied' WHERE app = ? AND claim = ? AND state = 'pending'").bind(a.app, a.claim).run();
     }
   } catch { left++; }
diff --git a/test/dashboard-c5b.test.mjs b/test/dashboard-c5b.test.mjs
index 1a9faa2..6873e07 100644
--- a/test/dashboard-c5b.test.mjs
+++ b/test/dashboard-c5b.test.mjs
@@ -173,3 +173,17 @@ test('M10 for the register route (7b): the name is in LABELS, the challenge acti
   assert.ok(t.responses.filter((x) => x.text.includes(NAME)).every((x) => ['/api/challenge', '/api/overview'].includes(x.path)));
   assert.deepEqual(logs, []);
 });
+
+test('Codex r1 #1: a registry write delayed past the 10-minute bound adds nothing; the next load voids it', async () => {
+  const t = await setup();
+  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('late', 'Late', 'pending', 'c', ?)")
+    .run(Date.now() - 10 * 60_000 + 300); // 0.3 s left
+  t.registry.holdRun = async (sql) => { if (sql.includes('INSERT INTO apps')) await new Promise((r) => setTimeout(r, 800)); };
+  await t.call('/api/overview', {});
+  t.registry.holdRun = null;
+  assert.ok(!apps(t).includes('late'), 'the delayed write landed nothing');
+  assert.equal(names(t)[0].state, 'pending', 'not applied');
+  await t.call('/api/overview', {});
+  assert.equal(names(t)[0].state, 'void');
+  assert.ok(!apps(t).includes('late'));
+});
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index 1015be2..7eb7973 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -343,6 +343,14 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       await see(page, 'Tap an app'); await shot('home');
       await see(page, 'Not in the link list (restored?) -- register again'); await see(page, 'Registration not confirmed -- register again');
       assert.ok(!(await text(page)).includes('Old'), 'a void name is never shown');
+      // Codex C5b r1 #2: re-registering an app a restore removed is a rename of a listed app.
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Register an app').click();
+      await page.locator('#short').fill('zed'); await page.locator('#name').fill('Zed two');
+      await page.getByRole('button', { name: 'Register' }).click();
+      await see(page, 'Rename zed to Zed two'); await shot('rename-restored');
+      await page.getByRole('button', { name: 'Not now' }).click();
+      await page.getByText('‹ Apps').click(); await see(page, 'Tap an app');
       assert.ok((await text(page)).includes('4 active links'), 'the missing link is not counted');
       assert.equal(await page.locator('#main b').filter({ hasText: HELLO }).count(), 1, 'a hostile display name is text');
       assert.ok(!(await text(page)).includes('Planted'), 'a hostile app_names.app is never shown');
diff --git a/test/fake-d1.mjs b/test/fake-d1.mjs
index ea95929..e6a9b5a 100644
--- a/test/fake-d1.mjs
+++ b/test/fake-d1.mjs
@@ -22,7 +22,11 @@ class Stmt {
   read() { if (this.d1.failRead?.(this.sql)) throw new Error('injected read failure'); return this.exec(); }
   async first() { return this.read().results[0] ?? null; }
   async all() { return this.read(); }
-  async run() { if (this.d1.failRun?.(this.sql)) throw new Error('injected write failure'); return this.exec(); } // C5b
+  async run() { // C5b: failRun throws; holdRun delays a write (a slow request) before it runs
+    if (this.d1.holdRun) await this.d1.holdRun(this.sql);
+    if (this.d1.failRun?.(this.sql)) throw new Error('injected write failure');
+    return this.exec();
+  }
 }
 
 export class FakeD1 {
@@ -30,7 +34,7 @@ export class FakeD1 {
     this.db = new DatabaseSync(':memory:');
     this.db.exec('PRAGMA foreign_keys = ON');
     for (const f of schemaFiles) this.db.exec(readFileSync(f, 'utf8'));
-    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.failRun = null; this.seen = [];
+    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.failRun = null; this.holdRun = null; this.seen = [];
   }
   prepare(sql) { return new Stmt(this, sql); }
   async batch(stmts) {
```
