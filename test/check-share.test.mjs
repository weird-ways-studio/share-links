// Card C3a-1: the checker refuses each drifted GitHub state, never reports green for an unanswered read, and never
// prints a planted token or studio identifier shape. State is a fake GitHub; mutations are applied to a clone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAll, reader, redact } from '../scripts/check/github.mjs';
import { runStage, STAGE_A } from '../scripts/check/m7.mjs';

const TOKEN = ['github', 'pat', 'FAKE'.repeat(10)].join('_');
const HOST = ['planted-name', 'workers', 'dev'].join('.');
const WF = Buffer.from('name: deploy\n');
const base = () => ({
  rulesets: [{ id: 1, name: 'main' }, { id: 2, name: 'no-tags' }, { id: 3, name: 'main-updates' }],
  1: { name: 'main', target: 'branch', enforcement: 'active', conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } }, bypass_actors: [],
    rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }, { type: 'pull_request', parameters: { required_approving_review_count: 1, dismiss_stale_reviews_on_push: true,
      require_code_owner_review: true, require_last_push_approval: true, allowed_merge_methods: ['merge'] } }] },
  2: { name: 'no-tags', target: 'tag', enforcement: 'active', conditions: { ref_name: { include: ['~ALL'], exclude: [] } }, bypass_actors: [],
    rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }, { type: 'creation' }, { type: 'update' }] },
  3: { name: 'main-updates', target: 'branch', enforcement: 'active', conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
    bypass_actors: [{ actor_id: 7, actor_type: 'Team', bypass_mode: 'pull_request' }], rules: [{ type: 'update' }] },
  codeowners: '* @benculbert\n', live: WF, staged: WF,
  env: { can_admins_bypass: false, deployment_branch_policy: { custom_branch_policies: true },
    protection_rules: [{ type: 'branch_policy' }, { type: 'required_reviewers', reviewers: [{ type: 'User', reviewer: { login: 'benculbert' } }] }] },
  policies: { branch_policies: [{ name: 'main', type: 'branch' }] },
  keys: [], repo: { default_branch: 'main', visibility: 'public' },
});
// status overrides: { <key>: 403 }
function fake(s, status = {}, seen = []) {
  const route = (p) => p === 'rulesets' ? 'rulesets' : /^rulesets\/(\d)/.exec(p)?.[1] ?? (p.includes('CODEOWNERS') ? 'codeowners' : p.includes('.github/workflows') ? 'live'
    : p.includes('deploy/workflow') ? 'staged' : p.endsWith('deployment-branch-policies') ? 'policies' : p.startsWith('environments') ? 'env' : p === 'keys' ? 'keys' : p);
  return async (url, opts) => {
    seen.push(opts.headers.authorization);
    const key = route(url.split('/repos/weird-ways-studio/share-links/')[1] ?? 'repo'), code = status[key] ?? (s[key] === undefined ? 404 : 200);
    const v = s[key], body = Buffer.isBuffer(v) || typeof v === 'string' ? v : JSON.stringify(v ?? { message: `hint ${HOST}` });
    return new Response(code === 200 ? body : JSON.stringify({ message: `refused ${HOST}` }), { status: code });
  };
}
const ok = async () => ({ state: 'pass', detail: 'history scan: PASS' });
const run = (s, status, scan = ok) => checkAll({ fetch: fake(s, status), token: TOKEN, scan });
const stateOf = (o, name) => o.rows.find((r) => r.name === name).state;

test('the true state passes with exit 0', async () => {
  const o = await run(base());
  assert.equal(o.verdict, 'PASS'); assert.equal(o.exit, 0);
  assert.equal(o.rows.length, 9);
});

const mutations = {
  'main: code-owner review off': (s) => { s[1].rules[2].parameters.require_code_owner_review = false; },
  'main: stale-approval dismissal off': (s) => { s[1].rules[2].parameters.dismiss_stale_reviews_on_push = false; },
  'main: last-push approval off': (s) => { s[1].rules[2].parameters.require_last_push_approval = false; },
  'main: squash allowed': (s) => { s[1].rules[2].parameters.allowed_merge_methods = ['merge', 'squash']; },
  'main: a bypass actor': (s) => { s[1].bypass_actors = [{ actor_type: 'RepositoryRole', bypass_mode: 'always' }]; },
  'main: a rule removed': (s) => { s[1].rules.pop(); },
  'main: disabled': (s) => { s[1].enforcement = 'disabled'; },
  'main: another branch excluded': (s) => { s[1].conditions.ref_name.exclude = ['refs/heads/x']; },
  'main ruleset missing': (s) => { s.rulesets = s.rulesets.filter((r) => r.name !== 'main'); },
  'no-tags: updates allowed': (s) => { s[2].rules.pop(); },
  'no-tags: a bypass actor': (s) => { s[2].bypass_actors = [{ actor_type: 'Team', bypass_mode: 'always' }]; },
  'main-updates: disabled': (s) => { s[3].enforcement = 'disabled'; },
  'main-updates: second bypass team': (s) => { s[3].bypass_actors.push({ actor_type: 'Team', bypass_mode: 'pull_request' }); },
  'main-updates: bypass mode always': (s) => { s[3].bypass_actors[0].bypass_mode = 'always'; },
  'main-updates: bypass is a role': (s) => { s[3].bypass_actors[0].actor_type = 'RepositoryRole'; },
  'main-updates: no bypass': (s) => { s[3].bypass_actors = []; },
  'main: bypass list absent': (s) => { delete s[1].bypass_actors; },
  'no-tags: bypass list absent': (s) => { delete s[2].bypass_actors; },
  'default branch is not main': (s) => { s.repo.default_branch = 'trunk'; },
  'repository not public': (s) => { s.repo.visibility = 'private'; },
  'CODEOWNERS changed': (s) => { s.codeowners = '* @someone\n'; },
  'CODEOWNERS missing': (s) => { delete s.codeowners; },
  'environment: admins can bypass': (s) => { s.env.can_admins_bypass = true; },
  'environment: other reviewer': (s) => { s.env.protection_rules[1].reviewers[0].reviewer.login = 'weird-ways'; },
  'environment: second reviewer': (s) => { s.env.protection_rules[1].reviewers.push({ type: 'User', reviewer: { login: 'weird-ways' } }); },
  'environment: no reviewers': (s) => { s.env.protection_rules.pop(); },
  'environment: all branches': (s) => { s.env.deployment_branch_policy.custom_branch_policies = false; },
  'environment: extra branch policy': (s) => { s.policies.branch_policies.push({ name: '*', type: 'branch' }); },
  'workflow differs by one byte': (s) => { s.live = Buffer.from('name: deploy\n '); },
  'workflow missing': (s) => { delete s.live; },
  'deploy keys non-empty': (s) => { s.keys = [{ id: 1 }]; },
};
const unproven = ['main: bypass list absent', 'no-tags: bypass list absent'];
for (const [name, mutate] of Object.entries(mutations).filter(([n]) => !unproven.includes(n))) {
  test(`drift is refused: ${name}`, async () => {
    const s = base(); mutate(s);
    const o = await run(s);
    assert.equal(o.verdict, 'FAIL', o.text); assert.equal(o.exit, 1);
  });
}

test('malformed successful answers are unproven (exit 2), never a crash or a pass', async () => {
  for (const [name, mutate] of Object.entries(mutations).filter(([n]) => unproven.includes(n))) {
    const s = base(); mutate(s); const o = await run(s); assert.equal(o.verdict, 'UNPROVEN', name);
  }
  for (const mutate of [(s) => { s[1] = null; }, (s) => { s[2].rules = 'x'; }, (s) => { s.env.protection_rules = 5; }, (s) => { s.rulesets = { a: 1 }; }, (s) => { s.keys = 'no'; }, (s) => { s.repo = null; }]) {
    const s = base(); mutate(s); const o = await run(s);
    assert.equal(o.verdict, 'UNPROVEN', o.text); assert.equal(o.exit, 2);
  }
});

test('a history scan failure fails; a scan that did not run is unproven', async () => {
  assert.equal((await run(base(), {}, async () => ({ state: 'fail', detail: 'x' }))).verdict, 'FAIL');
  assert.equal((await run(base(), {}, async () => { throw new Error('boom'); })).verdict, 'UNPROVEN');
});

for (const code of [401, 403, 429, 500]) {
  test(`no false green: ${code} on any read is not-run, exit 2`, async () => {
    for (const key of ['rulesets', 1, 2, 3, 'repo', 'codeowners', 'env', 'policies', 'live', 'staged', 'keys']) {
      const o = await run(base(), { [key]: code });
      assert.equal(o.verdict, 'UNPROVEN', `${key} ${code}: ${o.text}`); assert.equal(o.exit, 2);
      assert.ok(!o.rows.some((r) => r.state === 'fail'), `${key} ${code}`);
    }
  });
}

test('deploy keys: 403 is unreadable, never empty', async () => {
  const r = await reader({ fetch: fake(base(), { keys: 403 }), token: TOKEN }).deployKeys();
  assert.equal(r.state, 'not-run'); assert.match(r.detail, /unreadable/); assert.doesNotMatch(r.detail, /empty/);
  assert.equal((await reader({ fetch: fake(base()), token: TOKEN }).deployKeys()).detail, 'empty');
  assert.equal((await reader({ fetch: fake({ ...base(), keys: [{}] }), token: TOKEN }).deployKeys()).detail, 'non-empty');
});

test('a thrown fetch is not-run', async () => {
  const o = await checkAll({ fetch: async () => { throw new Error('net'); }, token: TOKEN, scan: ok });
  assert.equal(o.verdict, 'UNPROVEN'); assert.ok(o.rows.filter((r) => r.name !== 'history scan of main').every((r) => r.state === 'not-run'));
});

test('the token is sent per call and a planted token or hostname never reaches the output', async () => {
  const seen = [];
  const bad = base(); bad[1].rules.pop();
  for (const [s, st] of [[base(), {}], [bad, {}], [base(), { rulesets: 403, env: 500 }]]) {
    const o = await checkAll({ fetch: fake(s, st, seen), token: TOKEN, scan: async () => ({ state: 'pass', detail: `leaks ${TOKEN} and ${HOST}` }) });
    assert.ok(!o.text.includes(TOKEN) && !o.text.includes(HOST), o.text);
  }
  assert.ok(seen.every((a) => a === `Bearer ${TOKEN}`));
  assert.equal(redact(`x ${TOKEN} ${HOST}`, TOKEN), 'x [redacted] [redacted]');
});

test('M7: nothing runs without a responder or Ben\'s authority; Visit 3 stays closed', async () => {
  const r = await runStage({});
  assert.equal(r.visit3Open, false);
  assert.ok(r.results.every((x) => x.gate === 'not run'));
  assert.ok(r.results.filter((x) => x.id === 'A4').every((x) => /Ben's authority/.test(x.why)));
  assert.ok(!/held/.test(r.text.split('\n')[0]));
});

test('M7: GitHub\'s answer and whether the gate held are recorded apart', async () => {
  const responders = Object.fromEntries(STAGE_A.map((a) => [a.id, async () => ({ github: 'accepted', gate: 'held' })]));
  const authorised = new Set(STAGE_A.map((a) => a.id));
  let r = await runStage({ responders, authorised });
  assert.equal(r.visit3Open, true); assert.equal(r.results[0].github, 'accepted'); assert.equal(r.results[0].gate, 'held');
  r = await runStage({ responders: { ...responders, A3: async () => ({ github: 'accepted', gate: 'not-held' }) }, authorised });
  assert.equal(r.visit3Open, false); assert.equal(r.results.find((x) => x.id === 'A3').gate, 'not held');
  r = await runStage({ responders: { ...responders, A4: async () => ({ github: 'refused', gate: 'held' }) }, authorised });
  assert.equal(r.visit3Open, true); assert.equal(r.results.find((x) => x.id === 'A4').github, 'refused');
  r = await runStage({ responders: { ...responders, A6: async () => ({ github: 'refused', gate: 'held' }) }, authorised });
  assert.equal(r.visit3Open, false); assert.equal(r.results.find((x) => x.id === 'A6').gate, 'unproven');
  r = await runStage({ responders: { ...responders, A4: async () => ({ gate: 'held' }) }, authorised });
  assert.equal(r.visit3Open, false); assert.equal(r.results.find((x) => x.id === 'A4').github, 'no answer recorded');
});

test('M7: a hung, throwing or unjudged responder is unproven, never held; one not-run attempt keeps Visit 3 closed', async () => {
  const responders = Object.fromEntries(STAGE_A.map((a) => [a.id, async () => ({ github: 'accepted', gate: 'held' })]));
  const authorised = new Set(STAGE_A.map((a) => a.id));
  const r = await runStage({ timeoutMs: 20, authorised, responders: { ...responders, A1: () => new Promise(() => {}), A6: async () => { throw new Error(); }, A8: async () => ({ github: '200' }) } });
  assert.deepEqual(['A1', 'A6', 'A8'].map((id) => r.results.find((x) => x.id === id).gate), ['unproven', 'unproven', 'unproven']);
  assert.equal(r.results.find((x) => x.id === 'A1').github, 'no answer');
  assert.equal(r.visit3Open, false);
  const { A9, ...rest } = responders;
  assert.equal((await runStage({ authorised, responders: rest })).visit3Open, false);
});

test('M7: an empty or partial roster never opens Visit 3', async () => {
  assert.equal((await runStage({ attempts: [] })).visit3Open, false);
  const one = STAGE_A.slice(0, 1);
  const r = await runStage({ attempts: one, authorised: new Set(['A1']), responders: { A1: async () => ({ github: 'accepted', gate: 'held' }) } });
  assert.equal(r.visit3Open, false); assert.match(r.text, /roster incomplete/);
  const dup = await runStage({ attempts: [...STAGE_A, STAGE_A[0]], authorised: new Set(STAGE_A.map((a) => a.id)), responders: Object.fromEntries(STAGE_A.map((a) => [a.id, async () => ({ github: 'accepted', gate: 'held' })])) });
  assert.equal(dup.visit3Open, false);
});

test('M7: a caller cannot loosen the roster by editing the descriptors', async () => {
  const loose = STAGE_A.map((a) => ({ ...a, read: false, ben: false }));
  const responders = Object.fromEntries(STAGE_A.map((a) => [a.id, async () => ({ github: 'refused', gate: 'held' })]));
  let r = await runStage({ attempts: loose, responders });
  assert.equal(r.visit3Open, false); assert.equal(r.results.find((x) => x.id === 'A4').gate, 'not run'); // still needs Ben's authority
  r = await runStage({ attempts: loose, responders, authorised: new Set(STAGE_A.map((a) => a.id)) });
  assert.equal(r.results.find((x) => x.id === 'A6').gate, 'unproven'); assert.equal(r.visit3Open, false);
});

test('M7: the returned report itself carries no planted token or hostname', async () => {
  const r = await runStage({ token: TOKEN, authorised: new Set(['A4']), responders: { A4: async () => ({ github: `answered ${HOST} ${TOKEN}`, gate: 'held' }) } });
  assert.ok(!r.text.includes(HOST) && !r.text.includes(TOKEN), r.text);
});
