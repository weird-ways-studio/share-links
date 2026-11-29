// Card C4, part C4a: who is Ben (Access check) and the owner-action primitive (one fresh passkey assertion over
// the exact action, consumed once). Drives the production router over a D1-faithful fake and the real
// @simplewebauthn/server verification against a software passkey. Design: docs/reviews/C4-refine-design.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createDashboard } from '../src/dashboard.mjs';
import { FakeD1 } from './fake-d1.mjs';
import { softPasskey } from './soft-authenticator.mjs';

const root = new URL('../', import.meta.url);
const ORIGIN = 'https://dash.example.test';
const TEAM = 'team.example.test';
// Fake addresses built in code, so no address literal is committed (history scan rule).
const at = (user) => [user, 'example.test'].join('@');
const BEN = at('ben');
const env0 = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: ORIGIN };

// The stub action: one row in a test-only table, conditional on the claim (the shape every real action follows).
// A note of 'skip' makes the effect match no row (a legal zero-row statement), to prove that is never success.
const STUB = { noop: { fields: ['note'], completion: (db, claimed, f) => ({ effect: 0, statements: [
  db.prepare(`INSERT INTO noop_log (note, claim) SELECT ?, ? WHERE ${claimed.sql} AND ? <> 'skip'`)
    .bind(f.note, claimed.claim, ...claimed.params, f.note)],
  confirm: db.prepare('SELECT 1 FROM noop_log WHERE claim = ?').bind(claimed.claim) }) } };

async function setup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const db = new FakeD1(new URL('schema/labels.sql', root));
  db.db.exec('CREATE TABLE noop_log (note TEXT NOT NULL, claim TEXT NOT NULL)');
  const pk = await softPasskey();
  db.db.prepare('INSERT INTO passkeys (id, public_key, counter, created_at) VALUES (?, ?, 0, 1)').run(pk.id, pk.cose);
  let clock = Date.now();
  const app = createDashboard({ actions: STUB, keys, now: () => clock });
  const env = { ...env0, LABELS: db };
  const token = (claims = {}, { key = privateKey, iss = `https://${TEAM}`, aud = 'aud-1', exp = '1h', iat } = {}) => {
    const j = new SignJWT({ email: BEN, ...claims }).setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject(claims.sub ?? 'user-1').setIssuer(iss).setAudience(aud).setExpirationTime(exp);
    return (iat === undefined ? j.setIssuedAt() : j.setIssuedAt(iat)).sign(key);
  };
  const tok = await token({}, { iat: 1_700_000_000 });
  const call = (path, body, { jwt = tok, origin = ORIGIN, method = 'POST' } = {}) => app(new Request(ORIGIN + path, {
    method, headers: { 'content-type': 'application/json', ...(jwt ? { 'cf-access-jwt-assertion': jwt } : {}),
      ...(origin ? { origin } : {}) }, body: method === 'POST' ? JSON.stringify(body) : undefined }), env);
  const challenge = async (fields = { note: 'hi' }, opts) => (await call('/api/challenge', { kind: 'noop', fields }, opts)).json();
  const sign = (c, o = {}) => pk.assert({ challenge: c.options.challenge, origin: ORIGIN, rpId: 'dash.example.test', ...o });
  const act = async (c, response, fields = { note: 'hi' }, opts) =>
    call('/api/act', { kind: 'noop', fields, challengeId: c.id, response }, opts);
  const rows = () => db.db.prepare('SELECT count(*) AS n FROM noop_log').get().n;
  return { db, env, app, pk, token, tok, call, challenge, sign, act, rows, otherKey: (await generateKeyPair('RS256')).privateKey,
    tick: (ms) => { clock += ms; } };
}

test('Access: every request is refused without a valid token for Ben (outcome 1)', async () => {
  const t = await setup();
  const cases = {
    none: null,
    badSignature: await t.token({}, { key: t.otherKey }),
    wrongIssuer: await t.token({}, { iss: 'https://other.example.test' }),
    wrongAudience: await t.token({}, { aud: 'aud-2' }),
    expired: await t.token({}, { exp: Math.floor(Date.now() / 1000) - 60 }),
    otherEmail: await t.token({ email: at('someone') }),
  };
  for (const [name, jwt] of Object.entries(cases)) {
    const r = await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } }, { jwt });
    assert.equal(r.status, 403, name);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } }, { origin: null })).status, 403);
  assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } })).status, 200, 'good token accepted');
  for (const missing of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'OWNER_EMAIL']) {
    const env = { ...t.env, [missing]: '' };
    const r = await createDashboard({ actions: STUB })(new Request(ORIGIN + '/api/challenge', { method: 'POST' }), env);
    assert.equal(r.status, 403, missing);
  }
  const bad = await createDashboard({ actions: STUB })(new Request(ORIGIN + '/'), { ...t.env, DASHBOARD_ORIGIN: 'http://x' });
  assert.equal(bad.status, 503);
});

test('an owner action needs a fresh UV assertion over exactly that action, used once (outcome 3)', async () => {
  const t = await setup();
  const c = await t.challenge();
  assert.equal(c.options.userVerification, 'required');
  assert.equal(c.action, '["noop","hi"]');
  const resp = await t.sign(c);
  assert.equal((await t.act(c, resp)).status, 200);
  assert.equal(t.rows(), 1);
  assert.equal((await t.act(c, resp)).status, 403, 'replay refused');
  assert.equal(t.rows(), 1);

  const c2 = await t.challenge();
  assert.equal((await t.act(c2, await t.sign(c2), { note: 'other' })).status, 403, 'changed field');
  assert.equal((await t.call('/api/act', { kind: 'noop', fields: { note: 'hi', x: 1 }, challengeId: c2.id,
    response: await t.sign(c2) })).status, 403, 'extra field');
  assert.equal((await t.act(c2, await t.sign(c2, { uv: false }))).status, 403, 'no user verification');
  assert.equal((await t.act(c2, await t.sign(c2, { origin: 'https://evil.example' }))).status, 403, 'other origin in assertion');
  assert.equal((await t.act(c2, await t.sign(c2, { rpId: 'evil.example' }))).status, 403, 'other relying party');
  const other = await t.token({ sub: 'user-1' }, { iat: 1_700_000_500 });
  assert.equal((await t.act(c2, await t.sign(c2), { note: 'hi' }, { jwt: other })).status, 403, 'another Access session');
  const stranger = await softPasskey();
  assert.equal((await t.act(c2, await stranger.assert({ challenge: c2.options.challenge, origin: ORIGIN,
    rpId: 'dash.example.test' }))).status, 403, 'unknown passkey');
  assert.equal(t.rows(), 1);
  assert.equal((await t.act(c2, await t.sign(c2))).status, 200, 'the refusals did not consume the challenge');

  const c3 = await t.challenge();
  t.tick(120_001);
  assert.equal((await t.act(c3, await t.sign(c3))).status, 403, 'expired');
  assert.equal((await t.call('/api/challenge', { kind: 'nope', fields: {} })).status, 400, 'unknown action kind');
});

test('two concurrent submissions of one assertion: exactly one succeeds', async () => {
  const t = await setup();
  const c = await t.challenge();
  const resp = await t.sign(c);
  let waiting = [];
  t.db.hold = () => new Promise((r) => { waiting.push(r); if (waiting.length === 2) waiting.forEach((f) => f()); });
  const [a, b] = await Promise.all([t.act(c, resp), t.act(c, resp)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 403]);
  assert.equal(t.rows(), 1);
});

test('recovery interleaved with an action: a passkey removed or a revision raised before commit is refused', async () => {
  for (const change of ['DELETE FROM passkeys', 'UPDATE meta SET cred_rev = cred_rev + 1']) {
    const t = await setup();
    const c = await t.challenge();
    const resp = await t.sign(c);
    t.db.hold = async () => { t.db.db.exec(change); t.db.hold = null; }; // lands after verification, before commit
    assert.equal((await t.act(c, resp)).status, 403, change);
    assert.equal(t.rows(), 0);
  }
  const t = await setup();
  const c = await t.challenge();
  assert.equal((await t.act(c, await t.sign(c))).status, 200);
  t.db.db.exec('UPDATE meta SET cred_rev = cred_rev + 1');
  assert.equal(t.rows(), 1, 'an action committed before recovery stands');
  const ch = t.db.db.prepare('SELECT used, claim, committed_at, action FROM action_challenges WHERE id = ?').get(c.id);
  assert.equal(ch.used, 1);
  assert.ok(ch.claim && ch.committed_at, 'the consumed challenge is the record');
  assert.equal(ch.action, '["noop","hi"]');
});

test('faults: a failed batch leaves nothing and the challenge reusable; a lost acknowledgement reports the truth', async () => {
  for (const at of [0, 1, 2]) {
    const t = await setup();
    const c = await t.challenge();
    const resp = await t.sign(c);
    t.db.failAt = at;
    assert.equal((await t.act(c, resp)).status, 403, `fault at ${at}`);
    assert.equal(t.rows(), 0);
    assert.equal(t.db.db.prepare('SELECT used FROM action_challenges WHERE id = ?').get(c.id).used, 0);
    t.db.failAt = null;
    assert.equal((await t.act(c, await t.sign(c))).status, 200);
  }
  const t = await setup();
  const c = await t.challenge();
  t.db.loseAck = true;
  assert.equal((await t.act(c, await t.sign(c))).status, 200, 'committed: read-back finds our claim');
  assert.equal(t.rows(), 1);
});

test('expiry is judged at commit by the database clock: a submission stalled past expiry is refused', async () => {
  const t = await setup();
  const c = await t.challenge();
  const resp = await t.sign(c);
  t.db.hold = async () => { // the request passed every early check; the challenge expires before its batch runs
    t.db.db.prepare('UPDATE action_challenges SET expires_at = ? WHERE id = ?').run(Date.now() - 1, c.id);
    t.db.hold = null;
  };
  assert.equal((await t.act(c, resp)).status, 403);
  assert.equal(t.rows(), 0);
  assert.equal(t.db.db.prepare('SELECT used FROM action_challenges WHERE id = ?').get(c.id).used, 0);
});

test('a completion effect that matches no row is never success, with or without the acknowledgement', async () => {
  for (const loseAck of [false, true]) {
    const t = await setup();
    const c = await t.challenge({ note: 'skip' });
    t.db.loseAck = loseAck;
    assert.equal((await t.act(c, await t.sign(c), { note: 'skip' })).status, 403, `loseAck ${loseAck}`);
    assert.equal(t.rows(), 0);
  }
});

test('Stage C rows for owner actions: negatives refused, positive accepted (outcome 7)', async () => {
  const t = await setup();
  const c = await t.challenge();
  const resp = await t.sign(c);
  assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'hi' } }, { jwt: null })).status, 403);
  assert.equal((await t.act(c, resp, { note: 'hi' }, { jwt: null })).status, 403, 'no Access');
  assert.equal((await t.act(c, undefined)).status, 403, 'Access but no assertion');
  assert.equal((await t.act(c, { ...resp, response: { ...resp.response, signature: resp.response.authenticatorData } })).status, 403,
    'forged assertion');
  assert.equal((await t.act(c, resp)).status, 200, 'positive case');
  t.db.db.exec('DELETE FROM passkeys');
  assert.equal((await t.call('/api/challenge', { kind: 'noop', fields: { note: 'hi' } })).status, 400, 'no passkey on file');
});

test('responses carry the dashboard headers; only the three page paths answer GET (card C4e)', async () => {
  const t = await setup();
  const r = await t.call('/api/challenge', { kind: 'noop', fields: { note: 'x' } });
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'; script-src 'self'/);
  assert.equal(r.headers.get('x-robots-tag'), 'noindex');
  assert.equal((await t.call('/nope', null, { method: 'GET' })).status, 404);
  assert.equal((await t.call('/', null, { method: 'GET' })).status, 200);
  assert.equal((await t.call('/', null, { method: 'GET', jwt: null })).status, 403, 'pages need Access too');
});

test('the gate bundle imports neither dashboard dependency (outcome 11)', () => {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, spec] of readFileSync(new URL(file, root), 'utf8').matchAll(/^import[^'"]*['"]([^'"]+)['"]/gm)) {
      assert.ok(spec.startsWith('./'), `${file} imports ${spec}`);
      walk(new URL(spec, new URL(file, root)).pathname.slice(new URL(root).pathname.length));
    }
  };
  walk('src/index.mjs');
  assert.ok(seen.has('src/gate.mjs') && !seen.has('src/dashboard.mjs'));
});
