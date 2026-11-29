// Card C4b: passkeys -- first enrollment, adding a passkey, lost-phone recovery (plan 2.4; P1). Production router,
// D1-faithful fake, real @simplewebauthn/server registration and assertion verification against software passkeys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createDashboard } from '../src/dashboard.mjs';
import { FakeD1 } from './fake-d1.mjs';
import { softPasskey } from './soft-authenticator.mjs';

const root = new URL('../', import.meta.url);
const ORIGIN = 'https://dash.example.test';
const RP = 'dash.example.test';
const TEAM = 'team.example.test';
const BEN = ['ben', 'example.test'].join('@'); // built in code: no address literal is committed
const STUB = { noop: { fields: ['note'], completion: (db, claimed, f) => ({ effect: 0, statements: [
  db.prepare(`INSERT INTO noop_log (note, claim) SELECT ?, ? WHERE ${claimed.sql}`).bind(f.note, claimed.claim, ...claimed.params)],
  confirm: db.prepare('SELECT 1 FROM noop_log WHERE claim = ?').bind(claimed.claim) }) } };

async function setup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
  const db = new FakeD1(new URL('schema/labels.sql', root));
  db.db.exec('CREATE TABLE noop_log (note TEXT NOT NULL, claim TEXT NOT NULL)');
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: ORIGIN, LABELS: db };
  const app = createDashboard({ actions: STUB, keys });
  const token = (sub = 'user-1', iat = 1_700_000_000) => new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject(sub).setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(iat).setExpirationTime('1h').sign(privateKey);
  const tok = await token();
  const call = async (path, body, { jwt = tok } = {}) => {
    const r = await app(new Request(ORIGIN + path, { method: 'POST', body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(jwt ? { 'cf-access-jwt-assertion': jwt } : {}) } }), env);
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  // The whole ceremony; `code` is what Ben sets in Cloudflare (by default, the code the page showed him).
  const start = async (mode, opts) => (await call('/api/enroll/start', { mode }, opts)).body;
  const challenge = (req, opts) => call('/api/enroll/challenge', { requestId: req.id }, opts);
  const complete = (req, response, opts) => call('/api/enroll/complete', { requestId: req.id, response }, opts);
  const reg = (pk, ch, o = {}) => pk.register({ challenge: ch.body.options.challenge, origin: ORIGIN, rpId: RP, ...o });
  async function enroll(mode, pk) {
    const req = await start(mode);
    env.ENROLL_CODE = req.code;
    const ch = await challenge(req);
    assert.equal(ch.status, 200);
    return complete(req, await reg(pk, ch));
  }
  async function act(pk, note = 'hi') { // an owner action signed by pk
    const c = (await call('/api/challenge', { kind: 'noop', fields: { note } })).body;
    if (!c.ok) return { status: 400 };
    const response = await pk.assert({ challenge: c.options.challenge, origin: ORIGIN, rpId: RP });
    return call('/api/act', { kind: 'noop', fields: { note }, challengeId: c.id, response });
  }
  const count = (t) => db.db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n;
  return { db, env, call, token, start, challenge, complete, reg, enroll, act, count };
}

test('first enrollment with no passkey, then actions work; adding a second passkey keeps the first', async () => {
  const t = await setup();
  const a = await softPasskey();
  assert.equal((await t.act(a)).status, 400, 'no passkey: no action challenge');
  const r = await t.enroll('add', a);
  assert.equal(r.status, 200);
  assert.equal(t.count('passkeys'), 1);
  assert.equal((await t.act(a)).status, 200);
  const b = await softPasskey();
  assert.equal((await t.enroll('add', b)).status, 200);
  assert.equal(t.count('passkeys'), 2);
  assert.equal((await t.act(a, 'x')).status, 200);
  assert.equal((await t.act(b, 'y')).status, 200);
});

test('recovery replaces every passkey: the old one is refused, the revision rises, waiting challenges die', async () => {
  for (const waitingChallenges of [0, 3]) {
    const t = await setup();
    const old = await softPasskey();
    await t.enroll('add', old);
    for (let i = 0; i < waitingChallenges; i++) await t.call('/api/challenge', { kind: 'noop', fields: { note: 'w' } });
    const fresh = await softPasskey();
    const r = await t.enroll('recover', fresh);
    assert.equal(r.status, 200, `recovery with ${waitingChallenges} waiting challenges`);
    assert.equal(r.body.mode, 'recover');
    assert.deepEqual(t.db.db.prepare('SELECT id FROM passkeys').all().map((x) => x.id), [fresh.id]);
    assert.equal(t.db.db.prepare('SELECT cred_rev FROM meta').get().cred_rev, 1);
    assert.equal(t.count('action_challenges WHERE used = 0'), 0);
    assert.equal((await t.act(old)).status, 403, 'old passkey refused');
    assert.equal((await t.act(fresh)).status, 200);
  }
});

test('the code, the session, the request and the challenge each bind the ceremony', async () => {
  const t = await setup();
  const pk = await softPasskey();
  let req = await t.start('add');
  delete t.env.ENROLL_CODE;
  assert.equal((await t.challenge(req)).status, 403, 'no ENROLL_CODE set');
  t.env.ENROLL_CODE = req.code.replace(/^./, (c) => (c === '0' ? '1' : '0'));
  assert.equal((await t.challenge(req)).status, 403, 'wrong code');
  t.env.ENROLL_CODE = req.code;
  for (const jwt of [await t.token('user-2'), await t.token('user-1', 1_700_000_999)]) {
    assert.equal((await t.challenge(req, { jwt })).status, 403, 'another Access session');
  }
  const ch = await t.challenge(req);
  const good = await t.reg(pk, ch);
  assert.equal((await t.complete(req, good, { jwt: await t.token('user-1', 1_700_000_999) })).status, 403, 'other session at completion');
  assert.equal((await t.complete(req, await t.reg(pk, ch, { uv: false }))).status, 403, 'no user verification');
  assert.equal((await t.complete(req, await t.reg(pk, ch, { origin: 'https://evil.example' }))).status, 403, 'other origin');
  assert.equal((await t.complete(req, await t.reg(pk, ch, { type: 'webauthn.get' }))).status, 403, 'an assertion is not a registration');
  assert.equal(t.count('passkeys'), 0);
  assert.equal((await t.complete(req, good)).status, 200);
  assert.equal((await t.complete(req, good)).status, 403, 'replayed registration response');
  assert.equal((await t.challenge(req)).status, 403, 'used request');

  req = await t.start('add');
  t.env.ENROLL_CODE = req.code;
  const ch2 = await t.challenge(req);
  const older = await t.reg(await softPasskey(), ch2);
  const ch3 = await t.challenge(req); // a new challenge replaces the old one
  assert.equal((await t.complete(req, older)).status, 403, 'response to a replaced challenge');
  const second = await t.start('recover'); // a new request voids the older one
  assert.equal((await t.complete(req, await t.reg(await softPasskey(), ch3))).status, 403, 'voided request');
  t.db.db.prepare('UPDATE enroll_requests SET expires_at = ? WHERE id = ?').run(Date.now() - 1, second.id);
  t.env.ENROLL_CODE = second.code;
  assert.equal((await t.challenge(second)).status, 403, 'expired request');
  const third = await t.start('recover');
  t.env.ENROLL_CODE = third.code;
  const ch4 = await t.challenge(third);
  t.db.db.prepare('UPDATE enroll_requests SET challenge_expires = ? WHERE id = ?').run(Date.now() - 1, third.id);
  assert.equal((await t.complete(third, await t.reg(await softPasskey(), ch4))).status, 403, 'expired challenge');
  assert.equal((await t.call('/api/enroll/start', { mode: 'other' })).status, 400, 'unknown mode');
  const fourth = await t.start('add');
  t.env.ENROLL_CODE = fourth.code;
  const opts = (await t.challenge(fourth)).body.options;
  assert.deepEqual(opts.pubKeyCredParams.map((p) => p.alg), [-7, -257]);
  assert.equal(opts.authenticatorSelection.userVerification, 'required');
  assert.equal(t.count('passkeys'), 1);
});

test('the mode is fixed at the request: a body cannot turn an add into a recovery', async () => {
  const t = await setup();
  const a = await softPasskey();
  await t.enroll('add', a);
  const req = await t.start('add');
  t.env.ENROLL_CODE = req.code;
  const ch = await t.challenge(req);
  const r = await t.call('/api/enroll/complete', { requestId: req.id, mode: 'recover',
    response: await t.reg(await softPasskey(), ch) });
  assert.equal(r.body.mode, 'add');
  assert.equal(t.count('passkeys'), 2);
});

test('challenges do not cross: a registration challenge cannot sign an action, nor the reverse', async () => {
  const t = await setup();
  const pk = await softPasskey();
  await t.enroll('add', pk);
  const req = await t.start('add');
  t.env.ENROLL_CODE = req.code;
  const regCh = await t.challenge(req);
  const act = (await t.call('/api/challenge', { kind: 'noop', fields: { note: 'hi' } })).body;
  const crossed = await pk.assert({ challenge: regCh.body.options.challenge, origin: ORIGIN, rpId: RP });
  assert.equal((await t.call('/api/act', { kind: 'noop', fields: { note: 'hi' }, challengeId: act.id, response: crossed })).status, 403);
  const other = await softPasskey();
  const reverse = await other.register({ challenge: act.options.challenge, origin: ORIGIN, rpId: RP });
  assert.equal((await t.complete(req, reverse)).status, 403);
  assert.equal(t.count('passkeys'), 1);
});

test('two valid registration responses for one request: exactly one success response and one passkey', async () => {
  for (const mode of ['add', 'recover']) {
    const t = await setup();
    await t.enroll('add', await softPasskey());
    const req = await t.start(mode);
    t.env.ENROLL_CODE = req.code;
    const ch = await t.challenge(req);
    const [x, y] = [await t.reg(await softPasskey(), ch), await t.reg(await softPasskey(), ch)];
    const waiting = [];
    t.db.hold = () => new Promise((r) => { waiting.push(r); if (waiting.length === 2) { t.db.hold = null; waiting.forEach((f) => f()); } });
    const results = await Promise.all([t.complete(req, x), t.complete(req, y)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 403], mode);
    assert.equal(t.count('passkeys'), mode === 'add' ? 2 : 1, mode);
  }
});

test('faults: a failed completion leaves nothing; a lost reply after commit reports the true winner', async () => {
  for (const at of [0, 1, 2, 3, 4]) {
    const t = await setup();
    const old = await softPasskey();
    await t.enroll('add', old);
    const req = await t.start('recover');
    t.env.ENROLL_CODE = req.code;
    const ch = await t.challenge(req);
    const fresh = await softPasskey();
    t.db.failAt = at;
    assert.equal((await t.complete(req, await t.reg(fresh, ch))).status, 403, `fault at ${at}`);
    assert.deepEqual(t.db.db.prepare('SELECT id FROM passkeys').all().map((x) => x.id), [old.id], `nothing partial (${at})`);
    assert.equal(t.db.db.prepare('SELECT cred_rev FROM meta').get().cred_rev, 0);
    assert.equal(t.db.db.prepare('SELECT state FROM enroll_requests WHERE id = ?').get(req.id).state, 'waiting');
  }
  for (const mode of ['add', 'recover']) {
    const t = await setup();
    await t.enroll('add', await softPasskey());
    const req = await t.start(mode);
    t.env.ENROLL_CODE = req.code;
    const ch = await t.challenge(req);
    t.db.loseAck = true;
    assert.equal((await t.complete(req, await t.reg(await softPasskey(), ch))).status, 200, `${mode}: read-back says so`);
    assert.equal(t.count('passkeys'), mode === 'add' ? 2 : 1);
  }
});

test('Stage C rows for enrollment routes: negatives refused, positives accepted (outcome 7)', async () => {
  const t = await setup();
  assert.equal((await t.call('/api/enroll/start', { mode: 'add' }, { jwt: null })).status, 403, 'start without Access');
  const req = await t.start('add');
  assert.ok(req.ok, 'start with Access and no assertion: accepted (first enrollment needs none)');
  assert.equal((await t.challenge(req, { jwt: null })).status, 403, 'challenge without Access');
  assert.equal((await t.challenge(req)).status, 403, 'challenge with Access but no code set in Cloudflare');
  t.env.ENROLL_CODE = req.code;
  const ch = await t.challenge(req);
  assert.equal(ch.status, 200, 'challenge with the code: accepted');
  const resp = await t.reg(await softPasskey(), ch);
  assert.equal((await t.complete(req, resp, { jwt: null })).status, 403, 'completion without Access');
  assert.equal((await t.complete(req, resp)).status, 200, 'completion: accepted');
});
