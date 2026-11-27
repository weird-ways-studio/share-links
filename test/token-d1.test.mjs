import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { mintToken, hashToken, isToken } from '../src/token.mjs';
import { d1Registry } from '../src/d1-registry.mjs';
import { createGate } from '../src/gate-auth.mjs';

const root = new URL('../', import.meta.url);

test('tokens carry 128 random bits and hash to 64 hex characters', async () => {
  const a = mintToken();
  assert.ok(isToken(a));
  const bytes = Buffer.from(a, 'base64url');
  assert.equal(bytes.length, 16);
  assert.notEqual(mintToken(), a);
  assert.equal(await hashToken('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.ok(!isToken(a + 'A') && !isToken(a.slice(1)) && !isToken(a.slice(1) + '+') && !isToken(null));
});

// A D1-shaped shim over Node's built-in SQLite, running the real schema and the adapter's real SQL.
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema/registry.sql', root), 'utf8'));
  return {
    db,
    prepare: (sql) => ({ bind: (...args) => ({ first: async () => db.prepare(sql).get(...args) ?? null }) }),
  };
}

test('the D1 adapter maps one query to the registry contract, by hash only', async () => {
  const d1 = fakeD1();
  const reg = d1Registry(d1);
  assert.equal(await reg.read('0'.repeat(64), 'beat-em'), null, 'no state row -> null (gate fails closed)');
  d1.db.exec("INSERT INTO state (id, generation) VALUES (1, 3); INSERT INTO apps (app) VALUES ('beat-em')");
  const token = mintToken();
  const hash = await hashToken(token);
  d1.db.prepare('INSERT INTO links (token_hash, app, expires_at) VALUES (?, ?, ?)').run(hash, 'beat-em', 2_000_000_000_000);
  assert.deepEqual(await reg.read(hash, 'beat-em'), {
    state: { generation: 3, closed: 0, paused_all: 0 },
    app: { paused: 0 },
    link: { id: 1, app: 'beat-em', expires_at: 2_000_000_000_000, revoked: 0 },
  });
  assert.deepEqual(await reg.read('f'.repeat(64), 'hello'), {
    state: { generation: 3, closed: 0, paused_all: 0 }, app: null, link: null,
  });

  const gate = createGate({ registry: reg, generation: '3', now: () => 1_900_000_000_000 });
  const res = await gate.handle(new Request(`https://gate.example/a/beat-em/?s=${token}`));
  assert.equal(res.status, 302);
  const stale = createGate({ registry: reg, generation: '2', now: () => 1_900_000_000_000 });
  assert.equal((await stale.handle(new Request(`https://gate.example/a/beat-em/?s=${token}`))).status, 503);
});

test('the registry schema stores no token and no label', () => {
  const d1 = fakeD1();
  const cols = d1.db.prepare("SELECT name FROM pragma_table_info('links')").all().map((r) => r.name);
  assert.deepEqual(cols.sort(), ['app', 'expires_at', 'id', 'revoked', 'token_hash']);
  assert.throws(() => d1.db.exec("INSERT INTO apps (app) VALUES ('a'); INSERT INTO links (token_hash, app, expires_at) VALUES ('short', 'a', 1)"));
});

test('no live identifiers in source, schema, deploy templates or workflows', () => {
  for (const dir of ['src', 'schema', 'deploy', '.github/workflows', 'scripts']) {
    for (const f of readdirSync(new URL(`${dir}/`, root), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name)) {
      const body = readFileSync(new URL(`${dir}/${f}`, root), 'utf8');
      assert.doesNotMatch(body, /workers\.dev|benculbert\.com|\b[0-9a-f]{32}\b|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i, f);
    }
  }
});
