// Card C6a: eligibility check (C6-refine-design.md item 2). Every rule has a planted refusal; the hostile release
// fixture is refused for its real reasons; a bundle shaped like beat-em's built dist (after a relative base) passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { eligibility, SIZE_CAP, MAX_FILES } from '../scripts/publish/eligible.mjs';

const B = (s) => Buffer.from(s);
const bundle = (o) => new Map(Object.entries(o).map(([p, v]) => [p, Buffer.isBuffer(v) ? v : B(v)]));
const ok = { 'index.html': '<!doctype html><link rel="stylesheet" href="s.css"><script src="./a.js"></script>', 's.css': 'body{}', 'a.js': '1' };
const refused = (o, re, opts) => {
  const r = eligibility(bundle(o), opts);
  assert.equal(r.ok, false, `expected a refusal matching ${re}`);
  assert.ok(r.reasons.some((x) => re.test(x)), `no reason matched ${re}: ${r.reasons.join(' | ')}`);
};

test('a small relative bundle passes', () => assert.deepEqual(eligibility(bundle(ok)), { ok: true, reasons: [] }));

test('the hostile release fixture is refused, naming each class of reason', () => {
  const dir = path.join(import.meta.dirname, 'hostile/release');
  const files = new Map(fs.readdirSync(dir).map((f) => [f, fs.readFileSync(path.join(dir, f))]));
  const r = eligibility(files);
  assert.equal(r.ok, false);
  for (const re of [/outside URL "https:\/\/script\.leak\.test/, /uses <base/, /uses <form/, /uses manifest link/,
    /uses service worker/, /protocol-relative/, /has a scheme/]) {
    assert.ok(r.reasons.some((x) => re.test(x)), `missing ${re}`);
  }
});

test('paths: missing index, bad segments, characters, length, extension, count', () => {
  refused({ 'a.js': '1' }, /no index\.html/);
  refused({ ...ok, 'x/../y.js': '' }, /segment empty, \. or \.\./);
  refused({ ...ok, 'x//y.js': '' }, /segment empty/);
  refused({ ...ok, '/abs.js': '' }, /segment empty/);
  for (const c of ['%', '?', '#', '\\', '\u0001']) refused({ ...ok, [`a${c}b.js`]: '' }, /backslash, control/);
  refused({ ...ok, [`${'a'.repeat(198)}.js`]: '' }, /longer than 200 bytes/);
  refused({ ...ok, 'run.exe': '' }, /extension the gate cannot serve/);
  const many = { ...ok };
  for (let i = 0; i < MAX_FILES; i++) many[`f${i}.txt`] = '';
  refused(many, new RegExp(`at most ${MAX_FILES}`));
});

test('size cap: the placeholder refuses one byte over, and a measured cap can be passed in', () => {
  refused({ ...ok, 'big.wav': Buffer.alloc(SIZE_CAP + 1) }, /over the 1048576-byte cap/);
  assert.equal(eligibility(bundle({ ...ok, 'big.wav': Buffer.alloc(SIZE_CAP) })).ok, true);
  refused({ ...ok, 'big.wav': Buffer.alloc(11) }, /over the 10-byte cap/, { sizeCap: 10 });
});

test('outside URLs are refused; only the fixed XML namespace identifiers are allowed', () => {
  refused({ ...ok, 'a.js': 'fetch("https://evil.test/x")' }, /outside URL "https:\/\/evil\.test\/x"/);
  refused({ ...ok, 'a.js': 'new URL("wss://evil.test")' }, /outside URL "wss:/);
  refused({ ...ok, 'a.js': '"http://www.w3.org/2000/svg/../x"' }, /outside URL/);
  const ns = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml', 'http://www.w3.org/XML/1998/namespace'];
  assert.equal(eligibility(bundle({ ...ok, 'a.js': ns.map((n) => `createElementNS("${n}","g")`).join(';') })).ok, true);
});

test('references must be relative and stay inside the bundle', () => {
  refused({ ...ok, 'index.html': '<script src="/app.js"></script>', 'app.js': '' }, /root-relative/);
  refused({ ...ok, 's.css': 'a{background:url(/x.png)}', 'x.png': '' }, /css url\(\) "\/x\.png" is root-relative/);
  refused({ ...ok, 's.css': '@import "/t.css";', 't.css': '' }, /css @import "\/t\.css" is root-relative/);
  refused({ ...ok, 'a.js': 'import x from "/m.js"', 'm.js': '' }, /js import "\/m\.js" is root-relative/);
  refused({ ...ok, 'a.js': 'import("/m.js")', 'm.js': '' }, /js import "\/m\.js"/);
  refused({ ...ok, 'sub/a.js': 'import "../../x.js"' }, /above the bundle root/);
  refused({ ...ok, 'a.js': 'import "./missing.js"' }, /not in the bundle/);
  refused({ ...ok, 'index.html': '<img srcset="ok.png 1x, /big.png 2x">', 'ok.png': '', 'big.png': '' }, /"\/big\.png" is root-relative/);
  refused({ ...ok, 'index.html': '<a href="javascript:alert(1)">x</a>' }, /has a scheme/);
  refused({ ...ok, 'index.html': '<img src=//cdn.test/x.png>' }, /protocol-relative/);
  refused({ ...ok, 'a.js': 'fetch("//cdn.test/x")' }, /a\.js: protocol-relative reference "\/\/cdn\.test/);
  refused({ ...ok, 'a.js': 'const u = `//evil.example.com/beacon`' }, /protocol-relative reference/);
  for (const h of ['//localhost/x', '//[::1]/x', '//10.0.0.1:8080/x', '//intranet/x']) refused({ ...ok, 'a.js': `fetch("${h}")` }, /protocol-relative reference/);
  assert.equal(eligibility(bundle({ ...ok, 'a.js': '// a comment naming example.com\nconst x = 1; // and another' })).ok, true);
  // allowed: fragments, data: URIs, query strings on in-bundle files, a sub-directory index, method calls named import
  assert.equal(eligibility(bundle({ ...ok, 'index.html': '<a href="#top"></a><img src="data:image/png;base64,AA"><link href="s.css?v=1"><a href="sub/">s</a>',
    'sub/index.html': '', 'a.js': 'loader.import("x"); const e="k"; f(`vocals/${e}.wav`)' })).ok, true);
});

test('refused APIs are named', () => {
  for (const [src, re] of [['navigator.serviceWorker.register("s.js")', /service worker/], ['importScripts("x")', /importScripts/],
    ['new Worker("w.js")', /new Worker/], ['new SharedWorker("w.js")', /SharedWorker/], ['new WebSocket(u)', /WebSocket/],
    ['new EventSource(u)', /EventSource/], ['new RTCPeerConnection()', /RTCPeerConnection/], ['navigator.sendBeacon(u)', /sendBeacon/]]) {
    refused({ ...ok, 'a.js': src }, re);
  }
  refused({ ...ok, 'index.html': '<FORM>' }, /<form/);
  refused({ ...ok, 'index.html': '<base href="x/">' }, /<base/);
  refused({ ...ok, 'index.html': '<link rel=manifest href="m.json">', 'm.json': '{}' }, /manifest link/);
  refused({ ...ok, 'index.html': '<meta http-equiv="refresh" content="0">' }, /http-equiv/);
});

test("beat-em as built today (root-relative /assets/) is refused; the same bundle with a relative base passes", () => {
  const js = `${'x.createElementNS("http://www.w3.org/2000/svg","g");'.repeat(31)}const C=(e)=>({file:\`vocals/\${e}.wav\`});`;
  const shape = (base) => ({
    'index.html': `<!doctype html><link rel="icon" href="${base}favicon.png?v=0.3.19"><script type="module" src="${base}assets/index-B.js"></script><link rel="stylesheet" href="${base}assets/index-D.css">`,
    'favicon.png': 'P', 'assets/index-B.js': js, 'assets/index-D.css': 'svg{fill:url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'/>")}',
    'vocals/th-phrase.wav': Buffer.alloc(397_221),
  });
  refused(shape('/'), /root-relative/);
  assert.deepEqual(eligibility(bundle(shape('./'))), { ok: true, reasons: [] });
});
