// Card C6a: freeze from a pushed tag (C6-refine-design.md item 1), against throwaway local git repositories.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freeze, readLedger, canonicalManifest, childEnv, Refused } from '../scripts/publish/freeze.mjs';

const sh = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', ...a], { cwd, stdio: 'pipe' }).toString().trim();
let root, repo, state;
const write = (rel, data) => { fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true }); fs.writeFileSync(path.join(repo, rel), data); };
const commitAll = (msg) => { sh(repo, 'add', '-A'); sh(repo, 'commit', '-q', '-m', msg); return sh(repo, 'rev-parse', 'HEAD'); };
const tag = (v, { push = true, force = false } = {}) => {
  sh(repo, 'tag', ...(force ? ['-f'] : []), '-a', '-m', v, `share/hello/${v}`);
  if (push) sh(repo, 'push', '-q', ...(force ? ['-f'] : []), 'origin', `refs/tags/share/hello/${v}`);
};
const run = (v, extra = {}) => freeze({ app: 'hello', version: v, repo, outDir: 'dist', state, ...extra });
const refuses = (fn, re) => assert.throws(fn, (e) => e instanceof Refused && re.test(e.message), `expected Refused ${re}`);

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'c6a-'));
  sh(root, 'init', '-q', '--bare', 'origin.git');
  repo = path.join(root, 'app'); state = path.join(root, 'state');
  sh(root, 'clone', '-q', path.join(root, 'origin.git'), 'app');
  write('dist/index.html', '<!doctype html><script src="app.js"></script>');
  write('dist/app.js', 'document.title = "hello"');
  write('dist/img/dot.png', 'PNG');
  write('src/notes.txt', 'not part of the release');
  commitAll('v1'); sh(repo, 'push', '-q', 'origin', 'HEAD:main');
});

test('freezes exactly the tagged output directory, records the identity once, and is idempotent', () => {
  tag('1');
  const r = run('1');
  assert.deepEqual(Object.keys(r.files).sort(), ['app.js', 'img/dot.png', 'index.html']);
  assert.equal(r.files['app.js'].sha256, createHash('sha256').update('document.title = "hello"').digest('hex'));
  assert.equal(fs.readFileSync(path.join(state, 'frozen/hello/1/img/dot.png'), 'utf8'), 'PNG');
  assert.equal(r.manifest, canonicalManifest('1', r.created, r.files));
  assert.ok(JSON.parse(r.manifest).created > 0 && r.created % 1000 === 0);
  const again = run('1');
  assert.equal(again.manifest, r.manifest);
  assert.equal(readLedger(state, 'hello').length, 1);
  assert.deepEqual(readLedger(state, 'hello')[0], { version: '1', commit: r.commit, tree: r.tree, manifest_sha256: createHash('sha256').update(r.manifest).digest('hex') });
});

test('a dirty or later working tree changes nothing: the commit is read, not the checkout', () => {
  tag('1');
  write('dist/app.js', 'EVIL'); write('dist/extra.js', 'x');
  const r = run('1');
  assert.equal(fs.readFileSync(path.join(state, 'frozen/hello/1/app.js'), 'utf8'), 'document.title = "hello"');
  assert.equal(r.files['extra.js'], undefined);
});

test('the canonical manifest has sorted keys and no whitespace', () => {
  assert.equal(canonicalManifest('v', 5, { 'b.js': { size: 1, sha256: 'bb' }, 'a.js': { sha256: 'aa', size: 2, x: 1 } }),
    '{"created":5,"files":{"a.js":{"sha256":"aa","size":2},"b.js":{"sha256":"bb","size":1}},"version":"v"}');
});

test('refused: a tag only local, a tag not anywhere, names the gate cannot serve', () => {
  tag('1', { push: false });
  refuses(() => run('1'), /is not on origin/);
  refuses(() => run('2'), /is not on origin/);
  refuses(() => freeze({ app: 'Hello', version: '1', repo, outDir: 'dist', state }), /name not allowed/);
  refuses(() => freeze({ app: 'hello', version: '../1', repo, outDir: 'dist', state }), /name not allowed/);
  assert.equal(readLedger(state, 'hello').length, 0);
});

test('refused: local and origin tags naming different commits', () => {
  tag('1');
  write('dist/app.js', 'changed'); commitAll('v1b');
  tag('1', { push: false, force: true });
  refuses(() => run('1'), /different commits/);
});

test('refused: a moved tag, even after the frozen copy is pruned (the ledger is never pruned)', () => {
  tag('1'); run('1');
  fs.rmSync(path.join(state, 'frozen'), { recursive: true });
  write('dist/app.js', 'changed'); commitAll('v1b'); tag('1', { force: true });
  refuses(() => run('1'), /published before with a different identity/);
});

test('refused: a frozen copy altered on disk', () => {
  tag('1'); run('1');
  fs.writeFileSync(path.join(state, 'frozen/hello/1/app.js'), 'tampered');
  refuses(() => run('1'), /frozen copy of 1 exists with different bytes/);
  fs.writeFileSync(path.join(state, 'frozen/hello/1/app.js'), 'document.title = "hello"');
  fs.writeFileSync(path.join(state, 'frozen/hello/1/planted.js'), 'x');
  refuses(() => run('1'), /different bytes or source/);
  fs.rmSync(path.join(state, 'frozen/hello/1/planted.js'));
  run('1'); // restored: accepted again
  const outside = path.join(root, 'same-bytes.js');
  fs.writeFileSync(outside, 'document.title = "hello"');
  fs.rmSync(path.join(state, 'frozen/hello/1/app.js'));
  fs.symlinkSync(outside, path.join(state, 'frozen/hello/1/app.js')); // identical bytes today, a symlink all the same
  refuses(() => run('1'), /different bytes or source/);
  fs.writeFileSync(path.join(state, 'frozen/hello/1/pad.js'), 'x'); // a planted file making the regular-file count match
  refuses(() => run('1'), /different bytes or source/);
  fs.rmSync(path.join(state, 'frozen/hello/1'), { recursive: true }); run('1'); // rebuilt from git
  const moved = path.join(root, 'moved-copy');
  fs.renameSync(path.join(state, 'frozen/hello/1'), moved);
  fs.symlinkSync(moved, path.join(state, 'frozen/hello/1')); // the whole frozen directory replaced by a link to an intact copy
  refuses(() => run('1'), /different bytes or source/);
  fs.rmSync(path.join(state, 'frozen/hello/1'));
  fs.renameSync(path.join(state, 'frozen/hello'), path.join(root, 'moved-app'));
  fs.symlinkSync(path.join(root, 'moved-app'), path.join(state, 'frozen/hello'));
  refuses(() => run('1'), /not a plain directory/);
});

test('refused: an ineligible release, with its reasons, and nothing frozen or recorded', () => {
  write('dist/index.html', '<script src="/app.js"></script>'); commitAll('bad'); tag('1');
  refuses(() => run('1'), /not eligible:[\s\S]*root-relative/);
  assert.equal(fs.existsSync(path.join(state, 'frozen/hello/1')), false);
  assert.equal(readLedger(state, 'hello').length, 0);
});

test('refused: a symlink in the output directory; a missing output directory', () => {
  fs.symlinkSync('/etc/passwd', path.join(repo, 'dist/link.txt')); commitAll('link'); tag('1');
  refuses(() => run('1'), /link\.txt: not a regular file \(mode 120000\)/);
  tag('2');
  refuses(() => run('2', { outDir: 'nope' }), /no directory nope/);
});

test('git children never inherit the caller environment beyond PATH, HOME and LANG', () => {
  process.env.CF_RELEASE_TOKEN = 'planted-secret';
  try {
    assert.equal(Object.keys(childEnv()).every((k) => ['PATH', 'HOME', 'LANG'].includes(k)), true);
    assert.equal(JSON.stringify(childEnv()).includes('planted-secret'), false);
  } finally { delete process.env.CF_RELEASE_TOKEN; }
});

test('the command line refuses with exit 2 and prints no stack', () => {
  const cli = path.join(import.meta.dirname, '../scripts/publish.mjs');
  const cfg = path.join(root, 'cfg.json');
  fs.writeFileSync(cfg, JSON.stringify({ state, apps: { hello: { repo, outDir: 'dist' } } }), { mode: 0o600 });
  const go = (...a) => { try { return { code: 0, out: execFileSync('node', [cli, ...a], { env: { ...childEnv(), SHARE_PUBLISH_CONFIG: cfg }, stdio: 'pipe' }).toString() }; } catch (e) { return { code: e.status, out: `${e.stdout}${e.stderr}` }; } };
  let r = go('freeze', 'hello', '1');
  assert.equal(r.code, 2); assert.match(r.out, /^REFUSED: tag share\/hello\/1 is not on origin/);
  tag('1');
  r = go('freeze', 'hello', '1');
  assert.equal(r.code, 0); assert.match(r.out, /^FROZEN hello 1: 3 files, commit [0-9a-f]{12}, eligible/);
  assert.equal(go('upload', 'hello', '1').code, 2);
  assert.equal(go('freeze', 'nope', '1').code, 2);
});
