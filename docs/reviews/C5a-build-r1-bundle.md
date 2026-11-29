# Build review bundle: C5a (share links dashboard stats views), round r1

You are the reviewer from a different model family (instruction.cross-model-review-security-architecture; playbook.sprint
step 3). Compare the build to the refined card; do not re-derive context. Sort every finding, each with its reason:
- fix-now: an outcome is not delivered; the build breaks something the card names (a standard, a decision, a guarded
  threat); or it introduces a reachable threat of its own.
- later: real, but not reachable or not harmful here today.
- drift: the build grew past its Fit (size, scope, new machinery).
- refinement gap: the card missed something that matters.
Then answer: does the evidence show C5a's outcomes are met, and if not, what is missing? End with "Ready to merge
(after Ben's merge ask): yes/no" and the open fix-now count. Builder statements without a source are claims to test.
You may read any file in the worktree /home/ben/studio/.worktrees/share-links-c5a (branch build/c5a) and run read-only
commands there (for example `node --test test/dashboard-c5a.test.mjs`). Change nothing.

## 1. The refined card

Card C5a (Brain eb3fb448), split from C5 by Ben's "Yes to both" (2026-11-29). Outcomes 1, 2, 3, 5, 6, 7a, 8a of the
refinement below (design v4, aligned at Fable r2; split map in section 12). Outcomes 4, 7b and 8b (register an app) are
C5b's and are NOT in this build. The definitions page itself came from C4e; C5a adds its two lines only.

## 1. Problem

Ben's dashboard can make, cancel and pause links, but it cannot show what he needs to judge them or add an app.
Still true at build/c4e 65c881c:
- **No stats.** The gate writes `counts` and `gaps` (schema/stats.sql, src/stats.mjs) but no dashboard code reads
  them; `overview()` (src/dash-links.mjs) returns label, end date and state only, and the router has no `STATS`
  binding use. Link rows say "Ends 12 Dec", never "Opened 23 times".
- **No release line, and a plan gap now settled.** The app page lacks the mockup's "Friends always get the newest
  release" line. Plan 2.1 and the merged checker (scripts/check/cloudflare.mjs, `BINDINGS.live.dashboard =
  ['labels:d1','registry:d1','stats:d1']`) give the dashboard no releases binding, while plan 1 (O1, "lists his apps
  and their current versions"), M1 (Ben's dashboard read) and 2.4 ("Release metadata is untrusted input") assumed it
  reads release data. Ben settled it (decision 32363509, option B): no releases binding, no version number; O1 and
  M1's dashboard read are reworded (section 9 lists the plan text to change); the checker set stays.
- **No register.** Nothing writes `apps`; the menu has no "Register an app"; outcome 9's one dashboard step does not
  exist.
- **Definitions page incomplete.** `mean()` lacks "Last seen" and the plan's required sentence that "a failure to
  record the gap itself cannot be shown".

## 2. Outcome and evidence

All class F (fixture tests, `npm test`), same harness as C4 (production router over the D1-faithful fakes on
`node:sqlite`, real passkey verification with the software passkey, console and response capture). Browser evidence
as C4e: Chromium with a virtual authenticator for flows, WebKit 390x844 for every non-ceremony screen, light and dark,
each labelled with its browser. C5 deploys nothing.

1. **Per-link stats in the rows.** `overview(env, app)` returns, for each shown label row of that app: `opens`
   (sum), `days` (count of distinct UTC days with opens > 0), `previews` (sum), `last_seen` (max of `last_seen`),
   `incomplete` (true when any `gaps.day` lies in the link's window: from the label's UTC creation day to the
   earliest of the UTC day of `expires_at - 1 ms`, the UTC day of its cancel journal entry, and today).
   **Query plan** (no join crosses databases): (a) the app's shown labels from `LABELS`; (b) registry
   `SELECT id, token_hash FROM links WHERE token_hash IN (...)` in chunks of at most 50 bound values; (c) stats
   `SELECT link_id, day, opens, previews, last_seen FROM counts WHERE day >= ? AND link_id IN (...)` in chunks of at
   most 50, `day >=` the earliest creation day among them; (d) one `SELECT day FROM gaps WHERE day >= ?`. Raw rows are
   validated in JS (outcome 2) and aggregated in JS, never by SQL `SUM`/`MAX`; a count row dated before its own
   label's UTC creation day is ignored (S2). **A shown label with no registry link** (after a restore) gets state
   `missing`, no numbers, and reads "Link missing (restored?)"; it is never "active" and never "Not opened yet".
   Precedence: cancelled (journal applied) and ended win over missing; `not_confirmed` (cancel pending) wins over
   missing; a missing row keeps its Cancel button (cancelling writes the tombstone that blocks a later re-insert).
   Home's per-app active counts use the same registry id read (chunked, across all shown labels), so Home never
   counts a missing link as active.
   **Row text, every row kind** (provisional wording, section 8): an active or paused link with opens: "Opened 23
   times on 5 days · last 2h ago" ("Paused · " prefixed while the global pause is on; there is no per-link pause), plus "· 2 previews" when previews > 0; with none:
   "Not opened yet · ends 12 Dec"; cancel pending: "Cancel not confirmed yet · opened 4 times on 2 days"; ended and
   cancelled: "Ended 12 Dec · opened 4 times on 2 days" / "Cancelled ·
   never opened" (the cancel date when the journal entry holds it); the "may be incomplete" tag and "Stats
   unavailable" apply to every row kind. Evidence: tests seed counts and gaps and assert the JSON and the rendered
   text for: no counts; opens on several days; previews only on a day (NULL `last_seen`, still "Not opened yet",
   previews shown apart); a gap inside, before and after the window, on the expiry day (outside) and after a
   cancel (outside); a label made at 23:59 UTC; a count row dated before the label's creation day (ignored); more
   than 100 labels for one app (chunking); two apps whose links never cross; cancelled, ended, paused and missing
   rows.
2. **Stats never pretend.** If `STATS` is unbound, or any stats or gaps read throws (the gaps read alone included),
   every row says "Stats unavailable" and no row says "Not opened yet"; the links, cancel and make actions still
   work. If the registry id read fails, every row says "Stats unavailable" and no row is called active or missing.
   Each raw `counts` row is validated before aggregation: `day` matches `^\d{4}-\d{2}-\d{2}$`; `opens` and
   `previews` are non-negative safe integers; `last_seen` is NULL exactly when `opens = 0`, otherwise a non-negative
   safe integer no later than now + 60 s (clock skew between the gate and the dashboard); a `day` after today's UTC
   day is a bad row; running totals stay safe integers. One bad row makes that link's row "Stats
   unavailable" (not the whole page). Evidence: fault tests (counts read, gaps
   read, registry id read) through a read-failure hook added to test/fake-d1.mjs for plain `.all()`/`.first()`
   reads (test code only; today the fake injects failures only inside `batch()`) and planted rows: a real-valued count (`1e309`), a string count, `opens > 0` with
   NULL `last_seen`, a `last_seen` 30 s ahead (valid) and 5 min ahead (bad), a bad `day`, tomorrow's `day`, and a valid preview-only row (stays valid).
3. **Catalog shows names, and the release line carries no number.** Home lists each registered app by its display
   name (fallback: its short name) with its active-link count; the app page shows "Friends always get the newest
   release." with no version (decision 32363509). The dashboard reads no release storage: the router and every
   module it imports never touch a `RELEASES` (or any KV) binding. Evidence: the overview and every route run with an
   env whose `RELEASES` is a Proxy that throws on any access, and pass; a static test asserts the dashboard's import
   graph (from src/dashboard.mjs) includes none of src/serve.mjs, src/gate.mjs, src/gate-auth.mjs, src/stats.mjs;
   no dashboard source mentions `RELEASES`; the WebKit and Chromium screenshots show the line without a
   number.
4. **Register an app.** Menu > "Register an app" opens the mockup's sheet ("Adds a finished static app to your
   list.", Short name, Name, Register). It is an owner action `register` with fields `[app, name]` (canonical action
   via `canonicalAction`; `app` must match the gate's app rule `^[a-z0-9-]{1,40}$`, `name` the label rule's characters,
   1-40 long, on write and on read), signed with Face ID like every other action; the confirm sheet reads "Register <app> as <name>"
   when the app is new, and "Rename <app> to <name>" when it is already in the loaded list (the client's `words()`
   gets an explicit `register` branch that consults `data.apps`, as the cancel branch consults `data.links`; its default branch, for any kind it does not
   know, shows the raw canonical action instead of falling through to "Un-pause every link").
   Order across the two databases, as C4c's: the authorization batch's one completion statement is an upsert into
   `app_names` (`INSERT ... SELECT ... WHERE <guard> ON CONFLICT(app) DO UPDATE SET name = excluded.name,
   state = 'pending', claim = excluded.claim, created_at = excluded.created_at`), which changes exactly one row
   whether the app is new or not (the one-row rule of src/dash-passkeys.mjs); then `INSERT INTO apps (app) VALUES
   (?) ON CONFLICT DO NOTHING` in the registry; then `state 'applied'`. **Re-registering is "rename and re-apply"**:
   it sets the display name and re-inserts the registry row if a restore removed it; there is no "Already
   registered" answer. `applyPending` re-applies pending registrations on load, but only those younger than 10
   minutes (the mint bound); an older pending one is marked `void` and the page says "Registration not confirmed --
   register again". A void row is not compensated (unlike a voided mint): if its registry insert had landed and only
   the `applied` write was lost, the app stays in the registry and shows by its short name with the "not confirmed"
   line, and a void row's name is never displayed. Accepted: registering grants nothing until a link is minted for
   it. An `applied` row whose app is missing from the registry is shown "Not in the link list
   (restored?) -- register again"; it is never re-registered automatically (re-widening access after a restore is
   Ben's tap). Evidence: happy path; a second register (renames, one row, challenge consumed, registry unchanged);
   register over an `applied` row whose registry row is gone (re-inserted); the "Not in the link list" row; a
   pending registration older than 10 minutes (voided, not applied); replay, changed action, other Access session,
   no UV, expired challenge (Stage C rows for the new action, same table as C4a-C4c); a registry failure leaves
   "pending" and the next load applies it; a lost acknowledgement; a bad short name refused before any challenge;
   the confirm sheet's text in Chromium; the gate then authorizes a minted link for the new app (real gate code
   over the same registry).
5. **Definitions page.** Adds "Last seen: the time of the latest open, not of any file the app loads." and, under
   "May be incomplete", "If even that failure could not be written down, nothing here can show it." Days are counted
   in UTC (kept). Wording is a provisional pick (section 8).
6. **No script from data (T14).** Every value from any database or KV is rendered with `textContent`/`append`
   (src/dash-client.mjs `el()`), never `innerHTML`; the dashboard CSP stays `script-src 'self'` with no inline
   script. No release metadata reaches the dashboard at all (outcome 3); the untrusted inputs left are app names,
   display names and stats values. The server validates every app name read from the registry (gate app rule) before returning it; a row
   that fails is returned as `{app: null, invalid: true}` and shown "Invalid app name" with no actions; the same
   rule checks `app_names.app` read from `LABELS`, and the display name is checked with the label rule on read. Evidence:
   hostile values planted directly in each store (bypassing the write rules): an app name `<img src=x
   onerror=...>` in `apps` and in `app_names.app`, a display name with HTML or `</script>`, a count of
   `"1e309"` -- each renders as literal or "invalid" text in both browsers, no `pageerror`, no dialog, no request
   other than the dashboard's own; a static test asserts the client source contains no `innerHTML`, `outerHTML`,
   `insertAdjacentHTML`, `document.write`, `eval` or `new Function`; `el()` gets an allow-list of attribute names
   (`id`, `for`, `maxlength`, `autocomplete`, `role`, `type`, and `href` fixed to `#`) and throws on any other, with a
   unit test that it rejects `src`, `style`, `on*` and any `href` but `#`; a static test asserts no dashboard
   statement against `env.STATS` contains `INSERT`, `UPDATE`, `DELETE`, `REPLACE` or `CREATE`.
7. **M10 holds.** Display names live only in `LABELS` and Ben's authenticated responses; never in the registry, the
   gate, a URL or a log (the C4 leak harness, extended to the new route and fields).
8. **Final integration.** C4e's outcome 10 re-run includes the `register` action and the new overview fields; the
   C4e browser suite passes unchanged except where this card changes a screen.

Not proven here: anything live (C7: M1, now the checker's gate read only, M6 (iv) Ben's comparison, M9 with "hello"); iPhone Safari (C8);

### 3.3 Threats (who, past which control, what harm)

- **S1 XSS through app names, display names or stats values (plan T14):** a planted registry, labels or stats row
  (only a trusted runtime or Ben's own Cloudflare login writes these); past the validation and `textContent`
  rendering; harm: script in Ben's dashboard origin, which can request passkey assertions. Controls: outcome 6.
  The release-key path of T14 is closed by design: no release data reaches the dashboard (outcome 3).
- **S2 Stats attributed to the wrong link after a registry restore:** D1 Time Travel rolls the registry back; a new
  link reuses an `INTEGER PRIMARY KEY` id whose old counts still sit in the (unrestored) stats database; harm: Ben
  sees another friend's opens. Control: counts dated before the label's creation day are ignored (outcome 1).
  Residual, stated plainly: links re-made on the day of a restore are the likely case, and then the old link's
  same-day opens stay mixed into the new link's totals for good. Not reachable before C4d and C7. A dated note on
  the C4d card (d031bf78) proposes the fix there (fence stats by generation, or mark that first day "may be
  incomplete"); missing-link rows (outcome 1) are also C4d's reconcile input.
- **S3 Stats outage read as "never opened":** harm: Ben cancels or re-sends wrongly. Control: outcome 2.
- **S4 Register by a stolen Access session:** past Access; stopped by the per-action UV assertion (C4a), Stage C rows
  in outcome 4.
- **S5 Register of an unadopted app:** Ben registers a name the publisher never adopted; the gate answers
  "being updated" (no pointer), serves nothing; the plan 2.10 order (adoption first) is Ben's step, stated on the
  sheet's help text. No harm reachable.
- **S6 Display name leaks to friends (M10, tension b):** only in `LABELS`; leak harness (outcome 7).
- **S7 A later change quietly gives the dashboard release storage:** a KV binding also allows writes (the reason
  for 32363509). Controls: the checker's live binding set (C3a-2) and outcome 3's throwing-Proxy and import-graph
  tests.

## 12. Split applied (2026-11-29)

Ben, chat 2026-11-29, "Yes to both" (relayed by the coordinator, which holds his words), answering: "Split C5 into two
cards and let it build now, the same way as C4 and C6? C5a, stats views (read-only, ~125 lines); C5b, register an app
(~60 lines). 'Build now' means building while the before-merge review runs alongside, as you allowed for C4 and C6.
Nothing merges without you." Each outcome sits on exactly one card; outcomes 7 and 8 are split into named parts:

| Outcome | Card |
|---|---|
| 1 per-link stats rows (incl. missing rows, Home counts) | C5a (eb3fb448) |
| 2 stats never pretend | C5a |
| 3 display names (read from `app_names`), release line with no number, no release storage | C5a |
| 4 register an app (sheet, menu item, owner action, upsert, re-apply, void, rename text, `words()` register branch and raw-action default) | C5b |
| 5 definitions page | C5a |
| 6 no script from data (incl. `el()` allow-list, `app_names.app` validated on read, hostile plants) | C5a |
| 7a M10 for display names in overview responses and `app_names` (rows planted by tests) | C5a |
| 7b M10 for the register route (challenge action, POST body, responses, logs) | C5b |
| 8a C4e suite and final-integration re-run over C5a's overview fields | C5a |
| 8b final-integration re-run including the `register` action | C5b |

The `app_names` schema (table and states) is C5a's; its only writer is C5b's. C5b depends on C5a; C7a depends on C5b.

## 2. Builder deviations from the card

1. A second copy of the gate's app rule (`APP` exported from src/dash-views.mjs) beside src/dash-links.mjs's; a test
   pins both equal to src/gate-auth.mjs's, character for character. The card named one dashboard copy.
2. A row whose registry read failed gets state `unknown` and keeps its Cancel button (cancel is a narrowing action);
   Home shows "Link count unavailable" for every app. The card said only "no row is called active or missing".
3. A malformed `gaps` row makes every row's stats unavailable (treated as a failed gaps read). The card did not say.
4. The window bounds only the "may be incomplete" check and the lower end of counting (counts before the label's
   creation day are ignored); counts after an end or cancel day are still added (the gate does not count refused
   requests, so none should exist). A malformed `day` that sorts before the read window is excluded by the SQL
   `day >=` filter rather than flagged.
5. "Cancelled <date>" uses the earliest cancel journal entry's `created_at`.
6. `attrOk` and the allow-list travel to the browser as part of the served script (attrOk's own source text and the
   list as JSON), so the same function is unit-tested in Node.
7. The Chromium flow adds only "Not opened yet" and the release line to C4e's flow; the stats rows, missing row,
   unavailable states and definitions lines are proven in WebKit (the bundled build, as C4e's harness does).
8. C4e moved during the build (6f014fa, then 340f2fa); C5a is rebased onto 340f2fa. Those C4e changes are C4e's own
   reviewed fixes (client states, a page-test wait).

## 3. Evidence (exact commands, raw output)

```
$ npm test   (full, browser fixture included)
ℹ tests 302
ℹ pass 302
ℹ fail 0
$ node --test test/dashboard-c5a.test.mjs
ok 1 - stats per link: opens, UTC days active, previews, last seen; a preview-only day stays "not opened"
ok 2 - a count dated before the label was made is an older link's (same row id after a restore) and is ignored
ok 3 - "may be incomplete": a gap inside the window marks it; before it, on the expiry day or after a cancel does not
ok 4 - a shown label with no registry link is "missing": never active, never "not opened"; Home does not count it
ok 5 - cancelled, cancel pending and ended win over missing
ok 6 - more than 100 links for one app: every read is chunked under D1's bound-value limit; two apps never cross
ok 7 - stats never pretend: no STATS binding, a failed counts read or a failed gaps read -> unavailable, links still listed
ok 8 - a failed registry id read: no row is called active or missing, Home counts are unknown, no stats
ok 9 - each raw counts row is checked before it is added up; one bad row makes only that link unavailable
ok 10 - app names: an invalid registry name is returned as invalid; display names come only from applied, valid rows
ok 11 - the dashboard's app rule is the gate's, character for character (the gate is not touched)
ok 12 - el() sets only allow-listed attributes with allowed values
ok 13 - no script from data and no stats writes: static bans on the client and on every STATS statement
ok 14 - no release storage: the import graph holds no gate or serving module, nothing names RELEASES, and a throwing binding is never touched
ok 15 - M10 for display names: only in LABELS and Ben's overview response; never in the registry, stats, a header or a log
$ node --test test/dashboard-pages.test.mjs
ok 1 - Chromium, light and dark: every flow with a virtual passkey
ok 2 - WebKit, light and dark: every screen and state that needs no passkey ceremony
$ python3 mut.py   (throwaway copy of the tree in the session scratchpad; each mutant applied, its test file run, reverted)
(summary written by the builder from the last run, which printed KILLED for every mutant and "14/14 killed"; mutants listed from mut.py)

  ('src/dash-views.mjs', "    if (c.day < from) continue;\n"
  ('src/dash-views.mjs', "c.last_seen <= now + SKEW_MS"
  ('src/dash-views.mjs', "l.link_id === null ? 'missing' : 'active'"
  ('src/dash-views.mjs', "  } catch { return null; }\n}"
  ('src/dash-views.mjs', "d >= from && d <= to"
  ('src/dash-views.mjs', "export const CHUNK = 50;"
  ('src/dash-views.mjs', "c.day <= utcDay(now) && "
  ('src/dash-views.mjs', "isNat(c.opens) && "
  ('src/dash-views.mjs', "ids === null ? null : rows"
  ('src/dash-views.mjs', ".filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name))"
  ('src/dash-client.mjs', "return Object.hasOwn(attrs, k) &&"
  ('src/dash-client.mjs', "if (l.state === 'missing') return 'Link missing (restored?)';"
  ('src/dash-client.mjs', "const opened = !s ? 'stats unavailable' : s.opens"
  ('src/dash-client.mjs', "const now = !s ? `Stats unavailable · ${end}`"
$ node scripts/history-scan.mjs refs/heads/main HEAD
history scan: refs refs/heads/main HEAD; 121 commits, 290 trees, 316 blobs; 13 expected GitHub commits; PASS
$ git diff --numstat origin/build/c4e -- src schema
10	0	schema/labels.sql
39	12	src/dash-client.mjs
0	16	src/dash-links.mjs
3	2	src/dash-page.mjs
94	0	src/dash-views.mjs
3	2	src/dashboard.mjs
```

Screenshots (WebKit 390x844, light and dark, bundled build) were viewed by the builder: links rows with stats, tag, missing row and release line; stats unavailable.

## 4. The diff (build/c4e 340f2fa -> build/c5a)

```diff
diff --git a/schema/labels.sql b/schema/labels.sql
index a0c6602..cfc9451 100644
--- a/schema/labels.sql
+++ b/schema/labels.sql
@@ -60,3 +60,13 @@ CREATE TABLE journal (
   claim TEXT NOT NULL,
   created_at INTEGER NOT NULL
 );
+-- Card C5a: display names for apps (design share-links refine/c5 C5-refine-design.md v4 sections 2-3). Ben's private
+-- names, never in the registry or the gate. Read by C5a's views; written only by C5b's register action (pending ->
+-- applied, or void when a pending one is older than 10 minutes).
+CREATE TABLE app_names (
+  app TEXT PRIMARY KEY CHECK (length(app) BETWEEN 1 AND 40),
+  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
+  state TEXT NOT NULL CHECK (state IN ('pending', 'applied', 'void')),
+  claim TEXT NOT NULL,
+  created_at INTEGER NOT NULL
+);
diff --git a/src/dash-client.mjs b/src/dash-client.mjs
index 34e0957..b8eea1a 100644
--- a/src/dash-client.mjs
+++ b/src/dash-client.mjs
@@ -3,15 +3,20 @@
 // as /app.js (Function.prototype.toString), so the code stays real, tested JavaScript in a flat .mjs file (the deploy
 // job checks out nothing else). Text only: every value is set as text (append of a string), never as HTML. A view
 // counter drops any reply that arrives after Ben has moved on, and leaving the page clears it, so a shown-once link
-// never comes back. The close-for-restore screen waits for card C4d; register an app is card C5's.
-export function client() {
+// never comes back. The close-for-restore screen waits for card C4d; register an app is card C5b's. Card C5a adds the
+// per-link stats, display names and the release line, and lets el() set only the attributes in ATTRS (attrOk), so no
+// database value can reach an attribute.
+export const ATTRS = { id: '^[a-z]+$', for: '^[a-z]+$', maxlength: '^[0-9]+$', autocomplete: '^off$', role: '^button$', type: '^button$', href: '^#$' };
+export function attrOk(attrs, k, v) { return Object.hasOwn(attrs, k) && typeof v === 'string' && new RegExp(attrs[k]).test(v); }
+export function client(attrs) {
   'use strict';
   const main = () => document.getElementById('main');
   let view = 0, data = { apps: [], links: [], passkeys: { count: 0 } };
   function el(tag, props, ...kids) {
     const e = document.createElement(tag);
     for (const [k, v] of Object.entries(props || {})) {
-      if (k === 'on') e.addEventListener('click', v); else if (k === 'cls') e.className = v; else e.setAttribute(k, v);
+      if (k === 'on') e.addEventListener('click', v); else if (k === 'cls') e.className = v;
+      else if (attrOk(attrs, k, v)) e.setAttribute(k, v); else throw new Error(`attribute refused: ${k}`);
     }
     e.append(...kids.filter((k) => k !== null && k !== undefined));
     return e;
@@ -49,27 +54,48 @@ export function client() {
     if (r.ok && !r.pause_confirmed) out.push(el('div', { cls: 'banner' }, `${r.paused ? 'Pause' : 'Un-pause'} saved, not confirmed yet. It retries each time you open this page.`));
     else if (r.ok && r.paused) out.push(el('div', { cls: 'banner' }, 'Everything is paused. Friends see "not available".', btn('full quiet', 'Un-pause', pause)));
     out.push(el('p', { cls: 'sub' }, 'Tap an app to see its links.'));
-    for (const a of r.apps || []) out.push(el('div', { cls: 'app' },
-      el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.app), el('small', {}, a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
+    for (const a of r.apps || []) out.push(a.invalid ? el('div', { cls: 'app' }, el('div', { cls: 'nm' }, el('b', {}, 'Invalid app name'))) : el('div', { cls: 'app' },
+      el('div', { cls: 'nm', on: () => links(a.app) }, el('b', {}, a.name || a.app), el('small', {}, a.active === null ? 'Link count unavailable'
+        : a.active ? `${a.active} active link${a.active > 1 ? 's' : ''}` : 'No links yet')),
       btn('pill', 'New link', () => newLink(a.app))));
     main().replaceChildren(...out);
   }
 
+  // One link's line (design outcome 1): its state, then what the gate counted. Stats that could not be read say so.
+  const n = (k, one) => `${k} ${one}${k === 1 ? '' : 's'}`;
+  function line(l, paused) {
+    if (l.state === 'missing') return 'Link missing (restored?)';
+    const s = l.stats, end = `ends ${day(l.expires_at)}`;
+    const opened = !s ? 'stats unavailable' : s.opens ? `opened ${n(s.opens, 'time')} on ${n(s.days, 'day')}` : 'never opened';
+    const prev = s && s.previews ? ` · ${n(s.previews, 'preview')}` : '';
+    if (l.state === 'ended') return `Ended ${day(l.expires_at)} · ${opened}`;
+    if (l.state === 'cancelled') return `Cancelled${l.cancelled_at ? ` ${day(l.cancelled_at)}` : ''} · ${opened}`;
+    if (l.state === 'not_confirmed') return `Cancel not confirmed yet · ${opened}`;
+    const now = !s ? `Stats unavailable · ${end}` : s.opens ? `Opened ${n(s.opens, 'time')} on ${n(s.days, 'day')} · last ${ago(s.last_seen)}${prev}`
+      : `Not opened yet · ${end}${prev}`;
+    return paused ? `Paused · ${now}` : now;
+  }
+  const ago = (ms) => { const m = Math.max(1, Math.round((Date.now() - ms) / 6e4));
+    return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
+  const row = (l, paused, act) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label),
+    el('small', {}, line(l, paused), l.stats && l.stats.incomplete ? el('span', { cls: 'tag' }, 'may be incomplete') : null)), act);
+
   async function links(app) {
     const v = show(el('h1', {}, app));
     const r = await load(app);
     if (v !== view) return;
-    const out = [top(lnk('‹ Apps', home), lnk('New link', () => newLink(app))), el('h1', {}, app)];
+    const a = (r.apps || []).find((x) => x.app === app);
+    const out = [top(lnk('‹ Apps', home), lnk('New link', () => newLink(app))), el('h1', {}, (a && a.name) || app)];
     if (!r.ok) return main().replaceChildren(...out, fail(r.why));
+    out.push(el('p', { cls: 'sub' }, 'Friends always get the newest release.'));
     const live = r.links.filter((l) => l.state !== 'cancelled'), gone = r.links.filter((l) => l.state === 'cancelled');
     if (!r.links.length) out.push(el('p', { cls: 'sub' }, 'No links yet.'), btn('full', 'New link', () => newLink(app)));
+    const paused = r.paused && r.pause_confirmed;
     for (const l of live) {
-      const note = { active: `Ends ${day(l.expires_at)}`, ended: `Ended ${day(l.expires_at)}`, not_confirmed: 'Cancel not confirmed yet' }[l.state];
-      out.push(el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, r.paused && r.pause_confirmed && l.state === 'active' ? `Paused · ${note}` : note)),
-        l.state === 'active' ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
+      out.push(row(l, paused && l.state === 'active', ['active', 'missing', 'unknown'].includes(l.state)
+        ? el('button', { cls: 'x', type: 'button', on: () => cancel(app, l) }, 'Cancel') : null));
     }
-    if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`),
-      ...gone.map((l) => el('div', { cls: 'row' }, el('div', { cls: 'tx' }, el('b', {}, l.label), el('small', {}, 'Cancelled'))))));
+    if (gone.length) out.push(el('details', {}, el('summary', {}, `Cancelled (${gone.length})`), ...gone.map((l) => row(l, false, null))));
     out.push(el('div', { cls: 'foot' }, lnk('What do these mean?', () => mean(() => links(app)))));
     main().replaceChildren(...out);
   }
@@ -187,7 +213,8 @@ export function client() {
 
   function mean(back = home) {
     const d = [['Opened', 'Someone arrived from outside the app. Repeat visits count.'], ['Days active', 'Days with at least one open, counted in UTC.'],
-      ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['May be incomplete', 'A count failed that day, so the real number could be higher.']];
+      ['Previews', 'Chat apps fetch links to draw a preview. Counted apart, never as opens.'], ['Last seen', 'The time of the latest open, not of any file the app loads.'],
+      ['May be incomplete', 'A count failed that day, so the real number could be higher. If even that failure could not be written down, nothing here can show it.']];
     show(top(lnk('‹ Back', back)), el('h1', {}, 'What these mean'), el('dl', {}, ...d.flatMap(([t, x]) => [el('dt', {}, t), el('dd', {}, x)])));
   }
 
diff --git a/src/dash-links.mjs b/src/dash-links.mjs
index 315c855..2a88133 100644
--- a/src/dash-links.mjs
+++ b/src/dash-links.mjs
@@ -103,19 +103,3 @@ export async function applyPending({ LABELS: db, REGISTRY: reg }) {
   }
   return left;
 }
-
-// What the pages show: apps with active-link counts, an app's links (label, end, state), and the pause state.
-export async function overview(env, app, now) {
-  await applyPending(env);
-  const db = env.LABELS;
-  const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
-  const apps = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
-  const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, (SELECT j.state FROM journal j WHERE j.kind = 'cancel'
-    AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results
-    .map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at,
-      state: l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended' : 'active' }));
-  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
-  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
-    apps: apps.map((a) => ({ app: a, active: rows.filter((l) => l.app === a && l.state === 'active').length })),
-    links: typeof app === 'string' ? rows.filter((l) => l.app === app) : [] };
-}
diff --git a/src/dash-page.mjs b/src/dash-page.mjs
index fa57575..3fbbbf9 100644
--- a/src/dash-page.mjs
+++ b/src/dash-page.mjs
@@ -1,7 +1,7 @@
 // Card C4e: the dashboard's page, stylesheet and browser script, served by src/dashboard.mjs behind Access. The
 // stylesheet is the approved mockup v2's (decision 5713a8d9), less its mockup-only screen switcher. CSP allows only
 // this origin's script and style, so nothing here uses inline script or style attributes.
-import { client } from './dash-client.mjs';
+import { client, attrOk, ATTRS } from './dash-client.mjs';
 
 export const PAGE_HTML = `<!doctype html>
 <html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
@@ -12,7 +12,8 @@ export const PAGE_HTML = `<!doctype html>
 
 // The Worker bundler keeps function names by wrapping them in a __name(fn, name) helper that lives in the Worker
 // bundle, not in this served text; this identity shim makes the served script run either way (test: bundled build).
-export const PAGE_JS = `var __name = (f) => f;\n(${client.toString()})();\n`;
+// Card C5a: attrOk travels with the client (its own source text) and the allow-list as data.
+export const PAGE_JS = `var __name = (f) => f;\nvar attrOk = ${attrOk.toString()};\n(${client.toString()})(${JSON.stringify(ATTRS)});\n`;
 
 export const PAGE_CSS = `:root{--bg:#fff;--soft:#f5f4f1;--ink:#17181a;--mute:#6c7076;--line:#ecebe7;--acc:#0f6e66;--on:#fff;--dark:#17181a}
 @media(prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121314;--soft:#1c1d1f;--ink:#f1f1f2;--mute:#9a9ea5;--line:#2a2b2e;--acc:#5fcfc3;--on:#0c1514;--dark:#f1f1f2}}
diff --git a/src/dash-views.mjs b/src/dash-views.mjs
new file mode 100644
index 0000000..fac5caa
--- /dev/null
+++ b/src/dash-views.mjs
@@ -0,0 +1,94 @@
+// Card C5a: what the dashboard pages show (design share-links refine/c5 docs/reviews/C5-refine-design.md v4, outcomes
+// 1-3 and 6). Reads three databases with no join across them: LABELS (labels, journal, app names), REGISTRY (link row
+// ids by token hash, apps) and STATS (counts and gaps, written only by the gate). Writes nothing beyond C4c's
+// applyPending. No release storage is read (decision 32363509). Every value from a database is checked before it is
+// returned; a stats value that fails makes that link's stats "unavailable", never zero.
+import { applyPending } from './dash-links.mjs';
+
+export const APP = /^[a-z0-9-]{1,40}$/; // a copy of the gate's app rule (src/gate-auth.mjs); a test pins them equal
+const goodName = (n) => typeof n === 'string' && n.trim() !== '' && n.length <= 40 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(n);
+export const CHUNK = 50; // bound values per statement, well under D1's limit
+export const SKEW_MS = 60_000; // the gate's clock may run a little ahead of the dashboard's
+const DAYRE = /^\d{4}-\d{2}-\d{2}$/;
+const isNat = (v) => Number.isSafeInteger(v) && v >= 0;
+const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
+
+async function chunked(db, sql, lead, values) { // sql has one "(?)" list; lead are the bound values before it
+  const out = [];
+  for (let i = 0; i < values.length; i += CHUNK) {
+    const part = values.slice(i, i + CHUNK);
+    const q = sql.replace('(?)', `(${part.map(() => '?').join(', ')})`);
+    out.push(...(await db.prepare(q).bind(...lead, ...part).all()).results);
+  }
+  return out;
+}
+
+// A raw counts row is usable only if it could have come from the gate (src/stats.mjs).
+export function goodCount(c, now) {
+  return typeof c.day === 'string' && DAYRE.test(c.day) && c.day <= utcDay(now) && isNat(c.opens) && isNat(c.previews) &&
+    (c.opens === 0 ? c.last_seen === null : isNat(c.last_seen) && c.last_seen <= now + SKEW_MS);
+}
+
+// One link's numbers over its window: from its UTC creation day to the earliest of its last active day, its cancel
+// day and today. Counts dated before the creation day belong to an older link that had the same row id (a registry
+// restore), so they are ignored.
+export function statsOf(l, counts, gaps, now) {
+  if (!counts.every((c) => goodCount(c, now))) return null;
+  const from = utcDay(l.created_at);
+  const to = utcDay(Math.min(l.expires_at - 1, l.cancel_at ?? Infinity, now));
+  let opens = 0, previews = 0, days = 0, last = null;
+  for (const c of counts) {
+    if (c.day < from) continue;
+    opens += c.opens; previews += c.previews;
+    if (c.opens > 0) { days++; last = Math.max(last ?? 0, c.last_seen); }
+  }
+  if (!isNat(opens) || !isNat(previews)) return null;
+  return { opens, days, previews, last_seen: last, incomplete: gaps.some((d) => d >= from && d <= to) };
+}
+
+// Counts and gaps for these links, or null when the stats cannot be read or a gap row is malformed.
+async function readStats(env, rows) {
+  if (!env.STATS || rows.length === 0) return env.STATS ? { counts: [], gaps: [] } : null;
+  try {
+    const since = utcDay(Math.min(...rows.map((l) => l.created_at)));
+    const counts = await chunked(env.STATS, 'SELECT link_id, day, opens, previews, last_seen FROM counts WHERE day >= ? AND link_id IN (?)',
+      [since], rows.map((l) => l.link_id));
+    const gaps = (await env.STATS.prepare('SELECT day FROM gaps WHERE day >= ?').bind(since).all()).results.map((g) => g.day);
+    return gaps.every((d) => typeof d === 'string' && DAYRE.test(d)) ? { counts, gaps } : null;
+  } catch { return null; }
+}
+
+// What the pages show: apps (display name, active-link count), one app's links with their stats, the pause state.
+export async function overview(env, app, now) {
+  await applyPending(env);
+  const db = env.LABELS;
+  const pause = await db.prepare("SELECT value, state FROM journal WHERE kind = 'pause' ORDER BY seq DESC LIMIT 1").first();
+  const registered = (await env.REGISTRY.prepare('SELECT app FROM apps ORDER BY app').all()).results.map((a) => a.app);
+  const names = new Map((await db.prepare("SELECT app, name FROM app_names WHERE state = 'applied'").all()).results
+    .filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name)).map((n) => [n.app, n.name]));
+  const rows = (await db.prepare(`SELECT l.id, l.app, l.label, l.expires_at, l.created_at, l.token_hash,
+    (SELECT j.state FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash ORDER BY j.seq DESC LIMIT 1) AS cancel,
+    (SELECT min(j.created_at) FROM journal j WHERE j.kind = 'cancel' AND j.token_hash = l.token_hash) AS cancel_at
+    FROM labels l WHERE l.state = 'shown' ORDER BY l.id DESC`).all()).results;
+  let ids = null; // token hash -> registry row id; null when the registry could not be read
+  try {
+    ids = new Map((await chunked(env.REGISTRY, 'SELECT id, token_hash FROM links WHERE token_hash IN (?)', [], rows.map((l) => l.token_hash)))
+      .map((r) => [r.token_hash, r.id]));
+  } catch { /* every row's state stays unknown */ }
+  for (const l of rows) {
+    l.link_id = ids?.get(l.token_hash) ?? null;
+    l.state = l.cancel === 'applied' ? 'cancelled' : l.cancel === 'pending' ? 'not_confirmed' : l.expires_at <= now ? 'ended'
+      : ids === null ? 'unknown' : l.link_id === null ? 'missing' : 'active';
+  }
+  const mine = typeof app === 'string' && APP.test(app) ? rows.filter((l) => l.app === app) : [];
+  const counted = mine.filter((l) => l.link_id !== null);
+  const st = await readStats(env, counted);
+  const pk = await db.prepare('SELECT count(*) AS count, max(created_at) AS last FROM passkeys').first();
+  return { ok: true, paused: pause?.value === 1, passkeys: { count: pk.count, last: pk.last }, pause_confirmed: !pause || pause.state === 'applied',
+    apps: registered.map((a) => (typeof a === 'string' && APP.test(a)
+      ? { app: a, name: names.get(a) ?? null, active: ids === null ? null : rows.filter((l) => l.app === a && l.state === 'active').length }
+      : { app: null, invalid: true })),
+    links: mine.map((l) => ({ id: l.id, app: l.app, label: l.label, expires_at: l.expires_at, state: l.state,
+      cancelled_at: l.state === 'cancelled' ? l.cancel_at : null,
+      stats: st && l.link_id !== null ? statsOf(l, st.counts.filter((c) => c.link_id === l.link_id), st.gaps, now) : null })) };
+}
diff --git a/src/dashboard.mjs b/src/dashboard.mjs
index e382443..9f00c82 100644
--- a/src/dashboard.mjs
+++ b/src/dashboard.mjs
@@ -1,7 +1,7 @@
 // Dashboard Worker entry (card C4; plan ac2d3da0 v5 2.4). Door 2: Cloudflare Access in front; this code checks the
 // Access token itself on every request, the Origin on every write, and a fresh passkey assertion for every owner
 // action. Bindings and variables (names only; values come from deploy-time configuration, never this repo):
-//   LABELS (D1, schema/labels.sql)  REGISTRY (D1, schema/registry.sql; later parts)
+//   LABELS (D1, schema/labels.sql)  REGISTRY (D1, schema/registry.sql; later parts)  STATS (D1, read only; C5a)
 //   ACCESS_TEAM_DOMAIN  ACCESS_AUD  OWNER_EMAIL  DASHBOARD_ORIGIN (relying-party id and expected origin)
 //   ENROLL_CODE (secret, set only by Ben in the Cloudflare dashboard; card C4b)
 //   GATE_ORIGIN (the gate's https origin, used only to write a new link out in full; card C4c)
@@ -9,7 +9,8 @@
 import { accessOf } from './dash-access.mjs';
 import { createActionChallenge, authorizeAction } from './dash-passkeys.mjs';
 import { startEnrollment, registrationChallenge, completeEnrollment } from './dash-enroll.mjs';
-import { LINK_ACTIONS, overview } from './dash-links.mjs';
+import { LINK_ACTIONS } from './dash-links.mjs';
+import { overview } from './dash-views.mjs';
 import { PAGE_HTML, PAGE_JS, PAGE_CSS } from './dash-page.mjs';
 
 export const ACTIONS = LINK_ACTIONS;
diff --git a/test/dashboard-c4c.test.mjs b/test/dashboard-c4c.test.mjs
index 33c78a1..d9d841a 100644
--- a/test/dashboard-c4c.test.mjs
+++ b/test/dashboard-c4c.test.mjs
@@ -73,7 +73,7 @@ test('make a link: label only in LABELS, hash only in the registry, token in the
   assert.equal(await t.open(token), 302);
   const o = (await t.call('/api/overview', { app: 'beat-em' })).body;
   assert.deepEqual(o.links.map((l) => [l.label, l.state]), [['Maya', 'active']]);
-  assert.deepEqual(o.apps, [{ app: 'beat-em', active: 1 }, { app: 'hello', active: 0 }]);
+  assert.deepEqual(o.apps, [{ app: 'beat-em', name: null, active: 1 }, { app: 'hello', name: null, active: 0 }]); // C5a adds name
 });
 
 test('a link\'s fields are checked before any challenge', async () => {
diff --git a/test/dashboard-c5a.test.mjs b/test/dashboard-c5a.test.mjs
new file mode 100644
index 0000000..f82c5cc
--- /dev/null
+++ b/test/dashboard-c5a.test.mjs
@@ -0,0 +1,264 @@
+// Card C5a: the dashboard views -- per-link stats, the missing-link state, stats that never pretend, display names,
+// no release storage, no script from data (design share-links refine/c5 docs/reviews/C5-refine-design.md v4,
+// outcomes 1, 2, 3, 5, 6, 7a, 8a). The real overview over three D1-faithful fakes (LABELS, REGISTRY, STATS), and the
+// production router for the M10 and no-release-storage rows.
+import { test } from 'node:test';
+import assert from 'node:assert/strict';
+import { readFileSync } from 'node:fs';
+import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
+import { overview, statsOf, goodCount, APP, CHUNK } from '../src/dash-views.mjs';
+import { attrOk, ATTRS } from '../src/dash-client.mjs';
+import { createDashboard } from '../src/dashboard.mjs';
+import { PAGE_JS } from '../src/dash-page.mjs';
+import { FakeD1 } from './fake-d1.mjs';
+
+const root = new URL('../', import.meta.url);
+const DAY = 86_400_000;
+const NOW = Date.UTC(2026, 10, 20, 12, 0, 0); // 2026-11-20 12:00 UTC
+const D = (iso) => Date.parse(`${iso}T00:00:00Z`);
+const hash = (n) => n.toString(16).padStart(64, '0');
+
+function setup() {
+  const labels = new FakeD1(new URL('schema/labels.sql', root));
+  const registry = new FakeD1(new URL('schema/registry.sql', root));
+  const stats = new FakeD1(new URL('schema/stats.sql', root));
+  registry.db.exec("INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ('beat-em'), ('hello')");
+  const env = { LABELS: labels, REGISTRY: registry, STATS: stats };
+  let n = 0;
+  // A shown label; `link` false leaves it out of the registry (as after a restore). Returns the registry row id.
+  const link = ({ app = 'beat-em', label = `L${n + 1}`, created = D('2026-11-10') + 3_600_000, expires = D('2026-12-01'), registered = true } = {}) => {
+    n++;
+    labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'shown', 'c', ?)")
+      .run(n, hash(n), app, label, expires, created);
+    if (registered) registry.db.prepare('INSERT INTO links (id, token_hash, app, expires_at) VALUES (?, ?, ?, ?)').run(100 + n, hash(n), app, expires);
+    return { id: n, linkId: 100 + n, hash: hash(n) };
+  };
+  const count = (linkId, day, opens, previews = 0, last = opens ? D(day) + 3_600_000 : null) =>
+    stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, ?, ?)').run(linkId, day, opens, previews, last);
+  const gap = (day) => stats.db.prepare('INSERT INTO gaps (day) VALUES (?)').run(day);
+  const cancel = (h, state, at = D('2026-11-15') + 1000) => labels.db.prepare(
+    "INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES ('cancel', ?, 'beat-em', 1, ?, 'c', ?)").run(h, state, at);
+  const view = (app = 'beat-em', now = NOW) => overview(env, app, now);
+  const row = async (id, app) => (await view(app)).links.find((l) => l.id === id);
+  return { env, labels, registry, stats, link, count, gap, cancel, view, row };
+}
+
+test('stats per link: opens, UTC days active, previews, last seen; a preview-only day stays "not opened"', async () => {
+  const t = setup();
+  const a = t.link(), b = t.link(), c = t.link();
+  t.count(a.linkId, '2026-11-12', 3, 1, D('2026-11-12') + 5000);
+  t.count(a.linkId, '2026-11-14', 2, 0, D('2026-11-14') + 9000);
+  t.count(a.linkId, '2026-11-15', 0, 2); // previews only: last_seen NULL, a valid row
+  t.count(b.linkId, '2026-11-13', 0, 4);
+  const o = await t.view();
+  const s = (id) => o.links.find((l) => l.id === id).stats;
+  assert.deepEqual(s(a.id), { opens: 5, days: 2, previews: 3, last_seen: D('2026-11-14') + 9000, incomplete: false });
+  assert.deepEqual(s(b.id), { opens: 0, days: 0, previews: 4, last_seen: null, incomplete: false });
+  assert.deepEqual(s(c.id), { opens: 0, days: 0, previews: 0, last_seen: null, incomplete: false });
+  assert.ok(o.links.every((l) => l.state === 'active'));
+});
+
+test('a count dated before the label was made is an older link\'s (same row id after a restore) and is ignored', async () => {
+  const t = setup();
+  t.link({ created: D('2026-11-01') }); // an older link widens the read window, so the per-label filter must act
+  const a = t.link({ created: D('2026-11-10') + 23 * 3_600_000 + 59 * 60_000 }); // made at 23:59 UTC
+  t.count(a.linkId, '2026-11-09', 7);
+  t.count(a.linkId, '2026-11-10', 1);
+  assert.equal((await t.row(a.id)).stats.opens, 1);
+});
+
+test('"may be incomplete": a gap inside the window marks it; before it, on the expiry day or after a cancel does not', async () => {
+  const t = setup();
+  const inside = t.link(), before = t.link(), expiry = t.link({ expires: D('2026-11-14') }), cancelled = t.link();
+  t.cancel(cancelled.hash, 'applied', D('2026-11-12') + 1000);
+  const o0 = await t.view();
+  assert.ok(o0.links.every((l) => !l.stats.incomplete));
+  t.gap('2026-11-09'); // before every link was made
+  t.gap('2026-11-14'); // the expiry link's end midnight: no active time that day; after the cancel; inside for the others
+  const o = await t.view();
+  const inc = (x) => o.links.find((l) => l.id === x.id).stats.incomplete;
+  assert.equal(inc(inside), true);
+  assert.equal(inc(before), true, 'the same 14 Nov gap is inside this link\'s window too');
+  assert.equal(inc(expiry), false);
+  assert.equal(inc(cancelled), false);
+  t.gap('2026-11-13');
+  assert.equal((await t.row(expiry.id)).stats.incomplete, true, 'its last active day');
+  assert.equal((await t.row(cancelled.id)).state, 'cancelled');
+  assert.equal((await t.row(cancelled.id)).cancelled_at, D('2026-11-12') + 1000);
+});
+
+test('a shown label with no registry link is "missing": never active, never "not opened"; Home does not count it', async () => {
+  const t = setup();
+  const ok = t.link(), gone = t.link({ registered: false });
+  t.count(ok.linkId, '2026-11-12', 2);
+  const o = await t.view();
+  const g = o.links.find((l) => l.id === gone.id);
+  assert.equal(g.state, 'missing');
+  assert.equal(g.stats, null);
+  assert.deepEqual(o.apps.find((x) => x.app === 'beat-em'), { app: 'beat-em', name: null, active: 1 });
+});
+
+test('cancelled, cancel pending and ended win over missing', async () => {
+  const t = setup();
+  const c = t.link({ registered: false }), p = t.link({ registered: false }), e = t.link({ registered: false, expires: D('2026-11-15') });
+  t.cancel(c.hash, 'applied'); t.cancel(p.hash, 'pending');
+  t.registry.failAt = 0; // the pending cancel cannot land, so it stays pending
+  const o = await t.view();
+  t.registry.failAt = null;
+  assert.deepEqual(o.links.map((l) => [l.id, l.state]).sort(), [[c.id, 'cancelled'], [p.id, 'not_confirmed'], [e.id, 'ended']]);
+});
+
+test('more than 100 links for one app: every read is chunked under D1\'s bound-value limit; two apps never cross', async () => {
+  const t = setup();
+  const many = Array.from({ length: 120 }, () => t.link());
+  const other = t.link({ app: 'hello' });
+  for (const x of many) t.count(x.linkId, '2026-11-12', 1);
+  t.count(other.linkId, '2026-11-12', 9);
+  const o = await t.view();
+  assert.equal(o.links.length, 120);
+  assert.ok(o.links.every((l) => l.app === 'beat-em' && l.stats.opens === 1));
+  assert.equal(o.apps.find((x) => x.app === 'beat-em').active, 120);
+  assert.equal(o.apps.find((x) => x.app === 'hello').active, 1);
+  assert.ok(CHUNK <= 99);
+  assert.equal((await t.view('hello')).links[0].stats.opens, 9);
+});
+
+test('stats never pretend: no STATS binding, a failed counts read or a failed gaps read -> unavailable, links still listed', async () => {
+  for (const fault of ['unbound', 'counts', 'gaps']) {
+    const t = setup();
+    const a = t.link(); t.count(a.linkId, '2026-11-12', 2);
+    if (fault === 'unbound') delete t.env.STATS;
+    else t.stats.failRead = (sql) => sql.includes(fault === 'counts' ? 'FROM counts' : 'FROM gaps');
+    const l = await t.row(a.id);
+    assert.equal(l.state, 'active', fault);
+    assert.equal(l.stats, null, fault);
+  }
+});
+
+test('a failed registry id read: no row is called active or missing, Home counts are unknown, no stats', async () => {
+  const t = setup();
+  const a = t.link(); t.link({ registered: false }); t.count(a.linkId, '2026-11-12', 2);
+  t.registry.failRead = (sql) => sql.includes('FROM links');
+  const o = await t.view();
+  assert.ok(o.links.every((l) => l.state === 'unknown' && l.stats === null));
+  assert.ok(o.apps.every((x) => x.active === null));
+});
+
+test('each raw counts row is checked before it is added up; one bad row makes only that link unavailable', async () => {
+  const bad = [
+    ['real-valued count', { opens: 1e309 }], ['text count (INTEGER affinity keeps non-numeric text)', { opens: 'three' }], ['opens with no last seen', { opens: 2, last: null }],
+    ['last seen 5 min ahead', { opens: 1, last: NOW + 300_000 }], ['negative count offset by a good day', { opens: -1, day: '2026-11-13' }], ['bad day (sorts inside the window)', { day: '2026-11-1x' }], ['tomorrow', { day: '2026-11-21' }],
+  ];
+  for (const [what, v] of bad) {
+    const t = setup();
+    const a = t.link(), b = t.link();
+    t.count(b.linkId, '2026-11-12', 1);
+    t.count(a.linkId, '2026-11-11', 3); // a good day too, so only the per-row check can catch a bad one
+    t.stats.db.exec('PRAGMA ignore_check_constraints = ON');
+    t.stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, 0, ?)')
+      .run(a.linkId, v.day ?? '2026-11-12', v.opens ?? 1, 'last' in v ? v.last : NOW - 1000);
+    const o = await t.view();
+    assert.equal(o.links.find((l) => l.id === a.id).stats, null, what);
+    assert.equal(o.links.find((l) => l.id === b.id).stats.opens, 1, `${what}: the other link is unaffected`);
+  }
+  assert.ok(goodCount({ day: '2026-11-20', opens: 1, previews: 0, last_seen: NOW + 30_000 }, NOW), 'within the 60 s skew');
+  const t = setup(); const a = t.link();
+  t.stats.db.exec('PRAGMA ignore_check_constraints = ON');
+  t.stats.db.prepare("INSERT INTO gaps (day) VALUES ('soon')").run();
+  assert.equal((await t.row(a.id)).stats, null, 'a malformed gap row: every row unavailable');
+  assert.equal(statsOf({ created_at: NOW, expires_at: NOW + DAY }, [{ day: '2026-11-20', opens: Number.MAX_SAFE_INTEGER, previews: 0, last_seen: NOW },
+    { day: '2026-11-20', opens: 5, previews: 0, last_seen: NOW }], [], NOW), null, 'a total past a safe integer');
+});
+
+test('app names: an invalid registry name is returned as invalid; display names come only from applied, valid rows', async () => {
+  const t = setup();
+  t.registry.db.exec("INSERT INTO apps (app) VALUES ('<img src=x onerror=alert(1)>'), ('kit')");
+  const put = t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES (?, ?, ?, 'c', 1)");
+  put.run('beat-em', 'Beat-em <b>2</b>', 'applied'); put.run('hello', 'Hello', 'pending'); put.run('kit', 'Kit x', 'applied');
+  put.run('<img src=x>', 'Bad', 'applied');
+  const o = await t.view();
+  assert.deepEqual(o.apps, [{ app: null, invalid: true }, { app: 'beat-em', name: 'Beat-em <b>2</b>', active: 0 },
+    { app: 'hello', name: null, active: 0 }, { app: 'kit', name: null, active: 0 }]);
+  assert.deepEqual((await t.view('<img src=x onerror=alert(1)>')).links, [], 'an invalid app asked for lists nothing');
+});
+
+test('the dashboard\'s app rule is the gate\'s, character for character (the gate is not touched)', () => {
+  const gate = readFileSync(new URL('src/gate-auth.mjs', root), 'utf8').match(/const APP = (\/.*\/);/)[1];
+  const links = readFileSync(new URL('src/dash-links.mjs', root), 'utf8').match(/const APP = (\/.*\/);/)[1];
+  assert.equal(String(APP), gate);
+  assert.equal(links, gate);
+});
+
+test('el() sets only allow-listed attributes with allowed values', () => {
+  for (const [k, v] of [['id', 'who'], ['for', 'who'], ['maxlength', '60'], ['autocomplete', 'off'], ['role', 'button'], ['type', 'button'], ['href', '#']]) {
+    assert.ok(attrOk(ATTRS, k, v), `${k}=${v}`);
+  }
+  for (const [k, v] of [['src', 'x'], ['style', 'x'], ['onclick', 'alert(1)'], ['href', 'javascript:alert(1)'], ['href', '#x'],
+    ['id', 'a b'], ['type', 'submit'], ['maxlength', 9], ['__proto__', '#'], ['constructor', '#']]) {
+    assert.ok(!attrOk(ATTRS, k, v), `${k}=${v}`);
+  }
+  assert.ok(PAGE_JS.includes('var attrOk = ') && PAGE_JS.includes(JSON.stringify(ATTRS)), 'the served script carries both');
+});
+
+test('no script from data and no stats writes: static bans on the client and on every STATS statement', async () => {
+  const client = readFileSync(new URL('src/dash-client.mjs', root), 'utf8');
+  for (const word of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function']) {
+    assert.ok(!client.includes(word), word);
+  }
+  const t = setup(); const a = t.link(); t.count(a.linkId, '2026-11-12', 1);
+  await t.view();
+  assert.ok(t.stats.seen.length >= 2 && t.stats.seen.every((sql) => /^\s*SELECT\b/i.test(sql)), t.stats.seen.join('\n'));
+});
+
+test('no release storage: the import graph holds no gate or serving module, nothing names RELEASES, and a throwing binding is never touched', async () => {
+  const seen = new Set();
+  const walk = (f) => {
+    if (seen.has(f)) return; seen.add(f);
+    for (const m of readFileSync(new URL(`src/${f}`, root), 'utf8').matchAll(/from '\.\/([\w.-]+\.mjs)'/g)) walk(m[1]);
+  };
+  walk('dashboard.mjs');
+  for (const f of ['serve.mjs', 'gate.mjs', 'gate-auth.mjs', 'stats.mjs']) assert.ok(!seen.has(f), f);
+  for (const f of seen) assert.ok(!readFileSync(new URL(`src/${f}`, root), 'utf8').includes('RELEASES'), f);
+  const t = setup(); t.link();
+  t.env.RELEASES = new Proxy({}, { get() { throw new Error('release storage touched'); }, has() { throw new Error('release storage touched'); } });
+  await t.view();
+  const r = await router(t.env);
+  assert.equal((await r.get('/')).status, 200);
+  assert.equal((await r.post('/api/overview', { app: 'beat-em' })).status, 200);
+});
+
+// The production router with a signed Access token, collecting every response and console call.
+async function router(env) {
+  const { publicKey, privateKey } = await generateKeyPair('RS256');
+  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }] });
+  const BEN = ['ben', 'example.test'].join('@');
+  Object.assign(env, { ACCESS_TEAM_DOMAIN: 'team.example.test', ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, DASHBOARD_ORIGIN: 'https://dash.example.test' });
+  const jwt = await new SignJWT({ email: BEN }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject('user-1')
+    .setIssuer('https://team.example.test').setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('1h').sign(privateKey);
+  const app = createDashboard({ keys, now: () => NOW });
+  const headers = { 'cf-access-jwt-assertion': jwt, origin: env.DASHBOARD_ORIGIN, 'content-type': 'application/json' };
+  const go = async (method, path, body) => {
+    const r = await app(new Request(env.DASHBOARD_ORIGIN + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
+    return { status: r.status, headers: [...r.headers], text: await r.text() };
+  };
+  return { get: (p) => go('GET', p), post: (p, b) => go('POST', p, b) };
+}
+
+test('M10 for display names: only in LABELS and Ben\'s overview response; never in the registry, stats, a header or a log', async () => {
+  const t = setup();
+  const NAME = 'Secret Name 7';
+  t.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', ?, 'applied', 'c', 1)").run(NAME);
+  const a = t.link(); t.count(a.linkId, '2026-11-12', 1);
+  const logs = [];
+  const saved = ['log', 'info', 'warn', 'error', 'debug'].map((k) => [k, console[k]]);
+  for (const [k] of saved) console[k] = (...x) => logs.push(x.join(' '));
+  let r;
+  try { r = await router(t.env); var home = await r.post('/api/overview', {}); var app = await r.post('/api/overview', { app: 'beat-em' }); }
+  finally { for (const [k, f] of saved) console[k] = f; }
+  assert.ok(home.text.includes(NAME) && app.text.includes(NAME));
+  for (const x of [home, app]) assert.ok(x.headers.every(([, v]) => !v.includes(NAME)));
+  const dump = (d) => JSON.stringify(d.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
+    .map(({ name }) => d.db.prepare(`SELECT * FROM ${name}`).all()));
+  assert.ok(!dump(t.registry).includes(NAME) && !dump(t.stats).includes(NAME));
+  assert.deepEqual(logs, []);
+});
diff --git a/test/dashboard-pages.test.mjs b/test/dashboard-pages.test.mjs
index a813bce..ea52c0e 100644
--- a/test/dashboard-pages.test.mjs
+++ b/test/dashboard-pages.test.mjs
@@ -47,9 +47,10 @@ async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
     .setIssuer(`https://${TEAM}`).setAudience('aud-1').setIssuedAt(1_700_000_000).setExpirationTime('2h').sign(privateKey);
   const labels = new FakeD1(new URL('schema/labels.sql', root));
   const registry = new FakeD1(new URL('schema/registry.sql', root));
+  const stats = new FakeD1(new URL('schema/stats.sql', root)); // card C5a: the gate's counts, read by the views
   registry.db.exec(`INSERT INTO state (id, generation) VALUES (1, 7); INSERT INTO apps (app) VALUES ${seedApps}`);
   const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'aud-1', OWNER_EMAIL: BEN, GATE_ORIGIN: 'https://gate.example.test',
-    LABELS: labels, REGISTRY: registry };
+    LABELS: labels, REGISTRY: registry, STATS: stats };
   const app = (await dashboard())({ keys });
   const srv = https.createServer({ key: readFileSync(join(work, 'k.pem')), cert: readFileSync(join(work, 'c.pem')) }, async (req, res) => {
     const chunks = []; for await (const c of req) chunks.push(c);
@@ -62,7 +63,7 @@ async function server({ seedApps = "('beat-em'), ('hello')" } = {}) {
   });
   await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
   env.DASHBOARD_ORIGIN = `https://localhost:${srv.address().port}`;
-  return { srv, env, labels, registry };
+  return { srv, env, labels, registry, stats };
 }
 
 async function open(pw, engine, scheme, s) {
@@ -144,7 +145,8 @@ test('Chromium, light and dark: every flow with a virtual passkey', { skip: proc
       assert.ok(!(await page.content()).includes('?s='), 'bfcache restore: no link');
       assert.equal(await page.locator('script').count(), 1, 'the hostile label added no script element');
       await page.locator('.nm', { hasText: 'beat-em' }).click();
-      await see(page, HOSTILE); await see(page, HOSTILE2); await shot('links');
+      await see(page, HOSTILE); await see(page, HOSTILE2); await see(page, 'Not opened yet'); await shot('links');
+      await see(page, 'Friends always get the newest release.');
       await page.locator('.row', { hasText: HOSTILE }).getByRole('button', { name: 'Cancel' }).click();
       await see(page, `Cancel ${HOSTILE}?`); await shot('cancel');
       await page.getByRole('button', { name: 'Cancel link' }).click();
@@ -258,13 +260,20 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
 
     // Then: links in every state, a hostile app name, everything paused.
     const s = await server({ seedApps: "('beat-em'), ('hello'), ('x<b>y</b>')" });
+    s.labels.db.prepare("INSERT INTO app_names (app, name, state, claim, created_at) VALUES ('beat-em', ?, 'applied', 'c', 1)").run('Beat-em <i>!</i>');
     s.labels.db.prepare("INSERT INTO passkeys (id, public_key, counter, created_at) VALUES ('k', x'00', 0, ?)").run(Date.now());
     const end = (Math.floor(Date.now() / 864e5) + 14) * 864e5;
     const rows = [[1, HOSTILE, end], [2, LONG, end], [3, HOSTILE2, end], [4, 'Ended one', Date.now() - 864e5], [5, 'Pending one', end], [6, 'Gone one', end]];
     for (const [i, label, exp] of rows) {
       s.labels.db.prepare("INSERT INTO labels (id, token_hash, app, label, expires_at, state, claim, created_at) VALUES (?, ?, 'beat-em', ?, ?, 'shown', 'c', 1)")
         .run(i, String(i).repeat(64), label, exp);
+      if (i !== 3) s.registry.db.prepare("INSERT INTO links (id, token_hash, app, expires_at) VALUES (?, ?, 'beat-em', ?)").run(i, String(i).repeat(64), exp);
     }
+    // Card C5a: stats for the rows (row 3 has no registry link: missing), and one gap today.
+    const today = new Date().toISOString().slice(0, 10);
+    const c = s.stats.db.prepare('INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?, ?, ?, ?, ?)');
+    c.run(1, today, 23, 2, Date.now() - 2 * 3_600_000); c.run(4, today, 4, 0, Date.now() - 864e5 / 2);
+    s.stats.db.prepare('INSERT INTO gaps (day) VALUES (?)').run(today);
     const j = s.labels.db.prepare("INSERT INTO journal (kind, token_hash, app, value, state, claim, created_at) VALUES (?, ?, ?, ?, ?, 'c', 1)");
     j.run('cancel', '6'.repeat(64), 'beat-em', 1, 'applied');
     const { browser, page, errors, shot } = await open(pw, 'webkit', scheme, s);
@@ -281,17 +290,26 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       await shot('home-load-failed');
       await page.reload();
       await see(page, 'Tap an app'); await shot('home');
-      assert.ok((await text(page)).includes('4 active links'));
-      assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 1, 'a hostile app name is text');
-      await page.locator('.nm', { hasText: 'beat-em' }).click();
+      assert.ok((await text(page)).includes('3 active links'), 'the missing link is not counted');
+      assert.equal(await page.locator('#main b').filter({ hasText: 'x<b>y</b>' }).count(), 0, 'a hostile app name is never shown');
+      await see(page, 'Invalid app name');
+      assert.equal(await page.locator('#main b').filter({ hasText: 'Beat-em <i>!</i>' }).count(), 1, 'a display name is text');
+      await page.locator('.nm', { hasText: 'Beat-em' }).click();
       await see(page, HOSTILE); await see(page, 'Ended'); await see(page, 'Cancelled (1)'); await shot('links');
+      const t0 = await text(page);
+      assert.ok(t0.includes('Friends always get the newest release.') && !/release\.?\s*[0-9]/.test(t0), 'no version number');
+      assert.match(t0, /Opened 23 times on 1 day · last 2h ago · 2 previews/);
+      assert.match(t0, /may be incomplete/);
+      assert.match(t0, /Link missing \(restored\?\)/);
+      assert.match(t0, /Ended \d+ \w+ · opened 4 times on 1 day/);
+      assert.equal(await page.locator('.row', { hasText: HOSTILE2 }).getByRole('button', { name: 'Cancel' }).count(), 1, 'a missing link keeps Cancel');
       assert.equal(await page.locator('#main img, #main script').count(), 0, 'text only');
       const box = await page.locator('.row', { hasText: LONG }).boundingBox();
       assert.ok(box.x >= 0 && box.x + box.width <= 390, 'a 60-character word wraps inside the phone width');
       assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'no sideways scroll');
       j.run('cancel', '5'.repeat(64), 'beat-em', 1, 'pending');
       s.registry.failAt = 0; // the pending cancel cannot land, so it stays "not confirmed"
-      await page.reload(); await page.locator('.nm', { hasText: 'beat-em' }).click();
+      await page.reload(); await page.locator('.nm', { hasText: 'Beat-em' }).click();
       await see(page, 'Cancel not confirmed yet'); await shot('links-not-confirmed');
       s.registry.failAt = null;
       await page.locator('.row', { hasText: LONG }).getByRole('button', { name: 'Cancel' }).click();
@@ -314,8 +332,8 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       j.run('pause', null, null, 1, 'applied');
       s.registry.db.exec('UPDATE state SET paused_all = 1, pause_seq = 99');
       await page.reload(); await see(page, 'Everything is paused'); await shot('home-paused');
-      await page.locator('.nm', { hasText: 'beat-em' }).click();
-      await see(page, 'Paused ·'); await shot('links-paused');
+      await page.locator('.nm', { hasText: 'Beat-em' }).click();
+      await see(page, 'Paused · Opened 23 times'); await shot('links-paused');
       await page.getByText('‹ Apps').click();
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await see(page, 'Passkeys: 1'); await shot('menu');
@@ -334,7 +352,16 @@ test('WebKit, light and dark: every screen and state that needs no passkey cerem
       await page.getByText('‹ Apps').click();
       await page.locator('#main').getByText('Menu', { exact: true }).click();
       await page.getByText('What do these mean?').click();
-      await see(page, 'counted in UTC'); await shot('definitions');
+      await see(page, 'counted in UTC'); await see(page, 'not of any file the app loads'); await see(page, 'nothing here can show it');
+      await shot('definitions');
+      // Card C5a: stats that cannot be read say so, never "Not opened yet".
+      s.stats.failRead = (sql) => sql.includes('FROM gaps');
+      await page.locator('#main').getByText('‹ Back').click();
+      await page.locator('.nm', { hasText: 'Beat-em' }).click();
+      await see(page, 'Stats unavailable'); await shot('links-stats-unavailable');
+      assert.ok(!(await text(page)).includes('Not opened yet') && !(await text(page)).includes('never opened'));
+      assert.match(await text(page), /Ended \d+ \w+ · stats unavailable/);
+      s.stats.failRead = null;
       // The browser logs the deliberate failed loads itself: one aborted, one 403.
       assert.equal(errors.filter((e) => !/Failed to load resource/.test(e)).length, 0, errors.join('\n'));
       assert.ok(errors.length <= 2);
diff --git a/test/fake-d1.mjs b/test/fake-d1.mjs
index 15789d3..71ec38c 100644
--- a/test/fake-d1.mjs
+++ b/test/fake-d1.mjs
@@ -3,7 +3,8 @@
 // statement rolls the whole batch back); a conditional statement matching no row reports changes: 0, not an error;
 // foreign keys are enforced. Fault hooks: failAt (the batch's statement index that throws, rolling back), loseAck
 // (commit, then throw as a lost acknowledgement), hold (an async function awaited before each batch, so tests can
-// interleave independent handlers between transactions).
+// interleave independent handlers between transactions). Card C5a: failRead (a function of the SQL; a plain .all() or
+// .first() whose SQL it accepts throws, as a failed D1 read does) and D1's limit of 100 bound values per statement.
 import { DatabaseSync } from 'node:sqlite';
 import { readFileSync } from 'node:fs';
 
@@ -11,13 +12,16 @@ class Stmt {
   constructor(d1, sql, params = []) { this.d1 = d1; this.sql = sql; this.params = params; }
   bind(...params) { return new Stmt(this.d1, this.sql, params); }
   exec() {
+    if (this.params.length > 100) throw new Error('too many SQL variables');
+    this.d1.seen.push(this.sql);
     const s = this.d1.db.prepare(this.sql);
     if (/^\s*(SELECT|WITH)\b/i.test(this.sql)) return { results: s.all(...this.params), meta: { changes: 0 } };
     const r = s.run(...this.params);
     return { results: [], meta: { changes: Number(r.changes) } };
   }
-  async first() { return this.exec().results[0] ?? null; }
-  async all() { return this.exec(); }
+  read() { if (this.d1.failRead?.(this.sql)) throw new Error('injected read failure'); return this.exec(); }
+  async first() { return this.read().results[0] ?? null; }
+  async all() { return this.read(); }
   async run() { return this.exec(); }
 }
 
@@ -26,7 +30,7 @@ export class FakeD1 {
     this.db = new DatabaseSync(':memory:');
     this.db.exec('PRAGMA foreign_keys = ON');
     for (const f of schemaFiles) this.db.exec(readFileSync(f, 'utf8'));
-    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0;
+    this.failAt = null; this.loseAck = false; this.hold = null; this.batches = 0; this.failRead = null; this.seen = [];
   }
   prepare(sql) { return new Stmt(this, sql); }
   async batch(stmts) {
```
