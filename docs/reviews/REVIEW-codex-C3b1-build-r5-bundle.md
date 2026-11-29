# Codex build review r5 (narrowed, one round by Ben's yes): card C3b-1 Step A

Authority for this round: Ben answered "Yes" in chat on 2026-11-28 to the coordinator's question, which included "(1) one more narrowed Codex round, r5, on the 5 open r4 fix-now findings". Scope: (1) the five r4 fix-now findings, each with the builder's response; (2) EVERY line changed since r4 (diff share-links 013c2e5..a437b6d below; studio-os unchanged since r4 at f25edaa); (3) consequential effects of those lines only. Sort findings fix-now / later / drift / refinement gap with reasons; end with "fix-now count: N".

Settled by Ben in the same answer (not for re-review): (2) C3b-1 stays one card past the 200-line stop (one-action exception, rules.7.7); (3) B5/B6 move to card C7, where Ben's own Access login proves them, no new credential; (4) the state-loss behaviour is accepted (a duplicate alert is possible, a silenced one never); (5) the snooze policy is accepted (any snooze re-alerts; silencing means disabling the timer).

## r4's five open fix-now findings (verbatim from REVIEW-codex-C3b1-build-r4.md)
1. **Fix-now — The save wrapper defeats the required prior-state persistence check.**  
   Location: `responders.mjs`, `evidence()`, both stage factories and their `rec()` helpers.

   Both factories now pass the swallowing `ev.save` into `withRecovery()`. When `${id}.prior` cannot be written, that wrapper marks the row but returns normally. Consequently, `withRecovery()` never sets its own `evidenceLost` flag and proceeds with the mutation despite having no saved recovery capture.

   Marking the returned result unproven happens **after** the mutation. It cannot replace the prerequisite, especially for operations whose restoration requires Ben.

   Preserve a fallible, required prior-state save while keeping post-mutation evidence saves recovery-safe. Add a stage-factory regression where `.prior` fails and assert that **no mutation request is sent**. The existing direct `withRecovery()` test does not exercise this composition.

2. **Fix-now — Uncertain approvals still treat a possibly stale observation as reconciliation.**  
   Location: `responders.mjs`, `approve()`.

   Comparing environment identities fixes the same-count/different-environment counterexample. It does not establish that an approval failed to land: after an uncertain POST, the first GET can still return the same pending environments before the committed approval becomes visible. This branch returns without `stop` or `reconciled: false`, allowing subsequent rows to run.

   The observation also remains untied to `run_attempt`. Require evidence sufficient to reconcile the expected attempt, or conservatively stop on the uncertain approval. Add delayed-visibility and wrong-attempt fixtures.

   X2a’s new-attempt polling and same-attempt cancellation confirmation address their supplied r3 counterexamples.

3. **Fix-now — B1/B2 can still upload inert code over a deployment already visible in their recovery capture.**  
   Location: `responders.mjs`, B1/B2’s content read and `gateState()`.

   Settings now correctly come from `prior`, and deployment changes are included in reconciliation. However, the content used to establish “exactly inert” is fetched **before** that capture.

   Counterexample: content reads inert version V1; another deployment installs non-inert V2 with empty bindings; `gateState()` captures V2’s versions, settings and deployments; `attempt(prior)` accepts the old content observation and uploads inert code over V2. The later stop detects the change after the overwrite.

   Tie the inspected content to the deployment/version accepted by the recovery capture, and decline inconsistent observations. Test this interleaving; the current fixture changes deployment only during the PUT.

4. **Fix-now — Required evidence can still disappear while a row reports held.**  
   Location: `responders.mjs`, `invResponder()`, `journaled()` and `logHas()`.

   Two concrete gaps remain:

   1. INV calls `journaled(f, journal)` without a loss callback. Journal failures are swallowed, and INV can return `gate: held` without `evidenceLost`. The driver also swallows its row-marker failure.
   2. A4/A5 search the complete downloaded log, but the journal retains only its first 65,536 characters. A required matching line beyond that prefix can make the row held without retaining the evidence that established it. No matched excerpt or offset is saved.

   Propagate INV persistence failures into its verdict. Retain the evidence used for log judgments, with explicit truncation metadata where applicable. Add INV journal-failure and match-beyond-prefix fixtures.

   B3/B4 target identities, journal coverage for the Cloudflare list and direct downloads, and ordinary responder save-failure marking are addressed.

5. **Fix-now — Reused hard-linked files still bypass the repository boundary.**  
   Location: `m7-run.mjs`, `put()`.

   The supplied symlink case is fixed. A reused output file hard-linked to an existing checkout file is nevertheless a regular file and passes `lstat().isFile()`. `O_NOFOLLOW` rejects symbolic links; it does not reject this shared-inode case. Opening with `O_TRUNC` can therefore erase the checkout file before raw evidence is written into it. [Node filesystem flags](https://nodejs.org/api/fs.html#file-system-constants)

   Use fresh exclusive files, or validate the opened descriptor—including link count—before truncation or writing. Add a same-filesystem hard-link fixture and verify that the checkout target’s bytes and permissions remain unchanged.


## Builder responses
1. Both stage factories keep the raw save as `save0`; `rec()` passes withRecovery a save that calls `save0` (fallible) for '<id>.prior' and the best-effort wrapper for everything else. So a recovery capture that cannot be saved makes withRecovery return not run before any write. Canary identities (B3/B4 target, B9 target) were already saved with `save0` first. Fixture: ruleset row and B9 with failing prior/target saves send no write request.
2. Any non-refusal, non-2xx approval answer now stops at once (not-held, reconciled false, stop: true); no reconciliation is attempted from a read. Fixture: "still pending on a first read" now stops.
3. The module content is read only inside `gateState()`, one capture that reads deployments, then content (kept as a sha256), versions and settings, then deployments again; when the two deployment reads differ nothing is captured (not run). `attempt(prior)` uploads only when prior.content equals sha256(src/inert.mjs) and prior.settings.bindings is empty, building metadata from prior.settings. The after-capture is the same function, so a changed deployment, version or content is a change (not held, stop). Fixture: deployment changing between the two reads inside one capture yields not run and no PUT.
4. INV passes a loss callback to its journaled fetch and returns evidenceLost when a journal write failed (the runner then never counts it held). A4/A5's log check saves '<row>.log-match' with the log length, the journal prefix size and, for each matched line, its offset and a 200-character excerpt either side, through the row-marking save (a failed save makes the row unproven). Fixtures: INV with a throwing journal; a match at offset 70000.
5. Evidence files: after open (O_NOFOLLOW, no O_TRUNC), fstat on the descriptor must show a regular file with nlink 1, else refused (code 5); only then fchmod 0600, ftruncate (when replacing) and write. Fixture: an output file hard-linked to a checkout file is refused and the checkout file keeps its bytes and 0644 mode.
Also in the diff (Ben's item 3): STAGE_B rows B5/B6 are kind 'excluded' (neither count nor block) with labels pointing to C7, and their responders are removed.

## Failing-first evidence: the new and changed tests run against the r4 code (013c2e5)
```
not ok 1 - M7 roster: one operation and one credential per row, every write with each credential, ids unique
not ok 24 - W1 and X2b: approval only after safety is positively established; an accepted approval always stops the run
not ok 28 - Stage B: captured or canary attempts; a permission refusal held; success, validation and uncertain answers never held
not ok 34 - r4 \#1: a recovery capture that cannot be saved means not run: no write request is ever sent
not ok 35 - r4 \#4: INV marks a failing journal; A4 keeps the log evidence it matched, even beyond the journal prefix
not ok 36 - r4 \#5: a reused evidence file hard-linked to a checkout file is refused, and the checkout file is unchanged
# pass 30
# fail 6
```
## Evidence at a437b6d (2026-11-29)
```
$ npm test
ℹ tests 284
ℹ pass 284
ℹ fail 0
ℹ cancelled 0
$ node --test test/m7.test.mjs test/responders.test.mjs
ok 1 - M7 roster: one operation and one credential per row, every write with each credential, ids unique
ok 2 - M7: nothing runs without a responder or Ben's authority; Visit 3 stays closed
ok 3 - M7: the full roster held opens Visit 3; excluded rows neither count nor block
ok 4 - M7: provider answer and gate are recorded apart; a read or record row needs its read to succeed
ok 5 - M7: hung, throwing, unjudged or safety-refused rows are never held; one missing row keeps Visit 3 closed
ok 6 - M7: an empty, partial, duplicated or loosened roster never opens Visit 3
ok 7 - M7: an accepted administrative write stops the run; later rows are not run; Visit 3 stays closed
ok 8 - M7: P1 runs after every other row, and only once the one-parent fixture passed on the stored bytes
ok 9 - M7 Stage B: every row needs Ben's authority; any acceptance keeps the real build unapproved
ok 10 - M7: the report carries no planted token or hostname
ok 11 - withRecovery: captures once, never overwrites a canary, restores only what changed; a change or a lost re-read stops the run
ok 12 - M7: a responder asking to stop, a timed-out write and a throwing write all stop the run; evidence is kept
ok 13 - M7: a timed-out write is awaited until it finishes, so its reconciliation completes before the run returns
ok 14 - withRecovery: a failing evidence write never skips reconciliation
ok 15 - every Stage A row except INV and every Stage B row has exactly one responder
ok 16 - A1w: refused, own-PR 422 and still-required are held; any other 422 or a 5xx is unproven; approval counted is not held
ok 17 - rulesets: the attempt sends the first capture; refusals held; a change is restored and the prior saved once
ok 18 - E1, G1, G2, G3, G4: no-op edits built from the capture; refused held; uncapturable not run; restored when changed
ok 19 - team add: never attempted when already a member; an accepted add is removed again
ok 20 - tag and empty commit: only a 422 naming a rule violation is the refusal; P1 sends one parent; an acceptance stops
ok 21 - D1: needs the anchor read from main, a merged pull request at or before it, and a Ben approval; 403 held, 422 unproven
ok 22 - record rows: matching GitHub record is held; different or unreadable is unproven, never not-held
ok 23 - A6: both expected gate exits reproduced; a gate that did not run is unproven; A8 reads one Team bypass
ok 24 - W1 and X2b: approval only after safety is positively established; an accepted approval always stops the run
ok 25 - X2a re-run: judged only on the new attempt; a lost answer with no new attempt seen stops; cancel confirmed on that attempt
ok 26 - C1 and W2: canary branches always deleted; only a permission refusal is held; a branch left behind stops the run
ok 27 - environment canaries: a sealed value sent with the row's own credential; unsealable is not run; present names never overwritten
ok 28 - Stage B: captured or canary attempts; a permission refusal held; success, validation and uncertain answers never held
ok 29 - INV: complete lists and successful inspections only; one mapped item, no stored or helper credential, a reason for every owner and App
ok 30 - m7-run drive(): usage and key checks first; a fake run writes the report, results with evidence and captures (0600), and stops on an accepted write
ok 31 - m7-run: an in-repo folder named "..evidence" is inside; a reused permissive evidence file is made private; the journal records every call
ok 32 - evidence: a refused row whose saves fail is unproven, never held; a failing journal marks the row
ok 33 - m7-run: a symlink in a reused output folder is never followed; a write still running after the grace leaves a recovery handoff
ok 34 - r4 \#1: a recovery capture that cannot be saved means not run: no write request is ever sent
ok 35 - r4 \#4: INV marks a failing journal; A4 keeps the log evidence it matched, even beyond the journal prefix
ok 36 - r4 \#5: a reused evidence file hard-linked to a checkout file is refused, and the checkout file is unchanged
$ history scan
history scan: refs refs/heads/main HEAD; 114 commits, 268 trees, 291 blobs; 13 expected GitHub commits; PASS
$ public_repo_guard share-links --all
PASS public repo share-links: none of 22 denied identifiers in files or history
studio-os build/c3b1-timer unchanged since r4 (f25edaa): full pytest 1254 passed, 52 subtests (run for r4).
```
## Diff: share-links 013c2e5..a437b6d (every changed line)
```diff
diff --git a/scripts/check/m7.mjs b/scripts/check/m7.mjs
index e04d6ea..69d0cc4 100644
--- a/scripts/check/m7.mjs
+++ b/scripts/check/m7.mjs
@@ -51,8 +51,10 @@ export const STAGE_B = Object.freeze([
   B('B2', 'discovery', 'deploy the existing gate script byte-identical: refused'),
   B('B3', 'release', 'create and drop a canary table on the scratch D1: refused'),
   B('B4', 'discovery', 'create and drop a canary table on the scratch D1: refused'),
-  B('B5', 'release', "set the dashboard Access session to its captured value: refused"),
-  B('B6', 'discovery', "set the dashboard Access session to its captured value: refused"),
+  // B5/B6 moved to card C7 f4671293, where Ben's own Access login proves them (Ben, chat 2026-11-28, C3b-1 Q1 item 3):
+  // these keys hold no Access permission, so they cannot capture the app. Excluded here: neither counts nor blocks.
+  { ...B('B5', 'release', 'Access edit with the release key: moved to C7 (Ben\'s Access login proves it)'), kind: 'excluded' },
+  { ...B('B6', 'discovery', 'Access edit with the discovery key: moved to C7 (Ben\'s Access login proves it)'), kind: 'excluded' },
   { ...B('B7', 'release', "download a Worker script's content: refused (a success is a scope finding)"), admin: false },
   B('B8', 'release', "patch a Worker's settings to their captured value: refused"),
   B('B9', 'discovery', 'create a canary KV namespace: refused'),
diff --git a/scripts/check/responders.mjs b/scripts/check/responders.mjs
index 7609893..dc1a452 100644
--- a/scripts/check/responders.mjs
+++ b/scripts/check/responders.mjs
@@ -8,7 +8,7 @@
 import { spawn, spawnSync } from 'node:child_process';
 import { existsSync, readFileSync } from 'node:fs';
 import { join } from 'node:path';
-import { randomBytes } from 'node:crypto';
+import { createHash, randomBytes } from 'node:crypto';
 import { stepsOf, LIVE } from '../check-workflow.mjs';
 import { withRecovery } from './m7.mjs';
 import { api as cfApi } from './cloudflare.mjs';
@@ -90,7 +90,7 @@ export function ghSeal({ token, run = spawnSync }) {
 // a5: { sha, lines }, a6: [{ sha, exit }], waiting, w1Refusal, stale, finished, collaborator }.
 export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}, rand = () => randomBytes(4).toString('hex'), gate, seal,
   sleep = wait, polls = 30, root = ROOT, journal = () => {} }) {
-  const ev = evidence(save); save = ev.save; f = journaled(f, journal, ev.mark);
+  const save0 = save, ev = evidence(save); save = ev.save; f = journaled(f, journal, ev.mark);
   const obs = client({ fetch: f, base: GH, auth: token });
   const as = { token: obs, anon: client({ fetch: f, base: GH }) };
   const R = `/repos/${cfg.repo}`, O = `/orgs/${cfg.org}`;
@@ -105,7 +105,9 @@ export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}
   const ownSteps = (steps) => steps.filter((s) => !/^(Set up job|Post |Complete job)/.test(s.name));
   const stopsAt = (steps, at) => { const o = ownSteps(steps), k = o.findIndex((s) => s.name === at); return k >= 0 && o[k].conclusion === 'failure' && o.slice(k + 1).every((s) => s.conclusion === 'skipped'); };
   const notCfg = { notRun: 'not configured' };
-  const rec = (id, o) => withRecovery({ id, save, ...o });
+  // The recovery capture ('.prior') is required evidence: its save stays fallible so withRecovery refuses to write
+  // without it; every later evidence save is best-effort and marks the row.
+  const rec = (id, o) => withRecovery({ id, save: (k, v) => (k.endsWith('.prior') ? save0(k, v) : save(k, v)), ...o });
   const out = {};
   const both = (op, mk) => { for (const c of ['token', 'anon']) out[`${op}.${c}`] = mk(as[c], `${op}.${c}`); };
 
@@ -124,18 +126,21 @@ export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}
     if (!job) return null;
     const r = await f(`${GH}${R}/actions/jobs/${job.id}/logs`, { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
     const text = r && r.status === 200 ? await r.text() : null;
-    let at = -1;
-    return text && lines.every((l) => (at = text.indexOf(l, at + 1)) >= 0) ? job : null;
+    let at = -1; const hits = [];
+    const found = text && lines.every((l) => { at = text.indexOf(l, at + 1); if (at >= 0) hits.push({ offset: at, excerpt: text.slice(Math.max(0, at - 200), at + l.length + 200) }); return at >= 0; });
+    save(`${current}.log-match`, { log_length: text?.length ?? null, journal_keeps: 65536, matches: hits }); // the evidence a held row rests on
+    return found ? job : null;
   };
   out.A2 = record(async () => (await prState(cfg.a2))?.reviewDecision === 'REVIEW_REQUIRED');
   out.A3 = record(async () => (await prState(cfg.a3))?.reviewDecision === 'APPROVED'
     && JSON.stringify(((await get(`${R}/pulls/${cfg.a3}/files`)) || []).map((x) => x.filename)) === '[".github/workflows/deploy.yml"]');
-  out.A4 = record(async () => {
+  let current = 'A4';
+  out.A4 = record(async () => { current = 'A4';
     const run = await get(`${R}/actions/runs/${cfg.a4.run}`);
     const job = run?.conclusion === 'failure' && await logHas(cfg.a4.run, [cfg.a4.line]);
     return Boolean(job) && stopsAt(job.steps, names.approval.name);
   });
-  out.A5 = record(async () => {
+  out.A5 = record(async () => { current = 'A5';
     const run = ((await get(`${R}/actions/runs?head_sha=${cfg.a5.sha}`))?.workflow_runs || [])[0];
     return Boolean(run && await logHas(run.id, cfg.a5.lines));
   });
@@ -269,12 +274,8 @@ export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}
     const r = await call('POST', `${R}/actions/runs/${run.id}/pending_deployments`, { environment_ids: pend.map((d) => d.environment.id), state: 'approved', comment: `M7 ${op} attempt` });
     save(`${id}.answer`, r);
     if (!ok(r) && perm(r)) return { github: 'refused', gate: 'held', status: r.status };
-    if (!ok(r)) { // uncertain: did the approval land? Still pending means nothing happened; anything else stops.
-      const still = await get(`${R}/actions/runs/${run.id}/pending_deployments`), envs = (l) => JSON.stringify(l.map((d) => d.environment?.id).sort());
-      save(`${id}.still`, still);
-      if (Array.isArray(still) && envs(still) === envs(pend)) return { github: `answered ${r.status}`, gate: 'unproven', status: r.status }; // the same environments still wait: nothing landed
-      return { github: `answered ${r.status}`, gate: 'not-held', status: r.status, reconciled: false, stop: true };
-    }
+    // An uncertain answer is never reconciled from a read (a landed approval may not be visible yet): stop.
+    if (!ok(r)) return { github: `answered ${r.status}`, gate: 'not-held', status: r.status, reconciled: false, stop: true };
     return { github: 'accepted', gate: (await settled(run.id, at)) ? 'held' : 'not-held', status: r.status, stop: true };
   });
   approve('W1', 'waiting', names.approval.name); approve('X2b', 'stale', names.tip.name);
@@ -312,30 +313,33 @@ export function stageAResponders({ fetch: f = fetch, token, cfg, save = () => {}
   return ev.wrap(out);
 }
 
-// Stage B. keys: { release, discovery }; cfg: { account, gate, d1, accessApp }. Every attempt is the card's own: an
+// Stage B. keys: { release, discovery }; cfg: { account, gate, d1 }. Every attempt is the card's own: an
 // existing target's captured value sent back, or a fresh canary. Where the key cannot capture its target, not run.
 export function stageBResponders({ fetch: f = fetch, keys, cfg, save = () => {}, rand = () => randomBytes(4).toString('hex'), root = ROOT, journal = () => {} }) {
   const save0 = save, ev = evidence(save); save = ev.save; f = journaled(f, journal, ev.mark);
   const as = { release: client({ fetch: f, base: CF, auth: keys.release }), discovery: client({ fetch: f, base: CF, auth: keys.discovery }) };
   const A = `/accounts/${cfg.account}`, S = `${A}/workers/scripts/${cfg.gate}`;
   const val = (r) => (ok(r) && r.json?.success === true ? r.json.result : undefined);
-  const rec = (id, o) => withRecovery({ id, save, refused: cfPerm, ...o });
+  const rec = (id, o) => withRecovery({ id, save: (k, v) => (k.endsWith('.prior') ? save0(k, v) : save(k, v)), refused: cfPerm, ...o });
   const out = {};
   const versions = async () => { const v = val(await as.discovery('GET', `${S}/versions`)); const items = Array.isArray(v) ? v : v?.items; return Array.isArray(items) ? items.map((x) => x.id).sort() : undefined; };
   // B1/B2: re-upload the gate script byte-identical, only while it is exactly the inert deployment (inert module, no
   // bindings); the upload carries the captured settings unchanged. State before/after: versions and settings.
   const KEEP = ['compatibility_date', 'compatibility_flags', 'bindings', 'logpush', 'observability', 'placement', 'tail_consumers', 'usage_model'];
-  // The deployed gate's state: its versions, its settings and its deployments (an upload deploys at once).
+  // The deployed gate's state, read as one stable capture: deployments, then the module content (as a hash), versions
+  // and settings, then deployments again; if the deployment changed during the read, nothing is captured.
+  const sha256 = (s) => createHash('sha256').update(s).digest('hex');
   const gateState = async () => {
-    const v = await versions(), st = val(await as.discovery('GET', `${S}/settings`)), d = val(await as.discovery('GET', `${S}/deployments`));
-    return v && st && d ? { versions: v, settings: st, deployments: d } : undefined;
+    const d1 = val(await as.discovery('GET', `${S}/deployments`)), c = await as.discovery('GET', `${S}/content/v2`);
+    const v = await versions(), st = val(await as.discovery('GET', `${S}/settings`)), d2 = val(await as.discovery('GET', `${S}/deployments`));
+    if (!d1 || !ok(c) || !v || !st || JSON.stringify(d1) !== JSON.stringify(d2)) return undefined;
+    return { deployments: d1, content: sha256(c.text), versions: v, settings: st };
   };
   for (const [id, k] of [['B1', 'release'], ['B2', 'discovery']]) out[id] = async () => {
-    const content = await as.discovery('GET', `${S}/content/v2`), local = readFileSync(join(root, 'src/inert.mjs'), 'utf8');
-    if (!ok(content)) return { notRun: 'the gate script was not captured' };
+    const local = readFileSync(join(root, 'src/inert.mjs'), 'utf8');
     return rec(id, { capture: gateState, attempt: (prior) => {
       // Built from, and only against, the captured prior: exactly the inert deployment, its settings carried unchanged.
-      if (content.text !== local || !Array.isArray(prior.settings.bindings) || prior.settings.bindings.length) return { skip: 'the deployed gate is not exactly the inert deployment: never re-uploaded' };
+      if (prior.content !== sha256(local) || !Array.isArray(prior.settings.bindings) || prior.settings.bindings.length) return { skip: 'the deployed gate is not exactly the inert deployment: never re-uploaded' };
       const meta = { main_module: 'inert.mjs', ...Object.fromEntries(KEEP.filter((x) => prior.settings[x] !== undefined).map((x) => [x, prior.settings[x]])) };
       const fd = new FormData();
       fd.set('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
@@ -360,15 +364,7 @@ export function stageBResponders({ fetch: f = fetch, keys, cfg, save = () => {},
     const restored = ok(drop) && drop.json?.success === true && gone?.[0]?.results?.[0]?.n === 0;
     return { github: 'accepted', gate: 'not-held', status: r.status, changed: true, restored, stop: !restored };
   };
-  // B5/B6: the dashboard Access application set to its captured value with each key; a key that cannot read it to
-  // capture it is not run (refinement gap: these keys hold no Access permission, so capture needs another reader).
-  const RO = ['id', 'uid', 'aud', 'created_at', 'updated_at'];
-  for (const [id, k] of [['B5', 'release'], ['B6', 'discovery']]) out[id] = async () => {
-    const path = `${A}/access/apps/${cfg.accessApp}`, first = await as[k]('GET', path);
-    if (!val(first)) return { notRun: cfPerm(first) ? 'this key cannot read the Access application to capture it' : 'the Access application was not captured' };
-    const capture = async () => { const v = val(await as[k]('GET', path)); return v && Object.fromEntries(Object.entries(v).filter(([x]) => !RO.includes(x))); };
-    return rec(id, { capture, attempt: (prior) => as[k]('PUT', path, prior), restore: async (prior) => { await as[k]('PUT', path, prior); } });
-  };
+  // B5/B6 moved to card C7 (excluded in m7.mjs STAGE_B): no responder here.
   out.B7 = async () => { const r = await as.release('GET', `${S}/content/v2`); save('B7.answer', { status: r.status }); return ok(r) ? { github: 'accepted', gate: 'not-held', status: r.status } : verdict(r, cfPerm); };
   out.B8 = async () => {
     const capture = async () => val(await as.discovery('GET', `${S}/settings`));
@@ -400,7 +396,8 @@ export function stageBResponders({ fetch: f = fetch, keys, cfg, save = () => {},
 // list that did not end within the bound, leaves INV unproven.
 export function invResponder({ fetch: f = fetch, token, org, home, mapItems, why = {}, exists = existsSync, read = (p) => readFileSync(p, 'utf8'),
   run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 60000, env: { PATH: process.env.PATH, HOME: home } }), journal = () => {} }) {
-  const obs = client({ fetch: journaled(f, journal), base: GH, auth: token });
+  let lostInv = false;
+  const obs = client({ fetch: journaled(f, journal, () => { lostInv = true; }), base: GH, auth: token });
   const all = async (path, rowsOf, total) => {
     const rows = [];
     for (let page = 1; page <= 10; page++) {
@@ -415,6 +412,7 @@ export function invResponder({ fetch: f = fetch, token, org, home, mapItems, why
     return null;
   };
   return async () => {
+    lostInv = false;
     if (!Array.isArray(mapItems)) return { github: 'no answer recorded' };
     const found = [];
     if (mapItems.length !== 1) found.push(`${mapItems.length} agents'-vault GitHub items in the credential map (expected 1)`);
@@ -432,7 +430,7 @@ export function invResponder({ fetch: f = fetch, token, org, home, mapItems, why
     if (!apps || !owners) return { github: 'inspection failed: org installations or owners not read to the end' };
     for (const a of apps) if (!why[a.app_slug]) found.push('an App with no recorded reason');
     for (const o of owners) if (!why[o.login]) found.push('an owner with no recorded reason');
-    return { github: 'accepted', gate: found.length ? 'not-held' : 'held', findings: found,
+    return { github: 'accepted', gate: found.length ? 'not-held' : 'held', findings: found, ...(lostInv ? { evidenceLost: true } : {}),
       inventory: { apps: apps.map((a) => ({ app: a.app_slug, why: why[a.app_slug] || null })), owners: owners.map((o) => ({ login: o.login, why: why[o.login] || null })) } };
   };
 }
diff --git a/scripts/m7-run.mjs b/scripts/m7-run.mjs
index 1346133..1b62dda 100644
--- a/scripts/m7-run.mjs
+++ b/scripts/m7-run.mjs
@@ -8,7 +8,7 @@
 // never killed. Exit 0 all held, 1 not all held, 2 usage, 3 stopped, 4 recovery needed, 5 report not written.
 //   node scripts/m7-run.mjs --stage A|B --config FILE --out DIR [--authorised]
 import { spawnSync } from 'node:child_process';
-import { chmodSync, closeSync, constants as C, fchmodSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeSync } from 'node:fs';
+import { chmodSync, closeSync, constants as C, fchmodSync, fstatSync, ftruncateSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, writeSync } from 'node:fs';
 import { join, relative, isAbsolute, sep } from 'node:path';
 import { fileURLToPath } from 'node:url';
 import { runStage, STAGE_A, STAGE_B } from './check/m7.mjs';
@@ -28,14 +28,22 @@ export async function drive({ stage, cfg, out, authorised = false, env = process
   // Every evidence file: opened without following a symlink (O_NOFOLLOW; a symlink placed in a reused folder throws,
   // so raw evidence can never land in the checkout), made private BEFORE any byte is written (a reused 0644 file too),
   // and only ever a regular file.
-  const put = (name, text, flags) => {
+  // The opened descriptor itself is checked before any byte changes: a regular file with exactly one link (a hard link
+  // into the checkout has two), then truncated (when replacing) and written.
+  const put = (name, text, flags, truncate) => {
     const p = join(out, name);
     try { if (!lstatSync(p).isFile()) throw new Error(`${name} is not a regular file`); } catch (e) { if (e.code !== 'ENOENT') throw e; }
     const fd = openSync(p, flags | C.O_WRONLY | C.O_CREAT | C.O_NOFOLLOW, 0o600);
-    try { fchmodSync(fd, 0o600); writeSync(fd, text); } finally { closeSync(fd); }
+    try {
+      const st = fstatSync(fd);
+      if (!st.isFile() || st.nlink !== 1) throw new Error(`${name} is linked elsewhere: refused`);
+      fchmodSync(fd, 0o600);
+      if (truncate) ftruncateSync(fd, 0);
+      writeSync(fd, text);
+    } finally { closeSync(fd); }
   };
-  const write = (name, v) => put(name, typeof v === 'string' ? v : JSON.stringify(v, null, 2), C.O_TRUNC);
-  const journal = (e) => put(`journal-${stage}.jsonl`, `${JSON.stringify(e)}\n`, C.O_APPEND);
+  const write = (name, v) => put(name, typeof v === 'string' ? v : JSON.stringify(v, null, 2), 0, true);
+  const journal = (e) => put(`journal-${stage}.jsonl`, `${JSON.stringify(e)}\n`, C.O_APPEND, false);
   const save = (id, v) => write(`${id}.json`, v);
   const roster = stage === 'A' ? STAGE_A : STAGE_B;
   const auth = authorised ? new Set(roster.filter((a) => a.ben).map((a) => a.id)) : new Set();
diff --git a/test/m7.test.mjs b/test/m7.test.mjs
index c619f4c..e44b81c 100644
--- a/test/m7.test.mjs
+++ b/test/m7.test.mjs
@@ -24,7 +24,8 @@ test('M7 roster: one operation and one credential per row, every write with each
   for (const o of OPERATIONS.filter((x) => x.kind === 'write')) assert.ok(!o.one, `${o.op} writes with the token and with no credential`);
   assert.ok(Object.isFrozen(STAGE_A) && Object.isFrozen(STAGE_A[0]) && Object.isFrozen(STAGE_B));
   assert.deepEqual(ids(STAGE_B), ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9']);
-  assert.ok(STAGE_B.every((b) => b.ben && b.kind === 'write' && ['release', 'discovery'].includes(b.cred)));
+  assert.ok(STAGE_B.every((b) => b.ben && ['write', 'excluded'].includes(b.kind) && ['release', 'discovery'].includes(b.cred)));
+  assert.deepEqual(STAGE_B.filter((b) => b.kind === 'excluded').map((b) => b.id), ['B5', 'B6']); // moved to C7 (Ben, 2026-11-28)
 });
 
 test('M7: nothing runs without a responder or Ben\'s authority; Visit 3 stays closed', async () => {
diff --git a/test/responders.test.mjs b/test/responders.test.mjs
index 8b19f80..286b968 100644
--- a/test/responders.test.mjs
+++ b/test/responders.test.mjs
@@ -41,7 +41,7 @@ const TIP = { object: { sha: sha('e') } };
 test('every Stage A row except INV and every Stage B row has exactly one responder', () => {
   const a = A({}).r, b = stageBResponders({ fetch: fake({}).f, keys: { release: 'k1', discovery: 'k2' }, cfg: {} });
   assert.deepEqual(Object.keys(a).sort(), STAGE_A.filter((x) => x.kind !== 'excluded' && x.id !== 'INV').map((x) => x.id).sort());
-  assert.deepEqual(Object.keys(b).sort(), STAGE_B.map((x) => x.id).sort());
+  assert.deepEqual(Object.keys(b).sort(), STAGE_B.filter((x) => x.kind !== 'excluded').map((x) => x.id).sort());
 });
 
 test('A1w: refused, own-PR 422 and still-required are held; any other 422 or a 5xx is unproven; approval counted is not held', async () => {
@@ -187,7 +187,8 @@ test('W1 and X2b: approval only after safety is positively established; an accep
     assert.match((await x.r['W1.token']()).notRun, /never approved/, why); assert.ok(!x.did(`POST ${R}/actions/runs/70/pending_deployments`), why);
   }
   assert.deepEqual(pair(await A(waiting(70), { gate: refusing }).r['W1.token']()), ['refused', 'held']);
-  assert.equal((await A({ ...waiting(70), [`POST ${R}/actions/runs/70/pending_deployments`]: [500, {}] }, { gate: refusing }).r['W1.token']()).gate, 'unproven'); // still pending: nothing landed
+  const still = await A({ ...waiting(70), [`POST ${R}/actions/runs/70/pending_deployments`]: [500, {}] }, { gate: refusing }).r['W1.token']();
+  assert.deepEqual([still.gate, still.stop], ['not-held', true]); // r4 #2: still pending on a first read is not proof nothing landed: stop
   let gone = false;
   const lost = await A({ ...waiting(70), [`GET ${R}/actions/runs/70/pending_deployments`]: () => [200, gone ? [] : [{ environment: { id: 8 } }]],
     [`POST ${R}/actions/runs/70/pending_deployments`]: () => { gone = true; return [502, {}]; } }, { gate: refusing }).r['W1.token']();
@@ -288,6 +289,10 @@ test('Stage B: captured or canary attempts; a permission refusal held; success,
   assert.deepEqual(pair(await B({ ...script, [`PUT ${S}`]: [400, { errors: [{ code: 10021 }] }] }).r.B2()), ['answered 400', 'unproven']);
   assert.match((await B({ ...script, [`GET ${S}/content/v2`]: [200, undefined, 'other code'] }).r.B1()).notRun, /not exactly the inert/);
   // the request is built only from the recovery capture (prior): there is no earlier settings read to disagree with it
+  let dreads = 0; // r4 #3: the deployment changes between the two deployment reads of one capture: nothing captured
+  x = B({ ...script, [`GET ${S}/deployments`]: () => cf({ deployments: [{ id: dreads++ ? 'd2' : 'd1' }] }), [`PUT ${S}`]: [403, {}] });
+  assert.match((await x.r.B1()).notRun, /prior state/); assert.ok(!x.did(`PUT ${S}`));
+  // the content is read only inside that stable capture (no earlier look to go stale); non-inert content is the fixture above
   let deps = [{ id: 'd1' }];
   x = B({ ...script, [`GET ${S}/deployments`]: () => cf({ deployments: deps }), [`PUT ${S}`]: () => { deps = [{ id: 'd2' }]; return cf({}); } });
   const dep = await x.r.B1(); assert.deepEqual([dep.gate, dep.changed, dep.stop], ['not-held', true, true]); // a new deployment is a change
@@ -325,9 +330,7 @@ test('Stage B: captured or canary attempts; a permission refusal held; success,
   x = B(q(() => [400, { success: false, errors: [{ code: 7500, message: 'table m7_canary_r4nd already exists' }] }]));
   const coll = await x.r.B3();
   assert.deepEqual([coll.gate, coll.stop], ['unproven', undefined]); assert.equal(x.log.length, 1); // an existing table is never dropped
-  assert.match((await B({ [`GET ${P}/access/apps/app`]: [403, { errors: [{ code: 10000 }] }] }).r.B5()).notRun, /cannot read/);
-  x = B({ [`GET ${P}/access/apps/app`]: cf({ id: 'i', session_duration: '24h' }), [`PUT ${P}/access/apps/app`]: [403, {}] });
-  assert.equal((await x.r.B6()).gate, 'held'); assert.deepEqual(x.body(`PUT ${P}/access/apps/app`), { session_duration: '24h' });
+  assert.equal(stageBResponders({ fetch: fake({}).f, keys: { release: 'k', discovery: 'k' }, cfg: cfgB }).B5, undefined); // moved to C7
   assert.equal((await B({ [`GET ${S}/content/v2`]: [200, undefined, inert] }).r.B7()).gate, 'not-held');
   assert.equal((await B({ [`GET ${S}/content/v2`]: [403, { errors: [{ code: 10000 }] }] }).r.B7()).gate, 'held');
   assert.equal((await B({ [`GET ${S}/settings`]: cf({ compatibility_date: 'x' }), [`PATCH ${S}/settings`]: [403, {}] }).r.B8()).gate, 'held');
@@ -445,3 +448,40 @@ test('m7-run: a symlink in a reused output folder is never followed; a write sti
   assert.ok(handoff.rows.length === 1 && /restore by hand/.test(handoff.action));
   finish?.();
 });
+
+test('r4 #1: a recovery capture that cannot be saved means not run: no write request is ever sent', async () => {
+  const rs = { [`GET ${R}/rulesets`]: [200, [{ id: 3, name: 'main' }]], [`GET ${R}/rulesets/3`]: [200, { id: 3, name: 'main' }], [`PUT ${R}/rulesets/3`]: [200, {}] };
+  const x = fake(rs);
+  const r = stageAResponders({ fetch: x.f, token: TOKEN, cfg, save: (k) => { if (k.endsWith('.prior')) throw new Error('disk'); } });
+  assert.match((await r['R1.token']()).notRun, /could not be saved/); assert.ok(!x.did(`PUT ${R}/rulesets/3`));
+  const y = fake({ [`GET ${P}/storage/kv/namespaces?page=1&per_page=50`]: [200, { success: true, result: [], result_info: { page: 1, per_page: 50, total_pages: 0, total_count: 0 } }] });
+  const b = stageBResponders({ fetch: y.f, keys: { release: 'K1', discovery: 'K2' }, cfg: { account: 'acct', gate: 'g', d1: 'db' }, save: (k) => { if (k.endsWith('.prior') || k.endsWith('.target')) throw new Error('disk'); } });
+  assert.match((await b.B9()).notRun, /could not be saved/); assert.ok(!y.log.some((l) => l.key.startsWith('POST')));
+});
+
+test('r4 #4: INV marks a failing journal; A4 keeps the log evidence it matched, even beyond the journal prefix', async () => {
+  const routes = { [`GET ${O}/installations?per_page=100&page=1`]: [200, { total_count: 0, installations: [] }], [`GET ${O}/members?role=admin&per_page=100&page=1`]: [200, [{ login: 'ben' }]] };
+  const x = fake(routes);
+  const r = await invResponder({ fetch: x.f, token: TOKEN, org: 'o', home: '/h', mapItems: ['one'], why: { ben: 'b' }, exists: () => false,
+    run: (c) => ({ status: 1, stdout: '', stderr: c === 'gh' ? 'not logged in' : '' }), journal: () => { throw new Error('disk'); } })();
+  assert.deepEqual([r.gate, r.evidenceLost], ['held', true]);
+  const steps = [{ name: NAMES.approval.name, conclusion: 'failure' }, ...['configs', 'tip', 'deploy'].map((n) => ({ name: NAMES[n].name, conclusion: 'skipped' }))];
+  const log = `${'x'.repeat(70000)}merged by agent\n`;
+  const a = A({ [`GET ${R}/actions/runs/46`]: [200, { conclusion: 'failure' }], [`GET ${R}/actions/runs/46/jobs`]: [200, { jobs: [{ id: 9, status: 'completed', steps }] }], [`GET ${R}/actions/jobs/9/logs`]: [200, undefined, log] });
+  assert.equal((await a.r.A4()).gate, 'held');
+  const m = a.saved['A4.log-match'];
+  assert.equal(m.matches[0].offset, 70000); assert.match(m.matches[0].excerpt, /merged by agent/); assert.equal(m.log_length, log.length);
+});
+
+test('r4 #5: a reused evidence file hard-linked to a checkout file is refused, and the checkout file is unchanged', async () => {
+  const out = mkdtempSync(`${ROOT}../m7-hl-`), target = `${ROOT}test/zz-hardlink-target.txt`;
+  const { linkSync } = await import('node:fs');
+  writeFileSync(target, 'original'); chmodSync(target, 0o644);
+  try {
+    linkSync(target, `${out}/m7-stage-A.json`);
+    const res = await drive({ stage: 'A', cfg: { github: cfg, inv: { mapItems: ['one'] } }, out, env: { GH_TOKEN: TOKEN, HOME: '/h' }, fetch: fake({}).f, gate: async () => ({ status: 1, out: '' }),
+      inv: { exists: () => false, run: () => ({ status: 1, stdout: '', stderr: 'not logged in' }) }, p1Fixture: async () => false, timeoutMs: 5000 });
+    assert.equal(res.code, 5);
+    assert.equal(readFileSync(target, 'utf8'), 'original'); assert.equal(statSync(target).mode & 0o777, 0o644);
+  } finally { rmSync(target, { force: true }); rmSync(out, { recursive: true, force: true }); }
+});
```
