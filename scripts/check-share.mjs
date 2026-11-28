// Card C3a-1: the share-links checker, GitHub half. Read-only; no timer. Token from env GH_TOKEN (read per call by
// the caller, e.g. `GH_TOKEN=$(...) node scripts/check-share.mjs`), never printed. Exit 0 PASS, 1 FAIL, 2 UNPROVEN.
//   node scripts/check-share.mjs [--deny FILE] [--patterns FILE]
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAll, REPO } from './check/github.mjs';
import { runStage } from './check/m7.mjs';

// Anonymous fetch of main into a scratch bare repo, then the repo's own history scan on it.
export function realScan(extra = []) {
  const d = mkdtempSync(join(tmpdir(), 'share-check-'));
  const git = (...a) => spawnSync('git', ['-c', 'credential.helper=', '-C', d, ...a], { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  git('init', '-q', '--bare');
  if (git('fetch', '-q', '--no-tags', `https://github.com/${REPO}.git`, 'main:refs/heads/main').status !== 0) return { state: 'not-run', detail: 'could not fetch main' };
  const r = spawnSync('node', [fileURLToPath(new URL('./history-scan.mjs', import.meta.url)), '--repo', d, ...extra, 'refs/heads/main'], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop();
  return r.status === 0 ? { state: 'pass', detail: last } : r.status === 1 ? { state: 'fail', detail: last } : { state: 'not-run', detail: 'the scan did not run' };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), extra = args.filter((a) => a.startsWith('--') || args[args.indexOf(a) - 1]?.startsWith('--'));
  const token = process.env.GH_TOKEN;
  if (!token) { console.error('share-links check: GH_TOKEN is not set'); process.exit(2); }
  const out = await checkAll({ token, scan: async () => realScan(extra) });
  console.log(out.text);
  console.log((await runStage({ token })).text);
  process.exit(out.exit);
}
