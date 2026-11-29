// Card C5b: register an app (design share-links refine/c5 C5-refine-design.md v4 outcomes 4, 7b, 8b). The setup below is
// C4c's (production router over two D1-faithful fakes, the real gate code over the same registry, real passkey
// verification against a software passkey), copied so this file stands alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createDashboard } from '../src/dashboard.mjs';
import { createGate } from '../src/gate-auth.mjs';
import { d1Registry } from '../src/d1-registry.mjs';
import { hashToken } from '../src/token.mjs';
import { endOf } from '../src/dash-links.mjs';
import { FakeD1 } from './fake-d1.mjs';
import { softPasskey } from './soft-authenticator.mjs';

const root = new URL('../', import.meta.url);
const ORIGIN = 'https://dash.example.test';
const GATE = 'https://gate.example.test';
const RP = 'dash.example.test';
const TEAM = 'team.example.test';
const BEN = ['ben', 'example.test'].join('@'); // built in code: no address literal is committed
const DAY = 86_400_000;

async function setup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
  const labels = new FakeD1(new URL('schema/labels.sql', root));
  const registry = new FakeD1(new URL('schema/registry.sql', root));
  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
  const pk = await softPasskey();
  labels.db.prepare('INSERT INTO passkeys (id, public_key, counter, created_at) VALUES (?, ?, 0, 1)').run(pk.id, pk.cose);
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: ORIGIN, GATE_ORIGIN: GATE,
    LABELS: labels, REGISTRY: registry };
  let clock = Date.now();
  const app = createDashboard({ keys, now: () => clock });
  const tok = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('1h').sign(privateKey);
  const responses = [];
  const call = async (path, body, { jwt = tok } = {}) => {
    const r = await app(new Request(ORIGIN + path, { method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(jwt ? { 'cf-access-jwt-assertion': jwt } : {}) } }), env);
    const text = await r.text();
    responses.push({ path, status: r.status, headers: [...r.headers], text });
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: r.status, body: json };
  };
  const act = async (kind, fields, opts) => {
    const c = await call('/api/challenge', { kind, fields }, opts);
    if (c.status !== 200) return c;
    const response = await pk.assert({ challenge: c.body.options.challenge, origin: ORIGIN, rpId: RP });
    return call('/api/act', { kind, fields, challengeId: c.body.id, response }, opts);
  };
  const gate = () => createGate({ registry: d1Registry(registry), generation: '7' }); // a fresh isolate: no cache
  const open = async (token, g = gate()) => (await g.handle(new Request(`${GATE}/a/beat-em/?s=${token}`))).status;
  const dump = (d) => JSON.stringify(d.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map(({ name }) => d.db.prepare(`SELECT * FROM "${name}"`).all()), (k, v) => (v instanceof Uint8Array ? [...v] : v));
  const tokenOf = (link) => new URL(link).searchParams.get('s');
  return { pk, labels, registry, env, call, act, gate, open, dump, tokenOf, responses, signer: privateKey, tick: (ms) => { clock += ms; } };
}

const names = (t) => t.labels.db.prepare('SELECT app, name, state FROM app_names ORDER BY app').all().map((r) => ({ ...r }));
const apps = (t) => t.registry.db.prepare('SELECT app FROM apps ORDER BY app').all().map((r) => r.app);
const openApp = async (t, app, token) => (await t.gate().handle(new Request(`${GATE}/a/${app}/?s=${token}`))).status;

test('register: the name goes to LABELS, the app to the registry, confirmed; a link can then be made for it and the gate lets it in', async () => {
  const t = await setup();
  const r = await t.act('register', { app: 'kit', name: 'Kit' });
  assert.deepEqual([r.status, r.body], [200, { ok: true, confirmed: true }]);
  assert.deepEqual(names(t), [{ app: 'kit', name: 'Kit', state: 'applied' }]);
  assert.deepEqual(apps(t), ['beat-em', 'hello', 'kit']);
  const o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: 'Kit', active: 0 });
  const m = await t.act('mint', { app: 'kit', label: 'Maya', days: 3 });
  assert.equal(await openApp(t, 'kit', t.tokenOf(m.body.link)), 302);
});

test('re-registering renames and re-applies: one row, challenge consumed, registry unchanged; after a restore it re-adds', async () => {
  const t = await setup();
  await t.act('register', { app: 'beat-em', name: 'Beat' });
  const r = await t.act('register', { app: 'beat-em', name: 'Beat 2' });
  assert.deepEqual([r.status, r.body.confirmed], [200, true]);
  assert.deepEqual(names(t), [{ app: 'beat-em', name: 'Beat 2', state: 'applied' }]);
  assert.deepEqual(apps(t), ['beat-em', 'hello']);
  assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM action_challenges WHERE used = 1').get().n, 2);
  // A restore removes the app from the registry: the page lists it, a load never re-adds it, Ben's register does.
  await t.act('register', { app: 'zed', name: 'Zed' });
  t.registry.db.exec("DELETE FROM apps WHERE app = 'zed'");
  let o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(o.apps.find((a) => a.app === 'zed'), { app: 'zed', name: 'Zed', gone: 'missing' });
  assert.ok(!apps(t).includes('zed'), 'a load never re-registers');
  assert.equal((await t.act('register', { app: 'zed', name: 'Zed' })).body.confirmed, true);
  o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(o.apps.find((a) => a.app === 'zed'), { app: 'zed', name: 'Zed', active: 0 });
});

test('a registry failure leaves "pending"; the next load applies it; a lost acknowledgement still confirms', async () => {
  const t = await setup();
  t.registry.failRun = (sql) => sql.includes('INSERT INTO apps');
  const r = await t.act('register', { app: 'kit', name: 'Kit' });
  assert.deepEqual([r.status, r.body], [200, { ok: true, confirmed: false }]);
  assert.equal(names(t)[0].state, 'pending');
  let o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: null, gone: 'not_confirmed' });
  t.registry.failRun = null;
  o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(o.apps.find((a) => a.app === 'kit'), { app: 'kit', name: 'Kit', active: 0 });
  t.labels.loseAck = true;
  const l = await t.act('register', { app: 'hello', name: 'Hello' });
  t.labels.loseAck = false;
  assert.deepEqual([l.status, l.body.ok], [200, true], 'lost acknowledgement: the claim is durable, so it is confirmed');
  assert.equal(names(t).find((n) => n.app === 'hello').state, 'applied');
});

test('a pending registration older than 10 minutes is voided, never applied; its name is not shown', async () => {
  const t = await setup();
  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('old', 'Old', 'pending', 'c', ?)").run(Date.now() - 11 * 60_000);
  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('hello', 'Hello', 'pending', 'd', ?)").run(Date.now() - 11 * 60_000);
  const o = (await t.call('/api/overview', {})).body;
  assert.deepEqual(names(t).map((n) => n.state), ['void', 'void']);
  assert.ok(!apps(t).includes('old'));
  assert.deepEqual(o.apps.find((a) => a.app === 'old'), { app: 'old', name: null, gone: 'not_confirmed' });
  assert.deepEqual(o.apps.find((a) => a.app === 'hello'), { app: 'hello', name: null, active: 0, note: 'not_confirmed' },
    'a void over an app the registry holds: short name and the not-confirmed line');
});

test('fields are checked before any challenge: bad short names and names refuse, nothing is written', async () => {
  const t = await setup();
  for (const fields of [{ app: 'Kit', name: 'Kit' }, { app: 'k t', name: 'Kit' }, { app: '', name: 'Kit' }, { app: 'k'.repeat(41), name: 'Kit' },
    { app: 'kit', name: '' }, { app: 'kit', name: '   ' }, { app: 'kit', name: 'N'.repeat(41) }, { app: 'kit', name: 'a b' }, { app: 'kit' }]) {
    assert.equal((await t.call('/api/challenge', { kind: 'register', fields })).status, 400, JSON.stringify(fields));
  }
  assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM action_challenges').get().n, 0);
  assert.deepEqual(names(t), []);
});

test('Stage C rows for register: every refusal leaves no record and no registry effect (outcome 4)', async () => {
  const t = await setup();
  const stranger = await softPasskey();
  const kind = 'register', fields = { app: 'kit', name: 'Kit' };
  const state = () => JSON.stringify(names(t)) + t.dump(t.registry);
  const before = state();
  const fresh = async () => (await t.call('/api/challenge', { kind, fields })).body;
  const sign = (c, pk = t.pk, uv = true) => pk.assert({ challenge: c.options.challenge, origin: ORIGIN, rpId: RP, uv });
  const post = (c, response, opts, f = fields) => t.call('/api/act', { kind, fields: f, challengeId: c.id, response }, opts);
  let c = await fresh();
  assert.equal((await post(c, await sign(c), { jwt: null })).status, 403, 'no Access');
  assert.equal((await post(c, undefined)).status, 403, 'no assertion');
  assert.equal((await post(c, await sign(c, stranger))).status, 403, 'foreign passkey');
  assert.equal((await post(c, await sign(c, t.pk, false))).status, 403, 'no user verification');
  assert.equal((await post(c, await sign(c), {}, { app: 'kit', name: 'Kot' })).status, 403, 'changed action');
  const other = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-2')
    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_001).setExpirationTime('1h').sign(t.signer);
  assert.equal((await post(c, await sign(c), { jwt: other })).status, 403, 'another Access session');
  t.labels.db.prepare('UPDATE action_challenges SET expires_at = ? WHERE id = ?').run(Date.now() - 1, c.id);
  assert.equal((await post(c, await sign(c))).status, 403, 'stale challenge');
  assert.equal(state(), before, 'refusals left no record');
  c = await fresh();
  const good = await sign(c);
  assert.equal((await post(c, good)).status, 200, 'accepted');
  const after = state();
  assert.equal((await post(c, good)).status, 403, 'replayed assertion');
  assert.equal(state(), after, 'the replay left no record');
});

test('M10 for the register route (7b): the name is in LABELS, the challenge action and Ben\'s responses only; never the registry, a header, a URL or a log', async () => {
  const t = await setup();
  const NAME = 'Private Name 9';
  const logs = [];
  const saved = ['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, console[k]]);
  for (const [k] of saved) console[k] = (...x) => logs.push(x.join(' '));
  try { await t.act('register', { app: 'kit', name: NAME }); await t.call('/api/overview', {}); } finally { for (const [k, f] of saved) console[k] = f; }
  assert.ok(!t.dump(t.registry).includes(NAME));
  assert.ok(t.responses.every((x) => x.headers.every(([, v]) => !v.includes(NAME))));
  assert.ok(t.responses.filter((x) => x.text.includes(NAME)).every((x) => ['/api/challenge', '/api/overview'].includes(x.path)));
  assert.deepEqual(logs, []);
});

test('Codex r1 #1: a registry write delayed past the 10-minute bound adds nothing; the next load voids it', async () => {
  const t = await setup();
  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('late', 'Late', 'pending', 'c', ?)")
    .run(Date.now() - 10 * 60_000 + 300); // 0.3 s left
  t.registry.holdRun = async (sql) => { if (sql.includes('INSERT INTO apps')) await new Promise((r) => setTimeout(r, 800)); };
  await t.call('/api/overview', {});
  t.registry.holdRun = null;
  assert.ok(!apps(t).includes('late'), 'the delayed write landed nothing');
  assert.equal(names(t)[0].state, 'pending', 'not applied');
  await t.call('/api/overview', {});
  assert.equal(names(t)[0].state, 'void');
  assert.ok(!apps(t).includes('late'));
});
