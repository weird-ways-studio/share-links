// Card C4b: passkeys -- first enrollment, adding a passkey, and lost-phone recovery (plan 2.4; Ben's P1 e5858da2).
// None needs an existing passkey; each needs Access plus a one-time code that only someone signed in to Cloudflare
// can set (the dashboard Worker's ENROLL_CODE secret). Completion is one guarded D1 batch (dash-passkeys.mjs
// explains the claim pattern): guard = the request row; completion effect = the passkey insert; recovery also
// removes every other passkey, raises the credential-set revision and voids unused action challenges, all
// conditional on the claim. Design: docs/reviews/C4-refine-design.md 3.1.
import { verifyRegistrationResponse } from '@simplewebauthn/server';

export const REQUEST_MS = 30 * 60_000;
export const REG_CHALLENGE_MS = 120_000;
export const ALGORITHMS = [-7, -257]; // ES256, RS256: offered at registration and the only ones accepted
const NOW = "CAST(unixepoch('subsec') * 1000 AS INTEGER)";
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

function sameCode(a, b) { // constant time for equal lengths; both are 32 hex characters when valid
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== 32 || b.length !== 32) return false;
  let d = 0;
  for (let i = 0; i < 32; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function waiting(db, id, session) {
  const r = typeof id === 'string' ? await db.prepare(`SELECT *, ${NOW} AS t FROM enroll_requests WHERE id = ?1`).bind(id).first() : null;
  return r && r.state === 'waiting' && r.expires_at > r.t && r.sub === session.sub && r.iat === session.iat ? r : null;
}

// Step 1: a new waiting request (voids any older one). Its id is the code Ben sets in Cloudflare.
export async function startEnrollment(db, { session, mode, now }) {
  if (mode !== 'add' && mode !== 'recover') return { ok: false, why: 'bad_mode' };
  const id = hex(16);
  await db.batch([
    db.prepare("UPDATE enroll_requests SET state = 'void' WHERE state = 'waiting'"),
    db.prepare('INSERT INTO enroll_requests (id, mode, sub, iat, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(id, mode, session.sub, session.iat, now + REQUEST_MS),
  ]);
  return { ok: true, id, code: id, mode };
}

// Step 3: only when ENROLL_CODE equals this waiting request (same Access session) is a registration challenge issued.
export async function registrationChallenge(db, { session, requestId, enrollCode, rp, now }) {
  const req = await waiting(db, requestId, session);
  if (!req || !sameCode(enrollCode, req.id)) return { ok: false, why: 'not_authorized' };
  const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const r = await db.prepare(`UPDATE enroll_requests SET challenge = ?1, challenge_expires = ?2
    WHERE id = ?3 AND state = 'waiting' AND expires_at > ${NOW} AND sub = ?4 AND iat = ?5`)
    .bind(challenge, now + REG_CHALLENGE_MS, req.id, session.sub, session.iat).run();
  if (r.meta.changes !== 1) return { ok: false, why: 'not_authorized' };
  const keys = req.mode === 'add' ? (await db.prepare('SELECT id FROM passkeys').all()).results : [];
  return { ok: true, options: { challenge, rp: { id: rp.id, name: 'Share links' },
    user: { id: b64url(new TextEncoder().encode('owner')), name: 'owner', displayName: 'Share links owner' },
    pubKeyCredParams: ALGORITHMS.map((alg) => ({ type: 'public-key', alg })), timeout: REG_CHALLENGE_MS,
    attestation: 'none', authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    excludeCredentials: keys.map((k) => ({ id: k.id, type: 'public-key' })) } };
}

// Step 4: verify the new passkey, then commit it in one guarded batch.
export async function completeEnrollment(db, { session, requestId, response, rp }) {
  const req = await waiting(db, requestId, session);
  if (!req || !req.challenge) return { ok: false, why: 'not_authorized' };
  let info;
  try {
    const v = await verifyRegistrationResponse({ response, expectedChallenge: req.challenge, expectedOrigin: rp.origin,
      expectedRPID: rp.id, requireUserVerification: true, supportedAlgorithmIDs: ALGORITHMS });
    if (!v.verified || !v.registrationInfo.userVerified) return { ok: false, why: 'bad_registration' };
    info = v.registrationInfo.credential;
  } catch { return { ok: false, why: 'bad_registration' }; }
  const claim = hex(16);
  const claimed = 'EXISTS (SELECT 1 FROM enroll_requests WHERE id = ? AND claim = ?)';
  const c = [req.id, claim];
  const batch = [
    db.prepare(`UPDATE enroll_requests SET state = 'used', claim = ?1 WHERE id = ?2 AND state = 'waiting'
      AND expires_at > ${NOW} AND challenge = ?3 AND challenge_expires > ${NOW} AND sub = ?4 AND iat = ?5 AND mode = ?6`)
      .bind(claim, req.id, req.challenge, session.sub, session.iat, req.mode),
    db.prepare(`INSERT INTO passkeys (id, public_key, counter, created_at) SELECT ?, ?, ?, ${NOW} WHERE ${claimed}`)
      .bind(info.id, info.publicKey, info.counter, ...c),
  ];
  if (req.mode === 'recover') batch.push(
    db.prepare(`DELETE FROM passkeys WHERE id <> ? AND ${claimed}`).bind(info.id, ...c),
    db.prepare(`UPDATE meta SET cred_rev = cred_rev + 1 WHERE id = 1 AND ${claimed}`).bind(...c),
    db.prepare(`UPDATE action_challenges SET used = 1 WHERE used = 0 AND ${claimed}`).bind(...c));
  let res;
  try { res = await db.batch(batch); } catch {
    const back = await db.prepare(`SELECT 1 FROM passkeys WHERE id = ? AND ${claimed}`).bind(info.id, ...c).first();
    return back ? { ok: true, mode: req.mode } : { ok: false, why: 'not_confirmed' };
  }
  return res[0].meta.changes === 1 && res[1].meta.changes === 1 ? { ok: true, mode: req.mode } : { ok: false, why: 'refused' };
}
