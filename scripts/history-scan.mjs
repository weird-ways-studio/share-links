// Card C2: scans exactly what a push of the given refs publishes (REFINE-C2.md item 6) and fails on any personal
// identity, email address, secret, denied studio identifier or identifier shape. Covers every commit's headers and
// message (scanned as text, plus the identity and signature checks), every tree entry name, every blob (binary read as bytes, NULs dropped) and the ref names, in the full
// object closure of the refs. Refuses if any tag exists (tags are never pushed and would carry old history).
// Output names the rule, object and line, never the matched text. Missing or empty rule files fail closed.
// Usage: node scripts/history-scan.mjs [--repo DIR] [--deny FILE] [--patterns FILE] REF...
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const IDENTITY = 'weird-ways <weird.ways@proton.me>';
export const ALLOWED_EMAILS = ['weird.ways@proton.me', 'noreply@anthropic.com'];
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
function hits(text, rules) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const [name, re] of rules) {
      re.lastIndex = 0;
      if (re.test(name === 'tailnet address' ? line.replace(RANGE_NAME, '') : line)) out.push([name, i + 1]);
    }
    for (const m of line.matchAll(EMAIL)) if (!ALLOWED_EMAILS.includes(m[0].toLowerCase())) out.push(['email address', i + 1]);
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

export function scan({ repo, refs, denyFile, patternsFile }) {
  const git = (args, input) => execFileSync('git', ['-C', repo, ...args], { input, maxBuffer: 1 << 30 });
  const rules = loadRules(denyFile, patternsFile);
  const found = [];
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
      const text = data.toString('utf8'), head = text.slice(0, text.indexOf('\n\n'));
      for (const h of head.split('\n')) {
        const m = /^(author|committer) (.*) \d+ [+-]\d{4}$/.exec(h);
        if (m && m[2] !== IDENTITY) add(`${m[1]} is not ${IDENTITY}`, where);
        if (/^(gpgsig|gpgsig-sha256|mergetag) /.test(h)) add('signature or merge tag header', where);
      }
      // Every header and the message are scanned as text too; line numbers count from the first header.
      for (const [rule, line] of hits(text, rules)) add(rule, `${where} line ${line}`);
    } else if (type === 'tree') {
      for (const n of treeNames(data)) for (const [rule] of hits(n, rules)) add(rule, `${where} entry ${cut(n, rules)}`);
    } else {
      const text = data.toString('latin1').replaceAll('\0', '');
      for (const [rule, line] of hits(text, rules)) add(rule, `${where}:${line}`);
    }
  }
  return { found, counts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
  const repo = opt('--repo', '.');
  const denyFile = opt('--deny', `${homedir()}/studio/studio-os/hooks/public-repo-deny/share-links.txt`);
  const patternsFile = opt('--patterns', `${homedir()}/studio/studio-os/hooks/secret-patterns.txt`);
  try {
    const { found, counts } = scan({ repo, refs: args, denyFile, patternsFile });
    for (const f of found) console.log(`FAIL ${f}`);
    const rules = loadRules(denyFile, patternsFile);
    console.log(`history scan: refs ${args.map((r) => cut(r, rules)).join(' ')}; ${counts.commit} commits, ${counts.tree} trees, ${counts.blob} blobs; ${found.length ? `FAIL (${found.length})` : 'PASS'}`);
    process.exit(found.length ? 1 : 0);
  } catch (e) { console.log(`FAIL ${e.message}`); process.exit(1); }
}
