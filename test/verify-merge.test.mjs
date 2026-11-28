// Card C2: the independent verifier's merge record (scripts/verify-merge.mjs), against local repos built here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { verifyMerge } from '../scripts/verify-merge.mjs';

const WF = '{\n  "name": "deploy"\n}\n';
const g = (d, ...a) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: d, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
};
const put = (d, f, b) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), b); };

// main: one commit; branch: the reviewed copy and Ben's live copy; merge: --no-ff. `bend` alters the result.
function repo({ live = WF, mainMoves = false, swapParents = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'share-vm-'));
  g(d, 'init', '-q', '-b', 'main'); put(d, 'README.md', 'x\n'); g(d, 'add', '-A'); g(d, 'commit', '-qm', 'base');
  g(d, 'checkout', '-qb', 'pr'); put(d, 'deploy/workflow/deploy.yml', WF); put(d, '.github/workflows/deploy.yml', live);
  g(d, 'add', '-A'); g(d, 'commit', '-qm', 'pr');
  const head = g(d, 'rev-parse', 'HEAD');
  g(d, 'checkout', '-q', 'main');
  if (mainMoves) { put(d, 'other.md', 'y\n'); g(d, 'add', '-A'); g(d, 'commit', '-qm', 'other'); }
  if (swapParents) { g(d, 'checkout', '-q', 'pr'); g(d, 'merge', '-q', '--no-ff', '-m', 'm', 'main'); }
  else g(d, 'merge', '-q', '--no-ff', '-m', 'Merge pull request #1', 'pr');
  return { url: `file://${d}`, merge: g(d, 'rev-parse', 'HEAD'), head, out: mkdtempSync(join(tmpdir(), 'share-vm-out-')) };
}

test('a clean merge of the approved head passes and writes the fetched workflow bytes', () => {
  const r = repo();
  const res = verifyMerge(r);
  assert.equal(res.ok, true, res.lines.join('\n'));
  assert.equal(readFileSync(join(r.out, 'deploy.yml'), 'utf8'), WF);
  assert.ok(res.lines.includes(`merge commit ${r.merge}`) && res.lines.includes(`approved head ${r.head}`));
});

test('refused: the merge tree differs from the approved head (main moved)', () => {
  const res = verifyMerge(repo({ mainMoves: true }));
  assert.equal(res.ok, false); assert.ok(res.lines.includes("FAIL the merge tree is the approved head's tree"));
});

test('refused: the stored workflow differs from the reviewed copy', () => {
  const res = verifyMerge(repo({ live: WF.replace('deploy', 'deplo') }));
  assert.equal(res.ok, false); assert.ok(res.lines.includes('FAIL the stored workflow equals the reviewed copy'));
});

test('refused: the head given is not the merge commit\'s second parent', () => {
  const r = repo({ swapParents: true });
  const res = verifyMerge(r);
  assert.equal(res.ok, false);
});

test('refused: short or malformed ids', () => {
  assert.throws(() => verifyMerge({ url: 'file:///x', merge: 'abc', head: 'def', out: tmpdir() }), /full 40-character/);
});
