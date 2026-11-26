import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createGate, CACHE_MS, DENY_TEXT, UNAVAILABLE_TEXT } from '../src/gate-auth.mjs';
import { hashToken } from '../src/token.mjs';
import { FakeRegistry } from './fake-registry.mjs';

const T0 = 1_800_000_000_000;
const DAY = 86_400_000;
const ORIGIN = 'https://gate.example';
let clock, reg, gate, served;
const now = () => clock;
const serve = (req, info) => { served.push(info); return new Response('APP', { status: 200 }); };

beforeEach(() => {
  clock = T0;
  reg = new FakeRegistry({ generation: 7 });
  reg.addApp('beat-em');
  reg.addApp('hello');
  gate = createGate({ registry: reg, generation: '7', now });
  served = [];
});

const open = (app, token) => gate.handle(new Request(`${ORIGIN}/a/${app}/?s=${token}`), serve);
const visit = (app, token, path = 'index.html', name = `s_${app}`) =>
  gate.handle(new Request(`${ORIGIN}/a/${app}/${path}`, { headers: { cookie: `${name}=${token}` } }), serve);

async function assertRefused(res, status) {
  assert.equal(res.status, status);
  assert.equal(await res.text(), status === 403 ? DENY_TEXT : UNAVAILABLE_TEXT);
  assert.equal(res.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('set-cookie'), null);
}

test('a valid link redirects once and sets the app-bound cookie; the registry sees only the hash', async () => {
  const token = await reg.addLink('beat-em', T0 + 3 * DAY);
  const res = await open('beat-em', token);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/a/beat-em/');
  assert.equal(res.headers.get('set-cookie'),
    `s_beat-em=${token}; Path=/a/beat-em/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax`);
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(reg.reads, [await hashToken(token)]);
  assert.ok(!reg.reads.includes(token));
});

test('the cookie then authorizes requests under its app and hands the link to serve', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY, 41);
  const res = await visit('beat-em', token, 'v/1/main.js');
  assert.equal(res.status, 200);
  assert.equal(served[0].app, 'beat-em');
  assert.equal(served[0].link.id, 41);
  const noServe = await gate.handle(new Request(`${ORIGIN}/a/beat-em/x`, { headers: { cookie: `s_beat-em=${token}` } }));
  assert.equal(noServe.status, 404);
});

test('no cookie, a malformed token, an unknown token, or two cookies are refused', async () => {
  await assertRefused(await gate.handle(new Request(`${ORIGIN}/a/beat-em/index.html`), serve), 403);
  await assertRefused(await open('beat-em', 'short'), 403);
  await assertRefused(await visit('beat-em', 'x'.repeat(23)), 403);
  assert.equal(reg.reads.length, 0, 'malformed tokens never reach the registry');
  await assertRefused(await visit('beat-em', 'A'.repeat(22)), 403);
  const token = await reg.addLink('beat-em', T0 + DAY);
  const two = new Request(`${ORIGIN}/a/beat-em/`, { headers: { cookie: `s_beat-em=${token}; s_beat-em=${token}` } });
  await assertRefused(await gate.handle(two, serve), 403);
  assert.equal(served.length, 0);
});

test('paths outside /a/<app>/ and bad app names get a plain 404', async () => {
  for (const p of ['/', '/a/', '/a/Beat/', '/a/../x/', '/b/beat-em/', '/a/beat-em']) {
    const res = await gate.handle(new Request(ORIGIN + p), serve);
    assert.equal(res.status, 404, p);
  }
});

test('a cookie or link for app A is refused for app B', async () => {
  const tokenA = await reg.addLink('beat-em', T0 + DAY);
  await assertRefused(await visit('hello', tokenA), 403);
  await assertRefused(await open('hello', tokenA), 403);
  assert.equal((await visit('beat-em', tokenA)).status, 200, 'A still works (cache keyed per app)');
});

test('two apps on one phone stay independent', async () => {
  const a = await reg.addLink('beat-em', T0 + DAY);
  const b = await reg.addLink('hello', T0 + DAY);
  (await reg.row(a)).revoked = 1;
  await assertRefused(await visit('beat-em', a), 403);
  assert.equal((await visit('hello', b)).status, 200);
});

test('replay of a revoked token: refused at once on a cold cache, within 30 s of the read on a warm one', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  const cold = await reg.addLink('beat-em', T0 + DAY);
  (await reg.row(cold)).revoked = 1;
  await assertRefused(await open('beat-em', cold), 403);
  await assertRefused(await visit('beat-em', cold), 403);

  assert.equal((await visit('beat-em', token)).status, 200); // read at T0, cached
  (await reg.row(token)).revoked = 1;
  clock = T0 + CACHE_MS - 1;
  assert.equal((await visit('beat-em', token)).status, 200, 'inside the 30 s bound the cache may still answer');
  clock = T0 + CACHE_MS;
  await assertRefused(await visit('beat-em', token), 403);
  await assertRefused(await open('beat-em', token), 403);
  clock += 5;
  await assertRefused(await visit('beat-em', token), 403);
});

test('the cache is not sliding: steady use still re-reads every 30 s from the read', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  const readTimes = [];
  for (let s = 0; s <= 60; s += 10) {
    clock = T0 + s * 1000;
    const before = reg.reads.length;
    assert.equal((await visit('beat-em', token)).status, 200);
    if (reg.reads.length > before) readTimes.push(s);
  }
  assert.deepEqual(readTimes, [0, 30, 60]);
});

test('absolute expiry is checked on every request, even with a fresh cache entry', async () => {
  const token = await reg.addLink('beat-em', T0 + 10_000);
  assert.equal((await visit('beat-em', token)).status, 200);
  clock = T0 + 9_999;
  assert.equal((await visit('beat-em', token)).status, 200);
  assert.equal(reg.reads.length, 1, 'served from cache');
  clock = T0 + 10_000;
  await assertRefused(await visit('beat-em', token), 403);
  await assertRefused(await open('beat-em', token), 403);
});

test('renewal before expiry keeps the cookie working past the old expiry', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  assert.equal((await visit('beat-em', token)).status, 200);
  (await reg.row(token)).expires_at = T0 + 5 * DAY;
  clock = T0 + 2 * DAY;
  assert.equal((await visit('beat-em', token)).status, 200);
});

test('renewal after expiry restores the old cookie and the original link; the new expiry holds', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  assert.equal((await visit('beat-em', token)).status, 200);
  clock = T0 + DAY + 1000;
  await assertRefused(await visit('beat-em', token), 403);
  (await reg.row(token)).expires_at = T0 + 3 * DAY;
  assert.equal((await visit('beat-em', token)).status, 200, 'a refusal is not cached: the renewal is seen at once');
  assert.equal((await open('beat-em', token)).status, 302);
  (await reg.row(token)).expires_at = T0 + DAY + 2000; // shortened: seen no later than 30 s after the cached read
  clock = T0 + DAY + 1000 + CACHE_MS;
  await assertRefused(await visit('beat-em', token), 403);
});

test('extending a revoked link never restores it', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  const row = await reg.row(token);
  row.revoked = 1;
  row.expires_at = T0 + 30 * DAY;
  await assertRefused(await visit('beat-em', token), 403);
  await assertRefused(await open('beat-em', token), 403);
});

test('generation lock, closed, pause-all and app pause refuse (503); an unregistered app refuses (403)', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  const cases = [
    () => { reg.state.generation = 6; },
    () => { reg.state.generation = 8; },
    () => { reg.state.closed = 1; },
    () => { reg.state.paused_all = 1; },
    () => { reg.apps.get('beat-em').paused = 1; },
  ];
  for (const set of cases) {
    reg.state = { generation: 7, closed: 0, paused_all: 0 };
    reg.addApp('beat-em');
    set();
    clock += CACHE_MS; // past any cached entry
    await assertRefused(await visit('beat-em', token), 503);
    await assertRefused(await open('beat-em', token), 503);
  }
  reg.state = { generation: 7, closed: 0, paused_all: 0 };
  reg.apps.delete('beat-em');
  clock += CACHE_MS;
  await assertRefused(await visit('beat-em', token), 403);
});

test('a missing or invalid REGISTRY_GENERATION refuses everything without reading', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  for (const generation of [undefined, '', 'abc', '-1', '7.5', null]) {
    const g = createGate({ registry: reg, generation, now });
    await assertRefused(await g.handle(new Request(`${ORIGIN}/a/beat-em/?s=${token}`), serve), 503);
  }
  assert.equal(reg.reads.length, 0);
});

test('a registry error fails closed with a fixed text that leaks nothing, and drops the cached entry', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  assert.equal((await visit('beat-em', token)).status, 200);
  clock = T0 + CACHE_MS;
  reg.fail = new Error('D1_ERROR: see 1Password vault "Weird Ways" item share-key, token abc');
  const res = await visit('beat-em', token);
  await assertRefused(res, 503);
  clock += 1;
  await assertRefused(await visit('beat-em', token), 503); // nothing positive was left in the cache
  reg.fail = null;
  assert.equal((await visit('beat-em', token)).status, 200);
});

test('malformed registry rows fail closed (503)', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  const good = () => ({ state: { generation: 7, closed: 0, paused_all: 0 }, app: { paused: 0 },
    link: { id: 1, app: 'beat-em', expires_at: T0 + DAY, revoked: 0 } });
  const bad = [
    null, undefined, 42, {}, { ...good(), state: null },
    (() => { const r = good(); r.state.generation = -1; return r; })(),
    (() => { const r = good(); r.state.generation = '7'; return r; })(),
    (() => { const r = good(); r.state.closed = '0'; return r; })(),
    (() => { const r = good(); delete r.state.paused_all; return r; })(),
    (() => { const r = good(); r.app = { paused: null }; return r; })(),
    (() => { const r = good(); r.app = 'beat-em'; return r; })(),
    (() => { const r = good(); r.link.expires_at = String(T0 + DAY); return r; })(),
    (() => { const r = good(); r.link.expires_at = 1.5; return r; })(),
    (() => { const r = good(); r.link.revoked = 2; return r; })(),
    (() => { const r = good(); r.link.id = ''; return r; })(),
    (() => { const r = good(); delete r.link.app; return r; })(),
    (() => { const r = good(); delete r.app; return r; })(),
  ];
  for (const row of bad) {
    reg.overrideOn = true;
    reg.override = row;
    clock += CACHE_MS;
    await assertRefused(await visit('beat-em', token), 503);
  }
  reg.override = good();
  clock += CACHE_MS;
  assert.equal((await visit('beat-em', token)).status, 200, 'the well-formed control passes');
});

test('a read that returns 30 s after it started authorizes nothing and caches nothing', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  reg.hold = true;
  const pending = visit('beat-em', token);
  await reg.untilPending(1);
  clock = T0 + CACHE_MS;
  reg.release();
  await assertRefused(await pending, 503);
  reg.hold = false;
  const before = reg.reads.length;
  assert.equal((await visit('beat-em', token)).status, 200);
  assert.equal(reg.reads.length, before + 1, 'the late result was not cached');
});

for (const [name, change, status] of [
  ['revoke', async (token) => { (await reg.row(token)).revoked = 1; }, 403],
  ['pause', async () => { reg.apps.get('beat-em').paused = 1; }, 503],
  ['close', async () => { reg.state.closed = 1; }, 503],
]) {
  test(`an older positive read returning late cannot overwrite a newer refusal (${name})`, async () => {
    const token = await reg.addLink('beat-em', T0 + DAY);
    reg.hold = true;
    const older = visit('beat-em', token); // snapshot taken now: allowed
    await reg.untilPending(1);
    await change(token);
    clock = T0 + 1000;
    const newer = visit('beat-em', token); // snapshot: refused
    await reg.untilPending(2);
    reg.pending[1]();
    await assertRefused(await newer, status);
    clock = T0 + 2000;
    reg.pending[0]();
    reg.pending.length = 0;
    await assertRefused(await older, status);
    reg.hold = false;
    clock = T0 + 3000;
    const before = reg.reads.length;
    await assertRefused(await visit('beat-em', token), status);
    assert.equal(reg.reads.length, before + 1, 'no positive entry was cached');
  });
}

test('refusal texts name no credential, store or recovery route', () => {
  const words = /password|1password|vault|key|secret|token|cookie|registry|d1|cloudflare|recover|login|sign in|email/i;
  assert.doesNotMatch(DENY_TEXT, words);
  assert.doesNotMatch(UNAVAILABLE_TEXT, words);
});

test('the cache bound counts from read start, not completion (r1 refinement gap)', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  reg.hold = true;
  const first = visit('beat-em', token); // read starts at 0 s
  await reg.untilPending(1);
  clock = T0 + 20_000; // returns positive at 20 s
  reg.release();
  assert.equal((await first).status, 200);
  reg.hold = false;
  (await reg.row(token)).revoked = 1;
  clock = T0 + CACHE_MS - 1;
  const before = reg.reads.length;
  assert.equal((await visit('beat-em', token)).status, 200, 'cached until 30 s from the read start');
  assert.equal(reg.reads.length, before);
  clock = T0 + CACHE_MS;
  await assertRefused(await visit('beat-em', token), 403);
  assert.equal(reg.reads.length, before + 1, 'refused by a fresh registry read');
});

test('overlapping reads at the same clock instant: the later-started refusal wins', async () => {
  const token = await reg.addLink('beat-em', T0 + DAY);
  reg.hold = true;
  const older = visit('beat-em', token);
  await reg.untilPending(1);
  (await reg.row(token)).revoked = 1;
  const newer = visit('beat-em', token);
  await reg.untilPending(2);
  reg.pending[1]();
  await assertRefused(await newer, 403);
  reg.pending[0]();
  reg.pending.length = 0;
  await assertRefused(await older, 403);
  reg.hold = false;
  await assertRefused(await visit('beat-em', token), 403);
});

test('a sequential refusal then renewal at the same clock instant is not blocked', async () => {
  const token = await reg.addLink('beat-em', T0 - 1);
  await assertRefused(await visit('beat-em', token), 403);
  (await reg.row(token)).expires_at = T0 + DAY;
  assert.equal((await visit('beat-em', token)).status, 200);
});

test('clearing a full cache cannot let an older positive read undo a newer refusal (r1 fix-now 1)', async () => {
  gate = createGate({ registry: reg, generation: '7', now, maxCache: 4 });
  const token = await reg.addLink('beat-em', T0 + DAY);
  reg.hold = true;
  const older = visit('beat-em', token); // snapshot: allowed
  await reg.untilPending(1);
  (await reg.row(token)).revoked = 1;
  const newer = visit('beat-em', token);
  await reg.untilPending(2);
  reg.pending[1]();
  await assertRefused(await newer, 403);
  reg.hold = false;
  for (let i = 0; i < 6; i++) await assertRefused(await visit('beat-em', `${'B'.repeat(21)}${i}`), 403); // forces clear
  clock = T0 + 1000;
  reg.pending[0]();
  reg.pending.length = 0;
  await assertRefused(await older, 503);
  const before = reg.reads.length;
  await assertRefused(await visit('beat-em', token), 403);
  assert.equal(reg.reads.length, before + 1, 'nothing positive was cached');
});

test('an expired link gets the link refusal (403) whether or not the app is paused', async () => {
  const token = await reg.addLink('beat-em', T0 - 1);
  await assertRefused(await visit('beat-em', token), 403);
  reg.apps.get('beat-em').paused = 1;
  await assertRefused(await visit('beat-em', token), 403);
  reg.state.paused_all = 1;
  await assertRefused(await open('beat-em', token), 403);
});
