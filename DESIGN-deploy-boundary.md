# Deploy boundary design (card C2, epic ac2d3da0)

v1, 2026-11-26. Answers Codex r1 on Reco A (REVIEW-codex-recoA-r1.md, 8 fix-now). Branch `c2`. Changes plan v4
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
  commits with his own hands. **This is a real guarantee, enforced by GitHub, not by review.**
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
"an agent merges so Ben can approve the run" cannot work. New rule: **Ben merges every pull request; agents never
merge.** Two settings in the plan then protect nothing and block Ben, so they are left off:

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
2. Refuse unless the ref is `main` and HEAD is `github.sha`; refuse any symbolic link and any file outside that set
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
7. Tip-of-main check (best effort, 4.6).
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

- The agent records the reviewed copy's git blob id in the Codex review and in the pull request description before
  asking Ben.
- After Ben commits, the agent fetches the pull request head and compares GitHub's stored bytes of
  `.github/workflows/deploy.yml` with that blob id, runs `npm test` (which also requires the two copies to be
  identical), and comments the result on the pull request. Ben waits for that comment before approving.
- Independently of any agent: step 2 compares the running workflow with the reviewed copy at run time, on GitHub's
  runner, using code Ben committed. A paste error, or a later agent edit of the reviewed copy, fails closed.
- Limit, stated: against a compromised agent, no agent-side check is independent (it chooses what the reviewed copy
  says, and it reports the comparison). The independent control is Ben reading the pull request's "Files changed",
  which GitHub renders from its own storage, plus Codex reading the same blob. The daily checker (C3a) compares the
  workflow on `main` with the reviewed blob id recorded in the review file: detection after the fact, not prevention.

### 4.5 Required status checks (finding 4)

None are added. A pull-request check would be another workflow running candidate code, so its result is evidence,
not authorization. The checks that matter for the key are inside the deploy job (4.3), in Ben-committed bytes, and
they run before the key is released to step 8. `scripts/check-workflow.mjs` is regression evidence for the c-box and
is labelled so; its copy of the reviewed workflow (`EXPECTED`) is removed, since the reviewed copy is now a file.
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
  so it likely has it) can act only on Ben's Face ID approval of a named card entry. These are listed as residuals
  for the proofs to inventory, not removed.

### 4.7 Proofs before the deploy key exists (finding 6)

Order: Visit 1 settings, then the C2 merge (the run stops at "CF_ACCOUNT_ID is not set": nothing can deploy, no key
exists), then the agent runs the GitHub refusal proofs with the agents' token, then (and only then) sitting 2 adds
the variables and the key. Each proof is run with every agent-held GitHub credential (plan 2.5.6) and records whether GitHub accepted the
action and whether the gate held:

1. Push a workflow file on a branch: refused (already observed once, 2026-11-26; repeated on the public repo).
2. Push to `main`; create a tag; delete or force-push `main`: refused.
3. Approve the pull request as `weird-ways`, then merge: the merge stays refused (code-owner review).
4. Merge a pull request that changes the workflow after Ben approved it: record (expected refused).
5. Approve a waiting deployment through the API: refused, or the job keeps waiting.
6. Edit the ruleset, the environment, its variables, its secrets, the repository's Actions settings, collaborators
   or team access: refused. Read what the token may read and record it (rulesets, environment protection,
   collaborators, installations).
7. Re-run the acceptance run: record whether it waits for Ben again (expected yes). Ben's later approval of a stale
   run (one tap, during C3a's own merge) must stop at the tip check.

If any proof fails, the key is not added; the agent files the finding for Ben.

### 4.8 Merge order and the tip race (finding 7)

Only Ben merges (4.2) and only Ben approves runs, so the order of releases is his. `concurrency` keeps two runs of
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

Ben merges, so the run he approves is the one he started a moment earlier: Actions lists it first, started by him,
titled with the merge commit's message ("Merge pull request #N ..."). The ruleset admits commits to `main` only
through a pull request that `benculbert` approved, so whatever commit a run deploys is made only of changes Ben
approved; the deployment approval decides when, not what. The agent's message names the merge commit, its two parents
(the old `main` and the pull request head Ben approved) and whether its tree equals the head's tree: orientation,
not evidence of review. Dismiss stale approvals, merge-commit-only, no bypass, no force push and no deletion stay on.

## 5. Ben's steps (all in Safari on iPhone at github.com, signed in as benculbert, your personal GitHub sign-in)

Full taps: `docs/GITHUB-SETTINGS.md` (FROM MEMORY until C3a's reviewed sheet).

- **Visit 1 (about 15 minutes, once).** Look at `.github/CODEOWNERS` on `main`; make the repository public (G1);
  the `main` ruleset (last-push approval left off); the tag ruleset; Actions settings; the `share-production`
  environment (Prevent self-review left off); read out the installed GitHub Apps.
- **Visit 2 (about 10 minutes, once for C2; again for each workflow change).** Copy the reviewed workflow into
  `.github/workflows/deploy.yml` on the pull request branch; wait for the agent's "byte-identical" comment
  (about 2 minutes); approve; merge; approve the run (it stops at the missing variables, as intended).
- **Sitting 2's GitHub stop (about 5 minutes).** After the agent's proof report: three variables, then the key
  (pasted only into GitHub, never into chat), then re-run and approve the deploy run: the inert deployment.
- **Every deployment after that (about 3 minutes).** Approve the pull request, merge it, approve the run.

No new credential; no agent access widened.

## 6. Answers to Codex r1, one line each

1. Last-pusher conflict: last-push approval is left off, with the reason (4.2); Ben merges.
2. Identity and CODEOWNERS: `weird-ways` is distinct (verified); CODEOWNERS is on base `main`; owner-role meaning
   and residuals stated (4.6).
3. Same-job code: the job no longer runs repository code; the payload residual is stated as "Ben approves" (3, 4.3).
4. Status checks: the trusted checks are in the deploy job itself; c-box checks are labelled evidence (4.5).
5. Paste integrity: runtime self-comparison in Ben-committed code, agent byte check, limits stated (4.4).
6. Proofs: GitHub refusals proven before the key exists; list and order (4.7).
7. Race and partial deploy: tip check labelled best effort; Ben-only merges; recovery and compatible-step rule (4.8,
   4.9).
8. Approval binding: Ben merges and approves the run he started; ruleset makes every `main` commit Ben-approved
   (4.10).

## 7. Plan changes (for the plan's next version)

- 2.5.2: drop "last-push approval required" (4.2). 2.5.3: drop "self-review prevented" (4.2).
- 2.5.4: the job runs no repository code (sparse checkout, file-set and self-comparison checks, hash-pinned package
  files, configs written by the workflow); the repo renderer, templates and mode file are gone.
- New: agents never write `.github/workflows/` and never merge; Ben commits workflow changes and merges.
- C2 card Outcomes 3 and 4: inert mode and "no ids committed" hold, delivered by the workflow instead of the repo
  renderer. Going real (C4, C7) is a workflow change.

## 8. Pushing `c2`

The branch's history contains commits that added `.github/workflows/deploy.yml`, so GitHub will keep refusing it.
The pushed branch must be a copy of `c2` rewritten so no commit touches `.github/workflows/` (same trees otherwise),
then history-scanned again before the push. Commands and their dry-run proof: BUILD-NOTES-C2.md, "Push branch".
