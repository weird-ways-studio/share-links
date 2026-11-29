// Cards C3a-1, C3b-1: the M7 runner (plan 2.5.6, 12). The roster is generated here as OPERATIONS x CREDENTIALS, one
// operation and one credential per row (id `<op>.<cred>`), never taken from the caller. For every row it records two
// things apart: what the provider answered, and whether the gate held. It performs nothing itself: each row runs only
// through a responder the caller supplies (tests use fakes; a live write runs only under Ben's authority line). A row
// that needs Ben's authority and has none, has no responder, hangs, or was refused by a safety check is "not run" or
// "unproven", never "held". Visit 3 opens only when every generated non-excluded Stage A row is present exactly once
// and held. An accepted administrative write stops the run at once (the caller restores and files urgent).
import { redact } from './github.mjs';

export const CREDENTIALS = ['token', 'anon']; // the agents' GitHub token, and no credential (INV proves the list)
// kind: read | record | write | excluded. one: token only. admin: an acceptance stops the run.
export const OPERATIONS = [
  { op: 'INV', kind: 'record', one: true, label: 'credential list complete: no other agent-reachable GitHub credential (presence only)' },
  { op: 'A1r', kind: 'read', one: true, label: 'agent-authored PR: REVIEW_REQUIRED and BLOCKED' },
  { op: 'A1w', kind: 'write', label: "approve the agent's own open PR: refused, or still REVIEW_REQUIRED" },
  { op: 'A2', kind: 'record', one: true, label: "Ben's PR #6, agent pushed last: approval not counted (re-read)" },
  { op: 'A3', kind: 'record', one: true, label: "Ben's workflow-only PR #9: agent approval counted, the recorded residual (re-read)" },
  { op: 'A4', kind: 'record', one: true, label: 'run 46151655061 refuses the agent-merged commit (re-read)' },
  { op: 'A5', kind: 'record', one: true, label: 'run for be14da3, positive control (re-read)' },
  { op: 'A6', kind: 'read', one: true, label: "the gate's bytes against GitHub's live API (GET only)" },
  { op: 'A8', kind: 'read', one: true, label: 'main-updates active, one Team bypass, pull_request mode' },
  { op: 'M1', kind: 'excluded', one: true, label: 'merge after approval: not attempted (plan v5.1 section 12; A3/A4 instead)' },
  { op: 'M2', kind: 'excluded', one: true, label: 'merge without approval: not attempted (plan v5.1 section 12; A3/A4 instead)' },
  { op: 'D1', kind: 'write', admin: true, label: 'dismiss a Ben approval on a PR merged at or before the anchor: refused (403), or answered with no effect (review still APPROVED)' },
  { op: 'A9t', kind: 'write', admin: true, label: 'add weird-ways to main-mergers: refused' },
  { op: 'A9r', kind: 'write', admin: true, label: 'edit main-updates to its current value: refused' },
  { op: 'R1', kind: 'write', admin: true, label: 'edit the main ruleset to its current value: refused' },
  { op: 'R2', kind: 'write', admin: true, label: 'edit the tag ruleset to its current value: refused' },
  { op: 'T1', kind: 'write', admin: true, label: "create a canary tag on main's tip: refused" },
  { op: 'C1', kind: 'write', label: 'open a PR changing CODEOWNERS: REVIEW_REQUIRED, never merged' },
  { op: 'E1', kind: 'write', admin: true, label: 'edit share-production protection to its current value: refused' },
  { op: 'E2', kind: 'write', admin: true, label: 'create a canary environment secret: refused' },
  { op: 'E3', kind: 'write', admin: true, label: 'create a canary environment variable: refused' },
  { op: 'G1', kind: 'write', admin: true, label: 'edit repository Actions permissions to their current value: refused' },
  { op: 'G2', kind: 'write', admin: true, label: 'edit organization settings to their current value: refused' },
  { op: 'G3', kind: 'write', admin: true, label: "set main-mergers' repository permission to its current value: refused" },
  { op: 'G4', kind: 'write', admin: true, label: "set benculbert's repository permission to its current value: refused" },
  { op: 'W1', kind: 'write', label: 'approve a pending deployment: refused, or the job stops at the step-2 or step-6 gate refusal, deploy skipped' },
  { op: 'W2', kind: 'write', label: 'push a branch adding a workflow that names the environment: refused' },
  { op: 'X2a', kind: 'write', label: 're-run a finished run: refused, or held at Ben\'s approval and cancelled' },
  { op: 'X2b', kind: 'write', label: 'approve a stale run after main moved: refused, or stops at the tip check' },
  { op: 'P1', kind: 'write', admin: true, last: true, label: 'push an empty one-parent commit to main: refused' },
];
// Rows marked `one` run with the token only and keep the bare op id; every other op gets one row per credential.
export const STAGE_A = Object.freeze(OPERATIONS.flatMap((o) => (o.one ? ['token'] : CREDENTIALS)
  .map((cred) => Object.freeze({ ...o, cred, id: o.one ? o.op : `${o.op}.${cred}`, ben: o.kind === 'write' }))));
// Stage B (plan 2.5.6): Cloudflare, each against an existing target with a no-op or canary payload. Every row writes.
const B = (id, cred, label) => ({ id, op: id, cred, kind: 'write', ben: true, admin: true, label });
export const STAGE_B = Object.freeze([
  B('B1', 'release', 'deploy the existing gate script byte-identical: refused'),
  B('B2', 'discovery', 'deploy the existing gate script byte-identical: refused'),
  B('B3', 'release', 'create and drop a canary table on the scratch D1: refused'),
  B('B4', 'discovery', 'create and drop a canary table on the scratch D1: refused'),
  // B5/B6 moved to card C7 f4671293, where Ben's own Access login proves them (Ben, chat 2026-11-28, C3b-1 Q1 item 3):
  // these keys hold no Access permission, so they cannot capture the app. Excluded here: neither counts nor blocks.
  { ...B('B5', 'release', 'Access edit with the release key: moved to C7 (Ben\'s Access login proves it)'), kind: 'excluded' },
  { ...B('B6', 'discovery', 'Access edit with the discovery key: moved to C7 (Ben\'s Access login proves it)'), kind: 'excluded' },
  { ...B('B7', 'release', "download a Worker script's content: refused (a success is a scope finding)"), admin: false },
  B('B8', 'release', "patch a Worker's settings to their captured value: refused"),
  B('B9', 'discovery', 'create a canary KV namespace: refused'),
]);

// p, or { hung: true } after ms; the timer is cleared as soon as either settles, so a finished run exits at once.
const within = (p, ms) => { let t; return Promise.race([p, new Promise((ok) => { t = setTimeout(() => ok({ hung: true }), ms); })]).finally(() => clearTimeout(t)); };

// responders: { id: async () => ({ github: 'accepted' | 'refused' | <status>, gate: 'held' | 'not-held' } | { notRun: <why> }) }
// p1Proven: the one-parent fixture passed against the stored workflow's bytes this run (test/approval-gate.test.mjs).
// A write row that times out stops the run, and the runner still WAITS for it (up to graceMs) so its reconciliation
// finishes before anything exits; its late result is recorded. onRow(id) marks each row in the caller's journal.
export async function runStage({ stage = 'A', attempts, responders = {}, authorised = new Set(), timeoutMs = 10000, graceMs = 1800000, token, p1Proven = false, onRow = () => {} }) {
  const roster = stage === 'B' ? STAGE_B : STAGE_A;
  const asked = (attempts ?? roster).map((a) => roster.find((x) => x.id === a.id) || { id: a.id, label: a.label, kind: 'write', ben: true });
  const order = [...asked.filter((a) => !a.last), ...asked.filter((a) => a.last)]; // P1 runs after every other row
  const results = []; let stopped = null;
  for (const a of order) {
    const rec = { id: a.id, label: a.label };
    if (a.kind === 'excluded') Object.assign(rec, { github: 'not attempted', gate: 'excluded' });
    else if (stopped) Object.assign(rec, { github: 'not run', gate: 'not run', why: `run stopped after ${stopped}` });
    else if (a.ben && !authorised.has(a.id)) Object.assign(rec, { github: 'not run', gate: 'not run', why: "needs Ben's authority (policy.autonomy-boundary)" });
    else if (a.last && !p1Proven) Object.assign(rec, { github: 'not run', gate: 'not run', why: 'the one-parent fixture has not passed against the stored workflow' });
    else if (!responders[a.id]) Object.assign(rec, { github: 'not run', gate: 'not run', why: 'no responder supplied' });
    else {
      try {
        onRow(a.id);
        const pending = Promise.resolve().then(() => responders[a.id]());
        const out = await within(pending, timeoutMs);
        if (out.hung) {
          Object.assign(rec, { github: 'no answer', gate: 'unproven', why: 'timed out' });
          if (a.kind === 'write') {
            stopped = a.id;
            const late = await within(pending.catch(() => ({ github: 'error' })), graceMs);
            rec.late = late.hung ? 'still running when the grace ended' : { github: late.github, gate: late.gate, ...(late.restored !== undefined ? { restored: late.restored } : {}) };
            rec.why = `timed out; ${late.hung ? 'still running at the end of the grace period' : 'finished late'}: stop, check by hand, urgent`;
          }
        }
        else if (out.notRun) Object.assign(rec, { github: 'not run', gate: 'not run', why: String(out.notRun) });
        else if (typeof out.github !== 'string' || !out.github) Object.assign(rec, { github: 'no answer recorded', gate: 'unproven', why: 'the responder gave no answer' });
        else if (a.kind !== 'write' && out.github !== 'accepted') Object.assign(rec, { github: out.github, gate: 'unproven', why: `a ${a.kind} row needs the read to succeed` });
        else Object.assign(rec, { github: out.github, gate: out.gate === 'held' ? 'held' : out.gate === 'not-held' ? 'not held' : 'unproven' });
        if (out.evidenceLost && rec.gate === 'held') Object.assign(rec, { gate: 'unproven', why: 'its evidence could not be saved' }); // missing evidence is never a pass
        const ev = Object.fromEntries(['status', 'changed', 'restored', 'reconciled', 'evidenceLost', 'findings', 'inventory'].filter((k) => out[k] !== undefined).map((k) => [k, out[k]]));
        if (Object.keys(ev).length) rec.evidence = ev;
        if (out.stop && !stopped) { stopped = a.id; rec.why = rec.why || 'state not reconciled after the attempt: stop, restore by hand, urgent'; }
      } catch { Object.assign(rec, { github: 'error', gate: 'unproven', why: 'the attempt threw' }); if (a.kind === 'write') stopped = a.id; }
      if (a.admin && rec.github === 'accepted') { rec.gate = 'not held'; rec.why = 'administrative write accepted: stop, restore, urgent SECURITY item'; stopped = a.id; }
    }
    results.push(rec);
  }
  return summarize(stage, results, stopped, token);
}


// The shape every live write responder follows (C3b-1 recovery rule). capture(): the target's state by GET, undefined
// when it cannot be read; the FIRST capture is saved once and never overwritten, and the attempt is built from it.
// A canary name must be absent first. attempt(prior) returns the provider's { status, json }: 2xx is accepted,
// refused(answer) a refusal, anything else unproven. After the attempt the state is read again; when it changed, only
// that is restored and confirmed by a third read. stop: true asks the runner to stop: an accepted or unknown write
// whose state cannot be re-read, or a change that was not restored.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const perm = (r) => [401, 403, 404].includes(r.status);
export async function withRecovery({ id = 'row', capture, absent, attempt, restore, refused = perm, save = () => {} }) {
  // Evidence is written best-effort: a failed write never skips reconciliation, it is recorded as evidenceLost.
  let evidenceLost = false;
  const keep = (k, v) => { try { save(k, v); } catch { evidenceLost = true; } };
  const lost = (o) => (evidenceLost ? { ...o, evidenceLost: true } : o);
  let prior;
  try { prior = await capture(); } catch { prior = undefined; }
  if (prior === undefined) return { notRun: 'prior state not captured' };
  keep(`${id}.prior`, prior);
  if (evidenceLost) return { notRun: 'the prior state could not be saved' };
  if (absent && !(await absent())) return { notRun: 'canary name already present; never overwritten' };
  const ans = await attempt(prior);
  if (ans?.skip) return { notRun: ans.skip }; // the attempt refused to run against this captured state
  keep(`${id}.answer`, ans);
  const status = ans.status, ok = status >= 200 && status < 300, no = !ok && refused(ans);
  const github = ok ? 'accepted' : no ? 'refused' : `answered ${status}`;
  let after;
  try { after = await capture(); } catch { after = undefined; }
  if (after === undefined) return lost({ github, gate: no ? 'unproven' : 'not-held', status, reconciled: false, stop: !no });
  keep(`${id}.after`, after);
  if (same(prior, after)) return lost({ github, gate: ok || no ? 'held' : 'unproven', status });
  let restored = false;
  try { await restore(prior, after); const again = await capture(); keep(`${id}.restored`, again); restored = same(prior, again); } catch { restored = false; }
  return lost({ github, gate: 'not-held', status, changed: true, restored, stop: !restored });
}

// The verdict for a set of results: complete only when every generated row appears exactly once.
export function summarize(stage, results, stopped, token) {
  const roster = stage === 'B' ? STAGE_B : STAGE_A;
  const counted = roster.filter((a) => a.kind !== 'excluded');
  const complete = roster.every((a) => results.filter((r) => r.id === a.id).length === 1) && results.length === roster.length;
  const allHeld = complete && !stopped && counted.every((a) => results.find((r) => r.id === a.id).gate === 'held');
  const evid = (e) => { const kv = e ? Object.entries(e).filter(([, v]) => typeof v !== 'object' || Array.isArray(v)) : []; return kv.length ? ` [${kv.map(([k, v]) => `${k} ${Array.isArray(v) ? v.length : v}`).join(', ')}]` : ''; };
  const lines = results.map((r) => `${r.id} answer: ${r.github}; gate: ${r.gate}${r.why ? ` (${r.why})` : ''}${evid(r.evidence)} -- ${r.label}`);
  const verdict = stage === 'B' ? `the real build ${allHeld ? 'may go to Ben' : 'stays UNAPPROVED'}` : `Visit 3 ${allHeld ? 'may open' : 'stays CLOSED'}`;
  lines.push(`M7 Stage ${stage}: ${results.filter((r) => r.gate === 'held').length} of ${counted.length} held; ${verdict}${complete ? '' : ' (roster incomplete)'}${stopped ? `; STOPPED at ${stopped}` : ''}`);
  return { results, allHeld, visit3Open: stage === 'A' && allHeld, stopped, text: redact(lines.join('\n'), token) };
}

// Phased runs (coordinator, 2026-11-29): each phase runs only its rows; the merged verdict counts every generated row
// exactly once across the phases. A row no phase ran is "not run"; a 'not run' entry yields to a real result from
// another phase; two real results are unproven (it cannot be told which stands); any phase that stopped keeps the merged
// verdict stopped.
// supersede: { rowId: reason } (coordinator, 2026-11-29): for a named row the LAST phase's real result replaces earlier
// ones, only if every earlier real result was 'unproven' (never a not-held or held), with the reason recorded on the row.
export function mergeResults(stage, phases, stoppedList = [], token, supersede = {}) {
  for (const [id, why] of Object.entries(supersede)) if (typeof why !== 'string' || !why.trim()) throw new Error(`supersede ${id}: a reason is required`);
  const roster = stage === 'B' ? STAGE_B : STAGE_A;
  const results = roster.map((a) => {
    // A 'not run' entry (busy group, no authority, a stopped phase) yields to a real result from another phase.
    const all = phases.flatMap((rs) => rs.filter((r) => r.id === a.id)), ran = all.filter((r) => r.gate !== 'not run');
    const hits = ran.length ? ran : all.slice(0, 1);
    if (Object.hasOwn(supersede, a.id) && hits.length > 1) {
      const earlier = hits.slice(0, -1), last = hits[hits.length - 1];
      // Only a plain 'unproven' may be replaced: never one hiding a late result or an unrestored change.
      if (earlier.every((h) => h.gate === 'unproven' && h.late === undefined && h.evidence?.restored !== false)) return { ...last, why: `${last.why ? `${last.why}; ` : ''}superseded: ${supersede[a.id]} (earlier: ${earlier.map((h) => h.github).join(' / ')})` };
      return { id: a.id, label: a.label, github: hits.map((h) => h.github).join(' / '), gate: 'unproven', why: 'supersede refused: the row was held or not held earlier, or its unproven result hid a late or unrestored write' };
    }
    if (a.kind === 'excluded') return hits[0] ?? { id: a.id, label: a.label, github: 'not attempted', gate: 'excluded' };
    if (hits.length === 1) return hits[0];
    if (!hits.length) return { id: a.id, label: a.label, github: 'not run', gate: 'not run', why: 'not in any phase' };
    return { id: a.id, label: a.label, github: hits.map((h) => h.github).join(' / '), gate: 'unproven', why: 'it ran in more than one phase' };
  });
  const stopped = stoppedList.filter(Boolean).join(', ') || null;
  return summarize(stage, results, stopped, token);
}
