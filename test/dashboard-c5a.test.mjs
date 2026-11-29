// Card C5a: the dashboard views -- per-link stats, the missing-link state, stats that never pretend, display names,
// no release storage, no script from data (design share-links refine/c5 docs/reviews/C5-refine-design.md v4,
// outcomes 1, 2, 3, 5, 6, 7a, 8a). The real overview over three D1-faithful fakes (LABELS, REGISTRY, STATS), and the
// production router for the M10 and no-release-storage rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { overview, statsOf, goodCount, APP, CHUNK } from '../src/dash-views.mjs';
import { attrOk, ATTRS } from '../src/dash-client.mjs';
import { createDashboard } from '../src/dashboard.mjs';
import { PAGE_JS } from '../src/dash-page.mjs';
import { FakeD1 } from './fake-d1.mjs';

const root = new URL('../', import.meta.url);
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 20, 12, 0, 0); // 2026-11-20 12:00 UTC
const D = (iso) => Date.parse(`${iso}T00:00:00Z`);
const hash = (n) => n.toString(16).padStart(64, '0');

function setup() {
  const labels = new FakeD1(new URL('schema/labels.sql', root));
  const registry = new FakeD1(new URL('schema/registry.sql', root));
  const stats = new FakeD1(new URL('schema/stats.sql', root));
  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
  const env = { LABELS: labels, REGISTRY: registry, STATS: stats };
  let n = 0;
  // A shown label; `link` false leaves it out of the registry (as after a restore). Returns the registry row id.
  const link = ({ app = 'beat-em', label = `L${n + 1}`, created = D('2026-11-10') + 3_600_000, expires = D('2026-12-01'), registered = true } = {}) => {
    n++;
    labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'shown', 'c', ?)")
      .run(n, hash(n), app, label, expires, created);
    if (registered) registry.db.prepare('INSERT INTO links (id, token_hash, app, expires_at) VALUES (?, ?, ?, ?)').run(100 + n, hash(n), app, expires);
    return { id: n, linkId: 100 + n, hash: hash(n) };
  };
  const count = (linkId, day, opens, previews = 0, last = opens ? D(day) + 3_600_000 : null) =>
    stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, ?, ?)').run(linkId, day, opens, previews, last);
  const gap = (day) => stats.db.prepare('INSERT INTO gaps (day) VALUES (?)').run(day);
  const cancel = (h, state, at = D('2026-11-15') + 1000) => labels.db.prepare(
    "INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES ('cancel', ?, 'beat-em', 1, ?, 'c', ?)").run(h, state, at);
  const view = (app = 'beat-em', now = NOW) => overview(env, app, now);
  const row = async (id, app) => (await view(app)).links.find((l) => l.id === id);
  return { env, labels, registry, stats, link, count, gap, cancel, view, row };
}

test('stats per link: opens, UTC days active, previews, last seen; a preview-only day stays "not opened"', async () => {
  const t = setup();
  const a = t.link(), b = t.link(), c = t.link();
  t.count(a.linkId, '2026-11-12', 3, 1, D('2026-11-12') + 5000);
  t.count(a.linkId, '2026-11-14', 2, 0, D('2026-11-14') + 9000);
  t.count(a.linkId, '2026-11-15', 0, 2); // previews only: last_seen NULL, a valid row
  t.count(b.linkId, '2026-11-13', 0, 4);
  const o = await t.view();
  const s = (id) => o.links.find((l) => l.id === id).stats;
  assert.deepEqual(s(a.id), { opens: 5, days: 2, previews: 3, last_seen: D('2026-11-14') + 9000, incomplete: false });
  assert.deepEqual(s(b.id), { opens: 0, days: 0, previews: 4, last_seen: null, incomplete: false });
  assert.deepEqual(s(c.id), { opens: 0, days: 0, previews: 0, last_seen: null, incomplete: false });
  assert.ok(o.links.every((l) => l.state === 'active'));
});

test('a count dated before the label was made is an older link\'s (same row id after a restore) and is ignored', async () => {
  const t = setup();
  t.link({ created: D('2026-11-01') }); // an older link widens the read window, so the per-label filter must act
  const a = t.link({ created: D('2026-11-10') + 23 * 3_600_000 + 59 * 60_000 }); // made at 23:59 UTC
  t.count(a.linkId, '2026-11-09', 7);
  t.count(a.linkId, '2026-11-10', 1);
  assert.equal((await t.row(a.id)).stats.opens, 1);
});

test('"may be incomplete": a gap inside the window marks it; before it, on the expiry day or after a cancel does not', async () => {
  const t = setup();
  const inside = t.link(), before = t.link(), expiry = t.link({ expires: D('2026-11-14') }), cancelled = t.link();
  t.cancel(cancelled.hash, 'applied', D('2026-11-12') + 1000);
  const o0 = await t.view();
  assert.ok(o0.links.every((l) => !l.stats.incomplete));
  t.gap('2026-11-09'); // before every link was made
  t.gap('2026-11-14'); // the expiry link's end midnight: no active time that day; after the cancel; inside for the others
  const o = await t.view();
  const inc = (x) => o.links.find((l) => l.id === x.id).stats.incomplete;
  assert.equal(inc(inside), true);
  assert.equal(inc(before), true, 'the same 14 Nov gap is inside this link\'s window too');
  assert.equal(inc(expiry), false);
  assert.equal(inc(cancelled), false);
  t.gap('2026-11-13');
  assert.equal((await t.row(expiry.id)).stats.incomplete, true, 'its last active day');
  assert.equal((await t.row(cancelled.id)).state, 'cancelled');
  assert.equal((await t.row(cancelled.id)).cancelled_at, D('2026-11-12') + 1000);
});

test('a shown label with no registry link is "missing": never active, never "not opened"; Home does not count it', async () => {
  const t = setup();
  const ok = t.link(), gone = t.link({ registered: false });
  t.count(ok.linkId, '2026-11-12', 2);
  const o = await t.view();
  const g = o.links.find((l) => l.id === gone.id);
  assert.equal(g.state, 'missing');
  assert.equal(g.stats, null);
  assert.deepEqual(o.apps.find((x) => x.app === 'beat-em'), { app: 'beat-em', name: null, active: 1 });
});

test('cancelled, cancel pending and ended win over missing', async () => {
  const t = setup();
  const c = t.link({ registered: false }), p = t.link({ registered: false }), e = t.link({ registered: false, expires: D('2026-11-15') });
  t.cancel(c.hash, 'applied'); t.cancel(p.hash, 'pending');
  t.registry.failAt = 0; // the pending cancel cannot land, so it stays pending
  const o = await t.view();
  t.registry.failAt = null;
  assert.deepEqual(o.links.map((l) => [l.id, l.state]).sort(), [[c.id, 'cancelled'], [p.id, 'not_confirmed'], [e.id, 'ended']]);
});

test('more than 100 links for one app: every read is chunked under D1\'s bound-value limit; two apps never cross', async () => {
  const t = setup();
  const many = Array.from({ length: 120 }, () => t.link());
  const other = t.link({ app: 'hello' });
  for (const x of many) t.count(x.linkId, '2026-11-12', 1);
  t.count(other.linkId, '2026-11-12', 9);
  const o = await t.view();
  assert.equal(o.links.length, 120);
  assert.ok(o.links.every((l) => l.app === 'beat-em' && l.stats.opens === 1));
  assert.equal(o.apps.find((x) => x.app === 'beat-em').active, 120);
  assert.equal(o.apps.find((x) => x.app === 'hello').active, 1);
  assert.ok(CHUNK <= 99);
  assert.equal((await t.view('hello')).links[0].stats.opens, 9);
});

test('stats never pretend: no STATS binding, a failed counts read or a failed gaps read -> unavailable, links still listed', async () => {
  for (const fault of ['unbound', 'counts', 'gaps']) {
    const t = setup();
    const a = t.link(); t.count(a.linkId, '2026-11-12', 2);
    if (fault === 'unbound') delete t.env.STATS;
    else t.stats.failRead = (sql) => sql.includes(fault === 'counts' ? 'FROM counts' : 'FROM gaps');
    const l = await t.row(a.id);
    assert.equal(l.state, 'active', fault);
    assert.equal(l.stats, null, fault);
  }
});

test('a failed registry id read: no row is called active or missing, Home counts are unknown, no stats', async () => {
  const t = setup();
  const a = t.link(); t.link({ registered: false }); t.count(a.linkId, '2026-11-12', 2);
  t.registry.failRead = (sql) => sql.includes('FROM links');
  const o = await t.view();
  assert.ok(o.links.every((l) => l.state === 'unknown' && l.stats === null));
  assert.ok(o.apps.every((x) => x.active === null));
});

test('each raw counts row is checked before it is added up; one bad row makes only that link unavailable', async () => {
  const bad = [
    ['real-valued count', { opens: 1e309 }], ['text count (INTEGER affinity keeps non-numeric text)', { opens: 'three' }], ['opens with no last seen', { opens: 2, last: null }],
    ['last seen 5 min ahead', { opens: 1, last: NOW + 300_000 }], ['negative count offset by a good day', { opens: -1, day: '2026-11-13' }], ['bad day (sorts inside the window)', { day: '2026-11-1x' }], ['tomorrow', { day: '2026-11-21' }],
  ];
  for (const [what, v] of bad) {
    const t = setup();
    const a = t.link(), b = t.link();
    t.count(b.linkId, '2026-11-12', 1);
    t.count(a.linkId, '2026-11-11', 3); // a good day too, so only the per-row check can catch a bad one
    t.stats.db.exec('PRAGMA ignore_check_constraints = ON');
    t.stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, 0, ?)')
      .run(a.linkId, v.day ?? '2026-11-12', v.opens ?? 1, 'last' in v ? v.last : NOW - 1000);
    const o = await t.view();
    assert.equal(o.links.find((l) => l.id === a.id).stats, null, what);
    assert.equal(o.links.find((l) => l.id === b.id).stats.opens, 1, `${what}: the other link is unaffected`);
  }
  assert.ok(goodCount({ day: '2026-11-20', opens: 1, previews: 0, last_seen: NOW + 30_000 }, NOW), 'within the 60 s skew');
  const t = setup(); const a = t.link();
  t.stats.db.exec('PRAGMA ignore_check_constraints = ON');
  t.stats.db.prepare("INSERT INTO gaps (day) VALUES ('soon')").run();
  assert.equal((await t.row(a.id)).stats, null, 'a malformed gap row: every row unavailable');
  assert.equal(statsOf({ created_at: NOW, expires_at: NOW + DAY }, [{ day: '2026-11-20', opens: Number.MAX_SAFE_INTEGER, previews: 0, last_seen: NOW },
    { day: '2026-11-20', opens: 5, previews: 0, last_seen: NOW }], [], NOW), null, 'a total past a safe integer');
});

test('app names: an invalid registry name is returned as invalid; display names come only from applied, valid rows', async () => {
  const t = setup();
  t.registry.db.exec("INSERT INTO apps (app) VALUES ('<img src=x onerror=alert(1)>'), ('kit')");
  const put = t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, ?, 'c', 1)");
  // C5b: a fresh pending name is applied on load, so a void one stands in for 'not applied'.
  put.run('beat-em', 'Beat-em <b>2</b>', 'applied'); put.run('hello', 'Hello', 'void'); put.run('kit', 'Kit x', 'applied');
  put.run('<img src=x>', 'Bad', 'applied');
  const o = await t.view();
  assert.deepEqual(o.apps, [{ app: null, invalid: true }, { app: 'beat-em', name: 'Beat-em <b>2</b>', active: 0 },
    { app: 'hello', name: null, active: 0, note: 'not_confirmed' }, { app: 'kit', name: null, active: 0 }]);
  assert.deepEqual((await t.view('<img src=x onerror=alert(1)>')).links, [], 'an invalid app asked for lists nothing');
});

test('the dashboard\'s app rule is the gate\'s, character for character (the gate is not touched)', () => {
  const gate = readFileSync(new URL('src/gate-auth.mjs', root), 'utf8').match(/const APP = (\/.*\/);/)[1];
  const links = readFileSync(new URL('src/dash-links.mjs', root), 'utf8').match(/const APP = (\/.*\/);/)[1];
  assert.equal(String(APP), gate);
  assert.equal(links, gate);
});

test('el() sets only allow-listed attributes with allowed values', () => {
  for (const [k, v] of [['id', 'who'], ['for', 'who'], ['maxlength', '60'], ['autocomplete', 'off'], ['role', 'button'], ['type', 'button'], ['href', '#']]) {
    assert.ok(attrOk(ATTRS, k, v), `${k}=${v}`);
  }
  for (const [k, v] of [['src', 'x'], ['style', 'x'], ['onclick', 'alert(1)'], ['href', 'javascript:alert(1)'], ['href', '#x'],
    ['id', 'a b'], ['type', 'submit'], ['maxlength', 9], ['__proto__', '#'], ['constructor', '#']]) {
    assert.ok(!attrOk(ATTRS, k, v), `${k}=${v}`);
  }
  assert.ok(PAGE_JS.includes(`(${JSON.stringify(ATTRS)}, function attrOk(`), 'the served script passes both into the client');
});

test('no script from data and no stats writes: static bans on the client and on every STATS statement', async () => {
  const client = readFileSync(new URL('src/dash-client.mjs', root), 'utf8');
  for (const word of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function']) {
    assert.ok(!client.includes(word), word);
  }
  const t = setup(); const a = t.link(); t.count(a.linkId, '2026-11-12', 1);
  await t.view();
  assert.ok(t.stats.seen.length >= 2 && t.stats.seen.every((sql) => /^\s*SELECT\b/i.test(sql)), t.stats.seen.join('\n'));
  for (const f of ['dashboard.mjs', 'dash-views.mjs', 'dash-links.mjs', 'dash-passkeys.mjs', 'dash-enroll.mjs', 'dash-access.mjs']) { // statically
    const src = readFileSync(new URL(`src/${f}`, root), 'utf8');
    const lines = src.split('\n'); // every line naming STATS, and the next three (a statement's SQL), carries no write verb
    lines.forEach((l, i) => { if (l.includes('STATS')) assert.ok(!/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP)\b/i.test(lines.slice(i, i + 4).join(' ')), `${f}:${i + 1}`); });
  }
});

test('no release storage: the import graph holds no gate or serving module, nothing names RELEASES, and a throwing binding is never touched', async () => {
  const seen = new Set();
  const walk = (f) => {
    if (seen.has(f)) return; seen.add(f);
    const src = readFileSync(new URL(`src/${f}`, root), 'utf8');
    assert.ok(!/\bimport\s*\(/.test(src), `${f}: no dynamic import`);
    for (const m of src.matchAll(/from ['"]\.\/([\w.-]+\.mjs)['"]/g)) walk(m[1]);
  };
  walk('dashboard.mjs');
  for (const f of ['serve.mjs', 'gate.mjs', 'gate-auth.mjs', 'stats.mjs']) assert.ok(!seen.has(f), f);
  for (const f of seen) assert.ok(!readFileSync(new URL(`src/${f}`, root), 'utf8').includes('RELEASES'), f);
  const t = setup(); t.link();
  t.env.RELEASES = new Proxy({}, { get() { throw new Error('release storage touched'); }, has() { throw new Error('release storage touched'); } });
  await t.view();
  const r = await router(t.env);
  assert.equal((await r.get('/')).status, 200);
  assert.equal((await r.post('/api/overview', { app: 'beat-em' })).status, 200);
  for (const [p, b] of [['/api/challenge', { kind: 'mint', fields: { app: 'beat-em', label: 'x', days: 14 } }], ['/api/act', { kind: 'pause', fields: {} }],
    ['/api/enroll/start', { mode: 'add' }], ['/api/enroll/challenge', { requestId: 'x' }], ['/api/enroll/complete', { requestId: 'x' }], ['/api/nope', {}]]) {
    assert.ok([200, 400, 403, 404, 503].includes((await r.post(p, b)).status), p); // a touched proxy would throw instead
  }
});

// The production router with a signed Access token, collecting every response and console call.
async function router(env) {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
  const BEN = ['ben', 'example.test'].join('@');
  Object.assign(env, { ACCESS_TEAM_DOMAIN: 'team.example.test', ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: 'https://dash.example.test' });
  const jwt = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
    .setIssuer('https://team.example.test').setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('1h').sign(privateKey);
  const app = createDashboard({ keys, now: () => NOW });
  const headers = { 'cf-access-jwt-assertion': jwt, origin: env.DASHBOARD_ORIGIN, 'content-type': 'application/json' };
  const go = async (method, path, body) => {
    const r = await app(new Request(env.DASHBOARD_ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: r.status, headers: [...r.headers], text: await r.text() };
  };
  return { get: (p) => go('GET', p), post: (p, b) => go('POST', p, b) };
}

test('M10 for display names: only in LABELS and Ben\'s overview response; never in the registry, stats, a header or a log', async () => {
  const t = setup();
  const NAME = 'Secret Name 7';
  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', ?, 'applied', 'c', 1)").run(NAME);
  const a = t.link(); t.count(a.linkId, '2026-11-12', 1);
  const logs = [];
  const saved = ['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, console[k]]);
  for (const [k] of saved) console[k] = (...x) => logs.push(x.join(' '));
  let r;
  try { r = await router(t.env); var home = await r.post('/api/overview', {}); var app = await r.post('/api/overview', { app: 'beat-em' }); }
  finally { for (const [k, f] of saved) console[k] = f; }
  assert.ok(home.text.includes(NAME) && app.text.includes(NAME));
  for (const x of [home, app]) assert.ok(x.headers.every(([, v]) => !v.includes(NAME)));
  const dump = (d) => JSON.stringify(d.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map(({ name }) => d.db.prepare(`SELECT * FROM ${name}`).all()));
  assert.ok(!dump(t.registry).includes(NAME) && !dump(t.stats).includes(NAME));
  assert.deepEqual(logs, []);
});

test('build r1 fixes: names that cannot be read fall back to short names; a pending cancel does not close the window; a gate clock just past midnight is tolerated', async () => {
  const t = setup();
  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', 'Beat-em', 'applied', 'c', 1)").run();
  t.labels.failRead = (sql) => sql.includes('FROM app_names');
  const o = await t.view();
  assert.equal(o.apps.find((x) => x.app === 'beat-em').name, null);
  t.labels.failRead = null;
  const p = t.link();
  t.cancel(p.hash, 'pending', D('2026-11-12') + 1000);
  t.gap('2026-11-15');
  t.registry.failAt = 0; // the pending cancel cannot land
  const r = await t.row(p.id);
  t.registry.failAt = null;
  assert.equal(r.state, 'not_confirmed');
  assert.equal(r.stats.incomplete, true, 'the gate still serves while a cancel is pending');
  const midnight = D('2026-11-21') - 20_000; // 23:59:40 UTC; the gate's clock is 30 s ahead
  assert.ok(goodCount({ day: '2026-11-21', opens: 1, previews: 0, last_seen: midnight + 30_000 }, midnight));
  assert.ok(!goodCount({ day: '2026-11-22', opens: 1, previews: 0, last_seen: midnight }, midnight));
});
