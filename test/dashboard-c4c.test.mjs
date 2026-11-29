// Card C4c: link actions -- make (shown once), cancel, pause, un-pause; journal-first, ordering fences, tombstones.
// Production router over two D1-faithful fakes (LABELS, REGISTRY), the real gate authorization code over the same
// registry, real passkey verification against a software passkey. No renew (decision 737e70f6).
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
  return { pk, labels, registry, env, call, act, gate, open, dump, tokenOf, responses, tick: (ms) => { clock += ms; } };
}

test('make a link: label only in LABELS, hash only in the registry, token in the one response; the gate lets it in', async () => {
  const t = await setup();
  const r = await t.act('mint', { app: 'beat-em', label: 'Maya', days: 14 });
  assert.equal(r.status, 200);
  assert.ok(r.body.ok && r.body.link.startsWith(`${GATE}/a/beat-em/?s=`));
  const token = t.tokenOf(r.body.link);
  assert.equal(r.body.expires, endOf(Date.now(), 14));
  assert.equal(r.body.expires % DAY, 0, 'ends at a UTC midnight');
  assert.ok(!t.dump(t.labels).includes(token) && !t.dump(t.registry).includes(token), 'no table holds the token');
  assert.ok(t.dump(t.registry).includes(await hashToken(token)));
  assert.ok(!t.dump(t.registry).includes('Maya'), 'the label never reaches the registry');
  assert.equal(t.responses.filter((x) => x.text.includes(token)).length, 1, 'the token is in exactly one dashboard response');
  assert.ok(t.responses.every((x) => x.headers.every(([, v]) => !v.includes(token))));
  assert.equal(await t.open(token), 302);
  const o = (await t.call('/api/overview', { app: 'beat-em' })).body;
  assert.deepEqual(o.links.map((l) => [l.label, l.state]), [['Maya', 'active']]);
  assert.deepEqual(o.apps, [{ app: 'beat-em', name: null, active: 1 }, { app: 'hello', name: null, active: 0 }]); // C5a adds name
});

test('a link\'s fields are checked before any challenge', async () => {
  const t = await setup();
  for (const f of [{ app: 'Beat Em', label: 'x', days: 3 }, { app: 'beat-em', label: '   ', days: 3 },
    { app: 'beat-em', label: 'a\nb', days: 3 }, { app: 'beat-em', label: 'a b', days: 3 },
    { app: 'beat-em', label: 'x'.repeat(61), days: 3 }, { app: 'beat-em', label: 'x', days: 7 },
    { app: 'beat-em', label: 'x', days: 90 }, { app: 'beat-em', label: 'x' }]) {
    assert.equal((await t.call('/api/challenge', { kind: 'mint', fields: f })).status, 400, JSON.stringify(f));
  }
  assert.equal((await t.call('/api/challenge', { kind: 'renew', fields: { link: 1, days: 3 } })).status, 400, 'no renew action');
  assert.equal((await t.act('mint', { app: 'nope', label: 'x', days: 3 })).body.ok, false, 'unregistered app: not made');
  assert.equal(t.dump(t.labels).includes('"shown"'), false);
});

test('cancel is journal-first: a failed registry write stays pending, the next load applies it, twice is harmless', async () => {
  const t = await setup();
  const token = t.tokenOf((await t.act('mint', { app: 'beat-em', label: 'Sam', days: 3 })).body.link);
  const id = t.labels.db.prepare('SELECT id FROM labels').get().id;
  t.registry.failAt = 0;
  const r = await t.act('cancel', { link: id });
  assert.deepEqual([r.status, r.body.ok, r.body.confirmed], [200, true, false], 'recorded, not confirmed');
  assert.equal((await t.call('/api/overview', { app: 'beat-em' })).body.links[0].state, 'not_confirmed');
  assert.equal(await t.open(token), 302, 'not yet switched off');
  t.registry.failAt = null;
  assert.equal((await t.call('/api/overview', { app: 'beat-em' })).body.links[0].state, 'cancelled');
  assert.equal(await t.open(token), 403);
  const before = t.dump(t.registry);
  t.labels.db.exec("UPDATE journal SET state = 'pending'"); // apply again
  await t.call('/api/overview', {});
  assert.equal(t.dump(t.registry), before, 're-applying changes nothing');
  assert.equal((await t.act('cancel', { link: id })).status, 200);
  assert.equal(t.labels.db.prepare("SELECT count(*) AS n FROM journal WHERE kind = 'cancel'").get().n, 2);
  assert.equal(await t.open(token), 403, 'a cancel is final');
});

test('a lost registry acknowledgement on cancel: committed, applied again on the next load', async () => {
  const t = await setup();
  const token = t.tokenOf((await t.act('mint', { app: 'beat-em', label: 'Ann', days: 3 })).body.link);
  t.registry.loseAck = true;
  const r = await t.act('cancel', { link: 1 });
  assert.equal(r.body.confirmed, false);
  t.registry.loseAck = false;
  assert.equal(await t.open(token), 403, 'the write had landed');
  assert.equal((await t.call('/api/overview', { app: 'beat-em' })).body.links[0].state, 'cancelled');
});

test('pause and un-pause: the gate follows; a stale pause write changes nothing', async () => {
  const t = await setup();
  const token = t.tokenOf((await t.act('mint', { app: 'beat-em', label: 'Bo', days: 3 })).body.link);
  assert.equal((await t.act('pause', {})).body.confirmed, true);
  assert.equal(await t.open(token), 503, 'paused: unavailable');
  assert.equal((await t.call('/api/overview', {})).body.paused, true);
  assert.equal((await t.act('unpause', {})).body.confirmed, true);
  assert.equal(await t.open(token), 302);
  assert.equal((await t.act('pause', {})).body.confirmed, true); // seq 3 is the newest: paused
  // An older un-pause (seq 2) arriving late, as a stalled handler would: it must not undo the newer pause.
  t.labels.db.exec("UPDATE journal SET state = 'pending' WHERE seq = 2");
  await t.call('/api/overview', {});
  assert.equal(t.registry.db.prepare('SELECT paused_all, pause_seq FROM state').get().paused_all, 1);
  assert.equal(await t.open(token), 503);
  // Reversed completion: the later pause lands first, the earlier un-pause second.
  const t2 = await setup();
  t2.registry.failAt = 0;
  await t2.act('unpause', {});
  await t2.act('pause', {});
  t2.registry.failAt = null;
  t2.labels.db.exec("UPDATE journal SET state = 'applied' WHERE seq = 1");
  await t2.call('/api/overview', {}); // applies seq 2 (pause)
  t2.labels.db.exec("UPDATE journal SET state = 'pending' WHERE seq = 1");
  await t2.call('/api/overview', {}); // now the older un-pause
  assert.equal(t2.registry.db.prepare('SELECT paused_all FROM state').get().paused_all, 1);
});

test('an abandoned mint is voided and its link cancelled; a late insert or a late "shown" changes nothing', async () => {
  const t = await setup();
  const r = await t.act('mint', { app: 'beat-em', label: 'Old', days: 3 });
  const hash = await hashToken(t.tokenOf(r.body.link));
  t.labels.db.prepare("UPDATE labels SET state = 'minting', created_at = ? WHERE token_hash = ?").run(Date.now() - 11 * 60_000, hash);
  await t.call('/api/overview', {});
  assert.equal(t.labels.db.prepare('SELECT state FROM labels').get().state, 'void');
  assert.equal(t.registry.db.prepare('SELECT revoked FROM links').get().revoked, 1);
  assert.equal(t.registry.db.prepare('SELECT count(*) AS n FROM cancelled').get().n, 1);
  t.registry.db.exec('DELETE FROM links'); // as if the mint's insert had not landed yet ...
  t.registry.db.prepare(`INSERT INTO links (token_hash, app, expires_at, revoked) SELECT ?, 'beat-em', ?, 0
    WHERE NOT EXISTS (SELECT 1 FROM cancelled WHERE token_hash = ?) ON CONFLICT(token_hash) DO NOTHING`).run(hash, Date.now() + DAY, hash);
  assert.equal(t.registry.db.prepare('SELECT count(*) AS n FROM links').get().n, 0, '... the tombstone blocks it');
  assert.equal(t.labels.db.prepare("UPDATE labels SET state = 'shown' WHERE token_hash = ? AND state = 'minting'").run(hash).changes, 0);
});

test('a mint whose row was voided while its registry write ran returns no link', async () => {
  const t = await setup();
  t.registry.hold = async () => { t.labels.db.exec("UPDATE labels SET state = 'void'"); t.registry.hold = null; };
  const r = await t.act('mint', { app: 'beat-em', label: 'Race', days: 3 });
  assert.deepEqual([r.status, r.body.ok, r.body.why, r.body.link], [200, false, 'not_made', undefined]);
  const t2 = await setup();
  t2.registry.loseAck = true;
  const r2 = await t2.act('mint', { app: 'beat-em', label: 'Lost', days: 3 });
  assert.deepEqual([r2.body.ok, r2.body.why], [false, 'not_confirmed'], 'no link is shown when the reply is lost');
  assert.equal(t2.labels.db.prepare('SELECT state FROM labels').get().state, 'minting', 'cleaned up later as abandoned');
});

test('the mint\'s own registry insert is blocked by a tombstone written while it ran', async () => {
  const t = await setup();
  t.registry.hold = async () => {
    const { token_hash } = t.labels.db.prepare("SELECT token_hash FROM labels WHERE state = 'minting'").get();
    t.registry.db.prepare('INSERT INTO cancelled (token_hash) VALUES (?)').run(token_hash);
    t.registry.hold = null;
  };
  const r = await t.act('mint', { app: 'beat-em', label: 'Blocked', days: 3 });
  assert.deepEqual([r.body.ok, r.body.why], [false, 'not_made']);
  assert.equal(t.registry.db.prepare('SELECT count(*) AS n FROM links').get().n, 0);
});

test('only a shown link can be cancelled: a voided row is refused and journals nothing', async () => {
  const t = await setup();
  await t.act('mint', { app: 'beat-em', label: 'V', days: 3 });
  t.labels.db.exec("UPDATE labels SET state = 'void'");
  assert.equal((await t.act('cancel', { link: 1 })).status, 403);
  assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM journal').get().n, 0);
});

test('ended links show as ended; cancelled links group apart', async () => {
  const t = await setup();
  await t.act('mint', { app: 'beat-em', label: 'A', days: 3 });
  await t.act('mint', { app: 'beat-em', label: 'B', days: 3 });
  await t.act('cancel', { link: 1 });
  t.tick(4 * DAY);
  const o = (await t.call('/api/overview', { app: 'beat-em' })).body;
  assert.deepEqual(o.links.map((l) => [l.label, l.state]), [['B', 'ended'], ['A', 'cancelled']]);
});

test('Stage C rows for link actions, route by route: every refusal leaves no record and no registry effect (outcome 7)', async () => {
  const t = await setup();
  await t.act('mint', { app: 'beat-em', label: 'Base', days: 3 }); // link 1, for the cancel rows
  const stranger = await softPasskey();
  const state = () => JSON.stringify([t.labels.db.prepare('SELECT * FROM labels').all(),
    t.labels.db.prepare('SELECT * FROM journal').all()]) + t.dump(t.registry); // records and registry effects
  const rows = [['mint', { app: 'beat-em', label: 'S', days: 3 }], ['cancel', { link: 1 }], ['pause', {}], ['unpause', {}]];
  for (const [kind, fields] of rows) {
    const before = state();
    const fresh = async () => (await t.call('/api/challenge', { kind, fields })).body;
    const sign = (c, pk = t.pk) => pk.assert({ challenge: c.options.challenge, origin: ORIGIN, rpId: RP });
    const post = (c, response, opts) => t.call('/api/act', { kind, fields, challengeId: c.id, response }, opts);
    let c = await fresh();
    assert.equal((await post(c, await sign(c), { jwt: null })).status, 403, `${kind}: no Access`);
    assert.equal((await post(c, undefined)).status, 403, `${kind}: no assertion`);
    assert.equal((await post(c, await sign(c, stranger))).status, 403, `${kind}: foreign passkey`);
    t.labels.db.prepare('UPDATE action_challenges SET expires_at = ? WHERE id = ?').run(Date.now() - 1, c.id);
    assert.equal((await post(c, await sign(c))).status, 403, `${kind}: stale challenge`);
    assert.equal(state(), before, `${kind}: refusals left no record`);
    c = await fresh();
    const good = await sign(c);
    assert.equal((await post(c, good)).status, 200, `${kind}: accepted`);
    const after = state();
    assert.equal((await post(c, good)).status, 403, `${kind}: replayed assertion`);
    assert.equal(state(), after, `${kind}: the replay left no record`);
  }
  assert.equal((await t.call('/api/overview', {}, { jwt: null })).status, 403, 'overview without Access');
});

test('making a link needs a valid gate origin: missing or malformed refuses, nothing is made', async () => {
  for (const origin of [undefined, '', 'http://gate.example.test', 'https://gate.example.test/path', 'not a url']) {
    const t = await setup();
    t.env.GATE_ORIGIN = origin;
    assert.equal((await t.call('/api/challenge', { kind: 'mint', fields: { app: 'beat-em', label: 'x', days: 3 } })).status, 503, String(origin));
    assert.equal(t.labels.db.prepare('SELECT count(*) AS n FROM labels').get().n, 0);
    assert.equal((await t.act('pause', {})).status, 200, 'other actions still work');
  }
});

test('a pause is never confirmed without its registry effect (missing state row)', async () => {
  const t = await setup();
  t.registry.db.exec('DELETE FROM state');
  const r = await t.act('pause', {});
  assert.deepEqual([r.status, r.body.confirmed], [200, false]);
  assert.equal(t.labels.db.prepare('SELECT state FROM journal').get().state, 'pending');
  t.registry.db.exec('INSERT INTO state (id, generation) VALUES (1, 7)');
  assert.equal((await t.call('/api/overview', {})).body.pause_confirmed, true);
  assert.equal(t.registry.db.prepare('SELECT paused_all FROM state').get().paused_all, 1);
});

test('M10: a label and a token stay where they belong (outcome 9)', async () => {
  const logs = [];
  const saved = ['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, console[k]]);
  for (const [k] of saved) console[k] = (...a) => logs.push(a.map(String).join(' '));
  try {
    const t = await setup();
    const label = `L-${crypto.randomUUID()}`;
    const r = await t.act('mint', { app: 'beat-em', label, days: 3 });
    const token = t.tokenOf(r.body.link);
    t.registry.failAt = 0; await t.act('cancel', { link: 1 }); t.registry.failAt = null; // an error path too
    await t.call('/api/overview', { app: 'beat-em' });
    const g = t.gate();
    const gateResponses = [];
    for (const u of [`/a/beat-em/?s=${token}`, '/a/beat-em/', `/a/hello/?s=${token}`]) {
      const res = await g.handle(new Request(GATE + u));
      gateResponses.push(JSON.stringify([...res.headers]) + (await res.text()));
    }
    assert.ok(!logs.join('\n').includes(label) && !logs.join('\n').includes(token), 'no log line');
    assert.ok(!t.dump(t.registry).includes(label));
    assert.ok(gateResponses.every((x) => !x.includes(label)), 'no gate response holds the label');
    for (const x of t.responses) {
      assert.ok(x.headers.every(([, v]) => !v.includes(label) && !v.includes(token)), `${x.path}: no header`);
      assert.ok(!x.path.includes(label) && !x.path.includes(token), 'no URL');
      if (x.text.includes(token)) assert.equal(x.path, '/api/act', 'the token only in the mint response');
    }
  } finally { for (const [k, f] of saved) console[k] = f; }
});
