// Link tokens (plan 2.2.1): 128 random bits, written as 22 base64url characters. The registry stores only
// hashToken(token); the dashboard (C4) mints with mintToken and stores hashToken -- one shared contract.
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

export const isToken = (t) => typeof t === 'string' && TOKEN.test(t);

export function mintToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // Web Crypto CSPRNG
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// SHA-256 of bytes as 64 lowercase hex characters (also the release blob digest, card C1b).
export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// SHA-256 of the token string's ASCII bytes, as 64 lowercase hex characters.
export const hashToken = (token) => sha256Hex(new TextEncoder().encode(token));
