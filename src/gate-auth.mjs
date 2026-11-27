// Card C1a: gate authorization (plan ac2d3da0 v4, section 2.2 and 2.6). Every friend request under /a/<app>/ passes
// here before anything is served. Rules: authoritative registry read; a positive result is cached at most CACHE_MS
// from the moment its read STARTED, never extended by use; absolute expiry checked on every request; generation lock,
// closed flag and pauses refuse; anything unexpected fails closed. The registry contract is in REFINE-C1a.md.
import { isToken, hashToken } from './token.mjs';

export const CACHE_MS = 30_000;
const COOKIE_MAX_AGE = 34_560_000; // 400 days, the browser cap; expiry lives in the registry (plan 2.2.3)
const APP = /^[a-z0-9-]{1,40}$/;

// Fixed public texts: the same for every reason, and they never say where any credential is kept.
export const DENY_TEXT = 'This link has expired or is not valid. Ask the person who shared it for a new one.';
export const UNAVAILABLE_TEXT = 'This page is not available right now. Please try again later.';
const BASE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
const text = (status, body) =>
  new Response(body, { status, headers: { ...BASE, 'content-type': 'text/plain; charset=utf-8' } });
const refusal = (v) => (v === 'deny' ? text(403, DENY_TEXT) : text(503, UNAVAILABLE_TEXT));

const isFlag = (v) => v === 0 || v === 1 || v === true || v === false;
const on = (v) => v === 1 || v === true;
const isNat = (v) => Number.isSafeInteger(v) && v >= 0;
const isObj = (v) => typeof v === 'object' && v !== null;

function wellFormed(r) {
  if (!isObj(r) || !isObj(r.state)) return false;
  const { state, app, link } = r;
  if (!isNat(state.generation) || !isFlag(state.closed) || !isFlag(state.paused_all)) return false;
  if (app !== null && !(isObj(app) && isFlag(app.paused))) return false;
  if (link === null) return true;
  return isObj(link) && ((typeof link.id === 'string' && link.id !== '') || isNat(link.id)) &&
    typeof link.app === 'string' && isNat(link.expires_at) && isFlag(link.revoked);
}

// 'ok' | 'deny' (403: this link) | 'unavailable' (503: the gate or app cannot serve now)
function decide(r, app, generation, t) {
  if (!wellFormed(r)) return 'unavailable';
  if (r.state.generation !== generation || on(r.state.closed)) return 'unavailable';
  if (!r.link || on(r.link.revoked) || r.link.app !== app || !r.app) return 'deny';
  if (t >= r.link.expires_at) return 'deny'; // before pauses: an expired link learns nothing about pause state
  return on(r.state.paused_all) || on(r.app.paused) ? 'unavailable' : 'ok';
}

function cookieValues(header, name) {
  const out = [];
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) out.push(part.slice(i + 1).trim());
  }
  return out;
}

export function createGate({ registry, generation, now = () => Date.now(), maxCache = 1000 }) {
  const gen = typeof generation === 'string' && /^\d{1,15}$/.test(generation) ? Number(generation) : generation;
  const genOk = isNat(gen);
  // `${hash}|${app}` -> { seq, start, ok: true, row } | { seq, start, ok: false, v } (a refusal tombstone).
  // seq orders reads by when they started in this isolate; start (clock) bounds freshness.
  const cache = new Map();
  let seq = 0;
  let floor = 0; // reads with seq <= floor started before the cache was last cleared: they authorize nothing

  function remember(key, entry) {
    const cur = cache.get(key);
    if (cur && entry.seq < cur.seq) return cur; // an older read never overwrites a newer one

    if (cache.size >= maxCache && !cache.has(key)) {
      const t = now();
      // An entry outside the 30 s window can go: any read older than it is past its own bound too.
      for (const [k, e] of cache) if (!(t >= e.start && t - e.start < CACHE_MS)) cache.delete(k);
      if (cache.size >= maxCache) { cache.clear(); floor = seq; } // tombstones lost: void reads in flight
    }
    cache.set(key, entry);
    return entry;
  }

  async function authorize(token, app) {
    if (!genOk) return { v: 'unavailable' };
    const hash = await hashToken(token);
    const key = `${hash}|${app}`;
    const hit = cache.get(key);
    const t0 = now();
    if (hit?.ok && t0 >= hit.start && t0 - hit.start < CACHE_MS && decide(hit.row, app, gen, t0) === 'ok') {
      return { v: 'ok', link: hit.row.link };
    }
    const mine = ++seq;
    let row;
    try { row = await registry.read(hash, app); } catch { row = undefined; }
    const t1 = now();
    if (mine <= floor) return { v: 'unavailable' }; // the cache was cleared while this read ran
    let v = t1 >= t0 && t1 - t0 < CACHE_MS ? decide(row, app, gen, t1) : 'unavailable';
    const entry = v === 'ok' ? { seq: mine, start: t0, ok: true, row } : { seq: mine, start: t0, ok: false, v };
    const kept = remember(key, entry);
    if (v === 'ok' && !kept.ok) v = kept.v; // a newer refusal landed while this read ran
    return v === 'ok' ? { v, link: row.link } : { v };
  }

  // serve(request, { app, link }) is supplied by C1b; without it an authorized request gets a fixed 404.
  // onLink(request, { app, link }) runs only after a link request (?s=) is authorized (C1b preview counting).
  async function handle(request, serve, onLink) {
    const url = new URL(request.url);
    const m = /^\/a\/([^/]+)\/(.*)$/.exec(url.pathname);
    if (!m || !APP.test(m[1])) return text(404, 'Not found.');
    const app = m[1];
    const linkToken = m[2] === '' ? url.searchParams.get('s') : null;
    if (linkToken !== null) {
      if (!isToken(linkToken)) return refusal('deny');
      const { v, link } = await authorize(linkToken, app);
      if (v !== 'ok') return refusal(v);
      onLink?.(request, { app, link });
      return new Response(null, { status: 302, headers: { ...BASE, location: `/a/${app}/`,
        'set-cookie': `s_${app}=${linkToken}; Path=/a/${app}/; Max-Age=${COOKIE_MAX_AGE}; Secure; HttpOnly; SameSite=Lax` } });
    }
    const tokens = cookieValues(request.headers.get('cookie'), `s_${app}`);
    if (tokens.length !== 1 || !isToken(tokens[0])) return refusal('deny');
    const { v, link } = await authorize(tokens[0], app);
    if (v !== 'ok') return refusal(v);
    return serve ? serve(request, { app, link }) : text(404, 'Not found.');
  }

  return { authorize, handle };
}
