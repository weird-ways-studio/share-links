# Build review bundle: C5b (share links: register an app), round r1

You are the reviewer from a different model family (instruction.cross-model-review-security-architecture; playbook.sprint
step 3). Compare the build to the refined card; do not re-derive context. Sort every finding (fix-now / later / drift /
refinement gap, as defined in playbook.sprint: fix-now = an outcome not delivered, a named standard, decision or guarded
threat broken, or a reachable threat introduced), each with its reason. Then answer whether the evidence shows C5b's
outcomes are met. End with "Ready to merge (after Ben's merge ask): yes/no" and the open fix-now count. Builder
statements without a source are claims to test. You may read any file in /home/ben/studio/.worktrees/share-links-c5b
(branch build/c5b, stacked on build/c5a) and run read-only commands there (tests included). Change nothing.

Security weight: this is an owner action that widens access (an app becomes linkable). Check especially the
authorization path, the cross-database order, the 10-minute bound, restore behaviour, the confirm text, and M10.

## 1. The refined card

Card C5b (Brain b8d48c70), split from C5 by Ben's "Yes to both" (2026-11-29): outcomes 4, 7b and 8b of the refinement
below (design v4, aligned at Fable r2; split map in section 12). C5a (stats views, app_names schema and read path) is
built beneath it on build/c5a and was reviewed separately.

4. **Register an app.** Menu > "Register an app" opens the mockup's sheet ("Adds a finished static app to your
   list.", Short name, Name, Register). It is an owner action `register` with fields `[app, name]` (canonical action
   via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule's characters,
   1-40 long, on write and on read), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>"
   when the app is new, and "Rename <app> to <name>" when it is already in the loaded list (the client's `words()`
   gets an explicit `register` branch that consults `data.apps`, as the cancel branch consults `data.links`; its default branch, for any kind it does not
   know, shows the raw canonical action instead of falling through to "Un-pause every link").
   Order across the two databases, as C4c's: the authorization batch's one completion statement is an upsert into
   `app_names` (`INSERT ... SELECT ... WHERE <guard> ON CONFLICT(app) DO UPDATE SET name = excluded.name,
   state = 'pending', claim = excluded.claim, created_at = excluded.created_at`), which changes exactly one row
   whether the app is new or not (the one-row rule of src/dash-passkeys.mjs); then `INSERT INTO apps (app) VALUES
   (?) ON CONFLICT DO NOTHING` in the registry; then `state 'applied'`. **Re-registering is "rename and re-apply"**:
   it sets the display name and re-inserts the registry row if a restore removed it; there is no "Already
   registered" answer. `applyPending` re-applies pending registrations on load, but only those younger than 10
   minutes (the mint bound); an older pending one is marked `void` and the page says "Registration not confirmed --
   register again". A void row is not compensated (unlike a voided mint): if its registry insert had landed and only
   the `applied` write was lost, the app stays in the registry and shows by its short name with the "not confirmed"
   line, and a void row's name is never displayed. Accepted: registering grants nothing until a link is minted for
   it. An `applied` row whose app is missing from the registry is shown "Not in the link list
   (restored?) -- register again"; it is never re-registered automatically (re-widening access after a restore is
   Ben's tap). Evidence: happy path; a second register (renames, one row, challenge consumed, registry unchanged);
   register over an `applied` row whose registry row is gone (re-inserted); the "Not in the link list" row; a
   pending registration older than 10 minutes (voided, not applied); replay, changed action, other Access session,
   no UV, expired challenge (Stage C rows for the new action, same table as C4a-C4c); a registry failure leaves
   "pending" and the next load applies it; a lost acknowledgement; a bad short name refused before any challenge;
   the confirm sheet's text in Chromium; the gate then authorizes a minted link for the new app (real gate code
   over the same registry).
7. **M10 holds.** Display names live only in `LABELS` and Ben's authenticated responses; never in the registry, the
   gate, a URL or a log (the C4 leak harness, extended to the new route and fields).
8. **Final integration.** C4e's outcome 10 re-run includes the `register` action and the new overview fields; the
   C4e browser suite passes unchanged except where this card changes a screen.


### 3.3 Threats (who, past which control, what harm)

- **S1 XSS through app names, display names or stats values (plan T14):** a planted registry, labels or stats row
  (only a trusted runtime or Ben's own Cloudflare login writes these); past the validation and `textContent`
  rendering; harm: script in Ben's dashboard origin, which can request passkey assertions. Controls: outcome 6.
  The release-key path of T14 is closed by design: no release data reaches the dashboard (outcome 3).
- **S2 Stats attributed to the wrong link after a registry restore:** D1 Time Travel rolls the registry back; a new
  link reuses an `INTEGER PRIMARY KEY` id whose old counts still sit in the (unrestored) stats database; harm: Ben
  sees another friend's opens. Control: counts dated before the label's creation day are ignored (outcome 1).
  Residual, stated plainly: links re-made on the day of a restore are the likely case, and then the old link's
  same-day opens stay mixed into the new link's totals for good. Not reachable before C4d and C7. A dated note on
  the C4d card (d031bf78) proposes the fix there (fence stats by generation, or mark that first day "may be
  incomplete"); missing-link rows (outcome 1) are also C4d's reconcile input.
- **S3 Stats outage read as "never opened":** harm: Ben cancels or re-sends wrongly. Control: outcome 2.
- **S4 Register by a stolen Access session:** past Access; stopped by the per-action UV assertion (C4a), Stage C rows
  in outcome 4.
- **S5 Register of an unadopted app:** Ben registers a name the publisher never adopted; the gate answers
  "being updated" (no pointer), serves nothing; the plan 2.10 order (adoption first) is Ben's step, stated on the
  sheet's help text. No harm reachable.
- **S6 Display name leaks to friends (M10, tension b):** only in `LABELS`; leak harness (outcome 7).
- **S7 A later change quietly gives the dashboard release storage:** a KV binding also allows writes (the reason
  for 32363509). Controls: the checker's live binding set (C3a-2) and outcome 3's throwing-Proxy and import-graph
  tests.

## 12. Split applied (2026-11-29)

Ben, chat 2026-11-29, "Yes to both" (relayed by the coordinator, which holds his words), answering: "Split C5 into two
cards and let it build now, the same way as C4 and C6? C5a, stats views (read-only, ~125 lines); C5b, register an app
(~60 lines). 'Build now' means building while the before-merge review runs alongside, as you allowed for C4 and C6.
Nothing merges without you." Each outcome sits on exactly one card; outcomes 7 and 8 are split into named parts:

| Outcome | Card |
|---|---|
| 1 per-link stats rows (incl. missing rows, Home counts) | C5a (eb3fb448) |
| 2 stats never pretend | C5a |
| 3 display names (read from `app_names`), release line with no number, no release storage | C5a |
| 4 register an app (sheet, menu item, owner action, upsert, re-apply, void, rename text, `words()` register branch and raw-action default) | C5b |
| 5 definitions page | C5a |
| 6 no script from data (incl. `el()` allow-list, `app_names.app` validated on read, hostile plants) | C5a |
| 7a M10 for display names in overview responses and `app_names` (rows planted by tests) | C5a |
| 7b M10 for the register route (challenge action, POST body, responses, logs) | C5b |
| 8a C4e suite and final-integration re-run over C5a's overview fields | C5a |
| 8b final-integration re-run including the `register` action | C5b |

The `app_names` schema (table and states) is C5a's; its only writer is C5b's. C5b depends on C5a; C7a depends on C5b.

## 2. Builder deviations from the card

1. Registrations are re-applied first in applyPending, inside one try: a failure there never stops the cancel and
   pause re-apply below it.
2. A void row whose app the registry holds: Home shows the short name with "Registration not confirmed -- register
   again" in place of the link count; its links and New link stay available (the app is registered).
3. A name with no registry row (restored away, or never landed) is listed on Home with no tap and no New link.
4. A refused challenge (bad short name or name) shows the page's generic "That did not work. Try again."; the sheet's
   note states the rule.
5. Register does not yet honour C4d's closed/generation state (C4d is not built; noted on C4d d031bf78).
6. The test setup is C4c's, copied into test/dashboard-c5b.test.mjs. C5a's test 10 now plants a void (not pending) row,
   since a fresh pending one is now applied on load.
7. Size: +60/-10 in src (net 50), inside the card's 50-70.

## 3. Evidence (exact commands, raw output)

```
$ npm test   (full, browser fixture included)
ℹ tests 310
ℹ pass 310
ℹ fail 0
$ node --test test/dashboard-c5b.test.mjs
ok 1 - register: the name goes to LABELS, the app to the registry, confirmed; a link can then be made for it and the gate lets it in
ok 2 - re-registering renames and re-applies: one row, challenge consumed, registry unchanged; after a restore it re-adds
ok 3 - a registry failure leaves "pending"; the next load applies it; a lost acknowledgement still confirms
ok 4 - a pending registration older than 10 minutes is voided, never applied; its name is not shown
ok 5 - fields are checked before any challenge: bad short names and names refuse, nothing is written
ok 6 - Stage C rows for register: every refusal leaves no record and no registry effect (outcome 4)
ok 7 - M10 for the register route (7b): the name is in LABELS, the challenge action and Ben's responses only; never the registry, a header, a URL or a log
$ cd <throwaway copy> && python3 docs/reviews/C5b-mutants.py   (raw output of the run)
KILLED src/dash-links.mjs 'ON CONFLICT (app) DO UPDATE SET name = excluded.name, state '
KILLED src/dash-links.mjs 'valid: (f) => APP.test(f.app) && goodLabel(f.name, 40),'
KILLED src/dash-links.mjs "WHERE state = 'pending' AND created_at < ${NOW} - ?`).bind(M"
KILLED src/dash-links.mjs "      return { ok: true, confirmed: n?.state === 'applied' }"
KILLED src/dash-links.mjs "SELECT app, claim FROM app_names WHERE state = 'pending'"
KILLED src/dash-views.mjs "gone: n.state === 'applied' ? 'missing' : 'not_confirmed'"
KILLED src/dash-views.mjs "(names.get(a)?.state === 'applied' ? names.get(a).name : nul"
KILLED src/dash-views.mjs "...(['pending', 'void'].includes(names.get(a)?.state) ? { no"
KILLED src/dash-client.mjs '? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}'
KILLED src/dash-client.mjs '    return action; // a kind this page does not know: show e'
10/10 killed
$ node scripts/history-scan.mjs refs/heads/main HEAD
history scan: refs refs/heads/main HEAD; 126 commits, 310 trees, 336 blobs; 13 expected GitHub commits; PASS
```

Screenshots viewed by the builder: the register sheet (Chromium, light); Home with a restored-away name and a void name (WebKit).

## 4. The diff (build/c5a 5eadc81 -> build/c5b)

```diff
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index ce8cfb1..1cb3e90 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -54,10 +54,13 @@ export function client(attrs, attrOk) {
     if (r.ok && !r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
     else if (r.ok && r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
     out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
-    for (const a of r.apps || []) out.push(a.invalid ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, 'Invalid app name'))) : el('div', { cls: 'app' },
-      el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.name || a.app), el('small', {}, a.active === null ? 'Link count unavailable'
-        : a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
-      btn('pill', 'New link', () => newLink(a.app))));
+    const again = { missing: 'Not in the link list (restored?) -- register again', not_confirmed: 'Registration not confirmed -- register again' };
+    for (const a of r.apps || []) out.push(a.invalid ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, 'Invalid app name')))
+      : a.gone ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, a.name || a.app), el('small', {}, again[a.gone]))) // C5b
+        : el('div', { cls: 'app' },
+          el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.name || a.app), el('small', {}, a.note ? again[a.note] : a.active === null ? 'Link count unavailable'
+            : a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
+          btn('pill', 'New link', () => newLink(a.app))));
     main().replaceChildren(...out);
   }
 
@@ -118,7 +121,23 @@ export function client(attrs, attrOk) {
     const [kind, ...f] = JSON.parse(action);
     if (kind === 'mint') return `Make a ${f[0]} link for ${f[1]}, ${f[2]} days`;
     if (kind === 'cancel') return `Cancel the link for ${(data.links.find((l) => l.id === f[0]) || {}).label || 'this person'}`;
-    return kind === 'pause' ? 'Pause every link' : 'Un-pause every link';
+    if (kind === 'register') return (data.apps || []).some((a) => a.app === f[0] && !a.gone) ? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}`;
+    if (kind === 'pause') return 'Pause every link';
+    if (kind === 'unpause') return 'Un-pause every link';
+    return action; // a kind this page does not know: show exactly what is being signed
+  }
+
+  // Card C5b: register an app (mockup v2 sheet). The server checks both fields before any challenge.
+  function register() {
+    const short = el('input', { id: 'short', maxlength: '40', autocomplete: 'off' }), name = el('input', { id: 'name', maxlength: '40', autocomplete: 'off' });
+    const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Registered', 'It is in your list. Make a link from Apps.')
+      : r.ok ? center('…', 'Not confirmed yet', 'Saved; it retries each time you open Apps.')
+        : r.status === 403 ? center('!', 'Nothing changed', failText(r.why)) : center('?', 'Not sure it was saved', 'Open Apps to check.'),
+    btn('full quiet', 'Back to apps', home));
+    show(top(lnk('‹ Apps', home)), el('h1', {}, 'Register an app'), el('p', { cls: 'sub' }, 'Adds a finished static app to your list.'),
+      el('label', { for: 'short' }, 'Short name'), short, el('label', { for: 'name' }, 'Name'), name,
+      el('p', { cls: 'note' }, 'Short name: the app\'s published name, lowercase letters, digits and dashes. Name: what you see here.'),
+      btn('full', 'Register', () => sign('register', { app: short.value.trim(), name: name.value.trim() }, after, register)));
   }
 
   // Ask the server for a challenge over this exact action, show the action in plain words, then sign it.
@@ -225,6 +244,7 @@ export function client(attrs, attrOk) {
     const item = (cls, text, on) => el('div', { cls, on: () => { menu(false); on(); } }, text, el('i', {}, '›'));
     m.replaceChildren(el('div', { cls: 'mi' }, el('span', { cls: 'mt' }, 'Menu'), lnk('Close', () => menu(false))),
       item('more lost', 'Lost your phone?', () => enroll('recover')), item('more', data.paused ? 'Un-pause everything' : 'Pause everything', pause),
+      item('more', 'Register an app', register),
       item('more', 'Passkey setup', () => enroll('add')), item('more', 'What do these mean?', mean),
       el('p', { cls: 'note' }, `Passkeys: ${pk.count}${pk.last ? `, last changed ${day(pk.last)}` : ''}`));
     m.hidden = false;
diff --git a/src/dash-links.mjs b/src/dash-links.mjs
index 2a88133..1f88858 100644
--- a/src/dash-links.mjs
+++ b/src/dash-links.mjs
@@ -7,6 +7,11 @@
 //   pending entries. Cancels are tombstoned; pauses carry their sequence so a stale one changes nothing.
 // Renew is not offered (decisions 5713a8d9 and 737e70f6: when a link runs out, Ben makes a new one).
 // Design: docs/reviews/C4-refine-design.md 3.1.
+// Card C5b: register an app (design share-links refine/c5 C5-refine-design.md v4 outcome 4). The authorization batch
+// upserts the app's display name into app_names as 'pending' (one row, new or existing: re-registering renames and
+// re-applies); then the registry's apps insert (idempotent); then 'applied'. Every load re-applies pending ones younger
+// than 10 minutes and voids older ones (a void is not undone in the registry: registering grants nothing until a link
+// is made). An applied name whose app a restore removed is never re-registered by a load; that is Ben's tap.
 import { mintToken, hashToken } from './token.mjs';
 
 const NOW = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
@@ -16,7 +21,7 @@ export const MINT_STALE_MS = 10 * 60_000;
 const DAY = 86_400_000;
 const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
 // A private label: 1-60 characters, not only spaces, no control or line-separator characters.
-const goodLabel = (l) => typeof l === 'string' && l.trim() !== '' && l.length <= 60 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(l);
+const goodLabel = (l, max = 60) => typeof l === 'string' && l.trim() !== '' && l.length <= max && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(l);
 export const endOf = (now, days) => (Math.floor(now / DAY) + days) * DAY; // the UTC midnight `days` after today
 
 const journalStmt = (db, c, from) => db.prepare(`INSERT INTO journal (kind, token_hash, app, value, claim, created_at)
@@ -45,6 +50,19 @@ export const LINK_ACTIONS = {
         .bind(c.claim, f.link, ...c.params)] }),
     apply: (env, r) => confirmed(env, r.claim),
   },
+  register: {
+    fields: ['app', 'name'],
+    valid: (f) => APP.test(f.app) && goodLabel(f.name, 40),
+    completion: (db, c, f) => ({ effect: 0, confirm: confirmIn(db, 'app_names', c), statements: [
+      db.prepare(`INSERT INTO app_names (app, name, state, claim, created_at) SELECT ?, ?, 'pending', ?, ${NOW} WHERE ${c.sql}
+        ON CONFLICT (app) DO UPDATE SET name = excluded.name, state = 'pending', claim = excluded.claim, created_at = excluded.created_at`)
+        .bind(f.app, f.name, c.claim, ...c.params)] }),
+    apply: async (env, r) => {
+      await applyPending(env);
+      const n = await env.LABELS.prepare('SELECT state FROM app_names WHERE claim = ?').bind(r.claim).first();
+      return { ok: true, confirmed: n?.state === 'applied' };
+    },
+  },
   pause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 1), apply: (env, r) => confirmed(env, r.claim) },
   unpause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 0), apply: (env, r) => confirmed(env, r.claim) },
 };
@@ -87,6 +105,13 @@ export async function applyPending({ LABELS: db, REGISTRY: reg }) {
     ]);
   }
   let left = 0;
+  try { // registrations (card C5b); a failure here never stops the cancels and pauses below
+    await db.prepare(`UPDATE app_names SET state = 'void' WHERE state = 'pending' AND created_at < ${NOW} - ?`).bind(MINT_STALE_MS).run();
+    for (const a of (await db.prepare("SELECT app, claim FROM app_names WHERE state = 'pending'").all()).results) {
+      await reg.prepare('INSERT INTO apps (app) VALUES (?) ON CONFLICT DO NOTHING').bind(a.app).run();
+      await db.prepare("UPDATE app_names SET state = 'applied' WHERE app = ? AND claim = ? AND state = 'pending'").bind(a.app, a.claim).run();
+    }
+  } catch { left++; }
   for (const e of (await db.prepare("SELECT * FROM journal WHERE state = 'pending' ORDER BY seq").all()).results) {
     try {
       if (e.kind === 'cancel') {
diff --git a/src/dash-views.mjs b/src/dash-views.mjs
index 918e7fd..719708f 100644
--- a/src/dash-views.mjs
+++ b/src/dash-views.mjs
@@ -66,8 +66,8 @@ export async function overview(env, app, now) {
   const registered = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
   let names = new Map(); // display names are decoration: if they cannot be read, short names show
   try {
-    names = new Map((await db.prepare("SELECT app, name FROM app_names WHERE state = 'applied'").all()).results
-      .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n.name]));
+    names = new Map((await db.prepare('SELECT app, name, state FROM app_names').all()).results
+      .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n]));
   } catch { /* short names */ }
   const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, l.created_at, l.token_hash,
     (SELECT j.state FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel,
@@ -87,10 +87,15 @@ export async function overview(env, app, now) {
   const counted = mine.filter((l) => l.link_id !== null);
   const st = await readStats(env, counted);
   const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
+  const shown = (a) => (names.get(a)?.state === 'applied' ? names.get(a).name : null); // only an applied name is shown
   return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
-    apps: registered.map((a) => (typeof a === 'string' && APP.test(a)
-      ? { app: a, name: names.get(a) ?? null, active: ids === null ? null : rows.filter((l) => l.app === a && l.state === 'active').length }
+    apps: [...registered.map((a) => (typeof a === 'string' && APP.test(a)
+      ? { app: a, name: shown(a), active: ids === null ? null : rows.filter((l) => l.app === a && l.state === 'active').length,
+        ...(['pending', 'void'].includes(names.get(a)?.state) ? { note: 'not_confirmed' } : {}) }
       : { app: null, invalid: true })),
+    // Card C5b: a name with no registry row -- removed by a restore ('applied') or never landed -- is listed, never re-added.
+    ...[...names.values()].filter((n) => !registered.includes(n.app))
+      .map((n) => ({ app: n.app, name: shown(n.app), gone: n.state === 'applied' ? 'missing' : 'not_confirmed' }))],
     links: mine.map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at, state: l.state,
       cancelled_at: l.state === 'cancelled' ? l.cancel_at : null,
       stats: st && l.link_id !== null ? statsOf(l, st.counts.filter((c) => c.link_id === l.link_id), st.gaps, now) : null })) };
diff --git a/test/dashboard-c5a.test.mjs b/test/dashboard-c5a.test.mjs
index 766d277..763427a 100644
--- a/test/dashboard-c5a.test.mjs
+++ b/test/dashboard-c5a.test.mjs
@@ -174,11 +174,12 @@ test('app names: an invalid registry name is returned as invalid; display names
   const t = setup();
   t.registry.db.exec("INSERT INTO apps (app) VALUES ('<img src=x onerror=alert(1)>'), ('kit')");
   const put = t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, ?, 'c', 1)");
-  put.run('beat-em', 'Beat-em <b>2</b>', 'applied'); put.run('hello', 'Hello', 'pending'); put.run('kit', 'Kit x', 'applied');
+  // C5b: a fresh pending name is applied on load, so a void one stands in for 'not applied'.
+  put.run('beat-em', 'Beat-em <b>2</b>', 'applied'); put.run('hello', 'Hello', 'void'); put.run('kit', 'Kit x', 'applied');
   put.run('<img src=x>', 'Bad', 'applied');
   const o = await t.view();
   assert.deepEqual(o.apps, [{ app: null, invalid: true }, { app: 'beat-em', name: 'Beat-em <b>2</b>', active: 0 },
-    { app: 'hello', name: null, active: 0 }, { app: 'kit', name: null, active: 0 }]);
+    { app: 'hello', name: null, active: 0, note: 'not_confirmed' }, { app: 'kit', name: null, active: 0 }]);
   assert.deepEqual((await t.view('<img src=x onerror=alert(1)>')).links, [], 'an invalid app asked for lists nothing');
 });
 
diff --git a/test/dashboard-c5b.test.mjs b/test/dashboard-c5b.test.mjs
new file mode 100644
index 0000000..1a9faa2
--- /dev/null
+++ b/test/dashboard-c5b.test.mjs
@@ -0,0 +1,175 @@
+// Card C5b: register an app (design share-links refine/c5 C5-refine-design.md v4 outcomes 4, 7b, 8b). The setup below is
+// C4c's (production router over two D1-faithful fakes, the real gate code over the same registry, real passkey
+// verification against a software passkey), copied so this file stands alone.
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
+import { createDashboard } from '../src/dashboard.mjs';
+import { createGate } from '../src/gate-auth.mjs';
+import { d1Registry } from '../src/d1-registry.mjs';
+import { hashToken } from '../src/token.mjs';
+import { endOf } from '../src/dash-links.mjs';
+import { FakeD1 } from './fake-d1.mjs';
+import { softPasskey } from './soft-authenticator.mjs';
+
+const root = new URL('../', import.meta.url);
+const ORIGIN = 'https://dash.example.test';
+const GATE = 'https://gate.example.test';
+const RP = 'dash.example.test';
+const TEAM = 'team.example.test';
+const BEN = ['ben', 'example.test'].join('@'); // built in code: no address literal is committed
+const DAY = 86_400_000;
+
+async function setup() {
+  const { publicKey, privateKey } = await generateKeyPair('RS256');
+  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
+  const labels = new FakeD1(new URL('schema/labels.sql', root));
+  const registry = new FakeD1(new URL('schema/registry.sql', root));
+  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
+  const pk = await softPasskey();
+  labels.db.prepare('INSERT INTO passkeys (id, public_key, counter, created_at) VALUES (?, ?, 0, 1)').run(pk.id, pk.cose);
+  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: ORIGIN, GATE_ORIGIN: GATE,
+    LABELS: labels, REGISTRY: registry };
+  let clock = Date.now();
+  const app = createDashboard({ keys, now: () => clock });
+  const tok = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
+    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('1h').sign(privateKey);
+  const responses = [];
+  const call = async (path, body, { jwt = tok } = {}) => {
+    const r = await app(new Request(ORIGIN + path, { method: 'POST', body: JSON.stringify(body),
+      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(jwt ? { 'cf-access-jwt-assertion': jwt } : {}) } }), env);
+    const text = await r.text();
+    responses.push({ path, status: r.status, headers: [...r.headers], text });
+    let json = null; try { json = JSON.parse(text); } catch {}
+    return { status: r.status, body: json };
+  };
+  const act = async (kind, fields, opts) => {
+    const c = await call('/api/challenge', { kind, fields }, opts);
+    if (c.status !== 200) return c;
+    const response = await pk.assert({ challenge: c.body.options.challenge, origin: ORIGIN, rpId: RP });
+    return call('/api/act', { kind, fields, challengeId: c.body.id, response }, opts);
+  };
+  const gate = () => createGate({ registry: d1Registry(registry), generation: '7' }); // a fresh isolate: no cache
+  const open = async (token, g = gate()) => (await g.handle(new Request(`${GATE}/a/beat-em/?s=${token}`))).status;
+  const dump = (d) => JSON.stringify(d.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
+    .map(({ name }) => d.db.prepare(`SELECT * FROM "${name}"`).all()), (k, v) => (v instanceof Uint8Array ? [...v] : v));
+  const tokenOf = (link) => new URL(link).searchParams.get('s');
+  return { pk, labels, registry, env, call, act, gate, open, dump, tokenOf, responses, signer: privateKey, tick: (ms) => { clock += ms; } };
+}
+
+const names = (t) => t.labels.db.prepare('SELECT app, name, state FROM app_names ORDER BY app').all().map((r) => ({ ...r }));
+const apps = (t) => t.registry.db.prepare('SELECT app FROM apps ORDER BY app').all().map((r) => r.app);
+const openApp = async (t, app, token) => (await t.gate().handle(new Request(`${GATE}/a/${app}/?s=${token}`))).status;
+
+test('register: the name goes to LABELS, the app to the registry, confirmed; a link can then be made for it and the gate lets it in', async () => {
+  const t = await setup();
+  const r = await t.act('register', { app: 'kit', name: 'Kit' });
+  assert.deepEqual([r.status, r.body], [200, { ok: true, confirmed: true }]);
+  assert.deepEqual(names(t), [{ app: 'kit', name: 'Kit', state: 'applied' }]);
+  assert.deepEqual(apps(t), ['beat-em', 'hello', 'kit']);
+  const o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: 'Kit', active: 0 });
+  const m = await t.act('mint', { app: 'kit', label: 'Maya', days: 3 });
+  assert.equal(await openApp(t, 'kit', t.tokenOf(m.body.link)), 302);
+});
+
+test('re-registering renames and re-applies: one row, challenge consumed, registry unchanged; after a restore it re-adds', async () => {
+  const t = await setup();
+  await t.act('register', { app: 'beat-em', name: 'Beat' });
+  const r = await t.act('register', { app: 'beat-em', name: 'Beat 2' });
+  assert.deepEqual([r.status, r.body.confirmed], [200, true]);
+  assert.deepEqual(names(t), [{ app: 'beat-em', name: 'Beat 2', state: 'applied' }]);
+  assert.deepEqual(apps(t), ['beat-em', 'hello']);
+  assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM action_challenges WHERE used = 1').get().n, 2);
+  // A restore removes the app from the registry: the page lists it, a load never re-adds it, Ben's register does.
+  await t.act('register', { app: 'zed', name: 'Zed' });
+  t.registry.db.exec("DELETE FROM apps WHERE app = 'zed'");
+  let o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(o.apps.find((a) => a.app === 'zed'), { app: 'zed', name: 'Zed', gone: 'missing' });
+  assert.ok(!apps(t).includes('zed'), 'a load never re-registers');
+  assert.equal((await t.act('register', { app: 'zed', name: 'Zed' })).body.confirmed, true);
+  o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(o.apps.find((a) => a.app === 'zed'), { app: 'zed', name: 'Zed', active: 0 });
+});
+
+test('a registry failure leaves "pending"; the next load applies it; a lost acknowledgement still confirms', async () => {
+  const t = await setup();
+  t.registry.failRun = (sql) => sql.includes('INSERT INTO apps');
+  const r = await t.act('register', { app: 'kit', name: 'Kit' });
+  assert.deepEqual([r.status, r.body], [200, { ok: true, confirmed: false }]);
+  assert.equal(names(t)[0].state, 'pending');
+  let o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: null, gone: 'not_confirmed' });
+  t.registry.failRun = null;
+  o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: 'Kit', active: 0 });
+  t.labels.loseAck = true;
+  const l = await t.act('register', { app: 'hello', name: 'Hello' });
+  t.labels.loseAck = false;
+  assert.deepEqual([l.status, l.body.ok], [200, true], 'lost acknowledgement: the claim is durable, so it is confirmed');
+  assert.equal(names(t).find((n) => n.app === 'hello').state, 'applied');
+});
+
+test('a pending registration older than 10 minutes is voided, never applied; its name is not shown', async () => {
+  const t = await setup();
+  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('old', 'Old', 'pending', 'c', ?)").run(Date.now() - 11 * 60_000);
+  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('hello', 'Hello', 'pending', 'd', ?)").run(Date.now() - 11 * 60_000);
+  const o = (await t.call('/api/overview', {})).body;
+  assert.deepEqual(names(t).map((n) => n.state), ['void', 'void']);
+  assert.ok(!apps(t).includes('old'));
+  assert.deepEqual(o.apps.find((a) => a.app === 'old'), { app: 'old', name: null, gone: 'not_confirmed' });
+  assert.deepEqual(o.apps.find((a) => a.app === 'hello'), { app: 'hello', name: null, active: 0, note: 'not_confirmed' },
+    'a void over an app the registry holds: short name and the not-confirmed line');
+});
+
+test('fields are checked before any challenge: bad short names and names refuse, nothing is written', async () => {
+  const t = await setup();
+  for (const fields of [{ app: 'Kit', name: 'Kit' }, { app: 'k t', name: 'Kit' }, { app: '', name: 'Kit' }, { app: 'k'.repeat(41), name: 'Kit' },
+    { app: 'kit', name: '' }, { app: 'kit', name: '   ' }, { app: 'kit', name: 'N'.repeat(41) }, { app: 'kit', name: 'a b' }, { app: 'kit' }]) {
+    assert.equal((await t.call('/api/challenge', { kind: 'register', fields })).status, 400, JSON.stringify(fields));
+  }
+  assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM action_challenges').get().n, 0);
+  assert.deepEqual(names(t), []);
+});
+
+test('Stage C rows for register: every refusal leaves no record and no registry effect (outcome 4)', async () => {
+  const t = await setup();
+  const stranger = await softPasskey();
+  const kind = 'register', fields = { app: 'kit', name: 'Kit' };
+  const state = () => JSON.stringify(names(t)) + t.dump(t.registry);
+  const before = state();
+  const fresh = async () => (await t.call('/api/challenge', { kind, fields })).body;
+  const sign = (c, pk = t.pk, uv = true) => pk.assert({ challenge: c.options.challenge, origin: ORIGIN, rpId: RP, uv });
+  const post = (c, response, opts, f = fields) => t.call('/api/act', { kind, fields: f, challengeId: c.id, response }, opts);
+  let c = await fresh();
+  assert.equal((await post(c, await sign(c), { jwt: null })).status, 403, 'no Access');
+  assert.equal((await post(c, undefined)).status, 403, 'no assertion');
+  assert.equal((await post(c, await sign(c, stranger))).status, 403, 'foreign passkey');
+  assert.equal((await post(c, await sign(c, t.pk, false))).status, 403, 'no user verification');
+  assert.equal((await post(c, await sign(c), {}, { app: 'kit', name: 'Kot' })).status, 403, 'changed action');
+  const other = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-2')
+    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_001).setExpirationTime('1h').sign(t.signer);
+  assert.equal((await post(c, await sign(c), { jwt: other })).status, 403, 'another Access session');
+  t.labels.db.prepare('UPDATE action_challenges SET expires_at = ? WHERE id = ?').run(Date.now() - 1, c.id);
+  assert.equal((await post(c, await sign(c))).status, 403, 'stale challenge');
+  assert.equal(state(), before, 'refusals left no record');
+  c = await fresh();
+  const good = await sign(c);
+  assert.equal((await post(c, good)).status, 200, 'accepted');
+  const after = state();
+  assert.equal((await post(c, good)).status, 403, 'replayed assertion');
+  assert.equal(state(), after, 'the replay left no record');
+});
+
+test('M10 for the register route (7b): the name is in LABELS, the challenge action and Ben\'s responses only; never the registry, a header, a URL or a log', async () => {
+  const t = await setup();
+  const NAME = 'Private Name 9';
+  const logs = [];
+  const saved = ['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, console[k]]);
+  for (const [k] of saved) console[k] = (...x) => logs.push(x.join(' '));
+  try { await t.act('register', { app: 'kit', name: NAME }); await t.call('/api/overview', {}); } finally { for (const [k, f] of saved) console[k] = f; }
+  assert.ok(!t.dump(t.registry).includes(NAME));
+  assert.ok(t.responses.every((x) => x.headers.every(([, v]) => !v.includes(NAME))));
+  assert.ok(t.responses.filter((x) => x.text.includes(NAME)).every((x) => ['/api/challenge', '/api/overview'].includes(x.path)));
+  assert.deepEqual(logs, []);
+});
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index 841fc17..1015be2 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -224,6 +224,43 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       await page.getByRole('button', { name: 'Use Face ID' }).click();
       await see(page, 'Un-paused');
       await page.getByRole('button', { name: 'Done' }).click();
+      // Card C5b: register an app, then rename one; the confirm sheet names exactly what is signed.
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Register an app').click();
+      await see(page, 'Adds a finished static app to your list.'); await shot('register');
+      await page.locator('#short').fill('Bad App'); await page.locator('#name').fill('Bad');
+      await page.getByRole('button', { name: 'Register' }).click();
+      await see(page, 'That did not work'); // refused before any challenge
+      await page.locator('#short').fill('kit'); await page.locator('#name').fill(HOSTILE);
+      await page.getByRole('button', { name: 'Register' }).click();
+      await see(page, `Register kit as ${HOSTILE}`); await shot('register-confirm');
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Registered'); await shot('registered');
+      await page.getByRole('button', { name: 'Back to apps' }).click();
+      await see(page, 'Tap an app'); await see(page, HOSTILE);
+      assert.equal(await page.locator('#main b').filter({ hasText: HOSTILE }).count(), 1, 'the new name is text');
+      assert.equal(await page.locator('#main img').count(), 0);
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Register an app').click();
+      await page.locator('#short').fill('hello'); await page.locator('#name').fill('Hello again');
+      await page.getByRole('button', { name: 'Register' }).click();
+      await see(page, 'Rename hello to Hello again');
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Registered');
+      await page.getByRole('button', { name: 'Back to apps' }).click();
+      await see(page, 'Hello again');
+      // A kind the page does not know: the confirm sheet shows exactly what would be signed.
+      await page.route('**/api/challenge', (route) => route.fulfill({ status: 200, contentType: 'application/json',
+        body: JSON.stringify({ ok: true, id: 'x', action: '["mystery",1]', options: { challenge: 'AAAA', allowCredentials: [] } }) }));
+      await page.locator('.app', { hasText: HOSTILE }).getByRole('button', { name: 'New link' }).click(); // kit, by its new name
+      await page.locator('#who').fill('Anyone');
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await see(page, '["mystery",1]');
+      await page.unroute('**/api/challenge');
+      await page.getByRole('button', { name: 'Not now' }).click();
+      await page.locator('#main').getByText('Close', { exact: true }).click();
+      await page.getByText('‹ Apps').click();
+      assert.deepEqual(s.registry.db.prepare('SELECT app FROM apps ORDER BY app').all().map((r) => r.app), ['beat-em', 'hello', 'kit']);
       // Lost phone: recovery replaces the passkey.
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await page.getByText('Lost your phone?').click();
@@ -244,7 +281,8 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       // aborted make-link reply and the deliberate refused one.
       assert.deepEqual(errors.map((e) => e.replace(/net::\S+/, 'net').replace(/status of \d+.*/, 'status')).sort(), [
         'console: Failed to load resource: net', 'console: Failed to load resource: the server responded with a status',
-        'console: Failed to load resource: the server responded with a status'].sort());
+        'console: Failed to load resource: the server responded with a status',
+        'console: Failed to load resource: the server responded with a status'].sort()); // C5b: the refused bad short name (400)
     } finally { await browser.close(); s.srv.close(); }
   }
 });
@@ -298,8 +336,13 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
         await page.unroute('**/api/overview');
       }
       await shot('home-load-failed');
+      // Card C5b: a name whose app a restore removed, and one that never landed.
+      const nm = s.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, ?, 'c', ?)");
+      nm.run('zed', 'Zed', 'applied', 1); nm.run('old', 'Old', 'void', 1);
       await page.reload();
       await see(page, 'Tap an app'); await shot('home');
+      await see(page, 'Not in the link list (restored?) -- register again'); await see(page, 'Registration not confirmed -- register again');
+      assert.ok(!(await text(page)).includes('Old'), 'a void name is never shown');
       assert.ok((await text(page)).includes('4 active links'), 'the missing link is not counted');
       assert.equal(await page.locator('#main b').filter({ hasText: HELLO }).count(), 1, 'a hostile display name is text');
       assert.ok(!(await text(page)).includes('Planted'), 'a hostile app_names.app is never shown');
diff --git a/test/fake-d1.mjs b/test/fake-d1.mjs
index 71ec38c..ea95929 100644
--- a/test/fake-d1.mjs
+++ b/test/fake-d1.mjs
@@ -22,7 +22,7 @@ class Stmt {
   read() { if (this.d1.failRead?.(this.sql)) throw new Error('injected read failure'); return this.exec(); }
   async first() { return this.read().results[0] ?? null; }
   async all() { return this.read(); }
-  async run() { return this.exec(); }
+  async run() { if (this.d1.failRun?.(this.sql)) throw new Error('injected write failure'); return this.exec(); } // C5b
 }
 
 export class FakeD1 {
@@ -30,7 +30,7 @@ export class FakeD1 {
     this.db = new DatabaseSync(':memory:');
     this.db.exec('PRAGMA foreign_keys = ON');
     for (const f of schemaFiles) this.db.exec(readFileSync(f, 'utf8'));
-    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.seen = [];
+    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.failRun = null; this.seen = [];
   }
   prepare(sql) { return new Stmt(this, sql); }
   async batch(stmts) {
```
