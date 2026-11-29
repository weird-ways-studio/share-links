// Card C6: the releases KV wrapper (Cloudflare KV REST values API, DOCS). GET and PUT only: there is deliberately no
// DELETE (C6-refine-design.md item 7). The key goes only into the Authorization header; errors never carry it.
import { childEnv } from './freeze.mjs';

const API = 'https://api.cloudflare.com/client/v4';
export class KvError extends Error {}

// Redacts the key, the ids and any 32-hex or longer run from text that leaves the publisher (item 8).
export const redactor = (...secrets) => (text) => {
  let t = String(text);
  for (const s of secrets.filter((x) => typeof x === 'string' && x.length >= 8)) t = t.split(s).join('[redacted]');
  return t.replace(/[0-9a-f]{32,}/gi, '[redacted]');
};

export function kvApi({ token, account, namespace, fetch: f = fetch }) {
  const red = redactor(token, account, namespace);
  const url = (key) => `${API}/accounts/${account}/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`;
  const call = async (method, key, body) => {
    let r;
    try { r = await f(url(key), { method, body, headers: { authorization: `Bearer ${token}` } }); }
    catch (e) { throw new KvError(red(`${method} ${key}: no answer (${e?.message ?? e})`)); }
    return r;
  };
  return {
    async get(key) { // Buffer, or null when the store answers 404 (which may be a stale miss)
      const r = await call('GET', key);
      if (r.status === 404) return null;
      if (r.status !== 200) throw new KvError(red(`GET ${key}: answered ${r.status}`));
      return Buffer.from(await r.arrayBuffer());
    },
    async put(key, bytes) {
      const r = await call('PUT', key, bytes);
      if (r.status !== 200) throw new KvError(red(`PUT ${key}: answered ${r.status}`));
    },
  };
}

// The app lock and the ledger lock: an exclusive non-blocking flock(1) held by a child whose stdin is a pipe from
// this process, so the lock is released when this process dies. The child gets the allowlist environment only.
export async function lock(file, spawn) {
  const child = spawn('flock', ['-n', '-x', file, '-c', 'echo held; exec cat >/dev/null'], { env: childEnv(), stdio: ['pipe', 'pipe', 'ignore'] });
  const held = await new Promise((ok) => {
    child.stdout.once('data', () => ok(true));
    child.once('exit', () => ok(false));
    child.once('error', () => ok(false));
  });
  if (!held) return null;
  return () => new Promise((ok) => { child.once('exit', ok); child.stdin.end(); });
}
