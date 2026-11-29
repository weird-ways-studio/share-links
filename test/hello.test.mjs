// Card C6b: the "hello" test app (C6-refine-design.md item 11). It passes the eligibility check, and served by the
// real gate serving code over the KV fake it loads, counts taps on the device and requests nothing outside
// /a/hello/v/<version>/. Needs Playwright (Chromium); SKIP_BROWSER=1 is a development-only skip, leaving it unproven.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { eligibility } from '../scripts/publish/eligible.mjs';
import { createServe } from '../src/serve.mjs';
import { EventualKV, publish } from './fake-kv.mjs';
import { loadPlaywright } from './hostile/harness.mjs';

const DIR = path.join(import.meta.dirname, '../apps/hello');
const files = () => new Map(fs.readdirSync(DIR).map((f) => [f, fs.readFileSync(path.join(DIR, f))]));

test('hello passes the eligibility check and carries its version in a committed file', () => {
  assert.deepEqual(eligibility(files()), { ok: true, reasons: [] });
  assert.match(fs.readFileSync(path.join(DIR, 'version.txt'), 'utf8'), /^[0-9A-Za-z][0-9A-Za-z._-]{0,39}\n$/);
});

test('hello in a browser: loads, counts taps on the device, requests nothing outside its version path', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
  const pw = await loadPlaywright();
  assert.ok(pw, 'Playwright is required (SKIP_BROWSER=1 skips, leaving this unproven)');
  const kv = new EventualKV(() => Date.now());
  const version = fs.readFileSync(path.join(DIR, 'version.txt'), 'utf8').trim();
  await publish(kv, 'hello', version, Object.fromEntries([...files()].map(([p, b]) => [p, new Uint8Array(b)])));
  const serve = createServe({ releases: kv });
  const seen = [];
  const server = http.createServer(async (req, res) => {
    seen.push(req.url);
    const r = await serve(new Request(`http://local${req.url}`, { headers: { 'sec-fetch-dest': req.headers['sec-fetch-dest'] ?? '' } }), { app: 'hello' });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const outside = [], errors = [];
    page.on('request', (r) => { if (!r.url().startsWith(origin)) outside.push(r.url()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${origin}/a/hello/`);
    assert.equal(new URL(page.url()).pathname, `/a/hello/v/${version}/`);
    await page.waitForFunction((v) => document.getElementById('version').textContent === v, version);
    await page.click('#tap'); await page.click('#tap');
    assert.equal(await page.textContent('#count'), '2');
    await page.reload();
    assert.equal(await page.textContent('#count'), '2', 'kept on the device');
    assert.deepEqual(outside, []); assert.deepEqual(errors, []);
    const bad = seen.filter((u) => u !== '/a/hello/' && !u.startsWith(`/a/hello/v/${version}/`));
    assert.deepEqual(bad, [], 'every request after the entry stays inside the version path');
  } finally { await browser.close(); server.close(); }
});
