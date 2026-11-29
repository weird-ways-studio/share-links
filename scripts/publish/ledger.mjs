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
  return async function reserve(key) {
    const release = await (async () => { for (let i = 0; i < 50; i++) { const r = await lock(`${file}.lock`); if (r) return r; await sleep(100); } })();
    if (!release) throw new BudgetError('the write ledger stayed locked');
    let at;
    try {
      const t = now(), day = new Date(t).toISOString().slice(0, 10);
      const l = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { day, count: 0, last: {} };
      if (l.day !== day) Object.assign(l, { day, count: 0 });
      if (l.count + 1 > DAILY) throw new BudgetError(`the daily write budget (${DAILY}) is used up for ${day} UTC`);
      at = Math.max(t, (l.last[key] ?? -Infinity) + SPACING);
      l.count += 1; l.last[key] = at;
      for (const [k, v] of Object.entries(l.last)) if (v < t - 86_400_000) delete l.last[k];
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(l)); fs.renameSync(`${file}.tmp`, file);
    } finally { await release(); }
    if (at > now()) await sleep(at - now());
  };
}
