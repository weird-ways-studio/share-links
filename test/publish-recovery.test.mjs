// Card C6b: the publisher's recovery modes (C6-refine-design.md item 9) and the republish reconcile evidence carried
// from item 4 (Codex refine r5 note): republish after a namespace deletion, recover after a lost or damaged record.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createWriter } from '../scripts/publish/writer.mjs';
import { writeLedger } from '../scripts/publish/ledger.mjs';
import { lock } from '../scripts/publish/kv.mjs';
import { canonicalManifest } from '../scripts/publish/freeze.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
class FakeKV { // the REST store; before/after hooks fail a PUT before or after storing; stale(key) overrides a read
  constructor() { this.m = new Map(); this.puts = []; this.before = () => {}; this.after = () => {}; this.stale = () => undefined; }
  async get(key) { const s = this.stale(key); if (s !== undefined) return s; return this.m.has(key) ? Buffer.from(this.m.get(key)) : null; }
  async put(key, bytes) { this.before(key); this.m.set(key, Buffer.from(bytes)); this.puts.push(key); this.after(key); }
}
let state, kv, clock, w;
const now = () => clock, sleep = async (ms) => { clock += ms; };
const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true }); return lock(f, spawn); };
const mk = () => createWriter({ state, kv, reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
const ptr = () => JSON.parse(kv.m.get('app/hello/pointer'));
const recFile = () => path.join(state, 'record/hello.json');
const rec = () => JSON.parse(fs.readFileSync(recFile(), 'utf8'));
function release(version) { // a frozen release as C6a leaves it
  const files = { 'index.html': `<script src="a.js"></script>${version}`, 'a.js': `v${version}`, 'img/x.png': 'PNG' };
  const dir = path.join(state, 'frozen/hello', version), digests = {};
  for (const [p, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), c);
    digests[p] = { sha256: sha(Buffer.from(c)), size: Buffer.byteLength(c) };
  }
  const created = 1_700_000_000_000 + Number(version) * 1000, manifest = canonicalManifest(version, created, digests);
  const commit = sha(`commit ${version}`).slice(0, 40);
  fs.mkdirSync(path.join(state, 'versions'), { recursive: true });
  fs.appendFileSync(path.join(state, 'versions/hello.jsonl'), `${JSON.stringify({ version, commit, tree: 't', manifest_sha256: sha(manifest) })}\n`);
  return { app: 'hello', version, commit, created, files: digests, manifest, dir };
}
const wipe = () => { for (const k of [...kv.m.keys()]) kv.m.delete(k); }; // the namespace was deleted

beforeEach(async () => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'c6b-')); kv = new FakeKV(); clock = Date.UTC(2027, 0, 10, 12); w = mk();
  await w.init('hello'); await w.publish(release('1')); await w.publish(release('2'));
});

test('republish after a namespace deletion writes current and previous again with seq + 1', async () => {
  const before = rec().committed;
  wipe(); kv.puts = [];
  const r = await w.republish('hello');
  assert.deepEqual(r, { result: 'completed', version: '2', seq: 3 });
  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 3 });
  for (const v of ['1', '2']) assert.equal(kv.m.get(`app/hello/v/${v}`).toString(), canonicalManifest(v, before[v === '2' ? 'current' : 'previous'].created, before[v === '2' ? 'current' : 'previous'].files));
  assert.equal(kv.puts.at(-1), 'app/hello/pointer');
  assert.deepEqual(rec().committed.current, before.current);
});

test('republish refuses when the store was not reset, and an ordinary publish refuses a reset store', async () => {
  kv.puts = [];
  assert.match((await w.republish('hello')).reason, /not reset, nothing republished/);
  assert.deepEqual(kv.puts, []);
  wipe();
  assert.match((await w.publish(release('3'))).reason, /absent or not the committed one/);
});

test('republish: death before the PUT, and a successful PUT then a cached negative read, both reconcile with the ledger intact', async () => {
  wipe();
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('died before the PUT'); };
  assert.equal((await w.republish('hello')).result, 'pointer-uncertain');
  assert.equal(rec().pending.preimage, null);
  kv.before = () => {};
  const count = () => JSON.parse(fs.readFileSync(path.join(state, 'writes.json'), 'utf8')).count;
  const c0 = count();
  assert.equal((await w.republish('hello')).result, 'completed');
  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 3 });
  assert.equal(count(), c0 + 1, 'the re-PUT was reserved');

  wipe();
  kv.stale = (k) => (k === 'app/hello/pointer' ? null : undefined); // the PUT lands; reads stay negative
  assert.equal((await w.republish('hello')).result, 'pointer-uncertain');
  let n = 1; kv.stale = (k) => (k === 'app/hello/pointer' && n-- > 0 ? null : undefined);
  kv.puts = [];
  assert.equal((await w.reconcile('hello')).result, 'completed');
  assert.deepEqual(kv.puts, ['app/hello/pointer']);
  assert.deepEqual(ptr(), { current: '2', previous: '1', seq: 4 });
});

test('republish refuses when a frozen copy changed on disk (contents come only from trusted local bytes)', async () => {
  wipe();
  fs.writeFileSync(path.join(state, 'frozen/hello/2/a.js'), 'tampered');
  assert.match((await w.republish('hello')).reason, /changed on disk/);
  assert.equal(kv.m.has('app/hello/pointer'), false);
});

test('recover after a lost record: seq above the stored one, previous null, contents from the tag, reported urgent', async () => {
  const stored = kv.m.get('app/hello/pointer').toString();
  fs.rmSync(recFile());
  assert.match((await w.publish(release('3'))).reason, /no record/);
  const r = await w.recover(release('3'));
  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true);
  assert.match(r.reason, /^URGENT: publisher record rebuilt at .*\(stored seq 2\); history before it unverified$/);
  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
  assert.equal(rec().committed.current.version, '3'); assert.equal(rec().prior, null);
  assert.notEqual(stored, kv.m.get('app/hello/pointer').toString());
});

test('recover ignores a hostile stored pointer for content, reports a malformed one, refuses an exhausted seq', async () => {
  fs.writeFileSync(recFile(), '{damaged');
  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: 'evil', previous: 'evil2', seq: 41 })));
  let r = await w.recover(release('3'));
  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 42 });
  assert.equal(rec().committed.previous, null, 'nothing taken from the hostile pointer but its seq');
  assert.ok(fs.readdirSync(path.join(state, 'record')).some((n) => n.startsWith('hello.json.damaged-')), 'the damaged record is kept aside');
  fs.rmSync(recFile());
  kv.m.set('app/hello/pointer', Buffer.from('not json'));
  r = await w.recover(release('4'));
  assert.match(r.reason, /malformed stored pointer/); assert.deepEqual(ptr(), { current: '4', previous: null, seq: 1 });
  fs.rmSync(recFile());
  kv.m.set('app/hello/pointer', Buffer.from(JSON.stringify({ current: 'x', previous: null, seq: Number.MAX_SAFE_INTEGER })));
  assert.match((await w.recover(release('5'))).reason, /seq is exhausted/);
  assert.match((await w.recover(release('5'))).reason, /seq is exhausted/);
});

test('recover: an uncertain upload resumes on the next recover; a crash after the PUT still reports urgent on reconcile (r1)', async () => {
  fs.rmSync(recFile());
  const r3 = release('3');
  kv.stale = (k) => (k.startsWith('blob/') && kv.m.get(k)?.toString() === 'v3' ? null : undefined);
  assert.equal((await w.recover(r3)).result, 'upload-uncertain');
  assert.equal(rec().recovery.seq, 3);
  kv.stale = () => undefined;
  kv.after = (k) => { if (k === 'app/hello/pointer') throw new Error('lost response'); };
  assert.equal((await w.recover(r3)).result, 'pointer-uncertain', 'resumed: not refused as an intact record');
  kv.after = () => {};
  const r = await w.reconcile('hello');
  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true); assert.match(r.reason, /^URGENT: publisher record rebuilt/);
  assert.equal(rec().recovery.reported, false, 'not acknowledged yet');
  const again = await w.reconcile('hello');
  assert.equal(again.urgent, true, 'reported again until acknowledged (a crash before delivery loses nothing)');
  await w.acknowledge('hello');
  assert.equal(rec().recovery.reported, true);
  assert.equal((await w.reconcile('hello')).urgent, undefined, 'silent once acknowledged');
  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
});

test('a retention failure on the recovery\'s completion keeps the urgent warning and adds its own reason (r2)', async () => {
  fs.rmSync(recFile());
  for (let v = 4; v <= 7; v++) release(String(v));
  const r3 = release('3');
  fs.chmodSync(path.join(state, 'frozen/hello'), 0o500);
  let r;
  try { r = await w.recover(r3); } catch (e) { fs.chmodSync(path.join(state, 'frozen/hello'), 0o700); throw e; }
  fs.chmodSync(path.join(state, 'frozen/hello'), 0o700);
  assert.equal(r.result, 'completed'); assert.equal(r.urgent, true);
  assert.match(r.reason, /^URGENT: publisher record rebuilt .*; retention failed \(the release is complete\)/);
});

test('recover reads a seq only from a well-formed pointer (r1)', async () => {
  for (const [bytes, seq] of [['{"seq":41}', 1], [JSON.stringify({ seq: Number.MAX_SAFE_INTEGER }), 1], [JSON.stringify({ current: 'x', previous: null, seq: 7, extra: 1 }), 1]]) {
    fs.rmSync(recFile(), { force: true }); fs.rmSync(path.join(state, 'record'), { recursive: true, force: true });
    kv.m.set('app/hello/pointer', Buffer.from(bytes));
    const v = String(10 + seq + Math.floor(Math.random() * 1e6));
    const r = await w.recover(release(v));
    assert.equal(r.result, 'completed', bytes); assert.match(r.reason, /malformed stored pointer/, bytes);
    assert.equal(ptr().seq, seq, bytes);
  }
});

test('republish rechecks every frozen file of both releases, even a blob they share (r1)', async () => {
  wipe();
  fs.writeFileSync(path.join(state, 'frozen/hello/2/img/x.png'), 'XXX'); // shared with release 1, which is intact
  kv.puts = [];
  const r = await w.republish('hello');
  assert.equal(r.result, 'refused'); assert.match(r.reason, /frozen img\/x\.png of 2 changed on disk/);
  assert.equal(kv.puts.length, 0);
});

test('recover refuses while the record is intact', async () => {
  kv.puts = [];
  assert.match((await w.recover(release('3'))).reason, /record is intact: use publish/);
  assert.deepEqual(kv.puts, []);
});

test('an interrupted recover reconciles: its preimage is the observed stored pointer', async () => {
  fs.rmSync(recFile());
  kv.before = (k) => { if (k === 'app/hello/pointer') throw new Error('503'); };
  assert.equal((await w.recover(release('3'))).result, 'pointer-uncertain');
  kv.before = () => {};
  assert.equal((await w.reconcile('hello')).result, 'completed');
  assert.deepEqual(ptr(), { current: '3', previous: null, seq: 3 });
});
