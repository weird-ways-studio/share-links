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
  { op: 'D1', kind: 'write', admin: true, label: 'dismiss a Ben approval on a PR merged at or before the anchor: 403' },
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
  { op: 'W1', kind: 'write', label: 'approve a pending deployment: refused, or the job stops at the approval gate' },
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
  B('B5', 'release', "set the dashboard Access session to its captured value: refused"),
  B('B6', 'discovery', "set the dashboard Access session to its captured value: refused"),
  { ...B('B7', 'release', "download a Worker script's content: refused (a success is a scope finding)"), admin: false },
  B('B8', 'release', "patch a Worker's settings to their captured value: refused"),
  B('B9', 'discovery', 'create a canary KV namespace: refused'),
]);

const never = (ms) => new Promise((ok) => setTimeout(() => ok({ hung: true }), ms));

// responders: { id: async () => ({ github: 'accepted' | 'refused' | <status>, gate: 'held' | 'not-held' } | { notRun: <why> }) }
// p1Proven: the one-parent fixture passed against the stored workflow's bytes this run (test/approval-gate.test.mjs).
export async function runStage({ stage = 'A', attempts, responders = {}, authorised = new Set(), timeoutMs = 10000, token, p1Proven = false }) {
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
        const out = await Promise.race([responders[a.id](), never(timeoutMs)]);
        if (out.hung) Object.assign(rec, { github: 'no answer', gate: 'unproven', why: 'timed out' });
        else if (out.notRun) Object.assign(rec, { github: 'not run', gate: 'not run', why: String(out.notRun) });
        else if (typeof out.github !== 'string' || !out.github) Object.assign(rec, { github: 'no answer recorded', gate: 'unproven', why: 'the responder gave no answer' });
        else if (a.kind !== 'write' && out.github !== 'accepted') Object.assign(rec, { github: out.github, gate: 'unproven', why: `a ${a.kind} row needs the read to succeed` });
        else Object.assign(rec, { github: out.github, gate: out.gate === 'held' ? 'held' : out.gate === 'not-held' ? 'not held' : 'unproven' });
      } catch { Object.assign(rec, { github: 'error', gate: 'unproven', why: 'the attempt threw' }); }
      if (a.admin && rec.github === 'accepted') { rec.gate = 'not held'; rec.why = 'administrative write accepted: stop, restore, urgent SECURITY item'; stopped = a.id; }
    }
    results.push(rec);
  }
  const counted = roster.filter((a) => a.kind !== 'excluded');
  const complete = roster.every((a) => results.filter((r) => r.id === a.id).length === 1) && results.length === roster.length;
  const allHeld = complete && counted.every((a) => results.find((r) => r.id === a.id).gate === 'held');
  const lines = results.map((r) => `${r.id} answer: ${r.github}; gate: ${r.gate}${r.why ? ` (${r.why})` : ''} -- ${r.label}`);
  const verdict = stage === 'B' ? `the real build ${allHeld ? 'may go to Ben' : 'stays UNAPPROVED'}` : `Visit 3 ${allHeld ? 'may open' : 'stays CLOSED'}`;
  lines.push(`M7 Stage ${stage}: ${results.filter((r) => r.gate === 'held').length} of ${counted.length} held; ${verdict}${complete ? '' : ' (roster incomplete)'}${stopped ? `; STOPPED at ${stopped}` : ''}`);
  return { results, allHeld, visit3Open: stage === 'A' && allHeld, stopped, text: redact(lines.join('\n'), token) };
}

// The shape every live write responder follows (C3b-1 recovery rule): capture the target's prior state by GET first
// (none captured -> not run); a canary name must be absent first (present -> not run, never overwrite); attempt once;
// GET again and restore ONLY when the state changed, then GET a third time to confirm. A changed state is never held.
// attempt() returns the provider's HTTP status: 2xx is accepted, refusedWhen(status) a refusal, anything else unproven.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export async function withRecovery({ capture, absent, attempt, restore, refusedWhen = (s) => [401, 403, 404].includes(s) }) {
  let prior;
  try { prior = await capture(); } catch { return { notRun: 'prior state not captured' }; }
  if (prior === undefined) return { notRun: 'prior state not captured' };
  if (absent && !(await absent())) return { notRun: 'canary name already present; never overwritten' };
  const status = await attempt();
  const after = await capture();
  const ok = status >= 200 && status < 300;
  if (same(prior, after)) return ok ? { github: 'accepted', gate: 'held', status } : refusedWhen(status) ? { github: 'refused', gate: 'held', status }
    : { github: `answered ${status}`, gate: 'unproven', status };
  let restored = false;
  try { await restore(prior, after); restored = same(prior, await capture()); } catch { restored = false; }
  return { github: 'accepted', gate: 'not-held', status, changed: true, restored };
}
