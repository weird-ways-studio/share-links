// Card C4c: link actions -- make a link (shown once, U1 fd441f20), cancel it, pause or un-pause every link. Each is
// an owner action (dash-passkeys.mjs: one fresh passkey assertion over the exact action, consumed in the batch that
// writes the action's authorization record here). Then the registry (another database, no shared transaction):
// - make: labels row 'minting' -> registry insert (blocked by a cancel tombstone) -> 'shown'; the token is returned
//   only if 'shown' won. A 'minting' row older than 10 minutes is voided and its link cancelled on the next load.
// - cancel and pause: journal entry first ('pending'), then the registry, then 'applied'; every load re-applies
//   pending entries. Cancels are tombstoned; pauses carry their sequence so a stale one changes nothing.
// Renew is not offered (decisions 5713a8d9 and 737e70f6: when a link runs out, Ben makes a new one).
// Design: docs/reviews/C4-refine-design.md 3.1.
import { mintToken, hashToken } from './token.mjs';

const NOW = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
const APP = /^[a-z0-9-]{1,40}$/; // the gate's app-name rule
export const DAYS = [3, 14, 30];
export const MINT_STALE_MS = 10 * 60_000;
const DAY = 86_400_000;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
// A private label: 1-60 characters, not only spaces, no control or line-separator characters.
const goodLabel = (l) => typeof l === 'string' && l.trim() !== '' && l.length <= 60 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(l);
export const endOf = (now, days) => (Math.floor(now / DAY) + days) * DAY; // the UTC midnight `days` after today

const journalStmt = (db, c, from) => db.prepare(`INSERT INTO journal (kind, token_hash, app, value, claim, created_at)
  ${from} AND ${c.sql}`);
export function httpsOrigin(v) { // the gate's origin, needed to write a link out; anything else refuses making links
  try { const u = new URL(v); return u.protocol === 'https:' && u.origin === v; } catch { return false; }
}
const confirmIn = (db, table, c) => db.prepare(`SELECT 1 FROM ${table} WHERE claim = ?`).bind(c.claim);

export const LINK_ACTIONS = {
  mint: {
    fields: ['app', 'label', 'days'],
    ready: (env) => httpsOrigin(env.GATE_ORIGIN),
    valid: (f) => APP.test(f.app) && goodLabel(f.label) && DAYS.includes(f.days),
    async prepare(f, now) { const token = mintToken(); return { token, hash: await hashToken(token), expires: endOf(now, f.days) }; },
    completion: (db, c, f, x) => ({ effect: 0, confirm: confirmIn(db, 'labels', c), statements: [
      db.prepare(`INSERT INTO labels (token_hash, app, label, expires_at, state, claim, created_at)
        SELECT ?, ?, ?, ?, 'minting', ?, ${NOW} WHERE ${c.sql}`).bind(x.hash, f.app, f.label, x.expires, c.claim, ...c.params)] }),
    apply: (env, r, f) => finishMint(env, r.extra, f.app),
  },
  cancel: {
    fields: ['link'],
    valid: (f) => Number.isSafeInteger(f.link) && f.link > 0,
    completion: (db, c, f) => ({ effect: 0, confirm: confirmIn(db, 'journal', c), statements: [
      journalStmt(db, c, `SELECT 'cancel', token_hash, app, 1, ?, ${NOW} FROM labels WHERE id = ? AND state = 'shown'`)
        .bind(c.claim, f.link, ...c.params)] }),
    apply: (env, r) => confirmed(env, r.claim),
  },
  pause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 1), apply: (env, r) => confirmed(env, r.claim) },
  unpause: { fields: [], completion: (db, c) => pauseCompletion(db, c, 0), apply: (env, r) => confirmed(env, r.claim) },
};

function pauseCompletion(db, c, value) {
  return { effect: 0, confirm: confirmIn(db, 'journal', c), statements: [
    journalStmt(db, c, `SELECT 'pause', NULL, NULL, ?, ?, ${NOW} WHERE 1`).bind(value, c.claim, ...c.params)] };
}

async function finishMint(env, { hash, token, expires }, app) {
  try {
    const [ins] = await env.REGISTRY.batch([env.REGISTRY.prepare(`INSERT INTO links (token_hash, app, expires_at, revoked)
      SELECT ?, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM cancelled WHERE token_hash = ?) ON CONFLICT(token_hash) DO NOTHING`)
      .bind(hash, app, expires, hash)]);
    if (ins.meta.changes !== 1) return { ok: false, why: 'not_made' };
    const shown = await env.LABELS.prepare("UPDATE labels SET state = 'shown' WHERE token_hash = ? AND state = 'minting'")
      .bind(hash).run();
    if (shown.meta.changes !== 1) return { ok: false, why: 'not_made' };
  } catch { return { ok: false, why: 'not_confirmed' }; } // the page says: if you did not see a link, cancel it
  return { ok: true, link: `${env.GATE_ORIGIN}/a/${app}/?s=${token}`, expires };
}

async function confirmed(env, claim) {
  await applyPending(env);
  const e = await env.LABELS.prepare('SELECT state FROM journal WHERE claim = ?').bind(claim).first();
  return { ok: true, confirmed: e?.state === 'applied' };
}

// Every dashboard load: void abandoned mints (cancelling their links), then re-apply pending journal entries.
// Returns how many entries are still pending. Every step is idempotent.
export async function applyPending({ LABELS: db, REGISTRY: reg }) {
  const stale = (await db.prepare(`SELECT id, token_hash, app FROM labels WHERE state = 'minting' AND created_at < ${NOW} - ?`)
    .bind(MINT_STALE_MS).all()).results;
  for (const m of stale) {
    const claim = hex(16);
    await db.batch([
      db.prepare("UPDATE labels SET state = 'void', claim = ? WHERE id = ? AND state = 'minting'").bind(claim, m.id),
      db.prepare(`INSERT INTO journal (kind, token_hash, app, value, claim, created_at) SELECT 'cancel', ?, ?, 1, ?, ${NOW}
        WHERE EXISTS (SELECT 1 FROM labels WHERE id = ? AND claim = ? AND state = 'void')`).bind(m.token_hash, m.app, claim, m.id, claim),
    ]);
  }
  let left = 0;
  for (const e of (await db.prepare("SELECT * FROM journal WHERE state = 'pending' ORDER BY seq").all()).results) {
    try {
      if (e.kind === 'cancel') {
        await reg.batch([reg.prepare('INSERT INTO cancelled (token_hash) VALUES (?) ON CONFLICT DO NOTHING').bind(e.token_hash),
          reg.prepare('UPDATE links SET revoked = 1 WHERE token_hash = ?').bind(e.token_hash)]);
      } else {
        await reg.batch([reg.prepare('UPDATE state SET paused_all = ?, pause_seq = ? WHERE id = 1 AND pause_seq < ?').bind(e.value, e.seq, e.seq)]);
        // Landed, or superseded by a newer pause (zero rows is legitimate then); a missing state row is neither.
        const st = await reg.prepare('SELECT pause_seq FROM state WHERE id = 1').first();
        if (!st || st.pause_seq < e.seq) { left++; continue; }
      }
      await db.prepare("UPDATE journal SET state = 'applied' WHERE seq = ? AND state = 'pending'").bind(e.seq).run();
    } catch { left++; }
  }
  return left;
}

// What the pages show: apps with active-link counts, an app's links (label, end, state), and the pause state.
export async function overview(env, app, now) {
  await applyPending(env);
  const db = env.LABELS;
  const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
  const apps = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
  const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, (SELECT j.state FROM journal j WHERE j.kind = 'cancel'
    AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results
    .map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at,
      state: l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended' : 'active' }));
  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
    apps: apps.map((a) => ({ app: a, active: rows.filter((l) => l.app === a && l.state === 'active').length })),
    links: typeof app === 'string' ? rows.filter((l) => l.app === app) : [] };
}
