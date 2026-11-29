// Card C6b: the gate's manifest route (shared selection with the entry) and the checker's judgement of what is served
// against the publisher's trusted record (C6-refine-design.md item 10).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorker, SECURITY_HEADERS } from '../src/gate.mjs';
import { INCOMPLETE_TEXT } from '../src/serve.mjs';
import { FakeRegistry } from './fake-registry.mjs';
import { EventualKV, publish } from './fake-kv.mjs';
import { judgeServed, PENDING_WINDOW, PROPAGATION_WINDOW } from '../scripts/check/served.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const T0 = Date.UTC(2027, 0, 10, 12), ORIGIN = 'https://gate.example';
let clock, kv, reg, token, worker, stats;
const now = () => clock;
const get = (p, cookie = token, headers = {}) => worker(new Request(ORIGIN + p, { headers: { ...(cookie ? { cookie: `s_hello=${cookie}` } : {}), ...headers } }), { waitUntil() {} });

beforeEach(async () => {
  clock = T0; kv = new EventualKV(now); reg = new FakeRegistry({ generation: 7 }); reg.addApp('hello');
  token = await reg.addLink('hello', T0 + 86_400_000 * 30, 5);
  stats = { rows: [], add(...a) { this.rows.push(a); }, gap() {} };
  worker = createWorker({ registry: reg, releases: kv, stats, generation: '7', openRule: 'fetch-site', now });
});

test('the manifest route: authorized like /version, the selected manifest\'s files, the whole pointer, the full header set, never an open', async () => {
  await publish(kv, 'hello', '1', { 'index.html': 'one', 'a.js': 'A1' });
  await publish(kv, 'hello', '2', { 'index.html': 'two', 'a.js': 'A2' }, { previous: '1', seq: 2 });
  const res = await get('/a/hello/manifest', token, { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { pointer: { current: '2', previous: '1', seq: 2 }, selected: '2',
    files: { 'index.html': { sha256: sha('two'), size: 3 }, 'a.js': { sha256: sha('A2'), size: 2 } } });
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(res.headers.get(k), v, k);
  assert.equal((await get('/a/hello/manifest', null)).status, 403);
  assert.equal((await get('/a/hello/manifest', 'A'.repeat(22))).status, 403);
  assert.deepEqual(stats.rows, []);
});

test('the route uses the entry\'s own selection: current\'s manifest missing -> previous; neither -> incomplete; one pointer read', async () => {
  await publish(kv, 'hello', '1', { 'index.html': 'one' });
  await publish(kv, 'hello', '2', { 'index.html': 'two' }, { previous: '1', seq: 2, delays: { manifest: 120_000 } });
  const m = await (await get('/a/hello/manifest')).json();
  assert.equal(m.selected, '1'); assert.deepEqual(m.pointer, { current: '2', previous: '1', seq: 2 });
  assert.match((await get('/a/hello/')).headers.get('location'), /\/v\/1\/$/);
  const g0 = kv.gets; await get('/a/hello/manifest');
  assert.equal(kv.gets - g0, 3, 'pointer once, then the two manifests tried'); // pointer, v2 (missing), v1
  const empty = new EventualKV(now); worker = createWorker({ registry: reg, releases: empty, stats, generation: '7', openRule: 'fetch-site', now });
  const r = await get('/a/hello/manifest');
  assert.equal(r.status, 503); assert.equal(await r.text(), INCOMPLETE_TEXT);
});

// ---- judgeServed: snapshots and states as the writer records them
const snap = (v, files) => ({ version: v, commit: sha(`c${v}`).slice(0, 40), created: 1, files: Object.fromEntries(Object.entries(files).map(([p, c]) => [p, { sha256: sha(c), size: c.length }])) });
const S = { 1: snap('1', { 'index.html': 'one', 'a.js': 'A1' }), 2: snap('2', { 'index.html': 'two', 'a.js': 'A2' }), 3: snap('3', { 'index.html': 'three' }) };
const B = { 1: { 'index.html': 'one', 'a.js': 'A1' }, 2: { 'index.html': 'two', 'a.js': 'A2' }, 3: { 'index.html': 'three' } };
const ptrBytes = (c, p, seq) => JSON.stringify({ current: c, previous: p, seq });
const state = (c, p, seq) => ({ pointer: ptrBytes(c, p, seq), current: S[c], previous: p ? S[p] : null });
const obs = (pointer, selected, { files = S[selected].files, bytes = B[selected], status = {} } = {}) => ({
  status: 200, json: { pointer, selected, files },
  assets: Object.fromEntries(Object.keys(files).map((p) => [p, { status: status[p] ?? 200, bytes: bytes[p] !== undefined ? Buffer.from(bytes[p]) : null }])),
});
const P = (c, p, seq) => ({ current: c, previous: p, seq });
const base = { app: 'hello', committed: state('2', '1', 2), prior: state('1', null, 1), pending: null, completed: T0 };

test('S1 steady: the committed pointer with its current\'s trusted bytes passes', () => {
  assert.equal(judgeServed(base, obs(P('2', '1', 2), '2'), T0 + PROPAGATION_WINDOW * 3).state, 'pass');
});

test('everything outside the rule fails at once, urgent', () => {
  const later = T0 + PROPAGATION_WINDOW * 3;
  for (const [why, o] of [
    ['another version', obs(P('3', '2', 3), '3')],
    ['lower seq', obs(P('2', '1', 1), '2')],
    ['higher seq, no pending', obs(P('2', '1', 9), '2')],
    ['different previous', obs(P('2', null, 2), '2')],
    ['foreign pointer still selecting the trusted release (r2 example)', obs(P('X', '2', 2), '2')],
    ['an extra file in the served manifest', obs(P('2', '1', 2), '2', { files: { ...S[2].files, 'evil.html': { sha256: sha('e'), size: 1 } }, bytes: { ...B[2], 'evil.html': 'e' } })],
    ['changed bytes', obs(P('2', '1', 2), '2', { bytes: { ...B[2], 'a.js': 'EVIL' } })],
    ['prior pointer past its window', obs(P('1', null, 1), '1')],
    ['committed falling back to previous past its window', obs(P('2', '1', 2), '1')],
  ]) {
    const r = judgeServed(base, o, later);
    assert.equal(r.state, 'fail', why); assert.equal(r.urgent, true, why);
  }
});

test('S2 publishing: the pending pointer with its trusted snapshot, either selection, inside 30 minutes; an untrusted pending file set fails', () => {
  const rec = { ...base, pending: { state: state('3', '2', 3), preimage: base.committed.pointer, started: T0 + 1000 } };
  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '3'), T0 + 2000).state, 'propagating');
  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '2'), T0 + 2000).state, 'propagating', 'pointer visible, new manifest not yet');
  assert.equal(judgeServed(rec, obs(P('2', '1', 2), '2'), T0 + 2000).state, 'pass', 'the committed pointer still served');
  assert.equal(judgeServed(rec, obs(P('3', '2', 3), '3', { files: { 'index.html': { sha256: sha('x'), size: 1 } }, bytes: { 'index.html': 'x' } }), T0 + 2000).state, 'fail');
  const stale = judgeServed(rec, obs(P('2', '1', 2), '2'), T0 + 1000 + PENDING_WINDOW);
  assert.equal(stale.state, 'fail'); assert.match(stale.why, /stale publish transaction/);
});

test('S3 propagating after publish A -> B -> rollback A (r3 example)', () => {
  const rolled = { app: 'hello', committed: state('1', null, 3), prior: state('2', '1', 2), pending: null, completed: T0 };
  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2'), T0 + 60_000).state, 'propagating', 'stale B pointer with B\'s trusted bytes');
  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2', { bytes: { ...B[2], 'a.js': 'ALTERED' } }), T0 + 60_000).state, 'fail');
  assert.equal(judgeServed(rolled, obs(P('2', '1', 2), '2'), T0 + PROPAGATION_WINDOW).state, 'fail', 'B still selected after 10 minutes');
  assert.equal(judgeServed(rolled, obs(P('1', null, 3), '1'), T0 + 60_000).state, 'pass');
});

test('established mismatches come first; unreadable is the routine exception only when nothing mismatches (r4)', () => {
  const later = T0 + PROPAGATION_WINDOW * 3;
  let r = judgeServed(base, obs(P('X', '1', 7), '2', { status: { 'a.js': 503 } }), later);
  assert.equal(r.state, 'fail', 'a foreign pointer with one asset answering 503');
  for (const [bad, down] of [['index.html', 'a.js'], ['a.js', 'index.html']]) { // whichever is read first
    r = judgeServed(base, obs(P('2', '1', 2), '2', { bytes: { ...B[2], [bad]: 'EVIL' }, status: { [down]: 503 } }), later);
    assert.equal(r.state, 'fail', `a readable byte mismatch in ${bad} with ${down} answering 503`);
  }
  r = judgeServed(base, obs(P('2', '1', 2), '2', { status: { 'a.js': 503 } }), later);
  assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
  r = judgeServed(base, { status: 200, json: { pointer: P('X', '2', 3), selected: '2' }, assets: {} }, later);
  assert.deepEqual([r.state, r.urgent], ['fail', true], 'a foreign pointer with the file list missing (r1)');
  r = judgeServed(base, { status: 200, json: { pointer: P('2', '1', 2), selected: '2' }, assets: {} }, later);
  assert.deepEqual([r.state, r.urgent], ['unreadable', false], 'a known pointer with the file list missing');
  r = judgeServed(base, { status: 503, json: null, assets: {} }, later);
  assert.deepEqual([r.state, r.urgent], ['unreadable', false]);
});

test('a checker run immediately after completion: the new pointer passes; the old one is propagating', () => {
  assert.equal(judgeServed(base, obs(P('2', '1', 2), '2'), T0).state, 'pass');
  assert.equal(judgeServed(base, obs(P('1', null, 1), '1'), T0).state, 'propagating');
  assert.equal(judgeServed(base, obs(P('2', '1', 2), '1'), T0).state, 'propagating', 'new current\'s manifest not yet visible');
});
