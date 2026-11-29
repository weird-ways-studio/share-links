// Test-only software passkey: a real P-256 key, a real COSE public key, real authenticator data and real ECDSA
// signatures, so the dashboard's @simplewebauthn/server verification runs exactly as in production.
const enc = new TextEncoder();
export const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; } return out; };

function derFromRaw(raw) { // WebCrypto gives r||s; WebAuthn ES256 signatures are DER
  const int = (b) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; b = b.slice(i);
    return b[0] & 0x80 ? cat(Uint8Array.of(0x02, b.length + 1, 0), b) : cat(Uint8Array.of(0x02, b.length), b); };
  const body = cat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return cat(Uint8Array.of(0x30, body.length), body);
}

export async function softPasskey(id = b64url(crypto.getRandomValues(new Uint8Array(16)))) {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true,
    ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey)); // 04 || x || y
  const cose = cat(Uint8Array.of(0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20), raw.slice(1, 33),
    Uint8Array.of(0x22, 0x58, 0x20), raw.slice(33));
  let counter = 0;
  const bytesHead = (n) => (n < 24 ? Uint8Array.of(0x40 + n) : n < 256 ? Uint8Array.of(0x58, n) : Uint8Array.of(0x59, n >> 8, n & 255));
  const credId = new Uint8Array(Buffer.from(id, 'base64url'));
  return {
    id, cose,
    // A 'none' attestation registration response, as a browser returns it.
    async register({ challenge, origin, rpId, uv = true, type = 'webauthn.create' }) {
      const authData = cat(await sha256(enc.encode(rpId)), Uint8Array.of(0x41 | (uv ? 0x04 : 0)), Uint8Array.of(0, 0, 0, 0),
        new Uint8Array(16), Uint8Array.of(credId.length >> 8, credId.length & 255), credId, cose);
      const attObj = cat(Uint8Array.of(0xa3, 0x63), enc.encode('fmt'), Uint8Array.of(0x64), enc.encode('none'),
        Uint8Array.of(0x67), enc.encode('attStmt'), Uint8Array.of(0xa0), Uint8Array.of(0x68), enc.encode('authData'),
        bytesHead(authData.length), authData);
      const clientData = enc.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
      return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: { clientDataJSON: b64url(clientData), attestationObject: b64url(attObj), transports: ['internal'] } };
    },
    async assert({ challenge, origin, rpId, uv = true, type = 'webauthn.get' }) {
      const authData = cat(await sha256(enc.encode(rpId)), Uint8Array.of(0x01 | (uv ? 0x04 : 0)),
        Uint8Array.of(0, 0, 0, ++counter));
      const clientData = enc.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
      const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey,
        cat(authData, await sha256(clientData))));
      return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, authenticatorAttachment: 'platform',
        response: { authenticatorData: b64url(authData), clientDataJSON: b64url(clientData),
          signature: b64url(derFromRaw(sig)) } };
    },
  };
}
