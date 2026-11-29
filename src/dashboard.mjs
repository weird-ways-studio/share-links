// Dashboard Worker entry (card C4; plan ac2d3da0 v5 2.4). Door 2: Cloudflare Access in front; this code checks the
// Access token itself on every request, the Origin on every write, and a fresh passkey assertion for every owner
// action. Bindings and variables (names only; values come from deploy-time configuration, never this repo):
//   LABELS (D1, schema/labels.sql)  REGISTRY (D1, schema/registry.sql; later parts)  STATS (D1, read only; C5a)
//   ACCESS_TEAM_DOMAIN  ACCESS_AUD  OWNER_EMAIL  DASHBOARD_ORIGIN (relying-party id and expected origin)
//   ENROLL_CODE (secret, set only by Ben in the Cloudflare dashboard; card C4b)
//   GATE_ORIGIN (the gate's https origin, used only to write a new link out in full; card C4c)
// Owner actions: C4c's link actions (make, cancel, pause, un-pause). C4b adds enrollment. C4e serves the pages.
import { accessOf } from './dash-access.mjs';
import { createActionChallenge, authorizeAction } from './dash-passkeys.mjs';
import { startEnrollment, registrationChallenge, completeEnrollment } from './dash-enroll.mjs';
import { LINK_ACTIONS } from './dash-links.mjs';
import { overview } from './dash-views.mjs';
import { PAGE_HTML, PAGE_JS, PAGE_CSS } from './dash-page.mjs';

export const ACTIONS = LINK_ACTIONS;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; " +
  "form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  'content-security-policy': CSP, 'x-content-type-options': 'nosniff' };
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json' } });
const text = (status, body) =>
  new Response(body, { status, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } });

function relyingParty(env) {
  try {
    const u = new URL(env.DASHBOARD_ORIGIN);
    return u.protocol === 'https:' && u.origin === env.DASHBOARD_ORIGIN ? { id: u.hostname, origin: u.origin } : null;
  } catch { return null; }
}

export function createDashboard({ actions = ACTIONS, keys, now = () => Date.now() } = {}) {
  return async function fetch(request, env) {
    const rp = relyingParty(env);
    if (!rp || !env.LABELS) return text(503, 'This page is not available right now.');
    const who = await accessOf(request, env, keys);
    if (!who.ok) return text(403, 'Sign in to use this page.');
    const { pathname } = new URL(request.url);
    if (request.method === 'GET') { // the pages (card C4e), behind the same Access check
      const page = { '/': [PAGE_HTML, 'text/html'], '/app.js': [PAGE_JS, 'text/javascript'], '/app.css': [PAGE_CSS, 'text/css'] }[pathname];
      return page ? new Response(page[0], { headers: { ...HEADERS, 'content-type': `${page[1]}; charset=utf-8` } }) : text(404, 'Not found.');
    }
    if (request.method !== 'POST') return text(404, 'Not found.');
    if (request.headers.get('origin') !== rp.origin) return text(403, 'Refused.');
    let body;
    try { body = await request.json(); } catch { return json(400, { ok: false, why: 'bad_request' }); }
    if (typeof body !== 'object' || body === null) return json(400, { ok: false, why: 'bad_request' });
    const ctx = { session: who.session, rp, now: now(), kind: body.kind, fields: body.fields };
    const spec = typeof ctx.kind === 'string' && Object.hasOwn(actions, ctx.kind) ? actions[ctx.kind] : null;
    if (spec?.ready && !spec.ready(env) && (pathname === '/api/challenge' || pathname === '/api/act')) {
      return text(503, 'This page is not available right now.'); // e.g. making a link with no gate origin configured
    }
    if (pathname === '/api/challenge') {
      const r = await createActionChallenge(env.LABELS, actions, ctx);
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/act') {
      const r = await authorizeAction(env.LABELS, actions,
        { ...ctx, challengeId: body.challengeId, response: body.response });
      if (!r.ok) return json(403, r);
      const out = actions[ctx.kind].apply ? await actions[ctx.kind].apply(env, r, ctx.fields) : { ok: true };
      return json(200, out); // a refused second step is still an authorized action: 200 with ok false and why
    }
    if (pathname === '/api/overview') {
      if (!env.REGISTRY) return text(503, 'This page is not available right now.');
      return json(200, await overview(env, body.app, ctx.now));
    }
    if (pathname === '/api/enroll/start') {
      const r = await startEnrollment(env.LABELS, { ...ctx, mode: body.mode });
      return json(r.ok ? 200 : 400, r);
    }
    if (pathname === '/api/enroll/challenge') {
      const r = await registrationChallenge(env.LABELS, { ...ctx, requestId: body.requestId, enrollCode: env.ENROLL_CODE });
      return json(r.ok ? 200 : 403, r);
    }
    if (pathname === '/api/enroll/complete') {
      const r = await completeEnrollment(env.LABELS, { ...ctx, requestId: body.requestId, response: body.response });
      return json(r.ok ? 200 : 403, r);
    }
    return text(404, 'Not found.');
  };
}

let handler;
export default { fetch(request, env) { handler ??= createDashboard(); return handler(request, env); } };
