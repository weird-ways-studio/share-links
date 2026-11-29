// Card C3b-1 Step B driver: runs M7 Stage A or B with the live responders. Settings come from a JSON file outside this
// repository (--config); keys from the environment, read per call by the caller and never printed (GH_TOKEN for A;
// CF_RELEASE_TOKEN and CF_DISCOVERY_TOKEN for B). Write rows run only with --authorised, which the operator passes
// only after Ben's authority line is quoted on the card. Captured prior state, every provider answer, the structured
// results and the redacted report go to --out (mode 0600), which must be outside this repository. P1 runs only if the
// stored-bytes one-parent fixture passes in this run. Every provider call is journaled (journal-<stage>.jsonl: method,
// path, status, answer; never a header). A timed-out write is awaited before exit. Exit 0 all held, 1 not, 2 usage, 3 stopped.
//   node scripts/m7-run.mjs --stage A|B --config FILE --out DIR [--authorised]
import { spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runStage, STAGE_A, STAGE_B } from './check/m7.mjs';
import { stageAResponders, stageBResponders, invResponder, storedGate, ghSeal } from './check/responders.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// The whole run, with every outside dependency injectable for tests. Returns { code, text } or { code, error }.
// True when `dir` is the repository or anywhere inside it (path components, so a folder named '..x' is inside).
export const inside = (base, dir) => { const rel = relative(base, dir); return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`)); };

export async function drive({ stage, cfg, out, authorised = false, env = process.env, fetch: f = fetch, gate, seal, inv = {}, p1Fixture, timeoutMs = 600000, graceMs }) {
  if (!['A', 'B'].includes(stage) || !out || !cfg) return { code: 2, error: 'usage: --stage A|B --config FILE --out DIR [--authorised]' };
  mkdirSync(out, { recursive: true, mode: 0o700 });
  if (inside(realpathSync(root), realpathSync(out))) return { code: 2, error: 'm7-run: --out must be outside the repository' };
  chmodSync(out, 0o700);
  // mode on writeFileSync applies only to new files; chmod makes a reused file private too.
  const write = (name, v) => { const p = join(out, name); writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v, null, 2), { mode: 0o600 }); chmodSync(p, 0o600); };
  const jpath = join(out, `journal-${stage}.jsonl`);
  const journal = (e) => { appendFileSync(jpath, `${JSON.stringify(e)}\n`, { mode: 0o600 }); chmodSync(jpath, 0o600); };
  const save = (id, v) => write(`${id}.json`, v);
  const roster = stage === 'A' ? STAGE_A : STAGE_B;
  const auth = authorised ? new Set(roster.filter((a) => a.ben).map((a) => a.id)) : new Set();
  let responders, secrets;
  if (stage === 'A') {
    const token = env.GH_TOKEN;
    if (!token) return { code: 2, error: 'm7-run: GH_TOKEN is not set' };
    responders = { ...stageAResponders({ fetch: f, token, cfg: cfg.github, save, journal, gate: gate ?? storedGate({ token, repo: cfg.github.repo }), seal: seal ?? ghSeal({ token }) }),
      INV: invResponder({ fetch: f, token, org: cfg.github.org, home: env.HOME, mapItems: cfg.inv?.mapItems, why: cfg.inv?.why || {}, journal, ...inv }) };
    secrets = [token];
  } else {
    const keys = { release: env.CF_RELEASE_TOKEN, discovery: env.CF_DISCOVERY_TOKEN };
    if (!keys.release || !keys.discovery) return { code: 2, error: 'm7-run: CF_RELEASE_TOKEN or CF_DISCOVERY_TOKEN is not set' };
    responders = stageBResponders({ fetch: f, keys, cfg: cfg.cloudflare, save, journal });
    secrets = [keys.release, keys.discovery, ...Object.values(cfg.cloudflare || {}).map(String)];
  }
  const fixtureOk = p1Fixture ? await p1Fixture() : spawnSync('node', ['--test', '--test-name-pattern=stored workflow', join(root, 'test/approval-gate.test.mjs')], { encoding: 'utf8' }).status === 0;
  const r = await runStage({ stage, responders, authorised: auth, timeoutMs, ...(graceMs ? { graceMs } : {}), p1Proven: fixtureOk, token: secrets[0], onRow: (row) => journal({ at: new Date().toISOString(), row }) });
  let text = r.text; for (const s of secrets.filter(Boolean)) text = text.split(s).join('[redacted]');
  write(`m7-stage-${stage}.txt`, `${text}\n`);
  write(`m7-stage-${stage}.json`, r.results);
  return { code: r.stopped ? 3 : r.allHeld ? 0 : 1, text, stopped: r.stopped };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const conf = arg('--config');
  const res = await drive({ stage: arg('--stage'), out: arg('--out'), cfg: conf ? JSON.parse(readFileSync(conf, 'utf8')) : undefined, authorised: process.argv.includes('--authorised') });
  if (res.error) console.error(res.error); else console.log(res.text);
  process.exit(res.code);
}
