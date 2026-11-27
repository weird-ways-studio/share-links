// Test-only stand-in for Cloudflare KV with eventual consistency (plan 2.3.2, DOCS: KV is eventually consistent,
// including cached misses). Each write becomes visible after its own delay, so keys can appear in any order; an
// overwritten key keeps answering its older value until the newer one is visible; and a read that misses is
// remembered for MISS_TTL even after the key is written.
import { sha256Hex } from '../src/token.mjs';

export const MISS_TTL = 60_000;

export class EventualKV {
  constructor(now) { this.now = now; this.writes = new Map(); this.misses = new Map(); this.fail = null; this.gets = 0; }
  put(key, value, delay = 0) {
    if (!this.writes.has(key)) this.writes.set(key, []);
    this.writes.get(key).push({ value, visibleAt: this.now() + delay });
  }
  async get(key, type = 'text') {
    this.gets++;
    if (this.fail) throw this.fail;
    const t = this.now();
    if ((this.misses.get(key) ?? -1) > t) return null;
    const seen = (this.writes.get(key) ?? []).filter((w) => w.visibleAt <= t);
    if (seen.length === 0) { this.misses.set(key, t + MISS_TTL); return null; }
    const v = seen.reduce((a, b) => (b.visibleAt >= a.visibleAt ? b : a)).value;
    if (type === 'arrayBuffer') return typeof v === 'string' ? new TextEncoder().encode(v).buffer : v.slice(0);
    return typeof v === 'string' ? v : new TextDecoder().decode(v);
  }
}

// Publishes a release the way the publisher (C6) will: blobs, then the manifest, then the pointer.
// files: { path: string | Uint8Array }. delays: { blob, manifest, pointer } visibility delays in ms.
export async function publish(kv, app, version, files, { previous = null, seq = 1, created = 1, delays = {} } = {}) {
  const manifest = { version, created, files: {} };
  for (const [path, content] of Object.entries(files)) {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    const sha256 = await sha256Hex(bytes);
    manifest.files[path] = { sha256, size: bytes.byteLength };
    kv.put(`blob/${sha256}`, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      typeof delays.blob === 'function' ? delays.blob(path) : delays.blob ?? 0);
  }
  kv.put(`app/${app}/v/${version}`, JSON.stringify(manifest), delays.manifest ?? 0);
  kv.put(`app/${app}/pointer`, JSON.stringify({ current: version, previous, seq }), delays.pointer ?? 0);
  return manifest;
}
