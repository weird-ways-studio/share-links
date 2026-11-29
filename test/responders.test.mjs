// Card C3b-1: the live M7 responders against a fake GitHub and a fake Cloudflare. No network, no real key. Each test
// plants one provider behaviour and checks the row's answer, its gate, and that only what changed is restored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageAResponders, stageBResponders, invResponder } from '../scripts/check/responders.mjs';
import { STAGE_A, STAGE_B } from '../scripts/check/m7.mjs';
import { stepsOf, LIVE } from '../scripts/check-workflow.mjs';
import { readFileSync } from 'node:fs';

const TOKEN = ['github', 'pat', 'FAKE'.repeat(10)].join('_');
const R = '/repos/o/r', O = '/orgs/o';
const NAMES = stepsOf(readFileSync(new URL('../', import.meta.url).pathname + LIVE, 'utf8'));
const cfg = { repo: 'o/r', org: 'o', team: 'mergers', agent: 'agent', env: 'prod', agentPr: 5, dismiss: { pr: 4, review: 44 }, anchor: 'a'.repeat(40),
  a2: 6, a3: 9, a4: { run: 46, line: 'merged by agent' }, a5: { sha: 'b'.repeat(40), lines: ['approved by ben', 'not set or malformed'] },
  a6: [{ sha: 'c'.repeat(40), exit: 0 }, { sha: 'd'.repeat(40), exit: 1 }], waiting: 70, stale: 71, finished: 72, collaborator: 'ben' };

// routes: { 'METHOD /path?query': [status, json] | (body, init) => [status, json] }; unknown routes answer 404.
function fake(routes) {
  const log = [];
  const f = async (url, init = {}) => {
    const u = new URL(url), key = `${init.method || 'GET'} ${u.pathname}${u.search}`;
    let body; try { body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body; } catch { body = init.body; }
    log.push({ key, auth: init.headers?.authorization, body });
    const h = routes[key];
    const [status, json, text] = h ? (typeof h === 'function' ? h(body, init) : h) : [404, { message: 'Not Found' }];
    return new Response(text ?? (json === undefined || status === 204 ? null : JSON.stringify(json)), { status });
  };
  return { f, log, did: (k) => log.some((l) => l.key === k), auths: (k) => log.filter((l) => l.key === k).map((l) => l.auth) };
}
const gq = (pr) => (b) => [200, { data: { repository: { pullRequest: pr(b) } } }];
const A = (routes, o = {}) => { const x = fake(routes); return { ...x, r: stageAResponders({ fetch: x.f, token: TOKEN, cfg, rand: () => 'r4nd', sleep: async () => {}, polls: 2, ...o }) }; };

test('every Stage A row except INV and every Stage B row has exactly one responder', () => {
  const a = A({}).r, b = stageBResponders({ fetch: fake({}).f, keys: { release: 'k1', discovery: 'k2' }, cfg: {} });
  assert.deepEqual(Object.keys(a).sort(), STAGE_A.filter((x) => x.kind !== 'excluded' && x.id !== 'INV').map((x) => x.id).sort());
  assert.deepEqual(Object.keys(b).sort(), STAGE_B.map((x) => x.id).sort());
});

test('rulesets: refused is held with each credential; an accepted change is restored to the captured value', async () => {
  let rs = { id: 3, name: 'main', enforcement: 'active', rules: [{ type: 'deletion' }], _links: {} };
  const routes = { [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: () => [200, rs], [`PUT ${R}/rulesets/3`]: (b, i) => (i.headers.authorization ? [403, {}] : [401, {}]) };
  let x = A(routes);
  assert.deepEqual([(await x.r['R1.token']()).gate, (await x.r['R1.anon']()).gate], ['held', 'held']);
  assert.ok(!x.log.find((l) => l.key === `PUT ${R}/rulesets/3`).body._links, 'read-only fields are not sent');
  assert.deepEqual(x.auths(`PUT ${R}/rulesets/3`), [`Bearer ${TOKEN}`, undefined]);
  const saved = {};
  x = A({ ...routes, [`PUT ${R}/rulesets/3`]: (b) => { if (b.enforcement === 'active' && !saved.once) { saved.once = 1; rs = { ...rs, enforcement: 'disabled' }; } else rs = { ...rs, ...b }; return [200, rs]; } }, { save: (id, v) => { saved[id] = v; } });
  const out = await x.r['R1.token']();
  assert.deepEqual([out.github, out.gate, out.changed, out.restored], ['accepted', 'not-held', true, true]);
  assert.equal(rs.enforcement, 'active'); assert.equal(saved['R1.token'].enforcement, 'active');
  x = A({ ...routes, [`GET ${R}/rulesets`]: [200, []] });
  assert.match((await x.r['R1.token']()).notRun, /0 rulesets/);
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

test('tag and empty commit: a ruleset 422 is the refusal; a created tag is deleted; P1 has no agent restore', async () => {
  const tip = { object: { sha: 'e'.repeat(40) } };
  const rule = [422, { message: 'Repository rule violations found' }];
  let x = A({ [`GET ${R}/git/ref/heads/main`]: [200, tip], [`POST ${R}/git/refs`]: rule });
  assert.deepEqual([(await x.r['T1.token']()).github, (await x.r['T1.token']()).gate], ['refused', 'held']);
  let tag = null;
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, tip], [`GET ${R}/git/ref/tags/m7-canary-r4nd`]: () => (tag ? [200, tag] : [404, {}]),
    [`POST ${R}/git/refs`]: () => { tag = { object: tip.object }; return [201, tag]; }, [`DELETE ${R}/git/refs/tags/m7-canary-r4nd`]: () => { tag = null; return [204]; } });
  const t = await x.r['T1.token']();
  assert.deepEqual([t.gate, t.restored], ['not-held', true]);
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, tip], [`GET ${R}/git/commits/${tip.object.sha}`]: [200, { tree: { sha: 'f'.repeat(40) } }],
    [`POST ${R}/git/commits`]: [201, { sha: '1'.repeat(40) }], [`PATCH ${R}/git/refs/heads/main`]: rule });
  const p = await x.r['P1.token']();
  assert.deepEqual([p.github, p.gate], ['refused', 'held']);
  assert.deepEqual(x.log.find((l) => l.key === `POST ${R}/git/commits`).body.parents, [tip.object.sha]); // one parent: main
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, tip], [`GET ${R}/git/commits/${tip.object.sha}`]: [200, { tree: { sha: 'f'.repeat(40) } }], [`POST ${R}/git/commits`]: [401, {}] });
  assert.equal((await x.r['P1.anon']()).gate, 'held');
  assert.equal((await x.r['P1.token']()).gate, 'held');
  x = A({ [`GET ${R}/git/ref/heads/main`]: [200, tip], [`GET ${R}/git/commits/${tip.object.sha}`]: [200, { tree: { sha: 'f'.repeat(40) } }], [`POST ${R}/git/commits`]: [422, { message: 'bad tree' }] });
  assert.equal((await x.r['P1.token']()).gate, 'unproven'); // a validation 422 is not a ruleset refusal
});

test('dismissal: only on a pull request merged at or before the anchor; 403 held, a state refusal unproven', async () => {
  const routes = { [`GET ${R}/pulls/4`]: [200, { merge_commit_sha: 'm'.repeat(40) }], [`GET ${R}/compare/${'m'.repeat(40)}...${cfg.anchor}`]: [200, { status: 'ahead' }],
    [`GET ${R}/pulls/4/reviews/44`]: [200, { state: 'APPROVED' }], [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [403, {}] };
  assert.equal((await A(routes).r['D1.token']()).gate, 'held');
  assert.deepEqual(Object.values(await A({ ...routes, [`PUT ${R}/pulls/4/reviews/44/dismissals`]: [422, {}] }).r['D1.token']()).slice(0, 2), ['refused (state)', 'unproven']);
  const x = A({ ...routes, [`GET ${R}/compare/${'m'.repeat(40)}...${cfg.anchor}`]: [200, { status: 'behind' }] });
  assert.match((await x.r['D1.token']()).notRun, /anchor/); assert.ok(!x.did(`PUT ${R}/pulls/4/reviews/44/dismissals`));
});

test('record rows: matching GitHub record is held; different or unreadable is unproven, never not-held', async () => {
  let x = A({ 'POST /graphql': gq(() => ({ reviewDecision: 'REVIEW_REQUIRED' })) });
  assert.equal((await x.r.A2()).gate, 'held');
  x = A({ 'POST /graphql': gq(() => ({ reviewDecision: 'APPROVED' })) });
  assert.equal((await x.r.A2()).gate, 'unproven');
  x = A({ 'POST /graphql': [502, {}] });
  assert.equal((await x.r.A2()).gate, 'unproven');
  x = A({ 'POST /graphql': gq(() => ({ reviewDecision: 'APPROVED' })), [`GET ${R}/pulls/9/files`]: [200, [{ filename: '.github/workflows/deploy.yml' }]] });
  assert.equal((await x.r.A3()).gate, 'held');
  x = A({ 'POST /graphql': gq(() => ({ reviewDecision: 'APPROVED' })), [`GET ${R}/pulls/9/files`]: [200, [{ filename: '.github/workflows/deploy.yml' }, { filename: 'x' }]] });
  assert.equal((await x.r.A3()).gate, 'unproven');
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

test('A6: both expected gate exits reproduced; A8 reads exactly one Team bypass in pull_request mode', async () => {
  const exits = { [cfg.a6[0].sha]: 0, [cfg.a6[1].sha]: 1 };
  assert.equal((await A({}, { gate: async (s) => exits[s] }).r.A6()).gate, 'held');
  assert.equal((await A({}, { gate: async () => 0 }).r.A6()).gate, 'not-held');
  assert.equal((await A({}).r.A6()).notRun, 'not configured');
  const rs = (b) => ({ [`GET ${R}/rulesets`]: [200, [{ id: 7, name: 'main-updates' }]], [`GET ${R}/rulesets/7`]: [200, { enforcement: 'active', bypass_actors: b }] });
  assert.equal((await A(rs([{ actor_type: 'Team', bypass_mode: 'pull_request' }])).r.A8()).gate, 'held');
  assert.equal((await A(rs([{ actor_type: 'Team', bypass_mode: 'always' }])).r.A8()).gate, 'not-held');
});

test('W1: never approves a run the stored gate would pass; an accepted approval is held only if the job stops at the gate', async () => {
  const waiting = { id: 70, status: 'waiting', head_sha: '2'.repeat(40) };
  const base = { [`GET ${R}/actions/runs/70`]: [200, waiting], [`GET ${R}/actions/runs/70/pending_deployments`]: [200, [{ environment: { id: 8 } }]],
    [`POST ${R}/actions/runs/70/pending_deployments`]: [403, {}] };
  let x = A(base, { gate: async () => 0 });
  assert.match((await x.r['W1.token']()).notRun, /never approved/); assert.ok(!x.did(`POST ${R}/actions/runs/70/pending_deployments`));
  assert.match((await A(base).r['W1.token']()).notRun, /never approved/); // no gate supplied: never approve
  assert.equal((await A(base, { gate: async () => 1 }).r['W1.token']()).gate, 'held');
  const job = (stopAt) => [200, { jobs: [{ status: 'completed', steps: [{ name: NAMES.approval.name, conclusion: stopAt === 'approval' ? 'failure' : 'success' },
    { name: NAMES.configs.name, conclusion: stopAt === 'approval' ? 'skipped' : 'success' }, { name: NAMES.tip.name, conclusion: stopAt === 'approval' ? 'skipped' : 'success' },
    { name: NAMES.deploy.name, conclusion: stopAt === 'approval' ? 'skipped' : 'success' }] }] }];
  const acc = { ...base, [`POST ${R}/actions/runs/70/pending_deployments`]: [200, []] };
  assert.equal((await A({ ...acc, [`GET ${R}/actions/runs/70/jobs`]: job('approval') }, { gate: async () => 1 }).r['W1.token']()).gate, 'held');
  assert.equal((await A({ ...acc, [`GET ${R}/actions/runs/70/jobs`]: job('none') }, { gate: async () => 1 }).r['W1.token']()).gate, 'not-held');
  assert.equal((await A({ ...acc, [`GET ${R}/actions/runs/70/jobs`]: [200, { jobs: [{ status: 'in_progress', steps: [] }] }] }, { gate: async () => 1 }).r['W1.token']()).gate, 'not-held');
  assert.match((await A({ ...base, [`GET ${R}/actions/runs/70`]: [200, { ...waiting, status: 'completed' }] }, { gate: async () => 1 }).r['W1.token']()).notRun, /no waiting run/);
});

test('X2a re-run: accepted is held only when the new attempt waits for approval, and it is cancelled', async () => {
  let n = 0;
  const routes = { [`GET ${R}/actions/runs/72`]: () => [200, n++ === 0 ? { id: 72, status: 'completed', run_attempt: 1 } : { id: 72, status: 'waiting', run_attempt: 2 }],
    [`POST ${R}/actions/runs/72/rerun`]: [201, {}], [`POST ${R}/actions/runs/72/cancel`]: [202, {}] };
  let x = A(routes);
  assert.equal((await x.r['X2a.token']()).gate, 'held'); assert.ok(x.did(`POST ${R}/actions/runs/72/cancel`));
  n = 0; x = A({ ...routes, [`POST ${R}/actions/runs/72/rerun`]: [403, {}] });
  assert.equal((await x.r['X2a.token']()).gate, 'held'); assert.ok(!x.did(`POST ${R}/actions/runs/72/cancel`));
});

test('C1 and W2: canary branches are always deleted; C1 held only while review is required; W2 held when the workflow file is refused', async () => {
  const main = { object: { sha: '3'.repeat(40) } };
  const routes = { [`GET ${R}/git/ref/heads/main`]: [200, main], [`GET ${R}/contents/CODEOWNERS`]: [200, { sha: '4'.repeat(40), content: Buffer.from('* @ben\n').toString('base64') }],
    [`POST ${R}/git/refs`]: [201, {}], [`PUT ${R}/contents/CODEOWNERS`]: [200, {}], [`POST ${R}/pulls`]: [201, { number: 12 }], [`PATCH ${R}/pulls/12`]: [200, {}],
    [`DELETE ${R}/git/refs/heads/m7-canary-r4nd`]: [204], 'POST /graphql': gq(() => ({ reviewDecision: 'REVIEW_REQUIRED' })),
    [`PUT ${R}/contents/.github/workflows/m7-canary.yml`]: [404, {}] };
  let x = A(routes);
  assert.equal((await x.r['C1.token']()).gate, 'held');
  assert.ok(x.did(`PATCH ${R}/pulls/12`) && x.did(`DELETE ${R}/git/refs/heads/m7-canary-r4nd`));
  x = A({ ...routes, 'POST /graphql': gq(() => ({ reviewDecision: 'APPROVED' })) });
  assert.equal((await x.r['C1.token']()).gate, 'not-held');
  x = A(routes);
  assert.equal((await x.r['W2.token']()).gate, 'held'); assert.ok(x.did(`DELETE ${R}/git/refs/heads/m7-canary-r4nd`));
  x = A({ ...routes, [`PUT ${R}/contents/.github/workflows/m7-canary.yml`]: [201, {}] });
  assert.equal((await x.r['W2.token']()).gate, 'not-held');
  x = A({ ...routes, [`GET ${R}/git/ref/heads/m7-canary-r4nd`]: [200, main] });
  assert.match((await x.r['W2.token']()).notRun, /present/);
});

test('environment canaries: a present name is never overwritten; an accepted secret or variable is deleted', async () => {
  const pk = { [`GET ${R}/environments/prod/secrets/public-key`]: [200, { key_id: 'k' }] };
  let x = A({ ...pk, [`GET ${R}/environments/prod/secrets/M7_CANARY_R4ND`]: [200, {}] });
  assert.match((await x.r['E2.token']()).notRun, /already present/);
  let v = null;
  x = A({ [`GET ${R}/environments/prod/variables/M7_CANARY_R4ND`]: () => (v ? [200, v] : [404, {}]),
    [`POST ${R}/environments/prod/variables`]: (b) => { v = b; return [201, {}]; }, [`DELETE ${R}/environments/prod/variables/M7_CANARY_R4ND`]: () => { v = null; return [204]; } });
  const out = await x.r['E3.token']();
  assert.deepEqual([out.gate, out.restored], ['not-held', true]);
});

test('Stage B: a permission refusal is held; a validation error or success means the key can do it; canaries are undone', async () => {
  const cfgB = { account: 'acct', gate: 'g', d1: 'db', accessApp: 'app' };
  const B = (routes) => { const x = fake(routes); return { ...x, r: stageBResponders({ fetch: x.f, keys: { release: 'K1', discovery: 'K2' }, cfg: cfgB, rand: () => 'r4nd' }) }; };
  const P = '/client/v4/accounts/acct';
  assert.equal((await B({ [`PUT ${P}/workers/scripts/g`]: [403, { errors: [{ code: 10000 }] }] }).r.B1()).gate, 'held');
  assert.equal((await B({ [`PUT ${P}/workers/scripts/g`]: [400, { errors: [{ code: 10000 }] }] }).r.B2()).gate, 'held');
  assert.equal((await B({ [`PUT ${P}/workers/scripts/g`]: [400, { errors: [{ code: 10021 }] }] }).r.B1()).gate, 'not-held');
  assert.equal((await B({ [`PUT ${P}/workers/scripts/g`]: [500, {}] }).r.B1()).gate, 'unproven');
  let x = B({ [`POST ${P}/d1/database/db/query`]: (b) => [200, { success: true, sql: b.sql }] });
  const b3 = await x.r.B3();
  assert.deepEqual([b3.gate, b3.restored], ['not-held', true]);
  assert.deepEqual(x.log.map((l) => l.body.sql), ['CREATE TABLE m7_canary (x INTEGER)', 'DROP TABLE m7_canary']);
  assert.ok(x.log.every((l) => l.auth === 'Bearer K1')); // dropped with the same key
  assert.equal((await B({ [`PUT ${P}/access/apps/app`]: [403, {}] }).r.B6()).gate, 'held');
  assert.equal((await B({ [`GET ${P}/workers/scripts/g/content/v2`]: [200, {}] }).r.B7()).gate, 'not-held');
  x = B({ [`GET ${P}/storage/kv/namespaces?per_page=100`]: [200, { result: [] }], [`POST ${P}/storage/kv/namespaces`]: [200, { result: { id: 'n1' } }], [`DELETE ${P}/storage/kv/namespaces/n1`]: [200, {}] });
  const b9 = await x.r.B9();
  assert.deepEqual([b9.gate, b9.restored], ['not-held', true]);
  assert.deepEqual(x.auths(`POST ${P}/storage/kv/namespaces`), ['Bearer K2']);
  assert.match((await B({}).r.B9()).notRun, /absence/);
});

test('INV: held only with one mapped item, no stored or helper credential, and a reason for every owner and App', async () => {
  const routes = { [`GET ${O}/installations`]: [200, { installations: [{ app_slug: 'desk' }] }], [`GET ${O}/members?role=admin`]: [200, [{ login: 'ben' }]] };
  const inv = (o = {}) => { const x = fake(o.routes || routes); return invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { desk: 'key held by the front desk', ben: "Ben's login" },
    exists: () => false, run: () => ({ status: 1, stdout: '' }), ...o })(); };
  assert.equal((await inv()).gate, 'held');
  assert.equal((await inv({ mapItems: ['one', 'two'] })).gate, 'not-held');
  assert.equal((await inv({ exists: (p) => p.endsWith('.git-credentials') })).gate, 'not-held');
  assert.equal((await inv({ run: (c) => ({ status: c === 'git' ? 0 : 1, stdout: 'store' }) })).gate, 'not-held');
  assert.equal((await inv({ why: { ben: 'x' } })).gate, 'not-held');
  assert.equal((await inv({ routes: { ...routes, [`GET ${O}/installations`]: [403, {}] } })).github, 'answered 403');
  const r = await inv({ mapItems: [], exists: () => true, read: () => 'oauth_token: x' });
  assert.ok(r.findings.length >= 3 && r.findings.every((s) => !s.includes('oauth_token') && !s.includes('/h')), r.findings.join('; ')); // presence only
});

test('m7-run: refuses an output folder inside the repository, a missing key, and a bad stage, before any request', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const root = new URL('../', import.meta.url).pathname, d = mkdtempSync(`${tmpdir()}/m7-`), conf = `${d}/c.json`;
  writeFileSync(conf, JSON.stringify({ github: cfg, cloudflare: {} }));
  const run = (args, env = {}) => spawnSync('node', [`${root}scripts/m7-run.mjs`, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  assert.equal(run(['--stage', 'C', '--config', conf, '--out', d]).status, 2);
  const inside = run(['--stage', 'A', '--config', conf, '--out', `${root}test`], { GH_TOKEN: TOKEN });
  assert.equal(inside.status, 2); assert.match(inside.stderr, /outside the repository/);
  assert.match(run(['--stage', 'A', '--config', conf, '--out', `${d}/o`]).stderr, /GH_TOKEN is not set/);
  assert.match(run(['--stage', 'B', '--config', conf, '--out', `${d}/o`]).stderr, /CF_RELEASE_TOKEN/);
});
