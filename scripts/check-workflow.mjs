// Card C2 (DESIGN-deploy-boundary.md): checks the deploy workflow's security shape. Regression evidence for the
// c-box, never an authorization control: an agent can change this file and the workflow together. The controls that
// hold against an agent are in the workflow Ben commits himself (agents' token cannot write .github/workflows/) and
// in GitHub's settings.
//
// Two copies exist on purpose: deploy/workflow/deploy.yml is the reviewed copy agents propose (and the deploy job
// compares itself with at run time); .github/workflows/deploy.yml is the one GitHub runs, written only by Ben. The
// workflow is written in the JSON subset of YAML, so it is parsed exactly with JSON.parse; the file must equal its
// canonical re-serialization (refuses duplicate keys and any non-JSON YAML). Returns the list of problems ([] = pass).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const STAGING = 'deploy/workflow/deploy.yml';
export const LIVE = '.github/workflows/deploy.yml';
export const PINNED = {
  'actions/checkout': '11bd71901bbe5b1630ceea73d27597364c9af683', // v4.2.2
};
export const DEPLOY_SET = ['/package.json', '/package-lock.json', '/src/*.mjs', `/${LIVE}`, `/${STAGING}`];
export const VARS = ['CF_ACCOUNT_ID', 'GATE_WORKER_NAME', 'DASHBOARD_WORKER_NAME'];
// Identifiers reach the job only as environment SECRETS, which GitHub masks in the public run log (vars are printed in
// the step header). Only the gate's public name stays a var. C7a adds its D1 ids here, read the same way.
export const ID_SECRETS = ['CF_ACCOUNT_ID', 'DASHBOARD_WORKER_NAME'];
export const PUBLIC_VARS = ['GATE_WORKER_NAME'];
const NAMES = ['checkout', 'refuse', 'pins', 'node', 'install', 'approval', 'configs', 'tip', 'deploy'];
// The approval gate (RCA 9eb56fd4, plan v5.1 section 12): its anchor and owner lines, and the lines that make it refuse.
export const OWNER = 'owner=benculbert';
export const ANCHOR = /^anchor=[0-9a-f]{40}$/;
const GATE_LINES = [
  'set -euo pipefail', OWNER,
  // The lines that make the gate refuse, including the type and exact-format checks on every API answer it reads
  // (Codex on the live workflow e0452e3 and the full reviews r1-r3 of build/c3b1-workflow-2, 2026-11-29),
  // the refusal of a raw NUL byte before an answer reaches a shell variable (r3), and of repeated member names (r4).
  "  curl -fsS --max-time 20 -H \"Authorization: Bearer $GH_TOKEN\" -H \"Accept: application/vnd.github+json\" -o \"$f\" \"$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/$1\" || { rm -f \"$f\"; exit 1; }",
  "  [ \"$(tr -d '\\000' <\"$f\" | wc -c)\" = \"$(wc -c <\"$f\")\" ] || { rm -f \"$f\"; echo \"approval gate: a GitHub answer holds a NUL byte\" >&2; exit 1; }",
  "unique='import json, sys",
  "    if len({k for k, _ in p}) != len(p): sys.exit(1)",
  "def constant(c): sys.exit(1)",
  "json.dumps(json.loads(sys.stdin.buffer.read(), object_pairs_hook=pairs, parse_constant=constant), ensure_ascii=False).encode()'",
  "  python3 -I -S -c \"$unique\" <\"$f\" || { rm -f \"$f\"; echo \"approval gate: a GitHub answer is not one JSON value with unique member names\" >&2; exit 1; }",
  "test \"$(jq -r 'type == \"object\" and (.status | type) == \"string\" and (.total_commits | type) == \"number\" and (.commits | type) == \"array\" and all(.commits[]; type == \"object\" and (.sha | type) == \"string\" and (.sha | test(\"\\\\A[0-9a-f]{40}\\\\z\")) and (.parents | type) == \"array\" and all(.parents[]; type == \"object\" and (.sha | type) == \"string\" and (.sha | test(\"\\\\A[0-9a-f]{40}\\\\z\"))))' <<<\"$chain\")\" = true || fail \"the comparison since the anchor has an unexpected shape\"",
  "test \"$(jq -r '.status == \"ahead\"' <<<\"$chain\")\" = true || fail \"main is not a descendant of the anchor $anchor\"",
  "while [ \"$c\" != \"$anchor\" ]; do",
  "  test \"$(jq -r 'type == \"array\" and all(.[]; type == \"object\" and (.number | type) == \"number\" and .number >= 1 and .number == (.number | floor) and (has(\"merge_commit_sha\")) and (.merge_commit_sha == null or ((.merge_commit_sha | type) == \"string\" and (.merge_commit_sha | test(\"\\\\A[0-9a-f]{40}\\\\z\"))))) and length < 100' <<<\"$pulls\")\" = true || fail \"the pull requests of $c have an unexpected shape\"",
  "  test \"$(jq -r 'type == \"object\" and (.merged_by | type) == \"object\" and (.merged_by.login | type) == \"string\" and (.merged_by.login | test(\"\\\\A[A-Za-z0-9][A-Za-z0-9-]{0,38}(\\\\[bot\\\\])?\\\\z\")) and (.user | type) == \"object\" and (.user.login | type) == \"string\" and (.user.login | test(\"\\\\A[A-Za-z0-9][A-Za-z0-9-]{0,38}(\\\\[bot\\\\])?\\\\z\")) and (.head | type) == \"object\" and (.head.sha | type) == \"string\" and (.head.sha | test(\"\\\\A[0-9a-f]{40}\\\\z\")) and (.base | type) == \"object\"' <<<\"$pr\")\" = true || fail \"pull request $num has an unexpected shape\"",
  "  [ \"$merger\" = \"$owner\" ] || fail \"$c (pull request $num) was merged by $merger, not $owner\"",
  "  test \"$(jq -r --arg o \"$owner\" '.merged_by.login == $o' <<<\"$pr\")\" = true || fail \"$c (pull request $num) was merged by $merger, not $owner\"",
  "  test \"$(jq -r 'type == \"array\" and all(.[]; type == \"object\" and (.user | type) == \"object\" and (.user.login | type) == \"string\" and (.user.login | test(\"\\\\A[A-Za-z0-9][A-Za-z0-9-]{0,38}(\\\\[bot\\\\])?\\\\z\")) and (.state | type) == \"string\" and (.state | IN(\"APPROVED\", \"CHANGES_REQUESTED\", \"COMMENTED\", \"DISMISSED\", \"PENDING\")) and (.commit_id | type) == \"string\" and (.commit_id | test(\"\\\\A[0-9a-f]{40}\\\\z\")))' <<<\"$reviews\")\" = true || fail \"pull request $num has a review of unexpected shape\"",
  "    test \"$(jq -r 'type == \"object\" and (.files | type) == \"array\" and all(.files[]; type == \"object\" and (.filename | type) == \"string\" and (.status | type) == \"string\" and (.sha | type) == \"string\" and (.sha | test(\"\\\\A[0-9a-f]{40}\\\\z\")))' <<<\"$cmp\")\" = true || fail \"the files of pull request $num have an unexpected shape\"",
  "    test \"$(jq -r 'type == \"object\" and .type == \"file\" and (.sha | type) == \"string\" and (.sha | test(\"\\\\A[0-9a-f]{40}\\\\z\"))' <<<\"$copy\")\" = true || fail \"the reviewed copy at $c has an unexpected shape\"",
];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keysOnly = (o, allowed) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => allowed.includes(k));
const STEP_KEYS = ['name', 'uses', 'with', 'run', 'env', 'shell'];
export const TIP = 'tip="$(git ls-remote "https://github.com/${GITHUB_REPOSITORY}.git" refs/heads/main | cut -f1)"';
export const TIPTEST = 'test "$tip" = "$GITHUB_SHA" || { echo "this commit is no longer the tip of main"; exit 1; }';
const has = (s, ...parts) => typeof s?.run === 'string' && parts.every((x) => s.run.split('\n').includes(x));

// The steps by role, for tests that run their scripts.
export function stepsOf(text) {
  const st = JSON.parse(text).jobs.deploy.steps;
  return Object.fromEntries(NAMES.map((n, i) => [n, st[i]]));
}

export function checkWorkflow(text) {
  const p = [];
  let wf;
  try { wf = JSON.parse(text); } catch { return ['not JSON-form YAML']; }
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
  if (!same(job.permissions, { contents: 'read', 'pull-requests': 'read' })) p.push('job permissions must be contents: read and pull-requests: read only');
  const steps = Array.isArray(job.steps) ? job.steps : [];
  if (steps.length !== NAMES.length) p.push(`expected exactly ${NAMES.length} steps`);
  steps.forEach((s, i) => {
    if (!keysOnly(s, STEP_KEYS)) p.push(`step ${i + 1} has keys outside ${STEP_KEYS.join(', ')}`);
    if (s.uses !== undefined) {
      const m = /^([\w.-]+\/[\w.-]+)@([0-9a-f]{40})$/.exec(s.uses);
      if (!m || PINNED[m[1]] !== m[2]) p.push(`step ${i + 1} uses an action not pinned to the reviewed SHA`);
    }
    if (s.run !== undefined && s.shell !== 'bash') p.push(`step ${i + 1} must run in bash`);
    if (s.with && JSON.stringify(s.with).includes('cache')) p.push(`step ${i + 1} uses a cache`);
  });
  const [checkout, refuse, pins, node, install, approval, configs, tip, deploy] = steps;
  if (checkout?.uses?.split('@')[0] !== 'actions/checkout' || !same(checkout.with, { ref: '${{ github.sha }}',
    'persist-credentials': false, 'fetch-depth': 1, 'sparse-checkout': DEPLOY_SET.join('\n') + '\n', 'sparse-checkout-cone-mode': false }))
    p.push('step 1 must check out exactly github.sha, only the deploy file set, without persisted credentials');
  if (!has(refuse, 'set -euo pipefail', 'test "$GITHUB_REF" = refs/heads/main', 'test "$(git rev-parse HEAD)" = "$GITHUB_SHA"', TIP, TIPTEST)
    || !refuse.run.includes('-type l -print') || !refuse.run.includes('a file outside the deploy set')
    || !refuse.run.includes(`cmp -s ${LIVE} ${STAGING} ||`))
    p.push('step 2 must refuse another ref, a commit that is not the tip, links, files outside the deploy set and a differing workflow');
  if (!pins?.run?.includes('sha256sum --check --strict') || !/ package\.json /.test(pins.run) || !/ package-lock\.json /.test(pins.run))
    p.push('step 3 must pin package.json and package-lock.json by sha256');
  // Step 4 takes Node 22 (at least 22.5) from the runner's tool cache: no setup-node, no download (Codex review of the
  // live workflow, 2026-11-29: setup-node fetched node-versions and nodejs.org on a cache miss).
  const nr = node?.run || '';
  if (node?.uses !== undefined || !nr.includes('/opt/hostedtoolcache/node/22.') || !nr.includes('older than 22.5') || !nr.includes('GITHUB_PATH')
    || /\b(curl|wget|http|npx|npm)\b/.test(nr)) p.push("step 4 must take Node 22 (at least 22.5) from the runner's tool cache, with no download");
  if (install?.run !== 'npm ci --ignore-scripts --no-audit --no-fund') p.push('step 5 must be npm ci --ignore-scripts');
  const wantEnv = Object.fromEntries(VARS.map((v) => [v, ID_SECRETS.includes(v) ? `\${{ secrets.${v} }}` : `\${{ vars.${v} }}`]));
  if (!same(configs?.env, wantEnv) || !configs.run.includes('jq -n'))
    p.push('step 7 must map exactly the three inert inputs (identifiers from masked secrets, the gate name from vars) and write the configs with jq');
  if (!same(approval?.env, { GH_TOKEN: '${{ github.token }}' }) || !has(approval, ...GATE_LINES)
    || approval.run.split('\n').filter((l) => ANCHOR.test(l)).length !== 1 || /\|\|\s*true|continue|set \+e/.test(approval.run.replace('read -r base head extra <<<"$parents" || true', '')))
    p.push('step 6 must be the approval gate (before the configs, so it runs without variables): one anchor, owner benculbert, the workflow token only, nothing made harmless');
  if (!has(tip, 'set -euo pipefail', TIP, TIPTEST))
    p.push('step 8 must be the tip-of-main check');
  if (!same(Object.keys(deploy?.env || {}), ['CLOUDFLARE_API_TOKEN', 'WRANGLER_LOG', 'WRANGLER_SEND_METRICS'])
    || deploy.env.CLOUDFLARE_API_TOKEN !== '${{ secrets.CLOUDFLARE_API_TOKEN }}'
    || !has(deploy, 'test -n "$CLOUDFLARE_API_TOKEN" || { echo "deploy token not set"; exit 1; }', 'for w in gate dashboard; do',
      '  npx --no-install wrangler deploy --config "deploy/out/$w.json" --tag "$GITHUB_SHA" --message "commit $GITHUB_SHA"', 'done'))
    p.push('step 9 must hold the token, refuse when it is empty, and deploy both Workers tagged with the SHA');
  if ((text.match(/secrets\.CLOUDFLARE_API_TOKEN/g) || []).length !== 1) p.push('the deploy key must be named exactly once (step 9)');
  if ((text.match(/secrets\./g) || []).length !== 1 + ID_SECRETS.length) p.push('secrets may be read only as the deploy key (step 9) and the identifiers (step 7)');
  if ((text.match(/github\.token/g) || []).length !== 1 || /GITHUB_TOKEN|\bsecrets\[/.test(text)) p.push('the workflow token may be named once (step 6 env); no indexed secrets');
  if ((text.match(/vars\./g) || []).length !== PUBLIC_VARS.length) p.push('vars may be read only by step 7, and only the gate name');
  const runs = steps.map((s) => s.run || '').join('\n');
  if (/(^|[\s;&|(])(node|sh|bash|source|\.)\s+(\.\/)?(scripts|src|test|deploy)\//m.test(runs) || /\bnpm (run|test|exec|start)\b/.test(runs))
    p.push('the job must run no repository code');
  return p;
}

// The pins in step 3 must be the sha256 of the committed package.json and lockfile.
export function checkPins(text, files) {
  const run = stepsOf(text).pins?.run || '';
  const p = [];
  for (const f of ['package.json', 'package-lock.json']) {
    const want = createHash('sha256').update(files[f]).digest('hex');
    if (!new RegExp(`\\b${want} ${f.replace('.', '\\.')}\\b`).test(run)) p.push(`step 3 does not pin the committed ${f}`);
  }
  return p;
}

// The reviewed copy must exist and be the only workflow; the live copy, when present, must be byte-identical.
export function checkCopies({ staging, live, workflowFiles }) {
  const p = [];
  if (staging === undefined) p.push(`${STAGING} is missing`);
  if (!same(workflowFiles, []) && !same(workflowFiles, ['deploy.yml'])) p.push('.github/workflows may hold only deploy.yml');
  if (live !== undefined && staging !== undefined && !live.equals(staging)) p.push(`${LIVE} differs from ${STAGING}`);
  return p;
}

// pendingLive: a pull request that changes the reviewed copy carries no live copy change (agents cannot write
// .github/workflows/); Ben's own workflow-only pull request follows its merge (plan v5.1 section 12). Until then the
// copies differ and the deploy job refuses at its byte comparison; this option reports that as pending, not a pass.
export function checkRepo(root, { pendingLive = false } = {}) {
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f)) : undefined);
  const staging = read(STAGING);
  const wfDir = join(root, '.github/workflows');
  const workflowFiles = existsSync(wfDir) ? readdirSync(wfDir).sort() : [];
  const p = checkCopies({ staging, live: read(LIVE), workflowFiles }).filter((x) => !(pendingLive && x === `${LIVE} differs from ${STAGING}`));
  if (staging === undefined) return p;
  const text = staging.toString('utf8');
  const shape = checkWorkflow(text);
  return [...p, ...shape, ...(shape.includes('not JSON-form YAML') ? [] : checkPins(text, { 'package.json': read('package.json'), 'package-lock.json': read('package-lock.json') }))];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pendingLive = process.argv.includes('--pending-live');
  const p = checkRepo(join(dirname(fileURLToPath(import.meta.url)), '..'), { pendingLive });
  if (pendingLive) console.log(`PENDING: ${LIVE} must become byte-identical to ${STAGING} through Ben's workflow-only pull request`);
  for (const x of p) console.error(x);
  console.log(p.length ? `workflow check: FAIL (${p.length})` : 'workflow check: PASS');
  process.exit(p.length ? 1 : 0);
}
