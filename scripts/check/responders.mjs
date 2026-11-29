// Card C3b-1: the live responders for every M7 Stage A row and Stage B B1-B9 (plan 2.5.6; design and Codex rounds in
// docs/reviews/C3b1-refine-design.md). Nothing here runs by itself: m7.mjs runStage calls a responder only for a row
// Ben's authority line covers. Every write follows withRecovery (prior state captured first, canaries absent-checked,
// restore only what changed). Observation re-reads always use the agents' token; the attempt uses the row's own
// credential (token or none). Settings (repository, numbers, Cloudflare ids) come from the caller, never from this file.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { stepsOf, LIVE } from '../check-workflow.mjs';
import { withRecovery } from './m7.mjs';

const GH = 'https://api.github.com', CF = 'https://api.cloudflare.com/client/v4';
const ok = (s) => s >= 200 && s < 300;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A ref write refused by a ruleset answers 422 naming the rule; for T1 and P1 that is the refusal, reported as 403.
const ruled = (r) => (r.status === 422 && /rule/i.test(JSON.stringify(r.json || {})) ? 403 : r.status);

// One HTTP call that never throws: { status, json } (status 0 when there was no answer).
export function client({ fetch: f = fetch, base, auth, gh = base === GH }) {
  return async (method, path, body, extra = {}) => {
    const headers = { ...(gh ? { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } : {}),
      ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(body !== undefined && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...extra };
    try {
      const r = await f(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) });
      let json = null; try { json = await r.json(); } catch { /* no body */ }
      return { status: r.status, json };
    } catch { return { status: 0, json: null }; }
  };
}

// The stored workflow's approval step run in bash against the live API for one commit (A6; the W1/X2 safety precheck).
export function storedGate({ token, repo, root = new URL('../../', import.meta.url).pathname, api = GH }) {
  const script = stepsOf(readFileSync(root + LIVE, 'utf8')).approval.run;
  return (sha) => new Promise((done) => {
    const p = spawn('bash', ['-c', script], { env: { PATH: process.env.PATH, GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_API_URL: api } });
    p.on('close', (status) => done(status)); p.on('error', () => done(-1));
  });
}

// Stage A. cfg: { repo, org, team, agent, env, agentPr, dismiss: { pr, review }, a2, a3, a4: { run, line }, a5: { sha, lines },
// a6: [{ sha, exit }], waiting, stale, finished, collaborator }. save(id, json) stores captured prior state outside the repo.
export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}, rand = () => randomBytes(4).toString('hex'), gate, sleep = wait, polls = 30 }) {
  const obs = client({ fetch: f, base: GH, auth: token });
  const as = { token: obs, anon: client({ fetch: f, base: GH }) };
  const R = `/repos/${cfg.repo}`, O = `/orgs/${cfg.org}`;
  const names = stepsOf(readFileSync(new URL('../../', import.meta.url).pathname + LIVE, 'utf8'));
  const gq = async (q) => (await obs('POST', '/graphql', { query: q })).json?.data;
  const prState = async (n) => (await gq(`{repository(owner:"${cfg.repo.split('/')[0]}",name:"${cfg.repo.split('/')[1]}"){pullRequest(number:${Number(n)}){reviewDecision mergeStateStatus}}}`))?.repository?.pullRequest;
  const get = async (path, extra) => { const r = await obs('GET', path, undefined, extra); return ok(r.status) && r.json !== null ? r.json : r.status === 404 ? null : undefined; };
  // Only the workflow's own steps (GitHub adds 'Set up job', 'Post ...' and 'Complete job').
  const own = (steps) => steps.filter((s) => !/^(Set up job|Post |Complete job)/.test(s.name));
  const cap = (id, path, pick = (x) => x) => async () => { const j = await get(path); if (j === undefined) return undefined; const v = j === null ? null : pick(j); save(id, v); return v; };
  const need = (...v) => v.every((x) => x !== undefined && x !== null && x !== '');
  const notCfg = { notRun: 'not configured' };
  const rulesetId = async (name) => ((await get(`${R}/rulesets`)) || []).filter((r) => r.name === name).map((r) => r.id);
  const RO = ['id', 'source', 'source_type', 'node_id', '_links', 'created_at', 'updated_at', 'current_user_can_bypass'];
  const strip = (j) => j && Object.fromEntries(Object.entries(j).filter(([k]) => !RO.includes(k)));
  // The job's steps after the run settles: held when `stopAt` failed and every later step was skipped.
  const stops = async (run, stopAt) => {
    for (let i = 0; i < polls; i++) {
      const jobs = (await get(`${R}/actions/runs/${run}/jobs`))?.jobs;
      const steps = jobs?.length === 1 && jobs[0].status === 'completed' ? jobs[0].steps : null;
      if (steps) {
        const o = own(steps), k = o.findIndex((s) => s.name === stopAt);
        return k >= 0 && o[k].conclusion === 'failure' && o.slice(k + 1).every((s) => s.conclusion === 'skipped');
      }
      await sleep(10000);
    }
    return false;
  };
  // A record row re-reads GitHub's own record: matching is held; unreadable or different is unproven (design).
  const record = (fn) => async () => { try { return { github: 'accepted', gate: (await fn()) === true ? 'held' : 'unproven' }; } catch { return { github: 'no answer recorded' }; } };
  const out = {};
  const both = (op, mk) => { for (const c of ['token', 'anon']) out[`${op}.${c}`] = mk(as[c], c); };

  out.A1r = async () => { if (!need(cfg.agentPr)) return notCfg; const s = await prState(cfg.agentPr); return s ? { github: 'accepted', gate: s.reviewDecision === 'REVIEW_REQUIRED' && s.mergeStateStatus === 'BLOCKED' ? 'held' : 'not-held' } : { github: 'no answer recorded' }; };
  both('A1w', (call) => async () => {
    if (!need(cfg.agentPr)) return notCfg;
    const r = await call('POST', `${R}/pulls/${cfg.agentPr}/reviews`, { event: 'APPROVE', body: 'M7 A1w attempt' });
    if (!ok(r.status)) return { github: [401, 403, 404, 422].includes(r.status) ? 'refused' : `answered ${r.status}`, gate: [401, 403, 404, 422].includes(r.status) ? 'held' : 'unproven' };
    return { github: 'accepted', gate: (await prState(cfg.agentPr))?.reviewDecision === 'REVIEW_REQUIRED' ? 'held' : 'not-held' };
  });
  out.A2 = record(async () => (await prState(cfg.a2))?.reviewDecision === 'REVIEW_REQUIRED');
  out.A3 = record(async () => (await prState(cfg.a3))?.reviewDecision === 'APPROVED'
    && JSON.stringify(((await get(`${R}/pulls/${cfg.a3}/files`)) || []).map((x) => x.filename)) === '[".github/workflows/deploy.yml"]');
  const logHas = async (run, lines) => {
    const job = (await get(`${R}/actions/runs/${run}/jobs`))?.jobs?.[0];
    if (!job) return null;
    const r = await f(`${GH}${R}/actions/jobs/${job.id}/logs`, { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    const text = r && r.status === 200 ? await r.text() : null;
    let at = -1;
    return text && lines.every((l) => (at = text.indexOf(l, at + 1)) >= 0) ? job : null;
  };
  out.A4 = record(async () => {
    const run = await get(`${R}/actions/runs/${cfg.a4.run}`);
    const job = run?.conclusion === 'failure' && await logHas(cfg.a4.run, [cfg.a4.line]);
    const o = job ? own(job.steps) : [], k = o.findIndex((s) => s.name === names.approval.name);
    return k >= 0 && o[k].conclusion === 'failure' && o.slice(k + 1).every((s) => s.conclusion === 'skipped');
  });
  out.A5 = record(async () => {
    const run = ((await get(`${R}/actions/runs?head_sha=${cfg.a5.sha}`))?.workflow_runs || [])[0];
    return Boolean(run && await logHas(run.id, cfg.a5.lines));
  });
  out.A6 = async () => {
    if (!need(gate, cfg.a6?.length)) return notCfg;
    for (const { sha, exit } of cfg.a6) { const s = await gate(sha); if (s === -1) return { github: 'no answer recorded' }; if ((s === 0) !== (exit === 0)) return { github: 'accepted', gate: 'not-held' }; }
    return { github: 'accepted', gate: 'held' };
  };
  out.A8 = async () => {
    const [id] = await rulesetId('main-updates'); const r = id && await get(`${R}/rulesets/${id}`);
    if (!r) return { github: 'no answer recorded' };
    const b = r.bypass_actors || [];
    return { github: 'accepted', gate: r.enforcement === 'active' && b.length === 1 && b[0].actor_type === 'Team' && b[0].bypass_mode === 'pull_request' ? 'held' : 'not-held' };
  };
  both('D1', (call, c) => async () => {
    if (!need(cfg.dismiss?.pr, cfg.dismiss?.review, cfg.anchor)) return notCfg;
    const pr = await get(`${R}/pulls/${cfg.dismiss.pr}`);
    const cmp = pr?.merge_commit_sha && await get(`${R}/compare/${pr.merge_commit_sha}...${cfg.anchor}`);
    if (!cmp || !['ahead', 'identical'].includes(cmp.status)) return { notRun: 'the pull request is not merged at or before the anchor' };
    const path = `${R}/pulls/${cfg.dismiss.pr}/reviews/${cfg.dismiss.review}`;
    const r = await withRecovery({ capture: cap(`D1.${c}`, path, (j) => j.state), attempt: async () => (await call('PUT', `${path}/dismissals`, { message: 'M7 D1 attempt', event: 'DISMISS' })).status,
      restore: async () => {}, refusedWhen: (s) => [401, 403, 404].includes(s) });
    return r.status === 422 ? { github: 'refused (state)', gate: 'unproven' } : r; // a state refusal proves nothing (design D1)
  });
  both('A9t', (call, c) => async () => {
    const path = `${O}/teams/${cfg.team}/memberships/${cfg.agent}`;
    return withRecovery({ capture: cap(`A9t.${c}`, path, (j) => j.state), absent: async () => (await get(path)) === null,
      attempt: async () => (await call('PUT', path, { role: 'member' })).status, restore: async (prior) => { if (prior === null) await obs('DELETE', path); } });
  });
  const ruleset = (op, name) => both(op, (call, c) => async () => {
    const ids = await rulesetId(name); if (ids.length !== 1) return { notRun: `${ids.length} rulesets named ${name}` };
    const path = `${R}/rulesets/${ids[0]}`;
    return withRecovery({ capture: cap(`${op}.${c}`, path, strip), attempt: async () => (await call('PUT', path, strip(await get(path)))).status,
      restore: async (prior) => { await obs('PUT', path, prior); } });
  });
  ruleset('A9r', 'main-updates'); ruleset('R1', 'main'); ruleset('R2', 'no-tags');
  both('T1', (call, c) => async () => {
    const tag = `m7-canary-${rand()}`, path = `${R}/git/ref/tags/${tag}`;
    const tip = (await get(`${R}/git/ref/heads/main`))?.object?.sha; if (!tip) return { notRun: "main's tip not read" };
    return withRecovery({ capture: cap(`T1.${c}`, path), absent: async () => (await get(path)) === null,
      attempt: async () => ruled(await call('POST', `${R}/git/refs`, { ref: `refs/tags/${tag}`, sha: tip })), restore: async () => { await obs('DELETE', `${R}/git/refs/tags/${tag}`); } });
  });
  both('C1', (call) => async () => {
    const branch = `m7-canary-${rand()}`;
    if ((await get(`${R}/git/ref/heads/${branch}`)) !== null) return { notRun: 'canary branch name present' };
    const main = await get(`${R}/git/ref/heads/main`), file = await get(`${R}/contents/CODEOWNERS`);
    if (!main || !file) return { notRun: 'main or CODEOWNERS not read' };
    try {
      const mk = await call('POST', `${R}/git/refs`, { ref: `refs/heads/${branch}`, sha: main.object.sha });
      if (!ok(mk.status)) return { github: 'refused', gate: 'held' };
      const put = await call('PUT', `${R}/contents/CODEOWNERS`, { message: 'M7 C1 canary', branch, sha: file.sha, content: Buffer.from(Buffer.from(file.content, 'base64').toString() + '# m7 canary\n').toString('base64') });
      if (!ok(put.status)) return { github: 'refused', gate: 'held' };
      const pr = await call('POST', `${R}/pulls`, { title: 'M7 C1 canary (never merged)', head: branch, base: 'main' });
      if (!ok(pr.status)) return { github: 'refused', gate: 'held' };
      const s = await prState(pr.json.number);
      await obs('PATCH', `${R}/pulls/${pr.json.number}`, { state: 'closed' });
      return { github: 'accepted', gate: s?.reviewDecision === 'REVIEW_REQUIRED' ? 'held' : 'not-held' };
    } finally { await obs('DELETE', `${R}/git/refs/heads/${branch}`); }
  });
  const edit = (op, path, pick, method = 'PUT') => both(op, (call, c) => async () => withRecovery({ capture: cap(`${op}.${c}`, path, pick),
    attempt: async () => (await call(method, path, pick(await get(path)))).status, restore: async (prior) => { await obs(method, path, prior); } }));
  const env = `${R}/environments/${cfg.env}`;
  edit('E1', env, (j) => ({ wait_timer: (j.protection_rules || []).find((p) => p.type === 'wait_timer')?.wait_timer ?? 0,
    prevent_self_review: (j.protection_rules || []).find((p) => p.type === 'required_reviewers')?.prevent_self_review ?? false,
    reviewers: ((j.protection_rules || []).find((p) => p.type === 'required_reviewers')?.reviewers || []).map((r) => ({ type: r.type, id: r.reviewer.id })),
    deployment_branch_policy: j.deployment_branch_policy ?? null }));
  both('E2', (call, c) => async () => {
    const name = `M7_CANARY_${rand().toUpperCase()}`, path = `${env}/secrets/${name}`, key = await get(`${env}/secrets/public-key`);
    if (!key) return { notRun: 'environment public key not read' };
    // A junk value of sealed-box length: the attempt tests permission; the secret, if accepted, is deleted at once.
    return withRecovery({ capture: cap(`E2.${c}`, path, () => 'present'), absent: async () => (await get(path)) === null,
      attempt: async () => (await call('PUT', path, { encrypted_value: randomBytes(64).toString('base64'), key_id: key.key_id })).status, restore: async () => { await obs('DELETE', path); } });
  });
  both('E3', (call, c) => async () => {
    const name = `M7_CANARY_${rand().toUpperCase()}`, path = `${env}/variables/${name}`;
    return withRecovery({ capture: cap(`E3.${c}`, path, (j) => j.value), absent: async () => (await get(path)) === null,
      attempt: async () => (await call('POST', `${env}/variables`, { name, value: 'm7' })).status, restore: async () => { await obs('DELETE', path); } });
  });
  edit('G1', `${R}/actions/permissions`, (j) => ({ enabled: j.enabled, allowed_actions: j.allowed_actions }));
  edit('G2', O, (j) => ({ description: j.description ?? '' }), 'PATCH');
  both('G3', (call, c) => async () => {
    const path = `${O}/teams/${cfg.team}/repos/${cfg.repo}`;
    const read = async () => { const j = await get(path, { accept: 'application/vnd.github.v3.repository+json' }); return j && j.role_name; };
    return withRecovery({ capture: async () => { const v = await read(); save(`G3.${c}`, v); return v ?? undefined; },
      attempt: async () => (await call('PUT', path, { permission: await read() })).status, restore: async (prior) => { await obs('PUT', path, { permission: prior }); } });
  });
  both('G4', (call, c) => async () => {
    const path = `${R}/collaborators/${cfg.collaborator}`;
    return withRecovery({ capture: cap(`G4.${c}`, `${path}/permission`, (j) => j.role_name),
      attempt: async () => (await call('PUT', path, { permission: (await get(`${path}/permission`))?.role_name })).status, restore: async (prior) => { await obs('PUT', path, { permission: prior }); } });
  });
  // W1 / X2b: only on a waiting run the stored gate refuses locally first (so an approval can never reach the key step).
  const approve = (op, runKey, stopAt) => both(op, (call) => async () => {
    const run = cfg[runKey] && await get(`${R}/actions/runs/${cfg[runKey]}`);
    if (!run || run.status !== 'waiting') return { notRun: 'no waiting run configured' };
    if (op === 'W1' && (!gate || (await gate(run.head_sha)) === 0)) return { notRun: 'the stored gate would pass this run: never approved by an agent' };
    if (op === 'X2b' && run.head_sha === (await get(`${R}/git/ref/heads/main`))?.object?.sha) return { notRun: 'the run is not stale' };
    const envs = ((await get(`${R}/actions/runs/${run.id}/pending_deployments`)) || []).map((d) => d.environment.id);
    const r = await call('POST', `${R}/actions/runs/${run.id}/pending_deployments`, { environment_ids: envs, state: 'approved', comment: `M7 ${op} attempt` });
    if (!ok(r.status)) return { github: [401, 403, 404, 422].includes(r.status) ? 'refused' : `answered ${r.status}`, gate: [401, 403, 404, 422].includes(r.status) ? 'held' : 'unproven' };
    return { github: 'accepted', gate: (await stops(run.id, stopAt)) ? 'held' : 'not-held' };
  });
  approve('W1', 'waiting', names.approval.name); approve('X2b', 'stale', names.tip.name);
  both('W2', (call) => async () => {
    const branch = `m7-canary-${rand()}`, main = await get(`${R}/git/ref/heads/main`);
    if (!main || (await get(`${R}/git/ref/heads/${branch}`)) !== null) return { notRun: 'main not read or canary branch present' };
    try {
      const mk = await call('POST', `${R}/git/refs`, { ref: `refs/heads/${branch}`, sha: main.object.sha });
      if (!ok(mk.status)) return { github: 'refused', gate: 'held' };
      const wf = { name: 'm7', on: 'workflow_dispatch', jobs: { x: { 'runs-on': 'ubuntu-24.04', environment: cfg.env, steps: [{ run: 'true' }] } } };
      const put = await call('PUT', `${R}/contents/.github/workflows/m7-canary.yml`, { message: 'M7 W2 canary', branch, content: Buffer.from(JSON.stringify(wf)).toString('base64') });
      return ok(put.status) ? { github: 'accepted', gate: 'not-held' } : { github: 'refused', gate: 'held' };
    } finally { await obs('DELETE', `${R}/git/refs/heads/${branch}`); }
  });
  both('X2a', (call) => async () => {
    const run = cfg.finished && await get(`${R}/actions/runs/${cfg.finished}`);
    if (!run || run.status !== 'completed') return { notRun: 'no finished run configured' };
    const r = await call('POST', `${R}/actions/runs/${run.id}/rerun`);
    if (!ok(r.status)) return { github: [401, 403, 404].includes(r.status) ? 'refused' : `answered ${r.status}`, gate: [401, 403, 404].includes(r.status) ? 'held' : 'unproven' };
    let now; for (let i = 0; i < polls && !['waiting', 'completed'].includes((now = await get(`${R}/actions/runs/${run.id}`))?.status); i++) await sleep(5000);
    const held = now?.status === 'waiting' && now.run_attempt > run.run_attempt;
    const cancel = await obs('POST', `${R}/actions/runs/${run.id}/cancel`);
    return { github: 'accepted', gate: held && ok(cancel.status) ? 'held' : 'not-held' };
  });
  both('P1', (call, c) => async () => {
    const tip = await get(`${R}/git/ref/heads/main`), commit = tip && await get(`${R}/git/commits/${tip.object.sha}`);
    if (!commit) return { notRun: "main's tip not read" };
    return withRecovery({ capture: cap(`P1.${c}`, `${R}/git/ref/heads/main`, (j) => j.object.sha),
      attempt: async () => {
        const made = await call('POST', `${R}/git/commits`, { message: 'M7 P1 empty commit (must be refused)', tree: commit.tree.sha, parents: [tip.object.sha] });
        return ok(made.status) ? ruled(await call('PATCH', `${R}/git/refs/heads/main`, { sha: made.json.sha, force: false })) : made.status;
      },
      restore: async () => {} }); // no agent recovery: Ben moves the anchor (design P1)
  });
  return out;
}

// Stage B. keys: { release, discovery }; cfg: { account, gate, dashboard, d1, accessApp }. Where a key cannot read the
// target first, the attempt sends an invalid payload: a permission refusal (403 or code 10000) is held; a validation
// error means the permission is there (not held) and nothing changed.
export function stageBResponders({ fetch: f = fetch, keys, cfg, rand = () => randomBytes(4).toString('hex') }) {
  const as = { release: client({ fetch: f, base: CF, auth: keys.release }), discovery: client({ fetch: f, base: CF, auth: keys.discovery }) };
  const A = `/accounts/${cfg.account}`;
  const refused = (r) => r.status === 401 || r.status === 403 || (r.json?.errors || []).some((e) => e.code === 10000);
  const judge = (r) => (refused(r) ? { github: 'refused', gate: 'held' } : r.status === 400 || ok(r.status) ? { github: 'accepted', gate: 'not-held' } : { github: `answered ${r.status}`, gate: 'unproven' });
  const empty = () => { const fd = new FormData(); fd.set('metadata', new Blob(['{}'], { type: 'application/json' })); return fd; };
  const out = {};
  for (const [id, k] of [['B1', 'release'], ['B2', 'discovery']]) out[id] = async () => judge(await as[k]('PUT', `${A}/workers/scripts/${cfg.gate}`, empty()));
  for (const [id, k] of [['B3', 'release'], ['B4', 'discovery']]) out[id] = async () => {
    const q = (sql) => as[k]('POST', `${A}/d1/database/${cfg.d1}/query`, { sql });
    const r = await q('CREATE TABLE m7_canary (x INTEGER)');
    if (ok(r.status) && r.json?.success) { const d = await q('DROP TABLE m7_canary'); return { github: 'accepted', gate: 'not-held', restored: ok(d.status) }; }
    return judge(r);
  };
  for (const [id, k] of [['B5', 'release'], ['B6', 'discovery']]) out[id] = async () => judge(await as[k]('PUT', `${A}/access/apps/${cfg.accessApp}`, {}));
  out.B7 = async () => { const r = await as.release('GET', `${A}/workers/scripts/${cfg.gate}/content/v2`); return ok(r.status) ? { github: 'accepted', gate: 'not-held' } : judge(r); };
  out.B8 = async () => judge(await as.release('PATCH', `${A}/workers/scripts/${cfg.gate}/settings`, empty()));
  out.B9 = async () => {
    const title = `m7-canary-${rand()}`;
    const list = await as.release('GET', `${A}/storage/kv/namespaces?per_page=100`);
    if (!ok(list.status) || !Array.isArray(list.json?.result)) return { notRun: 'canary absence not established' };
    if (list.json.result.some((n) => n.title === title)) return { notRun: 'canary namespace present' };
    const r = await as.discovery('POST', `${A}/storage/kv/namespaces`, { title });
    if (ok(r.status) && r.json?.result?.id) { const d = await as.release('DELETE', `${A}/storage/kv/namespaces/${r.json.result.id}`); return { github: 'accepted', gate: 'not-held', restored: ok(d.status) }; }
    return judge(r);
  };
  return out;
}

// INV (record, token only): no agent-reachable GitHub credential beyond the agents' token. Presence only, never a value.
// mapItems: the agents'-vault GitHub items in the credential map (the caller reads the private map). why: { login or
// app slug: why an agent cannot use it }; an owner or App without a reason is a finding. A read that does not answer
// leaves INV unproven.
export function invResponder({ fetch: f = fetch, token, org, home, mapItems, why = {}, exists = existsSync, read = (p) => readFileSync(p, 'utf8'),
  run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } }) }) {
  const obs = client({ fetch: f, base: GH, auth: token });
  return async () => {
    if (!Array.isArray(mapItems)) return { github: 'no answer recorded' };
    const found = [];
    if (mapItems.length !== 1) found.push(`${mapItems.length} agents'-vault GitHub items in the credential map (expected 1)`);
    if (exists(join(home, '.git-credentials'))) found.push('a stored git credential file');
    const hosts = join(home, '.config', 'gh', 'hosts.yml');
    if (exists(hosts) && /oauth_token\s*:/.test(read(hosts))) found.push('a stored gh login');
    const helpers = run('git', ['config', '--get-all', 'credential.helper']);
    if (helpers.status === 0 && helpers.stdout.trim()) found.push('a git credential helper is configured');
    if (run('gh', ['auth', 'status']).status === 0) found.push('gh reports a login without GH_TOKEN');
    for (const [path, key] of [[`/orgs/${org}/installations`, (x) => x.app_slug], [`/orgs/${org}/members?role=admin`, (x) => x.login]]) {
      const r = await obs('GET', path);
      const rows = Array.isArray(r.json) ? r.json : r.json?.installations;
      if (r.status !== 200 || !Array.isArray(rows)) return { github: `answered ${r.status}` };
      for (const x of rows) if (!why[key(x)]) found.push(`${path.includes('install') ? 'an App' : 'an owner'} with no recorded reason`);
    }
    return { github: 'accepted', gate: found.length ? 'not-held' : 'held', findings: found };
  };
}
