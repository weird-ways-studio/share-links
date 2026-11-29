// Card C6: the release writer (C6-refine-design.md items 3-8) against a fake KV REST store with failure injection,
// stale and cached-negative reads; real flock(1) locks in a throwaway state directory; a fake clock.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWriter, DEADLINE } from '../scripts/publish/writer.mjs';
import { writeLedger, DAILY, BudgetError } from '../scripts/publish/ledger.mjs';
import { kvApi, lock, redactor } from '../scripts/publish/kv.mjs';
import { canonicalManifest } from '../scripts/publish/freeze.mjs';
import { createServe } from '../src/serve.mjs';
import { EventualKV } from './fake-kv.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
class Crash extends Error {}
// The central store as the REST API shows it, with hooks: before(key) throws before storing (failed request);
// after(key) throws after storing (lost response); stale(key) returns a value to show instead (stale or negative read).
class FakeKV {
  constructor() { this.m = new Map(); this.puts = []; this.before = () => {}; this.after = () => {}; this.stale = () => undefined; this.mirror = null; }
  async get(key) { const s = this.stale(key); if (s !== undefined) return s; return this.m.has(key) ? Buffer.from(this.m.get(key)) : null; }
  async put(key, bytes) {
    this.before(key);
    this.m.set(key, Buffer.from(bytes)); this.puts.push(key); this.mirror?.(key, Buffer.from(bytes));
    this.after(key);
  }
}

let root, state, kv, clock, sleeps, w, ledgerOpts;
const now = () => clock;
const sleep = async (ms) => { sleeps.push(ms); clock += ms; };
const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); return lock(f, spawn); };
const mk = () => createWriter({ state, kv, reserve: writeLedger(ledgerOpts), lock: lk, now, sleep });
const ptr = () => JSON.parse(kv.m.get('app/hello/pointer'));
const rec = () => JSON.parse(fs.readFileSync(path.join(state, 'record/hello.json'), 'utf8'));
// A frozen release as C6a leaves it: files in <state>/frozen/<app>/<version>/ and a version ledger line.
function release(version, files, app = 'hello') {
  const dir = path.join(state, 'frozen', app, version);
  const digests = {};
  for (const [p, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), c);
    digests[p] = { sha256: sha(Buffer.from(c)), size: Buffer.byteLength(c) };
  }
  const created = 1_700_000_000_000 + Number(version) * 1000;
  const manifest = canonicalManifest(version, created, digests);
  fs.mkdirSync(path.join(state, 'versions'), { recursive: true });
  const commit = sha(`commit ${version}`).slice(0, 40);
  fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify({ version, commit, tree: `t${version}`, manifest_sha256: sha(manifest) })}\n`);
  return { app, version, commit, created, files: digests, manifest, dir };
}
const files = (v) => ({ 'index.html': `<script src="a.js"></script>${v}`, 'a.js': `v${v}`, 'img/x.png': 'PNG' });

beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'c6-'));
  state = path.join(root, 'state');
  kv = new FakeKV(); clock = Date.UTC(2027, 0, 10, 12); sleeps = [];
  ledgerOpts = { state, lock: lk, now, sleep };
  w = mk();
  assert.equal((await w.init('hello')).result, 'completed');
});

test('publish writes blobs, then the manifest, then the pointer; the record holds the trusted state', async () => {
  const r1 = release('1', files(1));
  assert.deepEqual(await w.publish(r1), { result: 'completed', version: '1', seq: 1 });
  assert.equal(kv.puts.at(-1), 'app/hello/pointer');
  assert.equal(kv.puts.at(-2), 'app/hello/v/1');
  assert.equal(kv.puts.filter((k) => k.startsWith('blob/')).length, 3);
  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });
  assert.equal(JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).count, kv.puts.length, 'every write, the pointer too, was reserved');
  assert.equal(kv.m.get('app/hello/v/1').toString(), r1.manifest);
  const r = rec();
  assert.equal(r.pending, null); assert.equal(r.prior, null);
  assert.deepEqual(r.committed.current, { version: '1', files: r1.files, commit: r1.commit, created: r1.created });
  const r2 = release('2', { ...files(2), 'img/x.png': 'PNG' }); // shares a blob with 1
  kv.puts = [];
  assert.deepEqual(await w.publish(r2), { result: 'completed', version: '2', seq: 2 });
  assert.equal(kv.puts.filter((k) => k.startsWith('blob/')).length, 2, 'the shared blob is not written again');
  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 2 });
  assert.equal(rec().prior.current.version, '1');
  assert.equal((await w.publish(r2)).reason, 'already current');
});

test('rollback points to previous with previous null, never naming the bad version', async () => {
  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
  assert.equal((await w.rollback('hello')).result, 'completed');
  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 3 });
  assert.equal(rec().prior.current.version, '2', 'the prior state keeps the bad version\'s trusted snapshot');
  assert.match((await w.rollback('hello')).reason, /no previous release/);
});

test('rollback refuses, writing nothing, when the previous release is not complete in the store', async () => {
  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
  kv.m.delete(`blob/${sha(Buffer.from('v1'))}`); kv.puts = [];
  const r = await w.rollback('hello');
  assert.equal(r.result, 'refused'); assert.match(r.reason, /not complete in the store/);
  assert.deepEqual(kv.puts, []);
});

test('a failure at every upload step writes no pointer, leaves no pending, and a rerun completes without duplicates', async () => {
  const r1 = release('1', files(1));
  const keys = [...new Set(Object.values(r1.files).map((f) => `blob/${f.sha256}`)), 'app/hello/v/1'];
  for (const k of keys) {
    kv = new FakeKV(); w = mk(); fs.rmSync(path.join(state, 'record'), { recursive: true }); await w.init('hello');
    kv.before = (key) => { if (key === k) throw new Error('503'); };
    const r = await w.publish(r1);
    assert.equal(r.result, 'refused', k);
    assert.equal(kv.m.has('app/hello/pointer'), false, `pointer written after a failure at ${k}`);
    assert.equal(rec().pending, null);
    kv.before = () => {}; const before = new Set(kv.puts); kv.puts = [];
    assert.equal((await w.publish(r1)).result, 'completed');
    assert.ok(kv.puts.every((p) => !before.has(p) || p === 'app/hello/pointer'), 'nothing written twice');
  }
});

test('a read-back that stays missing past the deadline ends upload-uncertain with no pointer write', async () => {
  const r1 = release('1', files(1));
  kv.stale = (key) => (key.startsWith('blob/') ? null : undefined);
  const r = await w.publish(r1);
  assert.equal(r.result, 'upload-uncertain');
  assert.equal(kv.m.has('app/hello/pointer'), false); assert.equal(rec().pending, null);
  assert.ok(sleeps.reduce((a, b) => a + b, 0) <= DEADLINE);
  kv.stale = () => undefined;
  assert.equal((await w.publish(r1)).result, 'completed');
});

test('visible conflicting bytes refuse as tamper; a conflict hidden by a stale miss ends with the trusted bytes', async () => {
  const r1 = release('1', files(1));
  kv.m.set('app/hello/v/1', Buffer.from('{"forged":true}'));
  let r = await w.publish(r1);
  assert.equal(r.result, 'refused'); assert.match(r.reason, /possible tamper/);
  assert.equal(kv.m.get('app/hello/v/1').toString(), '{"forged":true}', 'never overwritten when seen');
  let hide = true;
  kv.stale = (key) => (key === 'app/hello/v/1' && hide ? (hide = false, null) : undefined);
  r = await w.publish(r1);
  assert.equal(r.result, 'completed');
  assert.equal(kv.m.get('app/hello/v/1').toString(), r1.manifest, 'only the trusted value is ever written');
});

test('lost pointer response, failed pointer read-back, and death before the record update all reconcile to the same record', async () => {
  const r1 = release('1', files(1)); await w.publish(r1);
  const r2 = release('2', files(2));
  const expected = async () => { kv.after = () => {}; kv.stale = () => undefined; kv.before = () => {}; };
  const cases = {
    lost: () => { kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost'); }; },
    readback: () => { kv.stale = (k) => (k === 'app/hello/pointer' ? Buffer.from(JSON.stringify({ current: '1', previous: null, seq: 1 })) : undefined); },
    death: () => { kv.after = (k) => { if (k === 'app/hello/pointer') throw new Crash('process died'); }; },
  };
  const snap = fs.cpSync.bind(fs);
  const base = path.join(root, 'base'); snap(state, base, { recursive: true }); const baseKv = new Map(kv.m);
  let final = null;
  for (const [name, arrange] of Object.entries(cases)) {
    fs.rmSync(state, { recursive: true }); snap(base, state, { recursive: true }); kv.m = new Map(baseKv);
    arrange();
    const r = await w.publish(r2);
    assert.equal(r.result, 'pointer-uncertain', name);
    assert.equal(rec().pending.state.current.version, '2', name);
    await expected();
    const again = await w.rollback('hello'); // any command reconciles first; this one then rolls back
    assert.equal(again.result, 'completed', name);
    const after = rec();
    assert.equal(after.prior.current.version, '2', `${name}: reconcile finished 2 before the rollback`);
    assert.deepEqual(ptr(), { current: '1', previous: null, seq: 3 }, name);
    final ??= after.committed; assert.deepEqual(after.committed, final, name);
  }
});

test('first publish: death before the PUT, and a successful PUT followed by a cached negative read, both reconcile', async () => {
  const r1 = release('1', files(1));
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Crash('died before the PUT'); };
  assert.equal((await w.publish(r1)).result, 'pointer-uncertain');
  assert.equal(rec().pending.preimage, null);
  kv.before = () => {};
  assert.equal((await w.publish(r1)).result, 'completed');
  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });

  fs.rmSync(state, { recursive: true }); kv = new FakeKV(); w = mk(); await w.init('hello');
  const r1b = release('1', files(1));
  kv.stale = (k) => (k === 'app/hello/pointer' ? null : undefined); // the PUT lands, reads stay negative
  assert.equal((await w.publish(r1b)).result, 'pointer-uncertain');
  let n = 1; kv.stale = (k) => (k === 'app/hello/pointer' && n-- > 0 ? null : undefined);
  kv.puts = [];
  assert.equal((await w.publish(r1b)).result, 'completed');
  assert.deepEqual(kv.puts, ['app/hello/pointer'], 'one re-PUT of the same pending bytes');
  assert.deepEqual(ptr(), { current: '1', previous: null, seq: 1 });
});

test('a foreign pointer -- other version, lower seq, different previous -- is refused and nothing is written', async () => {
  await w.publish(release('1', files(1))); await w.publish(release('2', files(2)));
  for (const forged of [{ current: '9', previous: '2', seq: 3 }, { current: '2', previous: '1', seq: 1 }, { current: '2', previous: null, seq: 2 }]) {
    kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify(forged))); kv.puts = []; sleeps = [];
    const r = await w.publish(release('3', files(3)));
    assert.equal(r.result, 'refused', JSON.stringify(forged));
    assert.match(r.reason, /never wrote/, 'refused at once, not after waiting out the deadline');
    assert.deepEqual(sleeps, []);
    assert.deepEqual(kv.puts, []);
    fs.rmSync(path.join(state, 'frozen/hello/3'), { recursive: true }); // the release helper re-adds it
  }
  kv.m.delete('app/hello/pointer');
  assert.match((await w.publish(release('4', files(4)))).reason, /absent or not the committed one/);
});

test('a foreign pointer while a transaction is pending is refused; the pending state is kept', async () => {
  await w.publish(release('1', files(1)));
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
  kv.before = () => {};
  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: '9', previous: '1', seq: 2 }))); kv.puts = [];
  const r = await w.publish(release('2', files(2)));
  assert.equal(r.result, 'refused'); assert.match(r.reason, /another writer/);
  assert.deepEqual(kv.puts, []);
  assert.equal(rec().pending.state.current.version, '2');
});

test('starting states: a record is never rebuilt from KV; a damaged record refuses', async () => {
  kv.m.set('app/other/pointer', Buffer.from('{"current":"1","previous":null,"seq":1}'));
  assert.match((await w.init('other')).reason, /never rebuilt from KV/);
  assert.match((await w.publish(release('1', files(1), 'nope'))).reason, /no record for nope/);
  assert.match((await w.init('hello')).reason, /already exists/);
  fs.writeFileSync(path.join(state, 'record/hello.json'), '{not json');
  assert.match((await w.publish(release('1', files(1)))).reason, /record is damaged/);
});

test('one publisher per app: a held lock refuses at once and writes nothing', async () => {
  const release1 = await lk(path.join(state, 'locks/hello.lock'));
  try {
    const r = await w.publish(release('1', files(1)));
    assert.deepEqual(r, { result: 'refused', reason: 'another publisher holds this app' });
    assert.deepEqual(kv.puts, []);
  } finally { await release1(); }
  assert.equal((await w.publish(release('1', files(1)))).result, 'completed');
});

test('a lock held by a publisher process that dies is released by the OS', async () => {
  const f = path.join(state, 'locks/x.lock');
  const kvUrl = new URL('../scripts/publish/kv.mjs', import.meta.url).href;
  const holder = spawn('node', ['--input-type=module', '-e', `import { lock } from ${JSON.stringify(kvUrl)}; import { spawn } from 'node:child_process';
    await lock(${JSON.stringify(f)}, spawn); console.log('held'); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => holder.stdout.once('data', ok));
  assert.equal(await lk(f), null, 'held while the publisher lives');
  holder.kill('SIGKILL'); await new Promise((ok) => holder.once('exit', ok));
  let rel = null;
  for (let i = 0; i < 50 && !rel; i++) { rel = await lk(f); if (!rel) await new Promise((ok) => setTimeout(ok, 20)); }
  assert.ok(rel, 'released after the publisher died'); await rel();
});

test('retention: the frozen store keeps current, previous, the prior state and the last three; KV keeps everything', async () => {
  for (let v = 1; v <= 7; v++) await w.publish(release(String(v), files(v)));
  const kept = fs.readdirSync(path.join(state, 'frozen/hello')).filter((n) => !n.endsWith('.json')).sort();
  assert.deepEqual(kept, ['5', '6', '7']);
  for (let v = 1; v <= 7; v++) assert.ok(kv.m.has(`app/hello/v/${v}`));
});

test('the write ledger: reserved before sending, shared across apps under its lock, daily budget, UTC rollover, per-key spacing', async () => {
  const reserve = writeLedger(ledgerOpts), file = path.join(state, 'writes.json');
  fs.writeFileSync(file, JSON.stringify({ day: new Date(clock).toISOString().slice(0, 10), count: DAILY - 1, last: {} }));
  const nop = async () => {};
  const both = await Promise.allSettled([reserve('blob/a', nop), reserve('blob/b', nop)]); // two publishers racing at the limit
  assert.deepEqual(both.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.ok(both.find((x) => x.status === 'rejected').reason instanceof BudgetError);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, DAILY);
  clock = Date.UTC(2027, 0, 11, 0, 0, 1); // next UTC day
  await reserve('blob/c', nop);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, 1);
  sleeps = []; await reserve('blob/c', nop);
  assert.ok(sleeps.reduce((a, b) => a + b, 0) >= 1000, 'same key spaced at least 1 s');
  // a publish whose PUT is lost still counted its reservation
  const c0 = JSON.parse(fs.readFileSync(file, 'utf8')).count;
  kv.before = () => { throw new Error('lost'); };
  await w.publish(release('1', files(1)));
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).count, c0 + 1);
  assert.equal(new Set(Object.keys(createWriter({ state, kv, reserve, lock: lk, now, sleep }))).has('delete'), false);
});

test('two publishers writing the same key: dispatches never overlap and are at least 1 s apart, even when one is slow', async () => {
  const reserve = writeLedger(ledgerOpts), sent = [];
  const slow = async () => { await sleep(3000); sent.push(['start', now()]); sent.push(['end', now()]); }; // stalls between reservation and dispatch
  const fast = async () => { sent.push(['start', now()]); sent.push(['end', now()]); };
  await Promise.all([reserve('blob/shared', slow), reserve('blob/shared', fast), reserve('blob/shared', fast)]);
  const starts = sent.filter(([k]) => k === 'start').map(([, t]) => t);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 1000, `dispatch ${i} only ${starts[i] - starts[i - 1]} ms after the last`);
  for (let i = 1; i < sent.length; i += 2) assert.equal(sent[i][0], 'end', 'a dispatch started before the previous one ended');
});

test('a transport failure on reconcile\'s first read keeps the transaction pointer-uncertain', async () => {
  await w.publish(release('1', files(1)));
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
  kv.before = () => {};
  const get = kv.get.bind(kv);
  kv.get = async (k) => { if (k === 'app/hello/pointer') throw new Error('no answer'); return get(k); };
  const r = await w.reconcile('hello');
  assert.equal(r.result, 'pointer-uncertain'); assert.ok(rec().pending);
  kv.get = get;
  assert.equal((await w.reconcile('hello')).result, 'completed');
});

test('a publisher killed mid-send: the next write to that key waits 1 s from when the dead send is found', async () => {
  const ledgerUrl = new URL('../scripts/publish/ledger.mjs', import.meta.url).href, kvUrl = new URL('../scripts/publish/kv.mjs', import.meta.url).href;
  fs.mkdirSync(state, { recursive: true });
  const child = spawn('node', ['--input-type=module', '-e', `import { writeLedger } from ${JSON.stringify(ledgerUrl)}; import { lock } from ${JSON.stringify(kvUrl)};
    import { spawn } from 'node:child_process';
    const r = writeLedger({ state: ${JSON.stringify(state)}, lock: (f) => lock(f, spawn), now: Date.now, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) });
    await r('blob/k', async () => { console.log('dispatched'); await new Promise(() => {}); });`], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok) => child.stdout.once('data', ok));
  const backdated = JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8'));
  backdated.last['blob/k'] -= 10_000; fs.writeFileSync(path.join(state, 'writes.json'), JSON.stringify(backdated)); // as if reserved long ago
  child.kill('SIGKILL'); await new Promise((ok) => child.once('exit', ok));
  const real = writeLedger({ state, lock: lk, now: Date.now, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)) });
  const t0 = Date.now(); let at;
  await real('blob/k', async () => { at = Date.now(); });
  assert.ok(at - t0 >= 900, `dispatched ${at - t0} ms after finding the dead send`);
  assert.equal(JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).inflight, undefined);
});

test('read-back keeps reading until the full 60 s deadline: a value visible at 40 s is accepted', async () => {
  const r1 = release('1', files(1)), t0 = clock;
  kv.stale = (key) => (key.startsWith('blob/') && clock - t0 < 40_000 ? null : undefined);
  assert.equal((await w.publish(r1)).result, 'completed');
  assert.ok(clock - t0 >= 40_000);
});

test('parseable but damaged records refuse', async () => {
  const f = path.join(state, 'record/hello.json');
  await w.publish(release('1', files(1)));
  const good = JSON.parse(fs.readFileSync(f, 'utf8'));
  const bad = [
    { app: 'hello', committed: null, pending: null },
    { ...good, committed: { ...good.committed, pointer: '{"current":"9","previous":null,"seq":1}' } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { 'a.js': { sha256: 'x', size: 1 } } } } },
    { ...good, pending: { state: good.committed, preimage: 'nope', started: 1 } },
    { ...good, completed: 'soon' },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: [] } } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: {} } } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, commit: 'not-a-commit' } } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, commit: [good.committed.current.commit] } } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { ...good.committed.current.files, 'a.js': { sha256: [good.committed.current.files['a.js'].sha256], size: 2 } } } } },
    { ...good, committed: { ...good.committed, current: { ...good.committed.current, files: { '../x.js': good.committed.current.files['a.js'] } } } },
  ];
  for (const b of bad) {
    fs.writeFileSync(f, JSON.stringify(b));
    assert.match((await w.reconcile('hello')).reason, /record is damaged/, JSON.stringify(b).slice(0, 80));
  }
  fs.writeFileSync(f, JSON.stringify(good));
  assert.deepEqual(await w.reconcile('hello'), { result: 'completed', reason: 'nothing pending' });
});

test('reconcile needs only the app: an interrupted transaction finishes without the release inputs', async () => {
  await w.publish(release('1', files(1)));
  kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost'); };
  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
  kv.after = () => {};
  fs.rmSync(path.join(state, 'frozen'), { recursive: true }); // even with the source gone
  const r = await w.reconcile('hello');
  assert.equal(r.result, 'completed'); assert.equal(r.version, '2'); assert.equal(rec().committed.current.version, '2'); assert.equal(rec().pending, null);
});

test('the write cap covers the whole invocation: an oversized release is refused before reconcile writes anything', async () => {
  await w.publish(release('1', files(1)));
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
  kv.before = () => {}; kv.puts = [];
  const big = Object.fromEntries(Array.from({ length: 198 }, (_, i) => [`f${i}.txt`, `x${i}`]));
  const r = await w.publish(release('3', { 'index.html': 'i', ...big }));
  assert.equal(r.result, 'refused'); assert.match(r.reason, /at most 200 a run/);
  assert.deepEqual(kv.puts, [], 'refused before any write, the pending re-PUT included');
  assert.equal(rec().pending.state.current.version, '2');
});

test('terminal results follow the persisted state: a failed reconcile re-PUT is pointer-uncertain; a retention failure after commit is still completed', async () => {
  await w.publish(release('1', files(1)));
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
  assert.equal((await w.publish(release('2', files(2)))).result, 'pointer-uncertain');
  const again = await w.reconcile('hello');
  assert.equal(again.result, 'pointer-uncertain'); assert.ok(rec().pending);
  kv.before = () => {};
  for (let v = 3; v <= 6; v++) release(String(v), files(v));
  fs.chmodSync(path.join(state, 'frozen/hello'), 0o500); // pruning release 3 will fail
  let r;
  try { r = await w.reconcile('hello'); } finally { fs.chmodSync(path.join(state, 'frozen/hello'), 0o700); }
  assert.equal(r.result, 'completed'); assert.match(r.reason, /retention failed \(the release is complete\)/);
  assert.equal(rec().pending, null); assert.equal(rec().committed.current.version, '2');
  assert.ok(fs.existsSync(path.join(state, 'frozen/hello/3')), 'the prune really failed');
});

test('the KV wrapper: GET and PUT only, the key only in the header, every error redacted', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return new Response('nope', { status: 500 }); };
  const token = 'tok_SECRET_value_123456', account = 'a'.repeat(32), namespace = 'b'.repeat(32);
  const api = kvApi({ token, account, namespace, fetch });
  assert.deepEqual(Object.keys(api).sort(), ['get', 'put']);
  await assert.rejects(api.put('blob/x', Buffer.from('1')), (e) => !e.message.includes(token) && !e.message.includes(account) && !e.message.includes(namespace));
  await assert.rejects(api.get('app/x/pointer'), (e) => /answered 500/.test(e.message));
  assert.ok(calls.every((c) => !c.url.includes(token) && c.init.headers.authorization === `Bearer ${token}`));
  const thrower = kvApi({ token, account, namespace, fetch: async () => { throw new Error(`boom ${token} ${account}`); } });
  await assert.rejects(thrower.get('k'), (e) => !e.message.includes(token) && !e.message.includes(account));
  assert.equal(redactor(token)(`x ${token} ${'c'.repeat(40)}`), 'x [redacted] [redacted]');
});

test('the lock child gets the allowlist environment only, never the release key', async () => {
  process.env.SHARE_RELEASE_TOKEN = 'planted-secret';
  let seen;
  try {
    const spy = (cmd, args, opts) => { seen = opts.env; return spawn(cmd, args, opts); };
    const rel = await lock(path.join(state, 'locks/env.lock'), spy); await rel();
  } finally { delete process.env.SHARE_RELEASE_TOKEN; }
  assert.equal(JSON.stringify(seen).includes('planted-secret'), false);
  assert.ok(Object.keys(seen).every((k) => ['PATH', 'HOME', 'LANG'].includes(k)));
});

test('the CLI removes the key from its environment and never prints it; the config must be 0600', () => {
  const cli = path.join(import.meta.dirname, '../scripts/publish.mjs'), cfg = path.join(root, 'cfg.json');
  const go = (env) => { try { execFileSync('node', [cli, 'init', 'hello'], { env: { PATH: process.env.PATH, SHARE_PUBLISH_CONFIG: cfg, ...env }, stdio: 'pipe' }); return { code: 0, out: '' }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo: root, outDir: '.' } } }), { mode: 0o644 });
  assert.match(go({}).out, /0600/);
  fs.chmodSync(cfg, 0o600);
  const r = go({ SHARE_RELEASE_TOKEN: 'tok_planted_secret_99' });
  assert.equal(r.code, 2); assert.match(r.out, /not configured/); assert.equal(r.out.includes('tok_planted_secret_99'), false);
});

test('M3 (F): releases from the writer, seen through an eventually-consistent KV by the real gate, never mix', async () => {
  let seed = 20261128;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const ev = new EventualKV(now);
  kv.mirror = (key, bytes) => ev.put(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), Math.floor(rand() * 90_000));
  const paths = ['index.html', 'a.js', 'img/x.png'];
  const content = (v, p) => `${v}:${p}`;
  const serve = createServe({ releases: { get: (k, t) => ev.get(k, t) } });
  await w.publish(release('1', Object.fromEntries(paths.map((p) => [p, content(1, p)]))));
  let version = 1, full = 0, refused = 0;
  for (let step = 0; step < 300; step++) {
    clock += Math.floor(rand() * 20_000);
    if (rand() < 0.08) { version++; assert.equal((await w.publish(release(String(version), Object.fromEntries(paths.map((p) => [p, content(version, p)]))))).result, 'completed'); }
    const entry = await serve(new Request('https://g/a/hello/'), { app: 'hello' });
    if (entry.status !== 302) { refused++; continue; }
    const v = /\/v\/([^/]+)\/$/.exec(entry.headers.get('location'))[1];
    let ok = 0;
    for (const p of paths) {
      clock += Math.floor(rand() * 3_000);
      const res = await serve(new Request(`https://g/a/hello/v/${v}/${p}`), { app: 'hello' });
      if (res.status === 200) { assert.equal(await res.text(), content(v, p)); ok++; } else assert.equal(res.status, 503);
    }
    if (ok === paths.length) full++; else refused++;
  }
  assert.ok(version >= 15 && full > 50 && refused > 5, `version=${version} full=${full} refused=${refused}`);
});
