// Card C2 (DESIGN-deploy-boundary.md 4.4 and 4.10): the independent verifier's record for one merge, read with no
// credentials. Run by an agent session other than the builder after Ben merges, before Ben approves the run (and,
// in C2, before the key exists). Prints the full ids, whether the merge tree is the approved head's tree, the stored
// workflow's blob id and sha256 at the merge commit and whether it equals the reviewed copy there, and writes the
// fetched workflow bytes for the verifier's own Codex review. Exit 0 only when every check holds.
//
//   node scripts/verify-merge.mjs <repo url> <merge sha> <approved head sha> --out <dir> [--runs <owner/repo>]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SHA = /^[0-9a-f]{40}$/;
const LIVE = '.github/workflows/deploy.yml';
const STAGING = 'deploy/workflow/deploy.yml';

// git with every credential helper switched off, so the read is anonymous (the c-box's github.com helper is the
// agents' token; an empty value resets the helper list for that scope).
function git(dir, args, input) {
  const r = spawnSync('git', ['-c', 'credential.helper=', '-c', 'credential.https://github.com.helper=', ...args],
    { cwd: dir, encoding: input === 'buffer' ? 'buffer' : 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_TOKEN: '', GITHUB_TOKEN: '' } });
  if (r.status !== 0) throw new Error(`git ${args[0]} failed`);
  return input === 'buffer' ? r.stdout : r.stdout.trim();
}

export function verifyMerge({ url, merge, head, out }) {
  if (!SHA.test(merge) || !SHA.test(head)) throw new Error('merge and head must be full 40-character commit ids');
  const d = mkdtempSync(join(tmpdir(), 'share-verify-'));
  git(d, ['init', '-q', '--bare']);
  git(d, ['fetch', '-q', '--no-tags', '--depth', '2', url, merge, head]);
  const lines = [`merge commit ${merge}`, `approved head ${head}`];
  const checks = [];
  const parents = git(d, ['rev-parse', `${merge}^@`]).split('\n');
  lines.push(`merge parents ${parents.join(' ')}`);
  checks.push(['the approved head is the merge commit\'s second parent', parents.length === 2 && parents[1] === head]);
  const mt = git(d, ['rev-parse', `${merge}^{tree}`]), ht = git(d, ['rev-parse', `${head}^{tree}`]);
  lines.push(`merge tree ${mt}`, `head tree ${ht}`);
  checks.push(['the merge tree is the approved head\'s tree', mt === ht]);
  let live, staged;
  try { live = git(d, ['rev-parse', `${merge}:${LIVE}`]); } catch { live = 'missing'; }
  try { staged = git(d, ['rev-parse', `${merge}:${STAGING}`]); } catch { staged = 'missing'; }
  lines.push(`stored workflow blob ${live}`, `reviewed copy blob ${staged}`);
  checks.push(['the stored workflow equals the reviewed copy', live !== 'missing' && live === staged]);
  if (live !== 'missing') {
    const bytes = git(d, ['cat-file', 'blob', live], 'buffer');
    lines.push(`stored workflow sha256 ${createHash('sha256').update(bytes).digest('hex')}`);
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'deploy.yml'), bytes);
    lines.push(`fetched workflow written to ${join(out, 'deploy.yml')} (give exactly this file to the verifier's Codex review)`);
  }
  for (const [name, ok] of checks) lines.push(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  return { ok: checks.every(([, ok]) => ok), lines };
}

// The runs GitHub lists for the merge commit, read anonymously from the public API (orientation for Ben's link).
async function runsFor(repo, merge) {
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/runs?head_sha=${merge}`, { headers: { accept: 'application/vnd.github+json' } });
  if (!r.ok) return [`runs: could not read (HTTP ${r.status})`];
  const j = await r.json();
  return (j.workflow_runs || []).map((x) => `run ${x.html_url} status ${x.status} head ${x.head_sha}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [url, merge, head] = process.argv.slice(2, 5);
  const opt = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  try {
    const res = verifyMerge({ url, merge, head, out: opt('--out') || mkdtempSync(join(tmpdir(), 'share-verify-out-')) });
    if (opt('--runs')) res.lines.push(...(await runsFor(opt('--runs'), merge)));
    console.log(res.lines.join('\n'));
    console.log(res.ok ? 'verify-merge: PASS' : 'verify-merge: FAIL');
    process.exit(res.ok ? 0 : 1);
  } catch (e) { console.error(`verify-merge: ${e.message}`); process.exit(1); }
}
