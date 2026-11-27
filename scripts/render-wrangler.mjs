// Card C2: renders the Wrangler configs from the committed templates (deploy/*.json) and deploy/mode.json, taking
// every live identifier from environment variables only (REFINE-C2.md item 4). Refuses: an unknown or missing value,
// a malformed value, a placeholder left over, any config key outside its mode's allowlist, and a real dashboard
// (C4 has not written it). Prints no value: the repo's Actions logs are public.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HEX32 = /^[0-9a-f]{32}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NAME = /^[a-z][a-z0-9-]{0,62}$/;
export const SHAPES = {
  CF_ACCOUNT_ID: HEX32, GATE_WORKER_NAME: NAME, DASHBOARD_WORKER_NAME: NAME,
  REGISTRY_D1_ID: UUID, STATS_D1_ID: UUID, RELEASES_KV_ID: HEX32, REGISTRY_GENERATION: /^[1-9][0-9]{0,8}$/,
};
const BASE = ['name', 'main', 'account_id', 'compatibility_date', 'workers_dev', 'preview_urls', 'observability', 'logpush'];
const ALLOWED = { inert: BASE, real: [...BASE, 'd1_databases', 'kv_namespaces', 'vars'] };
const MAIN = { inert: '../../src/inert.mjs', real: '../../src/index.mjs' };
const PLACEHOLDER = /\$\{([^}]*)\}/g;

const fail = (msg) => { throw new Error(`render refused: ${msg}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Replaces placeholders inside string values only, so no value can change the JSON structure.
function fill(node, env, used) {
  if (typeof node === 'string') {
    const out = node.replace(PLACEHOLDER, (_, key) => {
      if (!(key in SHAPES)) fail(`unknown placeholder ${JSON.stringify(key)}`);
      const v = env[key];
      if (v === undefined || v === '') fail(`${key} is not set`);
      if (!SHAPES[key].test(v)) fail(`${key} is malformed`);
      used.add(key);
      return v;
    });
    if (out.includes('${')) fail('a placeholder is left after rendering');
    return out;
  }
  if (Array.isArray(node)) return node.map((n) => fill(n, env, used));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fill(v, env, used)]));
  return node;
}

// The shape every rendered config must have, beyond its key allowlist.
function check(cfg, mode, worker) {
  const extra = Object.keys(cfg).filter((k) => !ALLOWED[mode].includes(k));
  if (extra.length) fail(`${worker} (${mode}) has keys outside its allowlist: ${extra.join(', ')}`);
  for (const k of ALLOWED[mode]) if (!(k in cfg)) fail(`${worker} (${mode}) is missing ${k}`);
  if (cfg.main !== MAIN[mode]) fail(`${worker} (${mode}) must run ${MAIN[mode]}`);
  if (cfg.workers_dev !== true || cfg.preview_urls !== false || cfg.logpush !== false
    || !same(cfg.observability, { enabled: false })) fail(`${worker}: hostname, preview, logpush or observability setting changed`);
  if (mode === 'real') {
    const d1 = cfg.d1_databases.map((d) => [d.binding, Object.keys(d).sort().join()]);
    if (!same(d1, [['REGISTRY', 'binding,database_id,database_name'], ['STATS', 'binding,database_id,database_name']]))
      fail('gate D1 bindings must be exactly REGISTRY and STATS');
    if (!same(cfg.kv_namespaces.map((k) => [k.binding, Object.keys(k).sort().join()]), [['RELEASES', 'binding,id']]))
      fail('gate KV bindings must be exactly RELEASES');
    if (!same(Object.keys(cfg.vars), ['REGISTRY_GENERATION'])) fail('gate vars must be exactly REGISTRY_GENERATION');
  }
}

export function render({ modes, templates, env }) {
  if (!modes || !same(Object.keys(modes).sort(), ['dashboard', 'gate'])) fail('mode.json must name exactly gate and dashboard');
  const out = {};
  for (const worker of ['gate', 'dashboard']) {
    const mode = modes[worker];
    if (!(mode in ALLOWED)) fail(`${worker} mode must be "inert" or "real"`);
    if (worker === 'dashboard' && mode === 'real') fail('the dashboard has no real build yet (card C4)');
    const tpl = templates[`${worker}.${mode}`];
    if (!tpl) fail(`no template for ${worker}.${mode}`);
    const cfg = fill(tpl, env, new Set());
    check(cfg, mode, worker);
    out[worker] = cfg;
  }
  if (out.gate.name === out.dashboard.name) fail('the two Workers must have different names');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const read = (f) => JSON.parse(readFileSync(join(root, 'deploy', f), 'utf8'));
  const templates = Object.fromEntries(['gate.inert', 'gate.real', 'dashboard.inert'].map((t) => [t, read(`${t}.json`)]));
  try {
    const modes = read('mode.json');
    const out = render({ modes, templates, env: process.env });
    mkdirSync(join(root, 'deploy', 'out'), { recursive: true });
    for (const [w, cfg] of Object.entries(out)) {
      writeFileSync(join(root, 'deploy', 'out', `${w}.json`), JSON.stringify(cfg, null, 2) + '\n');
      console.log(`rendered ${w} (${modes[w]})`);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
