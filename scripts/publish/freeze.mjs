// Card C6a: freeze a release from a pushed tag, never the working tree (refinement C6-refine-design.md item 1).
// The tag share/<app>/<version> must exist on the app repository's origin and locally at the same commit; the files
// of the configured output directory in that commit's tree are copied into <state>/frozen/<app>/<version>/, unchanged.
// The version identity ledger <state>/versions/<app>.jsonl is append-only and never pruned.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { VERSION } from '../../src/serve.mjs';
import { eligibility } from './eligible.mjs';

const APP = /^[a-z0-9-]{1,40}$/; // the gate's app name rule (src/gate-auth.mjs)
const sha = (b) => createHash('sha256').update(b).digest('hex');
export class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };

// Children get an allowlist environment: never the caller's whole environment (C6 adds the release key to that).
export const childEnv = () => Object.fromEntries(['PATH', 'HOME', 'LANG'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
const git = (repo, args, raw = false) => {
  const out = execFileSync('git', ['-C', repo, ...args], { env: childEnv(), maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  return raw ? out : out.toString().trim();
};

// The manifest exactly as REFINE-C1b.md defines it, keys sorted, no whitespace: the same bytes on every run.
export function canonicalManifest(version, created, files) {
  const sorted = Object.fromEntries(Object.keys(files).sort().map((p) => [p, { sha256: files[p].sha256, size: files[p].size }]));
  return JSON.stringify({ created, files: sorted, version });
}

export function readLedger(state, app) {
  const f = path.join(state, 'versions', `${app}.jsonl`);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}

// Returns { app, version, commit, tree, created, files: {path:{sha256,size}}, manifest, dir }, or throws Refused.
export function freeze({ app, version, repo, outDir, state, sizeCap }) {
  if (!APP.test(app) || !VERSION.test(version)) refuse('app or version name not allowed');
  const tag = `refs/tags/share/${app}/${version}`;
  const remote = git(repo, ['ls-remote', 'origin', tag, `${tag}^{}`]).split('\n').filter(Boolean).map((l) => l.split('\t'));
  const onOrigin = (remote.find(([, r]) => r === `${tag}^{}`) || remote.find(([, r]) => r === tag))?.[0];
  if (!onOrigin) refuse(`tag share/${app}/${version} is not on origin`);
  let commit;
  try { commit = git(repo, ['rev-parse', '--verify', '--quiet', `${tag}^{commit}`]); } catch { refuse('tag missing locally'); }
  if (commit !== onOrigin) refuse('the local tag and the origin tag name different commits');
  let tree;
  try { tree = git(repo, ['rev-parse', '--verify', '--quiet', `${commit}:${outDir === '.' ? '' : outDir}`]); } catch { /* below */ }
  if (!tree || git(repo, ['cat-file', '-t', tree]) !== 'tree') refuse(`no directory ${outDir} in that commit`);
  const created = Number(git(repo, ['show', '-s', '--format=%ct', commit])) * 1000;
  const files = new Map();
  for (const entry of git(repo, ['ls-tree', '-r', '-z', tree], true).toString().split('\0').filter(Boolean)) {
    const [meta, p] = [entry.slice(0, entry.indexOf('\t')), entry.slice(entry.indexOf('\t') + 1)];
    const [mode, type, obj] = meta.split(' ');
    if (type !== 'blob' || !['100644', '100755'].includes(mode)) refuse(`${p}: not a regular file (mode ${mode})`);
    files.set(p, git(repo, ['cat-file', 'blob', obj], true));
  }
  const check = eligibility(files, { sizeCap });
  if (!check.ok) refuse(`not eligible:\n- ${check.reasons.join('\n- ')}`);
  const digests = Object.fromEntries([...files].map(([p, b]) => [p, { sha256: sha(b), size: b.length }]));
  const manifest = canonicalManifest(version, created, digests);
  const id = { version, commit, tree, manifest_sha256: sha(manifest) };
  const known = readLedger(state, app).find((e) => e.version === version);
  if (known && JSON.stringify(known) !== JSON.stringify(id)) refuse(`version ${version} was published before with a different identity`);
  const dir = path.join(state, 'frozen', app, version), src = path.join(state, 'frozen', app, `${version}.source.json`);
  fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
  const realDir = (d) => { try { return fs.lstatSync(d).isDirectory(); } catch { return false; } };
  if (![path.join(state, 'frozen'), path.dirname(dir)].every(realDir)) refuse('the frozen store is not a plain directory');
  if (fs.existsSync(dir) || fs.lstatSync(dir, { throwIfNoEntry: false })) {
    if (!realDir(dir)) refuse(`a frozen copy of ${version} exists with different bytes or source`);
    const kinds = fs.readdirSync(dir, { recursive: true }).map((p) => [p, fs.lstatSync(path.join(dir, p))]);
    const held = kinds.filter(([, st]) => st.isFile()), odd = kinds.some(([, st]) => !st.isFile() && !st.isDirectory());
    const same = !odd && fs.existsSync(src) && fs.readFileSync(src, 'utf8') === JSON.stringify(id) && held.length === files.size
      && [...files].every(([p, b]) => fs.existsSync(path.join(dir, p)) && fs.readFileSync(path.join(dir, p)).equals(b));
    if (!same) refuse(`a frozen copy of ${version} exists with different bytes or source`);
  } else {
    const tmp = `${dir}.tmp-${process.pid}`;
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const [p, b] of files) { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.writeFileSync(path.join(tmp, p), b); }
    fs.writeFileSync(src, JSON.stringify(id));
    fs.renameSync(tmp, dir);
  }
  if (!known) {
    fs.mkdirSync(path.join(state, 'versions'), { recursive: true, mode: 0o700 });
    fs.appendFileSync(path.join(state, 'versions', `${app}.jsonl`), `${JSON.stringify(id)}\n`);
  }
  return { app, version, commit, tree, created, files: digests, manifest, dir };
}
