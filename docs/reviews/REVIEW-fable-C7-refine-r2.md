<!-- Reviewer: Claude Fable 5.2 (model claude-fable-5-2), a fresh agent with only the r2 bundle and read-only access to
this repository; the refining agent is Claude Opus 5.5. Same-family review under Ben's one-action exception (rules.7.7),
chat 2026-11-29, as relayed by the coordinator: "Just use anthropic models for the review. Different level models with
separate context." Rule set aside: instruction.cross-model-review-security-architecture, "A same-family review never
counts as the other-family review." Bundle: REVIEW-fable-C7-refine-r2-bundle.md at refine/c7 @08020bb. Verbatim below. -->

# Review r2 (narrowed recheck): C7 refinement, design v1.3 (C7a, C7b)

Reviewed `docs/reviews/REVIEW-fable-C7-refine-r2-bundle.md` at refine/c7 @08020bb. Read-only: no edits, no network, no credentials, no Brain reads. I used r1's class rule: fix-now means the card cannot be Defined as written, because an outcome's evidence cannot be produced or the design contradicts what it rests on.

**Result: 2 fix-now findings are open, so not ready to Define.** Both are small wording-and-route fixes, not redesigns. The size statement is honest; the re-cut still waits on Ben.

## 1. Status of each r1 finding

| r1 # | Status | Reason |
|---|---|---|
| 1 (fix-now) | Resolved | 3.1 names the three schema files by exact name, the new VARS, the step-2 pattern, the check-workflow and DESIGN changes and the anchor rule; T-d names who and which controls. Checked against origin/main `check-workflow.mjs`: nothing in the listed rules blocks the change. Two residuals are new findings N4 and N6. |
| 2 (fix-now) | Resolved | Checked every statement in the three schema files on build/c4e: 12 tables, one index, one insert. The v1.3 list covers all of them, plus the new `state` seed and a twice-applied test. |
| 3 (fix-now) | Partly resolved | (a) M2, the M4 cancel with its cue, and M6 (iv) are now in outcome 6 and sitting 3. (c) Canary 2 is consumed by M4 and C7b mints its own drill canary. (b) One Stage C live row still cannot be produced on the built screens: see N2. |
| 4 (fix-now) | Resolved | Outcome 12 is evidenced at C7a's close; 12b sits on C7b. |
| 5 (gap) | Resolved as asked | A partial mix fails the run and all-absent creates a closed registry. The closed seed and the all-or-nothing rule each create a new problem: N1 and N3. |
| 6 (gap) | Accepted, with a residual | The first real run is the proof, stated plainly and fail-closed. The residual is N3. |
| 7 (gap) | Resolved, with a residual | T-k and the log scan are in. The residual is N5. |
| 8 (gap) | Resolved | Section 6: Workers inert, GET then PUT, permission-class refusals only, restore from screenshot. |
| 9 (gap) | Resolved | 30 days (checked `DAYS = [3, 14, 30]`), expiry wakes, the timer's re-mint item, the recurring step. |
| 10 (gap) | Resolved | Ben's screenshot of read replication, sitting 3 step 9. |
| 11 (gap) | Resolved | Checked all seven branch heads: every one matches the design. The c3b1 head commit is the "r5 aligned" commit. |
| 12 (gap) | Resolved | Section 3.4 is enough for a card that is refined fully at C7a's close. |
| 13 (gap) | Resolved, honestly stated | About 210 lines, "past the 200-line gate", re-cut proposed and not applied. See section 4. |
| 14 (gap) | Resolved | Pre-sitting checklist, corrected split reason, and the re-run trigger defined and observed first in C7b. |
| 15 (later) | Resolved | Step 9's return reason is stated; 45 minutes. |
| 16 (later) | Resolved | hello has one home. |

## 2. New findings

| # | Class | Finding | Reason | Suggested fix |
|---|---|---|---|---|
| N1 | fix-now | The one-tap "Reopen" in sitting 3 step 6 does not exist as a route in the design C4d will build from, and that design's reopen cannot match the seeded row. | C4 design v6 section 3.1 (on build/c4e) defines reopen only as step 5 of a restore flow: `SET generation = T, closed = 0 WHERE id = 1 AND closed = 1 AND maint_flow = F AND generation <> T`. It needs a flow in phase `reconciled`, a fresh target T, and a generation redeploy before it. The v1.3 seed is closed at the deployed generation with no flow, so `generation <> T` and `maint_flow = F` cannot hold. No reopen code exists in `src/` on build/c4e. "PENDING C4d" does not cover this: the route C4d is designed to build cannot do what step 6 asks. Outcome 3's "serves after" and everything after step 6 depend on it. | Pick one and write it in. (a) Add a dated note on C4d for a "first open" path: Face ID, fenced, allowed only when no flow has ever existed and no links exist; step 6 then names it. (b) Walk the full restore flow at go-live, and add the generation change, the re-run and its approval to sitting 3 and the time. (c) Seed `closed = 0` on first creation (an empty registry opens nothing) and drop the Reopen step, stating why plan 2.6 step 5 is still met. Also say the seed's column list must match C4d's `maint_flow` column. |
| N2 | fix-now | The Stage C live row "Ben taps Make a link before enrolling: refused" cannot be produced on the built screens. | Checked `dash-client.mjs` on build/c4e: the only link button is "New link", drawn per registered app. Before enrollment no app exists, because registering needs a passkey. The server-side refusal is real (`createActionChallenge` returns `no_passkey`), but Ben has nothing to tap. The other labels are wrong too: the flow is "Add your passkey", "Get a code", then "I saved it", not "Continue". | Use a button that exists before enrollment: Menu, then "Pause everything", which is refused with `no_passkey`. Correct the labels in outcome 4 and steps 4 and 6. The "I saved it" row is fine: the refusal leaves the request waiting (checked `registrationChallenge`). |
| N3 | refinement gap | A run that fails between `d1 create` and the schema or seed leaves all three databases existing and empty, and the next run "applies nothing" and deploys. | The all-or-nothing rule decides by existence only. The first real run is also the first run of these commands on this account, so a mid-step failure is plausible. The result is fail-closed (a missing `state` row makes the gate refuse; checked `d1-registry.mjs`), but it sticks: the only recovery is Ben deleting databases by hand, a destructive step in no sitting. | Decide by content, not existence. For example, when all exist, check each database's marker row (`state`, `meta`) and fail with a plain message if one is missing. Or, since every statement is now idempotent, apply schema and seed whenever the marker is missing. State the recovery step either way. Add `--yes` to `d1 execute` so it cannot wait on a prompt (FROM MEMORY). |
| N4 | refinement gap | The dashboard binding list in outcome 2 omits `REGISTRY_GENERATION`, which C4 design v6 gives the dashboard and the restore flow's step 2 depends on. | C4 design 3.1 lists the dashboard variable `REGISTRY_GENERATION` ("the same value the gate gets in the same run"). The dashboard code on build/c4e does not read it yet, because C4d is unbuilt. If C7a ships the exact set as written, C7b's restore drill needs another workflow change and go-live, and the checker's exact-set row (T-c) is defined wrong. | Add it to the dashboard list, marked PENDING C4d, or say why it is left out and where the later workflow change is counted. |
| N5 | refinement gap | The T-k log scan cannot catch ids the deny list does not hold yet. | The three database ids are created inside the run, so they cannot be "on the deny list first" (outcome 1). ACCESS_AUD goes from Ben's clipboard to GitHub and the agent never sees it. A scan against the deny list misses both. | After the run, read the new database ids with the discovery key, add them to the deny list, then scan. For ACCESS_AUD, scan the log for any 64-hex string, or state the limit. Reword outcome 1 to "every id known before the run". |
| N6 | refinement gap | Two facts the widened key step rests on are not named. | (a) DESIGN-deploy-boundary.md 4.9 on origin/main says "The job changes no stored data (no migrations, no D1 or KV writes)" and requires contract changes to ship "in compatible steps, one deploy each". The first real run now creates and writes D1. The design says "DESIGN change" without naming this sentence. (b) Whether the deploy key may list, create and write D1 is stated nowhere I could read (rightly not in the public repo). If it cannot, the fix is a new key, which is Ben's step. | Name the 4.9 change. Add "deploy key has D1 permission" to section 8 as PENDING, with its source (C3b-1 Visit 3 or the card). |
| N7 | later | Outcome 3's evidence line "the gate refuses a canary before reopen" does not fit the sitting order. | No canary exists before Reopen (step 6 reopens, then registers, then mints). The evidence is still producible: checked `gate-auth.mjs`, a closed registry answers 503 to any well-formed token, and an unknown token after reopen answers 403. | Reword: "a well-formed random token gets 503 before reopen and 403 after; canary 1 serves after". |
| N8 | later | Step 5's secret set and step 9's delete each change the dashboard Worker outside the workflow. | A secret change in the Cloudflare dashboard makes a new Worker version (FROM MEMORY). That matters to "previous Worker version" rollback and to the checker's version read. | One line in 3.1 saying this is expected and what the checker should see. |

No drift findings. Canary 2 consumed by M4 is consistent across outcomes 6, 8, 9 and 12 (checked no-renew and tombstones in `dash-links.mjs`): the stop drill in C7b can use canary 1.

## 3. Answers to the bundle's named questions

- **Widened deploy set and VARS:** sound as written against `check-workflow.mjs`, with the gaps in N5 and N6.
- **All-or-nothing creation and closed seed:** the partial-mix refusal is right. Existence-only detection has the hole in N3, and the closed seed has no way to open (N1).
- **Does the Reopen step exist as a route:** no. It is not built, and C4 design v6 does not define one that matches the seeded row (N1).
- **Stage C live/fixture split:** the split is right and the limits are stated. One live row needs a different tap (N2).
- **Canary 2 consumed by M4:** consistent.
- **C7a-prep re-cut:** see section 4.

## 4. Is the size statement honest?

Yes. Section 3.5 says about 210 lines, says plainly "Past the 200-line gate", lists what one session must also hold, and proposes C7a-prep (about 125 lines, Ben-free) ahead of C7a go-live (about 85) as "not applied; a new card's launch is Ben's". The N1 to N3 fixes add a little to whichever card holds the workflow and the sitting, which strengthens the case for the re-cut. The Define decision waits on Ben's call on the re-cut regardless of this review.

## 5. What I checked and did not check

**Checked against code:**
- All seven branch heads and the c3b1 "r5 aligned" commit.
- `check-workflow.mjs` constraints on origin/main.
- All three schema files on build/c4e.
- `gate-auth.mjs` (closed gives 503 ahead of the link check) and `d1-registry.mjs` (a missing state row fails closed).
- `dash-enroll.mjs`: code compare, session binding, 30 minutes, and a refused challenge leaving the request waiting.
- `dash-passkeys.mjs`: the `no_passkey` refusal.
- `dash-client.mjs`: button labels, menu items, and no link button without an app.
- `dash-links.mjs`: `DAYS`, no renew, tombstones.
- Environment reads in `src/` on build/c4e.
- `freeze.mjs` tag rule and the `serve.mjs` manifest route on build/c6b.
- C4 design v6 section 3.1, the restore protocol and bindings.
- DESIGN-deploy-boundary.md 4.9 and GITHUB-SETTINGS.md lines 211 to 215.

**Not checked:** anything in the Brain (cards, decisions, Ben's answers); plan v5 text, including 2.6 step 5; all Cloudflare, wrangler and GitHub provider behaviour; the deploy key's permissions; beat-em and studio-os commits; C5 and C4d, which are not built.

## 6. Open fix-now findings

**2** (N1, N2).

Ready to Define: no