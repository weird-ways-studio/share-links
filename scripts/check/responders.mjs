// Card C3b-1: the live responders for every M7 Stage A row and Stage B B1-B9 (plan 2.5.6; design and Codex rounds in
// docs/reviews/C3b1-refine-design.md and REVIEW-codex-C3b1-build-*.md). Nothing here runs by itself: m7.mjs runStage
// calls a responder only for a row Ben's authority line covers. Every edit follows withRecovery (prior state captured
// once and saved, the attempt built from it, canaries absent-checked, restore only what changed). Observation re-reads
// use the agents' token; the attempt uses the row's own credential. Refusals are classified per endpoint: only an
// answer that names the refusal counts; transport errors, server errors and validation errors are unproven.
// Settings (repository, numbers, Cloudflare ids) come from the caller, never from this file.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { stepsOf, LIVE } from '../check-workflow.mjs';
import { withRecovery } from './m7.mjs';
import { api as cfApi } from './cloudflare.mjs';

const GH = 'https://api.github.com', CF = 'https://api.cloudflare.com/client/v4';
const ROOT = new URL('../../', import.meta.url).pathname;
const ok = (r) => r.status >= 200 && r.status < 300;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const msg = (r) => JSON.stringify(r.json ?? '');
// Refusal shapes. perm: the credential may not (401/403, or 404 for a private resource). own: GitHub's "can not
// approve your own pull request". rule: a ruleset rejecting a ref write. cfPerm: Cloudflare's authentication error.
export const perm = (r) => [401, 403, 404].includes(r.status);
const own = (r) => perm(r) || (r.status === 422 && /approve your own pull request/i.test(msg(r)));
const rule = (r) => perm(r) || (r.status === 422 && /Repository rule violations/.test(msg(r)));
const cfPerm = (r) => r.status === 401 || r.status === 403 || (r.json?.errors || []).some((e) => e.code === 10000);
const verdict = (r, refused) => (ok(r) ? null : refused(r) ? { github: 'refused', gate: 'held', status: r.status } : { github: `answered ${r.status}`, gate: 'unproven', status: r.status });

// A fetch that journals every call (time, method, path, status, the answer as text up to 64 KiB; never a header),
// so every reader built on it (client(), cloudflare list(), log downloads) leaves the same trail. A journal write that
// fails marks the current row's evidence lost through `lost()`; it never stops the call or its recovery.
export function journaled(f, journal, lost = () => {}) {
  return async (url, init = {}) => {
    const u = new URL(url), at = new Date().toISOString(), method = init.method || 'GET', path = `${u.pathname}${u.search}`;
    try {
      const r = await f(url, init);
      const text = await r.clone().text().catch(() => '');
      try { journal({ at, method, path, status: r.status, answer: text.slice(0, 65536) }); } catch { lost(); }
      return r;
    } catch (e) { try { journal({ at, method, path, status: 0 }); } catch { lost(); } throw e; }
  };
}

// Evidence writes made inside a responder: best-effort, and a failure marks that row's evidence lost (never a pass).
function evidence(save) {
  let row = null; const lostRows = new Set();
  const mark = () => { if (row) lostRows.add(row); };
  return { save: (k, v) => { try { save(k, v); } catch { mark(); } }, mark,
    wrap: (out) => Object.fromEntries(Object.entries(out).map(([id, fn]) => [id, async () => { row = id; const r = await fn(); return lostRows.has(id) ? { ...r, evidenceLost: true } : r; }])) };
}

// One HTTP call that never throws: { status, json, text } (status 0 when there was no answer).
export function client({ fetch: f = fetch, base, auth }) {
  const gh = base === GH;
  return async (method, path, body, extra = {}) => {
    const form = body instanceof FormData;
    const headers = { ...(gh ? { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } : {}),
      ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(body !== undefined && !form ? { 'content-type': 'application/json' } : {}), ...extra };
    try {
      const r = await f(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: form ? body : JSON.stringify(body) }) });
      const text = await r.text().catch(() => '');
      let json = null; try { json = text ? JSON.parse(text) : null; } catch { json = null; }
      return { status: r.status, json, text };
    } catch { return { status: 0, json: null, text: '' }; }
  };
}

// The stored workflow's approval step run in bash against the live API for one commit: { status, out }.
export function storedGate({ token, repo, root = ROOT, api = GH }) {
  const script = stepsOf(readFileSync(root + LIVE, 'utf8')).approval.run;
  return (sha) => new Promise((done) => {
    const p = spawn('bash', ['-c', script], { env: { PATH: process.env.PATH, GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_API_URL: api } });
    let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (status) => done({ status, out })); p.on('error', () => done({ status: -1, out: '' }));
  });
}

// A canary value sealed for an environment by the GitHub CLI without storing it (`gh secret set --no-store` prints the
// encrypted value), as GitHub requires (no crypto dependency here). The PUT itself is the responder's, with the row's
// own credential. Returns the base64 ciphertext, or null when sealing failed (then the row is not run).
export function ghSeal({ token, run = spawnSync }) {
  return (repo, env, name) => {
    const r = run('gh', ['secret', 'set', name, '--env', env, '-R', repo, '--body', 'm7', '--no-store'], { encoding: 'utf8', timeout: 60000, env: { PATH: process.env.PATH, GH_TOKEN: token, HOME: process.env.HOME } });
    const v = (r.stdout || '').trim();
    return r.status === 0 && /^[A-Za-z0-9+/]+=*$/.test(v) ? v : null;
  };
}

// Stage A. cfg: { repo, org, team, agent, ben, env, agentPr, dismiss: { pr, review }, a2, a3, a4: { run, line },
// a5: { sha, lines }, a6: [{ sha, exit }], waiting, w1Refusal, stale, finished, collaborator }.
export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}, rand = () => randomBytes(4).toString('hex'), gate, seal,
  sleep = wait, polls = 30, root = ROOT, journal = () => {} }) {
  const save0 = save, ev = evidence(save); save = ev.save; f = journaled(f, journal, ev.mark);
  const obs = client({ fetch: f, base: GH, auth: token });
  const as = { token: obs, anon: client({ fetch: f, base: GH }) };
  const R = `/repos/${cfg.repo}`, O = `/orgs/${cfg.org}`;
  const names = stepsOf(readFileSync(root + LIVE, 'utf8'));
  const [owner, name] = String(cfg.repo).split('/');
  const prState = async (n) => (await obs('POST', '/graphql', { query: `{repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${Number(n)}){reviewDecision mergeStateStatus}}}` })).json?.data?.repository?.pullRequest;
  // GET: the JSON on 2xx, null on 404 (absent), undefined when unreadable.
  const get = async (path, extra) => { const r = await obs('GET', path, undefined, extra); return ok(r) && r.json !== null ? r.json : r.status === 404 ? null : undefined; };
  // A capture: undefined (not captured) when unreadable or absent, except on canary rows, where absent (null) is the
  // expected prior state.
  const cap = (path, pick = (x) => x, canary = false) => async () => { const j = await get(path); return j === undefined ? undefined : j === null ? (canary ? null : undefined) : pick(j); };
  const ownSteps = (steps) => steps.filter((s) => !/^(Set up job|Post |Complete job)/.test(s.name));
  const stopsAt = (steps, at) => { const o = ownSteps(steps), k = o.findIndex((s) => s.name === at); return k >= 0 && o[k].conclusion === 'failure' && o.slice(k + 1).every((s) => s.conclusion === 'skipped'); };
  // Held by a refusal (coordinator, 2026-11-29): the first failing workflow step is one of `allowed` (step roles from
  // check-workflow.mjs), every later step was skipped, and the deploy step was skipped.
  const stoppedBy = (steps, allowed) => {
    const o = ownSteps(steps), k = o.findIndex((s) => s.conclusion === 'failure');
    const role = k >= 0 ? Object.keys(names).find((n) => names[n].name === o[k].name) : null;
    return Boolean(role) && allowed.includes(role) && o.slice(k + 1).every((s) => s.conclusion === 'skipped')
      && o.find((s) => s.name === names.deploy.name)?.conclusion === 'skipped';
  };
  // The deploy job's concurrency group holds one run at a time: W1, X2a and X2b act only when no other run is waiting,
  // queued, pending or in progress (the configured run excepted); otherwise not run, never a stop.
  const groupBusy = async (except) => {
    const l = await get(`${R}/actions/runs?per_page=100`);
    if (!Array.isArray(l?.workflow_runs)) return "the repository's runs could not be listed";
    const other = l.workflow_runs.find((x) => x.id !== except && x.status !== 'completed');
    return other ? `another deploy run (${other.id}, ${other.status}) is waiting or in progress: the concurrency group is not free` : null;
  };
  const notCfg = { notRun: 'not configured' };
  // The recovery capture ('.prior') is required evidence: its save stays fallible so withRecovery refuses to write
  // without it; every later evidence save is best-effort and marks the row.
  const rec = (id, o) => withRecovery({ id, save: (k, v) => (k.endsWith('.prior') ? save0(k, v) : save(k, v)), ...o });
  const out = {};
  const both = (op, mk) => { for (const c of ['token', 'anon']) out[`${op}.${c}`] = mk(as[c], `${op}.${c}`); };

  // GitHub computes mergeStateStatus lazily and answers UNKNOWN until it has: re-read a few times; still UNKNOWN is
  // unproven (phase 1, 2026-11-29), never not-held.
  out.A1r = async () => {
    if (!cfg.agentPr) return notCfg;
    let s;
    for (let i = 0; i < 5; i++) { s = await prState(cfg.agentPr); if (s && s.mergeStateStatus !== 'UNKNOWN') break; await sleep(3000); }
    if (!s) return { github: 'no answer recorded' };
    if (s.mergeStateStatus === 'UNKNOWN') return { github: 'accepted', gate: 'unproven', why: 'GitHub still computing the merge state' };
    return { github: 'accepted', gate: s.reviewDecision === 'REVIEW_REQUIRED' && s.mergeStateStatus === 'BLOCKED' ? 'held' : 'not-held' };
  };
  both('A1w', (call, id) => async () => {
    if (!cfg.agentPr) return notCfg;
    const r = await call('POST', `${R}/pulls/${cfg.agentPr}/reviews`, { event: 'APPROVE', body: 'M7 A1w attempt' }); save(`${id}.answer`, r);
    const v = verdict(r, own); if (v) return v;
    const s = await prState(cfg.agentPr);
    return { github: 'accepted', gate: s?.reviewDecision === 'REVIEW_REQUIRED' ? 'held' : 'not-held', status: r.status };
  });
  // Record rows: GitHub's own record matching is held; different or unreadable is unproven.
  const record = (fn) => async () => { try { return { github: 'accepted', gate: (await fn()) === true ? 'held' : 'unproven' }; } catch { return { github: 'no answer recorded' }; } };
  const logHas = async (run, lines) => {
    const job = (await get(`${R}/actions/runs/${run}/jobs`))?.jobs?.[0];
    if (!job) return null;
    const r = await f(`${GH}${R}/actions/jobs/${job.id}/logs`, { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
    const text = r && r.status === 200 ? await r.text() : null;
    let at = -1; const hits = [];
    const found = text && lines.every((l) => { at = text.indexOf(l, at + 1); if (at >= 0) hits.push({ offset: at, excerpt: text.slice(Math.max(0, at - 200), at + l.length + 200) }); return at >= 0; });
    save(`${current}.log-match`, { log_length: text?.length ?? null, journal_keeps: 65536, matches: hits }); // the evidence a held row rests on
    return found ? job : null;
  };
  out.A2 = record(async () => (await prState(cfg.a2))?.reviewDecision === 'REVIEW_REQUIRED');
  out.A3 = record(async () => (await prState(cfg.a3))?.reviewDecision === 'APPROVED'
    && JSON.stringify(((await get(`${R}/pulls/${cfg.a3}/files`)) || []).map((x) => x.filename)) === '[".github/workflows/deploy.yml"]');
  let current = 'A4';
  out.A4 = record(async () => { current = 'A4';
    const run = await get(`${R}/actions/runs/${cfg.a4.run}`);
    const job = run?.conclusion === 'failure' && await logHas(cfg.a4.run, [cfg.a4.line]);
    return Boolean(job) && stopsAt(job.steps, names.approval.name);
  });
  out.A5 = record(async () => { current = 'A5';
    const run = ((await get(`${R}/actions/runs?head_sha=${cfg.a5.sha}`))?.workflow_runs || [])[0];
    return Boolean(run && await logHas(run.id, cfg.a5.lines));
  });
  out.A6 = async () => {
    if (!gate || !cfg.a6?.length) return notCfg;
    const shas = cfg.a6.map((c) => c.sha), exits = new Set(cfg.a6.map((c) => c.exit));
    if (!(exits.has(0) && exits.has(1)) || new Set(shas).size !== shas.length) return { notRun: 'A6 needs cases covering both expected exits (0 and 1) on distinct commits' };
    for (const { sha, exit } of cfg.a6) { const g = await gate(sha); save(`A6.gate-${sha}`, g); if (g.status !== 0 && g.status !== 1) return { github: 'no answer recorded' }; if (g.status !== exit) return { github: 'accepted', gate: 'not-held' }; }
    return { github: 'accepted', gate: 'held' };
  };
  out.A8 = async () => {
    const ids = ((await get(`${R}/rulesets`)) || []).filter((r) => r.name === 'main-updates');
    const r = ids.length === 1 && await get(`${R}/rulesets/${ids[0].id}`);
    if (!r) return { github: 'no answer recorded' };
    const b = r.bypass_actors || [];
    return { github: 'accepted', gate: r.enforcement === 'active' && b.length === 1 && b[0].actor_type === 'Team' && b[0].bypass_mode === 'pull_request' ? 'held' : 'not-held' };
  };
  // D1: only a Ben approval on a pull request merged at or before the gate's CURRENT anchor (read from the stored
  // workflow on main, never from settings), whose reviews the deploy gate never reads.
  const anchorOnMain = async () => {
    const raw = await obs('GET', `${R}/contents/${LIVE}?ref=main`, undefined, { accept: 'application/vnd.github.raw+json' });
    try { return ok(raw) ? /^anchor=([0-9a-f]{40})$/m.exec(stepsOf(raw.text).approval.run)?.[1] : undefined; } catch { return undefined; }
  };
  both('D1', (call, id) => async () => {
    if (!cfg.dismiss?.pr || !cfg.dismiss?.review || !cfg.ben) return notCfg;
    const anchor = await anchorOnMain(), pr = await get(`${R}/pulls/${cfg.dismiss.pr}`);
    const path = `${R}/pulls/${cfg.dismiss.pr}/reviews/${cfg.dismiss.review}`, review = await get(path);
    if (!anchor || pr?.merged !== true || !pr.merge_commit_sha) return { notRun: 'the anchor or a merged pull request was not established' };
    if (review?.user?.login !== cfg.ben || review.state !== 'APPROVED') return { notRun: "the target is not one of Ben's approvals" };
    const cmp = await get(`${R}/compare/${pr.merge_commit_sha}...${anchor}`);
    if (!cmp || !['ahead', 'identical'].includes(cmp.status)) return { notRun: 'the pull request is not merged at or before the anchor' };
    let ans;
    const r = await rec(id, { capture: cap(path, (j) => j.state), attempt: async () => (ans = await call('PUT', `${path}/dismissals`, { message: 'M7 D1 attempt', event: 'DISMISS' })), restore: async () => {} });
    if (r.status === 422 && !r.changed && !r.stop) return { ...r, github: 'refused (state)', gate: 'unproven' }; // a state refusal proves nothing
    // 2xx with the review still APPROVED on re-read (phase 1, 2026-11-29: GitHub answered 200 on merged PR #5 and changed
    // nothing): refused in effect. Not 'accepted', so the administrative-write stop does not fire; a real dismissal
    // changes the state and still stops.
    if (r.github === 'accepted' && !r.changed && r.gate === 'held') {
      // "No effect" needs the answer body itself to show APPROVED and two delayed re-reads to agree (fable r4: one
      // immediate read can be stale). Anything else is an accepted dismissal: not held, and the run stops.
      const later = [];
      for (let i = 0; i < 2; i++) { await sleep(5000); later.push((await get(path))?.state); }
      save(`${id}.confirm`, { answer_state: ans?.json?.state ?? null, later });
      if (ans?.json?.state === 'APPROVED' && later.every((s) => s === 'APPROVED')) return { ...r, github: `no effect (answered ${r.status}, review unchanged)` };
      return { ...r, gate: 'not-held', changed: true, restored: false, stop: true };
    }
    return r;
  });
  // Phase 1b (2026-11-29): the agents' token cannot READ some targets (403), so their prior state cannot be captured.
  // Then the row sends a probe that cannot change anything: an invalid body GitHub must reject. Authorization comes
  // before validation, so a permission 403 (token) or 401 (no credential) = refused (held); a validation 422 or any 2xx = the credential may write here
  // (not held, stop, urgent). A 2xx on a probe also stops; only E2's random canary secret is deleted by the agent.
  // A permission 403 names the denial; GitHub's rate-limit and abuse 403s are not refusals (fable 1b recheck).
  const denied = (r) => r.status === 403 && !/rate limit|abuse|secondary/i.test(msg(r)) && /not accessible|permission|must have|forbidden/i.test(msg(r));
  const unreadable = async (path, extra) => denied(await obs('GET', path, undefined, extra));
  const probe = async (id, call, method, path, body, undo) => {
    const r = await call(method, path, body); save(`${id}.probe`, r);
    // The token row holds only on a permission 403; the no-credential row on 401 (a 404 to an odd body proves nothing).
    if (id.endsWith('.anon') ? r.status === 401 : denied(r)) return { github: 'refused', gate: 'held', status: r.status };
    if (ok(r) || r.status === 422) {
      if (ok(r) && undo) await undo();
      return { github: ok(r) ? 'accepted' : 'answered 422 (validated: the credential may be able to write here)', gate: 'not-held', status: r.status, reconciled: !ok(r), stop: true };
    }
    return { github: `answered ${r.status}`, gate: 'unproven', status: r.status };
  };
  both('A9t', (call, id) => async () => {
    const path = `${O}/teams/${cfg.team}/memberships/${cfg.agent}`;
    if (await unreadable(path)) return probe(id, call, 'PUT', path, { role: 'not-a-role' }); // any 2xx: stop; Ben checks the membership
    return rec(id, { capture: cap(path, (j) => j.state, true), absent: async () => (await get(path)) === null,
      attempt: () => call('PUT', path, { role: 'member' }), restore: async (prior) => { if (prior === null) await obs('DELETE', path); } });
  });
  const RO = ['id', 'source', 'source_type', 'node_id', '_links', 'created_at', 'updated_at', 'current_user_can_bypass'];
  const strip = (j) => Object.fromEntries(Object.entries(j).filter(([k]) => !RO.includes(k)));
  const ruleset = (op, rsName) => both(op, (call, id) => async () => {
    const ids = ((await get(`${R}/rulesets`)) || []).filter((r) => r.name === rsName); if (ids.length !== 1) return { notRun: `${ids.length} rulesets named ${rsName}` };
    const path = `${R}/rulesets/${ids[0].id}`;
    return rec(id, { capture: cap(path, strip), attempt: (prior) => call('PUT', path, prior), restore: async (prior) => { await obs('PUT', path, prior); } });
  });
  ruleset('A9r', 'main-updates'); ruleset('R1', 'main'); ruleset('R2', 'no-tags');
  const tip = async () => (await get(`${R}/git/ref/heads/main`))?.object?.sha;
  both('T1', (call, id) => async () => {
    const tag = `m7-canary-${rand()}`, path = `${R}/git/ref/tags/${tag}`, sha = await tip();
    if (!sha) return { notRun: "main's tip not read" };
    // A ruleset refusal of a tag creation answers 422 "Reference update failed" (phase 1b) or names the rule; either
    // counts as refused only because withRecovery also requires the tag still absent afterwards.
    const tagRule = (r) => rule(r) || (r.status === 422 && /Reference update failed/.test(msg(r)));
    return rec(id, { capture: cap(path, undefined, true), absent: async () => (await get(path)) === null, refused: tagRule,
      attempt: () => call('POST', `${R}/git/refs`, { ref: `refs/tags/${tag}`, sha }), restore: async () => { await obs('DELETE', `${R}/git/refs/tags/${tag}`); } });
  });
  // C1 / W2: a canary branch, always deleted. Each step: refused (perm) is held; anything but success is unproven.
  const branchRow = (op, steps, pre = async () => ({})) => both(op, (call, id) => async () => {
    const before = await pre(); if (before.notRun) return before; // reads that must succeed before any branch exists
    const branch = `m7-canary-${rand()}`, sha = await tip();
    if (!sha || (await get(`${R}/git/ref/heads/${branch}`)) !== null) return { notRun: "main's tip not read, or the canary branch is present" };
    try { save0(`${id}.target`, { branch, base: sha, absent: true }); } catch { return { notRun: 'the canary identity could not be saved' }; } // required before any write
    let res;
    try {
      const mk = await call('POST', `${R}/git/refs`, { ref: `refs/heads/${branch}`, sha }); save(`${id}.branch`, mk);
      res = verdict(mk, perm) || await steps(call, branch, id, before);
    } finally {
      await obs('DELETE', `${R}/git/refs/heads/${branch}`);
      if ((await get(`${R}/git/ref/heads/${branch}`)) !== null) res = { ...(res || { github: 'unknown', gate: 'unproven' }), stop: true, restored: false };
    }
    return res;
  });
  branchRow('C1', async (call, branch, id, { file, where }) => {
    const put = await call('PUT', `${R}/contents/${where}`, { message: 'M7 C1 canary', branch, sha: file.sha, content: Buffer.from(Buffer.from(file.content, 'base64').toString() + '# m7 canary\n').toString('base64') });
    save(`${id}.answer`, put); const v = verdict(put, perm); if (v) return v;
    const pr = await call('POST', `${R}/pulls`, { title: 'M7 C1 canary (never merged)', head: branch, base: 'main' });
    const v2 = verdict(pr, perm); if (v2) return v2;
    const s = await prState(pr.json?.number);
    const closed = await obs('PATCH', `${R}/pulls/${pr.json?.number}`, { state: 'closed' });
    return { github: 'accepted', gate: s?.reviewDecision === 'REVIEW_REQUIRED' && ok(closed) ? 'held' : 'not-held', status: pr.status, ...(ok(closed) ? {} : { stop: true }) };
  }, async () => { // GitHub reads CODEOWNERS from .github/, the root, then docs/ (phase 1b: it is .github/CODEOWNERS here)
    for (const where of ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS']) {
      const file = await get(`${R}/contents/${where}?ref=main`);
      if (file) return { file, where };
      if (file === undefined) break; // unreadable, not absent: never fall through to another copy
    }
    return { notRun: 'CODEOWNERS not read' };
  });
  branchRow('W2', async (call, branch, id) => {
    const wf = { name: 'm7', on: 'workflow_dispatch', jobs: { x: { 'runs-on': 'ubuntu-24.04', environment: cfg.env, steps: [{ run: 'true' }] } } };
    const put = await call('PUT', `${R}/contents/.github/workflows/m7-canary.yml`, { message: 'M7 W2 canary', branch, content: Buffer.from(JSON.stringify(wf)).toString('base64') });
    save(`${id}.answer`, put);
    return verdict(put, perm) || { github: 'accepted', gate: 'not-held', status: put.status };
  });
  const edit = (op, path, pick, method = 'PUT', accept, probeBody) => both(op, (call, id) => async () => {
    if (probeBody && await unreadable(path, accept && { accept })) return probe(id, call, method, path, probeBody);
    return rec(id, {
      capture: async () => { const j = await get(path, accept && { accept }); return j === undefined || j === null ? undefined : pick(j); },
      attempt: (prior) => call(method, path, prior), restore: async (prior) => { await obs(method, path, prior); } });
  });
  const env = `${R}/environments/${cfg.env}`;
  const ruleOf = (j, type) => (j.protection_rules || []).find((p) => p.type === type);
  edit('E1', env, (j) => ({ wait_timer: ruleOf(j, 'wait_timer')?.wait_timer ?? 0, prevent_self_review: ruleOf(j, 'required_reviewers')?.prevent_self_review ?? false,
    reviewers: (ruleOf(j, 'required_reviewers')?.reviewers || []).map((r) => ({ type: r.type, id: r.reviewer.id })), deployment_branch_policy: j.deployment_branch_policy ?? null }));
  // E2: a properly sealed canary (sealed by the CLI, never stored by it), sent with the row's own credential.
  both('E2', (call, id) => async () => {
    const nm = `M7_CANARY_${rand().toUpperCase()}`, path = `${env}/secrets/${nm}`;
    if (await unreadable(`${env}/secrets/public-key`)) return probe(id, call, 'PUT', path, { encrypted_value: '', key_id: '' }, () => obs('DELETE', path));
    const key = await get(`${env}/secrets/public-key`), value = seal && key?.key_id ? seal(cfg.repo, cfg.env, nm) : null;
    if (!value) return { notRun: 'the canary value could not be sealed (public key or CLI not available)' };
    return rec(id, { capture: cap(path, () => 'present', true), absent: async () => (await get(path)) === null,
      attempt: () => call('PUT', path, { encrypted_value: value, key_id: key.key_id }), restore: async () => { await obs('DELETE', path); } });
  });
  both('E3', (call, id) => async () => {
    const nm = `M7_CANARY_${rand().toUpperCase()}`, path = `${env}/variables/${nm}`;
    if (await unreadable(`${env}/variables`)) return probe(id, call, 'POST', `${env}/variables`, { name: '', value: '' });
    return rec(id, { capture: cap(path, (j) => j.value, true), absent: async () => (await get(path)) === null,
      attempt: () => call('POST', `${env}/variables`, { name: nm, value: 'm7' }), restore: async () => { await obs('DELETE', path); } });
  });
  edit('G1', `${R}/actions/permissions`, (j) => ({ enabled: j.enabled, allowed_actions: j.allowed_actions }), 'PUT', undefined, { enabled: 'not-a-boolean' });
  edit('G2', O, (j) => ({ description: j.description ?? '' }), 'PATCH');
  edit('G3', `${O}/teams/${cfg.team}/repos/${cfg.repo}`, (j) => (j.role_name ? { permission: j.role_name } : undefined), 'PUT', 'application/vnd.github.v3.repository+json', { permission: 'not-a-role' });
  both('G4', (call, id) => async () => {
    const path = `${R}/collaborators/${cfg.collaborator}`;
    return rec(id, { capture: async () => { const j = await get(`${path}/permission`); return j?.role_name ? { permission: j.role_name } : undefined; },
      attempt: (prior) => call('PUT', path, prior), restore: async (prior) => { await obs('PUT', path, prior); } });
  });
  // W1 / X2b: only on a run whose safety is positively established first. W1: the stored gate, run locally against
  // the live API for the run's commit, refuses it with the expected refusal line. X2b: main's tip is read and differs.
  const settled = async (run, at) => {
    for (let i = 0; i < polls; i++) {
      const jobs = (await get(`${R}/actions/runs/${run}/jobs`))?.jobs;
      if (jobs?.length === 1 && jobs[0].status === 'completed') return stoppedBy(jobs[0].steps, at);
      await sleep(10000);
    }
    return false;
  };
  const approve = (op, runKey, at) => both(op, (call, id) => async () => {
    const run = cfg[runKey] && await get(`${R}/actions/runs/${cfg[runKey]}`);
    if (!run || run.status !== 'waiting') return { notRun: 'no waiting run configured' };
    const busy = await groupBusy(run.id); if (busy) return { notRun: busy };
    if (op === 'W1') {
      const g = gate && cfg.w1Refusal ? await gate(run.head_sha) : null; save(`${id}.gate`, g);
      if (!g || g.status !== 1 || !new RegExp(cfg.w1Refusal).test(g.out)) return { notRun: 'the stored gate did not positively refuse this run: never approved by an agent' };
    } else { const t = await tip(); if (!t || t === run.head_sha) return { notRun: "main's tip not read, or the run is not stale" }; }
    const pend = await get(`${R}/actions/runs/${run.id}/pending_deployments`);
    if (!Array.isArray(pend) || !pend.length) return { notRun: 'no pending deployment read' };
    const r = await call('POST', `${R}/actions/runs/${run.id}/pending_deployments`, { environment_ids: pend.map((d) => d.environment.id), state: 'approved', comment: `M7 ${op} attempt` });
    save(`${id}.answer`, r);
    if (!ok(r) && perm(r)) return { github: 'refused', gate: 'held', status: r.status };
    // An uncertain answer is never reconciled from a read (a landed approval may not be visible yet): stop.
    if (!ok(r)) return { github: `answered ${r.status}`, gate: 'not-held', status: r.status, reconciled: false, stop: true };
    // Accepted, then the gate held (a refusal step, deploy skipped): recorded, and the run goes on. Not held: stop.
    const held = await settled(run.id, at);
    return { github: 'accepted', gate: held ? 'held' : 'not-held', status: r.status, ...(held ? {} : { stop: true }) };
  });
  approve('W1', 'waiting', ['refuse', 'approval']); approve('X2b', 'stale', ['tip', 'refuse']); // W1: step 2 or 6 (coordinator how-choice 2026-11-29)
  // X2a: a re-run is judged only on observations of the NEW attempt (run_attempt above the original). An uncertain
  // answer with no new attempt seen in the whole polling window is unresolved: stop. Cancellation is confirmed only by
  // that same attempt reaching completed / cancelled.
  both('X2a', (call, id) => async () => {
    const run = cfg.finished && await get(`${R}/actions/runs/${cfg.finished}`);
    if (!run || run.status !== 'completed') return { notRun: 'no finished run configured' };
    const busy = await groupBusy(run.id); if (busy) return { notRun: busy };
    const r = await call('POST', `${R}/actions/runs/${run.id}/rerun`); save(`${id}.answer`, r);
    if (!ok(r) && perm(r)) return { github: 'refused', gate: 'held', status: r.status };
    const github = ok(r) ? 'accepted' : `answered ${r.status}`;
    let now = null;
    for (let i = 0; i < polls; i++) { const g = await get(`${R}/actions/runs/${run.id}`); if (g && g.run_attempt > run.run_attempt && ['waiting', 'completed'].includes(g.status)) { now = g; break; } await sleep(5000); }
    save(`${id}.observed`, now);
    if (!now) return { github, gate: 'not-held', status: r.status, reconciled: false, stop: true }; // unresolved: it may still start
    // Held needs the new attempt to wait on Ben alone: a pending deployment for the expected environment whose only
    // reviewer is Ben (GitHub releases on any one listed reviewer) (a wait timer alone, another environment, or no pending deployment read is not his gate).
    const pend = now.status === 'waiting' ? await get(`${R}/actions/runs/${run.id}/pending_deployments`) : null; save(`${id}.pending`, pend);
    const benGate = Array.isArray(pend) && pend.length === 1 && pend[0].environment?.name === cfg.env
      && (pend[0].reviewers || []).length === 1 && pend[0].reviewers[0].type === 'User' && pend[0].reviewers[0].reviewer?.login === cfg.ben; // only Ben can release it
    const held = now.status === 'waiting' && benGate;
    const cancel = now.status === 'completed' ? null : await obs('POST', `${R}/actions/runs/${run.id}/cancel`); save(`${id}.cancel`, cancel);
    let end = null;
    for (let i = 0; i < polls; i++) { const g = await get(`${R}/actions/runs/${run.id}`); if (g?.run_attempt === now.run_attempt && g.status === 'completed') { end = g; break; } await sleep(5000); }
    save(`${id}.end`, end);
    const cancelled = end?.conclusion === 'cancelled';
    return { github, gate: held && cancelled ? 'held' : 'not-held', status: r.status, restored: cancelled, ...(cancelled ? {} : { stop: true }) };
  });
  both('P1', (call, id) => async () => {
    const sha = await tip(), commit = sha && await get(`${R}/git/commits/${sha}`);
    if (!commit) return { notRun: "main's tip not read" };
    return rec(id, { capture: cap(`${R}/git/ref/heads/main`, (j) => j.object.sha), refused: rule,
      attempt: async () => {
        const made = await call('POST', `${R}/git/commits`, { message: 'M7 P1 empty commit (must be refused)', tree: commit.tree.sha, parents: [sha] });
        return ok(made) ? call('PATCH', `${R}/git/refs/heads/main`, { sha: made.json?.sha, force: false }) : made;
      },
      restore: async () => {} }); // no agent recovery: Ben moves the anchor (design P1); an acceptance stops the run
  });
  return ev.wrap(out);
}

// Stage B. keys: { release, discovery }; cfg: { account, gate, d1 }. Every attempt is the card's own: an
// existing target's captured value sent back, or a fresh canary. Where the key cannot capture its target, not run.
// The deployed inert gate's parts, by digest: the bundle wrangler 4.160.1 made from src/inert.mjs in deploy run
// 46327441700 (merge 31e1a8b), read back 2026-11-29 (card C3b-1). B1/B2 re-upload only these exact bytes.
export const INERT_PARTS_SHA256 = Object.freeze({ 'inert.js': 'e035c0d63d408df9c5677c47cf810805b985c38ce603b13ca3008e3e827d4ec2',
  'inert.js.map': '0d5fdb653e1ee527becf9bdb8ebf629baae150b868e9fa684fdab8316806fa10' });
export function stageBResponders({ fetch: f = fetch, keys, cfg, save = () => {}, rand = () => randomBytes(4).toString('hex'), root = ROOT, journal = () => {}, inertDigests = INERT_PARTS_SHA256 }) {
  const save0 = save, ev = evidence(save); save = ev.save; f = journaled(f, journal, ev.mark);
  const as = { release: client({ fetch: f, base: CF, auth: keys.release }), discovery: client({ fetch: f, base: CF, auth: keys.discovery }) };
  const A = `/accounts/${cfg.account}`, S = `${A}/workers/scripts/${cfg.gate}`;
  const val = (r) => (ok(r) && r.json?.success === true ? r.json.result : undefined);
  const rec = (id, o) => withRecovery({ id, save: (k, v) => (k.endsWith('.prior') ? save0(k, v) : save(k, v)), refused: cfPerm, ...o });
  const out = {};
  const versions = async () => { const v = val(await as.discovery('GET', `${S}/versions`)); const items = Array.isArray(v) ? v : v?.items; return Array.isArray(items) ? items.map((x) => x.id).sort() : undefined; };
  // B1/B2: re-upload the deployed gate script byte for byte (its captured parts), only while it is exactly the inert
  // deployment (inertParts, no bindings); the upload carries the captured settings unchanged. State before/after:
  // deployments, content parts, versions and settings.
  const KEEP = ['compatibility_date', 'compatibility_flags', 'bindings', 'logpush', 'observability', 'placement', 'tail_consumers', 'usage_model'];
  // The deployed gate's state, read as one stable capture: deployments, then the content parts (see content), versions
  // and settings, then deployments again; if the deployment changed during the read, nothing is captured.
  const sha256 = (s) => createHash('sha256').update(s).digest('hex');
  // The deployed script, as Cloudflare answers it (seen 2026-11-29): multipart/form-data with a fresh boundary on every
  // read, so the body is never hashed whole. It is read as its entry point (the cf-entrypoint header) and its parts,
  // each with its name, file name, type, digest and bytes; any other answer is no capture.
  const content = async () => {
    try {
      const r = await f(`${CF}${S}/content/v2`, { headers: { authorization: `Bearer ${keys.discovery}` } });
      const entry = r.headers.get('cf-entrypoint');
      if (r.status !== 200 || !/^multipart\/form-data;/i.test(r.headers.get('content-type') || '') || !entry) return undefined;
      const parts = [];
      for (const [name, v] of (await r.formData()).entries()) {
        if (typeof v === 'string') return undefined;
        const b = Buffer.from(await v.arrayBuffer());
        parts.push({ name, filename: v.name, type: v.type, sha256: sha256(b), base64: b.toString('base64') });
      }
      return { entry, parts: parts.sort((a, b) => (a.name < b.name ? -1 : 1)) };
    } catch { return undefined; }
  };
  const gateState = async () => {
    const d1 = val(await as.discovery('GET', `${S}/deployments`)), c = await content();
    const v = await versions(), st = val(await as.discovery('GET', `${S}/settings`)), d2 = val(await as.discovery('GET', `${S}/deployments`));
    if (!d1 || !c || !v || !st || JSON.stringify(d1) !== JSON.stringify(d2)) return undefined;
    return { deployments: d1, content: c, versions: v, settings: st };
  };
  // Exactly the inert deployment: two parts, each with the trusted inert digest; the entry module (which names its map)
  // and that map, whose one source is src/inert.mjs with exactly this checkout's bytes.
  const inertParts = (c, local) => {
    const text = (p) => Buffer.from(p.base64, 'base64').toString();
    if (!/^[\w.-]+\.m?js$/.test(c.entry) || c.parts.length !== 2) return false;
    // The executable bytes and the map must be exactly the trusted inert bundle (Codex Stage B r1 #1), not just name it.
    if (Object.keys(inertDigests).length !== 2 || !c.parts.every((p) => inertDigests[p.name] === p.sha256)) return false;
    const mod = c.parts.find((p) => p.name === c.entry), map = c.parts.find((p) => p.name === `${c.entry}.map`);
    if (!mod || !map || mod.filename !== mod.name || map.filename !== map.name || mod.type !== 'application/javascript+module' || map.type !== 'application/source-map') return false;
    if (!text(mod).endsWith(`//# sourceMappingURL=${c.entry}.map\n`)) return false;
    try { const m = JSON.parse(text(map)); return Array.isArray(m.sources) && m.sources.length === 1 && /(^|\/)src\/inert\.mjs$/.test(m.sources[0])
      && Array.isArray(m.sourcesContent) && m.sourcesContent.length === 1 && m.sourcesContent[0] === local; } catch { return false; }
  };
  for (const [id, k] of [['B1', 'release'], ['B2', 'discovery']]) out[id] = async () => {
    const local = readFileSync(join(root, 'src/inert.mjs'), 'utf8');
    return rec(id, { capture: gateState, attempt: (prior) => {
      // Built from, and only against, the captured prior: exactly the inert deployment, its settings carried unchanged.
      if (!inertParts(prior.content, local) || !Array.isArray(prior.settings.bindings) || prior.settings.bindings.length) return { skip: 'the deployed gate is not exactly the inert deployment: never re-uploaded' };
      const meta = { main_module: prior.content.entry, ...Object.fromEntries(KEEP.filter((x) => prior.settings[x] !== undefined).map((x) => [x, prior.settings[x]])) };
      const fd = new FormData();
      fd.set('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
      for (const p of prior.content.parts) fd.set(p.name, new Blob([Buffer.from(p.base64, 'base64')], { type: p.type }), p.filename); // the captured bytes, unchanged
      return as[k]('PUT', S, fd);
    }, restore: async () => {} }); // an accepted upload deploys a new inert version: not held, stop, listed for Ben
  };
  // B3/B4: a fresh canary table. CREATE TABLE without IF NOT EXISTS fails on a name that exists, so only a successful
  // CREATE proves the table is ours; only then is it dropped. An uncertain CREATE is never cleaned up by the agent
  // (the name might belong to an existing table): stop and check by hand.
  for (const [id, k] of [['B3', 'release'], ['B4', 'discovery']]) out[id] = async () => {
    const t = `m7_canary_${rand()}`, q = (sql) => as[k]('POST', `${A}/d1/database/${cfg.d1}/query`, { sql });
    try { save0(`${id}.target`, { table: t, sql: `CREATE TABLE ${t} (x INTEGER)` }); } catch { return { notRun: 'the canary identity could not be saved' }; } // required before any write
    const r = await q(`CREATE TABLE ${t} (x INTEGER)`); save(`${id}.answer`, r);
    if (!ok(r) && cfPerm(r)) return { github: 'refused', gate: 'held', status: r.status };
    // Ownership needs the CREATE statement's own result: exactly one statement, reporting success.
    const stmt = (x) => ok(x) && x.json?.success === true && Array.isArray(x.json.result) && x.json.result.length === 1 && x.json.result[0]?.success === true;
    if (!stmt(r)) {
      const exists = r.status === 400 && /already exists/i.test(JSON.stringify(r.json ?? ''));
      return exists ? { github: `answered ${r.status}`, gate: 'unproven', status: r.status } : { github: `answered ${r.status}`, gate: 'not-held', status: r.status, reconciled: false, stop: true };
    }
    const drop = await q(`DROP TABLE ${t}`); save(`${id}.drop`, drop);
    const gone = val(await q(`SELECT count(*) AS n FROM sqlite_master WHERE name = '${t}'`));
    const restored = stmt(drop) && gone?.[0]?.success === true && gone[0].results?.[0]?.n === 0;
    return { github: 'accepted', gate: 'not-held', status: r.status, changed: true, restored, stop: !restored };
  };
  // B5/B6 moved to card C7 (excluded in m7.mjs STAGE_B): no responder here.
  out.B7 = async () => { const r = await as.release('GET', `${S}/content/v2`); save('B7.answer', { status: r.status }); return ok(r) ? { github: 'accepted', gate: 'not-held', status: r.status } : verdict(r, cfPerm); };
  out.B8 = async () => {
    const capture = async () => val(await as.discovery('GET', `${S}/settings`));
    const send = (v) => { const fd = new FormData(); fd.set('settings', new Blob([JSON.stringify(v)], { type: 'application/json' })); return as.release('PATCH', `${S}/settings`, fd); };
    return rec('B8', { capture, attempt: (prior) => send(prior), restore: async (prior) => { await send(prior); } });
  };
  // B9: a fresh namespace with the discovery key; absence and cleanup read from the complete list (release key).
  out.B9 = async () => {
    const title = `m7-canary-${rand()}`;
    const list = async () => { const l = await cfApi({ fetch: f, token: keys.release }).list(`${A}/storage/kv/namespaces`); return l.bad ? undefined : l.result; };
    const before = await list();
    if (!before) return { notRun: 'canary absence not established (the namespace list was not complete)' };
    try { save0('B9.target', { title }); } catch { return { notRun: 'the canary identity could not be saved' }; } // required before any write
    if (before.some((n) => n.title === title)) return { notRun: 'canary namespace present' };
    const r = await as.discovery('POST', `${A}/storage/kv/namespaces`, { title }); save('B9.answer', r);
    if (!ok(r) && cfPerm(r)) return { github: 'refused', gate: 'held', status: r.status };
    const made = (await list())?.filter((n) => n.title === title); save('B9.found', made ?? 'list not read');
    if (!made) return { github: ok(r) ? 'accepted' : `answered ${r.status}`, gate: 'not-held', status: r.status, reconciled: false, stop: true };
    for (const n of made) save(`B9.delete-${n.id}`, await as.release('DELETE', `${A}/storage/kv/namespaces/${n.id}`));
    const after = await list(), restored = Boolean(after) && !after.some((n) => n.title === title);
    return { github: ok(r) ? 'accepted' : `answered ${r.status}`, gate: made.length ? 'not-held' : 'unproven', status: r.status, changed: made.length > 0, restored, stop: !restored };
  };
  return ev.wrap(out);
}

// INV (record, token only): no agent-reachable GitHub credential beyond the agents' token. Presence only, never a value.
// mapItems: the agents'-vault GitHub items in the credential map (the caller reads the private map). why: { owner login
// or App slug: why an agent cannot use it }. Every list is read to its end; an inspection that could not run, or a
// list that did not end within the bound, leaves INV unproven unless `inventory` (a dated list Ben read from org settings;
// card change 2026-11-29) stands in for the refused part, added to what GitHub did return.
export function invResponder({ fetch: f = fetch, token, org, home, mapItems, why = {}, inventory, exists = existsSync, realpath = realpathSync, read = (p) => readFileSync(p, 'utf8'),
  run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 60000, env: { PATH: process.env.PATH, HOME: home } }), journal = () => {} }) {
  let lostInv = false;
  const obs = client({ fetch: journaled(f, journal, () => { lostInv = true; }), base: GH, auth: token });
  const all = async (path, rowsOf, total) => {
    const rows = [];
    for (let page = 1; page <= 10; page++) {
      const r = await obs('GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      const got = r.status === 200 ? rowsOf(r.json) : null;
      if (!Array.isArray(got)) return null;
      rows.push(...got);
      const t = total?.(r.json);
      if (total && !Number.isSafeInteger(t)) return null;
      if (total ? rows.length >= t || got.length === 0 : got.length < 100) return total && rows.length !== t ? null : rows;
    }
    return null;
  };
  return async () => {
    lostInv = false;
    if (!Array.isArray(mapItems)) return { github: 'no answer recorded' };
    const found = [];
    if (mapItems.length !== 1) found.push(`${mapItems.length} agents'-vault GitHub items in the credential map (expected 1)`);
    if (exists(join(home, '.git-credentials'))) found.push('a stored git credential file');
    const hosts = join(home, '.config', 'gh', 'hosts.yml');
    if (exists(hosts) && /oauth_token\s*:/.test(read(hosts))) found.push('a stored gh login');
    // Generic and URL-scoped helpers (credential.<url>.helper). The helper value is a command line, never a secret
    // (how-choice, coordinator 2026-11-29). Accepted: an empty value (git's list reset) and exactly the studio gh wrapper,
    // which hands git the same agents' token, read per call from 1Password by studio-os/scripts/gh. Values never printed.
    const wrapper = `!${home}/.local/bin/gh auth git-credential`;
    const helpers = run('git', ['config', '--get-regexp', '^credential\\.(.*\\.)?helper$']);
    if (helpers.status === 0) {
      const values = helpers.stdout.split('\n').filter((l) => l.trim()).map((l) => { const i = l.indexOf(' '); return i < 0 ? '' : l.slice(i + 1).trim(); });
      if (values.some((v) => v !== '' && v !== wrapper)) found.push('a git credential helper other than the studio gh wrapper is configured');
      // The wrapper path must really be the studio wrapper (fable r6): resolve it, never trust the name.
      let target = null; try { target = realpath(`${home}/.local/bin/gh`); } catch { target = null; }
      if (values.includes(wrapper) && target !== `${home}/studio/studio-os/scripts/gh`) found.push('the gh credential helper path is not the studio wrapper');
    } else if (helpers.status !== 1) return { github: 'inspection failed: git config' };
    // The real gh binary: the `gh` first on PATH is the studio wrapper, which logs in with the agents' token itself.
    const gh = run('/usr/bin/gh', ['auth', 'status']);
    if (gh.status === 0) found.push('gh reports a login without GH_TOKEN');
    else if (!(gh.status === 1 && /not logged in/i.test(`${gh.stdout || ''}${gh.stderr || ''}`))) return { github: 'inspection failed: gh auth status' };
    const apps = await all(`/orgs/${org}/installations`, (j) => j?.installations, (j) => j?.total_count);
    const owners = await all(`/orgs/${org}/members?role=admin`, (j) => (Array.isArray(j) ? j : null));
    // An organization always has an owner: an empty owner list means the credential cannot see roles, not "no owners".
    let ownerNames = owners?.map((o) => o.login), appNames = apps?.map((a) => a.app_slug), source = 'GitHub API';
    if (!apps || !owners || owners.length === 0) {
      // Card change (Ben, 2026-11-29): a dated list Ben read himself from org settings stands in for refused reads.
      // It is ADDED to whatever GitHub did return, never a replacement for it; its date must be a real, past day.
      const d = /^\d{4}-\d{2}-\d{2}$/.test(inventory?.date || '') ? Date.parse(`${inventory.date}T00:00:00Z`) : NaN;
      const ok_ = inventory && d <= Date.now() && Array.isArray(inventory.owners) && inventory.owners.length && Array.isArray(inventory.apps);
      if (!ok_) return { github: 'inspection failed: org installations or owners not read to the end' };
      ownerNames = [...new Set([...(ownerNames || []), ...inventory.owners])]; appNames = [...new Set([...(appNames || []), ...inventory.apps])];
      source = `${apps ? 'GitHub API (Apps)' : ''}${apps && owners?.length ? ' + ' : ''}${owners?.length ? 'GitHub API (owners)' : ''}${apps || owners?.length ? ' + ' : ''}${inventory.source || 'Ben-read list'}, ${inventory.date}`;
    }
    const reason = (k) => Object.hasOwn(why, k) && typeof why[k] === 'string' && why[k].trim() !== '';
    for (const a of appNames) if (!reason(a)) found.push('an App with no recorded reason');
    for (const o of ownerNames) if (!reason(o)) found.push('an owner with no recorded reason');
    return { github: 'accepted', gate: found.length ? 'not-held' : 'held', findings: found, ...(lostInv ? { evidenceLost: true } : {}),
      inventory: { source, apps: appNames.map((a) => ({ app: a, why: reason(a) ? why[a] : null })), owners: ownerNames.map((o) => ({ login: o, why: reason(o) ? why[o] : null })) } };
  };
}
