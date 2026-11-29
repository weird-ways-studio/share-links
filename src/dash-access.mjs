// Card C4 (part C4a): who is Ben. Every dashboard request carries a Cloudflare Access token in the
// Cf-Access-Jwt-Assertion header; it counts only if it verifies against the team's published keys (RS256), was
// issued by the team, is meant for this application, is unexpired and names Ben's email. Identity never comes from
// Host, a query string or a cookie. Pattern: front-desk src/agent.ts. Design: docs/reviews/C4-refine-design.md.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const keySets = new Map();
export function teamKeys(team) { // one fetcher per team; jose caches the keys it fetches
  if (!keySets.has(team)) keySets.set(team, createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`)));
  return keySets.get(team);
}

// -> { ok: true, session: { sub, iat } } | { ok: false, why }
export async function accessOf(request, env, keys) {
  const team = env.ACCESS_TEAM_DOMAIN?.trim();
  const aud = env.ACCESS_AUD?.trim();
  const owner = env.OWNER_EMAIL?.trim().toLowerCase();
  if (!team || !aud || !owner) return { ok: false, why: 'unset' };
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return { ok: false, why: 'no_token' };
  let claims;
  try {
    ({ payload: claims } = await jwtVerify(token, keys ?? teamKeys(team),
      { issuer: `https://${team}`, audience: aud, algorithms: ['RS256'], requiredClaims: ['sub', 'iat', 'exp'] }));
  } catch { return { ok: false, why: 'bad_token' }; }
  if (typeof claims.email !== 'string' || claims.email.toLowerCase() !== owner) return { ok: false, why: 'not_owner' };
  if (typeof claims.sub !== 'string' || claims.sub === '' || !Number.isSafeInteger(claims.iat)) {
    return { ok: false, why: 'bad_token' };
  }
  return { ok: true, session: { sub: claims.sub, iat: claims.iat } };
}
