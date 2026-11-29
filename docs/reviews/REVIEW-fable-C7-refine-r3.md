<!-- Reviewer: Claude Fable 5.2 (model claude-fable-5-2), a fresh agent with only the r3 bundle and read-only access to
this repository; the refining agent is Claude Opus 5.5. Same-family review under Ben's one-action exception (rules.7.7),
chat 2026-11-29, as relayed by the coordinator: "Just use anthropic models for the review. Different level models with
separate context." Rule set aside: instruction.cross-model-review-security-architecture, "A same-family review never
counts as the other-family review." Bundle: REVIEW-fable-C7-refine-r3-bundle.md at refine/c7 @d0b31c5. Verbatim below.
Rounds: r1 4 fix-now, r2 2, r3 0 (aligned). The r3 refinement gaps R3-1..R3-4 and later items R3-5..R3-8 are carried
to the build on card C7a (field review_gaps_r3) and, for R3-4, a dated note on C4d; the design file is unchanged
after r3, so no wording is unreviewed. -->

# Review r3 (narrowed recheck): C7 refinement, design v1.4 (C7a, C7b)

Reviewed `docs/reviews/REVIEW-fable-C7-refine-r3-bundle.md` at refine/c7 @d0b31c5. Read-only: no edits, no network, no credentials, no Brain reads.

**Result: no fix-now finding is open.** N1 and N2 are resolved against the code. Four new refinement gaps and four "later" items remain, all small. The size re-cut is still Ben's call and is not judged here.

Class rule (same as r1 and r2): fix-now means the card cannot be Defined as written, because an outcome's evidence cannot be produced or the design contradicts what it rests on.

## 1. Status of each r2 finding

| r2 # | Status | Reason |
|---|---|---|
| N1 (fix-now) | Resolved | The seed is `closed = 0`, Reopen is gone from sitting 3, and the reason is written in outcome 3. Checked `gate-auth.mjs` `decide()`: with matching generation, `closed = 0` and no link row, the answer is `deny` (403), so "a random token gets 403" is producible and an empty registry opens nothing. Checked C4 design 3.1: the first restore flow's close (`maint_flow < F`) and fenced reopen (`closed = 1 AND maint_flow = F`) still work from an open seed. Nothing in the repository's design files requires a closed start. Not checked: plan 2.6 step 5's own text, which is not in this repository. |
| N2 (fix-now) | Resolved | Checked `dash-client.mjs` on build/c4e: Menu holds "Pause everything"; its confirm button calls `/api/challenge`; `createActionChallenge` returns `no_passkey` when no passkey exists; the `pause` action has no `ready` precondition. Labels "Add your passkey", "Get a code", "I saved it" and "Use Face ID" all match. The menu shows "Passkeys: 1". One evidence limit is R3-6. |
| N3 (gap) | Mostly resolved | Per-database markers plus idempotent statements do finish a run that died between create-all and schema. Two holes remain: R3-1 and R3-2. |
| N4 (gap) | Resolved | The dashboard gets `REGISTRY_GENERATION`, marked PENDING C4d. Checked: no dashboard code on build/c4e reads it yet, and C4 design 3.1 line 127 lists it. A consequence is R3-4. |
| N5 (gap) | Resolved, with a residual | Outcome 1 is reworded; T-k adds the post-run deny-list update and a hex scan with its limit stated. The residual is R3-5. |
| N6 (gap) | Resolved | The 4.9 sentence is quoted exactly as it stands on origin/main (line 239) and its replacement is named. The deploy-key D1 permission is in Pending with its source. I did not check the card or the key. |
| N7 (later) | Resolved | The evidence line now fits the sitting order and the code (403 for an unknown token). |
| N8 (later) | Resolved | 3.1 carries the line on secret changes making Worker versions. |

## 2. New findings

| # | Class | Finding | Reason | Suggested fix |
|---|---|---|---|---|
| R3-1 | refinement gap | The labels and stats markers are not the last thing their schema file writes, so a half-applied file reads as complete. | Checked the schema on build/c4e. In `labels.sql`, `INSERT INTO meta` is statement 2 of 9. In `stats.sql`, `counts` is created before `gaps`. If the file apply dies partway, the next run sees the marker and "applies nothing", then deploys against missing tables. That is the sticky state N3 set out to remove. Whether a remote file apply is all-or-nothing is not stated (FROM MEMORY at best). The registry is fine: its seed runs after its schema. | Make each marker the last write: move the `meta` insert to the end of `labels.sql` and use `gaps` (or the last table) as the stats marker. Or apply the idempotent schema on every run that finds any expected table missing. |
| R3-2 | refinement gap | A run that dies partway through the three `d1 create` calls still needs a hand delete. | The next run sees a partial mix and fails, every time. The line "finished by the next run, with no manual delete" holds only after all three exist. The recovery is Ben deleting a database, a destructive step in no sitting. | Let a partial mix proceed when every existing database lacks its marker (it holds no data): create the missing ones. Fail only when an existing database has its marker. Or state the recovery step. |
| R3-3 | refinement gap | The design does not say how the `d1` commands learn the account or find the databases. | Checked `deploy.yml` and `check-workflow.mjs` on origin/main. The key step's environment is exactly the token and two wrangler settings; the account id is read only by the config step. `d1 execute <name>` may need the database in the config it is given (FROM MEMORY, wrangler 4.160.1), but the ids are written into the configs only after the execute. `d1 create` may print the id as plain text, which `jq` cannot parse. All of this would surface on the first real run, in the public log. | Name the route: pass `--config deploy/out/gate.json` for the account; send `create` output to `/dev/null` and read ids from `d1 list --json`; write the ids into the configs before `execute` if the pinned wrangler needs them. Mark each FROM MEMORY and check at build. Also say what the marker read does on an error that is not "missing": fail the run, so a live database is not re-imported. |
| R3-4 | refinement gap | The first `REGISTRY_GENERATION` value is not fixed, and it must sit below the first restore target C4d hands out. | C4 design 3.1: target T is "the next counter value" from a `LABELS` counter. Step 2 passes when the dashboard's `REGISTRY_GENERATION` equals T. Reopen needs `generation <> T`. If the seed generation equals the first T, step 2 passes with no redeploy, the generation lock does not guard the restore (T-g), and reopen never matches. The seed takes whatever value Ben is sent; the design only says "digits only". | State the initial value in C7a (for example 0; the schema and `createGate` accept it). Add a dated note on C4d: T must be above the registry generation read at close (g0), not only above the counter. PENDING C4d; C7b's drill should assert T is above the seed. |
| R3-5 | later | The T-k hex scan misses UUID-shaped ids. | D1 database ids and the Access application id are hyphenated UUIDs (FROM MEMORY), not 32 hex in a row. The deny list covers them only once the agent has them. | Add a UUID pattern to the scan. |
| R3-6 | later | Ben's screenshot of the "no passkey" refusal cannot show the reason. | Checked: `/api/challenge` answers 400 with `no_passkey`, but the page prints the generic "That did not work. Try again." The agent cannot see the response, because it has no Access session. | Say in outcome 4 that the live row shows a refusal and the reason is fixture-proven. |
| R3-7 | later | One sentence in 3.1 now contradicts the marker rule. | "Schema runs only at creation" sits beside "applied whenever the marker is missing". | Reword to "only while a database's marker is missing". |
| R3-8 | later | Rollback still lists "the registry `closed` flag", but C7a has no route that sets it. | Close exists only inside C4d's restore flow, and reopening from it needs the full flow with a generation change. This was true in v1.3 as well. | Mark it "C7b, through the restore flow" or drop it from C7a's levers; Pause everything is the C7a stop. |

No drift findings. I found no conflict between the open seed and the restore protocol beyond R3-4. T-l's all-absent case gives an empty open registry and an empty labels database, which opens nothing and still needs Ben's code to enroll.

## 3. What I checked and did not check

**Checked against code (read-only git):**
- Branch heads: origin/main 06afbd9, build/c4e 6f014fa, build/c6b 2550bc1. The bundle names c4e as 4f6bdb0; my local `origin/build/c4e` ref shows 6f014fa. I did not chase the difference.
- The bundle's "design in full" is byte-identical to `docs/reviews/C7-refine-design.md` at d0b31c5.
- `schema/registry.sql`, `stats.sql`, `labels.sql`: statement order and defaults.
- `src/d1-registry.mjs`; `src/gate-auth.mjs` (`decide`, generation parsing).
- `src/dash-client.mjs`: menu, pause, enroll and sign flows, and the error text.
- `src/dash-passkeys.mjs` (`no_passkey`); `src/dashboard.mjs`: routes, status codes, the `ready` rule.
- `src/dash-links.mjs`: the pause action has no `ready`.
- Environment reads of `REGISTRY_GENERATION` in `src/`.
- C4 design 3.1: bindings and the restore protocol, lines 120-230.
- DESIGN-deploy-boundary.md 4.9; `scripts/check-workflow.mjs` `VARS`, `DEPLOY_SET` and key-step rules; `deploy/workflow/deploy.yml`'s key step; the wrangler pin (4.160.1).

**Not checked:** plan v5 text (including 2.6 step 5); anything in the Brain (cards, decisions, signed answers); all Cloudflare, wrangler and GitHub provider behaviour; the deploy key's permissions; build/c6a, c6, c3b1; beat-em and studio-os; C4d and C5 (not built).

## 4. Open fix-now findings

**0**

Ready to Define: yes