// Cards C3a-1 and C3a-2: the share-links checker, GitHub and Cloudflare halves. Read-only; no timer; files nothing.
// Inputs from the environment, read per call by the caller and never printed: GH_TOKEN, and for the Cloudflare half
// CF_DISCOVERY_TOKEN, CF_ACCOUNT_ID, GATE_WORKER_NAME, DASHBOARD_WORKER_NAME, SHARE_PHASE (inert | live).
// Exit 0 PASS, 1 FAIL (an URGENT line names the rows the daily timer must file), 2 UNPROVEN.
//   node scripts/check-share.mjs [--deny FILE] [--patterns FILE]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAll, redact, REPO } from './check/github.mjs';
import { checkCloudflare, loadWords, parseShow, render } from './check/cloudflare.mjs';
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

// The tunnel inventory from the effective configuration: every systemd service of the system manager and this user's
// manager that names cloudflared (merged unit and drop-ins, from `systemctl show`), and every running cloudflared
// process. A process's environment is never read, so a running process counts as resolved only when it is the MainPID
// of an inspected service (pid-unique across managers), its own argument vector equals that unit's ExecStart, and no
// unit file or drop-in changed since it started (so the unit's environment is the one it started with). Any other
// process, a failed listing, an unreadable entry, a manager config that sets a TUNNEL_ variable, or another user's
// manager leaves the inventory unproven. deps are injectable for tests.
const MANAGER_CONF = ['/etc/systemd/system.conf', '/etc/systemd/user.conf', '/etc/systemd/system.conf.d', '/etc/systemd/user.conf.d',
  '/usr/lib/systemd/system.conf.d', '/usr/lib/systemd/user.conf.d', `${homedir()}/.config/systemd/user.conf`, `${homedir()}/.config/systemd/user.conf.d`];
export function collectLaunchers({ read = (p) => readFileSync(p, 'utf8'), list = readdirSync, mtime = (p) => statSync(p).mtimeMs / 1000,
  self = process.getuid(), user = userInfo().username, sc = (scope, ...a) => spawnSync('systemctl', [...scope, ...a], { encoding: 'utf8' }) } = {}) {
  const launchers = [], mains = new Map(), gone = (e) => e?.code === 'ENOENT' || e?.code === 'ESRCH' || e?.code === 'ENOTDIR';
  const unresolved = { exe: 'unresolved', argv: [], env: [], cwd: null, texts: [] };
  let others = null;
  const miss = (why) => { others ??= why; };
  try { if (list('/var/lib/systemd/linger').some((u) => u !== user)) miss("another user's service manager is not inspected"); } catch (e) { if (!gone(e)) miss('the linger list could not be read'); }
  for (const p of MANAGER_CONF) {
    let texts = [];
    try { texts = p.endsWith('.d') ? list(p).map((f) => read(`${p}/${f}`)) : [read(p)]; } catch (e) { if (!gone(e)) miss('a service manager config could not be read'); }
    if (texts.some((t) => /TUNNEL_/.test(t))) miss('a service manager config sets a TUNNEL_ variable');
  }
  for (const scope of [[], ['--user']]) {
    const ls = ['list-unit-files', 'list-units'].map((c) => sc(scope, c, '--all', '--type=service', '--no-legend', '--plain'));
    if (ls.some((r) => r.status !== 0)) { miss('a service manager could not be read'); continue; }
    const names = [...new Set(ls.flatMap((r) => r.stdout.split('\n').map((l) => l.split(/\s+/)[0]).filter((n) => n.endsWith('.service') && !n.includes('@.'))))];
    const show = names.length ? sc(scope, '--timestamp=unix', 'show', '-p', 'Id,MainPID,ExecMainStartTimestamp,ExecStart,Environment,EnvironmentFiles,PassEnvironment,WorkingDirectory,Description,FragmentPath,DropInPaths', ...names) : { status: 0, stdout: '' };
    if (show.status !== 0) { miss('a service manager could not be read'); continue; }
    for (const u of parseShow(show.stdout)) {
      const files = [u.FragmentPath, ...(u.DropInPaths || '').split(/\s+/)].filter(Boolean);
      let texts;
      try { texts = files.map(read); } catch { texts = null; }
      if (![u.Description, ...(texts || ['cloudflared']), ...u.exec.map((e) => e.exe)].some((x) => /cloudflared/.test(x || ''))) continue;
      const cwd = /^\//.test(u.WorkingDirectory || '') ? u.WorkingDirectory : null, base = { env: u.env, envFiles: u.envFiles, cwd, texts: texts || [] };
      if (/^[1-9]\d*$/.test(u.MainPID || '')) mains.set(u.MainPID, { base, files, start: Number(/^@(\d+)$/.exec(u.ExecMainStartTimestamp || '')?.[1]), argvs: u.exec.map((e) => e.argv.join('\0')) });
      if (!texts || !u.exec.length) launchers.push(unresolved);
      for (const e of u.exec) launchers.push({ exe: e.exe, argv: e.argv.slice(1), ...base });
    }
  }
  let pids = [];
  try { pids = list('/proc').filter((d) => /^\d+$/.test(d)); } catch { miss('the process list could not be read'); }
  for (const pid of pids) {
    let argv, uid;
    try { argv = read(`/proc/${pid}/cmdline`).split('\0').filter(Boolean); uid = Number(/^Uid:\s+(\d+)/m.exec(read(`/proc/${pid}/status`))[1]); } catch (e) { if (!gone(e)) miss('a process could not be read'); continue; }
    if (basename(argv[0] || '') === 'systemd' && argv.includes('--user') && uid !== self) miss("another user's service manager is not inspected");
    if (basename(argv[0] || '') !== 'cloudflared') continue;
    const u = mains.get(pid);
    let same = false;
    try { same = !!u && u.argvs.includes(argv.join('\0')) && u.start > 0 && u.files.every((f) => mtime(f) < u.start); } catch { same = false; }
    launchers.push(same ? { exe: argv[0], argv: argv.slice(1), ...u.base } : unresolved);
  }
  return { launchers, others, read };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), extra = args.filter((a) => a.startsWith('--') || args[args.indexOf(a) - 1]?.startsWith('--'));
  const token = process.env.GH_TOKEN;
  if (!token) { console.error('share-links check: GH_TOKEN is not set'); process.exit(2); }
  const out = await checkAll({ token, scan: async () => realScan(extra) });
  const cf = await checkCloudflare({ env: process.env, words: loadWords(), tunnel: collectLaunchers });
  const all = render([...out.rows, ...cf.rows], [token, ...cf.secrets], redact);
  console.log(all.text);
  console.log((await runStage({ token })).text);
  process.exit(all.exit);
}
