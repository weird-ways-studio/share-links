# Deploy boundary design (card C2, epic ac2d3da0)

v2, 2026-11-26. Answers Codex r1 on Reco A (REVIEW-codex-recoA-r1.md, 8 fix-now) and r2 (REVIEW-codex-recoA-r2.md,
3 fix-now: r1 #5, #6, #8). Branch `c2`. Changes plan v4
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

1. **Bind the review to bytes.** The Codex review file names the reviewed copy's git blob id and carries its full
   text. (Codex cannot compute ids here; the id is the builder's statement, checkable by anyone from the text.)
2. **After Ben commits, on the pull request head.** The builder fetches the head and checks the stored
   `.github/workflows/deploy.yml` has that blob id, runs `npm test` (requires the two copies identical), and comments
   the result on the pull request; Ben waits for it before approving. This catches paste errors.
3. **On the merge commit, by someone other than the builder.** After Ben merges and before the key is added (C2) or
   before Ben approves the run (any later workflow change), an independent verifier -- a separate agent session,
   playbook.sprint step 4 -- reads the public repository with no credentials (anonymous `git fetch`), computes the
   blob id of `.github/workflows/deploy.yml` at the merge commit and its sha256, compares them with the reviewed
   text in the committed review file, and records the raw output on the card and as a pull request comment. Not
   equal, or not recorded: no key, no run approval.
4. **At every run.** Step 2 compares the running workflow with the reviewed copy, in code Ben committed. This is
   protection against accidental divergence after the baseline above, not authentication: a workflow that is not the
   reviewed one could leave the comparison out.

Limit, stated: the builder assembles what Codex reads, so "Codex reviewed these bytes" rests on the builder's
honesty and on anyone being able to recheck the text in the review file against the blob. If the builder and the
verifier were both compromised, the remaining control is Ben's own reading of "Files changed", which GitHub renders
from its own storage -- the same residual as for Worker code (section 3). The daily checker (C3a) compares the
workflow on `main` with the last verified blob id: detection after the fact.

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
8. The inventory (4.6): the headcount's latest verdict is PASS against a list Ben accepted after Visit 1, and the
   proof report quotes each installed App's permissions and each agent-readable GitHub credential.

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

- **Match the commit, from GitHub's own pages.** After Ben merges, the pull request page says "benculbert merged
  commit `<short id>` into main". He approves only the run whose commit shows that same short id (the run page
  shows it beside the commit message). Both values are rendered by GitHub, not supplied by an agent, so an extra run
  started in between (by an agent merging something else Ben approved) cannot be mistaken for his. The agent's
  message also gives the direct link to that run.
- **The merged tree is the reviewed tree.** Before merging, if the pull request says the branch is out of date with
  `main`, Ben taps **Update branch** first (GitHub merges the newer `main`, itself only Ben-approved changes, into
  the branch), then merges. Then the merge commit's tree is the head's tree. If GitHub reports a conflict, he stops
  and tells the agent. The independent verifier's post-merge record (4.4 step 3, and for ordinary changes the same
  anonymous read) states whether the merge commit's tree equals the approved head's tree; when it does not, the
  difference is reviewed before the run is approved.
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
- **Visit 2 (about 20 minutes, once).** Copy the reviewed workflow into place; wait for the agent's comment (about
  2 minutes); approve; merge C2 and leave its run waiting; approve and merge a second small pull request; approve the
  stale C2 run (it must stop at "no longer the tip of main"); approve the newer run (it stops at the missing
  variables); open a one-line README pull request for the agent's approval test.
- **Each later workflow change (about 10 minutes).** Copy, wait for the comment, approve, merge, wait for the
  verifier's comment, approve the run.
- **Sitting 2's GitHub stop (about 5 minutes).** After the agent's proof report: three variables, then the key
  (pasted only into GitHub, never into chat), then re-run and approve the deploy run: the inert deployment.
- **Every deployment after that (about 3 minutes).** Approve the pull request (Update branch first if GitHub says it
  is out of date), merge it, approve the run whose commit matches the merge.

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

## 9. Open at the r3 stop (proposed resolutions, UNREVIEWED)

Codex r3 (REVIEW-codex-recoA-r3.md) left 3 fix-now open, the same count as r2, so the review rounds stopped (no
progress) and the findings go to Ben. The key stays absent in every case. What the builder proposes, not yet
reviewed by Codex:

1. **r1 #5, the reference is builder-controlled.** Codex is right: a compromised builder can commit a review file
   that matches a malicious workflow. Proposed: drop the committed review file as the reference. After the merge, the
   independent verifier fetches the stored workflow anonymously at the exact merge commit and runs its **own** Codex
   review of those fetched bytes (with this design as context), recording the command, the fetched blob id and the
   verbatim answer. No fix-now in that review is the condition for the key (C2) or the run approval (later changes).
   The builder's earlier review stays design-time evidence only. Residual: the verifier session and Codex together.
2. **r1 #6, privileged paths not shown closed.** Proposed: the proof report lists every administrative path the
   headcount shows (each App with administration-type permission, each owner login, each token) with the reason an
   agent cannot use it to change this boundary without Ben, citing evidence. For the front desk: its GitHub jobs are
   only `gh.repo.create`, `gh.app.baseline` and `gh.reach.baseline` (front-desk `src/jobs.ts`), each run only after
   Ben's Face ID approval of a card; the report cites the front desk's existing tests that refuse an unapproved job,
   and states that none of the three edits rulesets, environments, secrets or variables. Any path without such a
   reason keeps the key withheld.
3. **r1 #8, ordinary deployments skip the tree check.** Proposed: every deployment, not only workflow changes,
   waits for the verifier's comment giving the approved head's full SHA, the full merge SHA, the run link and
   whether the merge tree equals the head tree; any difference is reviewed before Ben approves the run. Cost: Ben
   waits about 2 to 5 minutes between merging and approving each run.
4. **r3 later, step order.** The sheet will read in one order everywhere: Update branch (if asked), read the final
   Files changed, Approve, Merge.

Ben's choice at this stop: accept these proposed resolutions for one more narrowed Codex round (recommended), or
accept the remaining residuals as stated in sections 3 and 4.4 and proceed with the key still gated on the proofs.
