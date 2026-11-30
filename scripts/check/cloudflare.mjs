// Card C3a-2: the Cloudflare half of the share-links checker (plan 1 M8 and part of M10, 2.3.5, 2.9 steps 3-4; design
// and its four Codex rounds in docs/reviews/C3a2-refine-design.md). Read-only GETs; no write, no timer, files nothing.
// Every row ends pass | fail | not-run | unreadable; only a complete, well-formed answer can pass. Rows are built from
// this file's own strings and counts only: never a hostname, name, id, URL, body, error message or file content.
import { createHash } from 'node:crypto';
import { basename, isAbsolute, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { DENY_TEXT, UNAVAILABLE_TEXT } from '../../src/gate-auth.mjs';
import { INERT_BODY } from '../../src/inert.mjs';
import { INCOMPLETE_TEXT } from '../../src/serve.mjs';

const API = 'https://api.cloudflare.com/client/v4', PER = 50, MAX_PAGES = 10;
export const MAX_PROBES = 60, MAX_FILES = 200, MAX_BODY = 262144;
export const PATHS = ['/', '/a/hello/', '/a/hello/version', '/a/hello/v/1/index.html', '/favicon.ico'];
// Canonical expectations (plan 2.1, 2.9 step 2); never taken from an answer.
const BINDINGS = { inert: { gate: [], dashboard: [] },
  live: { gate: ['registry:d1', 'releases:kv_namespace', 'stats:d1'], dashboard: ['labels:d1', 'registry:d1', 'stats:d1'] } };
const row = (name, state, detail, urgent = false) => ({ name, state, detail, ...(urgent ? { urgent: true } : {}) });
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v) => Number.isSafeInteger(v) && v >= 0;
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function api({ fetch: f = fetch, token }) {
  async function get(path) { // { result, info } | { bad: <row state>, why }
    try {
      const r = await f(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
      if (r.status !== 200) return { bad: 'unreadable', why: `Cloudflare answered ${r.status}` };
      const j = await r.json();
      return isObj(j) && j.success === true && 'result' in j ? { result: j.result, info: j.result_info } : { bad: 'unreadable', why: 'not a successful answer' };
    } catch { return { bad: 'unreadable', why: 'no answer, or not JSON' }; }
  }
  // Every page, each consistent with the first, or not a list at all. Shapes as Cloudflare answered on 2026-11-29
  // (card C3b-1): `whole` lists (the Workers scripts list) come in one answer with no result_info; other lists carry
  // page, per_page, total_count and either total_pages or count (total_pages is then derived); `items` lists (versions)
  // hold their rows under result.items. Any other shape is unreadable.
  async function list(path, { whole = false, items = false } = {}) {
    const rows = [], bad = (why) => ({ bad: 'unreadable', why });
    const rowsOf = (res) => (items ? (isObj(res) && Array.isArray(res.items) ? res.items : null) : Array.isArray(res) ? res : null);
    if (whole) {
      const r = await get(path);
      if (r.bad) return r;
      const res = rowsOf(r.result);
      if (!res || r.info !== undefined) return bad('list not complete');
      if (!res.every((x) => isObj(x) && typeof x.id === 'string')) return bad('list rows malformed');
      return new Set(res.map((x) => x.id)).size === res.length ? { result: res } : bad('list not consistent');
    }
    let first;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const r = await get(`${path}${path.includes('?') ? '&' : '?'}page=${page}&per_page=${PER}`);
      if (r.bad) return r;
      const i0 = r.info, res = rowsOf(r.result);
      const i = isObj(i0) && int(i0.per_page) && i0.per_page > 0 && int(i0.total_count) && i0.total_pages === undefined && int(i0.count)
        ? (i0.count === res?.length ? { ...i0, total_pages: Math.ceil(i0.total_count / i0.per_page) } : null) : i0;
      if (!res || !isObj(i) || ![i.page, i.per_page, i.total_pages, i.total_count].every(int)) return bad('list not complete');
      if (!res.every((x) => isObj(x) && typeof x.id === 'string')) return bad('list rows malformed');
      if (page === 1 && i.total_count === 0 && res.length === 0 && i.total_pages <= 1 && i.page === 1 && i.per_page === PER) return { result: [] };
      first ??= i;
      const want = page < first.total_pages ? PER : first.total_count - PER * (first.total_pages - 1);
      if (i.page !== page || i.per_page !== PER || i.total_pages !== first.total_pages || i.total_count !== first.total_count
        || i.total_pages !== Math.ceil(i.total_count / PER) || res.length !== want) return bad('list not consistent');
      rows.push(...res);
      if (page === i.total_pages) return new Set(rows.map((x) => x.id)).size === rows.length ? { result: rows } : bad('list not consistent');
    }
    return { bad: 'not-run', why: 'list longer than the bound' };
  }
  return { get, list };
}

// names: { gate, dashboard } (canonical roles); phase: inert | live. Returns rows and the hostnames to probe.
export async function discover({ fetch: f, token, account, names, phase }) {
  const { get, list } = api({ fetch: f, token }), a = `/accounts/${account}`, rows = [], hosts = [];
  const add = (name, r, ok) => { const v = r.bad ? row(name, r.bad, `${r.why}: not proven`) : ok(r.result); rows.push(v); return !r.bad && v.state === 'pass'; };
  const sc = await list(`${a}/workers/scripts`, { whole: true });
  add('Cloudflare Workers', sc, (res) => { const ids = res.map((s) => s.id).sort(), want = Object.values(names).sort();
    return JSON.stringify(ids) === JSON.stringify(want) ? row('Cloudflare Workers', 'pass', 'exactly the gate and the dashboard')
      : row('Cloudflare Workers', 'fail', `${res.length} Workers; expected exactly the gate and the dashboard`, true); });
  const sd = await get(`${a}/workers/subdomain`);
  let sub = null;
  add('workers.dev subdomain', sd, (res) => (typeof res?.subdomain === 'string' && /^[a-z0-9-]+$/.test(res.subdomain) ? (sub = res.subdomain, row('workers.dev subdomain', 'pass', 'read'))
    : row('workers.dev subdomain', 'unreadable', 'the answer had no subdomain: not proven')));
  for (const [role, n] of Object.entries(names)) {
    const s = await get(`${a}/workers/scripts/${n}/subdomain`);
    let enabled = false, previewsOff = false;
    add(`${role} previews`, s, (res) => typeof res?.enabled !== 'boolean' || typeof res.previews_enabled !== 'boolean'
      ? row(`${role} previews`, 'unreadable', 'the answer had no enabled or previews flag: not proven')
      : (enabled = res.enabled, previewsOff = res.previews_enabled === false, res.previews_enabled ? row(`${role} previews`, 'fail', 'preview URLs are on', true) : row(`${role} previews`, 'pass', 'preview URLs off')));
    const st = await get(`${a}/workers/scripts/${n}/settings`), ss = await get(`${a}/workers/scripts/${n}/script-settings`);
    add(`${role} bindings`, st, (res) => { const b = res?.bindings;
      if (!Array.isArray(b) || !b.every((x) => isObj(x) && typeof x.name === 'string' && typeof x.type === 'string')) return row(`${role} bindings`, 'unreadable', 'the answer had no binding list: not proven');
      const ok = JSON.stringify(b.map((x) => `${x.name}:${x.type}`).sort()) === JSON.stringify(BINDINGS[phase][role]);
      return ok ? row(`${role} bindings`, 'pass', `exactly ${BINDINGS[phase][role].join(', ') || 'none'}`) : row(`${role} bindings`, 'fail', `${b.length} bindings; expected exactly ${BINDINGS[phase][role].join(', ') || 'none'}`, true); });
    // Observability and logpush are read from script-settings (observability null = never set, so off); the settings
    // answer's own logpush flag must be present and agree. Anything else is unreadable.
    const om = `${role} observability and logpush (part of M10)`;
    add(om, st.bad ? st : ss, (res) => { const o = res?.observability, sl = st.result?.logpush;
      if (!isObj(res) || typeof res.logpush !== 'boolean' || !(o === null || (isObj(o) && typeof o.enabled === 'boolean')) || typeof sl !== 'boolean') return row(om, 'unreadable', 'the answer had no observability or logpush setting: not proven');
      const on = res.logpush || sl === true || o?.enabled === true;
      return row(om, on ? 'fail' : 'pass', on ? 'on' : 'both off'); });
    const v = await list(`${a}/workers/scripts/${n}/versions`, { items: true });
    add(`${role} versions`, v, (res) => !res.length ? row(`${role} versions`, 'unreadable', 'no version listed for a deployed Worker: not proven')
      : !res.every((x) => /^[0-9a-f]{8}/i.test(x.id)) ? row(`${role} versions`, 'unreadable', 'a version id is malformed: not proven')
        : (res.forEach((x) => sub && hosts.push({ role, kind: 'version', previewsOff, host: `${x.id.slice(0, 8).toLowerCase()}-${n}.${sub}.workers.dev` })), row(`${role} versions`, 'pass', `${res.length} listed; each version URL is probed`)));
    if (enabled && sub) hosts.push({ role, kind: 'production', host: `${n}.${sub}.workers.dev` });
  }
  for (const [name, path] of [['custom domains', `${a}/workers/domains`], ['zones and routes', `/zones?account.id=${account}`]]) {
    add(name, await list(path), (res) => (res.length ? row(name, 'fail', `${res.length} present; the share account has none (plan 2.8)`, true) : row(name, 'pass', 'none')));
  }
  rows.push(row('preview aliases', 'not-run', 'no alias list is read; coverage unproven until C3b'));
  return { rows, hosts, sub, complete: rows.every((r) => r.state === 'pass' || r.name === 'preview aliases') };
}

const accessLogin = (loc) => { try { const u = new URL(loc); return u.protocol === 'https:' && u.hostname.endsWith('.cloudflareaccess.com') && u.pathname.startsWith('/cdn-cgi/access/login'); } catch { return false; } };
// app: a body equal to a release file (by digest) or any 2xx; ok: a byte-exact allowed refusal; else unknown.
// A version URL while preview URLs are off is answered by Cloudflare itself with its "There is nothing here yet" 404
// page. Only that whole page counts, by digest (seen 2026-11-29, card C3b-1: byte-identical, 19984 bytes, on every
// version host and path read), and only there and only then is it a recognised refusal. If Cloudflare changes the
// page, the probes read unreadable (unproven) until this digest is re-pinned from a new read.
export const NOT_SERVED_SHA256 = new Set(['2000e6b28a1517ba1268e1649cd3163326ef839492edfdba31e8959830580976']);
export function classify({ role, phase, kind, previewsOff = false, status, location, body, appDigests = new Set(), notServed = NOT_SERVED_SHA256 }) {
  if (body.length && appDigests.has(sha(body))) return 'app';
  const text = body.toString();
  if (kind === 'version' && previewsOff && status === 404 && notServed.has(sha(body))) return 'ok';
  if (role === 'gate' && (phase === 'inert' ? [[404, INERT_BODY]] : [[404, 'Not found.'], [403, DENY_TEXT]]).some(([s, t]) => status === s && text === t)) return 'ok';
  if (role === 'dashboard' && status === 302 && body.length === 0 && accessLogin(location)) return 'ok';
  return status >= 200 && status < 300 ? 'app' : 'unknown';
}

// Unauthenticated probes, no cookie, no redirect followed. record (optional): the trusted publisher record
// { app, version, files: { path: { sha256, size } } } -- its digests recognise app bytes; its paths are the real assets.
// A body read with a size bound and a deadline; null when it is too big or does not finish (never its contents).
async function bounded(f, url, ms) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), ms);
  const late = new Promise((ok) => ac.signal.addEventListener('abort', () => ok(null)));
  try {
    return await Promise.race([late, (async () => {
      const r = await f(url, { redirect: 'manual', signal: ac.signal }), parts = [];
      let n = 0;
      for await (const c of r.body || []) { n += c.length; if (n > MAX_BODY) { ac.abort(); return null; } parts.push(c); }
      return { status: r.status, location: r.headers.get('location'), body: Buffer.concat(parts) };
    })()]);
  } finally { clearTimeout(timer); }
}

export async function probe({ fetch: f = fetch, hosts, phase, complete, record, timeoutMs = 10000, notServed }) {
  const appDigests = new Set(Object.values(record?.files || {}).map((x) => x.sha256)), bodies = [];
  const real = record ? Object.keys(record.files).map((p) => `/a/${record.app}/v/${record.version}/${p}`) : [];
  async function run(name, paths) {
    const plan = hosts.flatMap((h) => paths.map((p) => [h, p]));
    if (!hosts.length) return row(name, 'not-run', 'no hostname discovered');
    if (!paths.length) return row(name, 'not-run', 'no trusted publisher record yet (C6/C7)');
    if (plan.length > MAX_PROBES) return row(name, 'not-run', `${plan.length} requests needed, bound ${MAX_PROBES}: none sent`);
    const seen = { app: 0, unknown: 0, ok: 0 };
    for (const [h, p] of plan) {
      let c = 'unknown';
      try {
        const r = await bounded(f, `https://${h.host}${p}`, timeoutMs);
        if (r) { c = classify({ role: h.role, phase, kind: h.kind, previewsOff: h.previewsOff, ...r, appDigests, ...(notServed ? { notServed } : {}) }); bodies.push(r.body.toString()); }
      } catch { /* no answer: unknown */ }
      seen[c]++;
    }
    const d = `${plan.length} requests on ${hosts.length} hostnames`;
    if (seen.app) return row(name, 'fail', `${seen.app} answered with app bytes and no link (${d})`, true);
    if (seen.unknown) return row(name, 'unreadable', `${seen.unknown} answers were not a recognised refusal (${d})`);
    return complete ? row(name, 'pass', `every answer a recognised refusal (${d})`) : row(name, 'not-run', `discovery incomplete; no app bytes on the hostnames found (${d})`);
  }
  return { rows: [await run('probes, sample paths', PATHS), await run('probes, real asset paths', real)], bodies };
}

// M10 (part): no credential-location word in any public error text the probes saw, nor in the gate's fixed texts.
export function errorScan(bodies, words) {
  if (!words.length) return row('public error text (part of M10)', 'not-run', 'the word list is empty');
  const texts = [...bodies, INERT_BODY, DENY_TEXT, UNAVAILABLE_TEXT, INCOMPLETE_TEXT].map((t) => t.toLowerCase());
  const hit = words.find((w) => texts.some((t) => t.includes(w)));
  if (hit) return row('public error text (part of M10)', 'fail', `a public text contains the listed word "${hit}"`);
  return bodies.length ? row('public error text (part of M10)', 'pass', `${bodies.length} probe answers and the fixed texts carry no listed word`)
    : row('public error text (part of M10)', 'not-run', 'no probe answer to scan (fixed texts are clean)');
}

// Plan 2.3.5: the served release equals the publisher's record -- version, the exact file set, and every file's bytes.
export async function compareDigests({ record, servedVersion, servedManifest, served }) {
  const n = 'release digests (plan 2.3.5)';
  if (!record || !servedVersion || !servedManifest || !served) return row(n, 'not-run', 'no publisher record or served-release reader yet (C6/C7)');
  const files = Object.entries(record.files);
  if (files.length > MAX_FILES) return row(n, 'not-run', `${files.length} files, bound ${MAX_FILES}`);
  try {
    const v = await servedVersion(), m = await servedManifest();
    if (typeof v !== 'string' || !isObj(m) || !isObj(m.files)) return row(n, 'unreadable', 'the served version or manifest could not be read');
    const norm = (fs) => JSON.stringify(Object.keys(fs).sort().map((p) => [p, fs[p]?.sha256, fs[p]?.size]));
    if (v !== record.version || m.version !== record.version || norm(m.files) !== norm(record.files)) return row(n, 'fail', 'the served release differs from the publisher record: urgent, pause the app', true);
    for (const [p, x] of files) {
      const b = await served(p);
      if (!b) return row(n, 'unreadable', 'a listed file could not be read');
      if (b.length !== x.size || sha(b) !== x.sha256) return row(n, 'fail', 'a served file differs from the publisher record: urgent, pause the app', true);
    }
    return row(n, 'pass', `version, file set and ${files.length} files match`);
  } catch { return row(n, 'unreadable', 'the served release could not be read'); }
}

// `systemctl show` output -> one object per unit; ExecStart entries as { exe, argv }.
export function parseShow(text) {
  return text.split(/\n\s*\n/).filter((b) => b.trim()).map((b) => {
    const u = { exec: [], env: [], envFiles: false, texts: [] };
    for (const line of b.split('\n')) {
      const k = line.slice(0, line.indexOf('=')), v = line.slice(line.indexOf('=') + 1);
      if (k === 'ExecStart') for (const m of v.matchAll(/path=(\S+) ; argv\[\]=([^;]*) ;/g)) u.exec.push({ exe: m[1], argv: m[2].trim().split(/\s+/) });
      else if (k === 'Environment') u.env = v.split(/\s+/).filter(Boolean).map((e) => e.split('=')[0]);
      else if (k === 'EnvironmentFiles' || k === 'PassEnvironment') u.envFiles ||= v.trim() !== '';
      else u[k] = v;
    }
    return u;
  });
}

// launchers: [{ exe, argv, env: [keys] | null (not established), envFiles, cwd, texts: [unit and drop-in texts] }].
// Every config that can be located is scanned, so a share hostname is found (fail) even where the inventory is not
// complete; only a complete, resolved inventory passes. Unreadable outranks not-run.
export function tunnelCheck({ launchers, others, read, needles }) {
  const n = 'tunnel configs (M8)';
  if (!needles.length) return row(n, 'not-run', 'no share hostname discovered to look for');
  const found = (t) => needles.some((x) => t.toLowerCase().includes(x.toLowerCase()));
  let held = others ? ['not-run', others] : launchers.length ? null : ['not-run', 'no tunnel launcher found (inventory unknown)'];
  const hold = (state, why) => { if (!held || (state === 'unreadable' && held[0] !== 'unreadable')) held = [state, why]; };
  for (const l of launchers) {
    if (l.texts.some(found)) return row(n, 'fail', 'a share hostname appears in a c-box tunnel unit', true);
    if (basename(l.exe) !== 'cloudflared') { hold('not-run', 'a tunnel launcher is not resolved'); continue; }
    if (!l.env || l.envFiles || l.env.some((k) => k.startsWith('TUNNEL_')) || l.argv.some((a) => a === '--token' || a.startsWith('--token='))) hold('not-run', "a tunnel's token or environment is not established here");
    const i = l.argv.findIndex((a) => a === '--config' || a.startsWith('--config=')), p = i < 0 ? null : l.argv[i].includes('=') ? l.argv[i].split('=')[1] : l.argv[i + 1];
    if (!p) { hold('not-run', 'a tunnel config is not named'); continue; }
    if (!isAbsolute(p) && !l.cwd) { hold('not-run', 'a relative tunnel config with no known working directory'); continue; }
    const path = isAbsolute(p) ? p : join(l.cwd, p);
    if (path.endsWith('.json')) { hold('not-run', 'a named config is a credential file; never opened'); continue; }
    let text;
    try { text = read(path); } catch { hold('unreadable', 'a named tunnel config could not be read'); continue; }
    if (found(text)) return row(n, 'fail', 'a share hostname appears in a c-box tunnel config', true);
  }
  return held ? row(n, ...held) : row(n, 'pass', `${launchers.length} tunnel launchers; no share hostname in their configs or units`);
}

export const loadWords = (f = new URL('./error-words.txt', import.meta.url)) =>
  readFileSync(f, 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#'));

// The whole Cloudflare half. env: CF_DISCOVERY_TOKEN, CF_ACCOUNT_ID, GATE_WORKER_NAME, DASHBOARD_WORKER_NAME, SHARE_PHASE
// (read per call by the caller; where they are kept is not this file's business). tunnel(): { launchers, others, read }.
export async function checkCloudflare({ fetch: f = fetch, env, words, tunnel, release = {}, timeoutMs, notServed }) {
  const { CF_DISCOVERY_TOKEN: token, CF_ACCOUNT_ID: account, GATE_WORKER_NAME: gate, DASHBOARD_WORKER_NAME: dashboard, SHARE_PHASE: phase } = env;
  const secrets = [token, account, gate, dashboard].filter(Boolean);
  if (!token || !/^[0-9a-f]{32}$/.test(account || '') || !gate || !dashboard || gate === dashboard || !['inert', 'live'].includes(phase)) {
    return { rows: [row('Cloudflare half', 'not-run', 'discovery key, account, Worker names or phase not given')], secrets };
  }
  const d = await discover({ fetch: f, token, account, names: { gate, dashboard }, phase });
  const p = await probe({ fetch: f, hosts: d.hosts, phase, complete: d.complete, record: release.record, timeoutMs, notServed });
  const needles = [...d.hosts.map((h) => h.host), ...(d.sub ? [`${d.sub}.workers.dev`] : [])];
  let t;
  try { t = tunnelCheck({ ...tunnel(), needles }); } catch { t = row('tunnel configs (M8)', 'not-run', 'the tunnel inventory could not be collected'); }
  return { rows: [...d.rows, ...p.rows, errorScan(p.bodies, words), await compareDigests(release), t], secrets: [...secrets, d.sub].filter(Boolean) };
}

// One report for both halves: verdict, URGENT line, exit code; text built from row strings, then redacted.
export function render(rows, secrets, redact) {
  const verdict = rows.some((r) => r.state === 'fail') ? 'FAIL' : rows.some((r) => r.state !== 'pass') ? 'UNPROVEN' : 'PASS';
  const urgent = rows.filter((r) => r.urgent).map((r) => r.name);
  let text = [...rows.map((r) => `${r.state.toUpperCase().padEnd(10)} ${r.name}: ${r.detail}`), ...(urgent.length ? [`URGENT: ${urgent.join('; ')}`] : []), `share-links check: ${verdict}`].join('\n');
  for (const s of secrets) text = text.split(s).join('[redacted]');
  return { verdict, urgent, text: redact(text), exit: { PASS: 0, FAIL: 1, UNPROVEN: 2 }[verdict] };
}
