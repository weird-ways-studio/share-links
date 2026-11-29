// Card C4 (part C4a): every owner action is signed by Ben's passkey over that exact action (plan 2.4). A challenge
// is stored with the action's canonical bytes, the Access session and the credential-set revision; it is consumed
// once, in the same D1 batch that writes the action's authorization record. Each guarded batch has exactly one
// guard, on one row, as its first statement; every later statement depends on that row carrying this batch's
// claim, so a lost guard leaves the batch without effect (D1: a zero-row update is not a failure). Success is read
// from the guard and one named one-row completion effect only. Design: docs/reviews/C4-refine-design.md 3.1.
import { verifyAuthenticationResponse } from '@simplewebauthn/server';

export const CHALLENGE_MS = 120_000;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

// actions: { kind: { fields: [name, ...], completion(db, claimed, fields) -> { statements, effect } } }: statements
// are prepared D1 statements, each conditional on `claimed` (an SQL condition with its two parameters); effect is
// the index of the one-row completion effect among them.
// Canonical bytes: a JSON array in the fixed field order; the submitted object must hold exactly those fields.
export function canonicalAction(actions, kind, fields) {
  const spec = Object.hasOwn(actions, kind) ? actions[kind] : null;
  if (!spec || typeof fields !== 'object' || fields === null || Array.isArray(fields)) return null;
  const keys = Object.keys(fields);
  if (keys.length !== spec.fields.length || !spec.fields.every((k) => keys.includes(k))) return null;
  const values = spec.fields.map((k) => fields[k]);
  if (!values.every((v) => typeof v === 'string' ? v.length <= 200 : Number.isSafeInteger(v))) return null;
  return JSON.stringify([kind, ...values]);
}

export async function createActionChallenge(db, actions, { session, kind, fields, rp, now }) {
  const action = canonicalAction(actions, kind, fields);
  if (action === null) return { ok: false, why: 'bad_action' };
  const keys = (await db.prepare('SELECT id FROM passkeys ORDER BY id').all()).results;
  if (keys.length === 0) return { ok: false, why: 'no_passkey' };
  const id = hex(16);
  const challenge = b64url(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare(`INSERT INTO action_challenges (id, challenge, action, sub, iat, cred_rev, expires_at)
    VALUES (?1, ?2, ?3, ?4, ?5, (SELECT cred_rev FROM meta WHERE id = 1), ?6)`)
    .bind(id, challenge, action, session.sub, session.iat, now + CHALLENGE_MS).run();
  return { ok: true, id, action, options: { challenge, rpId: rp.id, timeout: CHALLENGE_MS,
    userVerification: 'required', allowCredentials: keys.map((k) => ({ id: k.id, type: 'public-key' })) } };
}

// -> { ok: true } | { ok: false, why }. Verification happens first; passkey membership, the credential-set
// revision, session, action bytes, expiry and single use are all checked again inside the guard itself.
export async function authorizeAction(db, actions, { session, challengeId, kind, fields, response, rp, now }) {
  const action = canonicalAction(actions, kind, fields);
  if (action === null || typeof challengeId !== 'string') return { ok: false, why: 'bad_action' };
  const ch = await db.prepare('SELECT * FROM action_challenges WHERE id = ?1').bind(challengeId).first();
  if (!ch || ch.used || ch.expires_at <= now || ch.sub !== session.sub || ch.iat !== session.iat || ch.action !== action) {
    return { ok: false, why: 'bad_challenge' };
  }
  const credId = typeof response?.id === 'string' ? response.id : '';
  const key = await db.prepare('SELECT * FROM passkeys WHERE id = ?1').bind(credId).first();
  if (!key) return { ok: false, why: 'unknown_passkey' };
  let result;
  try {
    result = await verifyAuthenticationResponse({ response, expectedChallenge: ch.challenge, expectedOrigin: rp.origin,
      expectedRPID: rp.id, requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(key.public_key), counter: key.counter } });
  } catch { return { ok: false, why: 'bad_assertion' }; }
  if (!result.verified || !result.authenticationInfo.userVerified) return { ok: false, why: 'bad_assertion' };

  const claim = hex(16);
  const claimed = { sql: 'EXISTS (SELECT 1 FROM action_challenges WHERE id = ? AND claim = ?)', params: [challengeId, claim] };
  const done = actions[kind].completion(db, claimed, fields);
  const batch = [
    db.prepare(`UPDATE action_challenges SET used = 1, claim = ?1, committed_at = ?2
      WHERE id = ?3 AND used = 0 AND expires_at > ?2 AND sub = ?4 AND iat = ?5 AND action = ?6
        AND cred_rev = (SELECT cred_rev FROM meta WHERE id = 1) AND EXISTS (SELECT 1 FROM passkeys WHERE id = ?7)`)
      .bind(claim, now, challengeId, session.sub, session.iat, action, key.id),
    db.prepare(`UPDATE passkeys SET counter = ?1 WHERE id = ?2
      AND EXISTS (SELECT 1 FROM action_challenges WHERE id = ?3 AND claim = ?4)`)
      .bind(result.authenticationInfo.newCounter, key.id, challengeId, claim),
    ...done.statements,
  ];
  let res;
  try { res = await db.batch(batch); } catch {
    // Unknown outcome (lost acknowledgement, or rolled back): the guarded row says which handler won.
    const back = await db.prepare('SELECT claim FROM action_challenges WHERE id = ?1').bind(challengeId).first();
    return back?.claim === claim ? { ok: true } : { ok: false, why: 'not_confirmed' };
  }
  const ok = res[0].meta.changes === 1 && res[2 + done.effect].meta.changes === 1;
  return ok ? { ok: true } : { ok: false, why: 'refused' };
}
