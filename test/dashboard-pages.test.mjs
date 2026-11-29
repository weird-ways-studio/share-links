// Card C4e: the dashboard pages in real browsers at phone size (390 x 844), light and dark. The production router
// serves the real page over HTTPS on localhost (self-signed); a local proxy plays Cloudflare Access by adding a
// signed Access token to every request. Chromium runs every flow with a virtual passkey (CDP WebAuthn); WebKit has no
// virtual authenticator in Playwright, so it renders every screen that needs no passkey ceremony (its passkey flows
// are unproven here; Ben's iPhone at go-live is the WebKit evidence). Any page error or console error fails.
// Screenshots go to $C4E_SHOTS when set (for review). SKIP_BROWSER=1 skips (development only: UNPROVEN).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { createDashboard } from '../src/dashboard.mjs';
import { FakeD1 } from './fake-d1.mjs';
import { loadPlaywright } from './hostile/harness.mjs';

const root = new URL('../', import.meta.url);
const TEAM = 'team.example.test';
const BEN = ['ben', 'example.test'].join('@');
const HOSTILE = '<img src=x onerror=alert(1)>Sam';
const SHOTS = process.env.C4E_SHOTS;

async function server() {
  const work = mkdtempSync(join(tmpdir(), 'c4e-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(work, 'k.pem'), '-out', join(work, 'c.pem')], { stdio: 'ignore' });
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
  const jwt = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('2h').sign(privateKey);
  const labels = new FakeD1(new URL('schema/labels.sql', root));
  const registry = new FakeD1(new URL('schema/registry.sql', root));
  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
    LABELS: labels, REGISTRY: registry };
  const app = createDashboard({ keys });
  const srv = https.createServer({ key: readFileSync(join(work, 'k.pem')), cert: readFileSync(join(work, 'c.pem')) }, async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
    headers.set('cf-access-jwt-assertion', jwt); // what Cloudflare Access adds in front of the Worker
    const r = await app(new Request(env.DASHBOARD_ORIGIN + req.url, { method: req.method, headers,
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  env.DASHBOARD_ORIGIN = `https://localhost:${srv.address().port}`;
  return { srv, env, labels, registry };
}

async function open(pw, engine, scheme, s) {
  const browser = await pw[engine].launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const errors = [];
  let shooting = false; // WebKit's screenshot injects a style element, which the page's CSP refuses: not a page error
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error' || (shooting && /Refused to apply a stylesheet/.test(m.text()))) return;
    errors.push(`console: ${m.text()}`);
  });
  let n = 0;
  const shot = async (name) => {
    shooting = true;
    try { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `${engine}-${scheme}-${String(++n).padStart(2, '0')}-${name}.png`), fullPage: true, caret: 'initial' }); } } finally { shooting = false; }
  };
  await page.goto(s.env.DASHBOARD_ORIGIN + '/');
  return { browser, context, page, errors, shot };
}

const text = (page) => page.locator('#main').innerText();
async function see(page, words) { await page.getByText(words, { exact: false }).first().waitFor({ timeout: 5000 }); }

test('Chromium, light and dark: every flow with a virtual passkey', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
  const pw = await loadPlaywright();
  assert.ok(pw, 'Playwright not found');
  for (const scheme of ['light', 'dark']) {
    const s = await server();
    const { browser, context, page, errors, shot } = await open(pw, 'chromium', scheme, s);
    try {
      const cdp = await context.newCDPSession(page);
      await cdp.send('WebAuthn.enable');
      await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal',
        hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
      await see(page, 'No passkey yet'); await shot('home-no-passkey');
      await page.getByRole('button', { name: 'Add your passkey' }).click();
      await see(page, 'Every change needs Face ID'); await shot('setup-1');
      await page.getByRole('button', { name: 'Get a code' }).click();
      await see(page, 'One-time code'); await shot('setup-2-code');
      await page.getByRole('button', { name: 'I saved it' }).click();
      await see(page, 'The code is not set yet');
      s.env.ENROLL_CODE = (await page.locator('.code').innerText()).trim();
      await page.getByRole('button', { name: 'I saved it' }).click();
      await see(page, 'Create the passkey on this phone'); await shot('setup-3');
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Passkey added'); await shot('setup-done');
      await page.getByRole('button', { name: 'Go to my apps' }).click();
      await see(page, 'Tap an app'); await shot('home');
      await page.locator('.app', { hasText: 'beat-em' }).getByRole('button', { name: 'New link' }).click();
      await page.locator('#who').fill(HOSTILE);
      await page.getByText('30 days').click();
      await see(page, 'Only you see the name'); await shot('new-link');
      await page.getByRole('button', { name: 'Make link' }).click();
      await see(page, 'Confirm with Face ID'); await see(page, `Make a beat-em link for ${HOSTILE}, 30 days`); await shot('confirm');
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Link ready'); await shot('shown-once');
      const link = (await page.locator('.code').innerText()).trim();
      assert.match(link, /^https:\/\/gate\.example\.test\/a\/beat-em\/\?s=[A-Za-z0-9_-]{22}$/);
      assert.equal(await page.locator('#main img').count(), 0, 'the hostile label rendered as text, not HTML');
      await page.reload();
      await see(page, 'Tap an app');
      assert.ok(!(await page.content()).includes(link), 'reload: the link is gone for good');
      await page.locator('.nm', { hasText: 'beat-em' }).click();
      await see(page, HOSTILE); await shot('links');
      await page.getByRole('button', { name: 'Cancel' }).click();
      await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
      await page.getByRole('button', { name: 'Cancel link' }).click();
      await see(page, `Cancel the link for ${HOSTILE}`);
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Cancelled'); await shot('cancelled');
      await page.getByRole('button', { name: 'Back to links' }).click();
      await see(page, 'Cancelled (1)'); await shot('links-cancelled');
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await see(page, 'Passkeys: 1'); await shot('menu');
      await page.getByText('Pause everything').click();
      await see(page, 'Nothing is deleted'); await shot('pause');
      await page.getByRole('button', { name: 'Pause everything' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Paused'); await shot('paused');
      await page.getByRole('button', { name: 'Done' }).click();
      await see(page, 'Everything is paused'); await shot('home-paused');
      await page.getByRole('button', { name: 'Un-pause' }).click();
      await page.getByRole('button', { name: 'Un-pause' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Un-paused');
      assert.equal(s.registry.db.prepare('SELECT paused_all FROM state').get().paused_all, 0);
      // A late reply is dropped: the make-link reply arrives after Ben tapped Not now.
      await page.getByRole('button', { name: 'Done' }).click();
      await page.locator('.app', { hasText: 'hello' }).getByRole('button', { name: 'New link' }).click();
      await page.locator('#who').fill('Late');
      await page.route('**/api/act', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
      await page.getByRole('button', { name: 'Make link' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await page.getByRole('button', { name: 'Not now' }).click();
      await page.waitForTimeout(2500);
      assert.ok(!(await text(page)).includes('Link ready') && !(await page.content()).includes('?s='), 'a late link is never shown');
      await page.unroute('**/api/act');
      // Lost phone: recovery replaces the passkey.
      await page.locator('#main').getByText('Close', { exact: true }).click();
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Lost your phone?').click();
      await see(page, 'sign it out of your password manager'); await shot('lost-1');
      await page.getByRole('button', { name: 'Start recovery' }).click();
      s.env.ENROLL_CODE = (await page.locator('.code').innerText()).trim();
      await shot('lost-2-code');
      await page.getByRole('button', { name: 'I saved it' }).click();
      await see(page, 'On your new phone'); await shot('lost-3');
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Your old passkeys are refused'); await shot('lost-done');
      assert.equal(s.labels.db.prepare('SELECT cred_rev FROM meta').get().cred_rev, 1);
      await page.getByRole('button', { name: 'Go to my apps' }).click();
      await page.locator('.nm', { hasText: 'beat-em' }).click();
      await page.locator('#main').getByText('What do these mean?').click();
      await see(page, 'counted in UTC'); await shot('definitions');
      // The one expected refusal: "I saved it" tapped before the code was set (the browser logs the 403 itself).
      assert.deepEqual(errors, ['console: Failed to load resource: the server responded with a status of 403 (Forbidden)']);
    } finally { await browser.close(); s.srv.close(); }
  }
});

test('WebKit, light and dark: every screen that needs no passkey ceremony', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
  const pw = await loadPlaywright();
  assert.ok(pw, 'Playwright not found');
  for (const scheme of ['light', 'dark']) {
    const s = await server();
    s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
    const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
    for (const [i, label] of [[1, HOSTILE], [2, 'Maya']]) {
      s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
        .run(i, String(i).repeat(64), label, end);
    }
    const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
    try {
      await see(page, 'Tap an app'); await shot('home');
      assert.ok((await text(page)).includes('2 active links'));
      await page.locator('.nm', { hasText: 'beat-em' }).click();
      await see(page, HOSTILE); await shot('links');
      assert.equal(await page.locator('#main img').count(), 0, 'text only');
      await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
      await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
      await page.getByRole('button', { name: 'Cancel link' }).click();
      await see(page, `Cancel the link for ${HOSTILE}`); await shot('confirm');
      await page.getByRole('button', { name: 'Not now' }).click();
      await page.getByRole('button', { name: 'Keep it' }).click();
      await page.getByText('New link', { exact: true }).first().click();
      await page.locator('#who').fill('Maya');
      await see(page, 'Only you see the name'); await shot('new-link');
      await page.locator('#main').getByText('Close', { exact: true }).click();
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await see(page, 'Passkeys: 1'); await shot('menu');
      await page.getByText('Pause everything').click();
      await see(page, 'Nothing is deleted'); await shot('pause');
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Lost your phone?').click();
      await see(page, 'sign it out of your password manager'); await shot('lost-1');
      await page.getByRole('button', { name: 'Start recovery' }).click();
      await see(page, 'One-time code'); await shot('lost-2-code');
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Passkey setup').click();
      await see(page, 'Every change needs Face ID'); await shot('setup-1');
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('What do these mean?').click();
      await see(page, 'counted in UTC'); await shot('definitions');
      assert.deepEqual(errors, []);
    } finally { await browser.close(); s.srv.close(); }
  }
});
