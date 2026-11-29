// Test-only stand-in for a Cloudflare D1 binding over node:sqlite, faithful where the dashboard's correctness
// depends on it (design docs/reviews/C4-refine-design.md section 2, harness): a batch is one transaction (a failing
// statement rolls the whole batch back); a conditional statement matching no row reports changes: 0, not an error;
// foreign keys are enforced. Fault hooks: failAt (the batch's statement index that throws, rolling back), loseAck
// (commit, then throw as a lost acknowledgement), hold (an async function awaited before each batch, so tests can
// interleave independent handlers between transactions). Card C5a: failRead (a function of the SQL; a plain .all() or
// .first() whose SQL it accepts throws, as a failed D1 read does) and D1's limit of 100 bound values per statement.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

class Stmt {
  constructor(d1, sql, params = []) { this.d1 = d1; this.sql = sql; this.params = params; }
  bind(...params) { return new Stmt(this.d1, this.sql, params); }
  exec() {
    if (this.params.length > 100) throw new Error('too many SQL variables');
    this.d1.seen.push(this.sql);
    const s = this.d1.db.prepare(this.sql);
    if (/^\s*(SELECT|WITH)\b/i.test(this.sql)) return { results: s.all(...this.params), meta: { changes: 0 } };
    const r = s.run(...this.params);
    return { results: [], meta: { changes: Number(r.changes) } };
  }
  read() { if (this.d1.failRead?.(this.sql)) throw new Error('injected read failure'); return this.exec(); }
  async first() { return this.read().results[0] ?? null; }
  async all() { return this.read(); }
  async run() { // C5b: failRun throws; holdRun delays a write (a slow request) before it runs
    if (this.d1.holdRun) await this.d1.holdRun(this.sql);
    if (this.d1.failRun?.(this.sql)) throw new Error('injected write failure');
    return this.exec();
  }
}

export class FakeD1 {
  constructor(...schemaFiles) {
    this.db = new DatabaseSync(':memory:');
    this.db.exec('PRAGMA foreign_keys = ON');
    for (const f of schemaFiles) this.db.exec(readFileSync(f, 'utf8'));
    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.failRun = null; this.holdRun = null; this.seen = [];
  }
  prepare(sql) { return new Stmt(this, sql); }
  async batch(stmts) {
    if (this.hold) await this.hold();
    this.batches++;
    this.db.exec('BEGIN');
    let out;
    try {
      out = stmts.map((s, i) => {
        if (this.failAt === i) throw new Error('injected statement failure');
        return s.exec();
      });
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    this.db.exec('COMMIT');
    if (this.loseAck) throw new Error('injected lost acknowledgement');
    return out;
  }
}
