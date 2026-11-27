# GitHub settings and steps for share-links (Ben, as benculbert)

Card C2 (Brain task ed1f8b0e), epic ac2d3da0, plan v4 sections 2.5 and 2.9, as changed by DESIGN-deploy-boundary.md.
These settings are the deploy boundary: your personal GitHub login, **benculbert**, is the only one that can approve
code into `main`, write the deploy workflow, and approve a deployment; you also do the merging (by procedure: GitHub
cannot stop an agent merging a pull request you already approved, but every deployment still needs your approval of
the run matching your merge). No agent holds that login. Every step
is **FROM MEMORY** (none of these screens has been checked on this repository yet); C3a turns this into the reviewed
step sheet and the agent proves each setting refuses an agent before any deploy key exists.

Where: github.com in Safari on your iPhone, signed in with your personal GitHub sign-in (benculbert -- not a studio
vault item). If a repository page shows no **Settings** tab, scroll to the bottom and tap **Desktop version**.
Repository: `weird-ways-studio/share-links` (private until step 3).

## Before you start (agent)

The agent sends you, in one message: the history scan result (PASS) for the exact commits it pushed, and those
commit ids. Nothing below starts before that message.

## Visit 1 -- protect the repository (one sitting, about 15 minutes)

You are putting the locks on before any deploy workflow exists on `main`.

1. **Check the code-owner file.** Open `https://github.com/weird-ways-studio/share-links/blob/main/.github/CODEOWNERS`.
   It must read exactly `* @benculbert`. Why: it names you as the reviewer of every file; an agent wrote it before
   any lock existed, so you confirm it. If it says anything else, stop and tell the agent.
2. **Make it public (call G1).** Settings -> General -> scroll to **Danger Zone** -> **Change visibility** ->
   **Public** -> confirm. Why: rulesets and environment reviewers are free only on public repositories.
3. **Protect `main`.** Settings -> Rules -> Rulesets -> **New ruleset** -> **New branch ruleset**.
   - Name `main`; Enforcement status **Active**; Bypass list **empty** (do not add yourself or any role).
   - Target branches: **Add target** -> **Include default branch**.
   - Tick **Restrict deletions** and **Block force pushes**.
   - Tick **Require a pull request before merging**, then: Required approvals **1**; tick **Dismiss stale pull
     request approvals when new commits are pushed**; tick **Require review from Code Owners**; leave **Require
     approval of the most recent reviewable push** unticked (you will commit the workflow yourself and then approve;
     this box would stop you, and it adds nothing against agents, who can never give the code-owner review);
     Allowed merge methods: **Merge** only (untick Squash and Rebase).
   - **Create**.
4. **No tags.** Rulesets -> **New ruleset** -> **New tag ruleset**. Name `no-tags`; **Active**; bypass list empty;
   Target tags: **Add target** -> **Include all tags**; tick **Restrict creations**, **Restrict updates**,
   **Restrict deletions**. **Create**. Why: a tag could carry old history or be mistaken for `main`.
5. **Actions.** Settings -> Actions -> General.
   - Actions permissions: **Allow weird-ways-studio, and select non-weird-ways-studio, actions and reusable
     workflows**; untick **Allow actions created by GitHub** and **Allow actions by Marketplace verified creators**;
     in the allowed list paste exactly:
     `actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683, actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020`
   - If shown, tick **Require actions to be pinned to a full-length commit SHA**.
   - Fork pull request workflows: **Require approval for all external contributors**.
   - Workflow permissions: **Read repository contents and packages permissions**; untick **Allow GitHub Actions to
     create and approve pull requests**. **Save** each section.
   - Residual: this option also allows actions and reusable workflows from other weird-ways-studio repositories
     (FROM MEMORY: GitHub offers nothing narrower that still admits the two). The workflow uses none, and only you
     can commit a workflow. If the page offers a narrower choice that still allows exactly these two, take it.
6. **The production environment.** Settings -> Environments -> **New environment** -> name `share-production`.
   - **Required reviewers**: tick, add **benculbert** only. Leave **Prevent self-review** unticked (you merge, so you
     start each run; this box would stop you approving it; agents are not reviewers either way).
   - Untick **Allow administrators to bypass configured protection rules**.
   - Deployment branches and tags: **Selected branches and tags** -> **Add deployment branch or tag rule** -> Ref
     type **Branch**, name pattern `main`. Add no tag rule.
   - **Save protection rules**. Do not add any secret or variable yet.

Result: `main` only changes through a pull request you approve and merge; no tag can be made; a deployment runs
only for `main` after you approve it.

7. **Front desk card (phone, Face ID, about 2 minutes).** The front desk's nightly GitHub check will see the new
   rulesets and the public repository as changes. When the agent sends the card link, read each line (it lists
   every App with what it can change, and every token) and approve only if you recognise all of them. Why: this is
   the inventory of everything that could change these locks, from a reader no agent controls.

Next: the agent opens the C2 pull request and a second, small pull request.

## Visit 2 -- add the workflow, merge C2, and three live checks (when the agent sends the links; about 25 minutes)

The agents cannot write workflow files (GitHub refuses them), so you copy the reviewed one into place yourself.
No deploy key exists yet, so nothing in this visit can deploy; that is why steps 13-14 do not wait for the
independent check.

8. **Copy.** Open the link the agent sends to `deploy/workflow/deploy.yml` on the C2 pull request's branch -> tap
   the **Copy raw file** button above the file (if you cannot see it: **Raw**, then long-press -> **Select All** ->
   **Copy**).
9. **Paste.** On the same branch: **Add file** -> **Create new file** -> name it `.github/workflows/deploy.yml` ->
   paste -> **Commit changes...** -> **Commit directly to the** pull request's branch -> **Commit changes**.
10. **Wait for the agent's check** (about 2 minutes): a comment on the pull request saying the file you committed is
    byte-identical to the reviewed copy and the tests pass. If it says they differ, tell the agent; only you can fix
    a workflow file.
11. **Approve and merge C2**, always in this order: if the page says the branch is out of date, tap **Update branch**
    and wait for it; then **Files changed** (read the final version) -> **Review changes** -> **Approve** -> **Submit
    review**; then **Merge pull request** -> **Create a merge commit** -> **Confirm merge**. Note the short id in "benculbert merged commit `<id>` into main". Leave its run waiting.
12. **Merge the small pull request** (link from the agent), in the same order as step 11. Note its merged-commit id too.
13. **Approve the old run.** **Actions** -> the `deploy` run whose commit id is C2's (step 11) -> **Review
    deployments** -> tick `share-production` -> **Approve and deploy**. Expected: it stops at "this commit is no
    longer the tip of main". That proves an old approval cannot deploy.
14. **Approve the new run** (commit id from step 12), the same way. Expected: it stops at "CF_ACCOUNT_ID is not set
    or malformed". That proves GitHub accepted the workflow and its checks ran.
15. **Open a one-line pull request for the agent's test.** Open `README.md` on `main` -> pencil (edit) -> add a
    space at the end of the last line -> **Commit changes...** -> **Create a new branch for this commit and start a
    pull request** -> **Propose changes** -> **Create pull request**. Do not approve or merge it. Why: GitHub never
    lets an author approve their own pull request, so only one you opened can show that an agent's approval does not
    count. The agent approves it, tries to merge (it must be refused), then closes it.

Next: the agent runs the rest of the refusal proofs with its own token, an independent agent checks the workflow
GitHub stored on `main`, and you get one message with the report.

## Visit 3 -- variables, then the key (sitting 2, after the Cloudflare account exists; about 5 minutes)

Start only after the agent's message with the passing refusal-proof report and the independent check of the
workflow GitHub stored on `main` (PASS, and its own Codex review with no fix-now finding).

16. Settings -> Environments -> `share-production` -> **Environment variables** -> **Add environment variable**,
    once each (values from the Cloudflare step of sitting 2; identifiers, not passwords):
    - `CF_ACCOUNT_ID` -- 32 characters, digits and letters a-f
    - `GATE_WORKER_NAME` and `DASHBOARD_WORKER_NAME` -- the two Worker names the sheet gives (lowercase, different)
17. **Last:** same page -> **Environment secrets** -> **Add environment secret** -> name `CLOUDFLARE_API_TOKEN` ->
    paste the deploy key. Paste it **only** into this GitHub field, never into the chat. Shape: one line of about 40
    letters, digits, `-` and `_`. Never add it as a repository secret.
18. **The inert deployment.** **Actions** -> the run whose commit id is the current tip of `main` (the agent's message
    names it and links it) -> **Re-run all jobs** -> **Review deployments** -> tick `share-production` -> **Approve
    and deploy**. Green after about a minute.

## Each deployment afterwards (about 3 minutes of taps, plus 2 to 5 minutes waiting)

The agent sends the pull request link.

1. **Update branch** if the page says it is out of date, and wait for it.
2. **Files changed** (read the final version) -> **Approve** -> **Merge pull request** -> **Create a merge commit**.
   Note the short id in "benculbert merged commit `<id>` into main".
3. **Wait for the independent check's comment** on the pull request (2 to 5 minutes). It must say **PASS** and
   carry a run link. If it says FAIL, or never comes, approve nothing and tell the agent.
4. Open the run from that link; check it shows the same short id as step 2 -> **Review deployments** -> **Approve
   and deploy**. Approve no other run.

If the pull request changes `deploy/workflow/deploy.yml`, do steps 8-10 of Visit 2 before step 1 here; the
independent check then also includes its own Codex review of the workflow GitHub stored, so it takes about 5 minutes.

## Facts for the checker (C3a/C3b), not for Ben

- The D1 registry database must have read replication **off** (Cloudflare's default, FROM MEMORY); C3b reads the
  database's setting and records it (plan 2.2.2).
- The refusal proofs that run before step 16 are listed in DESIGN-deploy-boundary.md section 4.7.
- The real gate's variables (`REGISTRY_D1_ID`, `STATS_D1_ID`, `RELEASES_KV_ID`, `REGISTRY_GENERATION`) arrive with
  the C7 workflow change, not before.
