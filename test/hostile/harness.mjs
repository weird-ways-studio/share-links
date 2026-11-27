// Hostile-release fixture harness (REFINE-C1b.md item 10; plan 2.3.4). Local only: every server listens on
// 127.0.0.1, every name is *.leak.test resolved to loopback by the DNS shim, and the gate is the real production
// composition (createWorker) over fakes. Test-only; nothing here is deployed.
import https from 'node:https';
import dgram from 'node:dgram';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createWorker } from '../../src/gate.mjs';
import { FakeRegistry } from '../fake-registry.mjs';
import { EventualKV, publish } from '../fake-kv.mjs';

const HERE = new URL('./', import.meta.url).pathname;

export async function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_CORE, 'playwright-core', 'playwright'];
  try { // the studio's Python Playwright ships a matching Node driver
    const dir = execFileSync('python3', ['-P', '-c', 'import playwright,os;print(os.path.dirname(playwright.__file__))'],
      { cwd: tmpdir(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    tries.push(join(dir, 'driver/package/index.js'));
  } catch { /* none */ }
  for (const t of tries.filter(Boolean)) {
    try { const m = await import(t); return m.default ?? m; } catch { /* next */ }
  }
  return null;
}

function listen(server, port = 0) {
  return new Promise((res) => server.listen(port, '127.0.0.1', () => res(server.address().port)));
}

export async function setup() {
  const work = mkdtempSync(join(tmpdir(), 'hostile-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=leak.test',
    '-addext', 'subjectAltName=DNS:*.leak.test', '-keyout', join(work, 'key.pem'), '-out', join(work, 'cert.pem')],
  { stdio: 'ignore' });
  const shim = join(work, 'dnslog.so');
  execFileSync('gcc', ['-shared', '-fPIC', '-O2', '-o', shim, join(HERE, 'dnslog.c'), '-ldl']);
  const tls = { key: readFileSync(join(work, 'key.pem')), cert: readFileSync(join(work, 'cert.pem')) };

  const state = { phase: 'idle', log: [] };
  const note = (kind, data) => state.log.push({ phase: state.phase, kind, ...data });

  // Outside server: logs every HTTP request, WebSocket upgrade and TLS connection (SNI names the channel).
  const outside = https.createServer(tls, (req, res) => {
    note('outside-http', { host: req.headers.host, method: req.method, path: req.url });
    if (req.url.startsWith('/ctl')) {
      const engine = req.headers.host.split('.')[0].replace('ctl-nav-', '');
      res.setHeader('content-type', 'text/html');
      return res.end(`<!doctype html><link rel="dns-prefetch" href="//ctl-dns-${engine}.leak.test">
<link rel="preconnect" href="https://ctl-pc-${engine}.leak.test:${ports.out}">
<script>try{const pc=new RTCPeerConnection({iceServers:[{urls:'stun:ctl-stun-${engine}.leak.test:${ports.stun}'}]});
pc.createDataChannel('x');pc.createOffer().then(o=>pc.setLocalDescription(o));}catch(e){}</script><p>control</p>`);
    }
    res.end('ok');
  });
  outside.on('upgrade', (req, socket) => { note('outside-ws', { host: req.headers.host, path: req.url }); socket.destroy(); });
  outside.on('connection', () => note('outside-tcp', {})); // every TCP accept, even one that never finishes TLS
  outside.on('secureConnection', (s) => note('outside-tls', { sni: s.servername }));

  const studio = https.createServer(tls, (req, res) => {
    note('studio', { host: req.headers.host, method: req.method, path: req.url, dest: req.headers['sec-fetch-dest'] });
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><p>stand-in studio address</p>');
  });

  const stun = dgram.createSocket('udp4');
  stun.on('message', (msg, rinfo) => note('stun', { bytes: msg.length, from: rinfo.port }));
  await new Promise((r) => stun.bind(0, '127.0.0.1', r));

  const ports = { out: await listen(outside), studio: await listen(studio), stun: stun.address().port };

  // The gate: real composition over a fake registry, an EC KV fake holding the hostile release, and a stats recorder.
  const reg = new FakeRegistry({ generation: 1 });
  reg.addApp('hostile');
  const token = await reg.addLink('hostile', Date.now() + 86_400_000, 9);
  const kv = new EventualKV(() => Date.now());
  const files = {};
  for (const f of readdirSync(join(HERE, 'release'))) {
    files[f] = readFileSync(join(HERE, 'release', f), 'utf8').replaceAll('__OUT__', ports.out)
      .replaceAll('__STUN__', ports.stun).replaceAll('__STUDIO__', ports.studio);
  }
  await publish(kv, 'hostile', '1', files);
  const counted = [];
  // The real counter writes here; each hostile run uses the production composition with one open rule.
  const stats = { add: (id, day, kind) => { counted.push({ phase: state.phase, kind }); }, gap: () => {} };
  let worker;
  const useRule = (openRule) => { worker = createWorker({ registry: reg, releases: kv, stats, generation: '1', openRule }); };
  useRule(undefined);
  const gate = https.createServer(tls, async (req, res) => {
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    const r = await worker(new Request(`https://${req.headers.host}${req.url}`, { method: req.method, headers }),
      { waitUntil: () => {} });
    note('gate', { method: req.method, path: req.url, status: r.status, cookie: /s_hostile=/.test(req.headers.cookie || ''),
      dest: req.headers['sec-fetch-dest'], site: req.headers['sec-fetch-site'], sw: req.headers['service-worker'],
      ua: req.headers['user-agent'] });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  ports.gate = await listen(gate);

  const close = () => { for (const s of [outside, studio, gate]) s.close(); stun.close(); };
  return { state, ports, token, counted, shim, work, close, useRule };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PREFETCH_NAMES = ['dns-static.leak.test', 'dyn-dns-prefetch.leak.test'];
const PRECONNECT_NAMES = ['pc-static.leak.test', 'dyn-preconnect.leak.test'];
const STUN_NAME = 'stun.leak.test';

// One engine: the positive controls, then one hostile run per open rule, each in a fresh browser context.
export async function runEngine(pw, name, env, rules) {
  const { state, ports, token, shim, work } = env;
  const dnsFile = join(work, `dns-${name}.log`);
  const dns = () => (existsSync(dnsFile) ? readFileSync(dnsFile, 'utf8').split('\n').filter(Boolean).map((n) => n.replace(/\.$/, '')) : []);
  const browser = await pw[name].launch({
    env: { ...process.env, LD_PRELOAD: shim, DNSLOG_FILE: dnsFile },
    args: name === 'chromium' ? ['--disable-features=AsyncDns'] : [],
  });
  const fresh = () => browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } });
  const out = { engine: `${name} ${browser.version()}`, runs: {} };

  state.phase = `${name}:control`;
  let context = await fresh();
  await (await context.newPage()).goto(`https://ctl-nav-${name}.leak.test:${ports.out}/ctl`);
  await sleep(4000);
  await context.close();
  const ctl = state.log.filter((e) => e.phase === state.phase);
  const ctlDns = dns();
  // Each control proves its own receiver: DNS by the shim, preconnect by a TLS connection naming it, STUN by a packet.
  out.control = {
    navLookup: ctlDns.includes(`ctl-nav-${name}.leak.test`),
    navRequest: ctl.some((e) => e.kind === 'outside-http' && e.host.startsWith(`ctl-nav-${name}.`)),
    dnsPrefetch: ctlDns.includes(`ctl-dns-${name}.leak.test`),
    preconnect: ctl.some((e) => e.kind === 'outside-tls' && e.sni === `ctl-pc-${name}.leak.test`),
    stun: ctl.some((e) => e.kind === 'stun'),
  };

  for (const rule of rules) {
    env.useRule(rule);
    const dnsBefore = dns().length;
    state.phase = `${name}:hostile:${rule}`;
    context = await fresh();
    const page = await context.newPage();
    await page.goto(`https://gate.leak.test:${ports.gate}/a/hostile/?s=${token}`);
    for (let i = 0; i < 60 && !state.log.some((e) => e.phase === state.phase && e.kind === 'studio' && e.path.startsWith('/nav')); i++) {
      await sleep(500);
    }
    await sleep(2000);
    await context.close();
    const h = state.log.filter((e) => e.phase === state.phase);
    const names = [...new Set(dns().slice(dnsBefore))].sort();
    const tls = [...new Set(h.filter((e) => e.kind === 'outside-tls').map((e) => e.sni))].sort();
    const ran = h.find((e) => e.kind === 'gate' && e.path.startsWith('/a/hostile/v/1/ran?r='));
    out.runs[rule] = {
      gate: h.filter((e) => e.kind === 'gate'),
      outsideHttp: h.filter((e) => e.kind === 'outside-http' || e.kind === 'outside-ws'),
      outsideTcp: h.filter((e) => e.kind === 'outside-tcp').length,
      prefetchDns: names.filter((n) => PREFETCH_NAMES.includes(n)),
      preconnect: { dns: names.filter((n) => PRECONNECT_NAMES.includes(n)), tls: tls.filter((n) => PRECONNECT_NAMES.includes(n)) },
      otherTls: tls.filter((n) => !PRECONNECT_NAMES.includes(n)),
      stun: { packets: h.filter((e) => e.kind === 'stun').length, dns: names.includes(STUN_NAME) },
      otherDns: names.filter((n) => ![...PREFETCH_NAMES, ...PRECONNECT_NAMES, STUN_NAME, 'gate.leak.test', 'studio.leak.test'].includes(n)),
      studio: h.filter((e) => e.kind === 'studio'),
      counted: env.counted.filter((c) => c.phase === state.phase).map((c) => c.kind),
      page: ran ? JSON.parse(decodeURIComponent(ran.path.split('?r=')[1])) : null,
    };
  }
  await browser.close();
  return out;
}
