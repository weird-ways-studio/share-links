import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { d1Stats, utcDay } from '../src/stats.mjs';

const root = new URL('../', import.meta.url);

// A D1-shaped shim over Node's built-in SQLite running the real stats schema and the adapter's real SQL.
// run() resolves on a later tick, so concurrent writes interleave like independent requests.
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema/stats.sql', root), 'utf8'));
  return {
    db,
    prepare: (sql) => ({ bind: (...args) => ({ run: () => new Promise((r) => setImmediate(() => r(db.prepare(sql).run(...args)))) }) }),
  };
}
const row = (d1, id, day) => d1.db.prepare('SELECT opens, previews, last_seen FROM counts WHERE link_id = ? AND day = ?').get(id, day);

test('the stats schema holds only link row id, UTC day, counts, last seen and gap days (M6 ii)', () => {
  const d1 = fakeD1();
  const cols = (t) => d1.db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((r) => r.name).sort();
  assert.deepEqual(d1.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name).sort(), ['counts', 'gaps']);
  assert.deepEqual(cols('counts'), ['day', 'last_seen', 'link_id', 'opens', 'previews']);
  assert.deepEqual(cols('gaps'), ['day']);
});

test('concurrent opens are all counted; last seen is the latest open even when an older write finishes last', async () => {
  const d1 = fakeD1();
  const s = d1Stats(d1);
  await Promise.all(Array.from({ length: 50 }, (_, i) => s.add(3, '2027-01-10', 'open', 1000 + i)));
  assert.deepEqual({ ...row(d1, 3, '2027-01-10') }, { opens: 50, previews: 0, last_seen: 1049 });
  await s.add(3, '2027-01-10', 'open', 5000);
  await s.add(3, '2027-01-10', 'open', 4000); // older event, written after
  assert.equal(row(d1, 3, '2027-01-10').last_seen, 5000);
});

test('previews are counted apart and never set last seen; gaps are per UTC day and idempotent', async () => {
  const d1 = fakeD1();
  const s = d1Stats(d1);
  await s.add(4, '2027-01-11', 'preview', 7000);
  assert.deepEqual({ ...row(d1, 4, '2027-01-11') }, { opens: 0, previews: 1, last_seen: null });
  await s.add(4, '2027-01-11', 'open', 8000);
  await s.add(4, '2027-01-11', 'preview', 9000);
  assert.deepEqual({ ...row(d1, 4, '2027-01-11') }, { opens: 1, previews: 2, last_seen: 8000 });
  await s.gap('2027-01-11'); await s.gap('2027-01-11');
  assert.equal(d1.db.prepare('SELECT count(*) AS n FROM gaps').get().n, 1);
});

test('days are UTC calendar days', () => {
  assert.equal(utcDay(Date.UTC(2027, 0, 10, 23, 59, 59, 999)), '2027-01-10');
  assert.equal(utcDay(Date.UTC(2027, 0, 11)), '2027-01-11');
});

test('nothing in the gate code reads app-sent data into stats: no body, query or app header reaches a write', () => {
  const src = readFileSync(new URL('src/stats.mjs', root), 'utf8');
  assert.doesNotMatch(src, /\.body|\.json\(|\.text\(|searchParams|formData/);
  // Every module the gate Worker loads (its import graph from src/index.mjs); the dashboard (card C4) handles
  // labels by design and is not part of the gate bundle (test/dashboard-c4a.test.mjs proves the graph).
  const gate = new Set();
  const walk = (f) => {
    if (gate.has(f)) return;
    gate.add(f);
    const code = readFileSync(new URL(`src/${f}`, root), 'utf8');
    for (const [, spec] of code.matchAll(/^import[^'"]*['"]\.\/([^'"]+)['"]/gm)) walk(spec);
  };
  walk('index.mjs');
  assert.ok(gate.size >= 5 && readdirSync(new URL('src/', root)).filter((f) => !f.startsWith('dash')).every((f) => gate.has(f) || f === 'inert.mjs'));
  for (const f of gate) {
    const code = readFileSync(new URL(`src/${f}`, root), 'utf8').replace(/\/\/.*$/gm, ''); // comments may say what is excluded
    assert.doesNotMatch(code, /label/i, `${f} handles labels (tension b)`);
  }
});
