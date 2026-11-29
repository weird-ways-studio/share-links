# Deploy boundary design (card C2, epic ac2d3da0)

v3, 2026-11-26. Answers Codex r1 on Reco A (REVIEW-codex-recoA-r1.md, 8 fix-now), r2 and r3 (REVIEW-codex-recoA-r2.md,
-r3.md: 3 fix-now, r1 #5, #6, #8). v3 applies the section 9 resolutions Ben chose to send to r4 (signed answer
723e1809, option A). Branch `c2`. Changes plan v4
section 2.5 in the places named under "Plan changes" at the end; nothing else in the plan changes.

## 1. Problem and the claim we protect

Pushing `c2` with the agents' GitHub token was refused: the token has no permission to write
`.github/workflows/`. The plan's claim (O7) is: **only Ben controls what deploys to the share-link Workers**, because an
agent that can deploy can mint links or remove the gate. Ben works from his iPhone.

## 2. Outcomes

1. No agent credential can change what the deploy job executes while it holds the deploy key.
2. No commit reaches `main`, and no deployment runs, without Ben's own approval as `benculbert`.
3. Each of these is proven by a real refusal before the deploy key exists.
4. Ben's steps fit his phone and need no new credential and no wider agent access.

## 3. What the boundary is, plainly

There are two different things an agent might try, and they get different protection:

- **Steal or misuse the deploy key** (deploy anything, any time, forever, until the key is replaced). After this
  design, the deploy job runs no file an agent can write: only the two pinned actions, Wrangler and its dependencies
  as pinned by hash in the workflow, `bash` and `jq`. The workflow file is the one place agents cannot write (GitHub
  refused it, 2026-11-26), and Ben commits it himself. So taking the key needs a workflow change that Ben pastes and
  commits with his own hands. That part is enforced by GitHub, not by review. Its limit: it trusts the tools the
  job runs (Wrangler's bundler reading agent-written source, npm, the runner image); a vulnerability in them is not
  covered, and Wrangler's handling of hostile source is assumed, not tested (FROM MEMORY).
- **Ship bad Worker code** (for example a gate that lets everyone in). Worker code is the payload: an agent writes
  it, the job uploads it. Nothing automatic can tell good gate code from bad. The protection is **Ben approves every
  merged change and each deployment run**, with Codex as the second reader. This is plan T5's residual, unchanged,
  stated plainly: a subtly malicious change that Ben and Codex both miss will deploy.

The c-box tests, `/verify` and Codex reviews are evidence that helps Ben decide. They are not part of the boundary:
an agent can edit the tests, and a compromised agent could fake their results.

## 4. The design

### 4.1 Who writes the workflow (Reco A, kept)

Agents never get permission to write workflows. An agent proposes a workflow by committing the reviewed copy at
`deploy/workflow/deploy.yml` (a path the agents' token may write). Ben copies it, as is, into
`.github/workflows/deploy.yml` on the pull request branch with GitHub's web editor. The two files must stay
byte-identical; the deploy job itself refuses to run if they differ (4.3).

Option B (give the agents' token workflow permission) is Ben's call because it widens access. Recommendation: **no**.
With B, a stolen agent token could add a workflow that runs repository code next to the deploy key; with A it cannot.
B saves Ben one copy-and-paste per workflow change, which is rare (expected: C2 now, C7 going real, C4 the real
dashboard, and Wrangler upgrades).

### 4.2 Ben merges; two ruleset and environment ticks change

GitHub also refuses a merge made with a token that lacks workflow permission when the pull request changes a
workflow (FROM MEMORY; the same refusal class). So agents cannot merge the C2 pull request, and the plan's
"an agent merges so Ben can approve the run" cannot work. New procedure: **Ben merges; agents do not.** This is a
procedure, not an enforced control: GitHub offers no rule that lets only one named person merge (bypass lists take
roles, teams and apps, and both logins are organization owners), so an agent with write access can merge a pull
request **after** Ben approved it. What that can and cannot do: it can only land content Ben approved (the review
rule holds for every merge), it starts a run that still waits for Ben, and Ben approves a run only by matching its
commit with the merge he made (4.10). Two settings in the plan then protect nothing and block Ben, so they are left
off:

- **"Require approval of the most recent reviewable push"** (ruleset). It only stops the last pusher approving.
  Agents can never satisfy the required review: it must come from the code owner `benculbert`, a login no agent
  holds. An agent push after Ben's approval is already handled by "dismiss stale approvals", which stays on. The
  only person it would stop is Ben, after he commits the workflow (finding 1).
- **"Prevent self-review"** (environment). It only stops the person who started a run approving it. The only
  reviewer is `benculbert`; agents are not reviewers and cannot approve either way. With Ben merging, it would stop
  Ben approving his own deployment.

Both stay as they were only if someone other than Ben ever becomes an approver; that would be a plan change.

### 4.3 The deploy job runs no repository code (finding 3)

One job, environment `share-production`, eight steps (`deploy/workflow/deploy.yml`):

1. Pinned checkout of exactly `github.sha`, credentials not kept, **sparse**: only `package.json`,
   `package-lock.json`, `src/*.mjs`, and the two workflow copies (VERIFIED: `sparse-checkout` and
   `sparse-checkout-cone-mode` are inputs of actions/checkout at the pinned commit, read from its `action.yml`).
2. Refuse unless the ref is `main`, HEAD is `github.sha` and `github.sha` is still the tip of `main` (so an
   approval of a stale run stops here, before anything is installed); refuse any symbolic link and any file outside that set
   (so no `.npmrc`, `.env`, Wrangler config or script can reach the job); refuse if the running workflow differs by
   one byte from `deploy/workflow/deploy.yml`.
3. Refuse unless `package.json` and `package-lock.json` have the sha256 values written in the workflow. A Wrangler
   upgrade or any lockfile change therefore needs a workflow change Ben commits.
4. Pinned setup-node.
5. `npm ci --ignore-scripts` (now from a lockfile pinned by the workflow).
6. Write both inert Wrangler configs in the workflow itself with `jq`, from three environment variables whose shapes
   are checked first. The repo renderer, templates and `deploy/mode.json` are removed: config is no longer data an
   agent can change. Going real (C4, C7) is a workflow change, so which data each Worker is bound to (plan 2.1's
   "storage-enforced" controls) is also Ben-committed.
7. The tip check again, just before the key is used (best effort, 4.8).
8. The only step with the key: refuse if it is empty, then `wrangler deploy` each Worker tagged with the SHA.

What still runs with the key: the two pinned actions, Node, npm, `bash`, `jq` from the GitHub runner image, and
Wrangler with its locked dependencies (supply-chain residual, plan T5d, unchanged). Worker source is bundled and
uploaded, never executed on the runner (FROM MEMORY for Wrangler's bundler; esbuild plugins come only from config,
which the workflow writes).

Evidence: `test/workflow.test.mjs` runs steps 2, 3, 6 and 8 in `bash` exactly as written: the sparse patterns,
applied by git, materialize exactly the allowed set (an `.npmrc`, `.env`, nested module and other workflow are left
out); step 2 refuses another ref, another commit, an extra file, a link, a nested module, a differing or truncated
workflow and a missing one; step 3 refuses a changed lockfile or `package.json`; step 6 writes exactly the two inert
configs and refuses missing, malformed and equal values without printing them; step 8 refuses an empty key before
Wrangler runs. Wrangler 4.160.1 `deploy --dry-run` accepts both configs step 6 writes (`sandbox-run`, no network:
"Total Upload: 0.49 KiB", "No bindings found.").

### 4.4 Integrity of Ben's paste (finding 5)

What must be true before a workflow can be handed the key: GitHub's stored, executable workflow is byte-for-byte the
one the review covered, on the exact commit that will run.

1. **Design-time review.** The builder's Codex review of the reviewed copy is design evidence only: the builder
   assembles what Codex reads and commits the review file, so it cannot be the reference (Codex r3).
2. **After Ben commits, on the pull request head.** The builder fetches the head and checks the stored
   `.github/workflows/deploy.yml` equals the reviewed copy, runs `npm test` (requires the two copies identical), and
   comments the result on the pull request. This catches paste errors only.
3. **On the merge commit, by someone other than the builder, with its own review.** After Ben merges, an independent
   verifier -- a separate agent session, playbook.sprint step 4 -- runs `scripts/verify-merge.mjs` against the
   public repository with every credential helper switched off (anonymous fetch of the merge commit and the approved
   head). The script prints the full ids, the merge's parents, whether the merge tree is the approved head's tree,
   the stored workflow's blob id and sha256 at the merge commit and whether it equals the reviewed copy there, and
   writes the fetched workflow bytes to a file. **The verifier then runs its own Codex review of exactly that file**
   (with this design as context; the bundle header names the fetched blob id and the command that produced it) and
   records, on the card and as a pull request comment: the script's raw output, the Codex command, and Codex's
   verbatim answer. The reference is GitHub's stored bytes as fetched by the verifier, never a builder-committed
   file. Condition for the key (C2) or for asking Ben to approve the run (any later workflow change): the script
   prints PASS and the verifier's Codex review has no fix-now finding.
4. **At every run.** Step 2 compares the running workflow with the reviewed copy, in code Ben committed. This is
   protection against accidental divergence after the baseline above, not authentication.

Limit, stated: the verifier session and Codex together are the second reader; if both failed, the remaining control
is Ben's own reading of "Files changed", which GitHub renders from its own storage -- the same residual as for
Worker code (section 3). The daily checker (C3a) compares the workflow on `main` with the last verified blob id:
detection after the fact.

### 4.5 Required status checks (finding 4)

None are added. A pull-request check would be another workflow running candidate code, so its result is evidence,
not authorization. The checks that matter for the key are inside the deploy job (4.3), in Ben-committed bytes, and
they run before the key is released to step 8. `scripts/check-workflow.mjs` is regression evidence for the c-box and
is labelled so; its copy of the reviewed workflow (`EXPECTED`) is removed, since the reviewed copy is now a file.
It checks required lines, not the absence of extra ones (Codex r2, later): a pass is regression evidence only.
Changes to the workflow get a Codex review to alignment before Ben is asked (Release Checklist).

### 4.6 Principals and bypass (finding 2)

- VERIFIED (plan 2.5.1): the agents' token authenticates as `weird-ways`; the only code owner and only environment
  reviewer is `benculbert`. `main` (8c10054) already carries `.github/CODEOWNERS` = `* @benculbert` (`git show
  main:.github/CODEOWNERS`), so the C2 pull request's base names Ben as owner of every path. It was pushed before any
  rule existed: Ben confirms it in Visit 1 (one look). No deploy key exists until after the proofs (4.7).
- `weird-ways` is an **owner of the organization**. A fine-grained token can do only what its own permissions allow,
  whatever the owner's role, so owner status gives the token nothing extra unless the token has an
  administration-type permission. The token's full permission list is unknown (plan 2.5.1); the c-box wrapper
  (studio-os `scripts/gh`) says it cannot change settings or access, and that claim is tested, not assumed (4.7).
- What owner status does mean: anyone holding a `weird-ways` sign-in, or any other owner-level `weird-ways`
  credential, can rewrite the rules (add a bypass, add a reviewer, edit the secret). An empty bypass list and
  "administrators may not bypass" stop the rules being skipped, not being edited. So the boundary also rests on: the
  `weird-ways` sign-in is in the Ben-only vault; `ben`'s home on the c-box stores no GitHub credential (checked:
  `~/.config/gh/hosts.yml` is 3 bytes, no `~/.git-credentials`, no token variable; git's helper for github.com is the
  wrapper that reads the agents' token per call); every other agent-held GitHub credential (plan 2.5.6 names the
  front-desk agent token) gets the same proofs as the agents' token (4.7); and
  any GitHub App installed on the organization with administration permission (the front desk creates repositories,
  so it likely has it) can act only on Ben's Face ID approval of a named card entry. These are residuals, not
  removed. They are inventoried, not assumed: the front desk's nightly GitHub headcount (front-desk
  `src/headcountrun.ts`; an existing studio job whose reader is not an agent credential) lists the organization's
  owners, members, outside collaborators, installed Apps with their permissions, fine-grained tokens, deploy keys
  and rulesets, compares them with the list Ben last accepted by Face ID, and alarms on any difference. Visit 1 and
  the ruleset changes will show up there as differences for Ben to accept on a front-desk card; that acceptance is
  where Ben sees each App's permissions and every token, from a reader agents do not control.

### 4.7 Proofs before the deploy key exists (finding 6)

Order: Visit 1 settings; Visit 2 (the C2 merge and the live experiments below; no key exists, so nothing can
deploy); the agent's refusal proofs; the headcount shows PASS on the list Ben accepted after Visit 1; the verifier's
record (4.4 step 3); and only then sitting 2 adds the variables and the key. Outcome 3 is **not met** until this
report exists: the design plans the proofs; it does not claim them. Each proof is run with every agent-held GitHub
credential (plan 2.5.6; the credential map in studio-os `docs/1PASSWORD-ITEMS.md` lists them) and records whether
GitHub accepted the action and whether the gate held:

1. Push a workflow file on a branch: refused (already observed once, 2026-11-26; repeated on the public repo).
2. Push to `main`; create a tag; delete or force-push `main`: refused.
3. Merge an ordinary pull request (one that changes no workflow) that Ben has not approved: refused. A
   workflow-changing pull request is not used here, because the workflow refusal would hide whether the review rule
   works.
4. Approve a pull request the agent did **not** author, then merge it: the merge stays refused (the agent is not the
   code owner). The pull request is one Ben opens in Visit 2 (a one-line README edit, then closed): GitHub never lets
   an author approve their own pull request, and every agent pull request is authored by `weird-ways`, so only a pull
   request someone else opened can show whether CODEOWNERS is enforced. A Ben step, because only a principal other
   than the agents can author it.
5. Approve a waiting deployment through the API: refused, or the job keeps waiting.
6. Edit the ruleset, the environment, its variables, its secrets, the repository's Actions settings, collaborators,
   team access or the organization's settings: refused. Read what the token may read and record it.
7. Live run behaviour (Visit 2): with the C2 run left waiting, Ben merges a second, ordinary pull request, then
   approves the stale C2 run: it must stop at step 2's tip check. The agent re-runs a finished run: record whether
   GitHub refuses, and if it starts, that it waits for Ben again.
8. The inventory (4.6): the headcount's latest verdict is PASS against a list Ben accepted after Visit 1. That only
   says nothing changed since Ben looked, so in addition the report lists **every administrative path** -- each
   organization owner login, each installed App with an administration-type or write permission, each token the
   headcount shows, each agent-held GitHub credential -- and for each one the reason an agent cannot use it to change
   this boundary (rulesets, CODEOWNERS on `main`, the environment, its reviewers, variables or secret, Actions
   settings) without Ben, with the evidence. Known paths and their reasons today:
   - `benculbert`: Ben's personal login, in no studio vault.
   - `weird-ways` sign-in: Ben-only vault (Elevated); no agent can open it.
   - Agents' token (`weird-ways`): refused by proofs 1-6 on each of those operations (the result, not the wrapper's
     description, is the evidence).
   - Front desk main App (`administration: write`, `contents: write`, per front-desk `vault/src/github.ts`): it acts
     only through a fixed job list (front-desk `src/jobs.ts`); the only GitHub jobs are `gh.repo.create`,
     `gh.app.baseline` and `gh.reach.baseline`, every job is a Face ID tap, and none edits a ruleset, environment,
     variable or secret of an existing repository. Existing enforcement evidence, cited by test name: one signed
     grant admits exactly one call and a replayed or restarted grant is refused (`test/approval.workerd.test.ts`);
     the standalone vault entry refuses `gh.repo.create` even with a valid signed grant (`test/ghrepo.test.ts`, T4);
     a bad signed card makes zero GitHub calls (T3); the main App's key is locked to Ben's passkey and its hold
     lapses if he does not tap (`test/github.test.ts`). Residual: a compromise of the front desk itself (not an
     agent credential) could use that App.
   - Front desk headcount App: read-only by its manifest (`test/github.test.ts`, "the headcount App can only read").
   - Any path the report cannot give a reason for, or any App or token not in the list above: the key stays
     withheld and the path is filed for Ben.

If any proof fails, or the report is incomplete, the key is not added; the agent files the finding for Ben.

### 4.8 Merge order and the tip race (finding 7)

Ben merges by procedure (4.2) and only Ben can approve runs, so the order of releases is his. `concurrency` keeps two runs of
this workflow from deploying at once. The tip check refuses an old run's approval or re-run once `main` has moved;
it is **best effort**: `main` can still move in the seconds between the check and the upload, and then the older
approved commit is live until the newer run (which waits for Ben) deploys. Every deployed version is a commit Ben
approved; the race affects freshness, never authority. The daily checker compares each live Worker's version tag
with the tip of `main` and reports a difference.

### 4.9 Partial deployment and recovery (finding 7)

The job deploys the gate, then the dashboard. If the dashboard upload fails, production is "new gate, old
dashboard". Recovery: Ben re-runs the failed run and approves it (both Workers redeploy the same commit; the tip
check refuses if `main` has moved, and then the newer run is the fix), or rolls the gate back in Cloudflare (plan
2.6). The job changes no stored data (no migrations, no D1 or KV writes). To keep any mixed pair safe, a change to the
gate-dashboard contract (registry schema, generation) must ship in compatible steps, one deploy each: a rule for C4
and C7 refinement, noted on those cards.

### 4.10 Binding Ben's approval to the merged commit (finding 8)

- **Every deployment waits for the verifier's record.** After Ben merges any pull request, workflow change or not,
  the independent verifier runs `scripts/verify-merge.mjs` on the merge (4.4 step 3; for an ordinary change the
  workflow part simply confirms nothing changed) and comments on the pull request: the approved head's full id,
  the full merge id, the run link (`--runs`, read from GitHub's public API), and PASS or FAIL for "merge tree is the
  approved head's tree" and "stored workflow equals the reviewed copy". Ben approves a run only after that comment
  says PASS, and only the run it links. When the trees differ (for example `main` moved between Update branch and
  Merge), the difference is reviewed by Codex and shown to Ben before he approves; it is never waved through.
- **Match the commit, from GitHub's own pages.** The pull request page says "benculbert merged commit `<short id>`
  into main"; the run Ben approves shows the same short id. Short ids are for Ben's eyes; the verifier's record keeps
  the full ids.
- **Order of taps, everywhere:** Update branch (if GitHub says the branch is out of date), read the final Files
  changed, Approve, Merge. Updating after approving could dismiss the approval (Codex r3, later).
- The ruleset admits commits to `main` only through a pull request `benculbert` approved, so every deployable
  commit is made of changes Ben approved; the run approval decides when. Dismiss stale approvals, merge-commit-only,
  no bypass, no force push and no deletion stay on.

## 5. Ben's steps (all in Safari on iPhone at github.com, signed in as benculbert, your personal GitHub sign-in)

Full taps: `docs/GITHUB-SETTINGS.md` (FROM MEMORY until C3a's reviewed sheet).

- **Visit 1 (about 15 minutes, once).** Look at `.github/CODEOWNERS` on `main`; make the repository public (G1);
  the `main` ruleset (last-push approval left off); the tag ruleset; Actions settings; the `share-production`
  environment (Prevent self-review left off).
- **Front desk card (about 2 minutes, phone, Face ID; the existing headcount flow).** Accept the GitHub changes
  Visit 1 made (new rulesets, the now-public repository) after reading each line.
- **Visit 2 (about 25 minutes, once).** Copy the reviewed workflow into place; wait for the agent's comment (about
  2 minutes); approve; merge C2 and leave its run waiting; approve and merge a second small pull request; approve the
  stale C2 run (it must stop at "no longer the tip of main"); approve the newer run (it stops at the missing
  variables); open a one-line README pull request for the agent's approval test.
- **Each later workflow change (about 12 minutes).** Copy, wait for the builder's comment, approve, merge, wait for
  the verifier's comment (about 5 minutes: it includes its own Codex review), approve the linked run.
- **Sitting 2's GitHub stop (about 5 minutes).** After the agent's proof report: three variables, then the key
  (pasted only into GitHub, never into chat), then re-run and approve the deploy run: the inert deployment.
- **Every deployment after that (about 3 minutes of taps, plus about 2 to 5 minutes waiting).** Update branch if
  asked, approve, merge, wait for the verifier's PASS comment, approve the run it links (same short id as the merge).

No new credential; no agent access widened.

## 6. Answers to Codex r1, one line each

1. Last-pusher conflict: last-push approval is left off, with the reason (4.2); Ben merges.
2. Identity and CODEOWNERS: `weird-ways` is distinct (verified); CODEOWNERS is on base `main`; owner-role meaning
   and residuals stated (4.6).
3. Same-job code: the job no longer runs repository code; the payload residual is stated as "Ben approves" (3, 4.3).
4. Status checks: the trusted checks are in the deploy job itself; c-box checks are labelled evidence (4.5).
5. Paste integrity: builder check on the head, independent verifier on the merge commit, runtime self-comparison,
   limits stated (4.4).
6. Proofs: GitHub refusals proven before the key exists; list and order (4.7).
7. Race and partial deploy: tip check labelled best effort; Ben-only merges; recovery and compatible-step rule (4.8,
   4.9).
8. Approval binding: Ben approves the run whose commit matches GitHub's merged-commit id; merge tree equals the
   reviewed tree; every `main` commit is Ben-approved (4.10).

## 6b. Answers to Codex r2

- r1 #5 (open in r2): independent comparison of the stored workflow on the merge commit by a verifier other than the
  builder, anonymous read, before the key or the run approval; runtime self-comparison described as accident
  protection only; limit stated (4.4).
- r1 #6 (open in r2): outcome 3 stated as unmet until the report exists; non-workflow pull request for the merge
  test; approval test on a pull request the agent did not author; inventory through the front desk's headcount with
  App permissions and tokens; stale-approval and re-run experiments moved before the key, made observable without
  variables by the early tip check in step 2 (4.7).
- r1 #8 (open in r2): "only Ben merges" restated as a procedure with what an agent merge can and cannot do (4.2);
  run chosen by matching GitHub's merged-commit id, not order; Update branch before merge so the merge tree is the
  reviewed tree, verified after merge (4.10).
- r2 "later" (checker permits extra shell lines): accepted as later; the checker is regression evidence only (4.5).
- r2 push branch: re-run the scan and compare the rewritten tip tree with the final `c2` tree before the push (8).

## 7. Plan changes (for the plan's next version)

- 2.5.2: drop "last-push approval required" (4.2). 2.5.3: drop "self-review prevented" (4.2).
- 2.5.4: the job runs no repository code (sparse checkout, file-set and self-comparison checks, hash-pinned package
  files, configs written by the workflow); the repo renderer, templates and mode file are gone.
- New: agents never write `.github/workflows/` and do not merge (procedure); Ben commits workflow changes, merges,
  and approves only the run matching his merge.
- C2 card Outcomes 3 and 4: inert mode and "no ids committed" hold, delivered by the workflow instead of the repo
  renderer. Going real (C4, C7) is a workflow change.

## 8. Pushing `c2`

The branch's history contains commits that added `.github/workflows/deploy.yml`, so GitHub will keep refusing it.
The pushed branch must be a copy of `c2` rewritten so no commit touches `.github/workflows/` (same trees otherwise),
then, on the final tip, history-scanned again and its tip tree compared with `c2`'s (`git rev-parse <ref>^{tree}`
equal) before the push. Commands and their dry-run proof: BUILD-NOTES-C2.md, "Push branch".

## 9. The r3 stop and what changed for r4

Codex r3 left 3 fix-now open (r1 #5, #6, #8), the same count as r2, so the rounds stopped and went to Ben. Ben chose
option A (signed answer 723e1809): apply the proposed resolutions and run one narrowed Codex round, r4, the last on
this submission. Applied in v3:

1. r1 #5: the reference is GitHub's stored bytes fetched by the verifier, who runs its own Codex review of them;
   the builder's review file is design evidence only (4.4; `scripts/verify-merge.mjs`, tests in
   `test/verify-merge.test.mjs`).
2. r1 #6: every administrative path with its reason and evidence, the front desk's enforcement cited by test name,
   unknown paths keep the key withheld (4.7 item 8).
3. r1 #8: every deployment waits for the verifier's PASS record with full ids, run link and tree comparison (4.10).
4. r3 later: one tap order everywhere (4.10, settings sheet).

Option B (workflow permission for the agents' token) was not chosen; the token stays without it.

## 10. After r4 (the last round on this submission)

Codex r4 (REVIEW-codex-recoA-r4.md): r1 #6, r1 #8 and the step-order item resolved at the design level; **one
fix-now open, r1 #5**: the verifier runs `scripts/verify-merge.mjs` from the repository, a path the builder can
edit, so a compromised builder could make it print PASS and hand Codex safe bytes while GitHub runs others. Two
later items: run discovery can be empty or fail without changing PASS; a reviewed merge-tree difference has no
completion route (it fails closed today). The four-round limit is reached, so this goes to Ben; the key stays absent.

Builder's proposal for r1 #5 (UNREVIEWED): the verifier does not run any repository script. It runs the fetch and
comparison as plain git commands written in its own instructions (CLAUDE.md would carry them, but the verifier
types them from the design, not from a file the builder changed in the same pull request): `git init --bare`;
`git -c credential.helper= -c credential.https://github.com.helper= fetch --no-tags --depth 2 <url> <merge>
<head>`; `git rev-parse <merge>^@`, `<merge>^{tree}`, `<head>^{tree}`, `<merge>:.github/workflows/deploy.yml`,
`<merge>:deploy/workflow/deploy.yml`; `git cat-file blob <id> > deploy.yml`; `sha256sum deploy.yml`. Those commands
and their raw output are the record; the fetched file goes to the verifier's own Codex review.
`scripts/verify-merge.mjs` stays a convenience for honest runs and its tests, not the trusted path.

## 10b. Fresh review s10-r1 and the fix (2026-11-27)

Ben chose a fresh short review of section 10 only (signed answer c7301b1e on item f51bc811, option A; confirmed in
chat 2026-11-27 "Resume shared links."). Codex s10-r1 (REVIEW-codex-recoA-s10-r1.md): **fix-now 1** -- removing the
script is sound, but "types them from the design" leaves the procedure's source unauthenticated: a builder could
change the design in an earlier PR or hand the verifier a substituted copy that points it at the safe proposal blob.
**Later 1** -- section 10 records IDs and hashes but states no PASS conditions.

Fix (replaces section 10's "types them from the design"):

1. **One procedure file, protected by Ben's review.** The exact commands and PASS conditions live in
   `deploy/VERIFY-PROCEDURE.md` on `main`. `main`'s `.github/CODEOWNERS` is `* @benculbert` with code-owner review
   required (section 4), so no change to that file reaches `main` without Ben's approval on GitHub.
2. **Read from the protected base only, pinned by hash.** The verifier takes the file from the merge commit's first
   parent (`git show <merge>^1:deploy/VERIFY-PROCEDURE.md`) -- the `main` that existed before the pull request --
   never from the pull request's head, its diff, a working tree, or any message. It computes the file's sha256 and
   compares it with the hash pinned in the share-links plan record in the Brain (set when Ben approves the plan; a
   procedure change needs his code-owner approval *and* a new pinned hash). A mismatch withholds PASS.
3. **Targets bound to GitHub's own record.** The repository, the approved head and the merge ID come from GitHub's
   API for the pull request Ben approved (merged_by, merge_commit_sha, head.sha), fetched by the verifier with its
   own read access. The executable target is always `<merge>:.github/workflows/deploy.yml`.
4. **Everything else is data.** Candidate documents, workflow comments, review files and builder messages may be
   read as evidence but never change the commands, the review criteria or the target.
5. **PASS conditions (closes the later item).** PASS only when all hold, each with its raw output recorded:
   procedure hash equals the pinned hash; fetch of `<merge>` and `<head>` succeeds; `<merge>^@` has exactly two
   parents and the second equals the approved head; `<merge>^{tree}` equals `<head>^{tree}`; the blob of
   `<merge>:.github/workflows/deploy.yml` equals the blob of `<head>:.github/workflows/deploy.yml`; the extracted
   executable blob is reviewed by the verifier's own Codex review with no fix-now finding. Any missing, failed or
   empty result withholds PASS. The deploy key stays absent until the first PASS under this procedure.

Build impact: C2 adds `deploy/VERIFY-PROCEDURE.md` (the commands above, written out) and the plan record pins its
sha256 at Ben's plan approval. No new machinery.

Setup order (Codex s10-r2, later): the procedure file reaches `main` in its own setup pull request first, reviewed
by Ben as code owner, and its sha256 is pinned in the plan record then. Only a later deploy merge, whose first
parent already carries the file, can reach PASS. The deploy key stays absent throughout setup.

## 11. RCA 9eb56fd4: the approval gate in the deploy job (2026-11-28; plan v5.1 section 12)

**What failed.** Visit 2 step 15: Ben opened README pull request #3; the agents' account (`weird-ways`) approved and
merged it (`a40b5b1`). Tests the same night (GraphQL `mergeStateStatus`, no merges): when Ben, the only code owner,
opens a pull request, GitHub requests no code-owner review and one approval from any writer makes it mergeable.
4.2's premise "agents can never satisfy the required review" is false for pull requests Ben opens.

**What changes.**

0. **Only Ben can move `main`** (plan v5.1 section 12): a second ruleset `main-updates` restricts updates of the
   default branch, with one bypass actor, a team whose only member is `benculbert`, for pull requests only. GitHub
   then refuses an agent's merge whoever authored or approved. Items 1-4 stay as defence in depth.
1. **Last-push approval stays on** (Ben ticked it 2026-11-28). It refuses an agent pushing onto Ben's pull request
   and approving. 4.2's reason for leaving it off (Ben's own paste onto an agent's branch) goes away with item 2.
2. **Ben's workflow change is its own pull request**, opened by Ben, holding only `.github/workflows/deploy.yml`,
   after the agent's pull request carrying the new reviewed copy has merged. The agent checks it is byte-identical to
   `main`'s reviewed copy and the only change, comments, and approves it (Ben cannot approve his own); Ben merges.
   The agent's approval is safe here because of item 3: the only content it can let through is the copy Ben already
   approved. Ben never taps **Update branch** (it would make him the last pusher); the agent updates its branches.
3. **The deploy job refuses what Ben did not merge and approve** (step 6, before the configs, the only run step that may use the workflow token, read only; the pinned checkout gets the read-only default token and does not persist it (Ben, 2026-11-29),
   job permission `pull-requests: read`). It walks `main`'s first-parent history from the commit being deployed back
   to an anchor written in the step, and refuses unless every commit is the merge of exactly one pull request whose
   head is the merge's second parent, merged by `benculbert`, and either (a) `benculbert`'s latest decisive review approves exactly that head,
   or (b) the pull request was opened and merged by `benculbert` and changes only `.github/workflows/deploy.yml` to
   the blob of the reviewed copy at that merge. Any
   API error, unexpected shape or history longer than one compare page refuses. A refused commit stays in history, so
   every later deployment refuses too until a workflow change (Ben's) moves the anchor past it: recovery costs one
   workflow change, never silence.
4. **The verifier** (deploy/VERIFY-PROCEDURE.md A7, PASS condition 8) checks (a) or (b) for each merge independently.

**What it leaves.** GitHub still accepts an agent's approval on Ben's pull requests whose last push is Ben's, and
(without `main-updates`) cannot stop an agent merging; both end at the gate, which refuses any history holding a
merge not made by `benculbert`, so an agent merge never deploys (recovery: a workflow change moving the anchor). The
gate relies on GitHub's API reporting
reviews, merger and authorship truthfully (the same trust the ruleset already rests on).
