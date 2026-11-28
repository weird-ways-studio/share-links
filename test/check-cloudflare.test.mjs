// Card C3a-2: the Cloudflare half refuses every drift, never passes an absent, null, empty, refused or misshapen answer,
// and never prints a planted key, id, name or hostname. Fixtures were written before the code (retro 3ee5c02c L1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkCloudflare, classify, compareDigests, errorScan, loadWords, MAX_PROBES, parseShow, render, tunnelCheck } from '../scripts/check/cloudflare.mjs';
import { redact } from '../scripts/check/github.mjs';
import { collectLaunchers } from '../scripts/check-share.mjs';
import { DENY_TEXT } from '../src/gate-auth.mjs';

const KEY = ['cfk', 'FAKE'.repeat(8)].join('_'), ACCOUNT = 'ab'.repeat(16), SUB = 'plantedsub';
const NAMES = { gate: 'planted-gate', dashboard: 'planted-dash' };
const CUSTOM = ['planted', 'example', 'test'].join('.'), TEAM = 'plantedteam', VID = 'cafe1234-5678';
const ACCESS = `https://${TEAM}.cloudflareaccess.com/cdn-cgi/access/login/x?redirect_url=%2F`;
const HOSTILE = Buffer.from('<!doctype html><script src="hostile.js"></script>');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const RECORD = { app: 'hello', version: '1', files: { 'index.html': { sha256: sha(HOSTILE), size: HOSTILE.length } } };
const ENV = { CF_DISCOVERY_TOKEN: KEY, CF_ACCOUNT_ID: ACCOUNT, GATE_WORKER_NAME: NAMES.gate, DASHBOARD_WORKER_NAME: NAMES.dashboard };
const B = (n, t) => ({ name: n, type: t });
const script = (bindings) => ({ sub: { enabled: true, previews_enabled: false }, versions: [{ id: VID }],
  settings: { bindings, observability: { enabled: false }, logpush: false } });
const state = (phase) => ({ phase, scripts: [{ id: NAMES.gate }, { id: NAMES.dashboard }], sub: { subdomain: SUB }, domains: [], zones: [],
  [NAMES.gate]: script(phase === 'live' ? [B('registry', 'd1'), B('stats', 'd1'), B('releases', 'kv_namespace')] : []),
  [NAMES.dashboard]: script(phase === 'live' ? [B('registry', 'd1'), B('labels', 'd1'), B('stats', 'd1')] : []) });
const gateAnswer = (phase) => (phase === 'inert' ? [404, 'Not found.\n'] : [403, DENY_TEXT]);

// The fake Cloudflare: lists paginate at the requested page; `raw[key]` replaces a whole answer; `hosts` answers probes.
function fake(s, { raw = {}, hosts = {}, seen = [] } = {}) {
  return async (url, opts = {}) => {
    const u = new URL(url);
    if (u.hostname !== 'api.cloudflare.com') {
      seen.push(u.hostname);
      const h = hosts[u.hostname.includes(NAMES.dashboard) ? 'dash' : 'gate'];
      const [status, b, location] = h ? h(u.pathname) : u.hostname.includes(NAMES.dashboard) ? [302, '', ACCESS] : gateAnswer(s.phase), body = typeof b === 'function' ? b() : b;
      return new Response(status === 302 && !body ? null : body, { status, headers: location ? { location } : {} });
    }
    assert.equal(opts.headers.authorization, `Bearer ${KEY}`);
    const p = u.pathname.replace(`/client/v4/accounts/${ACCOUNT}/`, ''), m = /^workers\/scripts\/([^/]+)\/(\w+)$/.exec(p);
    if (m) m[2] = m[2] === 'subdomain' ? 'sub' : m[2];
    const key = p === 'workers/scripts' ? 'scripts' : p === 'workers/subdomain' ? 'sub' : p === 'workers/domains' ? 'domains' : p.endsWith('/zones') ? 'zones' : `${m[1]}.${m[2]}`;
    const page = Number(u.searchParams.get('page')), per = Number(u.searchParams.get('per_page'));
    if (raw[key]) return raw[key]({ page, per });
    const v = m ? s[m[1]]?.[m[2]] : s[key];
    if (!Array.isArray(v)) return Response.json({ success: true, result: v });
    return Response.json({ success: true, result: v.slice((page - 1) * per, page * per),
      result_info: { page, per_page: per, total_count: v.length, total_pages: Math.max(1, Math.ceil(v.length / per)) } });
  };
}
const WORDS = loadWords();
const TUNNEL = { launchers: [{ exe: '/usr/bin/cloudflared', argv: ['tunnel', '--config', '/x/config.yml', 'run'], env: [], cwd: '/', texts: ['[Unit]'] }],
  others: null, read: () => 'ingress:\n  - hostname: other.example\n' };
async function run(s, opts = {}, extra = {}) {
  const o = await checkCloudflare({ fetch: fake(s, opts), env: { ...ENV, SHARE_PHASE: s.phase }, words: WORDS, tunnel: () => TUNNEL, ...extra });
  return { ...o, r: render(o.rows, o.secrets, redact), st: (n) => o.rows.find((x) => x.name === n)?.state };
}

for (const phase of ['inert', 'live']) {
  test(`the true ${phase} state passes every row except the two not yet provable; verdict UNPROVEN, never PASS`, async () => {
    const o = await run(state(phase));
    const open = o.rows.filter((r) => r.state !== 'pass').map((r) => r.name);
    assert.deepEqual(open, ['preview aliases', 'probes, real asset paths', 'release digests (plan 2.3.5)']);
    assert.equal(o.r.verdict, 'UNPROVEN'); assert.equal(o.r.exit, 2); assert.deepEqual(o.r.urgent, []);
  });
}

const drift = {
  'an unexpected Worker on page two': ['Cloudflare Workers', (s) => { for (let i = 0; i < 50; i++) s.scripts.push({ id: `x${i}` }); }],
  'the dashboard Worker missing': ['Cloudflare Workers', (s) => { s.scripts.pop(); }],
  'gate preview URLs on': ['gate previews', (s) => { s[NAMES.gate].sub.previews_enabled = true; }],
  'an extra gate binding': ['gate bindings', (s) => { s[NAMES.gate].settings.bindings.push(B('labels', 'd1')); }],
  'a gate binding missing': ['gate bindings', (s) => { s[NAMES.gate].settings.bindings.pop(); }],
  'a gate binding retyped': ['gate bindings', (s) => { s[NAMES.gate].settings.bindings[2].type = 'd1'; }],
  'dashboard labels binding missing': ['dashboard bindings', (s) => { s[NAMES.dashboard].settings.bindings.splice(1, 1); }],
  'observability on': ['gate observability and logpush (part of M10)', (s) => { s[NAMES.gate].settings.observability.enabled = true; }],
  'logpush on': ['dashboard observability and logpush (part of M10)', (s) => { s[NAMES.dashboard].settings.logpush = true; }],
  'a custom domain': ['custom domains', (s) => { s.domains.push({ id: 'd1', hostname: CUSTOM }); }],
  'a zone': ['zones and routes', (s) => { s.zones.push({ id: 'z1', name: CUSTOM }); }],
};
for (const [label, [name, mut]] of Object.entries(drift)) {
  test(`drift is refused: ${label}`, async () => {
    const s = state('live'); mut(s);
    const o = await run(s);
    assert.equal(o.st(name), 'fail'); assert.equal(o.r.exit, 1);
    if (!name.includes('observability')) assert.ok(o.r.urgent.includes(name) && o.r.text.includes('URGENT:'));
  });
}

const J = (body, status = 200) => () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const answers = { '403': J({}, 403), '500': J({}, 500), 'thrown fetch': () => { throw new Error(`boom ${KEY} ${CUSTOM}`); },
  'not JSON': J('<html>'), 'success false': J({ success: false, result: [] }), 'result absent': J({ success: true }),
  'result null': J({ success: true, result: null }), 'result {}': J({ success: true, result: {} }),
  'list without result_info': J({ success: true, result: [] }) };
const ROW = { scripts: 'Cloudflare Workers', sub: 'workers.dev subdomain', [`${NAMES.gate}.sub`]: 'gate previews', [`${NAMES.gate}.settings`]: 'gate bindings',
  [`${NAMES.dashboard}.versions`]: 'dashboard versions', domains: 'custom domains', zones: 'zones and routes' };
for (const [key, name] of Object.entries(ROW)) {
  test(`absent, null, empty, refused and misshapen answers never pass: ${name}`, async () => {
    for (const [label, ans] of Object.entries(answers)) {
      const o = await run(state('live'), { raw: { [key]: ans } });
      assert.ok(['unreadable', 'not-run'].includes(o.st(name)), `${name} / ${label}: ${o.st(name)}`);
      assert.notEqual(o.r.verdict, 'PASS');
    }
  });
}

test('misshapen fields are unreadable, row by row', async () => {
  const cases = [['gate previews', (s) => { s[NAMES.gate].sub = {}; }], ['gate previews', (s) => { s[NAMES.gate].sub.previews_enabled = 'false'; }],
    ['gate bindings', (s) => { s[NAMES.gate].settings.bindings = null; }], ['gate bindings', (s) => { s[NAMES.gate].settings.bindings = [{ name: 'registry' }]; }],
    ['gate observability and logpush (part of M10)', (s) => { delete s[NAMES.gate].settings.logpush; }],
    ['gate versions', (s) => { s[NAMES.gate].versions = []; }], ['gate versions', (s) => { s[NAMES.gate].versions = [{ id: 'zz' }]; }],
    ['workers.dev subdomain', (s) => { s.sub = { subdomain: '' }; }], ['Cloudflare Workers', (s) => { s.scripts = [{ name: 'x' }]; }]];
  for (const [name, mut] of cases) { const s = state('live'); mut(s); const o = await run(s); assert.equal(o.st(name), 'unreadable', name); assert.equal(o.r.exit, 2); }
});

test('pagination: only a consistent, complete list passes', async () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ id: `z${i}` })); // an exact multiple: two full pages
  const page = (rows, info) => J({ success: true, result: rows, result_info: info });
  const bad = {
    'a repeated page': ({ page: p }) => page(many.slice(0, 50), { page: 1, per_page: 50, total_count: 100, total_pages: 2 })(p),
    'a wrong page number': ({ page: p }) => page(many.slice((p - 1) * 50, p * 50), { page: p + 1, per_page: 50, total_count: 100, total_pages: 2 })(),
    'contradictory totals': ({ page: p }) => page(many.slice((p - 1) * 50, p * 50), { page: p, per_page: 50, total_count: 100 + p, total_pages: 2 })(),
    'duplicate ids': ({ page: p }) => page(many.slice(0, 50), { page: p, per_page: 50, total_count: 100, total_pages: 2 })(),
    'a short middle page': ({ page: p }) => page(many.slice(0, 49), { page: p, per_page: 50, total_count: 99, total_pages: 2 })(),
    'more pages than the bound': ({ page: p }) => page(many.slice(0, 50), { page: p, per_page: 50, total_count: 5000, total_pages: 100 })(),
  };
  for (const [label, ans] of Object.entries(bad)) assert.equal((await run(state('live'), { raw: { zones: ans } })).st('zones and routes'), label.includes('bound') ? 'not-run' : 'unreadable', label);
  const s = state('live'); s.zones = many;
  assert.equal((await run(s)).st('zones and routes'), 'fail'); // read whole, then refused: zones present
  assert.equal((await run(state('live'), { raw: { zones: () => page([], { page: 1, per_page: 50, total_count: 0, total_pages: 0 })() } })).st('zones and routes'), 'pass');
  for (const per of [0, 20]) assert.equal((await run(state('live'), { raw: { zones: () => page([], { page: 1, per_page: per, total_count: 0, total_pages: 1 })() } })).st('zones and routes'), 'unreadable');
});

test('probes: app bytes fail and are urgent; anything unrecognised is unreadable; status alone never passes', async () => {
  const at = (h) => ({ hosts: { gate: () => h } }), dash = (h) => ({ hosts: { dash: () => h } });
  assert.equal((await run(state('live'), at([200, 'hi']))).st('probes, sample paths'), 'fail');
  assert.equal((await run(state('live'), at([404, 'Missing']))).st('probes, sample paths'), 'unreadable');
  assert.equal((await run(state('inert'), at([403, DENY_TEXT]))).st('probes, sample paths'), 'unreadable'); // not inert
  assert.equal((await run(state('live'), dash([302, '', 'https://elsewhere.example/']))).st('probes, sample paths'), 'unreadable');
  assert.equal((await run(state('live'), dash([302, HOSTILE, ACCESS]))).st('probes, sample paths'), 'unreadable');
  assert.equal((await run(state('live'), dash([200, 'login']))).st('probes, sample paths'), 'fail');
  // With the publisher record, the hostile page's own bytes are recognised under any status (302 to Access, gate 403).
  for (const o of [dash([302, HOSTILE, ACCESS]), at([403, HOSTILE])]) {
    const x = await run(state('live'), o, { release: { record: RECORD } });
    assert.equal(x.st('probes, sample paths'), 'fail'); assert.ok(x.r.urgent.includes('probes, sample paths'));
  }
  assert.equal((await run(state('live'), { raw: { domains: J({}, 403) } })).st('probes, sample paths'), 'not-run'); // clean answers, incomplete discovery
  const big = Buffer.alloc(300000, 97), stall = () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array([97])); } });
  assert.equal((await run(state('live'), at([200, big]))).st('probes, sample paths'), 'unreadable'); // too big: not read, not classified
  assert.equal((await run(state('live'), at([404, stall]), { timeoutMs: 20 })).st('probes, sample paths'), 'unreadable');
  const leak = await run(state('live'), at([200, 'Ask the admin to check the 1Password vault']));
  assert.equal(leak.st('probes, sample paths'), 'fail'); assert.equal(leak.st('public error text (part of M10)'), 'fail');
  const W = Buffer.from('open the vault'), rec = { app: 'hello', version: '1', files: { 'a.txt': { sha256: sha(W), size: W.length } } };
  const both = await run(state('live'), at([403, W]), { release: { record: rec } }); // a release body under an error status
  assert.equal(both.st('probes, sample paths'), 'fail'); assert.equal(both.st('public error text (part of M10)'), 'fail');
  assert.equal(classify({ role: 'gate', phase: 'live', status: 403, location: null, body: Buffer.from(DENY_TEXT) }), 'ok');
});

test('probes: every version URL is probed; the probe count is bounded and nothing is sent past it', async () => {
  const seen = [], s = state('live');
  await run(s, { seen });
  assert.equal(seen.length, 4 * 5); // two Workers x (production + one version URL) x five paths
  s[NAMES.gate].versions = Array.from({ length: 20 }, (_, i) => ({ id: `${String(i).padStart(8, 'a')}` }));
  const seen2 = [], o = await run(s, { seen: seen2 });
  assert.equal(o.st('probes, sample paths'), 'not-run'); assert.equal(seen2.length, 0); assert.ok(MAX_PROBES < 22 * 5);
});

test('probes, real asset paths and the error-text scan', async () => {
  const o = await run(state('live'), {}, { release: { record: RECORD } });
  assert.equal(o.st('probes, real asset paths'), 'pass');
  assert.equal(o.st('public error text (part of M10)'), 'pass');
  assert.equal((await run(state('live'), { hosts: { gate: () => [404, 'Not found.'], dash: () => [302, '', ACCESS] } })).st('public error text (part of M10)'), 'pass');
  assert.equal(errorScan(['Ask the admin to check the 1Password Vault'], WORDS).state, 'fail');
  assert.equal(errorScan([], WORDS).state, 'not-run'); assert.equal(errorScan(['x'], []).state, 'not-run');
});

test('digests: version, exact file set and every byte must match the publisher record', async () => {
  const served = { version: '1', files: { ...RECORD.files } }, ok = { record: RECORD, servedVersion: async () => '1', servedManifest: async () => served, served: async () => HOSTILE };
  assert.equal((await compareDigests(ok)).state, 'pass');
  const cases = [['fail', { servedVersion: async () => '2' }], ['fail', { servedManifest: async () => ({ ...served, files: { ...served.files, 'x.js': { sha256: sha(HOSTILE), size: 1 } } }) }],
    ['fail', { served: async () => Buffer.from('changed') }], ['unreadable', { served: async () => null }], ['unreadable', { servedManifest: async () => null }],
    ['unreadable', { servedVersion: async () => { throw new Error(KEY); } }], ['not-run', { record: undefined }], ['not-run', { served: undefined }]];
  for (const [want, change] of cases) { const r = await compareDigests({ ...ok, ...change }); assert.equal(r.state, want); if (want === 'fail') assert.ok(r.urgent); }
  assert.equal((await run(state('live'))).st('release digests (plan 2.3.5)'), 'not-run');
});

test('tunnel configs: only a fully resolved inventory passes', () => {
  const L = TUNNEL.launchers[0], needles = [`x.${SUB}.workers.dev`], t = (l, o = {}) => tunnelCheck({ launchers: l, others: null, read: TUNNEL.read, needles, ...o }).state;
  assert.equal(t([L]), 'pass');
  assert.equal(t([L], { read: () => `- hostname: ${needles[0].toUpperCase()}` }), 'fail');
  assert.equal(t([{ ...L, texts: [`ExecStart=... --url ${needles[0]}`] }]), 'fail');
  for (const l of [{ exe: '/usr/local/bin/tunnel.sh' }, { argv: ['tunnel', '--token', 'x', 'run'] }, { env: ['HOME', 'TUNNEL_TOKEN'] }, { env: null },
    { envFiles: true }, { argv: ['tunnel', 'run'] }, { argv: ['tunnel', '--config', 'rel.yml', 'run'], cwd: null }, { argv: ['tunnel', '--config=/x/creds.json'] }]) assert.equal(t([{ ...L, ...l }]), 'not-run', JSON.stringify(l));
  const paths = []; tunnelCheck({ launchers: [{ ...L, argv: ['tunnel', '--config', 'rel.yml'], cwd: '/srv/t' }], others: null, read: (p) => { paths.push(p); return ''; }, needles });
  assert.deepEqual(paths, ['/srv/t/rel.yml']);
  assert.equal(t([L], { read: () => { throw new Error('ENOENT'); } }), 'unreadable');
  assert.equal(t([L], { others: "another user's service manager is not inspected" }), 'not-run');
  assert.equal(t([]), 'not-run'); assert.equal(t([L], { needles: [] }), 'not-run');
});

test('collector: a running tunnel counts only as the unchanged MainPID of its unit; any unread part leaves it unproven', () => {
  const EX = '/usr/bin/cloudflared tunnel --config /x/a.yml run', ok = { status: 0, stdout: 't.service x\n' };
  const unit = (pid, argv) => `Id=t.service\nMainPID=${pid}\nExecMainStartTimestamp=@1000\nExecStart={ path=/usr/bin/cloudflared ; argv[]=${argv} ; ignore_errors=no ; }\nFragmentPath=/u/t.service\n`;
  const files = (argv, extra = {}) => ({ '/proc/7/cmdline': argv.split(' ').join('\0'), '/proc/7/status': 'Uid:\t1000\t1000', '/u/t.service': '[Unit]', ...extra });
  const c = (fs, o = {}) => collectLaunchers({ self: 1000, user: 'me', mtime: () => o.mtime ?? 900,
    read: (p) => { if (fs[p] instanceof Error) throw fs[p]; if (!(p in fs)) throw Object.assign(new Error(), { code: 'ENOENT' }); return fs[p]; },
    list: (d) => { if (o[d]) throw o[d]; if (d === '/proc') return ['7', '8']; throw Object.assign(new Error(), { code: 'ENOENT' }); },
    sc: (scope, ...a) => (o.fail === a.find((x) => !x.startsWith('-')) ? { status: 1, stdout: '' } : a.includes('show') ? { status: 0, stdout: scope.length ? unit(o.userPid ?? 0, o.userArgv ?? EX) : unit(7, EX) } : ok) });
  const n = (x) => x.launchers.filter((l) => l.exe === 'unresolved').length;
  assert.deepEqual([n(c(files(EX))), c(files(EX)).others, c(files(EX)).launchers.length], [0, null, 3]); // two units + the process; pid 8 vanished
  assert.equal(n(c(files('/usr/bin/cloudflared tunnel --config /y/b.yml run'))), 1); // running arguments differ from the unit
  assert.equal(n(c(files(EX), { mtime: 1500 })), 1); // the unit changed after the tunnel started: its environment is unknown
  assert.equal(n(c(files(EX, { '/proc/7/cmdline': 'cloudflared\0tunnel\0--config\0rel.yml' }), { userArgv: 'cloudflared tunnel --config rel.yml' })), 1); // same unit name in the user manager: matched by pid, not name
  const EACCES = Object.assign(new Error(), { code: 'EACCES' });
  for (const x of [c(files(EX), { fail: 'list-unit-files' }), c(files(EX), { fail: 'show' }), c(files(EX), { '/var/lib/systemd/linger': EACCES }),
    c(files(EX, { '/proc/8/cmdline': EACCES })), c(files(EX), { '/proc': EACCES }), c(files(EX, { '/etc/systemd/system.conf': 'DefaultEnvironment=TUNNEL_TOKEN=x' }))]) assert.ok(x.others);
});

test('systemctl show: the merged ExecStart (a drop-in over a vendor unit) is what is resolved', () => {
  const u = parseShow(['Id=t.service', 'ExecStart={ path=/usr/bin/cloudflared ; argv[]=/usr/bin/cloudflared tunnel --config /opt/out.yml run ; ignore_errors=no ; }',
    'Environment=A=1 TUNNEL_X=2', 'EnvironmentFiles=', 'PassEnvironment=', 'FragmentPath=/usr/lib/systemd/system/t.service', 'DropInPaths=/etc/systemd/system/t.service.d/o.conf', '', 'Id=u.service', 'PassEnvironment=TUNNEL_TOKEN'].join('\n'));
  assert.deepEqual(u[0].exec, [{ exe: '/usr/bin/cloudflared', argv: ['/usr/bin/cloudflared', 'tunnel', '--config', '/opt/out.yml', 'run'] }]);
  assert.deepEqual(u[0].env, ['A', 'TUNNEL_X']); assert.equal(u[0].envFiles, false); assert.equal(u[1].envFiles, true);
  assert.equal(u[0].DropInPaths, '/etc/systemd/system/t.service.d/o.conf');
});

test('missing inputs: the whole half is not-run, never a pass', async () => {
  for (const drop of ['CF_DISCOVERY_TOKEN', 'CF_ACCOUNT_ID', 'GATE_WORKER_NAME', 'SHARE_PHASE']) {
    const env = { ...ENV, SHARE_PHASE: 'live' }; delete env[drop];
    const o = await checkCloudflare({ fetch: () => assert.fail('no call without inputs'), env, words: WORDS, tunnel: () => TUNNEL });
    assert.deepEqual(o.rows.map((r) => r.state), ['not-run']);
  }
});

test('output boundary: no planted key, id, name, hostname, location, body or error text in the text or the rows', async () => {
  const s = state('live'); s.domains.push({ id: VID, hostname: CUSTOM }); s.scripts.push({ id: CUSTOM });
  const o = await run(s, { raw: { [`${NAMES.dashboard}.settings`]: () => { throw new Error(`${KEY} ${ACCOUNT} ${CUSTOM}`); } },
    hosts: { gate: () => [500, `${KEY} ${CUSTOM} ${TEAM}`, ACCESS] } }, { tunnel: () => { throw new Error(`${SUB} ${CUSTOM}`); } });
  const out = o.r.text + JSON.stringify(o.rows);
  for (const p of [KEY, ACCOUNT, SUB, NAMES.gate, NAMES.dashboard, CUSTOM, TEAM, VID.slice(0, 8), `.${SUB}`, 'boom', 'cloudflareaccess']) assert.ok(!out.includes(p), p);
  assert.equal(o.r.exit, 1);
});
