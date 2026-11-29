Build recheck r3 of card C4e part 1 (share-links dashboard pages). Narrowed round: the one r2 fix-now finding (N1) and whether it is resolved; every change since r2 (the diff below); its consequences. Same classes with reasons. Builder claims (test by reading): reverting the N1 fix on a throwaway copy fails the WebKit test; npm test 287/287 in 5 consecutive full runs after the wait change (one unexplained failure in 8 runs before it; the failing test was not identified). End with: does the evidence show C4e part 1's outcomes are met (yes/no), and "fix-now count: N".

==== r2 REVIEW (summary with verbatim key lines) AND BUILDER ANSWERS ====
<!-- Build recheck r2 of card C4e part 1 (2ebca6c2), 2026-11-29, by Anthropic Fable (a fresh agent with separate context, given only docs/reviews/C4e-build-r2-bundle.md and read-only access to build/c4e @37ad998), under Ben's one-action exception (rules.7.7) to instruction.cross-model-review-security-architecture ("A same-family review never counts as the other-family review"): Ben, chat 2026-11-29, relayed by the coordinator: "Just use anthropic models for the review. Different level models with separate context." fix-now: 1 (r1: 5), fixed in the next commit. -->

Summary of the reviewer's report (full text delivered to the builder; key lines verbatim):

- F1 resolved by reading; F2 resolved for the cases r1 named but introduced N1; F3 resolved (server side checked: every 403 from /api/act precedes apply); F4 resolved for the handler logic; F5 resolved against outcome 8's wording.
- **N1 (fix-now)**: "A failed page load tells Ben 'Un-pause saved, not confirmed yet'" -- src/dash-client.mjs:47-50, line 49 not chained to the r.ok check; reachable offline, on an expired Access sign-in, a 503, or a throwing overview. "Fix: make line 49 `else if (!r.pause_confirmed)` (or guard with `r.ok`), and add one test that loads home with the overview failing and asserts no pause banner."
- Later: L-a Back/Forward evidence Chromium only, bfcache simulated (iPhone walkthrough at go-live); L-b .sub/.center/.big lack overflow-wrap; L-c several result states never rendered (cancel and pause refused/unknown, sign-in text); L-d rows show plain "Ends" while an un-pause is pending; L-e the test imports esbuild without declaring it (resolves through wrangler's copy; declaring it is a package.json change for its own reviewed card); L-f indentation slip at :30.
- Drift: D1 definitions page unchanged (Ben's cut-or-keep); D2 size grew a little (210 lines in dash-client, long lines).
- Refinement gap G4: the card does not say what home shows when the overview load fails.
- "Does the evidence show C4e part 1's outcomes are met: no ... It is a one-line fix plus one test." fix-now count: 1

Builder's answers: N1 fixed (both pause banners require r.ok); WebKit test loads home with the overview aborted and with an Access 403 and asserts the page says nothing about pause or passkeys; planted on a throwaway copy, reverting the fix fails the test. L-b fixed (overflow-wrap on .sub and .big); L-f fixed. L-a, L-c, L-d, L-e left as later; G4 noted for part 2's refinement.

==== DIFF 4f6bdb0..HEAD (src, test) ====
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index 4184fb2..34e0957 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -27,7 +27,7 @@ export function client() {
     try {
       const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
       const j = await r.json().catch(() => ({ ok: false, why: r.status === 403 ? 'signin' : 'unavailable' })); // 403 text: Access ended
-    return { status: r.status, ...j };
+      return { status: r.status, ...j };
     } catch { return { status: 0, ok: false, why: 'offline' }; }
   }
   const failText = (why) => ({ offline: 'No connection. Try again.', signin: 'Your sign-in has ended. Reload the page to sign in again.' })[why]
@@ -46,8 +46,8 @@ export function client() {
     const out = [top(null, lnk('Menu', () => menu(true))), el('h1', {}, 'Apps')];
     if (!r.ok) out.push(fail(r.why));
     else if (r.passkeys.count === 0) out.push(el('div', { cls: 'banner' }, 'No passkey yet. Every change needs one.', btn('full', 'Add your passkey', () => enroll('add'))));
-    if (!r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
-    else if (r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
+    if (r.ok && !r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
+    else if (r.ok && r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
     out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
     for (const a of r.apps || []) out.push(el('div', { cls: 'app' },
       el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.app), el('small', {}, a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
diff --git a/src/dash-page.mjs b/src/dash-page.mjs
index 7a051b8..fa57575 100644
--- a/src/dash-page.mjs
+++ b/src/dash-page.mjs
@@ -24,7 +24,7 @@ section{display:none}section.on{display:block}
 .top{display:flex;justify-content:space-between;align-items:center;min-height:48px;margin-top:4px}
 .top a,.link{color:var(--acc);font-weight:600;cursor:pointer;text-decoration:none;font-size:16px;padding:10px 0;min-height:44px;display:inline-flex;align-items:center}
 h1{overflow-wrap:anywhere;font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-weight:700}
-.sub{color:var(--mute);font-size:15px;margin:0 0 14px}
+.sub{overflow-wrap:anywhere;color:var(--mute);font-size:15px;margin:0 0 14px}
 .app{display:flex;align-items:center;gap:12px;min-height:76px;border-top:1px solid var(--line)}
 .app:first-of-type{border-top:0}
 .app .nm{flex:1;min-width:0;overflow-wrap:anywhere;cursor:pointer}.app b{display:block;font-size:19px}
@@ -49,7 +49,7 @@ input{width:100%;font-size:17px;font-family:inherit;min-height:52px;padding:0 14
 .code{font:600 16px/1.5 ui-monospace,Menlo,monospace;background:var(--soft);border-radius:14px;padding:16px;word-break:break-all;margin:16px 0 0}
 .center{text-align:center;padding-top:56px}
 .ico{width:76px;height:76px;border-radius:24px;background:var(--soft);display:grid;place-items:center;margin:0 auto 18px;font-size:34px}
-.big{font-size:22px;font-weight:700;margin:0 0 8px}
+.big{overflow-wrap:anywhere;font-size:22px;font-weight:700;margin:0 0 8px}
 details{border-top:1px solid var(--line);margin-top:8px}
 summary{min-height:52px;display:flex;align-items:center;color:var(--mute);font-size:15px;cursor:pointer}
 dt{font-weight:600;margin-top:14px}dd{margin:2px 0 0;color:var(--mute);font-size:15px}
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index abe5d26..a813bce 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -86,7 +86,7 @@ async function open(pw, engine, scheme, s) {
 }
 
 const text = (page) => page.locator('#main').innerText();
-async function see(page, words) { await page.getByText(words, { exact: false }).first().waitFor({ timeout: 5000 }); }
+async function see(page, words) { await page.getByText(words, { exact: false }).first().waitFor({ timeout: 15000 }); }
 
 test('Chromium, light and dark: every flow with a virtual passkey', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
   const pw = await loadPlaywright();
@@ -269,6 +269,17 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
     j.run('cancel', '6'.repeat(64), 'beat-em', 1, 'applied');
     const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
     try {
+      // A failed load shows only the error: no pause or passkey claim (Fable r2 N1).
+      for (const fault of [(route) => route.abort(), (route) => route.fulfill({ status: 403, contentType: 'text/plain', body: 'Sign in' })]) {
+        await page.route('**/api/overview', fault);
+        await page.reload();
+        await page.locator('.err').waitFor();
+        const t = await text(page);
+        assert.ok(!/pause|Pause|passkey/.test(t), `failed load claims nothing: ${t}`);
+        await page.unroute('**/api/overview');
+      }
+      await shot('home-load-failed');
+      await page.reload();
       await see(page, 'Tap an app'); await shot('home');
       assert.ok((await text(page)).includes('4 active links'));
       assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 1, 'a hostile app name is text');
@@ -324,7 +335,9 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await page.getByText('What do these mean?').click();
       await see(page, 'counted in UTC'); await shot('definitions');
-      assert.deepEqual(errors, []);
+      // The browser logs the deliberate failed loads itself: one aborted, one 403.
+      assert.equal(errors.filter((e) => !/Failed to load resource/.test(e)).length, 0, errors.join('\n'));
+      assert.ok(errors.length <= 2);
     } finally { await browser.close(); s.srv.close(); }
   }
 });
