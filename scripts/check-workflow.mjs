// Card C2: checks the deploy workflow's security shape exactly (REFINE-C2.md item 2). The workflow is written in the
// JSON subset of YAML, so it is parsed exactly with JSON.parse; the file must equal its canonical re-serialization
// (refuses duplicate keys and any non-JSON YAML), and keys are checked against allowlists at every level. Returns
// the list of problems ([] = pass). This checks the file only; the GitHub settings are separate controls.
import { SHAPES } from './render-wrangler.mjs';

export const PINNED = {
  'actions/checkout': '11bd71901bbe5b1630ceea73d27597364c9af683', // v4.2.2
  'actions/setup-node': '49933ea5288caeca8642d1e84afbd3f7d6820020', // v4.4.0
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sh = (...lines) => ['set -euo pipefail', ...lines].join('\n');
// The reviewed workflow, exactly. The committed file must equal it (build r1 #1): a change to either is a change to
// both, and both are code-owner reviewed. The checks below say what each part must keep meaning.
export const EXPECTED = {
  name: 'deploy',
  on: { push: { branches: ['main'] } },
  permissions: {},
  concurrency: { group: 'share-production', 'cancel-in-progress': false },
  jobs: { deploy: {
    'runs-on': 'ubuntu-24.04', environment: 'share-production', permissions: { contents: 'read' }, 'timeout-minutes': 15,
    steps: [
      { name: 'Check out exactly the pushed commit (actions/checkout v4.2.2)', uses: `actions/checkout@${'11bd71901bbe5b1630ceea73d27597364c9af683'}`,
        with: { ref: '${{ github.sha }}', 'persist-credentials': false, 'fetch-depth': 1 } },
      { name: 'Refuse anything but the pushed main commit', shell: 'bash',
        run: sh('test "$GITHUB_REF" = refs/heads/main', 'test "$(git rev-parse HEAD)" = "$GITHUB_SHA"') },
      { name: 'Node 22.23.4 (actions/setup-node v4.4.0)', uses: `actions/setup-node@${'49933ea5288caeca8642d1e84afbd3f7d6820020'}`,
        with: { 'node-version': '22.23.4' } },
      { name: 'Install the locked dependencies without install scripts', shell: 'bash', run: 'npm ci --ignore-scripts --no-audit --no-fund' },
      { name: 'Render the Wrangler configs (ids from environment variables, never committed)', shell: 'bash',
        env: Object.fromEntries(Object.keys(SHAPES).map((v) => [v, `\${{ vars.${v} }}`])), run: 'node scripts/render-wrangler.mjs' },
      { name: 'Refuse a commit that is no longer the tip of main', shell: 'bash',
        run: sh('tip="$(git ls-remote "https://github.com/${GITHUB_REPOSITORY}.git" refs/heads/main | cut -f1)"', 'test "$tip" = "$GITHUB_SHA"') },
      { name: 'Deploy both Workers (the only step that holds the token)', shell: 'bash',
        env: { CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', WRANGLER_LOG: 'warn', WRANGLER_SEND_METRICS: 'false' },
        run: sh('test -n "$CLOUDFLARE_API_TOKEN" || { echo "deploy token not set"; exit 1; }', 'for w in gate dashboard; do',
          '  npx --no-install wrangler deploy --config "deploy/out/$w.json" --tag "$GITHUB_SHA" --message "commit $GITHUB_SHA"', 'done') },
    ],
  } },
};
const keysOnly = (o, allowed) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => allowed.includes(k));
const STEP_KEYS = ['name', 'uses', 'with', 'run', 'env', 'shell'];

export function checkWorkflow(text, files = ['deploy.yml']) {
  const p = [];
  if (!same(files, ['deploy.yml'])) p.push('.github/workflows must hold exactly deploy.yml');
  let wf;
  try { wf = JSON.parse(text); } catch { return [...p, 'not JSON-form YAML']; }
  if (text !== JSON.stringify(wf, null, 2) + '\n') p.push('not in canonical form (duplicate keys or hand formatting)');
  if (!same(Object.keys(wf), ['name', 'on', 'permissions', 'concurrency', 'jobs'])) p.push('top-level keys changed');
  if (!same(wf.on, { push: { branches: ['main'] } })) p.push('trigger must be push to main only');
  if (!same(wf.permissions, {})) p.push('top-level permissions must be {}');
  if (!same(wf.concurrency, { group: 'share-production', 'cancel-in-progress': false })) p.push('concurrency changed');
  if (!wf.jobs || !same(Object.keys(wf.jobs), ['deploy'])) return [...p, 'jobs must be exactly one job, deploy'];
  const job = wf.jobs.deploy;
  if (!same(Object.keys(job), ['runs-on', 'environment', 'permissions', 'timeout-minutes', 'steps'])) p.push('job keys changed');
  if (job['runs-on'] !== 'ubuntu-24.04') p.push('runner must be GitHub-hosted ubuntu-24.04');
  if (job.environment !== 'share-production') p.push('job must use environment share-production');
  if (!same(job.permissions, { contents: 'read' })) p.push('job permissions must be contents: read only');
  const steps = Array.isArray(job.steps) ? job.steps : [];
  if (steps.length !== 7) p.push('expected exactly 7 steps');
  steps.forEach((s, i) => {
    if (!keysOnly(s, STEP_KEYS)) p.push(`step ${i + 1} has keys outside ${STEP_KEYS.join(', ')}`);
    if (s.uses !== undefined) {
      const m = /^([\w.-]+\/[\w.-]+)@([0-9a-f]{40})$/.exec(s.uses);
      if (!m || PINNED[m[1]] !== m[2]) p.push(`step ${i + 1} uses an action not pinned to the reviewed SHA`);
    }
    if (s.with && JSON.stringify(s.with).includes('cache')) p.push(`step ${i + 1} uses a cache`);
  });
  const [checkout, verify, node, install, renderStep, tip, deploy] = steps;
  if (!checkout || checkout.uses?.split('@')[0] !== 'actions/checkout'
    || !same(checkout.with, { ref: '${{ github.sha }}', 'persist-credentials': false, 'fetch-depth': 1 }))
    p.push('step 1 must check out exactly github.sha without persisted credentials');
  if (!verify?.run?.includes('test "$GITHUB_REF" = refs/heads/main') || !verify.run.includes('"$(git rev-parse HEAD)" = "$GITHUB_SHA"'))
    p.push('step 2 must refuse anything but the pushed main commit');
  if (node?.uses?.split('@')[0] !== 'actions/setup-node' || !same(node.with, { 'node-version': '22.23.4' })) p.push('step 3 must be setup-node 22.23.4 only');
  if (install?.run !== 'npm ci --ignore-scripts --no-audit --no-fund') p.push('step 4 must be npm ci --ignore-scripts');
  const want = Object.fromEntries(Object.keys(SHAPES).map((v) => [v, `\${{ vars.${v} }}`]));
  if (!same(renderStep?.env, want) || renderStep?.run !== 'node scripts/render-wrangler.mjs') p.push('step 5 must map every renderer input from vars and render');
  if (!tip?.run?.includes('git ls-remote') || !tip.run.includes('test "$tip" = "$GITHUB_SHA"')) p.push('step 6 must be the tip-of-main check');
  if (!same(Object.keys(deploy?.env || {}), ['CLOUDFLARE_API_TOKEN', 'WRANGLER_LOG', 'WRANGLER_SEND_METRICS'])
    || deploy.env.CLOUDFLARE_API_TOKEN !== '${{ secrets.CLOUDFLARE_API_TOKEN }}' || !deploy.run?.includes('test -n "$CLOUDFLARE_API_TOKEN"'))
    p.push('step 7 must hold the token and refuse when it is empty');
  if ((text.match(/secrets\./g) || []).length !== 1) p.push('the secret must be named exactly once (step 7)');
  if (/github\.token|GITHUB_TOKEN|\bsecrets\[/.test(text)) p.push('no use of the workflow token or indexed secrets');
  if ((text.match(/vars\./g) || []).length !== Object.keys(SHAPES).length) p.push('vars may be read only by step 5');
  if (!same(wf, EXPECTED)) p.push('the workflow differs from the reviewed one (EXPECTED in scripts/check-workflow.mjs)');
  return p;
}
