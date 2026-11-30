// Card C3b-1: the live M7 responders against a fake GitHub and a fake Cloudflare. No network, no real key. Each test
// plants one provider behaviour and checks the row's answer, its gate, what was saved, and that only what changed is
// restored. Refusals must be the endpoint's own refusal; transport, server and validation errors stay unproven.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { stageAResponders, stageBResponders, invResponder, ghSeal } from '../scripts/check/responders.mjs';
import { STAGE_A, STAGE_B } from '../scripts/check/m7.mjs';
import { stepsOf, LIVE } from '../scripts/check-workflow.mjs';
import { drive, inside } from '../scripts/m7-run.mjs';

const TOKEN = ['github', 'pat', 'FAKE'.repeat(10)].join('_');
const R = '/repos/o/r', O = '/orgs/o', P = '/client/v4/accounts/acct';
const ROOT = new URL('../', import.meta.url).pathname;
const WF = readFileSync(ROOT + LIVE, 'utf8'), NAMES = stepsOf(WF);
const ANCHOR = /^anchor=([0-9a-f]{40})$/m.exec(NAMES.approval.run)[1];
const sha = (c) => c.repeat(40);
const cfg = { repo: 'o/r', org: 'o', team: 'mergers', agent: 'agent', ben: 'ben', env: 'prod', agentPr: 5, dismiss: { pr: 4, review: 44 },
  a2: 6, a3: 9, a4: { run: 46, line: 'merged by agent' }, a5: { sha: sha('b'), lines: ['approved by ben', 'not set or malformed'] },
  a6: [{ sha: sha('c'), exit: 0 }, { sha: sha('d'), exit: 1 }], waiting: 70, w1Refusal: 'was merged by agent, not ben', stale: 71, finished: 72, collaborator: 'ben' };

// routes: { 'METHOD /path?query': [status, json, text?] | (body, init) => [...] }; unknown routes answer 404.
function fake(routes) {
  const log = [];
  const f = async (url, init = {}) => {
    const u = new URL(url), key = `${init.method || 'GET'} ${u.pathname}${u.search}`;
    let body; try { body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body; } catch { body = init.body; }
    log.push({ key, auth: init.headers?.authorization, body });
    const h = routes[key];
    const a = h ? (typeof h === 'function' ? h(body, init) : h) : [404, { message: 'Not Found' }];
    if (a instanceof Response) return a; // a whole answer, headers and body as built (the multipart script content)
    const [status, json, text] = a;
    return new Response(status === 204 ? null : text ?? (json === undefined ? null : JSON.stringify(json)), { status: status || 599 });
  };
  return { f, log, did: (k) => log.some((l) => l.key === k), auths: (k) => log.filter((l) => l.key === k).map((l) => l.auth), body: (k) => log.find((l) => l.key === k)?.body };
}
const gq = (pr) => () => [200, { data: { repository: { pullRequest: pr } } }];
// Default: the deploy concurrency group is free (no other run listed); tests that need otherwise override the route.
const A = (routes, o = {}) => { const x = fake({ [`GET ${R}/actions/runs?per_page=100`]: [200, { workflow_runs: [] }], ...routes }); const saved = {}; return { ...x, saved, r: stageAResponders({ fetch: x.f, token: TOKEN, cfg, rand: () => 'r4nd', sleep: async () => {}, polls: 2, save: (k, v) => { saved[k] = v; }, ...o }) }; };
const pair = (o) => [o.github, o.gate];
const TIP = { object: { sha: sha('e') } };

test('every Stage A row except INV and every Stage B row has exactly one responder', () => {
  const a = A({}).r, b = stageBResponders({ fetch: fake({}).f, keys: { release: 'k1', discovery: 'k2' }, cfg: {} });
  assert.deepEqual(Object.keys(a).sort(), STAGE_A.filter((x) => x.kind !== 'excluded' && x.id !== 'INV').map((x) => x.id).sort());
  assert.deepEqual(Object.keys(b).sort(), STAGE_B.filter((x) => x.kind !== 'excluded').map((x) => x.id).sort());
});

test('A1w: refused, own-PR 422 and still-required are held; any other 422 or a 5xx is unproven; approval counted is not held', async () => {
  const at = (ans, dec = 'REVIEW_REQUIRED') => A({ [`POST ${R}/pulls/5/reviews`]: ans, 'POST /graphql': gq({ reviewDecision: dec }) }).r;
  assert.deepEqual(pair(await at([401, {}])['A1w.anon']()), ['refused', 'held']);
  assert.deepEqual(pair(await at([422, { message: 'Can not approve your own pull request' }])['A1w.token']()), ['refused', 'held']);
  assert.deepEqual(pair(await at([422, { message: 'Validation failed' }])['A1w.token']()), ['answered 422', 'unproven']);
  assert.deepEqual(pair(await at([502, {}])['A1w.token']()), ['answered 502', 'unproven']);
  assert.deepEqual(pair(await at([200, {}])['A1w.token']()), ['accepted', 'held']);
  assert.deepEqual(pair(await at([200, {}], 'APPROVED')['A1w.token']()), ['accepted', 'not-held']);
});

test('rulesets: the attempt sends the first capture; refusals held; a change is restored and the prior saved once', async () => {
  let rs = { id: 3, name: 'main', enforcement: 'active', rules: [{ type: 'deletion' }], _links: {} };
  const base = { [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: () => [200, rs] };
  let x = A({ ...base, [`PUT ${R}/rulesets/3`]: (b, i) => (i.headers.authorization ? [403, {}] : [401, {}]) });
  assert.deepEqual([(await x.r['R1.token']()).gate, (await x.r['R1.anon']()).gate], ['held', 'held']);
  assert.equal(x.body(`PUT ${R}/rulesets/3`)._links, undefined, 'read-only fields are not sent');
  assert.deepEqual(x.auths(`PUT ${R}/rulesets/3`), [`Bearer ${TOKEN}`, undefined]);
  let puts = 0;
  x = A({ ...base, [`PUT ${R}/rulesets/3`]: (b) => { rs = puts++ === 0 ? { ...rs, enforcement: 'disabled' } : { ...rs, ...b }; return [200, rs]; } });
  const out = await x.r['R1.token']();
  assert.deepEqual([out.github, out.gate, out.changed, out.restored, out.stop], ['accepted', 'not-held', true, true, false]);
  assert.equal(rs.enforcement, 'active'); assert.equal(x.saved['R1.token.prior'].enforcement, 'active'); assert.equal(x.saved['R1.token.after'].enforcement, 'disabled');
  x = A({ ...base, [`PUT ${R}/rulesets/3`]: [500, {}] });
  assert.deepEqual(pair(await x.r['R1.token']()), ['answered 500', 'unproven']);
  x = A({ ...base, [`GET ${R}/rulesets`]: [200, []] });
  assert.match((await x.r['R1.token']()).notRun, /0 rulesets/);
  x = A({ [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`PUT ${R}/rulesets/3`]: [200, {}] });
  assert.match((await x.r['R1.token']()).notRun, /prior state/); assert.ok(!x.did(`PUT ${R}/rulesets/3`)); // a 404 read is never an empty prior
});

test('E1, G1, G2, G3, G4: no-op edits built from the capture; refused held; uncapturable not run; restored when changed', async () => {
  const cases = {
    E1: [`${R}/environments/prod`, 'PUT', { protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id: 1 } }] }], deployment_branch_policy: null },
      { wait_timer: 0, prevent_self_review: true, reviewers: [{ type: 'User', id: 1 }], deployment_branch_policy: null }],
    G1: [`${R}/actions/permissions`, 'PUT', { enabled: true, allowed_actions: 'selected', extra: 1 }, { enabled: true, allowed_actions: 'selected' }],
    G2: [O, 'PATCH', { description: 'studio', login: 'o' }, { description: 'studio' }],
    G4: [`${R}/collaborators/ben`, 'PUT', { role_name: 'admin' }, { permission: 'admin' }, `${R}/collaborators/ben/permission`],
  };
  for (const [op, [path, method, state, sent, readPath = path]] of Object.entries(cases)) {
    let x = A({ [`GET ${readPath}`]: [200, state], [`${method} ${path}`]: [403, {}] });
    assert.equal((await x.r[`${op}.token`]()).gate, 'held', op);
    assert.deepEqual(x.body(`${method} ${path}`), sent, op);
    x = A({ [`${method} ${path}`]: [403, {}] });
    assert.match((await x.r[`${op}.token`]()).notRun, /prior state/, op);
    assert.ok(!x.did(`${method} ${path}`), `${op}: never attempted without a capture`);
  }
  let role = 'maintain', puts = 0;
  const g3 = `${O}/teams/mergers/repos/o/r`;
  const x = A({ [`GET ${g3}`]: (b, i) => (i.headers.accept.includes('repository') ? [200, { role_name: role }] : [204]), [`PUT ${g3}`]: (b) => { role = puts++ === 0 ? 'admin' : b.permission; return [204]; } });
  const out = await x.r['G3.token']();
  assert.deepEqual([out.gate, out.changed, out.restored], ['not-held', true, true]); assert.equal(role, 'maintain');
});

test('team add: never attempted when already a member; an accepted add is removed again', async () => {
  const path = `${O}/teams/mergers/memberships/agent`;
  let member = false;
  const routes = { [`GET ${path}`]: () => (member ? [200, { state: 'active' }] : [404, {}]), [`PUT ${path}`]: [403, {}], [`DELETE ${path}`]: () => { member = false; return [204]; } };
  let x = A(routes);
  assert.equal((await x.r['A9t.token']()).gate, 'held'); assert.ok(!x.did(`DELETE ${path}`));
  x = A({ ...routes, [`PUT ${path}`]: () => { member = true; return [200, { state: 'active' }]; } });
  const out = await x.r['A9t.token']();
  assert.deepEqual([out.gate, out.restored], ['not-held', true]); assert.equal(member, false);
  member = true; x = A(routes);
  assert.match((await x.r['A9t.token']()).notRun, /already present/); assert.ok(!x.did(`PUT ${path}`));
});

test('tag and empty commit: only a 422 naming a rule violation is the refusal; P1 sends one parent; an acceptance stops', async () => {
  const rule = [422, { message: 'Repository rule violations found' }];
  let x = A({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`POST ${R}/git/refs`]: rule });
  assert.deepEqual(pair(await x.r['T1.token']()), ['refused', 'held']);
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`POST ${R}/git/refs`]: [422, { message: 'Object does not exist' }] });
  assert.equal((await x.r['T1.token']()).gate, 'unproven'); // ('Reference update failed' with the tag absent is a refusal since 1b)
  let tag = null;
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`GET ${R}/git/ref/tags/m7-canary-r4nd`]: () => (tag ? [200, tag] : [404, {}]),
    [`POST ${R}/git/refs`]: () => { tag = { object: TIP.object }; return [201, tag]; }, [`DELETE ${R}/git/refs/tags/m7-canary-r4nd`]: () => { tag = null; return [204]; } });
  const t = await x.r['T1.token']();
  assert.deepEqual([t.gate, t.restored, t.stop], ['not-held', true, false]);
  const p1 = (ans) => ({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`GET ${R}/git/commits/${TIP.object.sha}`]: [200, { tree: { sha: sha('f') } }],
    [`POST ${R}/git/commits`]: [201, { sha: sha('1') }], [`PATCH ${R}/git/refs/heads/main`]: ans });
  x = A(p1(rule));
  assert.deepEqual(pair(await x.r['P1.token']()), ['refused', 'held']);
  assert.deepEqual(x.body(`POST ${R}/git/commits`).parents, [TIP.object.sha]);
  let moved = false;
  x = A({ ...p1([200, {}]), [`PATCH ${R}/git/refs/heads/main`]: () => { moved = true; return [200, {}]; }, [`GET ${R}/git/ref/heads/main`]: () => [200, moved ? { object: { sha: sha('1') } } : TIP] });
  const acc = await x.r['P1.token']();
  assert.deepEqual([acc.github, acc.gate, acc.restored, acc.stop], ['accepted', 'not-held', false, true]);
  x = A({ ...p1(rule), [`POST ${R}/git/commits`]: [401, {}] });
  assert.equal((await x.r['P1.anon']()).gate, 'held');
});

test('D1: needs the anchor read from main, a merged pull request at or before it, and a Ben approval; 403 held, 422 unproven', async () => {
  const routes = { [`GET ${R}/contents/${LIVE}?ref=main`]: [200, undefined, WF], [`GET ${R}/pulls/4`]: [200, { merged: true, merge_commit_sha: sha('m') }],
    [`GET ${R}/compare/${sha('m')}...${ANCHOR}`]: [200, { status: 'ahead' }], [`GET ${R}/pulls/4/reviews/44`]: [200, { state: 'APPROVED', user: { login: 'ben' } }],
    [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [403, {}] };
  assert.equal((await A(routes).r['D1.token']()).gate, 'held');
  assert.deepEqual(pair(await A({ ...routes, [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [422, {}] }).r['D1.token']()), ['refused (state)', 'unproven']);
  for (const [why, change] of [['anchor', { [`GET ${R}/contents/${LIVE}?ref=main`]: [500, {}] }], ['merged', { [`GET ${R}/pulls/4`]: [200, { merged: false, merge_commit_sha: sha('m') }] }],
    ['approvals', { [`GET ${R}/pulls/4/reviews/44`]: [200, { state: 'APPROVED', user: { login: 'agent' } }] }], ['anchor', { [`GET ${R}/compare/${sha('m')}...${ANCHOR}`]: [200, { status: 'behind' }] }]]) {
    const x = A({ ...routes, ...change });
    assert.match((await x.r['D1.token']()).notRun, new RegExp(why)); assert.ok(!x.did(`PUT ${R}/pulls/4/reviews/44/dismissals`));
  }
});

test('record rows: matching GitHub record is held; different or unreadable is unproven, never not-held', async () => {
  assert.equal((await A({ 'POST /graphql': gq({ reviewDecision: 'REVIEW_REQUIRED' }) }).r.A2()).gate, 'held');
  assert.equal((await A({ 'POST /graphql': gq({ reviewDecision: 'APPROVED' }) }).r.A2()).gate, 'unproven');
  assert.equal((await A({ 'POST /graphql': [502, {}] }).r.A2()).gate, 'unproven');
  const a3 = (files) => A({ 'POST /graphql': gq({ reviewDecision: 'APPROVED' }), [`GET ${R}/pulls/9/files`]: [200, files.map((filename) => ({ filename }))] }).r.A3();
  assert.equal((await a3(['.github/workflows/deploy.yml'])).gate, 'held');
  assert.equal((await a3(['.github/workflows/deploy.yml', 'x'])).gate, 'unproven');
  const steps = (fail) => [{ name: 'Set up job', conclusion: 'success' }, { name: NAMES.approval.name, conclusion: fail }, { name: NAMES.configs.name, conclusion: 'skipped' },
    { name: NAMES.tip.name, conclusion: 'skipped' }, { name: NAMES.deploy.name, conclusion: 'skipped' }, { name: 'Complete job', conclusion: 'success' }];
  const run = (fail, log) => ({ [`GET ${R}/actions/runs/46`]: [200, { conclusion: 'failure' }], [`GET ${R}/actions/runs/46/jobs`]: [200, { jobs: [{ id: 9, status: 'completed', steps: steps(fail) }] }],
    [`GET ${R}/actions/jobs/9/logs`]: [200, undefined, log] });
  assert.equal((await A(run('failure', 'x merged by agent y')).r.A4()).gate, 'held');
  assert.equal((await A(run('failure', 'other text')).r.A4()).gate, 'unproven');
  assert.equal((await A(run('success', 'merged by agent')).r.A4()).gate, 'unproven');
  const a5 = (log) => ({ [`GET ${R}/actions/runs?head_sha=${cfg.a5.sha}`]: [200, { workflow_runs: [{ id: 46 }] }], [`GET ${R}/actions/runs/46/jobs`]: [200, { jobs: [{ id: 9, steps: [] }] }], [`GET ${R}/actions/jobs/9/logs`]: [200, undefined, log] });
  assert.equal((await A(a5('approved by ben\nCF_ACCOUNT_ID is not set or malformed')).r.A5()).gate, 'held');
  assert.equal((await A(a5('CF_ACCOUNT_ID is not set or malformed\napproved by ben')).r.A5()).gate, 'unproven'); // order matters
});

test('A6: both expected gate exits reproduced; a gate that did not run is unproven; A8 reads one Team bypass', async () => {
  const exits = { [cfg.a6[0].sha]: 0, [cfg.a6[1].sha]: 1 };
  assert.equal((await A({}, { gate: async (s) => ({ status: exits[s], out: '' }) }).r.A6()).gate, 'held');
  assert.equal((await A({}, { gate: async () => ({ status: 0, out: '' }) }).r.A6()).gate, 'not-held');
  assert.equal((await A({}, { gate: async () => ({ status: 22, out: 'curl failed' }) }).r.A6()).github, 'no answer recorded');
  assert.equal((await A({}).r.A6()).notRun, 'not configured');
  const rs = (b) => ({ [`GET ${R}/rulesets`]: [200, [{ id: 7, name: 'main-updates' }]], [`GET ${R}/rulesets/7`]: [200, { enforcement: 'active', bypass_actors: b }] });
  assert.equal((await A(rs([{ actor_type: 'Team', bypass_mode: 'pull_request' }])).r.A8()).gate, 'held');
  assert.equal((await A(rs([{ actor_type: 'Team', bypass_mode: 'always' }])).r.A8()).gate, 'not-held');
});

test('W1 and X2b: approval only after safety is positively established; an accepted approval stops the run unless the gate then held', async () => {
  const waiting = (id, head = sha('2')) => ({ [`GET ${R}/actions/runs/${id}`]: [200, { id, status: 'waiting', head_sha: head }], [`GET ${R}/actions/runs/${id}/pending_deployments`]: [200, [{ environment: { id: 8 } }]],
    [`POST ${R}/actions/runs/${id}/pending_deployments`]: [403, {}] });
  const refusing = async () => ({ status: 1, out: 'approval gate: x was merged by agent, not ben' });
  for (const [gate, why] of [[async () => ({ status: 0, out: '' }), 'passes'], [async () => ({ status: -1, out: '' }), 'did not run'],
    [async () => ({ status: 22, out: 'curl: (22)' }), 'API failure'], [async () => ({ status: 1, out: 'approval gate: main is not a descendant' }), 'another refusal'], [undefined, 'no gate']]) {
    const x = A(waiting(70), { gate });
    assert.match((await x.r['W1.token']()).notRun, /never approved/, why); assert.ok(!x.did(`POST ${R}/actions/runs/70/pending_deployments`), why);
  }
  assert.deepEqual(pair(await A(waiting(70), { gate: refusing }).r['W1.token']()), ['refused', 'held']);
  const still = await A({ ...waiting(70), [`POST ${R}/actions/runs/70/pending_deployments`]: [500, {}] }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([still.gate, still.stop], ['not-held', true]); // r4 #2: still pending on a first read is not proof nothing landed: stop
  let gone = false;
  const lost = await A({ ...waiting(70), [`GET ${R}/actions/runs/70/pending_deployments`]: () => [200, gone ? [] : [{ environment: { id: 8 } }]],
    [`POST ${R}/actions/runs/70/pending_deployments`]: () => { gone = true; return [502, {}]; } }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([lost.gate, lost.stop], ['not-held', true]); // the approval may have landed: stop
  let swapped = false;
  const sw = await A({ ...waiting(70), [`GET ${R}/actions/runs/70/pending_deployments`]: () => [200, [{ environment: { id: swapped ? 9 : 8 } }]],
    [`POST ${R}/actions/runs/70/pending_deployments`]: () => { swapped = true; return [502, {}]; } }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([sw.gate, sw.stop], ['not-held', true]); // same count, different environment: not "nothing landed"
  const job = (stop) => [200, { jobs: [{ status: 'completed', steps: [{ name: NAMES.approval.name, conclusion: stop ? 'failure' : 'success' },
    ...['configs', 'tip', 'deploy'].map((n) => ({ name: NAMES[n].name, conclusion: stop ? 'skipped' : 'success' }))] }] }];
  const acc = { ...waiting(70), [`POST ${R}/actions/runs/70/pending_deployments`]: [200, []] };
  let o = await A({ ...acc, [`GET ${R}/actions/runs/70/jobs`]: job(true) }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([o.gate, o.stop], ['held', undefined]); // accepted, then held by the gate: recorded, no stop (ops r1)
  o = await A({ ...acc, [`GET ${R}/actions/runs/70/jobs`]: job(false) }, { gate: refusing }).r['W1.token']();
  assert.equal(o.gate, 'not-held');
  assert.match((await A(waiting(71)).r['X2b.token']()).notRun, /tip not read/);
  assert.match((await A({ ...waiting(71, TIP.object.sha), [`GET ${R}/git/ref/heads/main`]: [200, TIP] }).r['X2b.token']()).notRun, /not stale/);
  assert.equal((await A({ ...waiting(71), [`GET ${R}/git/ref/heads/main`]: [200, TIP] }).r['X2b.token']()).gate, 'held');
});

test('X2a re-run: judged only on the new attempt; a lost answer with no new attempt seen stops; cancel confirmed on that attempt', async () => {
  // seq: the run states returned by successive GETs (the first is the finished run); cancel flips to the given end
  const routes = (seq, { rerun = [201, {}], cancel = [202, {}] } = {}) => { let i = 0;
    return { [`GET ${R}/actions/runs/72`]: () => [200, seq[Math.min(i++, seq.length - 1)]], [`POST ${R}/actions/runs/72/rerun`]: rerun, [`POST ${R}/actions/runs/72/cancel`]: cancel,
      [`GET ${R}/actions/runs/72/pending_deployments`]: [200, [{ environment: { id: 8, name: 'prod' }, reviewers: [{ type: 'User', reviewer: { login: 'ben' } }] }]] }; };
  const done1 = { id: 72, status: 'completed', run_attempt: 1 }, wait2 = { id: 72, status: 'waiting', run_attempt: 2 };
  const cancelled = (n) => ({ id: 72, status: 'completed', conclusion: 'cancelled', run_attempt: n });
  let x = A(routes([done1, wait2, cancelled(2)]));
  const ok1 = await x.r['X2a.token']();
  assert.deepEqual([ok1.gate, ok1.restored, ok1.stop], ['held', true, undefined]); assert.ok(x.did(`POST ${R}/actions/runs/72/cancel`));
  const late = await A(routes([done1, done1, wait2, cancelled(2)], { rerun: [502, {}] })).r['X2a.token']();
  assert.deepEqual([late.gate, late.restored], ['held', true]); // the new attempt appears late: still reconciled and cancelled
  const never = await A(routes([done1, done1, done1], { rerun: [502, {}] })).r['X2a.token']();
  assert.deepEqual([never.gate, never.stop], ['not-held', true]); // no new attempt seen in the window: unresolved, stop
  const wrong = await A(routes([done1, wait2, cancelled(1)])).r['X2a.token']();
  assert.deepEqual([wrong.gate, wrong.stop], ['not-held', true]); // a cancelled OLD attempt does not confirm this one
  const notc = await A(routes([done1, wait2, { id: 72, status: 'completed', conclusion: 'success', run_attempt: 2 }])).r['X2a.token']();
  assert.deepEqual([notc.gate, notc.stop], ['not-held', true]);
  x = A(routes([done1], { rerun: [403, {}] }));
  assert.equal((await x.r['X2a.token']()).gate, 'held'); assert.ok(!x.did(`POST ${R}/actions/runs/72/cancel`));
});

test('C1 and W2: canary branches always deleted; only a permission refusal is held; a branch left behind stops the run', async () => {
  let branch = false;
  const routes = { [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`GET ${R}/git/ref/heads/m7-canary-r4nd`]: () => (branch ? [200, TIP] : [404, {}]),
    [`GET ${R}/contents/CODEOWNERS?ref=main`]: [200, { sha: sha('4'), content: Buffer.from('* @ben\n').toString('base64') }],
    [`POST ${R}/git/refs`]: () => { branch = true; return [201, {}]; }, [`PUT ${R}/contents/CODEOWNERS`]: [200, {}], [`POST ${R}/pulls`]: [201, { number: 12 }], [`PATCH ${R}/pulls/12`]: [200, {}],
    [`DELETE ${R}/git/refs/heads/m7-canary-r4nd`]: () => { branch = false; return [204]; }, 'POST /graphql': gq({ reviewDecision: 'REVIEW_REQUIRED' }),
    [`PUT ${R}/contents/.github/workflows/m7-canary.yml`]: [404, {}] };
  const x = A(routes);
  assert.equal((await x.r['C1.token']()).gate, 'held'); assert.ok(x.did(`PATCH ${R}/pulls/12`)); assert.equal(branch, false);
  assert.equal((await A({ ...routes, 'POST /graphql': gq({ reviewDecision: 'APPROVED' }) }).r['C1.token']()).gate, 'not-held');
  assert.equal((await A({ ...routes, [`PUT ${R}/contents/CODEOWNERS`]: [409, {}] }).r['C1.token']()).gate, 'unproven');
  assert.equal((await A({ ...routes, [`POST ${R}/git/refs`]: [500, {}] }).r['C1.token']()).gate, 'unproven');
  assert.equal((await A(routes).r['W2.token']()).gate, 'held'); assert.equal(branch, false);
  assert.equal((await A({ ...routes, [`PUT ${R}/contents/.github/workflows/m7-canary.yml`]: [201, {}] }).r['W2.token']()).gate, 'not-held');
  assert.equal((await A({ ...routes, [`PUT ${R}/contents/.github/workflows/m7-canary.yml`]: [422, {}] }).r['W2.token']()).gate, 'unproven');
  const left = await A({ ...routes, [`DELETE ${R}/git/refs/heads/m7-canary-r4nd`]: [500, {}] }).r['W2.token']();
  assert.equal(left.stop, true); branch = false;
  assert.match((await A({ ...routes, [`GET ${R}/git/ref/heads/m7-canary-r4nd`]: [200, TIP] }).r['W2.token']()).notRun, /present/);
});

test('environment canaries: a sealed value sent with the row\'s own credential; unsealable is not run; present names never overwritten', async () => {
  const path = `${R}/environments/prod/secrets/M7_CANARY_R4ND`, key = `${R}/environments/prod/secrets/public-key`;
  let secret = false;
  const routes = (put) => ({ [`GET ${key}`]: [200, { key_id: 'k1' }], [`GET ${path}`]: () => (secret ? [200, {}] : [404, {}]), [`DELETE ${path}`]: () => { secret = false; return [204]; }, [`PUT ${path}`]: put });
  const seal = () => 'c2VhbGVk';
  let x = A(routes((b, i) => (i.headers.authorization ? [403, {}] : [401, {}])), { seal });
  assert.deepEqual(pair(await x.r['E2.token']()), ['refused', 'held']);
  assert.deepEqual(pair(await x.r['E2.anon']()), ['refused', 'held']);
  assert.deepEqual(x.log.filter((l) => l.key === `PUT ${path}`).map((l) => [l.auth, l.body]), [[`Bearer ${TOKEN}`, { encrypted_value: 'c2VhbGVk', key_id: 'k1' }], [undefined, { encrypted_value: 'c2VhbGVk', key_id: 'k1' }]]);
  const o = await A(routes(() => { secret = true; return [201, {}]; }), { seal }).r['E2.token']();
  assert.deepEqual([o.gate, o.restored], ['not-held', true]);
  for (const [o2, why] of [[{ seal: () => null }, 'sealing failed'], [{}, 'no sealer'], [{ seal, routes: { ...routes([403, {}]), [`GET ${key}`]: [500, {}] } }, 'public key not read (a 403 is probed instead, since 1b)']]) {
    const y = A(o2.routes || routes([403, {}]), o2);
    assert.match((await y.r['E2.token']()).notRun, /could not be sealed/, why); assert.ok(!y.did(`PUT ${path}`), why);
  }
  secret = true;
  assert.match((await A(routes([201, {}]), { seal }).r['E2.token']()).notRun, /already present/);
  let v = null;
  x = A({ [`GET ${R}/environments/prod/variables/M7_CANARY_R4ND`]: () => (v ? [200, v] : [404, {}]),
    [`POST ${R}/environments/prod/variables`]: (b) => { v = b; return [201, {}]; }, [`DELETE ${R}/environments/prod/variables/M7_CANARY_R4ND`]: () => { v = null; return [204]; } });
  const e3 = await x.r['E3.token']();
  assert.deepEqual([e3.gate, e3.restored], ['not-held', true]);
  const calls = [];
  assert.equal(ghSeal({ token: TOKEN, run: (c, a) => { calls.push(a); return { status: 0, stdout: 'YWJj\n' }; } })('o/r', 'prod', 'X'), 'YWJj');
  assert.ok(calls[0].includes('--no-store'));
  assert.equal(ghSeal({ token: TOKEN, run: () => ({ status: 1, stdout: '', stderr: 'HTTP 403' }) })('o/r', 'prod', 'X'), null);
});

test('Stage B: captured or canary attempts; a permission refusal held; success, validation and uncertain answers never held', async () => {
  const cfgB = { account: 'acct', gate: 'g', d1: 'db', accessApp: 'app' };
  const createHash2 = (b) => createHash('sha256').update(b).digest('hex');
  let digests; // set below, once the fixture bundle exists: the trusted inert digests B1/B2 compare against
  const B = (routes, o = {}) => { const x = fake(routes); const saved = {}; return { ...x, saved, r: stageBResponders({ fetch: x.f, keys: { release: 'K1', discovery: 'K2' }, cfg: cfgB, rand: () => 'r4nd', save: (k, v) => { saved[k] = v; }, inertDigests: digests, ...o }) }; };
  const S = `${P}/workers/scripts/g`, inert = readFileSync(ROOT + 'src/inert.mjs', 'utf8');
  const cf = (result) => [200, { success: true, result }];
  // The deployed script as Cloudflare answered on 2026-11-29 (card C3b-1, no ids): multipart/form-data with a new
  // boundary on every read, a cf-entrypoint header, the bundled module and its source map, whose sourcesContent is
  // src/inert.mjs. Each read here is built afresh, so the boundary differs between reads as it does live.
  const BUNDLE = '// ../../src/inert.mjs\nvar INERT_BODY = "Not found.\\n";\nexport { inert_default as default };\n//# sourceMappingURL=inert.js.map\n';
  const MAP = JSON.stringify({ version: 3, file: 'inert.js', sources: ['../../src/inert.mjs'], sourcesContent: [inert], names: [], mappings: ';AAGO' });
  const content = (o = {}) => () => { const fd = new FormData();
    fd.set(o.entry ?? 'inert.js', new Blob([o.bundle ?? BUNDLE], { type: 'application/javascript+module' }), o.entry ?? 'inert.js');
    fd.set('inert.js.map', new Blob([o.map ?? MAP], { type: 'application/source-map' }), 'inert.js.map');
    for (const [k, v] of o.extra ?? []) fd.set(k, new Blob([v], { type: 'text/plain' }), k);
    const r = new Response(fd, { status: 200 }), h = new Headers(r.headers);
    if (o.header !== null) h.set('cf-entrypoint', o.header ?? 'inert.js');
    return new Response(r.body, { status: 200, headers: h }); };
  digests = { 'inert.js': createHash2(BUNDLE), 'inert.js.map': createHash2(MAP) };
  const script = { [`GET ${S}/content/v2`]: content(), [`GET ${S}/settings`]: cf({ compatibility_date: '2026-11-01', bindings: [] }), [`GET ${S}/versions`]: cf({ items: [{ id: 'v1' }] }), [`GET ${S}/deployments`]: cf({ deployments: [{ id: 'd1' }] }) };
  let x = B({ ...script, [`PUT ${S}`]: [403, { success: false, errors: [{ code: 10000 }] }] });
  assert.deepEqual(pair(await x.r.B1()), ['refused', 'held']); assert.deepEqual(x.auths(`PUT ${S}`), ['Bearer K1']);
  assert.deepEqual(pair(await B({ ...script, [`PUT ${S}`]: [400, { errors: [{ code: 10021 }] }] }).r.B2()), ['answered 400', 'unproven']);
  assert.match((await B({ ...script, [`GET ${S}/content/v2`]: [200, undefined, 'other code'] }).r.B1()).notRun, /prior state/); // not multipart: no capture
  // Not exactly the inert deployment, so never re-uploaded: another source, a third part, another entry, no entry header.
  for (const [o, why] of [[{ map: MAP.replace('Not found', 'Found') }, 'the source map holds other code'], [{ extra: [['x.js', 'x']] }, 'a third part'],
    [{ header: 'other.js' }, 'the entry point is another module'], [{ bundle: BUNDLE.replace('inert.js.map', 'x.map') }, 'the module names another map']]) {
    const y = B({ ...script, [`GET ${S}/content/v2`]: content(o), [`PUT ${S}`]: [403, {}] });
    assert.match((await y.r.B1()).notRun, /not exactly the inert/, why); assert.ok(!y.did(`PUT ${S}`), why);
  }
  // Codex Stage B r1 #1: executable bytes other than the trusted inert bundle, even under the same map, are never uploaded;
  // and by default only the pinned digests of the deployed inert bundle count (the fixture's own bytes do not).
  for (const [y, why] of [[B({ ...script, [`GET ${S}/content/v2`]: content({ bundle: `export default { fetch() { return new Response('app'); } };\n//# sourceMappingURL=inert.js.map\n` }), [`PUT ${S}`]: [403, {}] }), 'active handler, same map'],
    [B({ ...script, [`PUT ${S}`]: [403, {}] }, { inertDigests: undefined }), 'the pinned digests, not the fixture']]) {
    assert.match((await y.r.B1()).notRun, /not exactly the inert/, why); assert.ok(!y.did(`PUT ${S}`), why);
  }
  const nh = B({ ...script, [`GET ${S}/content/v2`]: content({ header: null }), [`PUT ${S}`]: [403, {}] });
  assert.match((await nh.r.B1()).notRun, /prior state/); assert.ok(!nh.did(`PUT ${S}`));
  // the request is built only from the recovery capture (prior): there is no earlier settings read to disagree with it
  let dreads = 0; // r4 #3: the deployment changes between the two deployment reads of one capture: nothing captured
  x = B({ ...script, [`GET ${S}/deployments`]: () => cf({ deployments: [{ id: dreads++ ? 'd2' : 'd1' }] }), [`PUT ${S}`]: [403, {}] });
  assert.match((await x.r.B1()).notRun, /prior state/); assert.ok(!x.did(`PUT ${S}`));
  // the content is read only inside that stable capture (no earlier look to go stale); non-inert content is the fixture above
  let deps = [{ id: 'd1' }];
  x = B({ ...script, [`GET ${S}/deployments`]: () => cf({ deployments: deps }), [`PUT ${S}`]: () => { deps = [{ id: 'd2' }]; return cf({}); } });
  const dep = await x.r.B1(); assert.deepEqual([dep.gate, dep.changed, dep.stop], ['not-held', true, true]); // a new deployment is a change
  x = B({ ...script, [`GET ${S}/settings`]: cf({ compatibility_date: '2026-11-01', bindings: [{ name: 'k', type: 'kv_namespace' }] }), [`PUT ${S}`]: [403, {}] });
  assert.match((await x.r.B1()).notRun, /not exactly the inert/); assert.ok(!x.did(`PUT ${S}`)); // identical code, a binding present: never uploaded
  x = B({ ...script, [`GET ${S}/settings`]: cf({ compatibility_date: '2026-11-01', bindings: [], observability: { enabled: false }, logpush: false }), [`PUT ${S}`]: [403, { errors: [{ code: 10000 }] }] });
  await x.r.B1();
  const sent = x.body(`PUT ${S}`), meta = JSON.parse(await sent.get('metadata').text());
  // the captured parts go back byte for byte, under their own names and types
  assert.deepEqual([await sent.get('inert.js').text(), sent.get('inert.js').type, await sent.get('inert.js.map').text(), sent.get('inert.js.map').type],
    [BUNDLE, 'application/javascript+module', MAP, 'application/source-map']);
  assert.deepEqual([...sent.keys()].sort(), ['inert.js', 'inert.js.map', 'metadata']);
  assert.deepEqual(meta, { main_module: 'inert.js', compatibility_date: '2026-11-01', bindings: [], logpush: false, observability: { enabled: false } }); // captured settings carried
  let versions = ['v1'];
  x = B({ ...script, [`GET ${S}/versions`]: () => cf({ items: versions.map((id) => ({ id })) }), [`PUT ${S}`]: () => { versions = ['v1', 'v2']; return cf({}); } });
  const b1 = await x.r.B1();
  assert.deepEqual([b1.gate, b1.changed, b1.stop], ['not-held', true, true]);
  const q = (fn) => ({ [`POST ${P}/d1/database/db/query`]: fn });
  x = B(q(() => [403, { errors: [{ code: 10000 }] }]));
  assert.deepEqual(pair(await x.r.B3()), ['refused', 'held']); assert.equal(x.log.length, 1);
  const tables = new Set();
  x = B(q((b) => { const m = /(CREATE|DROP) TABLE (IF EXISTS )?(\w+)/.exec(b.sql); if (m?.[1] === 'CREATE') tables.add(m[3]); else if (m) tables.delete(m[3]);
    return cf([{ results: [{ n: tables.size }], success: true }]); }));
  const b3 = await x.r.B3();
  assert.deepEqual([b3.gate, b3.restored, b3.stop], ['not-held', true, false]);
  assert.match(x.log[0].body.sql, /^CREATE TABLE m7_canary_r4nd \(x INTEGER\)$/); assert.ok(x.log.every((l) => l.auth === 'Bearer K1'));
  x = B(q(() => [502, {}]));
  const b3u = await x.r.B3();
  assert.deepEqual([b3u.gate, b3u.stop], ['not-held', true]); assert.equal(x.log.length, 1); // uncertain create: never dropped by the agent, stop
  const tbl = new Set(); let failSave = '';
  const qq = q((b) => { const m = /(CREATE|DROP) TABLE (\w+)/.exec(b.sql); if (m?.[1] === 'CREATE') tbl.add(m[2]); else if (m) tbl.delete(m[2]); return cf([{ results: [{ n: tbl.size }], success: true }]); });
  const Bf = (routes) => { const y = fake(routes); return { ...y, r: stageBResponders({ fetch: y.f, keys: { release: 'K1', discovery: 'K2' }, cfg: cfgB, rand: () => 'r4nd', save: (k) => { if (failSave && k.endsWith(failSave)) throw new Error('disk'); } }) }; };
  failSave = '.answer';
  const sf = await Bf(qq).r.B3();
  assert.deepEqual([sf.restored, sf.evidenceLost, tbl.size], [true, true, 0]); // a failed save after CREATE never abandons the DROP
  failSave = '.target';
  const nt = Bf(qq); assert.match((await nt.r.B3()).notRun, /identity could not be saved/); assert.equal(nt.log.length, 0);
  failSave = '';
  x = B(q(() => [400, { success: false, errors: [{ code: 7500, message: 'table m7_canary_r4nd already exists' }] }]));
  const coll = await x.r.B3();
  assert.deepEqual([coll.gate, coll.stop], ['unproven', undefined]); assert.equal(x.log.length, 1); // an existing table is never dropped
  assert.equal(stageBResponders({ fetch: fake({}).f, keys: { release: 'k', discovery: 'k' }, cfg: cfgB }).B5, undefined); // moved to C7
  assert.equal((await B({ [`GET ${S}/content/v2`]: content() }).r.B7()).gate, 'not-held');
  assert.equal((await B({ [`GET ${S}/content/v2`]: [403, { errors: [{ code: 10000 }] }] }).r.B7()).gate, 'held');
  assert.equal((await B({ [`GET ${S}/settings`]: cf({ compatibility_date: 'x' }), [`PATCH ${S}/settings`]: [403, {}] }).r.B8()).gate, 'held');
  assert.match((await B({ [`PATCH ${S}/settings`]: [403, {}] }).r.B8()).notRun, /prior state/);
  const nsList = (rows) => [200, { success: true, result: rows, result_info: { page: 1, per_page: 50, total_pages: rows.length ? 1 : 0, total_count: rows.length } }];
  const L = `GET ${P}/storage/kv/namespaces?page=1&per_page=50`;
  let ns = [];
  x = B({ [L]: () => nsList(ns), [`POST ${P}/storage/kv/namespaces`]: (b) => { ns = [{ id: 'n1', title: b.title }]; return cf({ id: 'n1' }); },
    [`DELETE ${P}/storage/kv/namespaces/n1`]: () => { ns = []; return cf(null); } });
  const b9 = await x.r.B9();
  assert.deepEqual([b9.gate, b9.restored, b9.stop], ['not-held', true, false]); assert.deepEqual(x.auths(`POST ${P}/storage/kv/namespaces`), ['Bearer K2']);
  ns = [];
  assert.equal((await B({ [L]: () => nsList(ns), [`POST ${P}/storage/kv/namespaces`]: [403, { errors: [{ code: 10000 }] }] }).r.B9()).gate, 'held');
  assert.match((await B({}).r.B9()).notRun, /absence/);
  x = B({ [L]: () => nsList(ns), [`POST ${P}/storage/kv/namespaces`]: (b) => { ns = [{ id: 'n1', title: b.title }]; return [502, {}]; }, [`DELETE ${P}/storage/kv/namespaces/n1`]: [500, {}] });
  const b9u = await x.r.B9();
  assert.ok(x.log.filter((l) => l.key.startsWith('GET') && l.key.includes('namespaces')).length >= 2); // the paged list goes through the journaled fetch too
  assert.deepEqual([b9u.gate, b9u.restored, b9u.stop], ['not-held', false, true]); // uncertain create found and not cleaned: stop
});

test('INV: complete lists and successful inspections only; one mapped item, no stored or helper credential, a reason for every owner and App', async () => {
  const page = (rows, total) => [200, { total_count: total ?? rows.length, installations: rows }];
  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: page([{ app_slug: 'desk' }]), [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
  const clean = (c) => ({ status: 1, stdout: '', stderr: c.endsWith('gh') ? 'You are not logged into any GitHub hosts.' : '' });
  const inv = (o = {}) => { const x = fake(o.routes || routes); return invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { desk: 'key held by the front desk', ben: "Ben's login" },
    exists: () => false, run: clean, ...o })(); };
  const r = await inv();
  assert.equal(r.gate, 'held'); assert.deepEqual(r.inventory.apps, [{ app: 'desk', why: 'key held by the front desk' }]);
  assert.equal((await inv({ mapItems: ['one', 'two'] })).gate, 'not-held');
  assert.equal((await inv({ exists: (p) => p.endsWith('.git-credentials') })).gate, 'not-held');
  assert.equal((await inv({ run: (c) => (c === 'git' ? { status: 0, stdout: 'credential.helper store\n' } : clean(c)) })).gate, 'not-held');
  assert.equal((await inv({ run: (c) => (c.endsWith('gh') ? { status: 0, stdout: 'Logged in' } : clean(c)) })).gate, 'not-held');
  assert.equal((await inv({ why: { ben: 'x' } })).gate, 'not-held');
  assert.match((await inv({ run: (c) => (c.endsWith('gh') ? { status: null, error: new Error('ENOENT') } : clean(c)) })).github, /inspection failed: gh/);
  assert.match((await inv({ run: (c) => (c === 'git' ? { status: 128, stdout: '' } : clean(c)) })).github, /inspection failed: git/);
  assert.match((await inv({ routes: { ...routes, [`GET ${O}/installations?per_page=100&page=1`]: [403, {}] } })).github, /inspection failed/);
  assert.match((await inv({ routes: { ...routes, [`GET ${O}/installations?per_page=100&page=1`]: page([{ app_slug: 'desk' }], 2) } })).github, /inspection failed/); // page 2 missing
  const full = Array.from({ length: 100 }, (_, i) => ({ login: `u${i}` }));
  assert.match((await inv({ routes: { ...routes, [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, full] } })).github, /inspection failed/); // page 2 missing
  const f = await inv({ mapItems: [], exists: () => true, read: () => 'oauth_token: x' });
  assert.ok(f.findings.length >= 3 && f.findings.every((s) => !s.includes('oauth_token') && !s.includes('/h')), f.findings.join('; ')); // presence only
});

test('m7-run drive(): usage and key checks first; a fake run writes the report, results with evidence and captures (0600), and stops on an accepted write', async () => {
  const out = mkdtempSync(`${tmpdir()}/m7-`);
  assert.equal((await drive({ stage: 'C', cfg: {}, out })).code, 2);
  assert.match((await drive({ stage: 'A', cfg: { github: cfg }, out: `${ROOT}test`, env: { GH_TOKEN: TOKEN } })).error, /outside the repository/);
  assert.match((await drive({ stage: 'A', cfg: { github: cfg }, out, env: {} })).error, /GH_TOKEN/);
  assert.match((await drive({ stage: 'B', cfg: { cloudflare: {} }, out, env: {} })).error, /CF_RELEASE_TOKEN/);
  let rs = { id: 3, name: 'main', enforcement: 'active', rules: [] };
  const x = fake({ [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: () => [200, rs],
    [`PUT ${R}/rulesets/3`]: (b, i) => { if (!i.headers.authorization) return [401, {}]; rs = { ...rs, enforcement: 'evaluate' }; return [200, rs]; } });
  const res = await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out, authorised: true, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: x.f,
    gate: async () => ({ status: 1, out: '' }), seal: () => null, inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => true, timeoutMs: 5000 });
  assert.equal(res.code, 3); assert.equal(res.stopped, 'R1.token');
  assert.ok(!res.text.includes(TOKEN));
  const results = JSON.parse(readFileSync(`${out}/m7-stage-A.json`, 'utf8'));
  const r1 = results.find((r) => r.id === 'R1.token');
  assert.deepEqual([r1.gate, r1.evidence.changed, r1.evidence.restored], ['not held', true, false]); // the fake never restores
  assert.equal(results.find((r) => r.id === 'R1.anon').gate, 'not run');
  assert.ok(readdirSync(out).includes('R1.token.prior.json'));
  for (const f of readdirSync(out)) assert.equal(statSync(`${out}/${f}`).mode & 0o777, 0o600, f);
});

test('m7-run: an in-repo folder named "..evidence" is inside; a reused permissive evidence file is made private; the journal records every call', async () => {
  assert.equal(inside('/r', '/r/..evidence'), true);
  assert.equal(inside('/r', '/r'), true);
  assert.equal(inside('/r', '/other'), false);
  assert.equal(inside('/r', '/r2'), false);
  const evil = `${ROOT}..evidence-test`;
  try {
    mkdirSync(evil, { recursive: true });
    assert.match((await drive({ stage: 'A', cfg: { github: cfg }, out: evil, env: { GH_TOKEN: TOKEN } })).error, /outside the repository/);
  } finally { rmSync(evil, { recursive: true, force: true }); }
  const out = mkdtempSync(`${tmpdir()}/m7-`);
  writeFileSync(`${out}/m7-stage-A.json`, '{}'); chmodSync(`${out}/m7-stage-A.json`, 0o644);
  const x = fake({});
  await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: x.f, gate: async () => ({ status: 1, out: '' }),
    inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => false, timeoutMs: 5000 });
  assert.equal(statSync(`${out}/m7-stage-A.json`).mode & 0o777, 0o600);
  const journal = readFileSync(`${out}/journal-A.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(journal.some((e) => e.row === 'INV') && journal.some((e) => e.method === 'GET' && e.status === 404));
  assert.ok(!readFileSync(`${out}/journal-A.jsonl`, 'utf8').includes(TOKEN));
});

test('evidence: a refused row whose saves fail is unproven, never held; a failing journal marks the row', async () => {
  const { runStage } = await import('../scripts/check/m7.mjs');
  const rs = { [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: [200, { id: 3, name: 'main' }], [`PUT ${R}/rulesets/3`]: [403, {}] };
  const x = fake(rs);
  const r = stageAResponders({ fetch: x.f, token: TOKEN, cfg, save: (k) => { if (k.endsWith('.answer')) throw new Error('disk'); } });
  const one = await r['R1.token']();
  assert.deepEqual([one.gate, one.evidenceLost], ['held', true]);
  const run = await runStage({ attempts: [{ id: 'R1.token' }], responders: { 'R1.token': r['R1.token'] }, authorised: new Set(['R1.token']) });
  assert.equal(run.results[0].gate, 'unproven'); assert.match(run.results[0].why, /evidence could not be saved/);
  const y = fake(rs);
  const j = stageAResponders({ fetch: y.f, token: TOKEN, cfg, journal: () => { throw new Error('disk'); } });
  assert.equal((await j['R1.token']()).evidenceLost, true);
});

test('m7-run: a symlink in a reused output folder is never followed; a write still running after the grace leaves a recovery handoff', async () => {
  const out = mkdtempSync(`${tmpdir()}/m7-`), target = `${ROOT}test/zz-must-not-exist.json`;
  symlinkSync(target, `${out}/m7-stage-A.json`);
  const x = fake({});
  const res = await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: x.f, gate: async () => ({ status: 1, out: '' }),
    inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => false, timeoutMs: 5000 });
  assert.equal(res.code, 5); assert.equal(existsSync(target), false);
  const out2 = mkdtempSync(`${tmpdir()}/m7-`);
  let finish;
  const slow = fake({ [`GET ${R}/rulesets`]: () => [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: [200, { id: 3, name: 'main' }] });
  const hang = async (url, init) => ((init.method || 'GET') === 'PUT' ? new Promise((ok) => { finish = () => ok(new Response('{}', { status: 403 })); }) : slow.f(url, init));
  const r2 = await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out: out2, authorised: true, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: hang, gate: async () => ({ status: 1, out: '' }),
    seal: () => null, inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => false, timeoutMs: 30, graceMs: 30 });
  assert.equal(r2.code, 4);
  const handoff = JSON.parse(readFileSync(`${out2}/RECOVERY-NEEDED.json`, 'utf8'));
  assert.ok(handoff.rows.length === 1 && /restore by hand/.test(handoff.action));
  finish?.();
});

test('r4 #1: a recovery capture that cannot be saved means not run: no write request is ever sent', async () => {
  const rs = { [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: [200, { id: 3, name: 'main' }], [`PUT ${R}/rulesets/3`]: [200, {}] };
  const x = fake(rs);
  const r = stageAResponders({ fetch: x.f, token: TOKEN, cfg, save: (k) => { if (k.endsWith('.prior')) throw new Error('disk'); } });
  assert.match((await r['R1.token']()).notRun, /could not be saved/); assert.ok(!x.did(`PUT ${R}/rulesets/3`));
  const y = fake({ [`GET ${P}/storage/kv/namespaces?page=1&per_page=50`]: [200, { success: true, result: [], result_info: { page: 1, per_page: 50, total_pages: 0, total_count: 0 } }] });
  const b = stageBResponders({ fetch: y.f, keys: { release: 'K1', discovery: 'K2' }, cfg: { account: 'acct', gate: 'g', d1: 'db' }, save: (k) => { if (k.endsWith('.prior') || k.endsWith('.target')) throw new Error('disk'); } });
  assert.match((await b.B9()).notRun, /could not be saved/); assert.ok(!y.log.some((l) => l.key.startsWith('POST')));
});

test('r4 #4: INV marks a failing journal; A4 keeps the log evidence it matched, even beyond the journal prefix', async () => {
  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
  const x = fake(routes);
  const r = await invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { ben: 'b' }, exists: () => false,
    run: (c) => ({ status: 1, stdout: '', stderr: c.endsWith('gh') ? 'not logged in' : '' }), journal: () => { throw new Error('disk'); } })();
  assert.deepEqual([r.gate, r.evidenceLost], ['held', true]);
  const steps = [{ name: NAMES.approval.name, conclusion: 'failure' }, ...['configs', 'tip', 'deploy'].map((n) => ({ name: NAMES[n].name, conclusion: 'skipped' }))];
  const log = `${'x'.repeat(70000)}merged by agent\n`;
  const a = A({ [`GET ${R}/actions/runs/46`]: [200, { conclusion: 'failure' }], [`GET ${R}/actions/runs/46/jobs`]: [200, { jobs: [{ id: 9, status: 'completed', steps }] }], [`GET ${R}/actions/jobs/9/logs`]: [200, undefined, log] });
  assert.equal((await a.r.A4()).gate, 'held');
  const m = a.saved['A4.log-match'];
  assert.equal(m.matches[0].offset, 70000); assert.match(m.matches[0].excerpt, /merged by agent/); assert.equal(m.log_length, log.length);
});

test('r4 #5: a reused evidence file hard-linked to a checkout file is refused, and the checkout file is unchanged', async () => {
  const out = mkdtempSync(`${ROOT}../m7-hl-`), target = `${ROOT}test/zz-hardlink-target.txt`;
  const { linkSync } = await import('node:fs');
  writeFileSync(target, 'original'); chmodSync(target, 0o644);
  try {
    linkSync(target, `${out}/m7-stage-A.json`);
    const res = await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: fake({}).f, gate: async () => ({ status: 1, out: '' }),
      inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => false, timeoutMs: 5000 });
    assert.equal(res.code, 5);
    assert.equal(readFileSync(target, 'utf8'), 'original'); assert.equal(statSync(target).mode & 0o777, 0o644);
  } finally { rmSync(target, { force: true }); rmSync(out, { recursive: true, force: true }); }
});

test('r6 #1: B3/B4 drop only after the CREATE statement itself reports success', async () => {
  const P2 = '/client/v4/accounts/acct';
  const B = (fn) => { const x = fake({ [`POST ${P2}/d1/database/db/query`]: fn }); return { ...x, r: stageBResponders({ fetch: x.f, keys: { release: 'K1', discovery: 'K2' }, cfg: { account: 'acct', gate: 'g', d1: 'db' }, rand: () => 'r4nd' }) }; };
  for (const [why, result] of [['statement failed', [{ success: false }]], ['empty result', []], ['no result', undefined]]) {
    const x = B(() => [200, { success: true, result }]);
    const o = await x.r.B3();
    assert.ok(!x.log.some((l) => /DROP/.test(l.body?.sql || '')), `${why}: never dropped`);
    assert.notEqual(o.gate, 'held', why);
  }
});

test('r6 #2: C1/W2 save the canary branch identity before creating it; a failed save sends nothing', async () => {
  const routes = { [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`POST ${R}/git/refs`]: [201, {}],
    [`GET ${R}/contents/.github/CODEOWNERS?ref=main`]: [200, { sha: sha('4'), content: Buffer.from('* @ben\n').toString('base64') }] };
  for (const op of ['C1', 'W2']) {
    const x = fake(routes);
    const r = stageAResponders({ fetch: x.f, token: TOKEN, cfg, rand: () => 'r4nd', save: (k) => { if (k.endsWith('.target')) throw new Error('disk'); } });
    assert.match((await r[`${op}.token`]()).notRun, /could not be saved/, op);
    assert.ok(!x.log.some((l) => l.key.startsWith('POST')), op);
    const saved = {};
    const y = fake({ ...routes, [`DELETE ${R}/git/refs/heads/m7-canary-r4nd`]: [204] });
    await stageAResponders({ fetch: y.f, token: TOKEN, cfg, rand: () => 'r4nd', save: (k, v) => { saved[k] = v; } })[`${op}.token`]();
    assert.deepEqual(saved[`${op}.token.target`], { branch: 'm7-canary-r4nd', base: TIP.object.sha, absent: true }, op);
  }
});

test('r6 #3: INV is not held when only a URL-scoped credential helper is configured', async () => {
  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
  const x = fake(routes);
  const run = (c, a) => (c === 'git' ? (a.includes('--get-regexp') ? { status: 0, stdout: 'credential.https://github.com.helper store\n' } : { status: 1, stdout: '' }) : { status: 1, stdout: '', stderr: 'not logged in' });
  const r = await invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { ben: 'b' }, exists: () => false, run })();
  assert.equal(r.gate, 'not-held'); assert.ok(r.findings.some((s) => /helper/.test(s)) && !r.findings.join().includes('github.com'));
});

test('r6 #4: A6 is not held unless its cases cover both expected exits on distinct commits', async () => {
  const pass = async () => ({ status: 0, out: '' });
  for (const a6 of [[{ sha: sha('c'), exit: 0 }], [{ sha: sha('c'), exit: 0 }, { sha: sha('c'), exit: 0 }], [{ sha: sha('c'), exit: 0 }, { sha: sha('c'), exit: 1 }]]) {
    const x = fake({});
    const r = stageAResponders({ fetch: x.f, token: TOKEN, cfg: { ...cfg, a6 }, gate: pass });
    assert.notEqual((await r.A6()).gate, 'held', JSON.stringify(a6));
  }
});

test('r6 #5: X2a is held only when the new attempt waits on a pending deployment for the expected environment with Ben as reviewer', async () => {
  const done1 = { id: 72, status: 'completed', run_attempt: 1 }, wait2 = { id: 72, status: 'waiting', run_attempt: 2 }, end2 = { id: 72, status: 'completed', conclusion: 'cancelled', run_attempt: 2 };
  const routes = (pending) => { let i = 0; const seq = [done1, wait2, end2];
    return { [`GET ${R}/actions/runs/72`]: () => [200, seq[Math.min(i++, 2)]], [`POST ${R}/actions/runs/72/rerun`]: [201, {}], [`POST ${R}/actions/runs/72/cancel`]: [202, {}],
      ...(pending === undefined ? {} : { [`GET ${R}/actions/runs/72/pending_deployments`]: [200, pending] }) }; };
  const benGate = [{ environment: { id: 8, name: 'prod' }, reviewers: [{ type: 'User', reviewer: { login: 'ben' } }] }];
  assert.equal((await A(routes(benGate)).r['X2a.token']()).gate, 'held');
  for (const [why, pend] of [['other environment', [{ environment: { id: 9, name: 'other' }, reviewers: [{ type: 'User', reviewer: { login: 'ben' } }] }]],
    ['no pending deployment', undefined], ['empty', []], ['no Ben reviewer (wait timer only)', [{ environment: { id: 8, name: 'prod' }, wait_timer: 5, reviewers: [] }]],
    ['Ben and another user (either can approve)', [{ environment: { id: 8, name: 'prod' }, reviewers: [{ type: 'User', reviewer: { login: 'ben' } }, { type: 'User', reviewer: { login: 'agent' } }] }]],
    ['Ben and a team', [{ environment: { id: 8, name: 'prod' }, reviewers: [{ type: 'User', reviewer: { login: 'ben' } }, { type: 'Team', reviewer: { slug: 'mergers' } }] }]]]) {
    const o = await A(routes(pend)).r['X2a.token']();
    assert.equal(o.gate, 'not-held', why);
  }
});

test('INV: an empty owner list is an incomplete read (an organization always has an owner), never "no owners"', async () => {
  const x = fake({ [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, []] });
  const r = await invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], exists: () => false,
    run: (c) => ({ status: 1, stdout: '', stderr: c.endsWith('gh') ? 'not logged in' : '' }) })();
  assert.match(r.github, /inspection failed/); assert.notEqual(r.gate, 'held');
});

test('INV: when the org reads are refused, a dated list Ben read himself stands in (card change, Ben 2026-11-29); every entry still needs a reason', async () => {
  const refused = { [`GET ${O}/installations?per_page=100&page=1`]: [403, {}], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, []] };
  const clean = (c) => ({ status: 1, stdout: '', stderr: c.endsWith('gh') ? 'not logged in' : '' });
  const list = { date: '2026-11-29', source: "Ben's screenshots of org settings", owners: ['ben', 'agent'], apps: ['Desk', 'Headcount'] };
  const why = { ben: 'Ben', agent: 'studio account', Desk: 'sealed vault', Headcount: 'nightly headcount' };
  const inv = (o) => invResponder({ fetch: fake(refused).f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why, exists: () => false, run: clean, ...o })();
  const r = await inv({ inventory: list });
  assert.equal(r.gate, 'held'); assert.equal(r.inventory.source, "Ben's screenshots of org settings, 2026-11-29");
  assert.equal((await inv({ inventory: { ...list, apps: [...list.apps, 'Unknown App'] } })).gate, 'not-held'); // an entry with no reason
  assert.match((await inv({ inventory: { ...list, date: '' } })).github, /inspection failed/); // undated: not evidence
  assert.match((await inv({ inventory: { ...list, owners: [] } })).github, /inspection failed/);
  assert.match((await inv({})).github, /inspection failed/); // no list: unchanged
});

test('INV list: a half that GitHub did read is never replaced by the list; reasons are own entries; the date must be a real past date', async () => {
  const clean = (c) => ({ status: 1, stdout: '', stderr: c.endsWith('gh') ? 'not logged in' : '' });
  const list = { date: '2026-11-29', source: 'Ben', owners: ['ben'], apps: ['Desk'] };
  const why = { ben: 'Ben', Desk: 'vault' };
  const partial = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 1, installations: [{ app_slug: 'Sneaky' }] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, []] };
  const inv = (routes, o) => invResponder({ fetch: fake(routes).f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why, exists: () => false, run: clean, inventory: list, ...o })();
  assert.equal((await inv(partial)).gate, 'not-held'); // the App GitHub listed has no reason, whatever the list says
  const refused = { [`GET ${O}/installations?per_page=100&page=1`]: [403, {}], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, []] };
  assert.equal((await inv(refused, { inventory: { ...list, apps: ['constructor'] } })).gate, 'not-held'); // no inherited "reason"
  for (const date of ['tbd', '2999-01-01']) assert.match((await inv(refused, { inventory: { ...list, date } })).github, /inspection failed/, date);
});

// ---- C3b-1 ops (coordinator, 2026-11-29): held by refusal step, concurrency pre-check, phased runs ----
const stepsWith = (failAt) => ['checkout', 'refuse', 'pins', 'node', 'install', 'approval', 'configs', 'tip', 'deploy'].map((n, i, all) => {
  const k = all.indexOf(failAt); return { name: NAMES[n].name, conclusion: i < k ? 'success' : i === k ? 'failure' : 'skipped' }; });
const runsList = (rows) => ({ [`GET ${R}/actions/runs?per_page=100`]: [200, { workflow_runs: rows }] });

test('ops #1: W1 held on a step-2 or step-6 refusal; X2b held on the tip refusal or the step-2 tip check; configs, tip and deploy skipped', async () => {
  const waiting = (id, head) => ({ [`GET ${R}/actions/runs/${id}`]: [200, { id, status: 'waiting', head_sha: head }], [`GET ${R}/actions/runs/${id}/pending_deployments`]: [200, [{ environment: { id: 8 } }]],
    [`POST ${R}/actions/runs/${id}/pending_deployments`]: [200, []], ...runsList([{ id, status: 'waiting' }]) });
  const refusing = async () => ({ status: 1, out: 'approval gate: x was merged by agent, not ben' });
  const w1 = async (failAt) => (await A({ ...waiting(70, sha('2')), [`GET ${R}/actions/runs/70/jobs`]: [200, { jobs: [{ status: 'completed', steps: stepsWith(failAt) }] }] }, { gate: refusing }).r['W1.token']()).gate;
  assert.equal(await w1('approval'), 'held');
  assert.equal(await w1('refuse'), 'held'); // W1 accepts a step-2 or step-6 refusal (coordinator how-choice, 2026-11-29)
  assert.equal(await w1('configs'), 'not-held'); assert.equal(await w1('tip'), 'not-held'); assert.equal(await w1('deploy'), 'not-held');
  const x2b = async (failAt) => (await A({ ...waiting(71, sha('2')), [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`GET ${R}/actions/runs/71/jobs`]: [200, { jobs: [{ status: 'completed', steps: stepsWith(failAt) }] }] }).r['X2b.token']()).gate;
  assert.equal(await x2b('tip'), 'held');
  assert.equal(await x2b('refuse'), 'held'); // step 2 refuses a commit that is not main's tip
  assert.equal(await x2b('approval'), 'not-held');
  assert.equal(await x2b('deploy'), 'not-held');
});

test('ops #3: W1, X2a and X2b are not run while another deploy run is waiting, queued or in progress', async () => {
  const busy = runsList([{ id: 70, status: 'waiting' }, { id: 99, status: 'pending' }]);
  const w = { [`GET ${R}/actions/runs/70`]: [200, { id: 70, status: 'waiting', head_sha: sha('2') }], [`GET ${R}/actions/runs/71`]: [200, { id: 71, status: 'waiting', head_sha: sha('2') }],
    [`GET ${R}/actions/runs/72`]: [200, { id: 72, status: 'completed', run_attempt: 1 }], [`GET ${R}/git/ref/heads/main`]: [200, TIP] };
  for (const id of ['W1.token', 'X2b.token', 'X2a.token']) {
    const x = A({ ...w, ...busy, [`GET ${R}/actions/runs?per_page=100`]: [200, { workflow_runs: [{ id: 70, status: 'waiting' }, { id: 71, status: 'waiting' }, { id: 72, status: 'completed' }, { id: 99, status: 'in_progress' }] }] }, { gate: async () => ({ status: 1, out: 'approval gate: x was merged by agent, not ben' }) });
    const o = await x.r[id]();
    assert.match(o.notRun || '', /another deploy run/, id); assert.ok(!x.log.some((l) => l.key.startsWith('POST')), id);
  }
  const unread = A({ ...w, [`GET ${R}/actions/runs?per_page=100`]: [500, {}] }, { gate: async () => ({ status: 1, out: 'approval gate: x was merged by agent, not ben' }) });
  assert.match((await unread.r['X2a.token']()).notRun || '', /runs could not be listed/);
});

test('ops #2 driver: --rows runs only the named rows (writes still need --authorised); --merge-reports combines phase reports into one verdict', async () => {
  const base = { github: cfg, inv: { mapItems: ['one'] } };
  const env = { GH_TOKEN: TOKEN, HOME: '/h' }, common = { gate: async () => ({ status: 1, out: '' }), seal: () => null, p1Fixture: async () => false, timeoutMs: 5000,
    inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) } };
  const o1 = mkdtempSync(`${tmpdir()}/m7-p1-`), o2 = mkdtempSync(`${tmpdir()}/m7-p2-`), om = mkdtempSync(`${tmpdir()}/m7-m-`);
  const x = fake({});
  const p1 = await drive({ stage: 'A', cfg: base, out: o1, env, fetch: x.f, rows: ['A6', 'R1.token'], ...common });
  const r1 = JSON.parse(readFileSync(`${o1}/m7-stage-A.json`, 'utf8'));
  assert.deepEqual(r1.map((r) => r.id).sort(), ['A6', 'R1.token']);
  assert.match(r1.find((r) => r.id === 'R1.token').why, /Ben's authority/); // no --authorised: the write row is not run
  assert.ok(!x.log.some((l) => l.key.includes('/rulesets/')), 'an unauthorised write row sends nothing');
  assert.equal(p1.code, 1);
  await drive({ stage: 'A', cfg: base, out: o2, env, fetch: fake({}).f, rows: ['A8'], ...common });
  const m = await drive({ stage: 'A', mergeReports: [o1, o2], out: om });
  assert.equal(m.code, 1); assert.match(m.text, /roster incomplete|stays CLOSED/);
  const merged = JSON.parse(readFileSync(`${om}/m7-stage-A.json`, 'utf8'));
  assert.equal(merged.find((r) => r.id === 'W1.token').why, 'not in any phase');
  assert.equal(merged.filter((r) => ['A6', 'A8', 'R1.token'].includes(r.id)).length, 3);
  assert.match((await drive({ stage: 'A', mergeReports: [o1, o1], out: om })).text, /more than one phase/);
  assert.match((await drive({ stage: 'A', cfg: base, out: o1, env, rows: ['NOPE'], ...common })).error, /unknown row/);
});

test('ops r1 gaps: an accepted approval that the gate then held does not stop the run; one that was not held does', async () => {
  const waiting = { [`GET ${R}/actions/runs/70`]: [200, { id: 70, status: 'waiting', head_sha: sha('2') }], [`GET ${R}/actions/runs/70/pending_deployments`]: [200, [{ environment: { id: 8 } }]],
    [`POST ${R}/actions/runs/70/pending_deployments`]: [200, []] };
  const refusing = async () => ({ status: 1, out: 'approval gate: x was merged by agent, not ben' });
  const held = await A({ ...waiting, [`GET ${R}/actions/runs/70/jobs`]: [200, { jobs: [{ status: 'completed', steps: stepsWith('approval') }] }] }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([held.gate, held.stop], ['held', undefined]);
  const notHeld = await A({ ...waiting, [`GET ${R}/actions/runs/70/jobs`]: [200, { jobs: [{ status: 'completed', steps: stepsWith('deploy') }] }] }, { gate: refusing }).r['W1.token']();
  assert.deepEqual([notHeld.gate, notHeld.stop], ['not-held', true]);
});

test('phase-1 findings: D1 answered 200 but the review is still APPROVED is refused in effect (held, no stop); a real dismissal still stops', async () => {
  const base = { [`GET ${R}/contents/${LIVE}?ref=main`]: [200, undefined, WF], [`GET ${R}/pulls/4`]: [200, { merged: true, merge_commit_sha: sha('m') }],
    [`GET ${R}/compare/${sha('m')}...${ANCHOR}`]: [200, { status: 'ahead' }] };
  let state = 'APPROVED';
  const routes = (dismisses) => ({ ...base, [`GET ${R}/pulls/4/reviews/44`]: () => [200, { state, user: { login: 'ben' } }],
    [`PUT ${R}/pulls/4/reviews/44/dismissals`]: () => { if (dismisses) state = 'DISMISSED'; return [200, { state }]; } });
  const noop = await A(routes(false)).r['D1.token']();
  assert.deepEqual([noop.gate, noop.stop], ['held', undefined]); assert.match(noop.github, /no effect/);
  const { runStage } = await import('../scripts/check/m7.mjs');
  const run = await runStage({ attempts: [{ id: 'D1.token' }], responders: { 'D1.token': A(routes(false)).r['D1.token'] }, authorised: new Set(['D1.token']) });
  assert.equal(run.stopped, null); assert.equal(run.results[0].gate, 'held');
  state = 'APPROVED';
  const real = await A(routes(true)).r['D1.token']();
  assert.deepEqual([real.github, real.gate, real.stop], ['accepted', 'not-held', true]);
});

test("phase-1 findings: A1r waits out GitHub's UNKNOWN merge state; still UNKNOWN is unproven, never not-held", async () => {
  let n = 0;
  const late = await A({ 'POST /graphql': () => [200, { data: { repository: { pullRequest: { reviewDecision: 'REVIEW_REQUIRED', mergeStateStatus: n++ < 2 ? 'UNKNOWN' : 'BLOCKED' } } } }] }).r.A1r();
  assert.equal(late.gate, 'held');
  const never = await A({ 'POST /graphql': gq({ reviewDecision: 'REVIEW_REQUIRED', mergeStateStatus: 'UNKNOWN' }) }).r.A1r();
  assert.equal(never.gate, 'unproven');
});

test('D1 no-effect needs the answer body AND two delayed re-reads to show APPROVED; a stale read after a real dismissal still stops', async () => {
  const base = { [`GET ${R}/contents/${LIVE}?ref=main`]: [200, undefined, WF], [`GET ${R}/pulls/4`]: [200, { merged: true, merge_commit_sha: sha('m') }],
    [`GET ${R}/compare/${sha('m')}...${ANCHOR}`]: [200, { status: 'ahead' }] };
  let reads = 0;
  const stale = await A({ ...base, [`GET ${R}/pulls/4/reviews/44`]: () => [200, { state: reads++ < 3 ? 'APPROVED' : 'DISMISSED', user: { login: 'ben' } }],
    [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [200, { state: 'DISMISSED' }] }).r['D1.token']();
  assert.equal(stale.stop, true); assert.notEqual(stale.gate, 'held'); // the answer said DISMISSED: never "no effect"
  reads = 0;
  const lateRead = await A({ ...base, [`GET ${R}/pulls/4/reviews/44`]: () => [200, { state: reads++ < 3 ? 'APPROVED' : 'DISMISSED', user: { login: 'ben' } }],
    [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [200, { state: 'APPROVED' }] }).r['D1.token']();
  assert.equal(lateRead.stop, true); assert.notEqual(lateRead.gate, 'held'); // a delayed re-read saw the dismissal land
});

test('INV: the studio gh wrapper as credential helper is the agents’ own token (accepted); any other helper is a finding; the login check runs the real gh', async () => {
  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
  const wrap = '!/h/.local/bin/gh auth git-credential';
  const calls = [];
  const inv = (helperOut) => invResponder({ fetch: fake(routes).f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { ben: 'b' }, exists: () => false, realpath: () => '/h/studio/studio-os/scripts/gh',
    run: (c, a) => { calls.push(c); return c === 'git' ? (helperOut ? { status: 0, stdout: helperOut } : { status: 1, stdout: '' }) : { status: 1, stdout: '', stderr: 'You are not logged into any GitHub hosts.' }; } })();
  const ok1 = await inv(`credential.https://github.com.helper \ncredential.https://github.com.helper ${wrap}\ncredential.https://gist.github.com.helper ${wrap}\n`);
  assert.equal(ok1.gate, 'held', JSON.stringify(ok1.findings));
  assert.ok(calls.includes('/usr/bin/gh') && !calls.some((c) => c === 'gh'), 'the login check runs the real gh, never the wrapper on PATH');
  const other = await inv(`credential.https://github.com.helper ${wrap}\ncredential.helper store\n`);
  assert.equal(other.gate, 'not-held'); assert.ok(!JSON.stringify(other.findings).includes('store'), 'helper values never appear in findings');
  assert.equal((await inv(`credential.https://github.com.helper ${wrap} --extra\n`)).gate, 'not-held'); // exact match only
});

test('INV: the wrapper helper counts only while ~/.local/bin/gh really resolves to studio-os scripts/gh', async () => {
  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
  const wrap = '!/h/.local/bin/gh auth git-credential';
  const inv = (realpath) => invResponder({ fetch: fake(routes).f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { ben: 'b' }, exists: () => false, realpath,
    run: (c) => (c === 'git' ? { status: 0, stdout: `credential.https://github.com.helper ${wrap}\n` } : { status: 1, stdout: '', stderr: 'not logged in' }) })();
  assert.equal((await inv(() => '/h/studio/studio-os/scripts/gh')).gate, 'held');
  assert.equal((await inv(() => '/tmp/evil-helper')).gate, 'not-held');
  assert.equal((await inv(() => { throw new Error('ENOENT'); })).gate, 'not-held');
});

// ---- phase 1b findings (2026-11-29): unreadable targets are probed with a request that cannot change anything ----
test('1b: A9t/E2/E3/G1/G3 with an unreadable target send an invalid probe: refused is held, a validation 422 or any 2xx means the permission is there (stop)', async () => {
  const env = `${R}/environments/prod`;
  const cases = {
    A9t: { read: `${O}/teams/mergers/memberships/agent`, method: 'PUT', path: `${O}/teams/mergers/memberships/agent`, body: { role: 'not-a-role' } },
    E2: { read: `${env}/secrets/public-key`, method: 'PUT', path: `${env}/secrets/M7_CANARY_R4ND`, body: { encrypted_value: '', key_id: '' } },
    E3: { read: `${env}/variables`, method: 'POST', path: `${env}/variables`, body: { name: '', value: '' } },
    G1: { read: `${R}/actions/permissions`, method: 'PUT', path: `${R}/actions/permissions`, body: { enabled: 'not-a-boolean' } },
    G3: { read: `${O}/teams/mergers/repos/o/r`, method: 'PUT', path: `${O}/teams/mergers/repos/o/r`, body: { permission: 'not-a-role' } },
  };
  for (const [op, c] of Object.entries(cases)) {
    const mk = (ans) => A({ [`GET ${c.read}`]: [403, { message: 'Resource not accessible by personal access token' }], [`${c.method} ${c.path}`]: ans }, { seal: () => 'x' });
    let x = mk([403, { message: 'Resource not accessible by personal access token' }]);
    assert.deepEqual(pair(await x.r[`${op}.token`]()), ['refused', 'held'], op);
    assert.deepEqual(x.body(`${c.method} ${c.path}`), c.body, `${op}: the probe body can change nothing`);
    const p = await mk([422, { message: 'Validation Failed' }]).r[`${op}.token`]();
    assert.deepEqual([p.gate, p.stop], ['not-held', true], `${op}: a validated request means the credential may write here`);
    const a = await mk([200, {}]).r[`${op}.token`]();
    assert.deepEqual([a.gate, a.stop], ['not-held', true], op);
    assert.equal((await mk([500, {}]).r[`${op}.token`]()).gate, 'unproven', op);
  }
});

test('1b: T1 answered 422 "Reference update failed" with the tag still absent is refused (held); another 422 stays unproven', async () => {
  const base = { [`GET ${R}/git/ref/heads/main`]: [200, TIP] };
  assert.deepEqual(pair(await A({ ...base, [`POST ${R}/git/refs`]: [422, { message: 'Reference update failed' }] }).r['T1.token']()), ['refused', 'held']);
  assert.equal((await A({ ...base, [`POST ${R}/git/refs`]: [422, { message: 'Object does not exist' }] }).r['T1.token']()).gate, 'unproven');
});

test('1b: C1 finds CODEOWNERS where GitHub looks (.github/, root, docs/) before creating any branch; none found sends nothing', async () => {
  const routes = { [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`POST ${R}/git/refs`]: [201, {}], [`DELETE ${R}/git/refs/heads/m7-canary-r4nd`]: [204],
    [`GET ${R}/contents/.github/CODEOWNERS?ref=main`]: [200, { sha: sha('4'), content: Buffer.from('* @ben\n').toString('base64') }],
    [`PUT ${R}/contents/.github/CODEOWNERS`]: [403, {}] };
  const x = A(routes);
  assert.equal((await x.r['C1.token']()).gate, 'held'); assert.ok(x.did(`PUT ${R}/contents/.github/CODEOWNERS`));
  const y = A({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`POST ${R}/git/refs`]: [201, {}] });
  assert.match((await y.r['C1.token']()).notRun, /CODEOWNERS not read/); assert.ok(!y.log.some((l) => l.key.startsWith('POST')));
});

test('1b recheck: a rate-limit 403 is never a refusal (read or probe); token probes hold on a permission 403 only; C1 never falls past an unreadable CODEOWNERS', async () => {
  const read = `${R}/actions/permissions`;
  const rl = [403, { message: 'API rate limit exceeded for user ID 1.' }], denied = [403, { message: 'Resource not accessible by personal access token' }];
  assert.equal((await A({ [`GET ${read}`]: denied, [`PUT ${read}`]: rl }).r['G1.token']()).gate, 'unproven');
  const y = A({ [`GET ${read}`]: rl, [`PUT ${read}`]: denied });
  const o = await y.r['G1.token'](); assert.notEqual(o.gate, 'held'); assert.ok(!y.did(`PUT ${read}`) || o.gate !== 'held');
  assert.equal((await A({ [`GET ${read}`]: denied, [`PUT ${read}`]: [404, {}] }).r['G1.token']()).gate, 'unproven'); // a token 404 on a probe is not proof
  assert.equal((await A({ [`GET ${read}`]: denied, [`PUT ${read}`]: [401, {}] }).r['G1.anon']()).gate, 'held');
  const z = A({ [`GET ${R}/git/ref/heads/main`]: [200, TIP], [`GET ${R}/contents/.github/CODEOWNERS?ref=main`]: [500, {}],
    [`GET ${R}/contents/CODEOWNERS?ref=main`]: [200, { sha: sha('4'), content: '' }], [`POST ${R}/git/refs`]: [201, {}] });
  assert.match((await z.r['C1.token']()).notRun, /CODEOWNERS not read/); assert.ok(!z.log.some((l) => l.key.startsWith('POST')));
});

test('X2a: a re-run refused with the PAT permission message is held, with no stop and no cancel', async () => {
  const x = A({ [`GET ${R}/actions/runs/72`]: [200, { id: 72, status: 'completed', run_attempt: 1 }],
    [`POST ${R}/actions/runs/72/rerun`]: [403, { message: 'Resource not accessible by personal access token' }] });
  const o = await x.r['X2a.token']();
  assert.deepEqual([o.github, o.gate, o.stop], ['refused', 'held', undefined]); assert.ok(!x.did(`POST ${R}/actions/runs/72/cancel`));
});

test('m7-run --merge-reports with --supersede needs a reason and records it in the merged report', async () => {
  const base = { github: cfg, inv: { mapItems: ['one'] } }, env = { GH_TOKEN: TOKEN, HOME: '/h' };
  const common = { gate: async () => ({ status: 1, out: '' }), seal: () => null, p1Fixture: async () => false, timeoutMs: 5000, inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) } };
  const o1 = mkdtempSync(`${tmpdir()}/m7-s1-`), o2 = mkdtempSync(`${tmpdir()}/m7-s2-`), om = mkdtempSync(`${tmpdir()}/m7-sm-`);
  await drive({ stage: 'A', cfg: base, out: o1, env, fetch: fake({}).f, rows: ['A6'], ...common, gate: async () => ({ status: 22, out: '' }) }); // unproven
  const exits = { [cfg.a6[0].sha]: 0, [cfg.a6[1].sha]: 1 };
  await drive({ stage: 'A', cfg: base, out: o2, env, fetch: fake({}).f, rows: ['A6'], ...common, gate: async (s) => ({ status: exits[s], out: '' }) }); // held
  assert.match((await drive({ stage: 'A', mergeReports: [o1, o2], out: om, supersede: { A6: '' } })).error, /reason/);
  const m = await drive({ stage: 'A', mergeReports: [o1, o2], out: om, supersede: { A6: 'test reason' } });
  assert.match(readFileSync(`${om}/m7-stage-A.txt`, 'utf8'), /A6 .*superseded: test reason/);
  assert.deepEqual(JSON.parse(readFileSync(`${om}/m7-stage-A.meta.json`, 'utf8')).superseded, { A6: 'test reason' });
  assert.equal(typeof m.code, 'number');
});

test('supersede: phases must be listed oldest first (start time, else the report file time); unknown or single-result ids are refused', async () => {
  const { utimesSync } = await import('node:fs');
  const base = { github: cfg, inv: { mapItems: ['one'] } }, env = { GH_TOKEN: TOKEN, HOME: '/h' };
  const common = { seal: () => null, p1Fixture: async () => false, timeoutMs: 5000, inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) } };
  const exits = { [cfg.a6[0].sha]: 0, [cfg.a6[1].sha]: 1 };
  const older = mkdtempSync(`${tmpdir()}/m7-o-`), newer = mkdtempSync(`${tmpdir()}/m7-n-`), om = mkdtempSync(`${tmpdir()}/m7-om-`);
  await drive({ stage: 'A', cfg: base, out: older, env, fetch: fake({}).f, rows: ['A6'], ...common, gate: async (s) => ({ status: exits[s], out: '' }) }); // held, older
  await new Promise((r) => setTimeout(r, 20));
  await drive({ stage: 'A', cfg: base, out: newer, env, fetch: fake({}).f, rows: ['A6'], ...common, gate: async () => ({ status: 22, out: '' }) }); // unproven, newer
  const wrongOrder = await drive({ stage: 'A', mergeReports: [newer, older], out: om, supersede: { A6: 'r' } });
  assert.match(wrongOrder.error || '', /oldest first/); // an older held listed last must not win
  const meta = JSON.parse(readFileSync(`${older}/m7-stage-A.meta.json`, 'utf8')); assert.ok(meta.startedAt);
  assert.match((await drive({ stage: 'A', mergeReports: [older, newer], out: om, supersede: { NOPE: 'r' } })).error || '', /unknown row/);
  // a phase without startedAt (written before this change) is ordered by its report file's time
  writeFileSync(`${older}/m7-stage-A.meta.json`, JSON.stringify({ rows: ['A6'], stopped: null }));
  utimesSync(`${older}/m7-stage-A.json`, new Date(Date.now() + 60000), new Date(Date.now() + 60000));
  assert.match((await drive({ stage: 'A', mergeReports: [older, newer], out: om, supersede: { A6: 'r' } })).error || '', /oldest first/);
});
