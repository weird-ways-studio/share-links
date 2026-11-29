// Card C6: this publisher's shared daily KV write budget (C6-refine-design.md item 8). One file for every app and mode,
// changed only under its own lock; each write is reserved before its request is sent, so a crash or lost response
// still counts it. Writes to the same key are spaced at least 1 s apart across runs and apps (DOCS: 1 write/s/key).
// 800 is this publisher's budget, not a claim about the account's remaining capacity (other clients count too).
import fs from 'node:fs';
import path from 'node:path';

export const DAILY = 800, SPACING = 1000;
export class BudgetError extends Error {}

export function writeLedger({ state, lock, now, sleep }) {
  const file = path.join(state, 'writes.json');
  // reserve(key, send): counts the write, waits out the key's spacing and runs send() -- all under the ledger lock, so
  // no other publisher can dispatch a write in between (the request is sent while the lock is held).
  return async function reserve(key, send) {
    const release = await (async () => { for (let i = 0; i < 600; i++) { const r = await lock(`${file}.lock`); if (r) return r; await sleep(100); } })();
    if (!release) throw new BudgetError('the write ledger stayed locked');
    try {
      const t = now(), day = new Date(t).toISOString().slice(0, 10);
      const l = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { day, count: 0, last: {} };
      if (l.day !== day) Object.assign(l, { day, count: 0 });
      // A send left unfinished means its publisher died mid-request (the lock is free only once it is gone): its write
      // may have landed up to now, so that key's spacing restarts from now.
      if (l.inflight) { l.last[l.inflight] = Math.max(l.last[l.inflight] ?? 0, t); delete l.inflight; }
      if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
      const at = (l.last[key] ?? -Infinity) + SPACING;
      if (at > t) await sleep(at - t);
      const put = () => { fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file); };
      l.count += 1; l.last[key] = now(); l.inflight = key;
      for (const [k, v] of Object.entries(l.last)) if (v < now() - 86_400_000) delete l.last[k];
      put(); // counted before sending
      try { return await send(); } finally { l.last[key] = now(); delete l.inflight; put(); } // spacing from the request's end
    } finally { await release(); }
  };
}
