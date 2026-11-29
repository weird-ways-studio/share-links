// Card C6b: judge what the gate serves against the publisher's trusted record (C6-refine-design.md item 10; plan
// 2.3.5, T6 detection). The checker (wired in C7, with the canary links) fetches GET /a/<app>/manifest and each listed
// file through /a/<app>/v/<version>/<path>, then calls judgeServed. One rule over three known trusted states:
// the served pointer equals a known state's pointer exactly, the selected version is that state's current or previous,
// and every served file and byte equals that version's trusted snapshot. Established mismatches come first; an
// unreadable answer is never accepted and never hides a mismatch the readable parts show.
import { createHash } from 'node:crypto';

export const PENDING_WINDOW = 30 * 60_000, PROPAGATION_WINDOW = 10 * 60_000;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const norm = (files) => JSON.stringify(Object.keys(files).sort().map((p) => [p, files[p]?.sha256, files[p]?.size]));

// record: the writer's <state>/record/<app>.json. obs: { status, json, assets: { <path>: { status, bytes } } }.
// Returns { state: 'pass' | 'propagating' | 'fail' | 'unreadable', urgent, why }.
export function judgeServed(record, obs, now) {
  const fail = (why) => ({ state: 'fail', urgent: true, why });
  if (record.pending && now - record.pending.started >= PENDING_WINDOW) return fail('stale publish transaction');
  const j = obs.status === 200 ? obs.json : null;
  const unread = (why) => ({ state: 'unreadable', urgent: false, why });
  if (!j?.pointer || typeof j.pointer !== 'object') return unread('the manifest route could not be read');
  const bytes = JSON.stringify({ current: j.pointer.current, previous: j.pointer.previous, seq: j.pointer.seq });
  const fresh = record.completed !== null && now - record.completed < PROPAGATION_WINDOW;
  const known = [['committed', record.committed, true], ['pending', record.pending?.state, !!record.pending], ['prior', record.prior, fresh]];
  const hit = known.find(([, s]) => s && s.pointer === bytes);
  if (!hit) return fail('the served pointer is not one this publisher wrote: pause the app');
  const [name, s, inWindow] = hit;
  if (!inWindow) return fail(`the ${name} pointer is still served after its window`);
  if (typeof j.selected !== 'string' || !j.files || typeof j.files !== 'object') return unread('the selected release could not be read');
  const snap = [s.current, s.previous].find((x) => x?.version === j.selected);
  if (!snap) return fail('the selected version is not the pointer\'s current or previous');
  const fallback = snap === s.previous;
  if (name === 'committed' && fallback && !fresh) return fail('committed release not served (current unreadable past its window)');
  if (norm(j.files) !== norm(snap.files)) return fail('the served file list differs from the trusted snapshot: pause the app');
  let unreadable = 0;
  for (const [p, f] of Object.entries(snap.files)) {
    const a = obs.assets?.[p];
    if (a?.status !== 200 || !a.bytes) { unreadable++; continue; }
    if (a.bytes.length !== f.size || sha(a.bytes) !== f.sha256) return fail(`served ${p} differs from the trusted snapshot: pause the app`);
  }
  if (unreadable) return unread(`${unreadable} listed files could not be read`);
  return name === 'committed' && !fallback ? { state: 'pass', urgent: false, why: 'pointer, files and bytes match' }
    : { state: 'propagating', urgent: false, why: `${name} state${fallback ? ', previous selected' : ''}, inside its window` };
}
