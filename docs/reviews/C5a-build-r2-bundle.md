# Build review bundle: C5a, round r2 (narrowed recheck, instruction.review-rounds-until-aligned)

You are the reviewer for round r2 (Ben's one-action exception lets an Anthropic model with separate context review in
place of another family; Codex is out of usage). Scope, and nothing else: (1) whether each r1 finding (Part A) is
resolved; (2) every change since r1 (Part B, the diff 9ecaff1 -> 55c0d50); (3) consequential effects of those changes.
Classes as in r1 (fix-now / later / drift / refinement gap). You may read files in /home/ben/studio/.worktrees/share-links-c5a
and run read-only commands there (tests included). Change nothing. Return a table (r1 # or "new", class, status, reason,
fix where open), then "Ready to merge (after Ben's merge ask): yes/no" and the open fix-now count.

The refined card and r1's full context are in docs/reviews/C5a-build-r1-bundle.md (same worktree), if you need them.

## Part A: the r1 review (docs/reviews/REVIEW-fable-C5a-build-r1.md)

# C5a build review, round r1

Reviewer ran: `npm test` 302/302; `node --test test/dashboard-c5a.test.mjs` 15/15; own in-memory probes of
overview(). Not re-run: the mutation run (mut.py not in the tree; "14/14 killed" stays a builder claim).

| # | Class | Finding | Suggested fix |
|---|---|---|---|
| 1 | fix-now (evidence) | Outcome 6's browser evidence is partly absent: no dialog listener, no request listener (test/dashboard-pages.test.mjs:74-78); Chromium plants none of C5a's new untrusted inputs; hostile app_names.app and 1e309 tested only as JSON. Code reads correct; the gap is the proof of a guarded threat. | page.on('dialog') -> errors; page.on('request') fails on any foreign URL; plant hostile app_names.app, a </script> display name and a 1e309 count in WebKit; repeat name plants in Chromium |
| 2 | later | A failed app_names read (or a pre-C5a LABELS without the table) throws the whole overview (src/dash-views.mjs:67) | try/catch, fall back to short names; add "apply app_names" to C7 go-live steps |
| 3 | refinement gap | The incomplete window closes at a PENDING cancel's day though the gate still serves and counts (src/dash-views.mjs:38,71) | apply the cancel bound only when applied |
| 4 | later | Previews dropped on ended, cancelled and cancel-pending rows (src/dash-client.mjs:70-75) | append prev there too |
| 5 | refinement gap | "tomorrow" day is bad while last_seen gets 60 s skew: a gate clock slightly ahead at midnight blanks a link for a minute | accept day <= utcDay(now + SKEW_MS) |
| 6 | later | attrOk is a free identifier supplied by a string literal; a minifying bundler would break the page | pass attrOk into client() as a parameter |
| 7 | later | Tests weaker than wording: STATS-write check is runtime only; RELEASES proxy covers two routes; import walk misses import( | scan src/dash-*.mjs for write verbs near STATS; run challenge/act/enroll routes under the proxy; match import( |
| 8 | later | Rendered text not asserted for: "Cancelled <date> · never opened", "Cancel not confirmed yet · opened N", preview-only active, unknown row, "Link count unavailable" | add to the WebKit walk |
| 9 | refinement gap | registry revoked = 1 with no journal entry shows active; a registry restored to before a cancel shows cancelled while live | add to the C4d reconcile note: compare revoked with the journal |
| 10 | drift (small, acceptable) | 149 added / 32 removed vs ~125; second app-rule copy (pinned); unknown state | record deviations 1-5 as accepted |

Outcomes: 1 met (thin: 4, 8; edge 3); 2 met; 3 met (test strength 7); 5 met; 6 control delivered, evidence
incomplete (1); 7a met; 8a met.

Ready to merge (after Ben's merge ask): no
Open fix-now count: 1

## Builder answers to r1

1 fixed (dialog and off-origin request listeners in open(); WebKit plants a hostile app_names.app, a hostile display name
for hello (also planted in Chromium, since server() seeds it) and a 1e309 count; the HTML-injection mutant
(insertAdjacentHTML in el()) is killed by them). 2 fixed (try/catch, short names; C7a note to follow). 3 fixed (only an
applied cancel closes the window; test). 4 fixed (prev on every kind; asserted on an ended row). 5 fixed
(day <= utcDay(now + 60 s); test). 6 fixed (attrOk passed as an argument). 7 fixed (static scan of dash-*.mjs near
STATS; every POST route under the throwing RELEASES proxy; dynamic import refused). 8 fixed (rendered-text assertions
for cancelled-never-opened, cancel pending with opens, preview-only active, the unknown row, "Link count unavailable").
9 to the C4d note. 10 accepted drift (deviations 1-5 recorded on the card).

## Evidence

```
$ npm test
ℹ tests 303
ℹ pass 303
ℹ fail 0
$ python3 docs/reviews/C5a-mutants.py (run in a throwaway copy of the tree; last run printed, then the ended-row mutant re-run after its new assertion: KILLED)
18/19 killed, survivor: ended-row previews; after the added assertion it was re-run alone: KILLED (19/19)
```

## Part B: diff since r1

```diff
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index b8eea1a..ce8cfb1 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -8,7 +8,7 @@
 // database value can reach an attribute.
 export const ATTRS = { id: '^[a-z]+$', for: '^[a-z]+$', maxlength: '^[0-9]+$', autocomplete: '^off$', role: '^button$', type: '^button$', href: '^#$' };
 export function attrOk(attrs, k, v) { return Object.hasOwn(attrs, k) && typeof v === 'string' && new RegExp(attrs[k]).test(v); }
-export function client(attrs) {
+export function client(attrs, attrOk) {
   'use strict';
   const main = () => document.getElementById('main');
   let view = 0, data = { apps: [], links: [], passkeys: { count: 0 } };
@@ -68,9 +68,9 @@ export function client(attrs) {
     const s = l.stats, end = `ends ${day(l.expires_at)}`;
     const opened = !s ? 'stats unavailable' : s.opens ? `opened ${n(s.opens, 'time')} on ${n(s.days, 'day')}` : 'never opened';
     const prev = s && s.previews ? ` · ${n(s.previews, 'preview')}` : '';
-    if (l.state === 'ended') return `Ended ${day(l.expires_at)} · ${opened}`;
-    if (l.state === 'cancelled') return `Cancelled${l.cancelled_at ? ` ${day(l.cancelled_at)}` : ''} · ${opened}`;
-    if (l.state === 'not_confirmed') return `Cancel not confirmed yet · ${opened}`;
+    if (l.state === 'ended') return `Ended ${day(l.expires_at)} · ${opened}${prev}`;
+    if (l.state === 'cancelled') return `Cancelled${l.cancelled_at ? ` ${day(l.cancelled_at)}` : ''} · ${opened}${prev}`;
+    if (l.state === 'not_confirmed') return `Cancel not confirmed yet · ${opened}${prev}`;
     const now = !s ? `Stats unavailable · ${end}` : s.opens ? `Opened ${n(s.opens, 'time')} on ${n(s.days, 'day')} · last ${ago(s.last_seen)}${prev}`
       : `Not opened yet · ${end}${prev}`;
     return paused ? `Paused · ${now}` : now;
diff --git a/src/dash-page.mjs b/src/dash-page.mjs
index 3fbbbf9..343a19b 100644
--- a/src/dash-page.mjs
+++ b/src/dash-page.mjs
@@ -12,8 +12,9 @@ export const PAGE_HTML = `<!doctype html>
 
 // The Worker bundler keeps function names by wrapping them in a __name(fn, name) helper that lives in the Worker
 // bundle, not in this served text; this identity shim makes the served script run either way (test: bundled build).
-// Card C5a: attrOk travels with the client (its own source text) and the allow-list as data.
-export const PAGE_JS = `var __name = (f) => f;\nvar attrOk = ${attrOk.toString()};\n(${client.toString()})(${JSON.stringify(ATTRS)});\n`;
+// Card C5a: attrOk is passed into the client as an argument (its own source text) and the allow-list as data, so no
+// free identifier links the two (a renaming bundler cannot break it).
+export const PAGE_JS = `var __name = (f) => f;\n(${client.toString()})(${JSON.stringify(ATTRS)}, ${attrOk.toString()});\n`;
 
 export const PAGE_CSS = `:root{--bg:#fff;--soft:#f5f4f1;--ink:#17181a;--mute:#6c7076;--line:#ecebe7;--acc:#0f6e66;--on:#fff;--dark:#17181a}
 @media(prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}}
diff --git a/src/dash-views.mjs b/src/dash-views.mjs
index fac5caa..918e7fd 100644
--- a/src/dash-views.mjs
+++ b/src/dash-views.mjs
@@ -25,7 +25,7 @@ async function chunked(db, sql, lead, values) { // sql has one "(?)" list; lead
 
 // A raw counts row is usable only if it could have come from the gate (src/stats.mjs).
 export function goodCount(c, now) {
-  return typeof c.day === 'string' && DAYRE.test(c.day) && c.day <= utcDay(now) && isNat(c.opens) && isNat(c.previews) &&
+  return typeof c.day === 'string' && DAYRE.test(c.day) && c.day <= utcDay(now + SKEW_MS) && isNat(c.opens) && isNat(c.previews) &&
     (c.opens === 0 ? c.last_seen === null : isNat(c.last_seen) && c.last_seen <= now + SKEW_MS);
 }
 
@@ -64,11 +64,14 @@ export async function overview(env, app, now) {
   const db = env.LABELS;
   const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
   const registered = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
-  const names = new Map((await db.prepare("SELECT app, name FROM app_names WHERE state = 'applied'").all()).results
-    .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n.name]));
+  let names = new Map(); // display names are decoration: if they cannot be read, short names show
+  try {
+    names = new Map((await db.prepare("SELECT app, name FROM app_names WHERE state = 'applied'").all()).results
+      .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n.name]));
+  } catch { /* short names */ }
   const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, l.created_at, l.token_hash,
     (SELECT j.state FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel,
-    (SELECT min(j.created_at) FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash) AS cancel_at
+    (SELECT min(j.created_at) FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash AND j.state = 'applied') AS cancel_at
     FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results;
   let ids = null; // token hash -> registry row id; null when the registry could not be read
   try {
diff --git a/test/dashboard-c5a.test.mjs b/test/dashboard-c5a.test.mjs
index f82c5cc..cab1f7c 100644
--- a/test/dashboard-c5a.test.mjs
+++ b/test/dashboard-c5a.test.mjs
@@ -197,7 +197,7 @@ test('el() sets only allow-listed attributes with allowed values', () => {
     ['id', 'a b'], ['type', 'submit'], ['maxlength', 9], ['__proto__', '#'], ['constructor', '#']]) {
     assert.ok(!attrOk(ATTRS, k, v), `${k}=${v}`);
   }
-  assert.ok(PAGE_JS.includes('var attrOk = ') && PAGE_JS.includes(JSON.stringify(ATTRS)), 'the served script carries both');
+  assert.ok(PAGE_JS.includes(`(${JSON.stringify(ATTRS)}, function attrOk(`), 'the served script passes both into the client');
 });
 
 test('no script from data and no stats writes: static bans on the client and on every STATS statement', async () => {
@@ -208,13 +208,19 @@ test('no script from data and no stats writes: static bans on the client and on
   const t = setup(); const a = t.link(); t.count(a.linkId, '2026-11-12', 1);
   await t.view();
   assert.ok(t.stats.seen.length >= 2 && t.stats.seen.every((sql) => /^\s*SELECT\b/i.test(sql)), t.stats.seen.join('\n'));
+  for (const f of ['dashboard.mjs', 'dash-views.mjs', 'dash-links.mjs', 'dash-passkeys.mjs', 'dash-enroll.mjs', 'dash-access.mjs']) { // statically
+    const src = readFileSync(new URL(`src/${f}`, root), 'utf8');
+    for (const m of src.matchAll(/STATS[\s\S]{0,300}/g)) assert.ok(!/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP)\b/i.test(m[0].split(';')[0]), `${f}: ${m[0].slice(0, 80)}`);
+  }
 });
 
 test('no release storage: the import graph holds no gate or serving module, nothing names RELEASES, and a throwing binding is never touched', async () => {
   const seen = new Set();
   const walk = (f) => {
     if (seen.has(f)) return; seen.add(f);
-    for (const m of readFileSync(new URL(`src/${f}`, root), 'utf8').matchAll(/from '\.\/([\w.-]+\.mjs)'/g)) walk(m[1]);
+    const src = readFileSync(new URL(`src/${f}`, root), 'utf8');
+    assert.ok(!/\bimport\s*\(/.test(src), `${f}: no dynamic import`);
+    for (const m of src.matchAll(/from ['"]\.\/([\w.-]+\.mjs)['"]/g)) walk(m[1]);
   };
   walk('dashboard.mjs');
   for (const f of ['serve.mjs', 'gate.mjs', 'gate-auth.mjs', 'stats.mjs']) assert.ok(!seen.has(f), f);
@@ -225,6 +231,10 @@ test('no release storage: the import graph holds no gate or serving module, noth
   const r = await router(t.env);
   assert.equal((await r.get('/')).status, 200);
   assert.equal((await r.post('/api/overview', { app: 'beat-em' })).status, 200);
+  for (const [p, b] of [['/api/challenge', { kind: 'mint', fields: { app: 'beat-em', label: 'x', days: 14 } }], ['/api/act', { kind: 'pause', fields: {} }],
+    ['/api/enroll/start', { mode: 'add' }], ['/api/enroll/challenge', { requestId: 'x' }], ['/api/enroll/complete', { requestId: 'x' }], ['/api/nope', {}]]) {
+    assert.ok([200, 400, 403, 404, 503].includes((await r.post(p, b)).status), p); // a touched proxy would throw instead
+  }
 });
 
 // The production router with a signed Access token, collecting every response and console call.
@@ -262,3 +272,23 @@ test('M10 for display names: only in LABELS and Ben\'s overview response; never
   assert.ok(!dump(t.registry).includes(NAME) && !dump(t.stats).includes(NAME));
   assert.deepEqual(logs, []);
 });
+
+test('build r1 fixes: names that cannot be read fall back to short names; a pending cancel does not close the window; a gate clock just past midnight is tolerated', async () => {
+  const t = setup();
+  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', 'Beat-em', 'applied', 'c', 1)").run();
+  t.labels.failRead = (sql) => sql.includes('FROM app_names');
+  const o = await t.view();
+  assert.equal(o.apps.find((x) => x.app === 'beat-em').name, null);
+  t.labels.failRead = null;
+  const p = t.link();
+  t.cancel(p.hash, 'pending', D('2026-11-12') + 1000);
+  t.gap('2026-11-15');
+  t.registry.failAt = 0; // the pending cancel cannot land
+  const r = await t.row(p.id);
+  t.registry.failAt = null;
+  assert.equal(r.state, 'not_confirmed');
+  assert.equal(r.stats.incomplete, true, 'the gate still serves while a cancel is pending');
+  const midnight = D('2026-11-21') - 20_000; // 23:59:40 UTC; the gate's clock is 30 s ahead
+  assert.ok(goodCount({ day: '2026-11-21', opens: 1, previews: 0, last_seen: midnight + 30_000 }, midnight));
+  assert.ok(!goodCount({ day: '2026-11-22', opens: 1, previews: 0, last_seen: midnight }, midnight));
+});
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index ea52c0e..3ed09da 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -37,6 +37,7 @@ async function dashboard() {
 }
 const SHOTS = process.env.C4E_SHOTS;
 
+const HELLO = 'hello <img src=x onerror=alert(4)>'; // a hostile display name (card C5a); still contains "hello"
 async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
   const work = mkdtempSync(join(tmpdir(), 'c4e-'));
   execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
@@ -49,6 +50,8 @@ async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
   const registry = new FakeD1(new URL('schema/registry.sql', root));
   const stats = new FakeD1(new URL('schema/stats.sql', root)); // card C5a: the gate's counts, read by the views
   registry.db.exec(`INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ${seedApps}`);
+  const name = labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, 'applied', 'c', 1)");
+  name.run('hello', HELLO); name.run('<img src=x onerror=alert(3)>', 'Planted'); // a hostile app_names.app is never shown
   const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
     LABELS: labels, REGISTRY: registry, STATS: stats };
   const app = (await dashboard())({ keys });
@@ -73,6 +76,9 @@ async function open(pw, engine, scheme, s) {
   const errors = [];
   let shooting = false; // WebKit's screenshot injects a style element, which the page's CSP refuses: not a page error
   page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
+  // Card C5a (build r1 F1): a dialog (an alert from injected script) or any request off the dashboard's origin fails.
+  page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
+  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(s.env.DASHBOARD_ORIGIN + '/') && !u.startsWith('about:')) errors.push(`request: ${u}`); });
   page.on('console', (m) => {
     if (m.type() !== 'error' || (shooting && /Refused to apply a stylesheet/.test(m.text()))) return;
     errors.push(`console: ${m.text()}`);
@@ -263,7 +269,8 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
     s.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', ?, 'applied', 'c', 1)").run('Beat-em <i>!</i>');
     s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
     const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
-    const rows = [[1, HOSTILE, end], [2, LONG, end], [3, HOSTILE2, end], [4, 'Ended one', Date.now() - 864e5], [5, 'Pending one', end], [6, 'Gone one', end]];
+    const rows = [[1, HOSTILE, end], [2, LONG, end], [3, HOSTILE2, end], [4, 'Ended one', Date.now() - 864e5], [5, 'Pending one', end], [6, 'Gone one', end],
+      [7, 'Preview only', end]];
     for (const [i, label, exp] of rows) {
       s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
         .run(i, String(i).repeat(64), label, exp);
@@ -272,7 +279,9 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
     // Card C5a: stats for the rows (row 3 has no registry link: missing), and one gap today.
     const today = new Date().toISOString().slice(0, 10);
     const c = s.stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, ?, ?)');
-    c.run(1, today, 23, 2, Date.now() - 2 * 3_600_000); c.run(4, today, 4, 0, Date.now() - 864e5 / 2);
+    c.run(1, today, 23, 2, Date.now() - 2 * 3_600_000); c.run(4, today, 4, 1, Date.now() - 864e5 / 2);
+    c.run(5, today, 2, 0, Date.now() - 60_000); c.run(7, today, 0, 3, null);
+    s.stats.db.exec('PRAGMA ignore_check_constraints = ON'); c.run(2, today, 1e309, 0, Date.now()); // a planted bad count
     s.stats.db.prepare('INSERT INTO gaps (day) VALUES (?)').run(today);
     const j = s.labels.db.prepare("INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'c', 1)");
     j.run('cancel', '6'.repeat(64), 'beat-em', 1, 'applied');
@@ -290,7 +299,9 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       await shot('home-load-failed');
       await page.reload();
       await see(page, 'Tap an app'); await shot('home');
-      assert.ok((await text(page)).includes('3 active links'), 'the missing link is not counted');
+      assert.ok((await text(page)).includes('4 active links'), 'the missing link is not counted');
+      assert.equal(await page.locator('#main b').filter({ hasText: HELLO }).count(), 1, 'a hostile display name is text');
+      assert.ok(!(await text(page)).includes('Planted'), 'a hostile app_names.app is never shown');
       assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 0, 'a hostile app name is never shown');
       await see(page, 'Invalid app name');
       assert.equal(await page.locator('#main b').filter({ hasText: 'Beat-em <i>!</i>' }).count(), 1, 'a display name is text');
@@ -301,8 +312,12 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       assert.match(t0, /Opened 23 times on 1 day · last 2h ago · 2 previews/);
       assert.match(t0, /may be incomplete/);
       assert.match(t0, /Link missing \(restored\?\)/);
-      assert.match(t0, /Ended \d+ \w+ · opened 4 times on 1 day/);
+      assert.match(t0, /Ended \d+ \w+ · opened 4 times on 1 day · 1 preview/);
       assert.equal(await page.locator('.row', { hasText: HOSTILE2 }).getByRole('button', { name: 'Cancel' }).count(), 1, 'a missing link keeps Cancel');
+      assert.match(t0, /Not opened yet · ends \d+ \w+ · 3 previews/);
+      assert.match(await page.locator('.row', { hasText: LONG }).innerText(), /Stats unavailable · ends/, 'a planted 1e309 count');
+      await page.locator('summary').click();
+      assert.match(await text(page), /Cancelled 1 Jan · never opened/);
       assert.equal(await page.locator('#main img, #main script').count(), 0, 'text only');
       const box = await page.locator('.row', { hasText: LONG }).boundingBox();
       assert.ok(box.x >= 0 && box.x + box.width <= 390, 'a 60-character word wraps inside the phone width');
@@ -310,7 +325,7 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       j.run('cancel', '5'.repeat(64), 'beat-em', 1, 'pending');
       s.registry.failAt = 0; // the pending cancel cannot land, so it stays "not confirmed"
       await page.reload(); await page.locator('.nm', { hasText: 'Beat-em' }).click();
-      await see(page, 'Cancel not confirmed yet'); await shot('links-not-confirmed');
+      await see(page, 'Cancel not confirmed yet · opened 2 times on 1 day'); await shot('links-not-confirmed');
       s.registry.failAt = null;
       await page.locator('.row', { hasText: LONG }).getByRole('button', { name: 'Cancel' }).click();
       await see(page, `Cancel ${LONG}?`); await shot('cancel-long');
@@ -362,6 +377,15 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       assert.ok(!(await text(page)).includes('Not opened yet') && !(await text(page)).includes('never opened'));
       assert.match(await text(page), /Ended \d+ \w+ · stats unavailable/);
       s.stats.failRead = null;
+      // A failed registry read: Home cannot count links; rows are unknown, keep Cancel, claim nothing.
+      s.registry.failRead = (sql) => sql.includes('FROM links');
+      await page.getByText('‹ Apps').click();
+      await see(page, 'Link count unavailable'); await shot('home-count-unavailable');
+      await page.locator('.nm', { hasText: 'Beat-em' }).click();
+      await see(page, 'Stats unavailable');
+      assert.ok(!/Link missing|Not opened yet|Opened/.test(await text(page)), 'unknown rows claim nothing');
+      assert.ok(await page.locator('.row', { hasText: 'Preview only' }).getByRole('button', { name: 'Cancel' }).count() === 1);
+      s.registry.failRead = null;
       // The browser logs the deliberate failed loads itself: one aborted, one 403.
       assert.equal(errors.filter((e) => !/Failed to load resource/.test(e)).length, 0, errors.join('\n'));
       assert.ok(errors.length <= 2);
```
