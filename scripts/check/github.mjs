// Card C3a-1: the GitHub half of the share-links checker (REFINE-C3a-62aaec9f.md, plan 2.5.2, 2.5.8, 2.5.9, section 12).
// Read-only. Every check ends pass | fail | not-run, and a read that did not answer (403, 5xx, a thrown fetch) is
// never a pass: it is not-run, so the overall result is UNPROVEN, not green. Output is built from this file's own
// strings only, then scrubbed of the token and of studio identifier shapes.
import { SHAPES } from '../history-scan.mjs';

export const REPO = 'weird-ways-studio/share-links';
const DEFAULT = ['~DEFAULT_BRANCH'];
const PR = { required_approving_review_count: 1, dismiss_stale_reviews_on_push: true, require_code_owner_review: true, require_last_push_approval: true, allowed_merge_methods: ['merge'] };
const RULESETS = {
  main: { target: 'branch', include: DEFAULT, rules: ['deletion', 'non_fast_forward', 'pull_request'], bypass: [] },
  'no-tags': { target: 'tag', include: ['~ALL'], rules: ['creation', 'deletion', 'non_fast_forward', 'update'], bypass: [] },
  'main-updates': { target: 'branch', include: DEFAULT, rules: ['update'], bypass: ['Team/pull_request'] },
};

// What the ruleset says, reduced to the fields the plan fixes (ids and timestamps are not compared).
const shape = (r) => Array.isArray(r?.bypass_actors) && Array.isArray(r.rules) ? ({
  target: r.target, enforcement: r.enforcement, include: r.conditions?.ref_name?.include, exclude: r.conditions?.ref_name?.exclude,
  rules: r.rules.map((x) => x.type).sort(),
  pr: Object.fromEntries(Object.keys(PR).map((k) => [k, r.rules.find((x) => x.type === 'pull_request')?.parameters?.[k]])),
  bypass: r.bypass_actors.map((b) => `${b.actor_type}/${b.bypass_mode}`).sort(),
}) : null;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pr0 = Object.fromEntries(Object.keys(PR).map((k) => [k, undefined]));
const res = (name, state, detail) => ({ name, state, detail });

export function redact(text, token) {
  let s = String(text);
  if (token) s = s.split(token).join('[redacted]');
  for (const [, re] of SHAPES) s = s.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`), '[redacted]');
  return s;
}

export function reader({ fetch: f = fetch, token, repo = REPO }) {
  const headers = (raw) => ({ accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' });
  // { kind: ok | missing | unreadable, status, json?, bytes? }; anything but a clean 200 or 404 is unreadable.
  async function read(path, raw = false) {
    try {
      const r = await f(`https://api.github.com/repos/${repo}${path ? `/${path}` : ''}`, { headers: headers(raw) });
      if (r.status === 404) return { kind: 'missing', status: 404 };
      if (r.status !== 200) return { kind: 'unreadable', status: r.status };
      return raw ? { kind: 'ok', bytes: Buffer.from(await r.arrayBuffer()) } : { kind: 'ok', json: await r.json() };
    } catch { return { kind: 'unreadable', status: 0 }; }
  }
  const unread = (name, r) => res(name, 'not-run', `GitHub did not answer (${r.status || 'no response'}): not read, not proven`);

  return {
    async rulesets() {
      const list = await read('rulesets');
      if (list.kind !== 'ok' || !Array.isArray(list.json)) return Object.keys(RULESETS).map((n) => unread(`ruleset ${n}`, list));
      return Promise.all(Object.entries(RULESETS).map(async ([name, want]) => {
        const row = list.json.filter((r) => r.name === name);
        if (row.length !== 1) return res(`ruleset ${name}`, 'fail', `${row.length} rulesets with this name (expected 1)`);
        const got = await read(`rulesets/${row[0].id}`);
        if (got.kind !== 'ok') return unread(`ruleset ${name}`, got);
        const exp = { target: want.target, enforcement: 'active', include: want.include, exclude: [], rules: want.rules, pr: name === 'main' ? PR : pr0, bypass: want.bypass };
        const have = shape(got.json);
        if (!have) return res(`ruleset ${name}`, 'not-run', 'the answer had no rules or bypass list: not proven');
        const diff = Object.keys(exp).filter((k) => !same(exp[k], have[k]));
        return diff.length ? res(`ruleset ${name}`, 'fail', `differs in: ${diff.join(', ')}`) : res(`ruleset ${name}`, 'pass', 'active, rules and bypass list as planned');
      }));
    },
    // The rulesets target the default branch, so the default branch must be main (and the repo public for rulesets to hold).
    async repository() {
      const r = await read('');
      if (r.kind !== 'ok') return r.kind === 'unreadable' ? unread('repository', r) : res('repository', 'fail', 'repository not found');
      if (typeof r.json?.default_branch !== 'string' || typeof r.json?.visibility !== 'string') return res('repository', 'not-run', 'the answer had no default branch or visibility: not proven');
      const ok = r.json?.default_branch === 'main' && r.json?.visibility === 'public';
      return res('repository', ok ? 'pass' : 'fail', ok ? 'public, default branch main' : 'default branch is not main, or not public');
    },
    async codeowners() {
      const r = await read('contents/.github/CODEOWNERS?ref=main', true);
      if (r.kind === 'unreadable') return unread('CODEOWNERS', r);
      const ok = r.kind === 'ok' && r.bytes.toString().trim() === '* @benculbert';
      return res('CODEOWNERS', ok ? 'pass' : 'fail', ok ? 'reads "* @benculbert"' : 'does not read "* @benculbert"');
    },
    async environment() {
      const [e, p] = [await read('environments/share-production'), await read('environments/share-production/deployment-branch-policies')];
      if (e.kind === 'unreadable' || p.kind === 'unreadable') return unread('environment share-production', e.kind === 'unreadable' ? e : p);
      if (e.kind !== 'ok' || p.kind !== 'ok') return res('environment share-production', 'fail', 'environment or its branch policy is missing');
      const rev = e.json.protection_rules?.find((x) => x.type === 'required_reviewers')?.reviewers?.map((x) => `${x.type}/${x.reviewer?.login}`);
      const bad = [];
      if (!same(rev, ['User/benculbert'])) bad.push('reviewers');
      if (e.json.can_admins_bypass !== false) bad.push('admin bypass');
      if (e.json.deployment_branch_policy?.custom_branch_policies !== true || !same((p.json.branch_policies || []).map((x) => `${x.type}/${x.name}`), ['branch/main'])) bad.push('branch policy');
      return bad.length ? res('environment share-production', 'fail', `differs in: ${bad.join(', ')}`) : res('environment share-production', 'pass', 'reviewer, no admin bypass, branch main only');
    },
    async workflow() {
      const [live, staged] = [await read('contents/.github/workflows/deploy.yml?ref=main', true), await read('contents/deploy/workflow/deploy.yml?ref=main', true)];
      if (live.kind === 'unreadable' || staged.kind === 'unreadable') return unread('live workflow', live.kind === 'unreadable' ? live : staged);
      const ok = live.kind === 'ok' && staged.kind === 'ok' && live.bytes.equals(staged.bytes);
      return res('live workflow', ok ? 'pass' : 'fail', ok ? 'byte-identical to deploy/workflow/deploy.yml on main (equality of the two files, not a pinned review)' : 'differs from, or missing next to, deploy/workflow/deploy.yml');
    },
    // empty | non-empty | unreadable: a refused read (the agents' token gets 403) is never "empty" (plan 2.5.9).
    async deployKeys() {
      const r = await read('keys');
      if (r.kind !== 'ok' || !Array.isArray(r.json)) return res('deploy keys', 'not-run', `unreadable (${r.status}); Ben's look is the evidence`);
      return res('deploy keys', r.json.length ? 'fail' : 'pass', r.json.length ? 'non-empty' : 'empty');
    },
  };
}

// Runs every check; `scan` is injected (real: scripts/check-share.mjs) and returns { state, detail }.
export async function checkAll({ fetch: f, token, scan, repo }) {
  const g = reader({ fetch: f, token, repo });
  let hist;
  try { hist = { name: 'history scan of main', ...(await scan()) }; } catch { hist = res('history scan of main', 'not-run', 'the scan could not run'); }
  const safe = async (name, fn) => { try { const v = await fn(); return Array.isArray(v) ? v : [v]; } catch { return [res(name, 'not-run', 'the answer could not be interpreted: not proven')]; } };
  const rows = [...await safe('rulesets', g.rulesets), ...await safe('repository', g.repository), ...await safe('CODEOWNERS', g.codeowners), ...await safe('environment share-production', g.environment),
    hist, ...await safe('live workflow', g.workflow), ...await safe('deploy keys', g.deployKeys)];
  const verdict = rows.some((r) => r.state === 'fail') ? 'FAIL' : rows.some((r) => r.state !== 'pass') ? 'UNPROVEN' : 'PASS';
  const text = [...rows.map((r) => `${r.state.toUpperCase().padEnd(7)} ${r.name}: ${r.detail}`), `share-links check: ${verdict}`].join('\n');
  return { verdict, rows, text: redact(text, token), exit: { PASS: 0, FAIL: 1, UNPROVEN: 2 }[verdict] };
}
