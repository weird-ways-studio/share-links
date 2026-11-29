// Card C3b-1 Step B driver: runs M7 Stage A or B with the live responders. Settings come from a JSON file outside this
// repository (--config); keys from the environment, read per call by the caller and never printed (GH_TOKEN for A;
// CF_RELEASE_TOKEN and CF_DISCOVERY_TOKEN for B). Write rows run only with --authorised, which the operator passes
// only after Ben's authority line is quoted on the card. Captured prior state and the report go to --out, which must
// be outside this repository. P1 runs only if the stored-bytes one-parent fixture passes in this run.
//   node scripts/m7-run.mjs --stage A|B --config FILE --out DIR [--authorised]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runStage, STAGE_A, STAGE_B } from './check/m7.mjs';
import { stageAResponders, stageBResponders, invResponder, storedGate } from './check/responders.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const stage = arg('--stage'), out = arg('--out'), conf = arg('--config');
if (!['A', 'B'].includes(stage) || !out || !conf) { console.error('usage: --stage A|B --config FILE --out DIR [--authorised]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const rel = relative(realpathSync(root), realpathSync(out));
if (!rel.startsWith('..') && !isAbsolute(rel)) { console.error('m7-run: --out must be outside the repository'); process.exit(2); }
const cfg = JSON.parse(readFileSync(conf, 'utf8'));
const save = (id, v) => writeFileSync(join(out, `prior-${id}.json`), JSON.stringify(v, null, 2), { mode: 0o600 });
const roster = stage === 'A' ? STAGE_A : STAGE_B;
const authorised = process.argv.includes('--authorised') ? new Set(roster.filter((a) => a.ben).map((a) => a.id)) : new Set();
let responders, secrets;
if (stage === 'A') {
  const token = process.env.GH_TOKEN;
  if (!token) { console.error('m7-run: GH_TOKEN is not set'); process.exit(2); }
  responders = { ...stageAResponders({ token, cfg: cfg.github, save, gate: storedGate({ token, repo: cfg.github.repo }) }),
    INV: invResponder({ token, org: cfg.github.org, home: process.env.HOME, mapItems: cfg.inv?.mapItems, why: cfg.inv?.why || {} }) };
  secrets = [token];
} else {
  const keys = { release: process.env.CF_RELEASE_TOKEN, discovery: process.env.CF_DISCOVERY_TOKEN };
  if (!keys.release || !keys.discovery) { console.error('m7-run: CF_RELEASE_TOKEN or CF_DISCOVERY_TOKEN is not set'); process.exit(2); }
  responders = stageBResponders({ keys, cfg: cfg.cloudflare });
  secrets = [keys.release, keys.discovery, ...Object.values(cfg.cloudflare).map(String)];
}
const fixture = spawnSync('node', ['--test', '--test-name-pattern=stored workflow', join(root, 'test/approval-gate.test.mjs')], { encoding: 'utf8' });
const r = await runStage({ stage, responders, authorised, timeoutMs: 600000, p1Proven: fixture.status === 0, token: secrets[0] });
let text = r.text; for (const s of secrets.filter(Boolean)) text = text.split(s).join('[redacted]');
writeFileSync(join(out, `m7-stage-${stage}.txt`), `${text}\n`, { mode: 0o600 });
writeFileSync(join(out, `m7-stage-${stage}.json`), JSON.stringify(r.results, null, 2), { mode: 0o600 });
console.log(text);
process.exit(r.stopped ? 3 : r.allHeld ? 0 : 1);
