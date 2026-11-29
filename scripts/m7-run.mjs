// Card C3b-1 Step B driver: runs M7 Stage A or B with the live responders. Settings come from a JSON file outside this
// repository (--config); keys from the environment, read per call by the caller and never printed (GH_TOKEN for A;
// CF_RELEASE_TOKEN and CF_DISCOVERY_TOKEN for B). Write rows run only with --authorised, which the operator passes
// only after Ben's authority line is quoted on the card. Captured prior state, every provider answer, the structured
// results and the redacted report go to --out (mode 0600), which must be outside this repository. P1 runs only if the
// stored-bytes one-parent fixture passes in this run. Every provider call is journaled (journal-<stage>.jsonl: method,
// path, status, answer; never a header). A timed-out write is awaited (grace), then handed off in RECOVERY-NEEDED.json and
// never killed. Exit 0 all held, 1 not all held, 2 usage, 3 stopped, 4 recovery needed, 5 report not written.
//   node scripts/m7-run.mjs --stage A|B --config FILE --out DIR [--rows ID,ID,...] [--authorised]
//   node scripts/m7-run.mjs --stage A|B --merge-reports DIR,DIR,... --out DIR [--supersede ROW,... --supersede-reason TEXT]
//     (phases -> one verdict; each row counted once; a superseded row takes the last phase's result over earlier UNPROVEN ones)
import { spawnSync } from 'node:child_process';
import { chmodSync, closeSync, constants as C, fchmodSync, fstatSync, ftruncateSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, statSync, writeSync } from 'node:fs';
import { join, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeResults, runStage, STAGE_A, STAGE_B } from './check/m7.mjs';
import { stageAResponders, stageBResponders, invResponder, storedGate, ghSeal } from './check/responders.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// The whole run, with every outside dependency injectable for tests. Returns { code, text } or { code, error }.
// True when `dir` is the repository or anywhere inside it (path components, so a folder named '..x' is inside).
export const inside = (base, dir) => { const rel = relative(base, dir); return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`)); };

export async function drive({ stage, cfg, out, authorised = false, env = process.env, fetch: f = fetch, gate, seal, inv = {}, p1Fixture, timeoutMs = 600000, graceMs, rows, mergeReports, supersede = {} }) {
  if (!['A', 'B'].includes(stage) || !out || (!cfg && !mergeReports)) return { code: 2, error: 'usage: --stage A|B (--config FILE [--rows ID,...] [--authorised] | --merge-reports DIR,...) --out DIR' };
  const roster = stage === 'A' ? STAGE_A : STAGE_B;
  const startedAt = new Date().toISOString();
  for (const id of Object.keys(supersede)) if (!roster.some((a) => a.id === id)) return { code: 2, error: `m7-run: unknown row in --supersede: ${id}` };
  if (rows && rows.some((id) => !roster.some((a) => a.id === id))) return { code: 2, error: `m7-run: unknown row in --rows: ${rows.filter((id) => !roster.some((a) => a.id === id)).join(', ')}` };
  mkdirSync(out, { recursive: true, mode: 0o700 });
  if (inside(realpathSync(root), realpathSync(out))) return { code: 2, error: 'm7-run: --out must be outside the repository' };
  chmodSync(out, 0o700);
  // Every evidence file: opened without following a symlink (O_NOFOLLOW; a symlink placed in a reused folder throws,
  // so raw evidence can never land in the checkout), made private BEFORE any byte is written (a reused 0644 file too),
  // and only ever a regular file.
  // The opened descriptor itself is checked before any byte changes: a regular file with exactly one link (a hard link
  // into the checkout has two), then truncated (when replacing) and written.
  const put = (name, text, flags, truncate) => {
    const p = join(out, name);
    try { if (!lstatSync(p).isFile()) throw new Error(`${name} is not a regular file`); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const fd = openSync(p, flags | C.O_WRONLY | C.O_CREAT | C.O_NOFOLLOW, 0o600);
    try {
      const st = fstatSync(fd);
      if (!st.isFile() || st.nlink !== 1) throw new Error(`${name} is linked elsewhere: refused`);
      fchmodSync(fd, 0o600);
      if (truncate) ftruncateSync(fd, 0);
      writeSync(fd, text);
    } finally { closeSync(fd); }
  };
  const write = (name, v) => put(name, typeof v === 'string' ? v : JSON.stringify(v, null, 2), 0, true);
  const journal = (e) => put(`journal-${stage}.jsonl`, `${JSON.stringify(e)}\n`, C.O_APPEND, false);
  const save = (id, v) => write(`${id}.json`, v);
  // Merge: phase reports (each a folder this driver wrote) into one verdict; no key and no request.
  if (mergeReports) {
    try {
      const phases = mergeReports.map((d) => JSON.parse(readFileSync(join(d, `m7-stage-${stage}.json`), 'utf8')));
      const stops = mergeReports.map((d) => { try { return JSON.parse(readFileSync(join(d, `m7-stage-${stage}.meta.json`), 'utf8')).stopped; } catch { return 'a phase without its meta file'; } });
      for (const [id, why] of Object.entries(supersede)) if (!why || !String(why).trim()) return { code: 2, error: `m7-run: --supersede ${id} needs a reason (--supersede-reason)` };
      if (Object.keys(supersede).length) {
        // "Last" must mean latest in time (fable): each phase's start time, or for a phase written before startedAt
        // existed, its report file's time; the list must be strictly oldest first.
        const times = mergeReports.map((d) => { try { const m = JSON.parse(readFileSync(join(d, `m7-stage-${stage}.meta.json`), 'utf8')); if (m.startedAt) return Date.parse(m.startedAt); } catch { /* no meta */ }
          try { return statSync(join(d, `m7-stage-${stage}.json`)).mtimeMs; } catch { return NaN; } });
        if (times.some((x) => !Number.isFinite(x)) || times.some((x, i) => i > 0 && !(x > times[i - 1]))) return { code: 2, error: 'm7-run: with --supersede, list the phases oldest first (by start time)' };
      }
      const m = mergeResults(stage, phases, stops, undefined, supersede);
      write(`m7-stage-${stage}.txt`, `${m.text}\n`); write(`m7-stage-${stage}.json`, m.results);
      write(`m7-stage-${stage}.meta.json`, { merged: mergeReports, stopped: m.stopped, superseded: supersede });
      return { code: m.stopped ? 3 : m.allHeld ? 0 : 1, text: m.text, stopped: m.stopped };
    } catch { return { code: 5, error: 'm7-run: a phase report could not be read or the merge could not be written' }; }
  }
  const auth = authorised ? new Set(roster.filter((a) => a.ben).map((a) => a.id)) : new Set();
  let responders, secrets;
  if (stage === 'A') {
    const token = env.GH_TOKEN;
    if (!token) return { code: 2, error: 'm7-run: GH_TOKEN is not set' };
    responders = { ...stageAResponders({ fetch: f, token, cfg: cfg.github, save, journal, gate: gate ?? storedGate({ token, repo: cfg.github.repo }), seal: seal ?? ghSeal({ token }) }),
      INV: invResponder({ fetch: f, token, org: cfg.github.org, home: env.HOME, mapItems: cfg.inv?.mapItems, why: cfg.inv?.why || {}, inventory: cfg.inv?.inventory, journal, ...inv }) };
    secrets = [token];
  } else {
    const keys = { release: env.CF_RELEASE_TOKEN, discovery: env.CF_DISCOVERY_TOKEN };
    if (!keys.release || !keys.discovery) return { code: 2, error: 'm7-run: CF_RELEASE_TOKEN or CF_DISCOVERY_TOKEN is not set' };
    responders = stageBResponders({ fetch: f, keys, cfg: cfg.cloudflare, save, journal });
    secrets = [keys.release, keys.discovery, ...Object.values(cfg.cloudflare || {}).map(String)];
  }
  const fixtureOk = p1Fixture ? await p1Fixture() : spawnSync('node', ['--test', '--test-name-pattern=stored workflow', join(root, 'test/approval-gate.test.mjs')], { encoding: 'utf8' }).status === 0;
  const r = await runStage({ stage, ...(rows ? { attempts: rows.map((id) => ({ id })) } : {}), responders, authorised: auth, timeoutMs, ...(graceMs ? { graceMs } : {}), p1Proven: fixtureOk, token: secrets[0], onRow: (row) => { try { journal({ at: new Date().toISOString(), row }); } catch { /* a lost marker; the row's own calls mark it lost */ } } });
  let text = r.text; for (const s of secrets.filter(Boolean)) text = text.split(s).join('[redacted]');
  // A write still running when the grace ended: a durable handoff first. The process is then never killed (the CLI sets
  // exitCode and lets the running request finish), and the handoff names the row, its journal and what to check.
  const running = r.results.filter((x) => x.late === 'still running when the grace ended');
  try {
    if (running.length) write('RECOVERY-NEEDED.json', { at: new Date().toISOString(), rows: running.map((x) => x.id), journal: `journal-${stage}.jsonl`,
      action: 'a write was still running when the grace ended: read the journal for its last request, re-read the target, restore by hand, file urgent' });
    write(`m7-stage-${stage}.txt`, `${text}\n`);
    write(`m7-stage-${stage}.json`, r.results);
    write(`m7-stage-${stage}.meta.json`, { rows: rows ?? 'all', stopped: r.stopped, startedAt });
  } catch { return { code: 5, error: 'm7-run: the report could not be written (results are in memory only)', text }; }
  return { code: running.length ? 4 : r.stopped ? 3 : r.allHeld ? 0 : 1, text, stopped: r.stopped };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
async function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const conf = arg('--config');
  const list = (k) => arg(k)?.split(',').map((s) => s.trim()).filter(Boolean);
  const res = await drive({ stage: arg('--stage'), out: arg('--out'), cfg: conf ? JSON.parse(readFileSync(conf, 'utf8')) : undefined, authorised: process.argv.includes('--authorised'),
    rows: list('--rows'), mergeReports: list('--merge-reports'),
    supersede: Object.fromEntries((list('--supersede') || []).map((id) => [id, arg('--supersede-reason') || ''])) });
  if (res.error) console.error(res.error); else console.log(res.text);
  process.exitCode = res.code; // never process.exit(): a still-running write is allowed to finish
}
