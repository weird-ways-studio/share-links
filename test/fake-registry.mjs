// In-memory stand-in for the link registry (the D1 contract in REFINE-C1a.md). Test-only.
import { hashToken, mintToken } from '../src/token.mjs';

export class FakeRegistry {
  constructor({ generation = 7 } = {}) {
    this.state = { generation, closed: 0, paused_all: 0 };
    this.apps = new Map();
    this.links = new Map(); // hash -> row
    this.reads = []; // hashes asked for
    this.fail = null; // Error to throw on read
    this.overrideOn = false; // when true, read returns this.override verbatim
    this.override = undefined;
    this.hold = false; // when true, reads resolve only when release() is called
    this.pending = [];
  }
  addApp(app, paused = 0) { this.apps.set(app, { paused }); }
  async addLink(app, expires_at, id = this.links.size + 1) {
    const token = mintToken();
    this.links.set(await hashToken(token), { id, app, expires_at, revoked: 0 });
    return token;
  }
  async row(token) { return this.links.get(await hashToken(token)); }
  read(hash, app) {
    this.reads.push(hash);
    if (this.fail) return Promise.reject(this.fail);
    const link = this.links.get(hash);
    const snap = this.overrideOn ? this.override : {
      state: { ...this.state },
      app: this.apps.has(app) ? { ...this.apps.get(app) } : null,
      link: link ? { ...link } : null,
    };
    if (!this.hold) return Promise.resolve(snap);
    return new Promise((resolve) => this.pending.push(() => resolve(snap)));
  }
  release() { this.pending.shift()(); }
  async untilPending(n) { while (this.pending.length < n) await new Promise((r) => setImmediate(r)); }
}
