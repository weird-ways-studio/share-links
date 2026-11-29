// Card C5a: what the dashboard pages show (design share-links refine/c5 docs/reviews/C5-refine-design.md v4, outcomes
// 1-3 and 6). Reads three databases with no join across them: LABELS (labels, journal, app names), REGISTRY (link row
// ids by token hash, apps) and STATS (counts and gaps, written only by the gate). Writes nothing beyond C4c's
// applyPending. No release storage is read (decision 32363509). Every value from a database is checked before it is
// returned; a stats value that fails makes that link's stats "unavailable", never zero.
import { applyPending } from './dash-links.mjs';

export const APP = /^[a-z0-9-]{1,40}$/; // a copy of the gate's app rule (src/gate-auth.mjs); a test pins them equal
const goodName = (n) => typeof n === 'string' && n.trim() !== '' && n.length <= 40 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(n);
export const CHUNK = 50; // bound values per statement, well under D1's limit
export const SKEW_MS = 60_000; // the gate's clock may run a little ahead of the dashboard's
const DAYRE = /^\d{4}-\d{2}-\d{2}$/;
const isNat = (v) => Number.isSafeInteger(v) && v >= 0;
const utcDay = (t) => new Date(t).toISOString().slice(0, 10);

async function chunked(db, sql, lead, values) { // sql has one "(?)" list; lead are the bound values before it
  const out = [];
  for (let i = 0; i < values.length; i += CHUNK) {
    const part = values.slice(i, i + CHUNK);
    const q = sql.replace('(?)', `(${part.map(() => '?').join(', ')})`);
    out.push(...(await db.prepare(q).bind(...lead, ...part).all()).results);
  }
  return out;
}

// A raw counts row is usable only if it could have come from the gate (src/stats.mjs).
export function goodCount(c, now) {
  return typeof c.day === 'string' && DAYRE.test(c.day) && c.day <= utcDay(now + SKEW_MS) && isNat(c.opens) && isNat(c.previews) &&
    (c.opens === 0 ? c.last_seen === null : isNat(c.last_seen) && c.last_seen <= now + SKEW_MS);
}

// One link's numbers over its window: from its UTC creation day to the earliest of its last active day, its cancel
// day and today. Counts dated before the creation day belong to an older link that had the same row id (a registry
// restore), so they are ignored.
export function statsOf(l, counts, gaps, now) {
  if (!counts.every((c) => goodCount(c, now))) return null;
  const from = utcDay(l.created_at);
  const to = utcDay(Math.min(l.expires_at - 1, l.cancel_at ?? Infinity, now));
  let opens = 0, previews = 0, days = 0, last = null;
  for (const c of counts) {
    if (c.day < from) continue;
    opens += c.opens; previews += c.previews;
    if (c.opens > 0) { days++; last = Math.max(last ?? 0, c.last_seen); }
  }
  if (!isNat(opens) || !isNat(previews)) return null;
  return { opens, days, previews, last_seen: last, incomplete: gaps.some((d) => d >= from && d <= to) };
}

// Counts and gaps for these links, or null when the stats cannot be read or a gap row is malformed.
async function readStats(env, rows) {
  if (!env.STATS || rows.length === 0) return env.STATS ? { counts: [], gaps: [] } : null;
  try {
    const since = utcDay(Math.min(...rows.map((l) => l.created_at)));
    const counts = await chunked(env.STATS, 'SELECT link_id, day, opens, previews, last_seen FROM counts WHERE day >= ? AND link_id IN (?)',
      [since], rows.map((l) => l.link_id));
    const gaps = (await env.STATS.prepare('SELECT day FROM gaps WHERE day >= ?').bind(since).all()).results.map((g) => g.day);
    return gaps.every((d) => typeof d === 'string' && DAYRE.test(d)) ? { counts, gaps } : null;
  } catch { return null; }
}

// What the pages show: apps (display name, active-link count), one app's links with their stats, the pause state.
export async function overview(env, app, now) {
  await applyPending(env);
  const db = env.LABELS;
  const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
  const registered = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
  let names = new Map(); // display names are decoration: if they cannot be read, short names show
  try {
    names = new Map((await db.prepare('SELECT app, name, state FROM app_names').all()).results
      .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n]));
  } catch { /* short names */ }
  const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, l.created_at, l.token_hash,
    (SELECT j.state FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel,
    (SELECT min(j.created_at) FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash AND j.state = 'applied') AS cancel_at
    FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results;
  let ids = null; // token hash -> registry row id; null when the registry could not be read
  try {
    ids = new Map((await chunked(env.REGISTRY, 'SELECT id, token_hash FROM links WHERE token_hash IN (?)', [], rows.map((l) => l.token_hash)))
      .map((r) => [r.token_hash, r.id]));
  } catch { /* every row's state stays unknown */ }
  for (const l of rows) {
    l.link_id = ids?.get(l.token_hash) ?? null;
    l.state = l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended'
      : ids === null ? 'unknown' : l.link_id === null ? 'missing' : 'active';
  }
  const mine = typeof app === 'string' && APP.test(app) ? rows.filter((l) => l.app === app) : [];
  const counted = mine.filter((l) => l.link_id !== null);
  const st = await readStats(env, counted);
  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
  const shown = (a) => (names.get(a)?.state === 'applied' ? names.get(a).name : null); // only an applied name is shown
  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
    apps: [...registered.map((a) => (typeof a === 'string' && APP.test(a)
      ? { app: a, name: shown(a), active: ids === null ? null : rows.filter((l) => l.app === a && l.state === 'active').length,
        ...(['pending', 'void'].includes(names.get(a)?.state) ? { note: 'not_confirmed' } : {}) }
      : { app: null, invalid: true })),
    // Card C5b: a name with no registry row -- removed by a restore ('applied') or never landed -- is listed, never re-added.
    ...[...names.values()].filter((n) => !registered.includes(n.app))
      .map((n) => ({ app: n.app, name: shown(n.app), gone: n.state === 'applied' ? 'missing' : 'not_confirmed' }))],
    links: mine.map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at, state: l.state,
      cancelled_at: l.state === 'cancelled' ? l.cancel_at : null,
      stats: st && l.link_id !== null ? statsOf(l, st.counts.filter((c) => c.link_id === l.link_id), st.gaps, now) : null })) };
}
