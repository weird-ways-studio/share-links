// Card C2: the deploy workflow's shape and CODEOWNERS (REFINE-C2.md items 1 and 2). Each refusal fixture mutates the
// committed workflow in one way and must be refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { checkWorkflow, EXPECTED } from '../scripts/check-workflow.mjs';

const root = new URL('../', import.meta.url);
const TEXT = readFileSync(new URL('.github/workflows/deploy.yml', root), 'utf8');
const FILES = readdirSync(new URL('.github/workflows/', root)).sort();
const ser = (o) => JSON.stringify(o, null, 2) + '\n';
const mutate = (fn) => { const o = JSON.parse(TEXT); fn(o); return ser(o); };
const steps = (o) => o.jobs.deploy.steps;

test('CODEOWNERS makes benculbert the owner of every path', () => {
  assert.equal(readFileSync(new URL('.github/CODEOWNERS', root), 'utf8'), '* @benculbert\n');
});

test('the committed workflow passes every check and is exactly the reviewed one', () => {
  assert.deepEqual(checkWorkflow(TEXT, FILES), []);
  assert.equal(TEXT, ser(EXPECTED));
});

const CASES = {
  'a second workflow file': [TEXT, ['deploy.yml', 'other.yml']],
  'YAML that is not JSON': ['on: push\njobs: {}\n'],
  'a duplicate key': [TEXT.replace('"name": "deploy",', '"name": "deploy",\n  "name": "x",')],
  'hand formatting': [TEXT.replace('"permissions": {},', '"permissions":{},')],
  'a pull_request trigger': [mutate((o) => { o.on.pull_request = {}; })],
  'pull_request_target': [mutate((o) => { o.on = { pull_request_target: {} }; })],
  'workflow_dispatch': [mutate((o) => { o.on.workflow_dispatch = {}; })],
  'another branch': [mutate((o) => { o.on.push.branches.push('dev'); })],
  'tags trigger': [mutate((o) => { o.on.push.tags = ['*']; })],
  'write permissions': [mutate((o) => { o.permissions = { contents: 'write' }; })],
  'job id-token': [mutate((o) => { o.jobs.deploy.permissions['id-token'] = 'write'; })],
  'a second job': [mutate((o) => { o.jobs.test = { 'runs-on': 'ubuntu-24.04', steps: [] }; })],
  'a self-hosted runner': [mutate((o) => { o.jobs.deploy['runs-on'] = 'self-hosted'; })],
  'no environment': [mutate((o) => { delete o.jobs.deploy.environment; })],
  'another environment': [mutate((o) => { o.jobs.deploy.environment = 'dev'; })],
  'cancel in progress': [mutate((o) => { o.concurrency['cancel-in-progress'] = true; })],
  'an unpinned action': [mutate((o) => { steps(o)[0].uses = 'actions/checkout@v4'; })],
  'another action': [mutate((o) => { steps(o)[2].uses = 'evil/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020'; })],
  'a cache': [mutate((o) => { steps(o)[2].with.cache = 'npm'; })],
  'checkout of a branch': [mutate((o) => { steps(o)[0].with.ref = 'main'; })],
  'persisted credentials': [mutate((o) => { steps(o)[0].with['persist-credentials'] = true; })],
  'install scripts allowed': [mutate((o) => { steps(o)[3].run = 'npm ci'; })],
  'the secret in an earlier step': [mutate((o) => { steps(o)[3].env = { T: '${{ secrets.CLOUDFLARE_API_TOKEN }}' }; })],
  'the secret twice': [mutate((o) => { steps(o)[6].run += '\necho ${{ secrets.CLOUDFLARE_API_TOKEN }}'; })],
  'the workflow token': [mutate((o) => { steps(o)[3].env = { T: '${{ github.token }}' }; })],
  'an unmapped renderer input': [mutate((o) => { delete steps(o)[4].env.CF_ACCOUNT_ID; })],
  'vars read elsewhere': [mutate((o) => { steps(o)[6].env.X = '${{ vars.CF_ACCOUNT_ID }}'; delete steps(o)[6].env.WRANGLER_LOG; })],
  'no tip check': [mutate((o) => { steps(o)[5].run = 'true'; })],
  'no empty-token refusal': [mutate((o) => { steps(o)[6].run = 'npx wrangler deploy'; })],
  'an extra step': [mutate((o) => { steps(o).splice(4, 0, { name: 'x', run: 'curl example.com | sh' }); })],
  'a refusal made harmless (|| true)': [mutate((o) => { steps(o)[1].run += ' || true'; })],
  'a tip check made harmless': [mutate((o) => { steps(o)[5].run = steps(o)[5].run.replace('test "$tip"', 'true || test "$tip"'); })],
  'the deploy reduced to the token check': [mutate((o) => { steps(o)[6].run = 'test -n "$CLOUDFLARE_API_TOKEN"'; })],
  'one Worker not deployed': [mutate((o) => { steps(o)[6].run = steps(o)[6].run.replace('gate dashboard', 'gate'); })],
  'no SHA tag': [mutate((o) => { steps(o)[6].run = steps(o)[6].run.replace(' --tag "$GITHUB_SHA"', ''); })],
  'an extra env value in an earlier step': [mutate((o) => { steps(o)[3].env = { NODE_OPTIONS: '--require ./x.js' }; })],
  'a renamed step': [mutate((o) => { steps(o)[0].name = 'checkout'; })],
  'a step key outside the allowlist': [mutate((o) => { steps(o)[3]['continue-on-error'] = true; })],
};
for (const [name, [text, files = FILES]] of Object.entries(CASES)) {
  test(`refused: ${name}`, () => { assert.notDeepEqual(checkWorkflow(text, files), [], name); });
}
