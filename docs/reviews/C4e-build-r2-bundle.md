Build recheck r2 of card C4e part 1 (share-links dashboard pages). You reviewed nothing before; r1 was another reviewer's, included below with the builder's answers. Scope (narrowed round): the five r1 fix-now findings and whether each is resolved; every change since r1 (the diff below); the consequences of those changes. Same classes: fix-now / later / drift / refinement gap, each with its reason. Builder claims (test them by reading; do not run anything): npm test 287/287; removing the __name shim on a throwaway copy fails the WebKit test. End with: does the evidence show C4e part 1's outcomes are met (yes/no), and "fix-now count: N".

==== r1 REVIEW AND BUILDER ANSWERS ====
<!-- Build review r1 of card C4e part 1 (2ebca6c2), 2026-11-29, by Anthropic Fable (a fresh agent with separate
context, given only docs/reviews/C4e-build-r1-bundle.md and read-only access to build/c4e @3e5185f), acting as the
playbook.sprint step 3 reviewer. Same-family review under Ben's one-action exception (rules.7.7) to
instruction.cross-model-review-security-architecture ("A same-family review never counts as the other-family
review"): Ben, chat 2026-11-29, relayed by the coordinator: "Just use anthropic models for the review. Different level
models with separate context." Reason: Codex hit its usage limit. fix-now: 5; all five fixed in the next commit (see
the answers at the end). -->

C4e part 1 build review r1 (branch build/c4e @3e5185f, read-only; nothing run, nothing edited)

## Fix-now

**F1. The served script will likely break once the Worker is bundled (deviation 1).** src/dash-page.mjs:13
(`PAGE_JS = (${client.toString()})()`). The pinned wrangler 4.160.1 bundles with keep-names on by default
(`keepNames: config2.keep_names ?? true`); esbuild then wraps named inner functions in a `__name(...)` helper defined
at the top of the Worker bundle, so the text served as /app.js references a helper the browser lacks. The tests serve
the unbundled function, so they miss it. Fix: test against a bundled build, or add a `__name` shim.

**F2. Pause results and the paused banner claim more than is known (outcome 5).** src/dash-client.mjs:131-132 shows
"Not confirmed yet ... Links stop within about a minute" when the pause was refused or failed; the home banner and
"Paused ·" rows come from `r.paused` alone and never read `pause_confirmed`. Fix: the three-branch shape cancel uses,
and "not confirmed yet" on home when `pause_confirmed` is false.

**F3. A lost mint reply is told "No link was made" (UI contract item 5).** src/dash-client.mjs:113-114: only
`why === 'not_confirmed'` gets the U1 copy; offline, a non-JSON 5xx, and the authorization step's own lost reply get
"No link was made". Fix: "No link was made" only for definite refusals.

**F4. Outcome 4's page evidence is incomplete.** Back, Forward and a persisted `pageshow` are not exercised; only
reload and the late reply are.

**F5. Outcome 8's evidence is incomplete.** Only one hostile label; no `</script>`, long text or hostile app name;
no 60-character overflow check; WebKit leaves out seedable states (no-passkey banner, paused banner and rows,
Cancelled group, empty list, not-confirmed row, ended row, add-passkey step 2); several states never rendered in
either browser (not confirmed, no link shown, offline).

## Later

- L1 enrollment completion reply has no view guard; "used up" note shown even when not added.
- L2 no view guard after the challenge request; errors stack on repeat taps.
- L3 empty name does nothing with no message; label sent untrimmed.
- L4 a dropped late mint leaves an unexplained active row (harmless).
- L5 a cancel that fails offline says "That did not work" though it may have been saved.
- L6 an expired Access session shows the generic error with no sign-in hint.
- L7 tap targets built as div/span are not keyboard or VoiceOver buttons.
- L8 the confirm sheet's cancel wording takes the name from the cached list, not the server's action.
- L9 dead CSS rules copied from the mockup.

## Drift

- D1 (undisclosed): the definitions page and its entry points are built here, while design sections 2 and 6 mark
  them C5's; its back link reads "‹ Apps" where the mockup has "‹ Back". Ben decides cut or keep.
- D2 (disclosed): size 239 code lines against the 200 gate; the reason holds; long lines understate it.

## Refinement gaps

- G1 the card does not say how the browser script reaches the Worker, and no evidence line requires the tested
  script to be the bundled one.
- G2 section 6 item 8 does not say what home shows while a pause is unconfirmed, nor the un-pause wording.
- G3 "Back and Forward" for a one-document page should be defined as leaving and returning.

## Builder deviations and claims (reviewer's notes)

Deviation 2 (raw code) accepted; 3 (rows) matches section 6 item 2; 4 (lost-phone copy) matches design 3.4 word for
word; 6 (tolerated errors) acceptable. Client-server contract consistent by reading; text-only rendering holds by
reading; GET routes behind the same Access check. 287/287 and the 66 screenshots are builder claims.

Does the evidence show C4e part 1's outcomes are met: no. Missing: proof the bundled script runs (F1), truthful pause
and lost-mint states (F2, F3), the Back/Forward/bfcache evidence (F4), and the hostile-input and WebKit screen
evidence (F5).

fix-now count: 5

## Builder's answers (commit after 3e5185f)

- F1: confirmed by building src/dash-page.mjs with esbuild keepNames (37 `__name(` calls). Fixed with an identity
  shim (`var __name = (f) => f;`) prefixed to PAGE_JS; the browser test now serves a bundled build (esbuild, keep
  names, worker conditions) and asserts the bundle carries `__name(`. Planted on a throwaway copy: removing the shim
  fails the WebKit test.
- F2: pause and un-pause results have three branches (confirmed / saved not confirmed / refused or unknown); home
  shows "Pause saved, not confirmed yet" (or Un-pause) when `pause_confirmed` is false; "Paused ·" rows only when
  confirmed. Tested in Chromium with a registry fault.
- F3: "No link was made" only for a 403 or a 200 `not_made`; every other failure gets the U1 copy. Tested: aborted
  reply (U1 copy) and a 403 (no link made).
- F4: tests leave and return (about:blank, Back, Forward, Back) and dispatch a persisted pagehide/pageshow while a
  link is shown; no `?s=` survives.
- F5: tests add `</script>` and 60-character labels and a hostile app name; a no-sideways-scroll and wrap check at
  390 px (CSS: overflow-wrap on headings, rows and app names); WebKit now renders the no-passkey banner, add-passkey
  step 2, paused banner and rows, Cancelled group, empty list, not-confirmed row, ended row and the un-pause sheet;
  Chromium renders no-link-shown (both), pause not confirmed and home pause pending.
- Later fixed too: L1, L2 (view guards; one error slot), L3 (message; label trimmed), L5 (cancel unknown says "Not
  sure it was saved"), L6 (sign-in hint on Access 403). L4, L7, L8, L9 left as later.
- D1: kept: the coordinator's C4e instructions (2026-11-29) list "the definitions" among the screens to build; the
  back link now reads "‹ Back" and returns where Ben came from. For Ben's cut-or-keep via the coordinator.
- G1-G3: recorded on card 2ebca6c2 for C4e part 2's refinement.

==== DIFF 3e5185f..37ad998 (src, test) ====
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index a8b3c6b..4184fb2 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -26,10 +26,14 @@ export function client() {
   async function api(path, body) {
     try {
       const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
-      return { status: r.status, ...(await r.json().catch(() => ({ ok: false, why: 'unavailable' }))) };
+      const j = await r.json().catch(() => ({ ok: false, why: r.status === 403 ? 'signin' : 'unavailable' })); // 403 text: Access ended
+    return { status: r.status, ...j };
     } catch { return { status: 0, ok: false, why: 'offline' }; }
   }
-  const fail = (why) => el('p', { cls: 'err' }, why === 'offline' ? 'No connection. Try again.' : 'That did not work. Try again.');
+  const failText = (why) => ({ offline: 'No connection. Try again.', signin: 'Your sign-in has ended. Reload the page to sign in again.' })[why]
+    || 'That did not work. Try again.';
+  const fail = (why) => el('p', { cls: 'err' }, failText(why));
+  function say(why, text) { main().querySelector('.err')?.remove(); main().append(el('p', { cls: 'err' }, text || failText(why))); }
   const u2b = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
   const b2u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
 
@@ -42,7 +46,8 @@ export function client() {
     const out = [top(null, lnk('Menu', () => menu(true))), el('h1', {}, 'Apps')];
     if (!r.ok) out.push(fail(r.why));
     else if (r.passkeys.count === 0) out.push(el('div', { cls: 'banner' }, 'No passkey yet. Every change needs one.', btn('full', 'Add your passkey', () => enroll('add'))));
-    if (r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
+    if (!r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
+    else if (r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
     out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
     for (const a of r.apps || []) out.push(el('div', { cls: 'app' },
       el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.app), el('small', {}, a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
@@ -60,12 +65,12 @@ export function client() {
     if (!r.links.length) out.push(el('p', { cls: 'sub' }, 'No links yet.'), btn('full', 'New link', () => newLink(app)));
     for (const l of live) {
       const note = { active: `Ends ${day(l.expires_at)}`, ended: `Ended ${day(l.expires_at)}`, not_confirmed: 'Cancel not confirmed yet' }[l.state];
-      out.push(el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, r.paused && l.state === 'active' ? `Paused · ${note}` : note)),
+      out.push(el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, r.paused && r.pause_confirmed && l.state === 'active' ? `Paused · ${note}` : note)),
         l.state === 'active' ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
     }
     if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`),
       ...gone.map((l) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, 'Cancelled'))))));
-    out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', mean)));
+    out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', () => mean(() => links(app)))));
     main().replaceChildren(...out);
   }
 
@@ -79,7 +84,8 @@ export function client() {
     ends();
     show(top(lnk('Close', () => links(app))), el('h1', {}, 'New link'), el('p', { cls: 'sub' }, app),
       el('label', { for: 'who' }, 'Who is it for?'), who, el('label', {}, 'How long?'), chips, note,
-      btn('full', 'Make link', () => who.value.trim() && sign('mint', { app, label: who.value, days }, (r) => once(r, app, who.value, days), () => newLink(app))));
+      btn('full', 'Make link', () => (who.value.trim() ? sign('mint', { app, label: who.value.trim(), days }, (r) => once(r, app, who.value.trim(), days),
+        () => newLink(app)) : say(null, 'Type who it is for.'))));
   }
 
   function words(action) {
@@ -91,15 +97,17 @@ export function client() {
 
   // Ask the server for a challenge over this exact action, show the action in plain words, then sign it.
   async function sign(kind, fields, done, back) {
+    const v0 = view;
     const c = await api('/api/challenge', { kind, fields });
-    if (!c.ok) return main().append(fail(c.why));
+    if (v0 !== view) return; // Ben moved on while it loaded
+    if (!c.ok) return say(c.why);
     const v = show(center('👤', 'Confirm with Face ID', words(c.action)),
       btn('full', 'Use Face ID', async () => {
         let cred;
         try {
           cred = await navigator.credentials.get({ publicKey: { ...c.options, challenge: u2b(c.options.challenge),
             allowCredentials: c.options.allowCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
-        } catch { return main().append(fail('cancelled')); }
+        } catch { return say(null, 'Face ID was cancelled. Try again.'); }
         const p = cred.response;
         const r = await api('/api/act', { kind, fields, challengeId: c.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
           clientExtensionResults: {}, response: { authenticatorData: b2u(p.authenticatorData), clientDataJSON: b2u(p.clientDataJSON),
@@ -110,8 +118,10 @@ export function client() {
   }
 
   function once(r, app, label, days) {
-    if (!r.ok) return show(center('!', 'No link shown', r.why === 'not_confirmed' ? 'Not confirmed. If you did not see a link, cancel it and make a new one.'
-      : 'No link was made. Try again.'), btn('full quiet', 'Back to links', () => links(app)));
+    // Only a definite refusal (403) or a refused registry insert means no link exists; anything else may have made one.
+    const none = r.status === 403 || (r.status === 200 && r.why === 'not_made');
+    if (!r.ok) return show(center('!', 'No link shown', none ? 'No link was made. Try again.'
+      : 'Not confirmed. If you did not see a link, cancel it and make a new one.'), btn('full quiet', 'Back to links', () => links(app)));
     const copy = btn('full', 'Copy link', async () => { await navigator.clipboard.writeText(r.link); copy.textContent = 'Copied'; });
     show(center('✓', 'Link ready', `${app} for ${label} · ${days} days`), el('div', { cls: 'code' }, r.link), copy,
       el('p', { cls: 'note' }, 'Shown once. Copy it now or cancel it and make a new one.'), el('div', { cls: 'foot' }, lnk('Done', () => links(app))));
@@ -119,7 +129,8 @@ export function client() {
 
   function cancel(app, l) {
     const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Cancelled', 'Stops working within about a minute.')
-      : r.ok ? center('…', 'Not confirmed yet', 'Saved; the switch-off has not landed. This page retries each time you open it.') : fail(r.why),
+      : r.ok ? center('…', 'Not confirmed yet', 'Saved; the switch-off has not landed. This page retries each time you open it.')
+        : r.status === 403 ? center('!', 'Not cancelled', failText(r.why)) : center('?', 'Not sure it was saved', 'Open the list to check.'),
     btn('full quiet', 'Back to links', () => links(app)));
     show(top(lnk('‹ Back', () => links(app))), el('h1', {}, `Cancel ${l.label}?`),
       el('p', { cls: 'sub' }, 'It stops working within about a minute. This can\'t be undone; make a new link to let them back in.'),
@@ -128,8 +139,10 @@ export function client() {
 
   function pause() {
     const on = !data.paused;
-    const after = (r) => show(center('❙❙', r.ok && r.confirmed ? (on ? 'Paused' : 'Un-paused') : 'Not confirmed yet',
-      on ? 'Links stop within about a minute.' : 'Links work again within about a minute.'), btn('full quiet', 'Done', home));
+    const after = (r) => show(r.ok && r.confirmed ? center('❙❙', on ? 'Paused' : 'Un-paused', on ? 'Links stop within about a minute.' : 'Links work again within about a minute.')
+      : r.ok ? center('…', 'Not confirmed yet', 'Saved; it has not reached the gate yet. This page retries each time you open it.')
+        : r.status === 403 ? center('!', 'Nothing changed', failText(r.why)) : center('?', 'Not sure it was saved', 'Open Apps to check.'),
+    btn('full quiet', 'Done', home));
     show(top(lnk('‹ Apps', home)), el('h1', {}, on ? 'Pause everything' : 'Un-pause everything'),
       el('p', { cls: 'sub' }, on ? 'Every link stops within about a minute. Nothing is deleted. Un-pause with Face ID.' : 'Every link that has not ended works again.'),
       btn('full dark', on ? 'Pause everything' : 'Un-pause', () => sign(on ? 'pause' : 'unpause', {}, after, pause)));
@@ -142,14 +155,15 @@ export function client() {
     const step1 = () => show(...head, bar(1), el('p', { cls: 'sub' }, lost
       ? 'Replaces all your passkeys. Links already sent keep working. If someone may have the phone, sign it out of your password manager first. To stop every link at once without a passkey, use the stop steps in your go-live sheet.'
       : 'Every change needs Face ID, so a stolen sign-in alone can\'t change anything.'),
-    btn('full', lost ? 'Start recovery' : 'Get a code', async () => { const r = await api('/api/enroll/start', { mode }); r.ok ? step2(r) : main().append(fail(r.why)); }));
+    btn('full', lost ? 'Start recovery' : 'Get a code', async () => { const v0 = view; const r = await api('/api/enroll/start', { mode }); if (v0 === view) r.ok ? step2(r) : say(r.why); }));
     const step2 = (req) => {
       const copy = btn('full quiet', 'Copy code', async () => { await navigator.clipboard.writeText(req.code); copy.textContent = 'Copied'; });
       show(...head, bar(2), el('p', { cls: 'sub' }, 'One-time code, 30 minutes, one use.'), el('div', { cls: 'code' }, req.code), copy,
         el('p', { cls: 'note' }, 'In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.'),
         btn('full', 'I saved it', async () => {
+          const v0 = view;
           const c = await api('/api/enroll/challenge', { requestId: req.id });
-          c.ok ? step3(req, c) : main().append(el('p', { cls: 'err' }, 'The code is not set yet, or does not match. Check the secret, then tap I saved it again.'));
+          if (v0 === view) c.ok ? step3(req, c) : say(c.why, 'The code is not set yet, or does not match. Check the secret, then tap I saved it again.');
         }));
     };
     const step3 = (req, c) => show(...head, bar(3), el('p', { cls: 'sub' }, lost ? 'On your new phone, create a new passkey.' : 'Create the passkey on this phone.'),
@@ -159,20 +173,22 @@ export function client() {
         try {
           cred = await navigator.credentials.create({ publicKey: { ...o, challenge: u2b(o.challenge), user: { ...o.user, id: u2b(o.user.id) },
             excludeCredentials: o.excludeCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
-        } catch { return main().append(fail('cancelled')); }
+        } catch { return say(null, 'Face ID was cancelled. Try again.'); }
+        const v0 = view;
         const r = await api('/api/enroll/complete', { requestId: req.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
           clientExtensionResults: {}, response: { clientDataJSON: b2u(cred.response.clientDataJSON), attestationObject: b2u(cred.response.attestationObject),
             transports: cred.response.getTransports ? cred.response.getTransports() : [] } } });
+        if (v0 !== view) return;
         show(r.ok ? center('✓', lost ? 'Done' : 'Passkey added', lost ? 'Your old passkeys are refused from now on.' : 'You can now make links.') : center('!', 'Not added', 'Start again.'),
-          el('p', { cls: 'note' }, 'Now delete the ENROLL_CODE secret in Cloudflare; it is used up.'), btn('full quiet', 'Go to my apps', home));
+          r.ok ? el('p', { cls: 'note' }, 'Now delete the ENROLL_CODE secret in Cloudflare; it is used up.') : null, btn('full quiet', 'Go to my apps', home));
       }));
     step1();
   }
 
-  function mean() {
+  function mean(back = home) {
     const d = [['Opened', 'Someone arrived from outside the app. Repeat visits count.'], ['Days active', 'Days with at least one open, counted in UTC.'],
       ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['May be incomplete', 'A count failed that day, so the real number could be higher.']];
-    show(top(lnk('‹ Apps', home)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
+    show(top(lnk('‹ Back', back)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
   }
 
   function menu(open) {
diff --git a/src/dash-page.mjs b/src/dash-page.mjs
index 045929f..7a051b8 100644
--- a/src/dash-page.mjs
+++ b/src/dash-page.mjs
@@ -10,7 +10,9 @@ export const PAGE_HTML = `<!doctype html>
 <body><div class="phone"><div id="menu" hidden></div><main id="main"></main></div></body></html>
 `;
 
-export const PAGE_JS = `(${client.toString()})();\n`;
+// The Worker bundler keeps function names by wrapping them in a __name(fn, name) helper that lives in the Worker
+// bundle, not in this served text; this identity shim makes the served script run either way (test: bundled build).
+export const PAGE_JS = `var __name = (f) => f;\n(${client.toString()})();\n`;
 
 export const PAGE_CSS = `:root{--bg:#fff;--soft:#f5f4f1;--ink:#17181a;--mute:#6c7076;--line:#ecebe7;--acc:#0f6e66;--on:#fff;--dark:#17181a}
 @media(prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}}
@@ -21,11 +23,11 @@ body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.4 -apple-system,
 section{display:none}section.on{display:block}
 .top{display:flex;justify-content:space-between;align-items:center;min-height:48px;margin-top:4px}
 .top a,.link{color:var(--acc);font-weight:600;cursor:pointer;text-decoration:none;font-size:16px;padding:10px 0;min-height:44px;display:inline-flex;align-items:center}
-h1{font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-weight:700}
+h1{overflow-wrap:anywhere;font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-weight:700}
 .sub{color:var(--mute);font-size:15px;margin:0 0 14px}
 .app{display:flex;align-items:center;gap:12px;min-height:76px;border-top:1px solid var(--line)}
 .app:first-of-type{border-top:0}
-.app .nm{flex:1;cursor:pointer}.app b{display:block;font-size:19px}
+.app .nm{flex:1;min-width:0;overflow-wrap:anywhere;cursor:pointer}.app b{display:block;font-size:19px}
 .app small,.row small{color:var(--mute);font-size:14px}
 .btn{border:0;border-radius:14px;background:var(--acc);color:var(--on);font-weight:600;font-size:17px;font-family:inherit;min-height:52px;padding:0 18px;cursor:pointer}
 .btn.full{width:100%;margin-top:16px}
@@ -33,7 +35,7 @@ h1{font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-w
 .btn.quiet{background:var(--soft);color:var(--ink)}
 .btn.dark{background:var(--dark);color:var(--bg)}
 .row{display:flex;align-items:center;gap:10px;min-height:68px;border-top:1px solid var(--line);padding:8px 0}
-.row .tx{flex:1;min-width:0}.row b{display:block;font-weight:600}
+.row .tx{flex:1;min-width:0;overflow-wrap:anywhere}.row b{display:block;font-weight:600}
 .x{background:none;border:0;color:var(--mute);font-size:15px;font-family:inherit;min-height:44px;padding:0 4px;cursor:pointer}
 .tag{font-size:11px;color:var(--mute);border:1px solid var(--line);border-radius:6px;padding:1px 6px;margin-left:6px;white-space:nowrap;vertical-align:1px}
 .more{display:flex;justify-content:space-between;align-items:center;min-height:60px;border-top:1px solid var(--line);cursor:pointer;font-size:17px}
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index 852061c..abe5d26 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -3,6 +3,8 @@
 // signed Access token to every request. Chromium runs every flow with a virtual passkey (CDP WebAuthn); WebKit has no
 // virtual authenticator in Playwright, so it renders every screen that needs no passkey ceremony (its passkey flows
 // are unproven here; Ben's iPhone at go-live is the WebKit evidence). Any page error or console error fails.
+// The router under test is a bundled build made the way the Worker bundler makes it (esbuild, names kept, worker
+// conditions), so the served /app.js is the bundled text, not the source (Fable build review r1 F1).
 // Screenshots go to $C4E_SHOTS when set (for review). SKIP_BROWSER=1 skips (development only: UNPROVEN).
 import { test } from 'node:test';
 import assert from 'node:assert/strict';
@@ -12,7 +14,7 @@ import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
 import { tmpdir } from 'node:os';
 import { join } from 'node:path';
 import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
-import { createDashboard } from '../src/dashboard.mjs';
+import esbuild from 'esbuild';
 import { FakeD1 } from './fake-d1.mjs';
 import { loadPlaywright } from './hostile/harness.mjs';
 
@@ -20,9 +22,22 @@ const root = new URL('../', import.meta.url);
 const TEAM = 'team.example.test';
 const BEN = ['ben', 'example.test'].join('@');
 const HOSTILE = '<img src=x onerror=alert(1)>Sam';
+const HOSTILE2 = '</script><script>alert(2)</script>';
+const LONG = 'W'.repeat(60); // one unbroken word, the longest label allowed
+let bundled; // the dashboard as the Worker bundler builds it, made once
+async function dashboard() {
+  if (!bundled) {
+    const out = join(mkdtempSync(join(tmpdir(), 'c4e-bundle-')), 'dashboard.mjs');
+    await esbuild.build({ entryPoints: [new URL('src/dashboard.mjs', root).pathname], bundle: true, format: 'esm', keepNames: true,
+      platform: 'browser', conditions: ['workerd', 'worker', 'browser'], outfile: out, logLevel: 'error' });
+    assert.ok(readFileSync(out, 'utf8').includes('__name('), 'the bundle wraps names, as the Worker bundler does');
+    bundled = await import(out);
+  }
+  return bundled.createDashboard;
+}
 const SHOTS = process.env.C4E_SHOTS;
 
-async function server() {
+async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
   const work = mkdtempSync(join(tmpdir(), 'c4e-'));
   execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
     '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(work, 'k.pem'), '-out', join(work, 'c.pem')], { stdio: 'ignore' });
@@ -32,10 +47,10 @@ async function server() {
     .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('2h').sign(privateKey);
   const labels = new FakeD1(new URL('schema/labels.sql', root));
   const registry = new FakeD1(new URL('schema/registry.sql', root));
-  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
+  registry.db.exec(`INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ${seedApps}`);
   const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
     LABELS: labels, REGISTRY: registry };
-  const app = createDashboard({ keys });
+  const app = (await dashboard())({ keys });
   const srv = https.createServer({ key: readFileSync(join(work, 'k.pem')), cert: readFileSync(join(work, 'c.pem')) }, async (req, res) => {
     const chunks = []; for await (const c of req) chunks.push(c);
     const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
@@ -112,9 +127,25 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       await page.reload();
       await see(page, 'Tap an app');
       assert.ok(!(await page.content()).includes(link), 'reload: the link is gone for good');
+      // Leaving and coming back (Back, Forward, a back-forward-cache restore) never brings the link back.
+      await page.goto('about:blank');
+      await page.goBack(); await see(page, 'Tap an app');
+      await page.goForward(); await page.goBack(); await see(page, 'Tap an app');
+      assert.ok(!(await page.content()).includes('?s='), 'back and forward: no link');
+      // A second link, then a persisted pageshow (what a back-forward-cache restore fires) while it is on screen.
+      await page.locator('.app', { hasText: 'beat-em' }).getByRole('button', { name: 'New link' }).click();
+      await page.locator('#who').fill(HOSTILE2);
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Link ready');
+      await page.evaluate(() => { window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
+        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
+      await see(page, 'Tap an app');
+      assert.ok(!(await page.content()).includes('?s='), 'bfcache restore: no link');
+      assert.equal(await page.locator('script').count(), 1, 'the hostile label added no script element');
       await page.locator('.nm', { hasText: 'beat-em' }).click();
-      await see(page, HOSTILE); await shot('links');
-      await page.getByRole('button', { name: 'Cancel' }).click();
+      await see(page, HOSTILE); await see(page, HOSTILE2); await shot('links');
+      await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
       await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
       await page.getByRole('button', { name: 'Cancel link' }).click();
       await see(page, `Cancel the link for ${HOSTILE}`);
@@ -148,9 +179,44 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       await page.waitForTimeout(2500);
       assert.ok(!(await text(page)).includes('Link ready') && !(await page.content()).includes('?s='), 'a late link is never shown');
       await page.unroute('**/api/act');
-      // Lost phone: recovery replaces the passkey.
+      // Failure states: an offline make-link reply, a refused one, a pause that does not reach the gate.
       await page.locator('#main').getByText('Close', { exact: true }).click();
       await page.getByText('‹ Apps').click();
+      await page.locator('.app', { hasText: 'hello' }).getByRole('button', { name: 'New link' }).click();
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await see(page, 'Type who it is for');
+      await page.locator('#who').fill('Offline');
+      await page.route('**/api/act', (route) => route.abort());
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'If you did not see a link, cancel it'); await shot('mint-offline');
+      await page.unroute('**/api/act');
+      await page.route('**/api/act', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"why":"refused"}' }));
+      await page.getByRole('button', { name: 'Back to links' }).click();
+      await page.getByText('New link', { exact: true }).first().click();
+      await page.locator('#who').fill('Refused');
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'No link was made'); await shot('mint-refused');
+      await page.unroute('**/api/act');
+      await page.getByRole('button', { name: 'Back to links' }).click();
+      await page.getByText('‹ Apps').click();
+      s.registry.failAt = 0;
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Pause everything').click();
+      await page.getByRole('button', { name: 'Pause everything' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Not confirmed yet'); await shot('pause-not-confirmed');
+      await page.getByRole('button', { name: 'Done' }).click();
+      await see(page, 'Pause saved, not confirmed yet'); await shot('home-pause-pending');
+      s.registry.failAt = null;
+      await page.reload(); await see(page, 'Everything is paused');
+      await page.getByRole('button', { name: 'Un-pause' }).click();
+      await page.getByRole('button', { name: 'Un-pause' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Un-paused');
+      await page.getByRole('button', { name: 'Done' }).click();
+      // Lost phone: recovery replaces the passkey.
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await page.getByText('Lost your phone?').click();
       await see(page, 'sign it out of your password manager'); await shot('lost-1');
@@ -166,32 +232,62 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       await page.locator('.nm', { hasText: 'beat-em' }).click();
       await page.locator('#main').getByText('What do these mean?').click();
       await see(page, 'counted in UTC'); await shot('definitions');
-      // The one expected refusal: "I saved it" tapped before the code was set (the browser logs the 403 itself).
-      assert.deepEqual(errors, ['console: Failed to load resource: the server responded with a status of 403 (Forbidden)']);
+      // Expected network failures the browser logs itself: "I saved it" before the code was set (403), the deliberate
+      // aborted make-link reply and the deliberate refused one.
+      assert.deepEqual(errors.map((e) => e.replace(/net::\S+/, 'net').replace(/status of \d+.*/, 'status')).sort(), [
+        'console: Failed to load resource: net', 'console: Failed to load resource: the server responded with a status',
+        'console: Failed to load resource: the server responded with a status'].sort());
     } finally { await browser.close(); s.srv.close(); }
   }
 });
 
-test('WebKit, light and dark: every screen that needs no passkey ceremony', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
+test('WebKit, light and dark: every screen and state that needs no passkey ceremony', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
   const pw = await loadPlaywright();
   assert.ok(pw, 'Playwright not found');
   for (const scheme of ['light', 'dark']) {
-    const s = await server();
+    // First: a dashboard with no passkey yet.
+    const s0 = await server();
+    const w0 = await open(pw, 'webkit', scheme, s0);
+    try {
+      await see(w0.page, 'No passkey yet'); await w0.shot('home-no-passkey');
+      await w0.page.getByRole('button', { name: 'Add your passkey' }).click();
+      await w0.page.getByRole('button', { name: 'Get a code' }).click();
+      await see(w0.page, 'One-time code'); await w0.shot('setup-2-code');
+      assert.deepEqual(w0.errors, []);
+    } finally { await w0.browser.close(); s0.srv.close(); }
+
+    // Then: links in every state, a hostile app name, everything paused.
+    const s = await server({ seedApps: "('beat-em'), ('hello'), ('x<b>y</b>')" });
     s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
     const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
-    for (const [i, label] of [[1, HOSTILE], [2, 'Maya']]) {
+    const rows = [[1, HOSTILE, end], [2, LONG, end], [3, HOSTILE2, end], [4, 'Ended one', Date.now() - 864e5], [5, 'Pending one', end], [6, 'Gone one', end]];
+    for (const [i, label, exp] of rows) {
       s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
-        .run(i, String(i).repeat(64), label, end);
+        .run(i, String(i).repeat(64), label, exp);
     }
+    const j = s.labels.db.prepare("INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'c', 1)");
+    j.run('cancel', '6'.repeat(64), 'beat-em', 1, 'applied');
     const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
     try {
       await see(page, 'Tap an app'); await shot('home');
-      assert.ok((await text(page)).includes('2 active links'));
+      assert.ok((await text(page)).includes('4 active links'));
+      assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 1, 'a hostile app name is text');
       await page.locator('.nm', { hasText: 'beat-em' }).click();
-      await see(page, HOSTILE); await shot('links');
-      assert.equal(await page.locator('#main img').count(), 0, 'text only');
+      await see(page, HOSTILE); await see(page, 'Ended'); await see(page, 'Cancelled (1)'); await shot('links');
+      assert.equal(await page.locator('#main img, #main script').count(), 0, 'text only');
+      const box = await page.locator('.row', { hasText: LONG }).boundingBox();
+      assert.ok(box.x >= 0 && box.x + box.width <= 390, 'a 60-character word wraps inside the phone width');
+      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll');
+      j.run('cancel', '5'.repeat(64), 'beat-em', 1, 'pending');
+      s.registry.failAt = 0; // the pending cancel cannot land, so it stays "not confirmed"
+      await page.reload(); await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await see(page, 'Cancel not confirmed yet'); await shot('links-not-confirmed');
+      s.registry.failAt = null;
+      await page.locator('.row', { hasText: LONG }).getByRole('button', { name: 'Cancel' }).click();
+      await see(page, `Cancel ${LONG}?`); await shot('cancel-long');
+      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll');
+      await page.getByRole('button', { name: 'Keep it' }).click();
       await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
-      await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
       await page.getByRole('button', { name: 'Cancel link' }).click();
       await see(page, `Cancel the link for ${HOSTILE}`); await shot('confirm');
       await page.getByRole('button', { name: 'Not now' }).click();
@@ -201,10 +297,19 @@ test('WebKit, light and dark: every screen that needs no passkey ceremony', { sk
       await see(page, 'Only you see the name'); await shot('new-link');
       await page.locator('#main').getByText('Close', { exact: true }).click();
       await page.getByText('‹ Apps').click();
+      await page.locator('.nm', { hasText: 'hello' }).click();
+      await see(page, 'No links yet.'); await shot('links-empty');
+      await page.getByText('‹ Apps').click();
+      j.run('pause', null, null, 1, 'applied');
+      s.registry.db.exec('UPDATE state SET paused_all = 1, pause_seq = 99');
+      await page.reload(); await see(page, 'Everything is paused'); await shot('home-paused');
+      await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await see(page, 'Paused ·'); await shot('links-paused');
+      await page.getByText('‹ Apps').click();
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await see(page, 'Passkeys: 1'); await shot('menu');
-      await page.getByText('Pause everything').click();
-      await see(page, 'Nothing is deleted'); await shot('pause');
+      await page.getByText('Un-pause everything').click();
+      await see(page, 'works again'); await shot('unpause');
       await page.getByText('‹ Apps').click();
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await page.getByText('Lost your phone?').click();
