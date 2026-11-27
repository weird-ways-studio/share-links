// Card C2: the Wrangler config renderer and the inert Worker (REFINE-C2.md items 3 and 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render } from '../scripts/render-wrangler.mjs';
import inert, { INERT_BODY, INERT_HEADERS } from '../src/inert.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../deploy/${f}`, import.meta.url), 'utf8'));
const TEMPLATES = Object.fromEntries(['gate.inert', 'gate.real', 'dashboard.inert'].map((t) => [t, read(`${t}.json`)]));
// Fake values of the right shapes, built in code so no id-shaped literal is committed (history scan rule e).
const fakeUuid = (n) => ['0'.repeat(8), '0000', '4000', '8000', String(n).padStart(12, '0')].join('-');
const ENV = {
  CF_ACCOUNT_ID: '0'.repeat(32), GATE_WORKER_NAME: 'test-gate', DASHBOARD_WORKER_NAME: 'test-dash',
  REGISTRY_D1_ID: fakeUuid(1), STATS_D1_ID: fakeUuid(2),
  RELEASES_KV_ID: '1'.repeat(32), REGISTRY_GENERATION: '7',
};
const INERT = { gate: 'inert', dashboard: 'inert' };
const go = (o = {}) => render({ modes: INERT, templates: TEMPLATES, env: ENV, ...o });
const refused = (o, re) => assert.throws(() => go(o), re);
const BINDING_KEYS = ['d1_databases', 'kv_namespaces', 'r2_buckets', 'services', 'durable_objects', 'queues', 'ai',
  'assets', 'routes', 'route', 'triggers', 'vars', 'vectorize', 'hyperdrive', 'browser', 'analytics_engine_datasets'];

test('the committed mode is inert for both Workers', () => {
  assert.deepEqual(read('mode.json'), INERT);
});

test('inert configs render with no binding of any kind, no preview URLs, observability and logpush off', () => {
  const out = go();
  for (const w of ['gate', 'dashboard']) {
    const c = out[w];
    assert.equal(c.main, '../../src/inert.mjs');
    for (const k of BINDING_KEYS) assert.equal(k in c, false, `${w}: ${k}`);
    assert.equal(c.preview_urls, false); assert.equal(c.workers_dev, true); assert.equal(c.logpush, false);
    assert.deepEqual(c.observability, { enabled: false });
    assert.equal(c.account_id, ENV.CF_ACCOUNT_ID);
  }
  assert.equal(out.gate.name, 'test-gate'); assert.equal(out.dashboard.name, 'test-dash');
});

test('inert refuses every extra key: any binding type, assets, routes, vars', () => {
  for (const k of BINDING_KEYS) {
    const tpl = { ...TEMPLATES['gate.inert'], [k]: [] };
    refused({ templates: { ...TEMPLATES, 'gate.inert': tpl } }, new RegExp(`outside its allowlist: ${k}`));
  }
});

test('the real gate renders exactly REGISTRY, STATS, RELEASES and REGISTRY_GENERATION', () => {
  const c = go({ modes: { gate: 'real', dashboard: 'inert' } }).gate;
  assert.equal(c.main, '../../src/index.mjs');
  assert.deepEqual(c.d1_databases.map((d) => [d.binding, d.database_id]),
    [['REGISTRY', ENV.REGISTRY_D1_ID], ['STATS', ENV.STATS_D1_ID]]);
  assert.deepEqual(c.kv_namespaces, [{ binding: 'RELEASES', id: ENV.RELEASES_KV_ID }]);
  assert.deepEqual(c.vars, { REGISTRY_GENERATION: '7' });
  const extra = { ...TEMPLATES['gate.real'], services: [] };
  assert.throws(() => go({ modes: { gate: 'real', dashboard: 'inert' }, templates: { ...TEMPLATES, 'gate.real': extra } }),
    /outside its allowlist: services/);
  const moreKv = { ...TEMPLATES['gate.real'], kv_namespaces: [...TEMPLATES['gate.real'].kv_namespaces, { binding: 'X', id: 'y' }] };
  assert.throws(() => go({ modes: { gate: 'real', dashboard: 'inert' }, templates: { ...TEMPLATES, 'gate.real': moreKv } }),
    /exactly RELEASES/);
});

test('the dashboard cannot be real until C4, and modes must be exactly gate and dashboard, inert or real', () => {
  refused({ modes: { gate: 'inert', dashboard: 'real' } }, /card C4/);
  refused({ modes: { gate: 'live', dashboard: 'inert' } }, /"inert" or "real"/);
  refused({ modes: { gate: 'inert' } }, /exactly gate and dashboard/);
  refused({ modes: { gate: 'inert', dashboard: 'inert', extra: 'inert' } }, /exactly gate and dashboard/);
});

test('missing, empty and malformed values are refused; the error never contains the value', () => {
  refused({ env: { ...ENV, CF_ACCOUNT_ID: undefined } }, /CF_ACCOUNT_ID is not set/);
  refused({ env: { ...ENV, GATE_WORKER_NAME: '' } }, /GATE_WORKER_NAME is not set/);
  const bad = { CF_ACCOUNT_ID: 'ABCDEF'.padEnd(32, '0'), GATE_WORKER_NAME: 'Gate', DASHBOARD_WORKER_NAME: 'x"y' };
  for (const [k, v] of Object.entries(bad)) {
    try { go({ env: { ...ENV, [k]: v } }); assert.fail(k); } catch (e) {
      assert.match(e.message, new RegExp(`${k} is malformed`)); assert.equal(e.message.includes(v), false);
    }
  }
  for (const [k, v] of [['REGISTRY_D1_ID', 'not-a-uuid'], ['RELEASES_KV_ID', 'z'.repeat(32)], ['REGISTRY_GENERATION', '0']]) {
    assert.throws(() => go({ modes: { gate: 'real', dashboard: 'inert' }, env: { ...ENV, [k]: v } }), new RegExp(`${k} is malformed`));
  }
  refused({ env: { ...ENV, DASHBOARD_WORKER_NAME: ENV.GATE_WORKER_NAME } }, /different names/);
});

test('unknown and leftover placeholders are refused; values cannot change the structure', () => {
  const unknown = { ...TEMPLATES['gate.inert'], compatibility_date: '${SOMETHING}' };
  refused({ templates: { ...TEMPLATES, 'gate.inert': unknown } }, /unknown placeholder/);
  const half = { ...TEMPLATES['gate.inert'], compatibility_date: '${CF_ACCOUNT_ID' };
  refused({ templates: { ...TEMPLATES, 'gate.inert': half } }, /left after rendering/);
  const wrongMain = { ...TEMPLATES['gate.inert'], main: '../../src/index.mjs' };
  refused({ templates: { ...TEMPLATES, 'gate.inert': wrongMain } }, /must run/);
  const preview = { ...TEMPLATES['gate.inert'], preview_urls: true };
  refused({ templates: { ...TEMPLATES, 'gate.inert': preview } }, /preview/);
});

test('the inert Worker answers every method and path with the fixed 404 and header set', async () => {
  for (const [m, p] of [['GET', '/'], ['POST', '/a/x/?s=abc'], ['HEAD', '/admin'], ['PUT', '/a/b/v/1/x.js'], ['OPTIONS', '*']]) {
    const res = await inert.fetch(new Request(`https://inert.test${p === '*' ? '/' : p}`, { method: m, body: m === 'POST' || m === 'PUT' ? 'x' : undefined }), {}, {});
    assert.equal(res.status, 404, `${m} ${p}`);
    assert.equal(await res.text(), INERT_BODY);
    assert.deepEqual(Object.fromEntries(res.headers), INERT_HEADERS);
  }
});
