Build review r1 (another model family) of card C4e part 1 (Brain 2ebca6c2), the share-links dashboard pages: the approved mockup v2 screens (decision 5713a8d9; text of the mockup below) over the C4a-C4c JSON routes (all reviewed to 0 fix-now). Part 1 deliberately excludes the close-for-restore screen and restore integration (they wait for parked card C4d) and the register-an-app screen and per-link stats (card C5's: no register route exists yet). Compare against the refinement (design v6 below: outcome 4's page part -- shown once through Back, Forward, reload, bfcache and a late reply; outcome 8 -- pages match the mockup, text-only rendering, WebKit 390x844 and Chromium virtual authenticator evidence separately; outcome 10 final integration is after C4d) and section 6's UI contract. Classify findings fix-now / later / drift / refinement gap with reasons. Builder deviations: (1) the browser script is a real function in src/dash-client.mjs whose own source text is served as /app.js via Function.prototype.toString (the deploy job checks out only flat src/*.mjs); (2) the one-time code is shown raw (32 hex) with a Copy code button, not dash-grouped as in the mockup, because the secret must equal the code exactly; (3) link rows show name, state and end date only (opens and last seen are C5's stats); (4) the lost-phone copy is the corrected provisional pick from the design 3.4; (5) size: about 239 code lines, past the 200 gate by the approved mockup's stylesheet copied verbatim (49 lines); (6) the Playwright test tolerates exactly one browser-logged 403 (the deliberate early 'I saved it') and WebKit's screenshot-injected style refusals only while a screenshot is taken. Builder claims: npm test 287/287 including both browser tests (Chromium full flows with a virtual passkey, light and dark; WebKit every non-ceremony screen, light and dark); the builder viewed all 66 screenshots. End with: does the evidence show C4e part 1's outcomes are met (yes/no), and "fix-now count: N".

==== DIFF build/c4c..build/c4e ====
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
new file mode 100644
index 0000000..a8b3c6b
--- /dev/null
+++ b/src/dash-client.mjs
@@ -0,0 +1,194 @@
+// Card C4e: the dashboard's browser code -- the approved mockup v2 screens (decision 5713a8d9) over the dashboard's
+// JSON routes. It runs in Ben's browser, not in the Worker: src/dash-page.mjs serves this function's own source text
+// as /app.js (Function.prototype.toString), so the code stays real, tested JavaScript in a flat .mjs file (the deploy
+// job checks out nothing else). Text only: every value is set as text (append of a string), never as HTML. A view
+// counter drops any reply that arrives after Ben has moved on, and leaving the page clears it, so a shown-once link
+// never comes back. The close-for-restore screen waits for card C4d; register an app is card C5's.
+export function client() {
+  'use strict';
+  const main = () => document.getElementById('main');
+  let view = 0, data = { apps: [], links: [], passkeys: { count: 0 } };
+  function el(tag, props, ...kids) {
+    const e = document.createElement(tag);
+    for (const [k, v] of Object.entries(props || {})) {
+      if (k === 'on') e.addEventListener('click', v); else if (k === 'cls') e.className = v; else e.setAttribute(k, v);
+    }
+    e.append(...kids.filter((k) => k !== null && k !== undefined));
+    return e;
+  }
+  const btn = (cls, text, on) => el('button', { cls: `btn ${cls}`, on, type: 'button' }, text);
+  const lnk = (text, on) => el('a', { cls: 'link', on, href: '#' }, text);
+  const top = (left, right) => el('div', { cls: 'top' }, left || el('span'), right || el('span'));
+  const center = (ico, big, sub) => el('div', { cls: 'center' }, el('div', { cls: 'ico' }, ico), el('p', { cls: 'big' }, big),
+    el('p', { cls: 'sub' }, sub));
+  const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
+  function show(...nodes) { view++; menu(false); main().replaceChildren(...nodes); window.scrollTo(0, 0); return view; }
+  async function api(path, body) {
+    try {
+      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
+      return { status: r.status, ...(await r.json().catch(() => ({ ok: false, why: 'unavailable' }))) };
+    } catch { return { status: 0, ok: false, why: 'offline' }; }
+  }
+  const fail = (why) => el('p', { cls: 'err' }, why === 'offline' ? 'No connection. Try again.' : 'That did not work. Try again.');
+  const u2b = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
+  const b2u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
+
+  async function load(app) { const r = await api('/api/overview', app ? { app } : {}); if (r.ok) data = r; return r; }
+
+  async function home() {
+    const v = show(el('h1', {}, 'Apps'));
+    const r = await load();
+    if (v !== view) return;
+    const out = [top(null, lnk('Menu', () => menu(true))), el('h1', {}, 'Apps')];
+    if (!r.ok) out.push(fail(r.why));
+    else if (r.passkeys.count === 0) out.push(el('div', { cls: 'banner' }, 'No passkey yet. Every change needs one.', btn('full', 'Add your passkey', () => enroll('add'))));
+    if (r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
+    out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
+    for (const a of r.apps || []) out.push(el('div', { cls: 'app' },
+      el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.app), el('small', {}, a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
+      btn('pill', 'New link', () => newLink(a.app))));
+    main().replaceChildren(...out);
+  }
+
+  async function links(app) {
+    const v = show(el('h1', {}, app));
+    const r = await load(app);
+    if (v !== view) return;
+    const out = [top(lnk('‹ Apps', home), lnk('New link', () => newLink(app))), el('h1', {}, app)];
+    if (!r.ok) return main().replaceChildren(...out, fail(r.why));
+    const live = r.links.filter((l) => l.state !== 'cancelled'), gone = r.links.filter((l) => l.state === 'cancelled');
+    if (!r.links.length) out.push(el('p', { cls: 'sub' }, 'No links yet.'), btn('full', 'New link', () => newLink(app)));
+    for (const l of live) {
+      const note = { active: `Ends ${day(l.expires_at)}`, ended: `Ended ${day(l.expires_at)}`, not_confirmed: 'Cancel not confirmed yet' }[l.state];
+      out.push(el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, r.paused && l.state === 'active' ? `Paused · ${note}` : note)),
+        l.state === 'active' ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
+    }
+    if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`),
+      ...gone.map((l) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, 'Cancelled'))))));
+    out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', mean)));
+    main().replaceChildren(...out);
+  }
+
+  function newLink(app) {
+    let days = 14;
+    const who = el('input', { id: 'who', maxlength: '60', autocomplete: 'off' });
+    const note = el('p', { cls: 'note' });
+    const ends = () => { note.textContent = `Ends ${day((Math.floor(Date.now() / 864e5) + days) * 864e5)}. Only you see the name.`; };
+    const chips = el('div', { cls: 'chips' }, ...[3, 14, 30].map((d) => el('span', { cls: d === days ? 'chip on' : 'chip', role: 'button',
+      on: (e) => { days = d; for (const c of chips.children) c.classList.toggle('on', c === e.currentTarget); ends(); } }, `${d} days`)));
+    ends();
+    show(top(lnk('Close', () => links(app))), el('h1', {}, 'New link'), el('p', { cls: 'sub' }, app),
+      el('label', { for: 'who' }, 'Who is it for?'), who, el('label', {}, 'How long?'), chips, note,
+      btn('full', 'Make link', () => who.value.trim() && sign('mint', { app, label: who.value, days }, (r) => once(r, app, who.value, days), () => newLink(app))));
+  }
+
+  function words(action) {
+    const [kind, ...f] = JSON.parse(action);
+    if (kind === 'mint') return `Make a ${f[0]} link for ${f[1]}, ${f[2]} days`;
+    if (kind === 'cancel') return `Cancel the link for ${(data.links.find((l) => l.id === f[0]) || {}).label || 'this person'}`;
+    return kind === 'pause' ? 'Pause every link' : 'Un-pause every link';
+  }
+
+  // Ask the server for a challenge over this exact action, show the action in plain words, then sign it.
+  async function sign(kind, fields, done, back) {
+    const c = await api('/api/challenge', { kind, fields });
+    if (!c.ok) return main().append(fail(c.why));
+    const v = show(center('👤', 'Confirm with Face ID', words(c.action)),
+      btn('full', 'Use Face ID', async () => {
+        let cred;
+        try {
+          cred = await navigator.credentials.get({ publicKey: { ...c.options, challenge: u2b(c.options.challenge),
+            allowCredentials: c.options.allowCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
+        } catch { return main().append(fail('cancelled')); }
+        const p = cred.response;
+        const r = await api('/api/act', { kind, fields, challengeId: c.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
+          clientExtensionResults: {}, response: { authenticatorData: b2u(p.authenticatorData), clientDataJSON: b2u(p.clientDataJSON),
+            signature: b2u(p.signature), userHandle: p.userHandle ? b2u(p.userHandle) : undefined } } });
+        if (v === view) done(r);
+      }),
+      btn('full quiet', 'Not now', back));
+  }
+
+  function once(r, app, label, days) {
+    if (!r.ok) return show(center('!', 'No link shown', r.why === 'not_confirmed' ? 'Not confirmed. If you did not see a link, cancel it and make a new one.'
+      : 'No link was made. Try again.'), btn('full quiet', 'Back to links', () => links(app)));
+    const copy = btn('full', 'Copy link', async () => { await navigator.clipboard.writeText(r.link); copy.textContent = 'Copied'; });
+    show(center('✓', 'Link ready', `${app} for ${label} · ${days} days`), el('div', { cls: 'code' }, r.link), copy,
+      el('p', { cls: 'note' }, 'Shown once. Copy it now or cancel it and make a new one.'), el('div', { cls: 'foot' }, lnk('Done', () => links(app))));
+  }
+
+  function cancel(app, l) {
+    const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Cancelled', 'Stops working within about a minute.')
+      : r.ok ? center('…', 'Not confirmed yet', 'Saved; the switch-off has not landed. This page retries each time you open it.') : fail(r.why),
+    btn('full quiet', 'Back to links', () => links(app)));
+    show(top(lnk('‹ Back', () => links(app))), el('h1', {}, `Cancel ${l.label}?`),
+      el('p', { cls: 'sub' }, 'It stops working within about a minute. This can\'t be undone; make a new link to let them back in.'),
+      btn('full dark', 'Cancel link', () => sign('cancel', { link: l.id }, after, () => cancel(app, l))), btn('full quiet', 'Keep it', () => links(app)));
+  }
+
+  function pause() {
+    const on = !data.paused;
+    const after = (r) => show(center('❙❙', r.ok && r.confirmed ? (on ? 'Paused' : 'Un-paused') : 'Not confirmed yet',
+      on ? 'Links stop within about a minute.' : 'Links work again within about a minute.'), btn('full quiet', 'Done', home));
+    show(top(lnk('‹ Apps', home)), el('h1', {}, on ? 'Pause everything' : 'Un-pause everything'),
+      el('p', { cls: 'sub' }, on ? 'Every link stops within about a minute. Nothing is deleted. Un-pause with Face ID.' : 'Every link that has not ended works again.'),
+      btn('full dark', on ? 'Pause everything' : 'Un-pause', () => sign(on ? 'pause' : 'unpause', {}, after, pause)));
+  }
+
+  function enroll(mode) {
+    const lost = mode === 'recover';
+    const head = [top(lnk('‹ Apps', home)), el('h1', {}, lost ? 'Lost phone' : 'Add your passkey')];
+    const bar = (n) => el('div', { cls: 'steps' }, ...[1, 2, 3].map((i) => el('i', { cls: i <= n ? 'd' : '' })));
+    const step1 = () => show(...head, bar(1), el('p', { cls: 'sub' }, lost
+      ? 'Replaces all your passkeys. Links already sent keep working. If someone may have the phone, sign it out of your password manager first. To stop every link at once without a passkey, use the stop steps in your go-live sheet.'
+      : 'Every change needs Face ID, so a stolen sign-in alone can\'t change anything.'),
+    btn('full', lost ? 'Start recovery' : 'Get a code', async () => { const r = await api('/api/enroll/start', { mode }); r.ok ? step2(r) : main().append(fail(r.why)); }));
+    const step2 = (req) => {
+      const copy = btn('full quiet', 'Copy code', async () => { await navigator.clipboard.writeText(req.code); copy.textContent = 'Copied'; });
+      show(...head, bar(2), el('p', { cls: 'sub' }, 'One-time code, 30 minutes, one use.'), el('div', { cls: 'code' }, req.code), copy,
+        el('p', { cls: 'note' }, 'In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.'),
+        btn('full', 'I saved it', async () => {
+          const c = await api('/api/enroll/challenge', { requestId: req.id });
+          c.ok ? step3(req, c) : main().append(el('p', { cls: 'err' }, 'The code is not set yet, or does not match. Check the secret, then tap I saved it again.'));
+        }));
+    };
+    const step3 = (req, c) => show(...head, bar(3), el('p', { cls: 'sub' }, lost ? 'On your new phone, create a new passkey.' : 'Create the passkey on this phone.'),
+      btn('full', 'Use Face ID', async () => {
+        let cred;
+        const o = c.options;
+        try {
+          cred = await navigator.credentials.create({ publicKey: { ...o, challenge: u2b(o.challenge), user: { ...o.user, id: u2b(o.user.id) },
+            excludeCredentials: o.excludeCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
+        } catch { return main().append(fail('cancelled')); }
+        const r = await api('/api/enroll/complete', { requestId: req.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
+          clientExtensionResults: {}, response: { clientDataJSON: b2u(cred.response.clientDataJSON), attestationObject: b2u(cred.response.attestationObject),
+            transports: cred.response.getTransports ? cred.response.getTransports() : [] } } });
+        show(r.ok ? center('✓', lost ? 'Done' : 'Passkey added', lost ? 'Your old passkeys are refused from now on.' : 'You can now make links.') : center('!', 'Not added', 'Start again.'),
+          el('p', { cls: 'note' }, 'Now delete the ENROLL_CODE secret in Cloudflare; it is used up.'), btn('full quiet', 'Go to my apps', home));
+      }));
+    step1();
+  }
+
+  function mean() {
+    const d = [['Opened', 'Someone arrived from outside the app. Repeat visits count.'], ['Days active', 'Days with at least one open, counted in UTC.'],
+      ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['May be incomplete', 'A count failed that day, so the real number could be higher.']];
+    show(top(lnk('‹ Apps', home)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
+  }
+
+  function menu(open) {
+    const m = document.getElementById('menu');
+    if (!open) { m.hidden = true; return; }
+    const pk = data.passkeys || { count: 0 };
+    const item = (cls, text, on) => el('div', { cls, on: () => { menu(false); on(); } }, text, el('i', {}, '›'));
+    m.replaceChildren(el('div', { cls: 'mi' }, el('span', { cls: 'mt' }, 'Menu'), lnk('Close', () => menu(false))),
+      item('more lost', 'Lost your phone?', () => enroll('recover')), item('more', data.paused ? 'Un-pause everything' : 'Pause everything', pause),
+      item('more', 'Passkey setup', () => enroll('add')), item('more', 'What do these mean?', mean),
+      el('p', { cls: 'note' }, `Passkeys: ${pk.count}${pk.last ? `, last changed ${day(pk.last)}` : ''}`));
+    m.hidden = false;
+  }
+
+  document.addEventListener('click', (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
+  window.addEventListener('pagehide', () => { view++; main().replaceChildren(); }); // a shown link never survives leaving
+  window.addEventListener('pageshow', (e) => { if (e.persisted) home(); });
+  document.addEventListener('DOMContentLoaded', home);
+}
diff --git a/src/dash-links.mjs b/src/dash-links.mjs
index e6abd62..315c855 100644
--- a/src/dash-links.mjs
+++ b/src/dash-links.mjs
@@ -5,7 +5,7 @@
 //   only if 'shown' won. A 'minting' row older than 10 minutes is voided and its link cancelled on the next load.
 // - cancel and pause: journal entry first ('pending'), then the registry, then 'applied'; every load re-applies
 //   pending entries. Cancels are tombstoned; pauses carry their sequence so a stale one changes nothing.
-// Renew is not offered (decision 5713a8d9: when a link runs out, Ben makes a new one).
+// Renew is not offered (decisions 5713a8d9 and 737e70f6: when a link runs out, Ben makes a new one).
 // Design: docs/reviews/C4-refine-design.md 3.1.
 import { mintToken, hashToken } from './token.mjs';
 
@@ -114,7 +114,8 @@ export async function overview(env, app, now) {
     AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results
     .map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at,
       state: l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended' : 'active' }));
-  return { ok: true, paused: pause?.value === 1, pause_confirmed: !pause || pause.state === 'applied',
+  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
+  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
     apps: apps.map((a) => ({ app: a, active: rows.filter((l) => l.app === a && l.state === 'active').length })),
     links: typeof app === 'string' ? rows.filter((l) => l.app === app) : [] };
 }
diff --git a/src/dash-page.mjs b/src/dash-page.mjs
new file mode 100644
index 0000000..045929f
--- /dev/null
+++ b/src/dash-page.mjs
@@ -0,0 +1,64 @@
+// Card C4e: the dashboard's page, stylesheet and browser script, served by src/dashboard.mjs behind Access. The
+// stylesheet is the approved mockup v2's (decision 5713a8d9), less its mockup-only screen switcher. CSP allows only
+// this origin's script and style, so nothing here uses inline script or style attributes.
+import { client } from './dash-client.mjs';
+
+export const PAGE_HTML = `<!doctype html>
+<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
+<meta name="robots" content="noindex"><title>Share links</title><link rel="stylesheet" href="/app.css">
+<script src="/app.js" defer></script></head>
+<body><div class="phone"><div id="menu" hidden></div><main id="main"></main></div></body></html>
+`;
+
+export const PAGE_JS = `(${client.toString()})();\n`;
+
+export const PAGE_CSS = `:root{--bg:#fff;--soft:#f5f4f1;--ink:#17181a;--mute:#6c7076;--line:#ecebe7;--acc:#0f6e66;--on:#fff;--dark:#17181a}
+@media(prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}}
+:root[data-theme="dark"]{--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}
+*{box-sizing:border-box}
+body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.4 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif}
+.phone{max-width:390px;margin:0 auto;min-height:100vh;padding:0 22px 48px}
+section{display:none}section.on{display:block}
+.top{display:flex;justify-content:space-between;align-items:center;min-height:48px;margin-top:4px}
+.top a,.link{color:var(--acc);font-weight:600;cursor:pointer;text-decoration:none;font-size:16px;padding:10px 0;min-height:44px;display:inline-flex;align-items:center}
+h1{font-size:30px;line-height:1.1;margin:10px 0 6px;letter-spacing:-.02em;font-weight:700}
+.sub{color:var(--mute);font-size:15px;margin:0 0 14px}
+.app{display:flex;align-items:center;gap:12px;min-height:76px;border-top:1px solid var(--line)}
+.app:first-of-type{border-top:0}
+.app .nm{flex:1;cursor:pointer}.app b{display:block;font-size:19px}
+.app small,.row small{color:var(--mute);font-size:14px}
+.btn{border:0;border-radius:14px;background:var(--acc);color:var(--on);font-weight:600;font-size:17px;font-family:inherit;min-height:52px;padding:0 18px;cursor:pointer}
+.btn.full{width:100%;margin-top:16px}
+.btn.pill{min-height:44px;border-radius:22px;font-size:15px;padding:0 16px}
+.btn.quiet{background:var(--soft);color:var(--ink)}
+.btn.dark{background:var(--dark);color:var(--bg)}
+.row{display:flex;align-items:center;gap:10px;min-height:68px;border-top:1px solid var(--line);padding:8px 0}
+.row .tx{flex:1;min-width:0}.row b{display:block;font-weight:600}
+.x{background:none;border:0;color:var(--mute);font-size:15px;font-family:inherit;min-height:44px;padding:0 4px;cursor:pointer}
+.tag{font-size:11px;color:var(--mute);border:1px solid var(--line);border-radius:6px;padding:1px 6px;margin-left:6px;white-space:nowrap;vertical-align:1px}
+.more{display:flex;justify-content:space-between;align-items:center;min-height:60px;border-top:1px solid var(--line);cursor:pointer;font-size:17px}
+.more:first-of-type{border-top:0}.more i{color:var(--mute);font-style:normal}
+label{display:block;font-size:14px;color:var(--mute);margin:20px 0 8px}
+input{width:100%;font-size:17px;font-family:inherit;min-height:52px;padding:0 14px;border:1px solid var(--line);border-radius:14px;background:var(--soft);color:var(--ink)}
+.chips{display:flex;gap:8px;flex-wrap:wrap}
+.chip{min-height:48px;padding:0 18px;border-radius:24px;background:var(--soft);display:inline-flex;align-items:center;cursor:pointer;font-size:16px}
+.chip.on{background:var(--acc);color:var(--on);font-weight:600}
+.note{font-size:14px;color:var(--mute);margin:14px 0 0}
+.code{font:600 16px/1.5 ui-monospace,Menlo,monospace;background:var(--soft);border-radius:14px;padding:16px;word-break:break-all;margin:16px 0 0}
+.center{text-align:center;padding-top:56px}
+.ico{width:76px;height:76px;border-radius:24px;background:var(--soft);display:grid;place-items:center;margin:0 auto 18px;font-size:34px}
+.big{font-size:22px;font-weight:700;margin:0 0 8px}
+details{border-top:1px solid var(--line);margin-top:8px}
+summary{min-height:52px;display:flex;align-items:center;color:var(--mute);font-size:15px;cursor:pointer}
+dt{font-weight:600;margin-top:14px}dd{margin:2px 0 0;color:var(--mute);font-size:15px}
+.steps{display:flex;gap:6px;margin:6px 0 4px}.steps i{flex:1;height:4px;border-radius:2px;background:var(--line)}.steps i.d{background:var(--acc)}
+.st{display:none}.st.on{display:block}
+.foot{text-align:center;margin-top:24px}
+#menu{position:fixed;top:0;left:50%;transform:translateX(-50%);width:100%;max-width:390px;z-index:9;background:var(--bg);padding:8px 22px 18px;border-radius:0 0 22px 22px;box-shadow:0 12px 40px rgba(0,0,0,.18);border-bottom:1px solid var(--line)}
+#menu[hidden]{display:none}.mi{display:flex;justify-content:space-between;align-items:center;min-height:48px}.mt{font-size:13px;color:var(--mute)}
+.more.lost{color:var(--acc);font-weight:700;font-size:18px;border-top:0}
+.banner{background:var(--soft);border-radius:14px;padding:14px 16px;margin:8px 0 14px;font-size:15px}
+.banner .btn{margin-top:10px}
+.err{color:var(--mute);font-size:15px;margin:14px 0 0}
+.flush{margin-top:0}.mt{font-size:13px;color:var(--mute)}
+`;
diff --git a/src/dashboard.mjs b/src/dashboard.mjs
index 0e18888..e382443 100644
--- a/src/dashboard.mjs
+++ b/src/dashboard.mjs
@@ -5,11 +5,12 @@
 //   ACCESS_TEAM_DOMAIN  ACCESS_AUD  OWNER_EMAIL  DASHBOARD_ORIGIN (relying-party id and expected origin)
 //   ENROLL_CODE (secret, set only by Ben in the Cloudflare dashboard; card C4b)
 //   GATE_ORIGIN (the gate's https origin, used only to write a new link out in full; card C4c)
-// Owner actions: C4c's link actions (make, cancel, pause, un-pause). C4b adds enrollment. Pages are C4e.
+// Owner actions: C4c's link actions (make, cancel, pause, un-pause). C4b adds enrollment. C4e serves the pages.
 import { accessOf } from './dash-access.mjs';
 import { createActionChallenge, authorizeAction } from './dash-passkeys.mjs';
 import { startEnrollment, registrationChallenge, completeEnrollment } from './dash-enroll.mjs';
 import { LINK_ACTIONS, overview } from './dash-links.mjs';
+import { PAGE_HTML, PAGE_JS, PAGE_CSS } from './dash-page.mjs';
 
 export const ACTIONS = LINK_ACTIONS;
 const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; " +
@@ -35,6 +36,10 @@ export function createDashboard({ actions = ACTIONS, keys, now = () => Date.now(
     const who = await accessOf(request, env, keys);
     if (!who.ok) return text(403, 'Sign in to use this page.');
     const { pathname } = new URL(request.url);
+    if (request.method === 'GET') { // the pages (card C4e), behind the same Access check
+      const page = { '/': [PAGE_HTML, 'text/html'], '/app.js': [PAGE_JS, 'text/javascript'], '/app.css': [PAGE_CSS, 'text/css'] }[pathname];
+      return page ? new Response(page[0], { headers: { ...HEADERS, 'content-type': `${page[1]}; charset=utf-8` } }) : text(404, 'Not found.');
+    }
     if (request.method !== 'POST') return text(404, 'Not found.');
     if (request.headers.get('origin') !== rp.origin) return text(403, 'Refused.');
     let body;
diff --git a/test/dashboard-c4a.test.mjs b/test/dashboard-c4a.test.mjs
index d98a312..aee576e 100644
--- a/test/dashboard-c4a.test.mjs
+++ b/test/dashboard-c4a.test.mjs
@@ -199,12 +199,14 @@ test('Stage C rows for owner actions: negatives refused, positive accepted (outc
   assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'hi' } })).status, 400, 'no passkey on file');
 });
 
-test('responses carry the dashboard headers; GET pages are not part of C4a', async () => {
+test('responses carry the dashboard headers; only the three page paths answer GET (card C4e)', async () => {
   const t = await setup();
   const r = await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } });
   assert.match(r.headers.get('content-security-policy'), /default-src 'none'; script-src 'self'/);
   assert.equal(r.headers.get('x-robots-tag'), 'noindex');
-  assert.equal((await t.call('/', null, { method: 'GET' })).status, 404);
+  assert.equal((await t.call('/nope', null, { method: 'GET' })).status, 404);
+  assert.equal((await t.call('/', null, { method: 'GET' })).status, 200);
+  assert.equal((await t.call('/', null, { method: 'GET', jwt: null })).status, 403, 'pages need Access too');
 });
 
 test('the gate bundle imports neither dashboard dependency (outcome 11)', () => {
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
new file mode 100644
index 0000000..852061c
--- /dev/null
+++ b/test/dashboard-pages.test.mjs
@@ -0,0 +1,225 @@
+// Card C4e: the dashboard pages in real browsers at phone size (390 x 844), light and dark. The production router
+// serves the real page over HTTPS on localhost (self-signed); a local proxy plays Cloudflare Access by adding a
+// signed Access token to every request. Chromium runs every flow with a virtual passkey (CDP WebAuthn); WebKit has no
+// virtual authenticator in Playwright, so it renders every screen that needs no passkey ceremony (its passkey flows
+// are unproven here; Ben's iPhone at go-live is the WebKit evidence). Any page error or console error fails.
+// Screenshots go to $C4E_SHOTS when set (for review). SKIP_BROWSER=1 skips (development only: UNPROVEN).
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import https from 'node:https';
+import { execFileSync } from 'node:child_process';
+import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
+import { tmpdir } from 'node:os';
+import { join } from 'node:path';
+import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
+import { createDashboard } from '../src/dashboard.mjs';
+import { FakeD1 } from './fake-d1.mjs';
+import { loadPlaywright } from './hostile/harness.mjs';
+
+const root = new URL('../', import.meta.url);
+const TEAM = 'team.example.test';
+const BEN = ['ben', 'example.test'].join('@');
+const HOSTILE = '<img src=x onerror=alert(1)>Sam';
+const SHOTS = process.env.C4E_SHOTS;
+
+async function server() {
+  const work = mkdtempSync(join(tmpdir(), 'c4e-'));
+  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
+    '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(work, 'k.pem'), '-out', join(work, 'c.pem')], { stdio: 'ignore' });
+  const { publicKey, privateKey } = await generateKeyPair('RS256');
+  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
+  const jwt = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
+    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('2h').sign(privateKey);
+  const labels = new FakeD1(new URL('schema/labels.sql', root));
+  const registry = new FakeD1(new URL('schema/registry.sql', root));
+  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
+  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
+    LABELS: labels, REGISTRY: registry };
+  const app = createDashboard({ keys });
+  const srv = https.createServer({ key: readFileSync(join(work, 'k.pem')), cert: readFileSync(join(work, 'c.pem')) }, async (req, res) => {
+    const chunks = []; for await (const c of req) chunks.push(c);
+    const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
+    headers.set('cf-access-jwt-assertion', jwt); // what Cloudflare Access adds in front of the Worker
+    const r = await app(new Request(env.DASHBOARD_ORIGIN + req.url, { method: req.method, headers,
+      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), env);
+    res.writeHead(r.status, Object.fromEntries(r.headers));
+    res.end(Buffer.from(await r.arrayBuffer()));
+  });
+  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
+  env.DASHBOARD_ORIGIN = `https://localhost:${srv.address().port}`;
+  return { srv, env, labels, registry };
+}
+
+async function open(pw, engine, scheme, s) {
+  const browser = await pw[engine].launch();
+  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, ignoreHTTPSErrors: true });
+  const page = await context.newPage();
+  const errors = [];
+  let shooting = false; // WebKit's screenshot injects a style element, which the page's CSP refuses: not a page error
+  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
+  page.on('console', (m) => {
+    if (m.type() !== 'error' || (shooting && /Refused to apply a stylesheet/.test(m.text()))) return;
+    errors.push(`console: ${m.text()}`);
+  });
+  let n = 0;
+  const shot = async (name) => {
+    shooting = true;
+    try { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${engine}-${scheme}-${String(++n).padStart(2, '0')}-${name}.png`), fullPage: true, caret: 'initial' }); } } finally { shooting = false; }
+  };
+  await page.goto(s.env.DASHBOARD_ORIGIN + '/');
+  return { browser, context, page, errors, shot };
+}
+
+const text = (page) => page.locator('#main').innerText();
+async function see(page, words) { await page.getByText(words, { exact: false }).first().waitFor({ timeout: 5000 }); }
+
+test('Chromium, light and dark: every flow with a virtual passkey', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
+  const pw = await loadPlaywright();
+  assert.ok(pw, 'Playwright not found');
+  for (const scheme of ['light', 'dark']) {
+    const s = await server();
+    const { browser, context, page, errors, shot } = await open(pw, 'chromium', scheme, s);
+    try {
+      const cdp = await context.newCDPSession(page);
+      await cdp.send('WebAuthn.enable');
+      await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
+        hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
+      await see(page, 'No passkey yet'); await shot('home-no-passkey');
+      await page.getByRole('button', { name: 'Add your passkey' }).click();
+      await see(page, 'Every change needs Face ID'); await shot('setup-1');
+      await page.getByRole('button', { name: 'Get a code' }).click();
+      await see(page, 'One-time code'); await shot('setup-2-code');
+      await page.getByRole('button', { name: 'I saved it' }).click();
+      await see(page, 'The code is not set yet');
+      s.env.ENROLL_CODE = (await page.locator('.code').innerText()).trim();
+      await page.getByRole('button', { name: 'I saved it' }).click();
+      await see(page, 'Create the passkey on this phone'); await shot('setup-3');
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Passkey added'); await shot('setup-done');
+      await page.getByRole('button', { name: 'Go to my apps' }).click();
+      await see(page, 'Tap an app'); await shot('home');
+      await page.locator('.app', { hasText: 'beat-em' }).getByRole('button', { name: 'New link' }).click();
+      await page.locator('#who').fill(HOSTILE);
+      await page.getByText('30 days').click();
+      await see(page, 'Only you see the name'); await shot('new-link');
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await see(page, 'Confirm with Face ID'); await see(page, `Make a beat-em link for ${HOSTILE}, 30 days`); await shot('confirm');
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Link ready'); await shot('shown-once');
+      const link = (await page.locator('.code').innerText()).trim();
+      assert.match(link, /^https:\/\/gate\.example\.test\/a\/beat-em\/\?s=[A-Za-z0-9_-]{22}$/);
+      assert.equal(await page.locator('#main img').count(), 0, 'the hostile label rendered as text, not HTML');
+      await page.reload();
+      await see(page, 'Tap an app');
+      assert.ok(!(await page.content()).includes(link), 'reload: the link is gone for good');
+      await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await see(page, HOSTILE); await shot('links');
+      await page.getByRole('button', { name: 'Cancel' }).click();
+      await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
+      await page.getByRole('button', { name: 'Cancel link' }).click();
+      await see(page, `Cancel the link for ${HOSTILE}`);
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Cancelled'); await shot('cancelled');
+      await page.getByRole('button', { name: 'Back to links' }).click();
+      await see(page, 'Cancelled (1)'); await shot('links-cancelled');
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await see(page, 'Passkeys: 1'); await shot('menu');
+      await page.getByText('Pause everything').click();
+      await see(page, 'Nothing is deleted'); await shot('pause');
+      await page.getByRole('button', { name: 'Pause everything' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Paused'); await shot('paused');
+      await page.getByRole('button', { name: 'Done' }).click();
+      await see(page, 'Everything is paused'); await shot('home-paused');
+      await page.getByRole('button', { name: 'Un-pause' }).click();
+      await page.getByRole('button', { name: 'Un-pause' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Un-paused');
+      assert.equal(s.registry.db.prepare('SELECT paused_all FROM state').get().paused_all, 0);
+      // A late reply is dropped: the make-link reply arrives after Ben tapped Not now.
+      await page.getByRole('button', { name: 'Done' }).click();
+      await page.locator('.app', { hasText: 'hello' }).getByRole('button', { name: 'New link' }).click();
+      await page.locator('#who').fill('Late');
+      await page.route('**/api/act', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
+      await page.getByRole('button', { name: 'Make link' }).click();
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await page.getByRole('button', { name: 'Not now' }).click();
+      await page.waitForTimeout(2500);
+      assert.ok(!(await text(page)).includes('Link ready') && !(await page.content()).includes('?s='), 'a late link is never shown');
+      await page.unroute('**/api/act');
+      // Lost phone: recovery replaces the passkey.
+      await page.locator('#main').getByText('Close', { exact: true }).click();
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Lost your phone?').click();
+      await see(page, 'sign it out of your password manager'); await shot('lost-1');
+      await page.getByRole('button', { name: 'Start recovery' }).click();
+      s.env.ENROLL_CODE = (await page.locator('.code').innerText()).trim();
+      await shot('lost-2-code');
+      await page.getByRole('button', { name: 'I saved it' }).click();
+      await see(page, 'On your new phone'); await shot('lost-3');
+      await page.getByRole('button', { name: 'Use Face ID' }).click();
+      await see(page, 'Your old passkeys are refused'); await shot('lost-done');
+      assert.equal(s.labels.db.prepare('SELECT cred_rev FROM meta').get().cred_rev, 1);
+      await page.getByRole('button', { name: 'Go to my apps' }).click();
+      await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await page.locator('#main').getByText('What do these mean?').click();
+      await see(page, 'counted in UTC'); await shot('definitions');
+      // The one expected refusal: "I saved it" tapped before the code was set (the browser logs the 403 itself).
+      assert.deepEqual(errors, ['console: Failed to load resource: the server responded with a status of 403 (Forbidden)']);
+    } finally { await browser.close(); s.srv.close(); }
+  }
+});
+
+test('WebKit, light and dark: every screen that needs no passkey ceremony', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
+  const pw = await loadPlaywright();
+  assert.ok(pw, 'Playwright not found');
+  for (const scheme of ['light', 'dark']) {
+    const s = await server();
+    s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
+    const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
+    for (const [i, label] of [[1, HOSTILE], [2, 'Maya']]) {
+      s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
+        .run(i, String(i).repeat(64), label, end);
+    }
+    const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
+    try {
+      await see(page, 'Tap an app'); await shot('home');
+      assert.ok((await text(page)).includes('2 active links'));
+      await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await see(page, HOSTILE); await shot('links');
+      assert.equal(await page.locator('#main img').count(), 0, 'text only');
+      await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
+      await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
+      await page.getByRole('button', { name: 'Cancel link' }).click();
+      await see(page, `Cancel the link for ${HOSTILE}`); await shot('confirm');
+      await page.getByRole('button', { name: 'Not now' }).click();
+      await page.getByRole('button', { name: 'Keep it' }).click();
+      await page.getByText('New link', { exact: true }).first().click();
+      await page.locator('#who').fill('Maya');
+      await see(page, 'Only you see the name'); await shot('new-link');
+      await page.locator('#main').getByText('Close', { exact: true }).click();
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await see(page, 'Passkeys: 1'); await shot('menu');
+      await page.getByText('Pause everything').click();
+      await see(page, 'Nothing is deleted'); await shot('pause');
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Lost your phone?').click();
+      await see(page, 'sign it out of your password manager'); await shot('lost-1');
+      await page.getByRole('button', { name: 'Start recovery' }).click();
+      await see(page, 'One-time code'); await shot('lost-2-code');
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('Passkey setup').click();
+      await see(page, 'Every change needs Face ID'); await shot('setup-1');
+      await page.getByText('‹ Apps').click();
+      await page.locator('#main').getByText('Menu', { exact: true }).click();
+      await page.getByText('What do these mean?').click();
+      await see(page, 'counted in UTC'); await shot('definitions');
+      assert.deepEqual(errors, []);
+    } finally { await browser.close(); s.srv.close(); }
+  }
+});

==== src/dashboard.mjs now ====
// Dashboard Worker entry (card C4; plan ac2d3da0 v5 2.4). Door 2: Cloudflare Access in front; this code checks the
// Access token itself on every request, the Origin on every write, and a fresh passkey assertion for every owner
// action. Bindings and variables (names only; values come from deploy-time configuration, never this repo):
//   LABELS (D1, schema/labels.sql)  REGISTRY (D1, schema/registry.sql; later parts)
//   ACCESS_TEAM_DOMAIN  ACCESS_AUD  OWNER_EMAIL  DASHBOARD_ORIGIN (relying-party id and expected origin)
//   ENROLL_CODE (secret, set only by Ben in the Cloudflare dashboard; card C4b)
//   GATE_ORIGIN (the gate's https origin, used only to write a new link out in full; card C4c)
// Owner actions: C4c's link actions (make, cancel, pause, un-pause). C4b adds enrollment. C4e serves the pages.
import { accessOf } from './dash-access.mjs';
import { createActionChallenge, authorizeAction } from './dash-passkeys.mjs';
import { startEnrollment, registrationChallenge, completeEnrollment } from './dash-enroll.mjs';
import { LINK_ACTIONS, overview } from './dash-links.mjs';
import { PAGE_HTML, PAGE_JS, PAGE_CSS } from './dash-page.mjs';

export const ACTIONS = LINK_ACTIONS;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; " +
  "form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  'content-security-policy': CSP, 'x-content-type-options': 'nosniff' };
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json' } });
const text = (status, body) =>
  new Response(body, { status, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } });

function relyingParty(env) {
  try {
    const u = new URL(env.DASHBOARD_ORIGIN);
    return u.protocol === 'https:' && u.origin === env.DASHBOARD_ORIGIN ? { id: u.hostname, origin: u.origin } : null;
  } catch { return null; }
}

export function createDashboard({ actions = ACTIONS, keys, now = () => Date.now() } = {}) {
  return async function fetch(request, env) {
    const rp = relyingParty(env);
    if (!rp || !env.LABELS) return text(503, 'This page is not available right now.');
    const who = await accessOf(request, env, keys);
    if (!who.ok) return text(403, 'Sign in to use this page.');
    const { pathname } = new URL(request.url);
    if (request.method === 'GET') { // the pages (card C4e), behind the same Access check
      const page = { '/': [PAGE_HTML, 'text/html'], '/app.js': [PAGE_JS, 'text/javascript'], '/app.css': [PAGE_CSS, 'text/css'] }[pathname];
      return page ? new Response(page[0], { headers: { ...HEADERS, 'content-type': `${page[1]}; charset=utf-8` } }) : text(404, 'Not found.');
    }
    if (request.method !== 'POST') return text(404, 'Not found.');
    if (request.headers.get('origin') !== rp.origin) return text(403, 'Refused.');
    let body;
    try { body = await request.json(); } catch { return json(400, { ok: false, why: 'bad_request' }); }
    if (typeof body !== 'object' || body === null) return json(400, { ok: false, why: 'bad_request' });
    const ctx = { session: who.session, rp, now: now(), kind: body.kind, fields: body.fields };
    const spec = typeof ctx.kind === 'string' && Object.hasOwn(actions, ctx.kind) ? actions[ctx.kind] : null;
    if (spec?.ready && !spec.ready(env) && (pathname === '/api/challenge' || pathname === '/api/act')) {
      return text(503, 'This page is not available right now.'); // e.g. making a link with no gate origin configured
    }
    if (pathname === '/api/challenge') {
      const r = await createActionChallenge(env.LABELS, actions, ctx);
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/act') {
      const r = await authorizeAction(env.LABELS, actions,
        { ...ctx, challengeId: body.challengeId, response: body.response });
      if (!r.ok) return json(403, r);
      const out = actions[ctx.kind].apply ? await actions[ctx.kind].apply(env, r, ctx.fields) : { ok: true };
      return json(200, out); // a refused second step is still an authorized action: 200 with ok false and why
    }
    if (pathname === '/api/overview') {
      if (!env.REGISTRY) return text(503, 'This page is not available right now.');
      return json(200, await overview(env, body.app, ctx.now));
    }
    if (pathname === '/api/enroll/start') {
      const r = await startEnrollment(env.LABELS, { ...ctx, mode: body.mode });
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/enroll/challenge') {
      const r = await registrationChallenge(env.LABELS, { ...ctx, requestId: body.requestId, enrollCode: env.ENROLL_CODE });
      return json(r.ok ? 200 : 403, r);
    }
    if (pathname === '/api/enroll/complete') {
      const r = await completeEnrollment(env.LABELS, { ...ctx, requestId: body.requestId, response: body.response });
      return json(r.ok ? 200 : 403, r);
    }
    return text(404, 'Not found.');
  };
}

let handler;
export default { fetch(request, env) { handler ??= createDashboard(); return handler(request, env); } };

==== MOCKUP v2 TEXT ====
Share links v2
Mockup, fake data
Menu
Close
Lost your phone?
›
Pause everything
›
Register an app
›
Close for restore
›
Passkey setup
›
What do these mean?
›
Menu
Apps
Tap an app to see its links.
Beat-em
3 active links
New link
hello
No links yet
New link
‹ Apps
New link
Beat-em
Friends always get the newest release, 0.3.26.
Maya
Not opened yet · ends 12 Dec
Cancel
Sam's cousins
Opened 23 times · last 2h ago
may be incomplete
Cancel
Playtest group B
Paused · opened 9 times
Cancelled (1)
Old demo
Cancelled 20 Nov · opened 4 times
What do these mean?
‹ Apps
hello
No links yet.
New link
Close
New link
Beat-em
Who is it for?
How long?
3 days
14 days
30 days
Ends 12 Dec. Only you see the name.
Make link
✓
Link ready
Beat-em for Maya · 14 days
https://share.example.test/a/beat-em/?s=Qk3x9v2LmT7pR0aYc8WdE1uGhJ4n
Copy link
Shown once. Copy it now or cancel it and make a new one.
Done
‹ Back
Cancel Sam's cousins?
It stops working within about a minute. This can't be undone; make a new link to let them back in.
Cancel link
Keep it
✓
Cancelled
Stops working within about a minute.
Back to links
👤
Confirm with Face ID
Use Face ID
Not now
‹ Apps
Pause everything
Every link stops within about a minute. Nothing is deleted. Un-pause with Face ID.
Pause everything
❙❙
Paused
Links stop within about a minute.
Done
‹ Apps
Register an app
Adds a finished static app to your list.
Short name
Name
Register
‹ Apps
Lost phone
Replaces all your passkeys. The lost phone stops working here. Links already sent keep working, so pause everything first if someone may have it.
Start recovery
One-time code, 30 minutes, one use.
c81e-7a45-39bd-f60a-1e22-b9d3
In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.
I saved it
On your new phone, create a new passkey.
Use Face ID
Add your passkey
Every change needs Face ID, so a stolen sign-in alone can't change anything.
Get a code
One-time code, 30 minutes, one use.
7f3a-91c2-d04e-5b68-aa17-3c9e
In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.
I saved it
Create the passkey on this phone.
Use Face ID
‹ Apps
Close for restore
Only for rolling back the link database. Every friend is refused while it is closed.
Close, restore, replay cancels, then reopen. Reopen stays locked until nothing is pending.
Close the gate
‹ Back
What these mean
Opened
Someone arrived from outside the app. Repeat visits count.
Days active
Days with at least one open, counted in UTC.
Previews
Chat apps fetch links to draw a preview. Counted apart, never as opens.
May be incomplete
A count failed that day, so the real number could be higher.

==== DESIGN v6 (sections 2 and 6) ====
## 2. Outcome and evidence

All evidence is class F (fixture tests on the c-box, `npm test`): C4 deploys nothing; C7 proves the same handlers
live. **Test harness (applies to every outcome):** tests drive the production router (`src/dashboard.mjs`'s
`fetch`) over the production D1 adapters running on `node:sqlite`; the real `@simplewebauthn/server` verification
runs against a software authenticator in the test (ES256 key, `none` attestation, real CBOR and signatures);
storage faults are injected under the adapter by a wrapper faithful to D1: a `batch` is one transaction (a failing
statement rolls the whole batch back; a conditional statement matching no row is not a failure and reports
`changes: 0`); the wrapper can (a) fail any statement, rolling back its batch, (b) commit a whole batch or single
statement and then lose the acknowledgement, and (c) hold a handler before any batch or single statement until
released, so independent handlers interleave between transactions, never inside one. `PRAGMA foreign_keys = ON`
matches D1's default enforcement. Every test collects every `console` call and every response (status,
headers, body) for the leak checks of outcome 9.

1. **Who is Ben.** Every dashboard request is refused unless it carries a Cloudflare Access token that verifies
   (RS256, the team's keys, issuer the team, audience the app, not expired) and names Ben's email. Identity never
   comes from `Host`, a query string or a cookie. Mutating requests also need `Origin` equal to `DASHBOARD_ORIGIN`.
   Evidence: no token, bad signature, wrong issuer, wrong audience, expired, another email, foreign `Origin`, good.
2. **Enrollment, adding a passkey and recovery (P1).** Plan 2.4's ceremony, with the commit contract of 3.1.
   Evidence: first enrollment with zero passkeys; adding a second passkey from Menu > Passkey setup; recovery with the
   old passkey unavailable, after which the old one is refused; refusal of: no `ENROLL_CODE`, a wrong code, another
   Access session (other subject or other issue time), an expired or used request, a mode other than the one the
   request was made for, a replayed registration response, **two valid registration responses for one request
   (exactly one success response and one passkey)**, **two concurrent recovery completions (exactly one wins; the loser stores
   nothing)**, a registration challenge offered as an action challenge and the reverse, a response without user
   verification, a fault at every statement of the completion batch (nothing partial survives), a valid recovery
   with zero and with several unused action challenges (both report success), and a lost acknowledgement after the
   whole batch commits (the read-back reports the true winner).
3. **Every owner action is signed over that exact action.** Mint, cancel, renew (only if Ben keeps it, section 9), pause all,
   un-pause, close for restore, reconcile and reopen each need a fresh challenge bound to the canonical action bytes,
   the Access session and the credential-set revision, consumed once in the same batch that makes the action's first
   durable write. Evidence: replay; two concurrent submissions of one assertion (exactly one succeeds); expired
   challenge; any one field of the action changed; another Access session; no user verification; an unknown
   passkey; **recovery interleaved with an action at each step (verification read, consume): an action whose passkey
   was removed before its consume commits is refused; one consumed before recovery committed stands; its
   authorization record (3.1 action table) says so.**
4. **A link is made with a private label and shown once (U1).** Only the token's SHA-256 is stored (via
   `src/token.mjs`); the token is in exactly one response, `no-store`. Permitted exposures of a token: the one dashboard mint response and the link shown on
   that page; on the friend's side, the link's own query string, the gate's single redirect and its `Set-Cookie`
   (C1a). Evidence: after a mint, no table of either database, no dashboard log line, URL, redirect, header or other
   dashboard response holds the token; the real gate (`createGate` over the same registry)
   authorizes it and refuses it after cancel; the shown-once page, after Back, Forward, reload and a `pageshow` from
   the back-forward cache, shows no token (the page holds it only in memory and clears it on `pagehide`), and a mint response that
   arrives after Ben has navigated away is dropped, never rendered.
5. **Cancel and pause are journal-first and correctly ordered.** Evidence: a fault between the journal and registry
   writes leaves the entry pending ("not confirmed yet" on the page) and the next load applies it; applying twice
   changes nothing; **an earlier un-pause stalled behind a later pause and then released leaves the registry paused**;
   **reconcile run concurrently with a new pause leaves the newest state**; Ben is told "cancelled" or "paused" only
   after both writes. If renew is kept: renew before expiry, after expiry with a held cookie and with
   the original link, refusal of a shorter expiry, two different extensions completing in reversed order (the later
   expiry wins), and a restore that loses an extension (the earlier expiry returns: fail closed).
6. **A registry restore cannot resurrect a link** (registry restored, labels database intact: the only restore C4
   covers). Evidence: the real gate code against a SQLite registry through the restore protocol of 3.1, with a crash
   and restart at every phase, two restore cycles in a row, a stale reconcile or reopen request from an earlier
   phase or flow, an earlier flow's re-close and then reopen statements delayed until a later flow is closed, before and after its restore (they open nothing), any action attempted while a flow is `reopening` (refused), a crash in `closing` before the close statement runs
   (the restart retries the close and reports neither reconciliation nor `open`), a
   cancel committed just before the reopen claim with its registry write stalled (forces another reconcile), a cancel
   attempted while the flow is `reopening` (refused, no journal entry), a cancel after `open` (ordinary), a delayed
   same-flow re-close after a successful reopen, with a restart and a lost acknowledgement (it changes nothing; the
   phase reads `open`), a restore to a
   point before an app existed (the cancel tombstone still lands), a gate deploy that succeeds with a failed
   dashboard deploy (the flow waits, the gate refuses), and a cancel, a pause and a mint arriving during maintenance: the gate refuses every request from
   close (after its 30 s cache) until reopen, and every link cancelled before or during the flow stays refused after.
7. **Stage C of M7 (fixtures half), route by route, each with its positive case** (so a handler refusing
   everything fails):

   | Route | Refused when | Accepted when |
   |---|---|---|
   | every owner action (outcome 3) | no Access; Access but no assertion; a stale, replayed or foreign assertion | Access + a fresh valid assertion over the stored action |
   | enrollment start | no Access | Access (no assertion: first enrollment and recovery need none) |
   | registration challenge | no Access; no or wrong `ENROLL_CODE`; another session; expired or used request | Access + the code set for this waiting request |
   | registration completion | no Access; anything outcome 2 refuses | Access + a valid registration response to the request's current challenge, winning the claim |

   The C7 live half reuses the rows.
8. **The pages match the v2 mockup** (section 6) and render text only. Evidence: the actual pages served by the
   router (not a copy) in Playwright WebKit at 390 x 844: every screen in section 6, no `pageerror` or console error
   (instruction.browser-first-ui-debug), a screenshot per screen for the review; separately, the passkey calls in
   Chromium with a virtual authenticator (WebKit in Playwright has none), each labelled with its browser; hostile
   labels and app names (`<img onerror>`, `</script>`, long text) appear as literal text.
9. **M10 for the dashboard.** Labels may appear only in authenticated dashboard page and JSON responses to Ben
   (the links list, the confirm sheet, the shown-once page), in `LABELS`, and in his POST bodies. A planted label
   never appears in a dashboard URL, query string, redirect, response header, log line (collected `console` output,
   error paths included), any registry or stats table, or any gate response. A planted token appears only in the
   exposures outcome 4 permits (the dashboard mint response and its page; the link's query string, the gate's
   redirect request and its `Set-Cookie`), never in a redirect `location`, another header, a log line or another
   response.
   This proves absence in what the tests can see; Cloudflare's own request logs are off by config (C7, M10).
10. **Final integration (owned by C4e, the last part):** outcomes 3, 4, 7 and 9 re-run over the completed router
    and pages, every final action route included; the earlier parts' rows are not enough on their own.
11. **The dashboard bundles under the pinned toolchain.** `wrangler deploy --dry-run` (the pinned 4.160.1) bundles
    `src/dashboard.mjs` with both packages; a test asserts the gate's import graph contains neither package.

Not proven here: anything live (C7); app versions in the catalog, per-link stats, register an app, the definitions
page (C5); the publisher (C6); iPhone persistence (C8).

## 6. UI contract (v2 mockup, approved by Ben 2026-11-28, item e5e94226)

Screens C4 builds, with the mockup's wording unless changed here:
1. **Apps** (home): each app with its active-link count and "New link"; tap an app for its links. (The release
   version line, "Friends always get the newest release, x", is C5's: the dashboard has no releases binding today.)
2. **Links for an app**: compact rows, each with its name, state and end date and a Cancel button; a "Cancelled (n)"
   group. The opens, last seen and "may be incomplete" parts of each row are C5's.
3. **New link sheet**: who is it for (label), 3 / 14 / 30 days ("Ends <date>", the UTC midnight that many days
   after today), "Make link".
4. **Confirm sheet**: names the action in plain words from the server's canonical action, "Use Face ID", "Not now".
5. **Link ready, shown once**: the link, "Copy link", "Shown once. Copy it now or cancel it and make a new one.",
   "Done"; plus, after a lost response, "If you did not see a link, cancel it and make a new one."
6. **Cancel**: confirm text, "Cancel link" / "Keep it", then "Cancelled" or "Not confirmed yet" (the pending state).
7. **Menu** (top right): Lost your phone? (first), Pause everything, Register an app (C5), Close for restore,
   Passkey setup (the entry point for adding a passkey, and for first enrollment when none exists), What do these
   mean? (C5).
8. **Pause everything**: the mockup text, then "Paused"; when paused, a banner and "Un-pause" (Face ID).
9. **Lost phone** and **Add your passkey**: the mockup's code / "I saved it" / "Use Face ID" sheets, with the copy
   change of 3.4, and the reminder to delete the used secret.
10. **Close for restore**: one screen showing the current phase and only the next allowed button (Close the gate;
    waiting for generation N; Restore done; Reconcile with its result; Reopen, locked until clean).
Every page keeps "Passkeys: N, last changed <date>" in the Menu. The exact 1Password item is never in the repo; it
goes in Ben's go-live steps in chat (policy.no-secret-location-disclosure).

