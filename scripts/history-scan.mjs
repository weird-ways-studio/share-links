// Card C2: scans exactly what a push of the given refs publishes (REFINE-C2.md item 6) and fails on any personal
// identity, email address, secret, denied studio identifier or identifier shape. Covers every commit's headers and
// message (scanned as text, plus the identity and signature checks), every tree entry name, every blob (binary read as bytes, NULs dropped) and the ref names, in the full
// object closure of the refs. Refuses if any tag exists (tags are never pushed and would carry old history).
// Output names the rule, object and line, never the matched text. Missing or empty rule files fail closed.
// Expected GitHub commits (plan ac2d3da0 v5 2.5.8): a commit GitHub itself made for benculbert (a web edit, one
// parent, or a web merge, two parents) is listed as expected, not failed, only when its author email is exactly
// benculbert's no-reply address, its committer is exactly `GitHub` with GitHub's no-reply address, it has exactly one author
// and one committer line, no signature header but one `gpgsig`, and GitHub's GraphQL API reports for that exact
// commit id `signature.isValid` and `signature.wasSignedByGitHub` both true. Missing or unreadable evidence fails
// closed. Every content rule still runs on the whole, untouched commit; only the email-address rule skips those two
// exact addresses at their positions on those two lines, and the signature header is allowed. "web edit" and "web
// merge" name the parent count only: GitHub's signature shows GitHub made the commit, not that Ben was at a browser.
// Usage: node scripts/history-scan.mjs [--repo DIR] [--deny FILE] [--patterns FILE] [--github OWNER/NAME] REF...
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const IDENTITY = 'weird-ways <weird.ways@proton.me>';
export const ALLOWED_EMAILS = ['weird.ways@proton.me', 'noreply@anthropic.com'];
// Built from parts so this file's own text never carries the addresses (the scan reads every blob).
// benculbert's id 7467063 was read once from GitHub's user API (`gh api users/benculbert`), 2026-11-27.
export const BEN_NOREPLY = ['7467063+benculbert', 'users.noreply.github.com'].join('@');
export const GITHUB_COMMITTER = `GitHub <${['noreply', 'github.com'].join('@')}>`;
// GitHub web merges made by the agents' account and accepted by Ben as history (exact ids, never a pattern): any
// other agent merge still fails the scan, which is how the daily checker sees one. a40b5b1: pull request #3, merged
// by weird-ways on 2026-11-28 (RCA 9eb56fd4); accepted when Ben's plan v5.1 anchor change merges (section 12).
export const ACCEPTED_AGENT_MERGES = ['a40b5b1c07f601925afced9275700eba4f348925'];
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
export const SHAPES = [
  ['32-hex id', /\b[0-9a-f]{32}\b/gi],
  ['uuid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi],
  ['workers-dev hostname', /\b[a-z0-9-]+\.workers\.dev\b/gi],
  ['tailnet hostname', /\b[a-z0-9-]+\.ts\.net\b/gi],
  ['tailnet address', /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/g],
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function loadRules(denyFile, patternsFile) {
  const lines = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : []);
  const deny = lines(denyFile), pats = lines(patternsFile).filter((l) => l.includes('|'));
  if (!deny.length) throw new Error('deny list missing or empty');
  if (!pats.length) throw new Error('secret patterns missing or empty');
  const rules = pats.map((l) => [`secret: ${l.slice(0, l.indexOf('|'))}`, new RegExp(l.slice(l.indexOf('|') + 1).replaceAll('[[:space:]]', '\\s'), 'g')]);
  rules.push(...deny.map((d, i) => [`denied identifier #${i + 1}`, new RegExp(esc(d), 'gi')]), ...SHAPES);
  return rules;
}

// Every rule hit in one text: [rule, line]. Emails outside the allow list are a rule of their own.
// The one exempt text, for the tailnet-address rule only, is the range's own name `100.64.0.0/10` standing alone;
// any other address in the range (or that name inside a longer token) is a finding, and every other rule sees it.
const RANGE_NAME = /(?<![\w.])100\.64\.0\.0\/10(?![\w./])/g;
// `allow` (expected GitHub commits only): line number -> the one exact address allowed at its bracketed position
// on that line; every other rule still reads the untouched line.
function hits(text, rules, allow = {}) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    const ok = allow[i + 1], at = ok ? line.lastIndexOf(`<${ok}>`) + 1 : -1;
    for (const [name, re] of rules) {
      re.lastIndex = 0;
      if (re.test(name === 'tailnet address' ? line.replace(RANGE_NAME, '') : line)) out.push([name, i + 1]);
    }
    for (const m of line.matchAll(EMAIL)) {
      if (ok && m.index === at && m[0] === ok) continue;
      if (!ALLOWED_EMAILS.includes(m[0].toLowerCase())) out.push(['email address', i + 1]);
    }
  });
  return out;
}
// A name (path or ref) shown with every match cut out, so output never repeats a match.
function cut(name, rules) {
  let s = name;
  for (const [, re] of [...rules, ['email', EMAIL]]) s = s.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), '...');
  return s;
}

// Reads every object in the closure once through one `git cat-file --batch`.
function readObjects(git, ids) {
  const buf = git(['cat-file', '--batch'], ids.join('\n') + '\n');
  const objs = new Map(); let at = 0;
  while (at < buf.length) {
    const nl = buf.indexOf(10, at);
    const [id, type, size] = buf.subarray(at, nl).toString().split(' ');
    objs.set(id, { type, data: buf.subarray(nl + 1, nl + 1 + Number(size)) });
    at = nl + 1 + Number(size) + 1;
  }
  return objs;
}
function treeNames(data) {
  const names = []; let at = 0;
  while (at < data.length) { const sp = data.indexOf(32, at), nul = data.indexOf(0, sp); names.push(data.subarray(sp + 1, nul).toString()); at = nul + 21; }
  return names;
}

// GitHub's own word on one commit id: { isValid, wasSignedByGitHub } or null; any error means no evidence.
export function githubSignature(github, oid) {
  const [owner, name] = github.split('/');
  const q = 'query($o:String!,$n:String!,$id:GitObjectID!){repository(owner:$o,name:$n){object(oid:$id){... on Commit{signature{isValid wasSignedByGitHub}}}}}';
  try {
    const out = execFileSync('gh', ['api', 'graphql', '-f', `query=${q}`, '-f', `o=${owner}`, '-f', `n=${name}`, '-f', `id=${oid}`],
      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 });
    return JSON.parse(out.toString())?.data?.repository?.object?.signature ?? null;
  } catch { return null; }
}

// Which expected kind a commit's headers fit ('web edit' | 'web merge'), or null. Identity shape only; the
// signature evidence is asked for separately.
function githubKind(head, oid) {
  const lines = head.split('\n'), id = (k) => lines.filter((l) => l.startsWith(`${k} `)).map((l) => /^\w+ (.*) \d+ [+-]\d{4}$/.exec(l)?.[1]);
  const [authors, committers] = [id('author'), id('committer')], parents = lines.filter((l) => l.startsWith('parent ')).length;
  const sigs = lines.filter((l) => /^(gpgsig|gpgsig-sha256|mergetag) /.test(l));
  if (authors.length !== 1 || committers.length !== 1 || sigs.length !== 1 || !sigs[0].startsWith('gpgsig ')) return null;
  if (committers[0] !== GITHUB_COMMITTER) return null;
  if (authors[0] === IDENTITY && parents === 2 && ACCEPTED_AGENT_MERGES.includes(oid)) return 'agent web merge, accepted';
  if (!authors[0]?.endsWith(` <${BEN_NOREPLY}>`)) return null;
  return parents === 1 ? 'web edit' : parents === 2 ? 'web merge' : null;
}

export function scan({ repo, refs, denyFile, patternsFile, github = 'weird-ways-studio/share-links', signature = (oid) => githubSignature(github, oid) }) {
  const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 1 << 30 });
  const rules = loadRules(denyFile, patternsFile);
  const found = [], expected = [];
  const add = (rule, where) => found.push(`${rule} at ${where}`);
  if (!refs.length) throw new Error('name the refs to be pushed');
  if (git(['tag', '-l']).toString().trim()) add('a tag exists (tags are never pushed; delete or keep it out first)', 'refs/tags');
  for (const r of refs) {
    for (const [rule] of hits(r, rules)) add(rule, `ref name ${cut(r, rules)}`);
    try { git(['rev-parse', '--verify', '--quiet', `${r}^{commit}`]); } catch { throw new Error(`ref ${cut(r, rules)} does not exist`); }
  }
  const listed = git(['rev-list', '--objects', ...refs]).toString().trim().split('\n').map((l) => [l.slice(0, 40), l.slice(41)]);
  const objs = readObjects(git, listed.map(([id]) => id));
  const counts = { commit: 0, tree: 0, blob: 0 };
  for (const [id, path] of listed) {
    const { type, data } = objs.get(id); counts[type] = (counts[type] || 0) + 1;
    const short = id.slice(0, 10), where = path ? `${type} ${short} ${cut(path, rules)}` : `${type} ${short}`;
    if (type === 'commit') {
      const text = data.toString('utf8');
      const head = text.slice(0, text.indexOf('\n\n')), kind = githubKind(head, id);
      let exempt = false; const allow = {};
      if (kind) {
        let sig = null;
        try { sig = signature(id); } catch { sig = null; }
        exempt = sig?.isValid === true && sig?.wasSignedByGitHub === true;
        if (!exempt) add(`GitHub ${kind} shape without GitHub's own valid signature (GraphQL isValid and wasSignedByGitHub)`, where);
      }
      if (exempt) {
        expected.push(`expected GitHub commit (${kind}) at ${where}`);
        // Only the email rule skips the two exact addresses, at their bracketed positions on those two lines.
        head.split('\n').forEach((l, n) => { if (l.startsWith('author ')) allow[n + 1] = BEN_NOREPLY; if (l.startsWith('committer ')) allow[n + 1] = GITHUB_COMMITTER.slice(8, -1); });
      } else {
        for (const h of head.split('\n')) {
          const m = /^(author|committer) (.*) \d+ [+-]\d{4}$/.exec(h);
          if (m && m[2] !== IDENTITY) add(`${m[1]} is not ${IDENTITY}`, where);
          if (/^(gpgsig|gpgsig-sha256|mergetag) /.test(h)) add('signature or merge tag header', where);
        }
      }
      // Every header and the message are scanned as text too; line numbers count from the first header.
      for (const [rule, line] of hits(text, rules, allow)) add(rule, `${where} line ${line}`);
    } else if (type === 'tree') {
      for (const n of treeNames(data)) for (const [rule] of hits(n, rules)) add(rule, `${where} entry ${cut(n, rules)}`);
    } else {
      const text = data.toString('latin1').replaceAll('\0', '');
      for (const [rule, line] of hits(text, rules)) add(rule, `${where}:${line}`);
    }
  }
  return { found, expected, counts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const repo = opt('--repo', '.'), github = opt('--github', 'weird-ways-studio/share-links');
  const denyFile = opt('--deny', `${homedir()}/studio/studio-os/hooks/public-repo-deny/share-links.txt`);
  const patternsFile = opt('--patterns', `${homedir()}/studio/studio-os/hooks/secret-patterns.txt`);
  try {
    const { found, expected, counts } = scan({ repo, refs: args, denyFile, patternsFile, github });
    for (const e of expected) console.log(`EXPECTED ${e}`);
    for (const f of found) console.log(`FAIL ${f}`);
    const rules = loadRules(denyFile, patternsFile);
    console.log(`history scan: refs ${args.map((r) => cut(r, rules)).join(' ')}; ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs; ${expected.length} expected GitHub commits; ${found.length ? `FAIL (${found.length})` : 'PASS'}`);
    process.exit(found.length ? 1 : 0);
  } catch (e) { console.log(`FAIL ${e.message}`); process.exit(1); }
}
