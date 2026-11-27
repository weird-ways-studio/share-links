// Card C2: the history scan refuses each planted case and passes a clean repo (REFINE-C2.md item 6). Scratch repos
// are built with git plumbing (hash-object, mktree, commit-tree), so no hook is involved. Planted values are built
// in code so this file itself carries none of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan, IDENTITY } from '../scripts/history-scan.mjs';

const SCRIPT = new URL('../scripts/history-scan.mjs', import.meta.url).pathname;
const ME = { name: 'weird-ways', email: 'weird.ways@proton.me' };
const OTHER = { name: 'someone', email: ['someone', 'example.org'].join('@') };
const SECRET = 'gh' + 'p_' + 'A1b2'.repeat(9);
const DENIED = 'zz-denied-literal';
const UUID = ['1234abcd', '12ab', '4cde', '8f01', '1234567890ab'].join('-');
const WORKERS = ['some-name', 'workers', 'dev'].join('.');

function rules(dir, { deny = `# comment\n${DENIED}\n`, patterns = 'GitHub token|gh[pousr]_[A-Za-z0-9]{36}\n' } = {}) {
  const d = join(dir, 'deny.txt'), p = join(dir, 'patterns.txt');
  writeFileSync(d, deny); writeFileSync(p, patterns);
  return { denyFile: d, patternsFile: p };
}
// files: {path: string|Buffer}; returns the repo dir with refs/heads/main.
function repo({ files = { 'README.md': 'hello\n' }, author = ME, committer = ME, message = 'first\n', rawCommit } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'scan-'));
  const git = (args, input, env = {}) => execFileSync('git', ['-C', join(dir, 'r'), ...args],
    { input, env: { ...process.env, ...env } }).toString().trim();
  execFileSync('git', ['init', '-q', join(dir, 'r')]);
  const entries = Object.entries(files).map(([p, c]) => `100644 blob ${git(['hash-object', '-w', '--stdin'], c)}\t${p}`);
  const tree = git(['mktree'], entries.join('\n') + '\n');
  const commit = rawCommit ? git(['hash-object', '-t', 'commit', '-w', '--stdin'], rawCommit(tree))
    : git(['commit-tree', tree], message, { GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email,
      GIT_COMMITTER_NAME: committer.name, GIT_COMMITTER_EMAIL: committer.email });
  git(['update-ref', 'refs/heads/main', commit]);
  return { dir, path: join(dir, 'r'), git };
}
const run = (r, opts = {}, refs = ['refs/heads/main']) => scan({ repo: r.path, refs, ...rules(r.dir, opts) });
const fails = (r, re, opts) => { const { found } = run(r, opts); assert.ok(found.some((f) => re.test(f)), `expected ${re}, got ${JSON.stringify(found)}`); return found; };

test('a clean repo passes', () => {
  const r = repo({ files: { 'a.md': 'Contact weird.ways@proton.me; CODEOWNERS uses @benculbert.\n', 'net.md': 'range 100.64.0.0/10\n' } });
  assert.deepEqual(run(r).found, []);
});

test('refused: a personal author or committer identity', () => {
  fails(repo({ author: OTHER }), /author is not/);
  fails(repo({ committer: OTHER }), /committer is not/);
  fails(repo({ author: { name: 'benculbert', email: ME.email } }), /author is not/); // name must match too
  assert.equal(IDENTITY, 'weird-ways <weird.ways@proton.me>');
});

test('refused: an email address in a blob, a binary blob, a file name or a commit message', () => {
  fails(repo({ files: { 'a.txt': `mail ${OTHER.email}\n` } }), /email address at blob \w+ a\.txt:1/);
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(`x ${OTHER.email}`, 'utf16le')]);
  fails(repo({ files: { 'b.bin': utf16 } }), /email address at blob \w+ b\.bin/);
  const f = fails(repo({ files: { [`${OTHER.email}.txt`]: 'x\n' } }), /email address at tree \w+ entry \.\.\./);
  assert.ok(f.every((x) => !x.includes(OTHER.email)));
  fails(repo({ message: `fix\n\nThanks ${OTHER.email}\n` }), /email address at commit \w+ line 7/);
});

test('refused: a secret, a denied literal in any case, a uuid, a workers.dev name, a tailnet address', () => {
  fails(repo({ files: { 'k.js': `const t = '${SECRET}';\n` } }), /secret: GitHub token at blob/);
  fails(repo({ files: { 'd.md': `see ${DENIED.toUpperCase()}\n` } }), /denied identifier #1 at blob/);
  fails(repo({ files: { 'u.json': `{"id":"${UUID}"}\n` } }), /uuid at blob/);
  fails(repo({ files: { 'w.md': `at ${WORKERS}\n` } }), /workers-dev hostname at blob/);
  fails(repo({ files: { 'i.md': `host ${[100, 101, 1, 2].join('.')}\n` } }), /tailnet address at blob/);
  fails(repo({ files: { 'h.md': `${'ab'.repeat(16)}\n` } }), /32-hex id at blob/);
  fails(repo({ files: { 'c.md': `host ${[100, 101, 1, 2].join('.')}/32 and range ${[100, 64, 0, 0].join('.')}/10\n` } }), /tailnet address at blob/);
  assert.deepEqual(run(repo({ files: { 'r.md': `range ${[100, 64, 0, 0].join('.')}/10 only\n` } })).found, []);
  const range = `${[100, 64, 0, 0].join('.')}/10`;
  fails(repo({ files: { 'x.md': `${range}0 and ${range}.5\n` } }), /tailnet address at blob/); // longer tokens
  fails(repo({ files: { 'y.md': `named ${range}\n` } }), /denied identifier #2 at blob/, { deny: `${DENIED}\n${range}\n` });
});

test('refused: a signature header, a tag, a missing ref', () => {
  const raw = (tree) => `tree ${tree}\nauthor ${IDENTITY} 1700000000 +0000\ncommitter ${IDENTITY} 1700000000 +0000\n`
    + 'gpgsig -----BEGIN PGP SIGNATURE-----\n -----END PGP SIGNATURE-----\n\nsigned\n';
  fails(repo({ rawCommit: raw }), /signature or merge tag header/);
  const extra = (tree) => `tree ${tree}\nauthor ${IDENTITY} 1700000000 +0000\ncommitter ${IDENTITY} 1700000000 +0000\n`
    + `encoding ${DENIED}\n\nplain\n`;
  fails(repo({ rawCommit: extra }), /denied identifier #1 at commit \w+ line 4/);
  const r = repo(); r.git(['tag', 'v1', 'refs/heads/main']);
  fails(r, /a tag exists/);
  assert.throws(() => run(repo(), {}, ['refs/heads/nope']), /does not exist/);
});

test('fails closed: missing or empty deny list or secret patterns, no refs', () => {
  assert.throws(() => run(repo(), { deny: '# only a comment\n' }), /deny list missing or empty/);
  assert.throws(() => run(repo(), { patterns: '' }), /secret patterns missing or empty/);
  assert.throws(() => run(repo(), {}, []), /name the refs/);
});

test('the command line exits 1 and never prints a planted value', () => {
  const r = repo({ author: OTHER, files: { [`${DENIED}.md`]: `${SECRET} ${OTHER.email} ${UUID}\n` }, message: `m ${DENIED}\n` });
  const { denyFile, patternsFile } = rules(r.dir);
  let out = '', code = 0;
  try { execFileSync('node', [SCRIPT, '--repo', r.path, '--deny', denyFile, '--patterns', patternsFile, 'refs/heads/main']); }
  catch (e) { out = e.stdout.toString(); code = e.status; }
  assert.equal(code, 1);
  assert.match(out, /FAIL \(\d+\)/);
  for (const v of [SECRET, OTHER.email, UUID, DENIED, 'someone']) assert.equal(out.toLowerCase().includes(v.toLowerCase()), false, v);
  const named = repo(); named.git(['branch', DENIED, 'refs/heads/main']);
  const nd = rules(named.dir);
  try { execFileSync('node', [SCRIPT, '--repo', named.path, '--deny', nd.denyFile, '--patterns', nd.patternsFile, `refs/heads/${DENIED}`]); assert.fail('ref'); }
  catch (e) { const o = e.stdout.toString(); assert.match(o, /denied identifier #1 at ref name/); assert.equal(o.includes(DENIED), false, o); }
  const clean = repo();
  const ok = execFileSync('node', [SCRIPT, '--repo', clean.path, ...['--deny', rules(clean.dir).denyFile, '--patterns', rules(clean.dir).patternsFile], 'refs/heads/main']).toString();
  assert.match(ok, /PASS/);
});
