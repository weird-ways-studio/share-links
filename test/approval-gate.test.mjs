// RCA 9eb56fd4 (plan v5.1 section 12): the deploy job's approval gate (step 6), run here in bash exactly as written,
// against a fake GitHub API. The gate refuses unless every first-parent merge on main since the anchor was merged by
// benculbert and is a pull request whose head he approved (his latest decisive review, at that exact head), or is his
// own pull request that changes only .github/workflows/deploy.yml to the reviewed copy. Each refusal fixture breaks
// one condition. Ids are built in code (history scan rule e).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { stepsOf, STAGING, LIVE } from '../scripts/check-workflow.mjs';

const root = new URL('../', import.meta.url).pathname;
const GATE = stepsOf(readFileSync(join(root, STAGING), 'utf8')).approval.run;
// The stored workflow's own step, re-extracted (C3b-1, Codex refine r5): P1's containment is proven on these bytes.
const STORED = stepsOf(readFileSync(join(root, LIVE), 'utf8')).approval.run;
const id = (n) => n.toString(16).padStart(40, 'a');
const A = id(1); // anchor
const REPO = 'o/r';
const BEN = 'benculbert', AGENT = 'weird-ways';
const WF = '.github/workflows/deploy.yml';
const REVIEWED = 'b'.repeat(40);

// One merge: sha, first parent, PR head, PR author, merger, reviews, files changed against the first parent.
function merge(n, base, o = {}) {
  const sha = id(n), head = id(n + 100);
  return {
    sha, parents: o.parents ?? [base, head], pr: { number: n, user: { login: o.author ?? AGENT }, merged: o.merged ?? true,
      merge_commit_sha: sha, merged_by: { login: o.merger ?? BEN }, head: { sha: o.prHead ?? head },
      base: { ref: o.baseRef ?? 'main', repo: { full_name: REPO } } },
    reviews: o.reviews ?? [{ user: { login: BEN }, state: 'APPROVED', commit_id: head }],
    files: o.files ?? [{ filename: 'src/a.mjs', status: 'modified', sha: 'c'.repeat(40) }],
    pulls: o.pulls,
  };
}
const benWorkflow = (n, base, o = {}) => merge(n, base, { author: BEN, reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(n + 100) }],
  files: [{ filename: WF, status: 'modified', sha: REVIEWED }], ...o });

// A fake API serving one chain (newest first) above the anchor.
function api(chain, o = {}) {
  const byPath = {};
  byPath[`/repos/${REPO}/compare/${A}...${chain[0]?.sha ?? A}`] = o.compare ?? {
    status: chain.length ? 'ahead' : 'identical', total_commits: o.total ?? chain.length,
    commits: chain.map((m) => ({ sha: m.sha, parents: m.parents.map((sha) => ({ sha })) })) };
  for (const m of chain) {
    byPath[`/repos/${REPO}/commits/${m.sha}/pulls?per_page=100`] = m.pulls ?? [m.pr];
    byPath[`/repos/${REPO}/commits/${m.sha}/pulls`] = m.pulls ?? [m.pr]; // the stored (live) workflow's older request
    byPath[`/repos/${REPO}/pulls/${m.pr.number}`] = m.pr;
    byPath[`/repos/${REPO}/pulls/${m.pr.number}/reviews?per_page=100`] = m.reviews;
    byPath[`/repos/${REPO}/compare/${m.parents[0]}...${m.sha}`] = { files: m.files };
    byPath[`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${m.sha}`] = { type: 'file', sha: REVIEWED };
  }
  Object.assign(byPath, o.override || {});
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.headers.authorization);
    const body = byPath[req.url];
    if (Buffer.isBuffer(body)) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(body); return; } // raw bytes, not re-encoded
    if (body === undefined || body === 500) { res.writeHead(body === 500 ? 500 : 404); res.end('{}'); return; }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(body));
  });
  return { server, seen };
}

async function gate(chain, o = {}) {
  const { server, seen } = api(chain, o);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const script = (o.script ?? GATE).replace(/^anchor=.*$/m, `anchor=${A}`);
  const env = { PATH: process.env.PATH, GH_TOKEN: 'test-token', GITHUB_REPOSITORY: REPO, GITHUB_SHA: o.sha ?? chain[0]?.sha ?? A,
    GITHUB_API_URL: `http://127.0.0.1:${server.address().port}` };
  const r = await new Promise((resolve) => {
    const p = spawn('bash', ['-c', script], { env });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (status) => resolve({ status, out }));
  });
  server.close();
  return { ...r, seen };
}

const m2 = merge(2, A), m3 = (o) => merge(3, m2.sha, o);

test('passes: Ben approved and merged; the workflow token is sent', async () => {
  const r = await gate([m3(), m2]);
  assert.equal(r.status, 0, r.out);
  assert.ok(r.seen.every((h) => h === 'Bearer test-token'));
});

test('passes: Ben\'s own workflow-only pull request (approved by an agent, merged by Ben) on top of Ben-approved work', async () => {
  const r = await gate([benWorkflow(3, m2.sha), m2]);
  assert.equal(r.status, 0, r.out);
});

test('the first live run\'s path: Ben\'s workflow-only merge, Ben-approved gate merge, then an agent-merged Ben README change refuses with its merger', async () => {
  const pr3 = merge(2, A, { author: BEN, merger: AGENT, reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(102) }] });
  const gatePr = merge(3, pr3.sha), first = benWorkflow(4, gatePr.sha);
  const r = await gate([first, gatePr, pr3]);
  assert.notEqual(r.status, 0);
  assert.match(r.out, new RegExp(`approval gate: ${pr3.sha} \\(pull request 2\\) was merged by weird-ways, not benculbert`));
});


test('a bot review and a hyphenated author login are well-formed and do not block Ben\'s approval', async () => {
  const r = await gate([m3({ author: 'weird-ways', reviews: [{ user: { login: 'copilot-pull-request-reviewer[bot]' }, state: 'COMMENTED', commit_id: id(103) }, { user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }] }), m2]);
  assert.equal(r.status, 0, r.out);
});

const REFUSALS = {
  'the tip merged by the agent (PR #3 / a40b5b1)': () => [[merge(3, m2.sha, { author: BEN, merger: AGENT, reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(103) }] }), m2]],
  'the tip merged by the agent, though Ben approved': () => [[m3({ merger: AGENT }), m2]],
  'an earlier merge by the agent of a head Ben approved': () => [[m3(), merge(2, A, { merger: AGENT })]],
  'an earlier Ben-authored change approved and merged by the agent': () => [[m3(), merge(2, A, { author: BEN, merger: AGENT, reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(102) }] })]],
  'a Ben-authored non-workflow change merged by Ben (agent commits under Ben\'s last push)': () => [[merge(3, m2.sha, { author: BEN, reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(103) }] }), m2]],
  'Ben approved an older commit, not the head': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(999) }] }), m2]],
  'Ben approved, then requested changes': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, { user: { login: BEN }, state: 'CHANGES_REQUESTED', commit_id: id(103) }] }), m2]],
  'Ben\'s approval dismissed': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'DISMISSED', commit_id: id(103) }] }), m2]],
  'only the agent approved an agent pull request': () => [[m3({ reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(103) }] }), m2]],
  'Ben only commented': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'COMMENTED', commit_id: id(103) }] }), m2]],
  'too many reviews to read': () => [[m3({ reviews: Array(100).fill({ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }) }), m2]],
  'a workflow-only pull request whose file is not the reviewed copy': () => [[benWorkflow(3, m2.sha, { files: [{ filename: WF, status: 'modified', sha: 'd'.repeat(40) }] }), m2]],
  'a Ben workflow pull request that also changes another file': () => [[benWorkflow(3, m2.sha, { files: [{ filename: WF, status: 'modified', sha: REVIEWED }, { filename: 'src/a.mjs', status: 'modified', sha: 'c'.repeat(40) }] }), m2]],
  'a workflow-only pull request merged by the agent': () => [[benWorkflow(3, m2.sha, { merger: AGENT }), m2]],
  'a workflow-only pull request by the agent': () => [[benWorkflow(3, m2.sha, { author: AGENT }), m2]],
  'a workflow file removed': () => [[benWorkflow(3, m2.sha, { files: [{ filename: WF, status: 'removed', sha: REVIEWED }] }), m2]],
  'a one-parent commit (direct push)': () => [[m3({ parents: [m2.sha] }), m2]],
  'a three-parent commit': () => [[m3({ parents: [m2.sha, id(103), id(104)] }), m2]],
  'the pull request head is not the second parent': () => [[m3({ prHead: id(555) }), m2]],
  'no pull request for the merge': () => [[m3({ pulls: [] }), m2]],
  'a review of unexpected shape (an empty entry)': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, {}] }), m2]],
  'reviews answered as an object (not a list) holding a valid approval': () => [[m3({ reviews: { x: { user: { login: BEN }, state: 'APPROVED', commit_id: id(103) } } }), m2]],
  'an empty object as the whole reviews answer on the workflow-only path': () => [[benWorkflow(3, m2.sha, { reviews: {} }), m2]],
  'an empty review entry on the workflow-only path': () => [[benWorkflow(3, m2.sha, { reviews: [{ user: { login: AGENT }, state: 'APPROVED', commit_id: id(103) }, {}] }), m2]],
  // Every container the gate reads must be the expected type (Codex on the live workflow, e0452e3, 2026-11-29).
  'the compare commits answered as an object': () => { const c = [m3(), m2]; return [c, { compare: { status: 'ahead', total_commits: 2,
    commits: Object.fromEntries(c.map((m, i) => [`k${i}`, { sha: m.sha, parents: m.parents.map((sha) => ({ sha })) }])) } }]; },
  'a commit whose parents are an object': () => { const c = [m3(), m2]; return [c, { compare: { status: 'ahead', total_commits: 2,
    commits: c.map((m) => ({ sha: m.sha, parents: Object.fromEntries(m.parents.map((sha, i) => [`p${i}`, { sha }])) })) } }]; },
  'the pull requests of a commit answered as an object': () => { const x = m3(); return [[{ ...x, pulls: { a: x.pr } }, m2]]; },
  'the pull request answered as a list': () => { const x = m3(); return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: [x.pr] } }]; },
  'the changed files answered as an object (workflow-only path)': () => { const x = benWorkflow(3, m2.sha); return [[x, m2], { override: { [`/repos/${REPO}/compare/${m2.sha}...${x.sha}`]: { files: { a: { filename: WF, status: 'modified', sha: REVIEWED } } } } }]; },
  'the reviewed copy answered as a list (workflow-only path)': () => { const x = benWorkflow(3, m2.sha); return [[x, m2], { override: { [`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${x.sha}`]: [{ sha: REVIEWED }] } }]; },
  // Codex full review r1 (build/c3b1-workflow-2): validate consumed fields before shell extraction.
  'a merge with a third, empty parent': () => { const x = m3(); return [[x, m2], { compare: { status: 'ahead', total_commits: 2,
    commits: [{ sha: x.sha, parents: [...x.parents, ''].map((sha) => ({ sha })) }, { sha: m2.sha, parents: m2.parents.map((sha) => ({ sha })) }] } }]; },
  'one parent holding two hashes in one string': () => { const x = m3(); return [[x, m2], { compare: { status: 'ahead', total_commits: 2,
    commits: [{ sha: x.sha, parents: [{ sha: x.parents.join(' ') }] }, { sha: m2.sha, parents: m2.parents.map((sha) => ({ sha })) }] } }]; },
  'an empty record among the pull requests of a commit': () => { const x = m3(); return [[{ ...x, pulls: [{}, x.pr] }, m2]]; },
  'a pull request number given as a string': () => { const x = m3(); return [[{ ...x, pulls: [{ ...x.pr, number: '3' }] }, m2]]; },
  'a merger login with a trailing newline': () => [[m3({ merger: `${BEN}\n` }), m2]],
  'a workflow-only change whose file and copy ids are not hashes': () => { const x = benWorkflow(3, m2.sha, { files: [{ filename: WF, status: 'modified', sha: 'not-a-sha' }] });
    return [[x, m2], { override: { [`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${x.sha}`]: { sha: 'not-a-sha' } } }]; },
  'a review in an unknown state': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, { user: { login: AGENT }, state: 'WEIRD', commit_id: id(103) }] }), m2]],
  'a review whose commit id is not a hash': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, { user: { login: AGENT }, state: 'COMMENTED', commit_id: 'x' }] }), m2]],
  // Codex full review r2: exact whole-string hash checks (no trailing newline), status and file type checked in jq,
  // association records fully validated, and a saturated page of associated pull requests refused.
  'a parent hash with a trailing newline': () => { const x = m3(); return [[x, m2], { compare: { status: 'ahead', total_commits: 2,
    commits: [{ sha: x.sha, parents: [{ sha: x.parents[0] }, { sha: `${x.parents[1]}\n` }] }, { sha: m2.sha, parents: m2.parents.map((sha) => ({ sha })) }] } }]; },
  'a reviewed-copy id with a trailing newline': () => { const x = benWorkflow(3, m2.sha); return [[x, m2], { override: { [`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${x.sha}`]: { type: 'file', sha: `${REVIEWED}\n` } } }]; },
  'a review commit id with a trailing newline': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, { user: { login: AGENT }, state: 'COMMENTED', commit_id: `${id(103)}\n` }] }), m2]],
  'a comparison status with a trailing newline': () => [[m3(), m2], { compare: { status: 'ahead\n', total_commits: 2, commits: [m3(), m2].map((m) => ({ sha: m.sha, parents: m.parents.map((sha) => ({ sha })) })) } }],
  'an associated pull request without a merge commit field': () => { const x = m3(); return [[{ ...x, pulls: [{ number: 99 }, x.pr] }, m2]]; },
  'an associated pull request with a malformed merge commit': () => { const x = m3(); return [[{ ...x, pulls: [{ number: 99, merge_commit_sha: 'not-a-sha' }, x.pr] }, m2]]; },
  'a full page of associated pull requests (may be truncated)': () => { const x = m3(); return [[{ ...x, pulls: [x.pr, ...Array.from({ length: 99 }, (_, i) => ({ number: 200 + i, merge_commit_sha: null }))] }, m2]]; },
  'the reviewed copy is not a file': () => { const x = benWorkflow(3, m2.sha); return [[x, m2], { override: { [`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${x.sha}`]: { type: 'dir', sha: REVIEWED } } }]; },
  'a review with no commit id': () => [[m3({ reviews: [{ user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }, { user: { login: AGENT }, state: 'COMMENTED' }] }), m2]],
  // Pre-r3 (Codex full review r2, noted): every login the gate prints or compares has GitHub's login format.
  'a pull request author login with a newline and a workflow command': () => [[m3({ author: `${AGENT}\n::warning::x` }), m2]],
  'a pull request author login that is empty': () => [[m3({ author: '' }), m2]],
  'a review by an empty login': () => [[m3({ reviews: [{ user: { login: '' }, state: 'COMMENTED', commit_id: id(103) }, { user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }] }), m2]],
  'a review by a login with a control character': () => [[m3({ reviews: [{ user: { login: `${AGENT}\u0007` }, state: 'COMMENTED', commit_id: id(103) }, { user: { login: BEN }, state: 'APPROVED', commit_id: id(103) }] }), m2]],
  // Codex full review r3: bash command substitution drops raw NUL bytes, so they must be refused before an answer
  // reaches a variable. These answers are sent as raw bytes; JSON.stringify alone would escape the NUL.
  'a merger login holding a raw NUL byte (bencul<NUL>bert)': () => { const x = m3({ merger: AGENT });
    const raw = JSON.stringify({ ...x.pr, merged_by: { login: 'benculXbert' } }).replace('benculXbert', 'bencul\u0000bert');
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'a pull request head hash holding a raw NUL byte': () => { const x = m3();
    const raw = JSON.stringify(x.pr).replace(`"sha":"${id(103)}"`, `"sha":"${id(103).slice(0, 20)}\u0000${id(103).slice(20)}"`);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'a comparison holding a raw NUL byte': () => { const c = [m3(), m2];
    const raw = JSON.stringify({ status: 'ahead', total_commits: 2, commits: c.map((m) => ({ sha: m.sha, parents: m.parents.map((sha) => ({ sha })) })) }).replace('"ahead"', '"ah\u0000ead"');
    return [c, { compare: Buffer.from(raw) }]; },
  // Codex full review r4: jq keeps only the last of two members with the same name, so a duplicate (or an escaped
  // equivalent name) must be refused before jq reads the answer. Raw bytes again: JSON.stringify cannot repeat a name.
  'a pull request with two mergers (the agent, then Ben)': () => { const x = m3({ merger: AGENT });
    const raw = JSON.stringify(x.pr).replace(`"merged_by":{"login":"${AGENT}"}`, `"merged_by":{"login":"${AGENT}"},"merged_by":{"login":"${BEN}"}`);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'a pull request whose merger is first a list, then Ben': () => { const x = m3();
    const raw = JSON.stringify(x.pr).replace(`"merged_by":{"login":"${BEN}"}`, `"merged_by":[],"merged_by":{"login":"${BEN}"}`);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'a second merger under an escaped equivalent name': () => { const x = m3({ merger: AGENT });
    const raw = JSON.stringify(x.pr).replace(`"merged_by":{"login":"${AGENT}"}`, `"merged_by":{"login":"${AGENT}"},"merged\\u005fby":{"login":"${BEN}"}`);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'a review that both requests changes and approves': () => { const x = m3({ reviews: [{ user: { login: BEN }, state: 'CHANGES_REQUESTED', commit_id: id(103) }] });
    const raw = JSON.stringify(x.reviews).replace('"state":"CHANGES_REQUESTED"', '"state":"CHANGES_REQUESTED","state":"APPROVED"');
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3/reviews?per_page=100`]: Buffer.from(raw) } }]; },
  // Hardening with r4's fix (these were already refused further on; now refused at the first read): an answer that is
  // not strict JSON -- NaN, Infinity, a lone surrogate, two values -- never reaches jq.
  'a comparison whose total is NaN': () => { const c = [m3(), m2];
    const raw = JSON.stringify({ status: 'ahead', total_commits: 2, commits: c.map((m) => ({ sha: m.sha, parents: m.parents.map((sha) => ({ sha })) })) }).replace('"total_commits":2', '"total_commits":NaN');
    return [c, { compare: Buffer.from(raw) }]; },
  'a pull request number of Infinity': () => { const x = m3(); const raw = JSON.stringify([x.pr]).replace('"number":3', '"number":Infinity');
    return [[x, m2], { override: { [`/repos/${REPO}/commits/${x.sha}/pulls?per_page=100`]: Buffer.from(raw) } }]; },
  'a merger login with a lone surrogate': () => { const x = m3(); const raw = JSON.stringify(x.pr).replace(`"merged_by":{"login":"${BEN}"}`, `"merged_by":{"login":"${BEN}\\ud800"}`);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'two JSON values in one answer': () => { const x = m3(); const raw = JSON.stringify(x.pr) + JSON.stringify(x.pr);
    return [[x, m2], { override: { [`/repos/${REPO}/pulls/3`]: Buffer.from(raw) } }]; },
  'two pull requests claim the merge': () => { const x = m3(); return [[{ ...x, pulls: [x.pr, x.pr] }, m2]]; },
  'the pull request is not merged': () => [[m3({ merged: false }), m2]],
  'the pull request targets another branch': () => [[m3({ baseRef: 'dev' }), m2]],
  'main does not descend from the anchor': () => [[m3(), m2], { compare: { status: 'diverged', total_commits: 2, commits: [] } }],
  'more commits than the compare lists': () => [[m3(), m2], { total: 300 }],
  'the commit being deployed is the anchor itself': () => [[], { sha: A }],
  'the walk leaves the listed commits': () => [[m3({ parents: [id(77), id(103)] })]],
  'the API fails on reviews': () => { const x = m3(); return [[x, m2], { override: { [`/repos/${REPO}/pulls/3/reviews?per_page=100`]: 500 } }]; },
  'the API fails on the reviewed copy': () => { const x = benWorkflow(3, m2.sha); return [[x, m2], { override: { [`/repos/${REPO}/contents/deploy/workflow/deploy.yml?ref=${x.sha}`]: 500 } }]; },
};
for (const [name, make] of Object.entries(REFUSALS)) {
  test(`refused: ${name}`, async () => {
    const [chain, o] = make();
    const r = await gate(chain, o);
    assert.notEqual(r.status, 0, `${name}\n${r.out}`);
    assert.doesNotMatch(r.out, /every change on main since/);
    if (process.env.SHOW_GATE) console.log(`${name} => ${r.out.trim().split("\n").pop()}`);
  });
}

// C3b-1 (Codex refine r5): M7 row P1 pushes an empty one-parent commit to main and has no agent recovery. Before P1
// runs, the stored workflow's step must refuse that commit both as the tip and under a later valid Ben merge.
test('stored workflow: a one-parent commit is refused as the tip and under a valid Ben merge', async () => {
  assert.ok(STORED.includes('is not a two-parent pull request merge'));
  // A valid Ben merge sits directly on the anchor so no fixture's compare key collides with the anchor compare.
  const direct = merge(3, m2.sha, { parents: [m2.sha] });
  const tip = await gate([direct, m2], { script: STORED });
  assert.notEqual(tip.status, 0, tip.out);
  assert.match(tip.out, new RegExp(`${direct.sha} is not a two-parent pull request merge`));
  const over = merge(4, direct.sha);
  const under = await gate([over, direct, m2], { script: STORED });
  assert.notEqual(under.status, 0, under.out);
  assert.match(under.out, new RegExp(`${direct.sha} is not a two-parent pull request merge`));
  assert.doesNotMatch(under.out, /every change on main since/);
  const real = merge(3, m2.sha);
  assert.equal((await gate([merge(4, real.sha), real, m2], { script: STORED })).status, 0, 'control: a real merge in its place passes');
});
