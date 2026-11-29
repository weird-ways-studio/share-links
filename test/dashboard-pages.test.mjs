// Card C4e: the dashboard pages in real browsers at phone size (390 x 844), light and dark. The production router
// serves the real page over HTTPS on localhost (self-signed); a local proxy plays Cloudflare Access by adding a
// signed Access token to every request. Chromium runs every flow with a virtual passkey (CDP WebAuthn); WebKit has no
// virtual authenticator in Playwright, so it renders every screen that needs no passkey ceremony (its passkey flows
// are unproven here; Ben's iPhone at go-live is the WebKit evidence). Any page error or console error fails.
// The router under test is a bundled build made the way the Worker bundler makes it (esbuild, names kept, worker
// conditions), so the served /app.js is the bundled text, not the source (Fable build review r1 F1).
// Screenshots go to $C4E_SHOTS when set (for review). SKIP_BROWSER=1 skips (development only: UNPROVEN).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import esbuild from 'esbuild';
import { FakeD1 } from './fake-d1.mjs';
import { loadPlaywright } from './hostile/harness.mjs';

const root = new URL('../', import.meta.url);
const TEAM = 'team.example.test';
const BEN = ['ben', 'example.test'].join('@');
const HOSTILE = '<img src=x onerror=alert(1)>Sam';
const HOSTILE2 = '</script><script>alert(2)</script>';
const LONG = 'W'.repeat(60); // one unbroken word, the longest label allowed
let bundled; // the dashboard as the Worker bundler builds it, made once
async function dashboard() {
  if (!bundled) {
    const out = join(mkdtempSync(join(tmpdir(), 'c4e-bundle-')), 'dashboard.mjs');
    await esbuild.build({ entryPoints: [new URL('src/dashboard.mjs', root).pathname], bundle: true, format: 'esm', keepNames: true,
      platform: 'browser', conditions: ['workerd', 'worker', 'browser'], outfile: out, logLevel: 'error' });
    assert.ok(readFileSync(out, 'utf8').includes('__name('), 'the bundle wraps names, as the Worker bundler does');
    bundled = await import(out);
  }
  return bundled.createDashboard;
}
const SHOTS = process.env.C4E_SHOTS;

const HELLO = 'hello <img src=x onerror=alert(4)>'; // a hostile display name (card C5a); still contains "hello"
async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
  const work = mkdtempSync(join(tmpdir(), 'c4e-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(work, 'k.pem'), '-out', join(work, 'c.pem')], { stdio: 'ignore' });
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
  const jwt = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
    .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('2h').sign(privateKey);
  const labels = new FakeD1(new URL('schema/labels.sql', root));
  const registry = new FakeD1(new URL('schema/registry.sql', root));
  const stats = new FakeD1(new URL('schema/stats.sql', root)); // card C5a: the gate's counts, read by the views
  registry.db.exec(`INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ${seedApps}`);
  const name = labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, 'applied', 'c', 1)");
  name.run('hello', HELLO); name.run('<img src=x onerror=alert(3)>', 'Planted'); // a hostile app_names.app is never shown
  const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
    LABELS: labels, REGISTRY: registry, STATS: stats };
  const app = (await dashboard())({ keys });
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
  return { srv, env, labels, registry, stats };
}

async function open(pw, engine, scheme, s) {
  const browser = await pw[engine].launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const errors = [];
  let shooting = false; // WebKit's screenshot injects a style element, which the page's CSP refuses: not a page error
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  // Card C5a (build r1 F1): a dialog (an alert from injected script) or any request off the dashboard's origin fails.
  page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss().catch(() => {}); });
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(s.env.DASHBOARD_ORIGIN + '/') && !u.startsWith('about:')) errors.push(`request: ${u}`); });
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
async function see(page, words) { await page.getByText(words, { exact: false }).first().waitFor({ timeout: 15000 }); }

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
      // Leaving and coming back (Back, Forward, a back-forward-cache restore) never brings the link back.
      await page.goto('about:blank');
      await page.goBack(); await see(page, 'Tap an app');
      await page.goForward(); await page.goBack(); await see(page, 'Tap an app');
      assert.ok(!(await page.content()).includes('?s='), 'back and forward: no link');
      // A second link, then a persisted pageshow (what a back-forward-cache restore fires) while it is on screen.
      await page.locator('.app', { hasText: 'beat-em' }).getByRole('button', { name: 'New link' }).click();
      await page.locator('#who').fill(HOSTILE2);
      await page.getByRole('button', { name: 'Make link' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Link ready');
      await page.evaluate(() => { window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
      await see(page, 'Tap an app');
      assert.ok(!(await page.content()).includes('?s='), 'bfcache restore: no link');
      assert.equal(await page.locator('script').count(), 1, 'the hostile label added no script element');
      await page.locator('.nm', { hasText: 'beat-em' }).click();
      await see(page, HOSTILE); await see(page, HOSTILE2); await see(page, 'Not opened yet'); await shot('links');
      await see(page, 'Friends always get the newest release.');
      await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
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
      // Failure states: an offline make-link reply, a refused one, a pause that does not reach the gate.
      await page.locator('#main').getByText('Close', { exact: true }).click();
      await page.getByText('‹ Apps').click();
      await page.locator('.app', { hasText: 'hello' }).getByRole('button', { name: 'New link' }).click();
      await page.getByRole('button', { name: 'Make link' }).click();
      await see(page, 'Type who it is for');
      await page.locator('#who').fill('Offline');
      await page.route('**/api/act', (route) => route.abort());
      await page.getByRole('button', { name: 'Make link' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'If you did not see a link, cancel it'); await shot('mint-offline');
      await page.unroute('**/api/act');
      await page.route('**/api/act', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"ok":false,"why":"refused"}' }));
      await page.getByRole('button', { name: 'Back to links' }).click();
      await page.getByText('New link', { exact: true }).first().click();
      await page.locator('#who').fill('Refused');
      await page.getByRole('button', { name: 'Make link' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'No link was made'); await shot('mint-refused');
      await page.unroute('**/api/act');
      await page.getByRole('button', { name: 'Back to links' }).click();
      await page.getByText('‹ Apps').click();
      s.registry.failAt = 0;
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Pause everything').click();
      await page.getByRole('button', { name: 'Pause everything' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Not confirmed yet'); await shot('pause-not-confirmed');
      await page.getByRole('button', { name: 'Done' }).click();
      await see(page, 'Pause saved, not confirmed yet'); await shot('home-pause-pending');
      s.registry.failAt = null;
      await page.reload(); await see(page, 'Everything is paused');
      await page.getByRole('button', { name: 'Un-pause' }).click();
      await page.getByRole('button', { name: 'Un-pause' }).click();
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Un-paused');
      await page.getByRole('button', { name: 'Done' }).click();
      // Card C5b: register an app, then rename one; the confirm sheet names exactly what is signed.
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Register an app').click();
      await see(page, 'Adds a finished static app to your list.'); await shot('register');
      await page.locator('#short').fill('Bad App'); await page.locator('#name').fill('Bad');
      await page.getByRole('button', { name: 'Register' }).click();
      await see(page, 'That did not work'); // refused before any challenge
      await page.locator('#short').fill('kit'); await page.locator('#name').fill(HOSTILE);
      await page.getByRole('button', { name: 'Register' }).click();
      await see(page, `Register kit as ${HOSTILE}`); await shot('register-confirm');
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Registered'); await shot('registered');
      await page.getByRole('button', { name: 'Back to apps' }).click();
      await see(page, 'Tap an app'); await see(page, HOSTILE);
      assert.equal(await page.locator('#main b').filter({ hasText: HOSTILE }).count(), 1, 'the new name is text');
      assert.equal(await page.locator('#main img').count(), 0);
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Register an app').click();
      await page.locator('#short').fill('hello'); await page.locator('#name').fill('Hello again');
      await page.getByRole('button', { name: 'Register' }).click();
      await see(page, 'Rename hello to Hello again');
      await page.getByRole('button', { name: 'Use Face ID' }).click();
      await see(page, 'Registered');
      await page.getByRole('button', { name: 'Back to apps' }).click();
      await see(page, 'Hello again');
      // A kind the page does not know: the confirm sheet shows exactly what would be signed.
      await page.route('**/api/challenge', (route) => route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ ok: true, id: 'x', action: '["mystery",1]', options: { challenge: 'AAAA', allowCredentials: [] } }) }));
      await page.locator('.app', { hasText: HOSTILE }).getByRole('button', { name: 'New link' }).click(); // kit, by its new name
      await page.locator('#who').fill('Anyone');
      await page.getByRole('button', { name: 'Make link' }).click();
      await see(page, '["mystery",1]');
      await page.unroute('**/api/challenge');
      await page.getByRole('button', { name: 'Not now' }).click();
      await page.locator('#main').getByText('Close', { exact: true }).click();
      await page.getByText('‹ Apps').click();
      assert.deepEqual(s.registry.db.prepare('SELECT app FROM apps ORDER BY app').all().map((r) => r.app), ['beat-em', 'hello', 'kit']);
      // Lost phone: recovery replaces the passkey.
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
      // Expected network failures the browser logs itself: "I saved it" before the code was set (403), the deliberate
      // aborted make-link reply and the deliberate refused one.
      assert.deepEqual(errors.map((e) => e.replace(/net::\S+/, 'net').replace(/status of \d+.*/, 'status')).sort(), [
        'console: Failed to load resource: net', 'console: Failed to load resource: the server responded with a status',
        'console: Failed to load resource: the server responded with a status',
        'console: Failed to load resource: the server responded with a status'].sort()); // C5b: the refused bad short name (400)
    } finally { await browser.close(); s.srv.close(); }
  }
});

test('WebKit, light and dark: every screen and state that needs no passkey ceremony', { skip: process.env.SKIP_BROWSER === '1' }, async () => {
  const pw = await loadPlaywright();
  assert.ok(pw, 'Playwright not found');
  for (const scheme of ['light', 'dark']) {
    // First: a dashboard with no passkey yet.
    const s0 = await server();
    const w0 = await open(pw, 'webkit', scheme, s0);
    try {
      await see(w0.page, 'No passkey yet'); await w0.shot('home-no-passkey');
      await w0.page.getByRole('button', { name: 'Add your passkey' }).click();
      await w0.page.getByRole('button', { name: 'Get a code' }).click();
      await see(w0.page, 'One-time code'); await w0.shot('setup-2-code');
      assert.deepEqual(w0.errors, []);
    } finally { await w0.browser.close(); s0.srv.close(); }

    // Then: links in every state, a hostile app name, everything paused.
    const s = await server({ seedApps: "('beat-em'), ('hello'), ('x<b>y</b>')" });
    s.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', ?, 'applied', 'c', 1)").run('Beat-em <i>!</i>');
    s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
    const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
    const rows = [[1, HOSTILE, end], [2, LONG, end], [3, HOSTILE2, end], [4, 'Ended one', Date.now() - 864e5], [5, 'Pending one', end], [6, 'Gone one', end],
      [7, 'Preview only', end]];
    for (const [i, label, exp] of rows) {
      s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
        .run(i, String(i).repeat(64), label, exp);
      if (i !== 3) s.registry.db.prepare("INSERT INTO links (id, token_hash, app, expires_at) VALUES (?, ?, 'beat-em', ?)").run(i, String(i).repeat(64), exp);
    }
    // Card C5a: stats for the rows (row 3 has no registry link: missing), and one gap today.
    const today = new Date().toISOString().slice(0, 10);
    const c = s.stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, ?, ?)');
    c.run(1, today, 23, 2, Date.now() - 2 * 3_600_000); c.run(4, today, 4, 1, Date.now() - 864e5 / 2);
    c.run(5, today, 2, 0, Date.now() - 60_000); c.run(7, today, 0, 3, null);
    s.stats.db.exec('PRAGMA ignore_check_constraints = ON'); c.run(2, today, 1e309, 0, Date.now()); // a planted bad count
    s.stats.db.exec('PRAGMA ignore_check_constraints = OFF');
    s.stats.db.prepare('INSERT INTO gaps (day) VALUES (?)').run(today);
    const j = s.labels.db.prepare("INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'c', 1)");
    j.run('cancel', '6'.repeat(64), 'beat-em', 1, 'applied');
    const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
    try {
      // A failed load shows only the error: no pause or passkey claim (Fable r2 N1).
      for (const fault of [(route) => route.abort(), (route) => route.fulfill({ status: 403, contentType: 'text/plain', body: 'Sign in' })]) {
        await page.route('**/api/overview', fault);
        await page.reload();
        await page.locator('.err').waitFor();
        const t = await text(page);
        assert.ok(!/pause|Pause|passkey/.test(t), `failed load claims nothing: ${t}`);
        await page.unroute('**/api/overview');
      }
      await shot('home-load-failed');
      // Card C5b: a name whose app a restore removed, and one that never landed.
      const nm = s.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, ?, 'c', ?)");
      nm.run('zed', 'Zed', 'applied', 1); nm.run('old', 'Old', 'void', 1);
      await page.reload();
      await see(page, 'Tap an app'); await shot('home');
      await see(page, 'Not in the link list (restored?) -- register again'); await see(page, 'Registration not confirmed -- register again');
      assert.ok(!(await text(page)).includes('Old'), 'a void name is never shown');
      // Codex C5b r1 #2: re-registering an app a restore removed is a rename of a listed app.
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await page.getByText('Register an app').click();
      await page.locator('#short').fill('zed'); await page.locator('#name').fill('Zed two');
      await page.getByRole('button', { name: 'Register' }).click();
      await see(page, 'Rename zed to Zed two'); await shot('rename-restored');
      await page.getByRole('button', { name: 'Not now' }).click();
      await page.getByText('‹ Apps').click(); await see(page, 'Tap an app');
      assert.ok((await text(page)).includes('4 active links'), 'the missing link is not counted');
      assert.equal(await page.locator('#main b').filter({ hasText: HELLO }).count(), 1, 'a hostile display name is text');
      assert.ok(!(await text(page)).includes('Planted'), 'a hostile app_names.app is never shown');
      assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 0, 'a hostile app name is never shown');
      await see(page, 'Invalid app name');
      assert.equal(await page.locator('#main b').filter({ hasText: 'Beat-em <i>!</i>' }).count(), 1, 'a display name is text');
      await page.locator('.nm', { hasText: 'Beat-em' }).click();
      await see(page, HOSTILE); await see(page, 'Ended'); await see(page, 'Cancelled (1)'); await shot('links');
      const t0 = await text(page);
      assert.ok(t0.includes('Friends always get the newest release.') && !/release\.?\s*[0-9]/.test(t0), 'no version number');
      assert.match(t0, /Opened 23 times on 1 day · last 2h ago · 2 previews/);
      assert.match(t0, /may be incomplete/);
      assert.match(t0, /Link missing \(restored\?\)/);
      assert.match(t0, /Ended \d+ \w+ · opened 4 times on 1 day · 1 preview/);
      assert.equal(await page.locator('.row', { hasText: HOSTILE2 }).getByRole('button', { name: 'Cancel' }).count(), 1, 'a missing link keeps Cancel');
      assert.match(t0, /Not opened yet · ends \d+ \w+ · 3 previews/);
      assert.match(await page.locator('.row', { hasText: LONG }).innerText(), /Stats unavailable · ends/, 'a planted 1e309 count');
      await page.locator('summary').click();
      assert.match(await text(page), /Cancelled 1 Jan · never opened/);
      assert.equal(await page.locator('#main img, #main script').count(), 0, 'text only');
      const box = await page.locator('.row', { hasText: LONG }).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 390, 'a 60-character word wraps inside the phone width');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll');
      j.run('cancel', '5'.repeat(64), 'beat-em', 1, 'pending');
      s.registry.failAt = 0; // the pending cancel cannot land, so it stays "not confirmed"
      await page.reload(); await page.locator('.nm', { hasText: 'Beat-em' }).click();
      await see(page, 'Cancel not confirmed yet · opened 2 times on 1 day'); await shot('links-not-confirmed');
      s.registry.failAt = null;
      await page.locator('.row', { hasText: LONG }).getByRole('button', { name: 'Cancel' }).click();
      await see(page, `Cancel ${LONG}?`); await shot('cancel-long');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll');
      await page.getByRole('button', { name: 'Keep it' }).click();
      await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
      await page.getByRole('button', { name: 'Cancel link' }).click();
      await see(page, `Cancel the link for ${HOSTILE}`); await shot('confirm');
      await page.getByRole('button', { name: 'Not now' }).click();
      await page.getByRole('button', { name: 'Keep it' }).click();
      await page.getByText('New link', { exact: true }).first().click();
      await page.locator('#who').fill('Maya');
      await see(page, 'Only you see the name'); await shot('new-link');
      await page.locator('#main').getByText('Close', { exact: true }).click();
      await page.getByText('‹ Apps').click();
      await page.locator('.nm', { hasText: 'hello' }).click();
      await see(page, 'No links yet.'); await shot('links-empty');
      await page.getByText('‹ Apps').click();
      j.run('pause', null, null, 1, 'applied');
      s.registry.db.exec('UPDATE state SET paused_all = 1, pause_seq = 99');
      await page.reload(); await see(page, 'Everything is paused'); await shot('home-paused');
      await page.locator('.nm', { hasText: 'Beat-em' }).click();
      await see(page, 'Paused · Opened 23 times'); await shot('links-paused');
      await page.getByText('‹ Apps').click();
      await page.locator('#main').getByText('Menu', { exact: true }).click();
      await see(page, 'Passkeys: 1'); await shot('menu');
      await page.getByText('Un-pause everything').click();
      await see(page, 'works again'); await shot('unpause');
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
      await see(page, 'counted in UTC'); await see(page, 'not of any file the app loads'); await see(page, 'nothing here can show it');
      await shot('definitions');
      // Card C5a: stats that cannot be read say so, never "Not opened yet".
      s.stats.failRead = (sql) => sql.includes('FROM gaps');
      await page.locator('#main').getByText('‹ Back').click();
      await page.locator('.nm', { hasText: 'Beat-em' }).click();
      await see(page, 'Stats unavailable'); await shot('links-stats-unavailable');
      assert.ok(!(await text(page)).includes('Not opened yet') && !(await text(page)).includes('never opened'));
      assert.match(await text(page), /Ended \d+ \w+ · stats unavailable/);
      s.stats.failRead = null;
      // A failed registry read: Home cannot count links; rows are unknown, keep Cancel, claim nothing.
      s.registry.failRead = (sql) => sql.includes('FROM links');
      await page.getByText('‹ Apps').click();
      await see(page, 'Link count unavailable'); await shot('home-count-unavailable');
      await page.locator('.nm', { hasText: 'Beat-em' }).click();
      await see(page, 'Stats unavailable');
      assert.ok(!/Link missing|Not opened yet|Opened/.test(await text(page)), 'unknown rows claim nothing');
      assert.ok(await page.locator('.row', { hasText: 'Preview only' }).getByRole('button', { name: 'Cancel' }).count() === 1);
      s.registry.failRead = null;
      // The browser logs the deliberate failed loads itself: one aborted, one 403.
      assert.equal(errors.filter((e) => !/Failed to load resource/.test(e)).length, 0, errors.join('\n'));
      assert.ok(errors.length <= 2);
    } finally { await browser.close(); s.srv.close(); }
  }
});
