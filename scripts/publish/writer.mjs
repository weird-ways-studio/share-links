// Card C6: the release writer (C6-refine-design.md items 3-7). Order: blobs, manifest, read-back, then the pointer as a
// prepare / commit / reconcile transaction recorded in <state>/record/<app>.json. The record is built only from local,
// trusted data (C6a's frozen store and version ledger) and is never rebuilt from what KV holds.
// Terminal results: completed | refused | upload-uncertain (no pointer write) | pointer-uncertain (pending kept).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { canonicalManifest, readLedger, Refused } from './freeze.mjs';
import { badPath } from './eligible.mjs';

export const PER_RUN = 200, DEADLINE = 60_000, KEEP = 3;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const same = (a, b) => (a === null || b === null ? a === b : Buffer.from(a).equals(Buffer.from(b)));
const pointerBytes = (current, previous, seq) => JSON.stringify({ current, previous, seq });
const manifestOf = (s) => canonicalManifest(s.version, s.created, s.files);
const isInt = (n) => Number.isSafeInteger(n) && n >= 0, isStr = (x) => typeof x === 'string' && x.length > 0;
const isHex = (x, ...lens) => typeof x === 'string' && /^[0-9a-f]+$/.test(x) && lens.includes(x.length); // no coercion
const validSnap = (s) => s && isStr(s.version) && isHex(s.commit, 40, 64) && isInt(s.created)
  && s.files && typeof s.files === 'object' && Object.keys(s.files).length > 0 // an array's keys fail badPath below
  && Object.entries(s.files).every(([p, f]) => !badPath(p) && isHex(f?.sha256, 64) && isInt(f?.size));
function validState(t) { // a trusted state: its pointer bytes agree with its two snapshots
  if (!t || !isStr(t.pointer) || !validSnap(t.current) || !(t.previous === null || validSnap(t.previous))) return false;
  try { const p = JSON.parse(t.pointer); return t.pointer === pointerBytes(t.current.version, t.previous?.version ?? null, p.seq) && isInt(p.seq) && p.seq > 0; } catch { return false; }
}
const validRecord = (r, app) => r?.app === app && (r.committed === null || validState(r.committed)) && (r.prior === null || validState(r.prior))
  && (r.completed === null || isInt(r.completed)) && (r.pending === null || (validState(r.pending?.state) && isInt(r.pending.started)
  && (r.pending.preimage === null || r.pending.preimage === r.committed?.pointer || (r.committed === null && isStr(r.pending.preimage)))))
  && (r.recovery === undefined || (isInt(r.recovery.at) && isStr(r.recovery.note) && isInt(r.recovery.seq) && r.recovery.seq > 0
    && (r.recovery.preimage === null || isStr(r.recovery.preimage)) && typeof r.recovery.reported === 'boolean'));
// A stored pointer is well formed only with exactly these three fields (recover reads nothing else from it).
const wellFormed = (p) => p && typeof p === 'object' && Object.keys(p).sort().join() === 'current,previous,seq' && isStr(p.current)
  && (p.previous === null || isStr(p.previous)) && isInt(p.seq);
const blobsOf = (...snaps) => new Map(snaps.filter(Boolean).flatMap((s) => Object.entries(s.files).map(([p, f]) => [f.sha256, [s, p]])));

export function createWriter({ state, kv, reserve, lock, now, sleep }) {
  const recFile = (app) => path.join(state, 'record', `${app}.json`);
  const load = (app) => {
    if (!fs.existsSync(recFile(app))) return null;
    try { const r = JSON.parse(fs.readFileSync(recFile(app), 'utf8')); if (validRecord(r, app)) return r; } catch { /* below */ }
    throw new Refused('the publisher record is damaged; recovery is C6b (--recover)');
  };
  const save = (rec) => {
    fs.mkdirSync(path.dirname(recFile(rec.app)), { recursive: true, mode: 0o700 });
    const tmp = `${recFile(rec.app)}.tmp`, fd = fs.openSync(tmp, 'w', 0o600);
    fs.writeSync(fd, JSON.stringify(rec)); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(tmp, recFile(rec.app));
  };
  // Waits for the stored value to equal want: a refusal deadline, not a propagation guarantee. `stale` lists values
  // that may legitimately still be seen (old pointers); anything else that differs refuses at once.
  async function readBack(key, want, stale = []) {
    for (let wait = 1000, t0 = now(); ; wait *= 2) {
      const v = await kv.get(key);
      if (same(v, want)) return true;
      if (v !== null && !stale.some((s) => same(v, s))) throw new Refused(`${key} holds bytes this publisher never wrote: possible tamper (urgent)`);
      const left = DEADLINE - (now() - t0);
      if (left <= 0) return false;
      await sleep(Math.min(wait, left)); // the last read happens at the deadline
    }
  }
  // PER_RUN is enforced before any write: publish's preflight counts its blobs, manifest, pointer and reconcile's one
  // possible re-PUT; rollback and reconcile write at most two pointers.
  const send = (key, fn) => reserve(key, fn);
  const write = (key, bytes) => send(key, () => kv.put(key, bytes));
  const ptrKey = (app) => `app/${app}/pointer`;

  async function finish(rec) {
    Object.assign(rec, { prior: rec.committed, committed: rec.pending.state, pending: null, completed: now() });
    const done = { result: 'completed', version: rec.committed.current.version, seq: JSON.parse(rec.committed.pointer).seq };
    save(rec);
    try { prune(rec); } catch (e) { done.reason = `retention failed (the release is complete): ${e.message}`; }
    return done;
  }
  async function reconcile(rec) {
    const key = ptrKey(rec.app), p = rec.pending;
    if (!p) {
      const want = rec.committed?.pointer ?? null;
      if (await readBack(key, want, [rec.prior?.pointer].filter(Boolean))) return null;
      throw new Refused(want ? 'the stored pointer is absent or not the committed one: store reset (C6b --republish) or another writer (urgent)' : 'pointer still visible for a new app');
    }
    let v;
    try { v = await kv.get(key); } catch (e) { return { result: 'pointer-uncertain', reason: e.message }; }
    if (same(v, p.state.pointer)) return finish(rec);
    if (!same(v, p.preimage)) throw new Refused(v === null ? 'the stored pointer is absent: store reset (C6b --republish)' : 'another writer changed the pointer (urgent)');
    try {
      await write(key, p.state.pointer); // the one re-PUT of identical pending bytes this run
      if (await readBack(key, p.state.pointer, [p.preimage].filter(Boolean))) return finish(rec);
    } catch (e) { if (e instanceof Refused) throw e; return { result: 'pointer-uncertain', reason: e.message }; }
    return { result: 'pointer-uncertain' };
  }
  // Uploads each snapshot's blobs and manifest (absent ones only), reading each back; bytesOf(snapshot, path) gives the
  // trusted local bytes. Returns null, or the upload-uncertain result (no pointer written).
  async function upload(app, snaps, bytesOf) {
    for (const s of snaps.filter(Boolean)) { // every frozen file of every snapshot is checked, before any dedup
      for (const [p, f] of Object.entries(s.files)) if (sha(bytesOf(s, p)) !== f.sha256) throw new Refused(`frozen ${p} of ${s.version} changed on disk`);
    }
    const items = [...blobsOf(...snaps)].map(([h, [s, p]]) => [`blob/${h}`, bytesOf(s, p), p]);
    for (const s of snaps.filter(Boolean)) items.push([`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s))]);
    for (const [key, bytes, p] of items) {
      if (key.startsWith('blob/') && sha(bytes) !== key.slice(5)) throw new Refused(`frozen ${p} changed on disk`);
      const v = await kv.get(key);
      if (v !== null && !same(v, bytes)) throw new Refused(`${key} holds different bytes: possible tamper (urgent)`);
      if (v === null) { await write(key, bytes); if (!await readBack(key, bytes)) return { result: 'upload-uncertain', reason: key }; }
    }
    return null;
  }
  const frozen = (app) => (s, p) => fs.readFileSync(path.join(state, 'frozen', app, s.version, p));
  const preflight = (n) => { if (n > PER_RUN) throw new Refused(`up to ${n} writes needed, at most ${PER_RUN} a run`); };
  async function transaction(rec, next, preimage = rec.committed?.pointer ?? null) {
    let sent = false;
    try { // reserved first: a refused reservation leaves no transaction; pending is saved before the PUT
      await send(ptrKey(rec.app), async () => {
        rec.pending = { state: next, preimage, started: now() };
        save(rec); sent = true;
        await kv.put(ptrKey(rec.app), next.pointer);
      });
      if (await readBack(ptrKey(rec.app), next.pointer, [rec.pending.preimage].filter(Boolean))) return finish(rec);
    } catch (e) {
      if (!sent || (e instanceof Refused && /tamper/.test(e.message))) throw e; // nothing sent, or a foreign value seen
      return { result: 'pointer-uncertain', reason: e.message };
    }
    return { result: 'pointer-uncertain' };
  }
  function prune(rec) { // keep current, previous, the prior state's versions and the last KEEP releases; never KV
    const keep = new Set([rec.committed, rec.prior].flatMap((s) => [s?.current?.version, s?.previous?.version]).filter(Boolean));
    for (const e of readLedger(state, rec.app).slice(-KEEP)) keep.add(e.version);
    const dir = path.join(state, 'frozen', rec.app);
    for (const n of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
      const v = n.replace(/\.source\.json$/, '');
      if (!keep.has(v) && !n.includes('.tmp-')) fs.rmSync(path.join(dir, n), { recursive: true, force: true });
    }
  }
  async function locked(app, fn) {
    const release = await lock(path.join(state, 'locks', `${app}.lock`));
    if (!release) return { result: 'refused', reason: 'another publisher holds this app' };
    try {
      const res = await fn();
      let rec = null; try { rec = load(app); } catch { /* reported by the next command */ }
      if (rec?.recovery && !rec.recovery.reported && rec.committed) { // repeated on every command until acknowledged
        const urgent = `URGENT: publisher record rebuilt at ${new Date(rec.recovery.at).toISOString()} (${rec.recovery.note}); history before it unverified`;
        Object.assign(res, { urgent: true, reason: res.reason ? `${urgent}; ${res.reason}` : urgent });
      }
      return res;
    } catch (e) {
      return { result: 'refused', reason: e.message };
    } finally { await release(); }
  }
  async function withRecord(app, fn) {
    const rec = load(app);
    if (!rec) throw new Refused(`no record for ${app}: run init first`);
    const r = await reconcile(rec); // an unfinished transaction is finished (or reported) before anything new
    return r && r.result !== 'completed' ? r : fn(rec, r);
  }
  async function complete(app, s) { // a release already in KV must read back equal to its frozen, trusted bytes
    for (const [p, f] of Object.entries(s.files)) {
      const b = fs.readFileSync(path.join(state, 'frozen', app, s.version, p));
      if (sha(b) !== f.sha256 || !await readBack(`blob/${f.sha256}`, b)) return false;
    }
    return readBack(`app/${app}/v/${s.version}`, Buffer.from(manifestOf(s)));
  }
  return {
    // The caller acknowledges an urgent recovery report only after it has delivered it (at least once, never lost).
    acknowledge: (app) => locked(app, async () => {
      const rec = load(app);
      if (rec?.recovery && rec.committed) { rec.recovery.reported = true; save(rec); }
      return { result: 'completed', reason: 'acknowledged' };
    }),
    reconcile: (app) => locked(app, () => withRecord(app, async (rec, r) => r ?? { result: 'completed', reason: 'nothing pending' })),
    init: (app) => locked(app, async () => {
      if (load(app)) throw new Refused('a record already exists');
      if (await kv.get(ptrKey(app)) !== null) throw new Refused('a pointer exists but no record: never rebuilt from KV (C6b --recover)');
      save({ app, committed: null, prior: null, pending: null, completed: null });
      return { result: 'completed', version: null };
    }),
    publish: (rel) => locked(rel.app, () => {
      const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
      if (manifestOf(snap) !== rel.manifest) throw new Refused('the frozen manifest does not match its files');
      preflight(blobsOf(snap).size + 3); // blobs, manifest, pointer and reconcile's one possible re-PUT; before any write
      return withRecord(rel.app, async (rec) => {
        if (rec.committed?.current.version === rel.version) return { result: 'completed', version: rel.version, reason: 'already current' };
        const up = await upload(rel.app, [snap], (s, p) => fs.readFileSync(path.join(rel.dir, p)));
        if (up) return up;
        const seq = rec.committed ? JSON.parse(rec.committed.pointer).seq + 1 : 1, prev = rec.committed?.current ?? null;
        return transaction(rec, { pointer: pointerBytes(rel.version, prev?.version ?? null, seq), current: snap, previous: prev });
      });
    }),
    // C6b: after a namespace deletion (record intact, pointer absent) -- a reset transaction whose preimage is absent.
    republish: (app) => locked(app, async () => {
      const rec = load(app);
      if (!rec?.committed) throw new Refused('no committed release to republish');
      if (rec.pending) return (await reconcile(rec)) ?? { result: 'completed' }; // an interrupted republish finishes here
      const { current, previous } = rec.committed;
      preflight(blobsOf(current, previous).size + 3);
      if (await kv.get(ptrKey(app)) !== null) throw new Refused('the store still holds a pointer: not reset, nothing republished');
      const up = await upload(app, [current, previous], frozen(app));
      if (up) return up;
      const seq = JSON.parse(rec.committed.pointer).seq + 1;
      return transaction(rec, { pointer: pointerBytes(current.version, previous?.version ?? null, seq), current, previous }, null);
    }),
    // C6b: the record is lost or damaged. Contents and selection come only from the pushed tag (frozen by the caller);
    // the stored pointer is read only to choose a seq above it, which cannot prove it exceeds every stored value.
    recover: (rel) => locked(rel.app, async () => {
      let rec = null;
      try { rec = load(rel.app); } catch { /* damaged: recovered below */ }
      if (rec && !(rec.committed === null && rec.recovery)) throw new Refused('the record is intact: use publish');
      if (rec?.pending) return (await reconcile(rec)) ?? { result: 'completed' }; // an interrupted recovery finishes
      const snap = { version: rel.version, files: rel.files, commit: rel.commit, created: rel.created };
      if (manifestOf(snap) !== rel.manifest) throw new Refused('the frozen manifest does not match its files');
      preflight(blobsOf(snap).size + 2);
      if (!rec) { // first attempt: observe the stored pointer once, then record the recovery before any write
        const seen = await kv.get(ptrKey(rel.app));
        let p = null; try { p = JSON.parse(seen); } catch { /* malformed */ }
        const ok = wellFormed(p), seq = ok ? p.seq : 0;
        if (ok && seq >= Number.MAX_SAFE_INTEGER - 1) throw new Refused('the stored seq is exhausted');
        if (fs.existsSync(recFile(rel.app))) fs.renameSync(recFile(rel.app), `${recFile(rel.app)}.damaged-${now()}`);
        const note = !seen ? 'no stored pointer' : ok ? `stored seq ${seq}` : 'malformed stored pointer';
        rec = { app: rel.app, committed: null, prior: null, pending: null, completed: null,
          recovery: { at: now(), note, seq: seq + 1, preimage: seen ? seen.toString() : null, reported: false } };
        save(rec);
      }
      const up = await upload(rel.app, [snap], (s, p) => fs.readFileSync(path.join(rel.dir, p)));
      if (up) return up; // the recovery stays recorded; recover again to resume
      return transaction(rec, { pointer: pointerBytes(rel.version, null, rec.recovery.seq), current: snap, previous: null }, rec.recovery.preimage);
    }),
    rollback: (app) => locked(app, () => withRecord(app, async (rec) => {
      const prev = rec.committed?.previous;
      if (!prev) throw new Refused('no previous release to roll back to');
      if (!await complete(app, prev)) throw new Refused(`${prev.version} is not complete in the store; nothing written`);
      const seq = JSON.parse(rec.committed.pointer).seq + 1;
      return transaction(rec, { pointer: pointerBytes(prev.version, null, seq), current: prev, previous: null });
    })),
  };
}
