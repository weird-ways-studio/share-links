import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createWorker, SECURITY_HEADERS, CSP } from '../src/gate.mjs';
import { INCOMPLETE_TEXT, VERSION, contentType } from '../src/serve.mjs';
import { DENY_TEXT, UNAVAILABLE_TEXT } from '../src/gate-auth.mjs';
import { sha256Hex } from '../src/token.mjs';
import { FakeRegistry } from './fake-registry.mjs';
import { EventualKV, publish } from './fake-kv.mjs';

const T0 = Date.UTC(2027, 0, 10, 12); // a fixed UTC instant
const DAY = 86_400_000;
const ORIGIN = 'https://gate.example';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IMESSAGE = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0';
const FILES = { 'index.html': '<!doctype html><script src="a.js"></script>', 'a.js': 'console.log(1)', 'img/x.png': 'PNG' };

export class FakeStats {
  constructor() { this.rows = []; this.gaps = []; this.failAdd = null; this.failGap = null; this.hold = null; }
  add(id, day, kind, t) {
    if (this.failAdd) throw this.failAdd;
    this.rows.push({ id, day, kind, t });
    return this.hold;
  }
  gap(day) { if (this.failGap) return Promise.reject(this.failGap); this.gaps.push(day); }
}

let clock, reg, kv, stats, token, pending;
const now = () => clock;
const ctx = { waitUntil: (p) => pending.push(p) };
const settle = async () => { await Promise.all(pending); pending = []; };
let worker = null;
const make = (openRule) => { worker = createWorker({ registry: reg, releases: kv, stats, generation: '7', openRule, now }); };

beforeEach(async () => {
  clock = T0;
  reg = new FakeRegistry({ generation: 7 });
  reg.addApp('hello');
  kv = new EventualKV(now);
  stats = new FakeStats();
  pending = [];
  token = await reg.addLink('hello', T0 + 30 * DAY, 5);
  await publish(kv, 'hello', '1', FILES);
  make('plan');
});

function get(path, { cookie = token, headers = {}, method = 'GET' } = {}) {
  const h = new Headers(headers);
  if (cookie) h.set('cookie', `s_hello=${cookie}`);
  return worker(new Request(ORIGIN + path, { method, headers: h }), ctx);
}
const doc = (path, site = 'none', extra = {}) =>
  get(path, { headers: { 'sec-fetch-dest': 'document', 'sec-fetch-site': site, 'user-agent': SAFARI, ...extra } });

function assertSecure(res, label) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(res.headers.get(k), v, `${label}: ${k}`);
  assert.equal(res.headers.get('service-worker-allowed'), null, label);
}
async function assertIncomplete(res, label = '') {
  assert.equal(res.status, 503, label);
  assert.equal(await res.text(), INCOMPLETE_TEXT, label);
  assert.equal(res.headers.get('retry-after'), '30', label);
  assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8', label);
  assertSecure(res, label);
}

test('the CSP is the plan 2.3.4 policy plus webrtc block; Permissions-Policy denies what the app contract does not need', () => {
  assert.equal(CSP, "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'");
  const pp = SECURITY_HEADERS['permissions-policy'];
  for (const f of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'display-capture']) assert.match(pp, new RegExp(`(^|, )${f}=\\(\\)`));
  assert.match(pp, /fullscreen=\(self\)/);
  assert.match(pp, /autoplay=\(self\)/);
});

test('the entry resolves the pointer and redirects to the immutable versioned path; files come only from there', async () => {
  const e = await doc('/a/hello/');
  assert.equal(e.status, 302);
  assert.equal(e.headers.get('location'), '/a/hello/v/1/');
  const page = await doc('/a/hello/v/1/');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await page.text(), FILES['index.html']);
  const js = await get('/a/hello/v/1/a.js');
  assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(await js.text(), FILES['a.js']);
  assert.equal(await (await get('/a/hello/v/1/img/x.png')).text(), 'PNG');
  assert.equal((await get('/a/hello/v/1/missing.js')).status, 404);
  assert.equal((await get('/a/hello/v/1/img/')).status, 404, 'a directory maps to its index.html, absent here');
});

test('content type comes from the gate\'s extension table, never from the release', async () => {
  await publish(kv, 'hello', '2', { 'index.html': 'x', 'payload.bin': 'x', 'trick.js.html': 'x', 'noext': 'x' },
    { previous: '1', seq: 2 });
  const m = JSON.parse(await kv.get('app/hello/v/2'));
  m.headers = { 'content-security-policy': "default-src *" }; m.files['payload.bin'].type = 'text/html';
  kv.put('app/hello/v/2', JSON.stringify(m)); // a manifest cannot carry headers or types
  const bin = await get('/a/hello/v/2/payload.bin');
  assert.equal(bin.headers.get('content-type'), 'application/octet-stream');
  assertSecure(bin, 'payload.bin');
  assert.equal((await get('/a/hello/v/2/trick.js.html')).headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal((await get('/a/hello/v/2/noext')).headers.get('content-type'), 'application/octet-stream');
  for (const p of ['x.constructor', 'x.toString', 'x.__proto__', 'x.hasOwnProperty']) {
    assert.equal(contentType(p), 'application/octet-stream', p);
  }
});

test('an unreadable current manifest falls back to previous at the entry; neither -> the incomplete page', async () => {
  await publish(kv, 'hello', '2', FILES, { previous: '1', seq: 2, delays: { manifest: 120_000 } });
  assert.equal((await doc('/a/hello/')).headers.get('location'), '/a/hello/v/1/');
  kv.put('app/hello/pointer', JSON.stringify({ current: '3', previous: '4', seq: 3 }));
  await assertIncomplete(await doc('/a/hello/'), 'neither manifest');
  kv.put('app/hello/pointer', JSON.stringify({ current: '3', previous: null, seq: 3 }));
  await assertIncomplete(await doc('/a/hello/'), 'no previous');
  for (const bad of ['{', '"1"', '{"current":"..","previous":null,"seq":1}', '{"current":"1","previous":null}',
    '{"current":"1","seq":1}', '{"current":1,"previous":null,"seq":1}', '{"current":"1","previous":1,"seq":1}',
    '{"current":null,"previous":"1","seq":1}', '[]',
    '{"current":"1","previous":"","seq":1}', '{"current":"1","previous":null,"seq":-1}']) {
    kv.put('app/hello/pointer', bad);
    await assertIncomplete(await doc('/a/hello/'), `pointer ${bad}`);
    await assertIncomplete(await get('/a/hello/v/1/a.js'), `asset with pointer ${bad}`);
  }
  const fresh = new EventualKV(now); kv.writes = fresh.writes; kv.misses = fresh.misses;
  await assertIncomplete(await doc('/a/hello/'), 'no pointer at all');
});

test('serving-time digest check: corrupt, short, missing blobs and bad manifests never serve bytes', async () => {
  const m = JSON.parse(await kv.get('app/hello/v/1'));
  const jsKey = `blob/${m.files['a.js'].sha256}`;
  kv.put(jsKey, new TextEncoder().encode('console.log(2)').buffer); // same size, different bytes
  await assertIncomplete(await get('/a/hello/v/1/a.js'), 'corrupt');
  kv.put(jsKey, new TextEncoder().encode('console.log').buffer);
  await assertIncomplete(await get('/a/hello/v/1/a.js'), 'short');
  kv.put(jsKey, new TextEncoder().encode(FILES['a.js']).buffer);
  assert.equal((await get('/a/hello/v/1/a.js')).status, 200, 'restored bytes serve again');
  const pngKey = `blob/${m.files['img/x.png'].sha256}`;
  kv.writes.delete(pngKey);
  await assertIncomplete(await get('/a/hello/v/1/img/x.png'), 'missing blob');
  const sizeLie = structuredClone(m); sizeLie.files['a.js'].size += 1;
  kv.put('app/hello/v/1', JSON.stringify(sizeLie));
  await assertIncomplete(await get('/a/hello/v/1/a.js'), 'size mismatch');
  for (const mutate of [
    (x) => { x.files['a.js'].sha256 = 'Z'.repeat(64); },
    (x) => { x.files['../etc'] = { sha256: x.files['a.js'].sha256, size: 1 }; },
    (x) => { x.files['a//b'] = x.files['a.js']; },
    (x) => { x.version = '9'; },
    (x) => { delete x.created; },
    (x) => { x.files = []; },
  ]) {
    const bad = structuredClone(m); mutate(bad);
    kv.put('app/hello/v/1', JSON.stringify(bad));
    await assertIncomplete(await get('/a/hello/v/1/index.html'), 'bad manifest');
    await assertIncomplete(await doc('/a/hello/'), 'entry refuses a bad manifest');
  }
  kv.put('app/hello/v/1', '{not json');
  await assertIncomplete(await get('/a/hello/v/1/a.js'), 'unparsable manifest');
});

test('a read error on the current manifest still falls back to a readable previous at the entry', async () => {
  await publish(kv, 'hello', '2', FILES, { previous: '1', seq: 2 });
  const real = kv.get.bind(kv);
  kv.get = (key, type) => (key === 'app/hello/v/2' ? Promise.reject(new Error('kv blip')) : real(key, type));
  assert.equal((await doc('/a/hello/')).headers.get('location'), '/a/hello/v/1/');
  await assertIncomplete(await get('/a/hello/v/2/a.js'), 'the failing version serves nothing');
  kv.get = (key, type) => (key === 'app/hello/pointer' ? real(key, type) : Promise.reject(new Error('x')));
  await assertIncomplete(await doc('/a/hello/'), 'both manifests fail');
});

test('a KV error serves nothing', async () => {
  kv.fail = new Error('kv down: token=abc vault=secret');
  const res = await doc('/a/hello/v/1/');
  await assertIncomplete(res, 'kv error');
});

test('only current and previous are served; a dropped version redirects a page load and refuses assets', async () => {
  await publish(kv, 'hello', '2', FILES, { previous: '1', seq: 2 });
  assert.equal((await get('/a/hello/v/1/a.js')).status, 200, 'previous still serves (pages mid-load)');
  await publish(kv, 'hello', '3', FILES, { previous: '2', seq: 3 });
  const pageLoad = await doc('/a/hello/v/1/');
  assert.equal(pageLoad.status, 302);
  assert.equal(pageLoad.headers.get('location'), '/a/hello/');
  await assertIncomplete(await get('/a/hello/v/1/a.js'), 'dropped version asset');
  // Rollback of a bad release (contract: the bad version leaves both pointer fields).
  kv.put('app/hello/pointer', JSON.stringify({ current: '2', previous: null, seq: 4 }));
  await assertIncomplete(await get('/a/hello/v/3/a.js'), 'rolled-back version asset');
  assert.equal((await doc('/a/hello/v/3/')).headers.get('location'), '/a/hello/');
  assert.equal((await doc('/a/hello/')).headers.get('location'), '/a/hello/v/2/');
});

test('a stale pointer read refuses a just-published version rather than mixing (bounded by KV visibility)', async () => {
  await publish(kv, 'hello', '2', FILES, { previous: '1', seq: 2, delays: { pointer: 50_000 } });
  await assertIncomplete(await get('/a/hello/v/2/a.js'), 'pointer not yet visible');
  clock += 50_000;
  assert.equal((await get('/a/hello/v/2/a.js')).status, 200);
});

test('version names: dot names are impossible; dot segments in a request normalize away from versioned paths', async () => {
  for (const bad of ['.', '..', '.x', '-x', '', 'a'.repeat(41), 'a/b', 'a b']) assert.ok(!VERSION.test(bad), bad);
  for (const ok of ['1', '0.3.25', 'v2_rc-1', 'A'.repeat(40)]) assert.ok(VERSION.test(ok), ok);
  assert.equal((await doc('/a/hello/v/../')).headers.get('location'), '/a/hello/v/1/', '/v/../ is the entry');
  assert.equal((await get('/a/hello/v/%2e%2e/a.js')).status, 404, 'encoded dots normalize out of /v/ (no such path)');
  assert.equal((await get('/a/hello/v/1/%2e%2e/1/a.js')).status, 200);
  assert.equal((await get('/a/hello/v/1/%ZZ')).status, 404, 'undecodable path');
  assert.equal((await get('/a/hello/v/1/img%2Fx.png')).status, 200, 'an encoded slash is looked up as the same key');
  assert.equal((await get('/a/hello/v/.x/a.js')).status, 404);
  assert.equal((await get('/a/hello/other')).status, 404);
});

test('every gate response carries the full header set: files, redirects, refusals, 404, 405, service worker, incomplete', async () => {
  const cases = {
    file: await get('/a/hello/v/1/a.js'),
    entry: await doc('/a/hello/'),
    link: await worker(new Request(`${ORIGIN}/a/hello/?s=${token}`), ctx),
    version: await get('/a/hello/version'),
    notFound: await get('/a/hello/v/1/nope'),
    outside: await get('/elsewhere'),
    deny: await get('/a/hello/v/1/a.js', { cookie: 'A'.repeat(22) }),
    method: await get('/a/hello/v/1/a.js', { method: 'POST' }),
    sw: await get('/a/hello/v/1/sw.js', { headers: { 'service-worker': 'script' } }),
  };
  reg.state.closed = 1; clock += 30_000;
  cases.unavailable = await get('/a/hello/v/1/a.js');
  reg.state.closed = 0; clock += 30_000;
  kv.fail = new Error('x');
  cases.incomplete = await get('/a/hello/v/1/a.js');
  for (const [k, res] of Object.entries(cases)) assertSecure(res, k);
  assert.match(cases.link.headers.get('set-cookie'), /^s_hello=.*HttpOnly; SameSite=Lax$/, 'C1a cookie kept');
  assert.equal(await cases.deny.text(), DENY_TEXT);
  assert.equal(await cases.unavailable.text(), UNAVAILABLE_TEXT);
  assert.equal(cases.method.status, 405);
  assert.equal(cases.sw.status, 403);
});

test('only GET and HEAD; other methods are refused before authorization and record nothing; HEAD has no body', async () => {
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const res = await get('/a/hello/', { method, headers: { 'sec-fetch-dest': 'document' } });
    assert.equal(res.status, 405, method);
  }
  assert.equal(reg.reads.length, 0, 'no registry read for a refused method');
  const head = await get('/a/hello/v/1/a.js', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal(await head.text(), '');
  assertSecure(head, 'HEAD');
  await settle();
  assert.deepEqual(stats.rows, []);
});

test('service-worker script fetches are refused before authorization', async () => {
  assert.equal((await get('/a/hello/v/1/a.js', { headers: { 'service-worker': 'script' } })).status, 403);
  assert.equal((await get('/a/hello/v/1/a.js', { headers: { 'sec-fetch-dest': 'serviceworker' } })).status, 403);
  assert.equal(reg.reads.length, 0);
});

test('query strings: one test per case (link request only when the first s is present)', async () => {
  const q = (s, headers = {}) => worker(new Request(`${ORIGIN}/a/hello/${s}`,
    { headers: { cookie: `s_hello=${token}`, 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none', ...headers } }), ctx);
  const isLink = (r) => r.status === 302 && r.headers.get('location') === '/a/hello/' && r.headers.has('set-cookie');
  const isEntry = (r) => r.status === 302 && r.headers.get('location') === '/a/hello/v/1/';
  assert.ok(isEntry(await q('')), 'no query');
  assert.ok(isEntry(await q('?')), 'empty query');
  assert.ok(isEntry(await q('?x=1')), 'unrelated');
  assert.ok(isEntry(await q('?x=1&x=2')), 'unrelated duplicate');
  assert.ok(isLink(await q(`?s=${token}&x=1`)), 's then other');
  assert.ok(isLink(await q(`?x=1&s=${token}`)), 'other then s');
  assert.equal((await q('?s=')).status, 403, 'empty s');
  assert.equal((await q(`?s=&s=${token}`)).status, 403, 'first s empty');
  assert.ok(isLink(await q(`?s=${token}&s=junk`)), 'first s valid');
  assert.equal(await (await get('/a/hello/v/1/a.js?x=1&s=zzz')).text(), FILES['a.js'], 'query on an asset');
  await settle();
  assert.equal(stats.rows.filter((r) => r.kind === 'open').length, 4, 'the four entry requests are opens');
});

test('default open rule: OPEN_RULE unset (or empty) is "fetch-site" -- link or home-screen visits count, self-navigation does not', async () => {
  for (const rule of [undefined, '']) {
    make(rule);
    for (const site of ['none', 'cross-site', 'same-origin', 'same-site']) await doc('/a/hello/', site);
  }
  await settle();
  assert.equal(stats.rows.filter((r) => r.kind === 'open').length, 4, 'none + cross-site, for each of the two configs');
});

test('unknown OPEN_RULE values count no opens (a typo never silently changes the rule); previews still work', async () => {
  for (const rule of ['yes', 'PLAN', 'Fetch-Site']) {
    make(rule);
    await doc('/a/hello/');
    await doc('/a/hello/', 'cross-site');
  }
  await worker(new Request(`${ORIGIN}/a/hello/?s=${token}`, { headers: { 'user-agent': IMESSAGE } }), ctx);
  await settle();
  assert.deepEqual(stats.rows.map((r) => r.kind), ['preview']);
});

test('rule "plan": the literal definition -- a document load of the entry, any Sec-Fetch-Site, not a preview', async () => {
  make('plan');
  for (const site of ['none', 'cross-site', 'same-origin', 'same-site']) await doc('/a/hello/', site);
  await get('/a/hello/', { headers: { 'user-agent': SAFARI } }); // no Sec-Fetch-Dest
  await get('/a/hello/', { headers: { 'sec-fetch-dest': 'empty' } }); // a fetch() of the entry
  await settle();
  assert.equal(stats.rows.filter((r) => r.kind === 'open').length, 4, 'same-origin counts: the reported M6(iii) gap');
});

test('rule "fetch-site": a release-made (same-origin or same-site) navigation is not an open', async () => {
  make('fetch-site');
  for (const site of ['none', 'cross-site', 'same-origin', 'same-site', undefined]) {
    await doc('/a/hello/', site, site === undefined ? { 'sec-fetch-site': '' } : {});
  }
  await settle();
  assert.equal(stats.rows.filter((r) => r.kind === 'open').length, 2);
});

test('assets, versioned page loads, version reads, refusals and non-preview link requests are never counted', async () => {
  await doc('/a/hello/v/1/');
  await get('/a/hello/v/1/a.js');
  await get('/a/hello/version');
  await get('/a/hello/', { cookie: 'A'.repeat(22), headers: { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' } });
  await worker(new Request(`${ORIGIN}/a/hello/?s=${token}`, { headers: { 'user-agent': SAFARI, 'sec-fetch-dest': 'document' } }), ctx);
  await worker(new Request(`${ORIGIN}/a/hello/`, { headers: { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' } }), ctx);
  await settle();
  assert.deepEqual(stats.rows, []);
  assert.equal(await (await get('/a/hello/version')).text(), '1');
});

test('previews: link-preview fetchers count as previews at the link and the entry; Safari never does', async () => {
  const uas = [IMESSAGE, 'WhatsApp/2.23.20.0', 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'TelegramBot (like TwitterBot)', 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Twitterbot/1.0', 'facebookexternalhit/1.1'];
  for (const ua of uas) await worker(new Request(`${ORIGIN}/a/hello/?s=${token}`, { headers: { 'user-agent': ua } }), ctx);
  await doc('/a/hello/', 'none', { 'user-agent': IMESSAGE });
  for (const ua of [SAFARI, 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]']) {
    await doc('/a/hello/', 'none', { 'user-agent': ua });
  }
  await settle();
  assert.equal(stats.rows.filter((r) => r.kind === 'preview').length, uas.length + 1);
  assert.equal(stats.rows.filter((r) => r.kind === 'open').length, 3);
  assert.ok(stats.rows.every((r) => r.id === 5));
});

test('the UTC day and time are taken when the request arrives, not when the write runs', async () => {
  clock = Date.UTC(2027, 0, 10, 23, 59, 59, 999);
  stats.hold = new Promise(() => {}); // the write never finishes
  const res = await doc('/a/hello/');
  assert.equal(res.status, 302, 'the response does not wait for stats');
  clock += 1;
  await doc('/a/hello/');
  assert.deepEqual(stats.rows.map((r) => [r.day, r.t]),
    [['2027-01-10', Date.UTC(2027, 0, 10, 23, 59, 59, 999)], ['2027-01-11', Date.UTC(2027, 0, 11)]]);
});

test('the day and time are the arrival instant even when authorization runs across midnight', async () => {
  clock = Date.UTC(2027, 0, 10, 23, 59, 59, 990);
  reg.hold = true;
  const pendingRes = doc('/a/hello/');
  await reg.untilPending(1);
  clock = Date.UTC(2027, 0, 11, 0, 0, 0, 5); // the registry read returns after midnight
  reg.release();
  assert.equal((await pendingRes).status, 302);
  await settle();
  assert.deepEqual(stats.rows.map((r) => [r.day, r.t]), [['2027-01-10', Date.UTC(2027, 0, 10, 23, 59, 59, 990)]]);
});

test('a same-origin or same-site request with a preview User-Agent is the release, not a preview', async () => {
  for (const site of ['same-origin', 'same-site']) {
    await get('/a/hello/', { headers: { 'user-agent': IMESSAGE, 'sec-fetch-site': site, 'sec-fetch-dest': 'empty' } });
    await worker(new Request(`${ORIGIN}/a/hello/?s=${token}`, { headers: { 'user-agent': IMESSAGE, 'sec-fetch-site': site } }), ctx);
  }
  await get('/a/hello/', { headers: { 'user-agent': IMESSAGE, 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'document' } });
  await settle();
  assert.deepEqual(stats.rows.map((r) => r.kind), ['preview'], 'only the cross-site one');
});

test('a failed count records a gap for that UTC day; a failed gap is swallowed; serving never changes', async () => {
  stats.failAdd = new Error('d1 down');
  const a = await doc('/a/hello/');
  await settle();
  assert.equal(a.status, 302);
  assert.deepEqual(stats.gaps, ['2027-01-10']);
  stats.failGap = new Error('still down');
  const b = await doc('/a/hello/');
  await settle();
  assert.equal(b.headers.get('location'), '/a/hello/v/1/');
  assert.deepEqual(stats.gaps, ['2027-01-10']);
});

test('M3 (F): under an eventually-consistent KV no page load ever mixes releases', async () => {
  let seed = 20261126;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const paths = ['index.html', 'a.js', 'b.css', 'img/c.png'];
  const content = (v, p) => `${v}:${p}`;
  kv = new EventualKV(now); make('plan');
  await publish(kv, 'hello', '1', Object.fromEntries(paths.map((p) => [p, content('1', p)])));
  const delay = () => Math.floor(rand() * 90_000);
  let full = 0, refused = 0, version = 1;
  for (let step = 0; step < 400; step++) {
    clock += Math.floor(rand() * 20_000);
    if (rand() < 0.08) {
      version += 1;
      await publish(kv, 'hello', String(version), Object.fromEntries(paths.map((p) => [p, content(version, p)])),
        { previous: String(version - 1), seq: version, delays: { blob: delay, manifest: delay(), pointer: delay() } });
    }
    const entry = await doc('/a/hello/');
    if (entry.status !== 302) { refused++; continue; }
    const v = /\/v\/([^/]+)\/$/.exec(entry.headers.get('location'))[1];
    let ok = 0;
    for (const p of paths) {
      clock += Math.floor(rand() * 3_000);
      const res = await get(`/a/hello/v/${v}/${p}`);
      if (res.status === 200) { assert.equal(await res.text(), content(v, p), `page load on ${v} got foreign bytes`); ok++; }
      else assert.equal(res.status, 503, `unexpected ${res.status}`);
    }
    if (ok === paths.length) full++; else refused++;
  }
  assert.ok(version >= 20, `releases published: ${version}`);
  assert.ok(full > 100 && refused > 10, `exercised both paths: full=${full} refused=${refused}`);
});

test('a hash of the bytes equals the manifest digest (contract shared with the publisher, C6)', async () => {
  const m = JSON.parse(await kv.get('app/hello/v/1'));
  assert.equal(m.files['a.js'].sha256, await sha256Hex(new TextEncoder().encode(FILES['a.js'])));
  assert.equal(m.files['a.js'].size, FILES['a.js'].length);
});
