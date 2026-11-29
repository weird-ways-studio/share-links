// Card C4e: the dashboard's browser code -- the approved mockup v2 screens (decision 5713a8d9) over the dashboard's
// JSON routes. It runs in Ben's browser, not in the Worker: src/dash-page.mjs serves this function's own source text
// as /app.js (Function.prototype.toString), so the code stays real, tested JavaScript in a flat .mjs file (the deploy
// job checks out nothing else). Text only: every value is set as text (append of a string), never as HTML. A view
// counter drops any reply that arrives after Ben has moved on, and leaving the page clears it, so a shown-once link
// never comes back. The close-for-restore screen waits for card C4d; register an app is card C5b's. Card C5a adds the
// per-link stats, display names and the release line, and lets el() set only the attributes in ATTRS (attrOk), so no
// database value can reach an attribute.
export const ATTRS = { id: '^[a-z]+$', for: '^[a-z]+$', maxlength: '^[0-9]+$', autocomplete: '^off$', role: '^button$', type: '^button$', href: '^#$' };
export function attrOk(attrs, k, v) { return Object.hasOwn(attrs, k) && typeof v === 'string' && new RegExp(attrs[k]).test(v); }
export function client(attrs, attrOk) {
  'use strict';
  const main = () => document.getElementById('main');
  let view = 0, data = { apps: [], links: [], passkeys: { count: 0 } };
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'on') e.addEventListener('click', v); else if (k === 'cls') e.className = v;
      else if (attrOk(attrs, k, v)) e.setAttribute(k, v); else throw new Error(`attribute refused: ${k}`);
    }
    e.append(...kids.filter((k) => k !== null && k !== undefined));
    return e;
  }
  const btn = (cls, text, on) => el('button', { cls: `btn ${cls}`, on, type: 'button' }, text);
  const lnk = (text, on) => el('a', { cls: 'link', on, href: '#' }, text);
  const top = (left, right) => el('div', { cls: 'top' }, left || el('span'), right || el('span'));
  const center = (ico, big, sub) => el('div', { cls: 'center' }, el('div', { cls: 'ico' }, ico), el('p', { cls: 'big' }, big),
    el('p', { cls: 'sub' }, sub));
  const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  function show(...nodes) { view++; menu(false); main().replaceChildren(...nodes); window.scrollTo(0, 0); return view; }
  async function api(path, body) {
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => ({ ok: false, why: r.status === 403 ? 'signin' : 'unavailable' })); // 403 text: Access ended
      return { status: r.status, ...j };
    } catch { return { status: 0, ok: false, why: 'offline' }; }
  }
  const failText = (why) => ({ offline: 'No connection. Try again.', signin: 'Your sign-in has ended. Reload the page to sign in again.' })[why]
    || 'That did not work. Try again.';
  const fail = (why) => el('p', { cls: 'err' }, failText(why));
  function say(why, text) { main().querySelector('.err')?.remove(); main().append(el('p', { cls: 'err' }, text || failText(why))); }
  const u2b = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const b2u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function load(app) { const r = await api('/api/overview', app ? { app } : {}); if (r.ok) data = r; return r; }

  async function home() {
    const v = show(el('h1', {}, 'Apps'));
    const r = await load();
    if (v !== view) return;
    const out = [top(null, lnk('Menu', () => menu(true))), el('h1', {}, 'Apps')];
    if (!r.ok) out.push(fail(r.why));
    else if (r.passkeys.count === 0) out.push(el('div', { cls: 'banner' }, 'No passkey yet. Every change needs one.', btn('full', 'Add your passkey', () => enroll('add'))));
    if (r.ok && !r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
    else if (r.ok && r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
    out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
    const again = { missing: 'Not in the link list (restored?) -- register again', not_confirmed: 'Registration not confirmed -- register again' };
    for (const a of r.apps || []) out.push(a.invalid ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, 'Invalid app name')))
      : a.gone ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, a.name || a.app), el('small', {}, again[a.gone]))) // C5b
        : el('div', { cls: 'app' },
          el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.name || a.app), el('small', {}, a.note ? again[a.note] : a.active === null ? 'Link count unavailable'
            : a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
          btn('pill', 'New link', () => newLink(a.app))));
    main().replaceChildren(...out);
  }

  // One link's line (design outcome 1): its state, then what the gate counted. Stats that could not be read say so.
  const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;
  function line(l, paused) {
    if (l.state === 'missing') return 'Link missing (restored?)';
    const s = l.stats, end = `ends ${day(l.expires_at)}`;
    const opened = !s ? 'stats unavailable' : s.opens ? `opened ${n(s.opens, 'time')} on ${n(s.days, 'day')}` : 'never opened';
    const prev = s && s.previews ? ` · ${n(s.previews, 'preview')}` : '';
    if (l.state === 'ended') return `Ended ${day(l.expires_at)} · ${opened}${prev}`;
    if (l.state === 'cancelled') return `Cancelled${l.cancelled_at ? ` ${day(l.cancelled_at)}` : ''} · ${opened}${prev}`;
    if (l.state === 'not_confirmed') return `Cancel not confirmed yet · ${opened}${prev}`;
    const now = !s ? `Stats unavailable · ${end}` : s.opens ? `Opened ${n(s.opens, 'time')} on ${n(s.days, 'day')} · last ${ago(s.last_seen)}${prev}`
      : `Not opened yet · ${end}${prev}`;
    return paused ? `Paused · ${now}` : now;
  }
  const ago = (ms) => { const m = Math.max(1, Math.round((Date.now() - ms) / 6e4));
    return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
  const row = (l, paused, act) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label),
    el('small', {}, line(l, paused), l.stats && l.stats.incomplete ? el('span', { cls: 'tag' }, 'may be incomplete') : null)), act);

  async function links(app) {
    const v = show(el('h1', {}, app));
    const r = await load(app);
    if (v !== view) return;
    const a = (r.apps || []).find((x) => x.app === app);
    const out = [top(lnk('‹ Apps', home), lnk('New link', () => newLink(app))), el('h1', {}, (a && a.name) || app)];
    if (!r.ok) return main().replaceChildren(...out, fail(r.why));
    out.push(el('p', { cls: 'sub' }, 'Friends always get the newest release.'));
    const live = r.links.filter((l) => l.state !== 'cancelled'), gone = r.links.filter((l) => l.state === 'cancelled');
    if (!r.links.length) out.push(el('p', { cls: 'sub' }, 'No links yet.'), btn('full', 'New link', () => newLink(app)));
    const paused = r.paused && r.pause_confirmed;
    for (const l of live) {
      out.push(row(l, paused && l.state === 'active', ['active', 'missing', 'unknown'].includes(l.state)
        ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
    }
    if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`), ...gone.map((l) => row(l, false, null))));
    out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', () => mean(() => links(app)))));
    main().replaceChildren(...out);
  }

  function newLink(app) {
    let days = 14;
    const who = el('input', { id: 'who', maxlength: '60', autocomplete: 'off' });
    const note = el('p', { cls: 'note' });
    const ends = () => { note.textContent = `Ends ${day((Math.floor(Date.now() / 864e5) + days) * 864e5)}. Only you see the name.`; };
    const chips = el('div', { cls: 'chips' }, ...[3, 14, 30].map((d) => el('span', { cls: d === days ? 'chip on' : 'chip', role: 'button',
      on: (e) => { days = d; for (const c of chips.children) c.classList.toggle('on', c === e.currentTarget); ends(); } }, `${d} days`)));
    ends();
    show(top(lnk('Close', () => links(app))), el('h1', {}, 'New link'), el('p', { cls: 'sub' }, app),
      el('label', { for: 'who' }, 'Who is it for?'), who, el('label', {}, 'How long?'), chips, note,
      btn('full', 'Make link', () => (who.value.trim() ? sign('mint', { app, label: who.value.trim(), days }, (r) => once(r, app, who.value.trim(), days),
        () => newLink(app)) : say(null, 'Type who it is for.'))));
  }

  function words(action) {
    const [kind, ...f] = JSON.parse(action);
    if (kind === 'mint') return `Make a ${f[0]} link for ${f[1]}, ${f[2]} days`;
    if (kind === 'cancel') return `Cancel the link for ${(data.links.find((l) => l.id === f[0]) || {}).label || 'this person'}`;
    if (kind === 'register') return (data.apps || []).some((a) => a.app === f[0] && !a.gone) ? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}`;
    if (kind === 'pause') return 'Pause every link';
    if (kind === 'unpause') return 'Un-pause every link';
    return action; // a kind this page does not know: show exactly what is being signed
  }

  // Card C5b: register an app (mockup v2 sheet). The server checks both fields before any challenge.
  function register() {
    const short = el('input', { id: 'short', maxlength: '40', autocomplete: 'off' }), name = el('input', { id: 'name', maxlength: '40', autocomplete: 'off' });
    const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Registered', 'It is in your list. Make a link from Apps.')
      : r.ok ? center('…', 'Not confirmed yet', 'Saved; it retries each time you open Apps.')
        : r.status === 403 ? center('!', 'Nothing changed', failText(r.why)) : center('?', 'Not sure it was saved', 'Open Apps to check.'),
    btn('full quiet', 'Back to apps', home));
    show(top(lnk('‹ Apps', home)), el('h1', {}, 'Register an app'), el('p', { cls: 'sub' }, 'Adds a finished static app to your list.'),
      el('label', { for: 'short' }, 'Short name'), short, el('label', { for: 'name' }, 'Name'), name,
      el('p', { cls: 'note' }, 'Short name: the app\'s published name, lowercase letters, digits and dashes. Name: what you see here.'),
      btn('full', 'Register', () => sign('register', { app: short.value.trim(), name: name.value.trim() }, after, register)));
  }

  // Ask the server for a challenge over this exact action, show the action in plain words, then sign it.
  async function sign(kind, fields, done, back) {
    const v0 = view;
    const c = await api('/api/challenge', { kind, fields });
    if (v0 !== view) return; // Ben moved on while it loaded
    if (!c.ok) return say(c.why);
    const v = show(center('👤', 'Confirm with Face ID', words(c.action)),
      btn('full', 'Use Face ID', async () => {
        let cred;
        try {
          cred = await navigator.credentials.get({ publicKey: { ...c.options, challenge: u2b(c.options.challenge),
            allowCredentials: c.options.allowCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
        } catch { return say(null, 'Face ID was cancelled. Try again.'); }
        const p = cred.response;
        const r = await api('/api/act', { kind, fields, challengeId: c.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
          clientExtensionResults: {}, response: { authenticatorData: b2u(p.authenticatorData), clientDataJSON: b2u(p.clientDataJSON),
            signature: b2u(p.signature), userHandle: p.userHandle ? b2u(p.userHandle) : undefined } } });
        if (v === view) done(r);
      }),
      btn('full quiet', 'Not now', back));
  }

  function once(r, app, label, days) {
    // Only a definite refusal (403) or a refused registry insert means no link exists; anything else may have made one.
    const none = r.status === 403 || (r.status === 200 && r.why === 'not_made');
    if (!r.ok) return show(center('!', 'No link shown', none ? 'No link was made. Try again.'
      : 'Not confirmed. If you did not see a link, cancel it and make a new one.'), btn('full quiet', 'Back to links', () => links(app)));
    const copy = btn('full', 'Copy link', async () => { await navigator.clipboard.writeText(r.link); copy.textContent = 'Copied'; });
    show(center('✓', 'Link ready', `${app} for ${label} · ${days} days`), el('div', { cls: 'code' }, r.link), copy,
      el('p', { cls: 'note' }, 'Shown once. Copy it now or cancel it and make a new one.'), el('div', { cls: 'foot' }, lnk('Done', () => links(app))));
  }

  function cancel(app, l) {
    const after = (r) => show(r.ok && r.confirmed ? center('✓', 'Cancelled', 'Stops working within about a minute.')
      : r.ok ? center('…', 'Not confirmed yet', 'Saved; the switch-off has not landed. This page retries each time you open it.')
        : r.status === 403 ? center('!', 'Not cancelled', failText(r.why)) : center('?', 'Not sure it was saved', 'Open the list to check.'),
    btn('full quiet', 'Back to links', () => links(app)));
    show(top(lnk('‹ Back', () => links(app))), el('h1', {}, `Cancel ${l.label}?`),
      el('p', { cls: 'sub' }, 'It stops working within about a minute. This can\'t be undone; make a new link to let them back in.'),
      btn('full dark', 'Cancel link', () => sign('cancel', { link: l.id }, after, () => cancel(app, l))), btn('full quiet', 'Keep it', () => links(app)));
  }

  function pause() {
    const on = !data.paused;
    const after = (r) => show(r.ok && r.confirmed ? center('❙❙', on ? 'Paused' : 'Un-paused', on ? 'Links stop within about a minute.' : 'Links work again within about a minute.')
      : r.ok ? center('…', 'Not confirmed yet', 'Saved; it has not reached the gate yet. This page retries each time you open it.')
        : r.status === 403 ? center('!', 'Nothing changed', failText(r.why)) : center('?', 'Not sure it was saved', 'Open Apps to check.'),
    btn('full quiet', 'Done', home));
    show(top(lnk('‹ Apps', home)), el('h1', {}, on ? 'Pause everything' : 'Un-pause everything'),
      el('p', { cls: 'sub' }, on ? 'Every link stops within about a minute. Nothing is deleted. Un-pause with Face ID.' : 'Every link that has not ended works again.'),
      btn('full dark', on ? 'Pause everything' : 'Un-pause', () => sign(on ? 'pause' : 'unpause', {}, after, pause)));
  }

  function enroll(mode) {
    const lost = mode === 'recover';
    const head = [top(lnk('‹ Apps', home)), el('h1', {}, lost ? 'Lost phone' : 'Add your passkey')];
    const bar = (n) => el('div', { cls: 'steps' }, ...[1, 2, 3].map((i) => el('i', { cls: i <= n ? 'd' : '' })));
    const step1 = () => show(...head, bar(1), el('p', { cls: 'sub' }, lost
      ? 'Replaces all your passkeys. Links already sent keep working. If someone may have the phone, sign it out of your password manager first. To stop every link at once without a passkey, use the stop steps in your go-live sheet.'
      : 'Every change needs Face ID, so a stolen sign-in alone can\'t change anything.'),
    btn('full', lost ? 'Start recovery' : 'Get a code', async () => { const v0 = view; const r = await api('/api/enroll/start', { mode }); if (v0 === view) r.ok ? step2(r) : say(r.why); }));
    const step2 = (req) => {
      const copy = btn('full quiet', 'Copy code', async () => { await navigator.clipboard.writeText(req.code); copy.textContent = 'Copied'; });
      show(...head, bar(2), el('p', { cls: 'sub' }, 'One-time code, 30 minutes, one use.'), el('div', { cls: 'code' }, req.code), copy,
        el('p', { cls: 'note' }, 'In Cloudflare, set the secret ENROLL_CODE to this code. Paste it only there, never into a chat.'),
        btn('full', 'I saved it', async () => {
          const v0 = view;
          const c = await api('/api/enroll/challenge', { requestId: req.id });
          if (v0 === view) c.ok ? step3(req, c) : say(c.why, 'The code is not set yet, or does not match. Check the secret, then tap I saved it again.');
        }));
    };
    const step3 = (req, c) => show(...head, bar(3), el('p', { cls: 'sub' }, lost ? 'On your new phone, create a new passkey.' : 'Create the passkey on this phone.'),
      btn('full', 'Use Face ID', async () => {
        let cred;
        const o = c.options;
        try {
          cred = await navigator.credentials.create({ publicKey: { ...o, challenge: u2b(o.challenge), user: { ...o.user, id: u2b(o.user.id) },
            excludeCredentials: o.excludeCredentials.map((k) => ({ ...k, id: u2b(k.id) })) } });
        } catch { return say(null, 'Face ID was cancelled. Try again.'); }
        const v0 = view;
        const r = await api('/api/enroll/complete', { requestId: req.id, response: { id: cred.id, rawId: b2u(cred.rawId), type: cred.type,
          clientExtensionResults: {}, response: { clientDataJSON: b2u(cred.response.clientDataJSON), attestationObject: b2u(cred.response.attestationObject),
            transports: cred.response.getTransports ? cred.response.getTransports() : [] } } });
        if (v0 !== view) return;
        show(r.ok ? center('✓', lost ? 'Done' : 'Passkey added', lost ? 'Your old passkeys are refused from now on.' : 'You can now make links.') : center('!', 'Not added', 'Start again.'),
          r.ok ? el('p', { cls: 'note' }, 'Now delete the ENROLL_CODE secret in Cloudflare; it is used up.') : null, btn('full quiet', 'Go to my apps', home));
      }));
    step1();
  }

  function mean(back = home) {
    const d = [['Opened', 'Someone arrived from outside the app. Repeat visits count.'], ['Days active', 'Days with at least one open, counted in UTC.'],
      ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['Last seen', 'The time of the latest open, not of any file the app loads.'],
      ['May be incomplete', 'A count failed that day, so the real number could be higher. If even that failure could not be written down, nothing here can show it.']];
    show(top(lnk('‹ Back', back)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
  }

  function menu(open) {
    const m = document.getElementById('menu');
    if (!open) { m.hidden = true; return; }
    const pk = data.passkeys || { count: 0 };
    const item = (cls, text, on) => el('div', { cls, on: () => { menu(false); on(); } }, text, el('i', {}, '›'));
    m.replaceChildren(el('div', { cls: 'mi' }, el('span', { cls: 'mt' }, 'Menu'), lnk('Close', () => menu(false))),
      item('more lost', 'Lost your phone?', () => enroll('recover')), item('more', data.paused ? 'Un-pause everything' : 'Pause everything', pause),
      item('more', 'Register an app', register),
      item('more', 'Passkey setup', () => enroll('add')), item('more', 'What do these mean?', mean),
      el('p', { cls: 'note' }, `Passkeys: ${pk.count}${pk.last ? `, last changed ${day(pk.last)}` : ''}`));
    m.hidden = false;
  }

  document.addEventListener('click', (e) => { if (e.target.closest('a[href="#"]')) e.preventDefault(); });
  window.addEventListener('pagehide', () => { view++; main().replaceChildren(); }); // a shown link never survives leaving
  window.addEventListener('pageshow', (e) => { if (e.persisted) home(); });
  document.addEventListener('DOMContentLoaded', home);
}
