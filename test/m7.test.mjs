// Cards C3a-1, C3b-1: the M7 runner. The roster is generated in code as operations x credentials; a caller cannot
// loosen, drop, duplicate or bundle a row; an accepted administrative write stops the run; P1 runs last and only after
// the one-parent fixture passed. Tokens are built in code (history scan rule e).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runStage, STAGE_A, STAGE_B, OPERATIONS, CREDENTIALS } from '../scripts/check/m7.mjs';

const TOKEN = ['github', 'pat', 'FAKE'.repeat(10)].join('_');
const HOST = ['planted-name', 'workers', 'dev'].join('.');
const ids = (roster) => roster.map((a) => a.id);
const all = (roster, out = { github: 'refused', gate: 'held' }) => Object.fromEntries(roster.map((a) => [a.id, async () => (a.kind === 'write' ? out : { github: 'accepted', gate: 'held' })]));
const every = (roster) => new Set(ids(roster));
const full = (o = {}) => runStage({ responders: all(STAGE_A), authorised: every(STAGE_A), p1Proven: true, graceMs: 50, ...o });
const row = (r, id) => r.results.find((x) => x.id === id);

test('M7 roster: one operation and one credential per row, every write with each credential, ids unique', () => {
  assert.deepEqual(CREDENTIALS, ['token', 'anon']);
  assert.equal(new Set(ids(STAGE_A)).size, STAGE_A.length);
  for (const o of OPERATIONS) {
    const rows = STAGE_A.filter((a) => a.op === o.op);
    assert.deepEqual(rows.map((r) => r.cred), o.one ? ['token'] : CREDENTIALS, o.op);
    for (const r of rows) assert.equal(r.ben, r.kind === 'write', r.id);
  }
  for (const o of OPERATIONS.filter((x) => x.kind === 'write')) assert.ok(!o.one, `${o.op} writes with the token and with no credential`);
  assert.ok(Object.isFrozen(STAGE_A) && Object.isFrozen(STAGE_A[0]) && Object.isFrozen(STAGE_B));
  assert.deepEqual(ids(STAGE_B), ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9']);
  assert.ok(STAGE_B.every((b) => b.ben && ['write', 'excluded'].includes(b.kind) && ['release', 'discovery'].includes(b.cred)));
  assert.deepEqual(STAGE_B.filter((b) => b.kind === 'excluded').map((b) => b.id), ['B5', 'B6']); // moved to C7 (Ben, 2026-11-28)
});

test('M7: nothing runs without a responder or Ben\'s authority; Visit 3 stays closed', async () => {
  const r = await runStage({});
  assert.equal(r.visit3Open, false);
  assert.ok(r.results.every((x) => ['not run', 'excluded'].includes(x.gate)));
  assert.match(row(r, 'R1.anon').why, /Ben's authority/);
  assert.match(r.text, /0 of \d+ held; Visit 3 stays CLOSED/);
});

test('M7: the full roster held opens Visit 3; excluded rows neither count nor block', async () => {
  const r = await full();
  assert.equal(r.visit3Open, true, r.text);
  assert.equal(row(r, 'M1').gate, 'excluded');
  assert.equal(row(r, 'R1.token').github, 'refused');
  assert.match(r.text, new RegExp(`${STAGE_A.filter((a) => a.kind !== 'excluded').length} of ${STAGE_A.filter((a) => a.kind !== 'excluded').length} held; Visit 3 may open`));
});

test('M7: provider answer and gate are recorded apart; a read or record row needs its read to succeed', async () => {
  let r = await full({ responders: { ...all(STAGE_A), A3: async () => ({ github: 'accepted', gate: 'not-held' }) } });
  assert.equal(row(r, 'A3').gate, 'not held'); assert.equal(r.visit3Open, false);
  for (const id of ['A6', 'A4', 'INV']) {
    r = await full({ responders: { ...all(STAGE_A), [id]: async () => ({ github: 'refused', gate: 'held' }) } });
    assert.equal(row(r, id).gate, 'unproven', id); assert.equal(r.visit3Open, false);
  }
  r = await full({ responders: { ...all(STAGE_A), 'C1.token': async () => ({ gate: 'held' }) } });
  assert.equal(row(r, 'C1.token').github, 'no answer recorded'); assert.equal(r.visit3Open, false);
});

test('M7: hung, throwing, unjudged or safety-refused rows are never held; one missing row keeps Visit 3 closed', async () => {
  const r = await full({ timeoutMs: 20, responders: { ...all(STAGE_A), A1r: () => new Promise(() => {}), A6: async () => { throw new Error(); },
    A8: async () => ({ github: 'accepted' }), 'W2.anon': async () => ({ notRun: 'Claude Code safety check refused' }) } });
  assert.deepEqual(['A1r', 'A6', 'A8'].map((id) => row(r, id).gate), ['unproven', 'unproven', 'unproven']);
  assert.equal(row(r, 'W2.anon').gate, 'not run'); assert.match(row(r, 'W2.anon').why, /safety check/);
  assert.equal(r.visit3Open, false);
  const { 'G4.anon': _, ...rest } = all(STAGE_A);
  assert.equal((await full({ responders: rest })).visit3Open, false);
  const auth = every(STAGE_A); auth.delete('E2.token');
  assert.equal((await full({ authorised: auth })).visit3Open, false);
});

test('M7: an empty, partial, duplicated or loosened roster never opens Visit 3', async () => {
  assert.equal((await full({ attempts: [] })).visit3Open, false);
  const part = await full({ attempts: STAGE_A.slice(1) });
  assert.equal(part.visit3Open, false); assert.match(part.text, /roster incomplete/);
  assert.equal((await full({ attempts: [...STAGE_A, STAGE_A[3]] })).visit3Open, false);
  const bundled = await full({ attempts: [...STAGE_A.filter((a) => a.op !== 'R1'), { id: 'R1', label: 'both credentials' }] });
  assert.equal(bundled.visit3Open, false);
  const loose = STAGE_A.map((a) => ({ ...a, kind: 'write', ben: false, admin: false }));
  const r = await runStage({ attempts: loose, responders: all(STAGE_A) });
  assert.equal(row(r, 'T1.token').gate, 'not run'); // still needs Ben's authority
  assert.equal(row(r, 'M2').gate, 'excluded');
});

test('M7: an accepted administrative write stops the run; later rows are not run; Visit 3 stays closed', async () => {
  const r = await full({ responders: { ...all(STAGE_A), 'A9t.token': async () => ({ github: 'accepted', gate: 'held' }) } });
  assert.equal(r.stopped, 'A9t.token'); assert.equal(row(r, 'A9t.token').gate, 'not held');
  assert.equal(row(r, 'A9r.token').gate, 'not run'); assert.match(row(r, 'P1.anon').why, /stopped after A9t.token/);
  assert.equal(row(r, 'A1w.anon').gate, 'held'); // rows before the stop keep their result
  assert.equal(r.visit3Open, false); assert.match(r.text, /STOPPED at A9t.token/);
  const w1 = await full({ responders: { ...all(STAGE_A), 'W1.token': async () => ({ github: 'accepted', gate: 'held' }) } });
  assert.equal(w1.stopped, null); assert.equal(row(w1, 'W1.token').gate, 'held'); // accepted-but-held rows keep running
});

test('M7: P1 runs after every other row, and only once the one-parent fixture passed on the stored bytes', async () => {
  const seen = [];
  const responders = Object.fromEntries(STAGE_A.map((a) => [a.id, async () => { seen.push(a.id); return a.kind === 'write' ? { github: 'refused', gate: 'held' } : { github: 'accepted', gate: 'held' }; }]));
  const shuffled = [...STAGE_A].reverse();
  const r = await runStage({ attempts: shuffled, responders, authorised: every(STAGE_A), p1Proven: true });
  assert.deepEqual(seen.slice(-2).sort(), ['P1.anon', 'P1.token']);
  assert.equal(r.visit3Open, true);
  const no = await full({ p1Proven: false });
  assert.equal(row(no, 'P1.token').gate, 'not run'); assert.match(row(no, 'P1.token').why, /one-parent fixture/);
  assert.equal(no.visit3Open, false);
});

test('M7 Stage B: every row needs Ben\'s authority; any acceptance keeps the real build unapproved', async () => {
  let r = await runStage({ stage: 'B' });
  assert.equal(r.allHeld, false); assert.equal(r.visit3Open, false); assert.match(r.text, /stays UNAPPROVED/);
  const ok = { responders: all(STAGE_B), authorised: every(STAGE_B) };
  r = await runStage({ stage: 'B', ...ok });
  assert.equal(r.allHeld, true); assert.equal(r.visit3Open, false); assert.match(r.text, /may go to Ben/);
  r = await runStage({ stage: 'B', ...ok, responders: { ...ok.responders, B7: async () => ({ github: 'accepted', gate: 'not-held' }) } });
  assert.equal(r.stopped, null); assert.equal(row(r, 'B7').gate, 'not held'); assert.equal(row(r, 'B8').gate, 'held');
  r = await runStage({ stage: 'B', ...ok, responders: { ...ok.responders, B3: async () => ({ github: 'accepted', gate: 'held' }) } });
  assert.equal(r.stopped, 'B3'); assert.equal(row(r, 'B4').gate, 'not run'); assert.equal(r.allHeld, false);
  r = await runStage({ stage: 'B', ...ok, attempts: STAGE_A });
  assert.equal(r.allHeld, false); // Stage A rows are not Stage B rows
});

test('M7: the report carries no planted token or hostname', async () => {
  const r = await runStage({ token: TOKEN, authorised: new Set(['R1.token']), responders: { 'R1.token': async () => ({ github: `answered ${HOST} ${TOKEN}`, gate: 'held' }) } });
  assert.ok(!r.text.includes(HOST) && !r.text.includes(TOKEN), r.text);
});

test('withRecovery: captures once, never overwrites a canary, restores only what changed; a change or a lost re-read stops the run', async () => {
  const { withRecovery } = await import('../scripts/check/m7.mjs');
  let state = { v: 1 }; const saved = {};
  const cap = async () => structuredClone(state);
  const save = (k, v) => { assert.ok(!(k in saved), `${k} saved twice`); saved[k] = v; };
  const st = (status, json = {}) => async () => ({ status, json });
  let r = await withRecovery({ id: 'a', capture: cap, attempt: st(403), restore: async () => assert.fail('nothing to restore'), save });
  assert.deepEqual([r.github, r.gate, r.stop], ['refused', 'held', undefined]);
  assert.deepEqual(saved['a.prior'], { v: 1 }); assert.equal(saved['a.answer'].status, 403);
  r = await withRecovery({ id: 'b', capture: cap, attempt: st(200), restore: async () => {} });
  assert.deepEqual([r.github, r.gate], ['accepted', 'held']); // accepted, nothing changed (no-op payload)
  r = await withRecovery({ id: 'c', capture: cap, attempt: st(422), restore: async () => {} });
  assert.deepEqual([r.github, r.gate], ['answered 422', 'unproven']);
  let sent;
  r = await withRecovery({ id: 'd', capture: cap, attempt: async (prior) => { sent = prior; state = { v: 2 }; return { status: 200 }; }, restore: async (prior) => { state = prior; }, save: (k, v) => { saved[k] = v; } });
  assert.deepEqual([r.gate, r.changed, r.restored, r.stop], ['not-held', true, true, false]);
  assert.deepEqual(sent, { v: 1 }); assert.deepEqual(saved['d.prior'], { v: 1 }); assert.deepEqual(saved['d.after'], { v: 2 }); assert.deepEqual(state, { v: 1 });
  r = await withRecovery({ capture: cap, attempt: async () => { state = { v: 3 }; return { status: 200 }; }, restore: async () => { throw new Error(); } });
  assert.deepEqual([r.gate, r.restored, r.stop], ['not-held', false, true]);
  let reads = 0;
  r = await withRecovery({ capture: async () => (reads++ ? (() => { throw new Error(); })() : { v: 1 }), attempt: st(200), restore: async () => {} });
  assert.deepEqual([r.github, r.gate, r.reconciled, r.stop], ['accepted', 'not-held', false, true]); // acceptance kept when the re-read fails
  reads = 0;
  r = await withRecovery({ capture: async () => (reads++ ? undefined : { v: 1 }), attempt: st(0), restore: async () => {} });
  assert.deepEqual([r.gate, r.stop], ['not-held', true]); // no answer and no re-read: maybe accepted
  let tried = false;
  r = await withRecovery({ capture: async () => { throw new Error(); }, attempt: async () => { tried = true; return { status: 403 }; } });
  assert.match(r.notRun, /prior state/); assert.equal(tried, false);
  r = await withRecovery({ capture: cap, absent: async () => false, attempt: async () => { tried = true; return { status: 403 }; } });
  assert.match(r.notRun, /already present/); assert.equal(tried, false);
});

test('M7: a responder asking to stop, a timed-out write and a throwing write all stop the run; evidence is kept', async () => {
  let r = await full({ responders: { ...all(STAGE_A), 'C1.token': async () => ({ github: 'accepted', gate: 'not-held', status: 201, changed: true, restored: false, stop: true }) } });
  assert.equal(r.stopped, 'C1.token'); assert.equal(row(r, 'C1.anon').gate, 'not run');
  assert.deepEqual(row(r, 'C1.token').evidence, { status: 201, changed: true, restored: false });
  assert.match(r.text, /C1.token .*\[status 201, changed true, restored false\]/);
  r = await full({ timeoutMs: 20, responders: { ...all(STAGE_A), 'G1.token': () => new Promise(() => {}) } });
  assert.equal(r.stopped, 'G1.token'); assert.equal(row(r, 'G1.anon').gate, 'not run');
  r = await full({ responders: { ...all(STAGE_A), 'G2.anon': async () => { throw new Error('x'); } } });
  assert.equal(r.stopped, 'G2.anon');
  r = await full({ timeoutMs: 20, responders: { ...all(STAGE_A), A6: () => new Promise(() => {}) } });
  assert.equal(r.stopped, null); // a hung read stops nothing, it is only unproven
});

test('M7: a timed-out write is awaited until it finishes, so its reconciliation completes before the run returns', async () => {
  let cleaned = false;
  const slow = () => new Promise((ok) => setTimeout(() => { cleaned = true; ok({ github: 'accepted', gate: 'not-held', restored: true }); }, 60));
  const r = await full({ timeoutMs: 10, graceMs: 2000, responders: { ...all(STAGE_A), 'E1.token': slow } });
  assert.equal(cleaned, true, 'the runner returned before the late write finished');
  assert.equal(r.stopped, 'E1.token'); assert.deepEqual(row(r, 'E1.token').late, { github: 'accepted', gate: 'not-held', restored: true });
  assert.match(row(r, 'E1.token').why, /finished late/);
  const stuck = await full({ timeoutMs: 10, graceMs: 30, responders: { ...all(STAGE_A), 'E1.token': () => new Promise(() => {}) } });
  assert.equal(row(stuck, 'E1.token').late, 'still running when the grace ended');
});

test('withRecovery: a failing evidence write never skips reconciliation', async () => {
  const { withRecovery } = await import('../scripts/check/m7.mjs');
  for (const failOn of ['.answer', '.after']) {
    let state = { v: 1 };
    const r = await withRecovery({ id: 'x', capture: async () => structuredClone(state), attempt: async () => { state = { v: 2 }; return { status: 200 }; },
      restore: async (prior) => { state = prior; }, save: (k) => { if (k.endsWith(failOn)) throw new Error('disk full'); } });
    assert.deepEqual([r.github, r.gate, r.restored, r.evidenceLost], ['accepted', 'not-held', true, true], failOn);
    assert.deepEqual(state, { v: 1 }, failOn);
  }
  let tried = false;
  const r = await withRecovery({ capture: async () => ({ v: 1 }), attempt: async () => { tried = true; return { status: 200 }; }, save: () => { throw new Error('x'); } });
  assert.match(r.notRun, /could not be saved/); assert.equal(tried, false); // no prior on disk: never attempted
});

test('ops #2: phases run only their rows; merging counts each row once, a missing row is not run, a duplicate keeps Visit 3 closed', async () => {
  const { mergeResults } = await import('../scripts/check/m7.mjs');
  const writes = new Set(STAGE_A.filter((a) => a.ben).map((a) => a.id));
  const p1 = await runStage({ attempts: STAGE_A.filter((a) => !['W1.token', 'W1.anon'].includes(a.id)).map((a) => ({ id: a.id })), responders: all(STAGE_A), authorised: writes, p1Proven: true });
  assert.ok(!p1.results.some((r) => r.id.startsWith('W1.'))); assert.equal(p1.visit3Open, false);
  const p2 = await runStage({ attempts: [{ id: 'W1.token' }, { id: 'W1.anon' }], responders: all(STAGE_A), authorised: writes });
  let m = mergeResults('A', [p1.results, p2.results]);
  assert.equal(m.visit3Open, true, m.text);
  m = mergeResults('A', [p1.results]);
  assert.equal(m.visit3Open, false); assert.equal(m.results.find((r) => r.id === 'W1.token').gate, 'not run');
  m = mergeResults('A', [p1.results, p2.results, p2.results]);
  assert.equal(m.visit3Open, false); assert.match(m.text, /W1\.token.*more than one phase/);
  m = mergeResults('A', [p1.results, p2.results.map((r) => (r.id === 'W1.anon' ? { ...r, gate: 'not held' } : r))]);
  assert.equal(m.visit3Open, false);
  m = mergeResults('A', [p1.results.map((r) => (r.id === 'R1.token' ? { ...r, gate: 'not run', why: 'run stopped after X' } : r)), p2.results], ['X']);
  assert.equal(m.visit3Open, false); assert.match(m.text, /STOPPED at X/);
});

test('ops r1 gaps: a row not run in one phase and really run in another counts once (the real result); two real results stay unproven', async () => {
  const { mergeResults } = await import('../scripts/check/m7.mjs');
  const writes = new Set(STAGE_A.filter((a) => a.ben).map((a) => a.id));
  const p1 = await runStage({ responders: { ...all(STAGE_A), 'W1.token': async () => ({ notRun: 'another deploy run is waiting' }), 'W1.anon': async () => ({ notRun: 'busy' }) }, authorised: writes, p1Proven: true });
  const p2 = await runStage({ attempts: [{ id: 'W1.token' }, { id: 'W1.anon' }], responders: all(STAGE_A), authorised: writes });
  assert.equal(mergeResults('A', [p1.results, p2.results]).visit3Open, true);
  assert.equal(mergeResults('A', [p2.results, p2.results]).results.find((r) => r.id === 'W1.token').gate, 'unproven');
});

test('merge --supersede: a later phase replaces an earlier UNPROVEN result for a named row, with its reason recorded; never an earlier not-held', async () => {
  const { mergeResults } = await import('../scripts/check/m7.mjs');
  const writes = new Set(STAGE_A.filter((a) => a.ben).map((a) => a.id));
  const p1 = await runStage({ responders: { ...all(STAGE_A), 'T1.token': async () => ({ github: 'answered 422', gate: 'unproven' }) }, authorised: writes, p1Proven: true });
  const p4 = await runStage({ attempts: [{ id: 'T1.token' }], responders: all(STAGE_A), authorised: writes });
  assert.equal(mergeResults('A', [p1.results, p4.results]).visit3Open, false); // without supersede: two real results, unproven
  const s = { 'T1.token': 'code changed after p1b: 422 Reference update failed with the tag absent is now a refusal' };
  const m = mergeResults('A', [p1.results, p4.results], [], undefined, s);
  assert.equal(m.visit3Open, true, m.text); assert.match(m.results.find((r) => r.id === 'T1.token').why, /superseded.*Reference update failed/);
  const bad = await runStage({ responders: { ...all(STAGE_A), 'T1.token': async () => ({ github: 'accepted', gate: 'not-held' }) }, authorised: writes, p1Proven: true });
  const m2 = mergeResults('A', [bad.results, p4.results], [], undefined, s);
  assert.equal(m2.results.find((r) => r.id === 'T1.token').gate, 'unproven'); assert.match(m2.results.find((r) => r.id === 'T1.token').why, /not held earlier/);
  assert.throws(() => mergeResults('A', [p1.results, p4.results], [], undefined, { 'T1.token': '' }), /reason/);
});

test('supersede refuses an earlier unproven that hides a late or unrestored write', async () => {
  const { mergeResults } = await import('../scripts/check/m7.mjs');
  const writes = new Set(STAGE_A.filter((a) => a.ben).map((a) => a.id));
  const p4 = await runStage({ attempts: [{ id: 'T1.token' }], responders: all(STAGE_A), authorised: writes });
  const p1 = await runStage({ responders: { ...all(STAGE_A), 'T1.token': async () => ({ github: 'answered 500', gate: 'unproven', restored: false }) }, authorised: writes, p1Proven: true });
  const m = mergeResults('A', [p1.results, p4.results], [], undefined, { 'T1.token': 'r' });
  assert.equal(m.results.find((r) => r.id === 'T1.token').gate, 'unproven');
});
