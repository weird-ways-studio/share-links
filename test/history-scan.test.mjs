// Card C2: the history scan refuses each planted case and passes a clean repo (REFINE-C2.md item 6). Scratch repos
// are built with git plumbing (hash-object, mktree, commit-tree), so no hook is involved. Planted values are built
// in code so this file itself carries none of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan, IDENTITY, BEN_NOREPLY, GITHUB_COMMITTER } from '../scripts/history-scan.mjs';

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

// Plan ac2d3da0 v5 2.5.8: commits GitHub itself makes for benculbert (web edit, web merge). Raw commits are built by
// hand; `signature` stands in for GitHub's GraphQL answer, so each case says what GitHub would report.
const GH = GITHUB_COMMITTER, BEN = `Ben <${BEN_NOREPLY}>`;
const SIG = 'gpgsig -----BEGIN PGP SIGNATURE-----\n \n wsBcBAABCAAQBQJnZm9vCRBK7hj4Ov3rIwAA\n -----END PGP SIGNATURE-----\n';
function ghRepo({ author = BEN, committer = GH, parents = 1, sig = SIG, message = 'Create deploy.yml\n', files } = {}) {
  const base = repo({ files: files ?? { 'README.md': 'hello\n' } });
  const tree = base.git(['rev-parse', 'refs/heads/main^{tree}']);
  const ps = [base.git(['rev-parse', 'refs/heads/main'])];
  for (let i = 1; i < parents; i++) ps.push(base.git(['commit-tree', tree, '-p', ps[0], '-m', `side ${i}`], undefined,
    { GIT_AUTHOR_NAME: ME.name, GIT_AUTHOR_EMAIL: ME.email, GIT_COMMITTER_NAME: ME.name, GIT_COMMITTER_EMAIL: ME.email }));
  const raw = `tree ${tree}\n${ps.map((p) => `parent ${p}\n`).join('')}author ${author} 1700000000 +0000\n`
    + `committer ${committer} 1700000000 +0000\n${sig}\n${message}`;
  const id = base.git(['hash-object', '-t', 'commit', '-w', '--stdin'], raw);
  base.git(['update-ref', 'refs/heads/main', id]);
  return { ...base, id };
}
const GOOD = { isValid: true, wasSignedByGitHub: true };
const ghRun = (r, answer = GOOD, opts = {}) => { const asked = []; const res = scan({ repo: r.path, refs: ['refs/heads/main'], ...rules(r.dir, opts),
  signature: (oid) => { asked.push(oid); return typeof answer === 'function' ? answer(oid) : answer; } }); return { ...res, asked }; };
const ghFails = (r, re, answer, opts) => { const { found } = ghRun(r, answer, opts); assert.ok(found.some((f) => re.test(f)), `expected ${re}, got ${JSON.stringify(found)}`); };

test('expected: a GitHub web edit and a web merge with GitHub\'s own valid signature are listed, not failed', () => {
  const edit = ghRepo(), e = ghRun(edit);
  assert.deepEqual(e.found, []);
  assert.deepEqual(e.asked, [edit.id]); // asked about that exact commit id, and only it
  assert.ok(e.expected.length === 1 && /expected GitHub commit \(web edit\)/.test(e.expected[0]));
  const merge = ghRepo({ parents: 2, message: 'Merge pull request #2 from weird-ways-studio/c2-pr\n\nC2\n' }), m = ghRun(merge);
  assert.deepEqual(m.found, []);
  assert.match(m.expected[0], /\(web merge\)/);
  assert.equal(BEN_NOREPLY, ['7467063+benculbert', 'users.noreply.github.com'].join('@'));
  assert.equal(GH, `GitHub <${['noreply', 'github.com'].join('@')}>`);
});

test('refused: GitHub evidence missing, invalid, or not GitHub\'s own signature', () => {
  ghFails(ghRepo(), /without GitHub's own valid signature/, null); // not on GitHub, unreadable, or a local signature
  ghFails(ghRepo(), /author is not/, null);
  ghFails(ghRepo(), /signature or merge tag header/, null);
  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: false, wasSignedByGitHub: true });
  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: true, wasSignedByGitHub: false });
  ghFails(ghRepo(), /without GitHub's own valid signature/, { isValid: 'true', wasSignedByGitHub: 'true' });
  ghFails(ghRepo(), /without GitHub's own valid signature/, () => { throw new Error('network'); });
});

test('refused: the wrong identities, whatever GitHub says about the signature', () => {
  const personal = `Ben <${['someone', 'example.org'].join('@')}>`;
  ghFails(ghRepo({ author: personal }), /author is not/); // personal email, GitHub committer, valid signature
  ghFails(ghRepo({ author: personal }), /email address at commit/);
  ghFails(ghRepo({ author: `Ben <${['8888888+someoneelse', 'users.noreply.github.com'].join('@')}>` }), /author is not/);
  ghFails(ghRepo({ author: `Ben <x${BEN_NOREPLY}>` }), /author is not/); // exact string, not a pattern
  ghFails(ghRepo({ author: IDENTITY }), /signature or merge tag header/); // GitHub committer, non-Ben author
  ghFails(ghRepo({ committer: `Github <${['noreply', 'github.com'].join('@')}>` }), /committer is not/);
  ghFails(ghRepo({ committer: IDENTITY }), /signature or merge tag header/);
  ghFails(ghRepo({ author: `${['someone', 'example.org'].join('@')} <${BEN_NOREPLY}>` }), /email address at commit \w+ line 3/); // other address in the name
});

test('refused: the wrong shape -- three parents, no parent, no or extra signature headers', () => {
  ghFails(ghRepo({ parents: 3 }), /author is not/);
  const bare = repo(); const tree = bare.git(['rev-parse', 'refs/heads/main^{tree}']);
  bare.git(['update-ref', 'refs/heads/main', bare.git(['hash-object', '-t', 'commit', '-w', '--stdin'],
    `tree ${tree}\nauthor ${BEN} 1700000000 +0000\ncommitter ${GH} 1700000000 +0000\n${SIG}\nroot\n`)]);
  ghFails(bare, /author is not/);
  ghFails(ghRepo({ sig: '' }), /author is not/);
  ghFails(ghRepo({ sig: SIG.replace('gpgsig ', 'gpgsig-sha256 ') }), /signature or merge tag header/);
  ghFails(ghRepo({ sig: SIG + 'mergetag object 0\n' }), /signature or merge tag header/);
});

test('refused: an exempt commit never exempts content', () => {
  ghFails(ghRepo({ message: `Create deploy.yml\n\n${SECRET}\n` }), /secret: GitHub token at commit/);
  ghFails(ghRepo({ message: `Create ${DENIED}\n` }), /denied identifier #1 at commit/);
  ghFails(ghRepo({ message: `Create\n\nCo-authored-by: x <${BEN_NOREPLY}>\n` }), /email address at commit/); // allowed only on the author line
  ghFails(ghRepo({ message: `Create\n\nfrom ${['noreply', 'github.com'].join('@')}\n` }), /email address at commit/);
  ghFails(ghRepo({ files: { 'a.md': `see ${UUID}\n` } }), /uuid at blob/);
  ghFails(ghRepo({ author: `${DENIED} <${BEN_NOREPLY}>` }), /denied identifier #1 at commit \w+ line 3/);
});

test('refused: a deny rule or secret pattern matching inside either allowed address still fires (Codex r1 #1)', () => {
  ghFails(ghRepo(), /denied identifier #1 at commit \w+ line 3/, GOOD, { deny: `${BEN_NOREPLY.split('@')[0]}\n` });
  ghFails(ghRepo(), /denied identifier #1 at commit \w+ line 4/, GOOD, { deny: `${['noreply', 'github'].join('@')}\n` });
  ghFails(ghRepo(), /secret: planted at commit \w+ line 3/, GOOD, { patterns: 'planted|benculbert@users\n' });
  ghFails(ghRepo(), /secret: planted at commit \w+ line 4/, GOOD, { patterns: 'planted|noreply@github\n' });
  ghFails(ghRepo({ author: `${BEN_NOREPLY} <${BEN_NOREPLY}>` }), /email address at commit \w+ line 3/); // only the bracketed one
  assert.deepEqual(ghRun(ghRepo()).found, []); // and with ordinary rules the same commit passes
});

// RCA 9eb56fd4: a GitHub web merge made by the agents' account fails unless its exact id is in the accepted list
// (only a40b5b1, pull request #3), so the daily scan sees any other agent merge.
test('refused: an agent-made GitHub web merge whose id is not accepted; the list holds only a40b5b1', async () => {
  const { ACCEPTED_AGENT_MERGES } = await import('../scripts/history-scan.mjs');
  assert.deepEqual(ACCEPTED_AGENT_MERGES, ['a40b5b1c07f601925afced9275700eba4f348925']);
  ghFails(ghRepo({ author: IDENTITY, parents: 2, message: 'Merge pull request #9 from weird-ways-studio/x\n' }), /committer is not/);
  ghFails(ghRepo({ author: IDENTITY, parents: 2 }), /signature or merge tag header/);
});
