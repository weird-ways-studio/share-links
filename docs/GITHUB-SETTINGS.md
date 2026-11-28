# GitHub settings and steps for share-links (Ben, as benculbert)

Card C2 (Brain task ed1f8b0e), epic ac2d3da0, plan v4 sections 2.5 and 2.9, as changed by DESIGN-deploy-boundary.md.
These settings are the deploy boundary: your personal GitHub login, **benculbert**, is the only one that can approve
code into `main`, write the deploy workflow, and approve a deployment; you also do the merging. GitHub cannot stop
an agent merging, and (RCA 9eb56fd4, 2026-11-28) it lets one agent approval satisfy the rules on a pull request
**you** opened. So the deploy job itself refuses any commit you did not merge, and any history on `main` holding a
change whose head you did not approve (except your own workflow-only pull request, whose content is the reviewed
copy you already approved); every deployment still needs your approval of the run matching your merge. No agent
holds that login. Every step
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
     request approvals when new commits are pushed**; tick **Require review from Code Owners**; tick **Require
     approval of the most recent reviewable push** (ticked by you 2026-11-28, RCA 9eb56fd4: without it an agent could
     push its own commit onto a pull request you opened and approve it; your workflow change is now its own pull
     request, so this box never stops you);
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

Done 2026-11-28. Steps 8-14 passed. Step 15's refusal **failed** (the agents' account approved and merged it;
RCA 9eb56fd4), and steps 9 and 11 are replaced for every later change by Visit 2b and "Each deployment afterwards"
(your workflow change is its own pull request; you never tap Update branch). Kept as the record.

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

## Visit 2b -- the approval gate (RCA 9eb56fd4; one sitting at github.com, about 30 minutes)

Why: on 2026-11-28 the agents' account approved and merged your README pull request #3 (`a40b5b1`). Nothing deployed
(no key exists), but it showed GitHub takes one agent approval on a pull request you opened. This visit puts a check
so that only you can move `main` (steps 18a-18b) and into the deploy job a check that refuses such a commit, proven
by refusing the real one. Where you are: steps 18a-28;
the key (Visit 3) still waits on this visit and the agent's report.

18a. **A one-person team** (organization page; FROM MEMORY). Open `https://github.com/orgs/weird-ways-studio/teams` ->
    **New team** -> name `main-mergers`, visibility **Visible** (GitHub does not allow a secret team to skip a rule) -> **Create team** -> **Members** -> **Add a member**
    -> `benculbert` (only you). Then the team's **Repositories** -> **Add repository** -> `share-links` -> role
    **Write**. Why: GitHub rulesets let a team, not a single person, skip a rule; this team is just you.
18b. **Only you can move `main`** (repository settings; FROM MEMORY). Settings -> Rules -> Rulesets -> **New ruleset**
    -> **New branch ruleset**. Name `main-updates`; **Active**; Target: **Include default branch**; tick only
    **Restrict updates**. Bypass list: **Add bypass** -> team `main-mergers` -> set it to **For pull requests only**.
    **Create**, then reopen it and check the bypass list shows exactly that team. Leave the `main` ruleset as it is (its bypass list stays empty, so you still need its approvals).
    Why: an agent's merge is then refused by GitHub itself, whoever opened or approved the pull request.
19. **Reject the waiting run for `a40b5b1`.** **Actions** -> the `deploy` run for commit `a40b5b1` -> **Review
    deployments** -> tick `share-production` -> **Reject**. Why: it is the agent-merged commit; it must never run.
20. **Approve and merge the agent's gate pull request** (link from the agent; it changes the reviewed copy, the
    procedure and the checks, not the live workflow). **Never tap Update branch** on any pull request: you would become
    its last pusher and your own approval would stop counting (FROM MEMORY); if the page says the branch is out of
    date, tell the agent, who updates it. Then **Files changed** (read) -> **Review changes** -> **Approve** ->
    **Submit review** -> wait for the agent's comment (about a minute: it reads the new rule as GitHub reports it to
    the agent) -> **Merge pull request** -> **Create a merge commit** -> **Confirm merge**. Approve no run for
    it (it would refuse anyway: the live workflow differs from the reviewed copy until step 23).
21. **Open a one-line test pull request**, as Visit 2 step 15 (README on `main` -> pencil -> add a space at the end
    of the last line -> **Create a new branch for this commit and start a pull request** -> **Create pull request**).
    Do not approve or merge it. The agent pushes one commit onto it, approves, reads that GitHub now refuses the
    merge, and closes it.
22. **Your workflow-only pull request.** Open `deploy/workflow/deploy.yml` on `main` (link from the agent) -> **Copy
    raw file**. Open `.github/workflows/deploy.yml` on `main` -> pencil (edit) -> select all of the old text -> paste
    -> **Commit changes...** -> **Create a new branch for this commit and start a pull request** -> **Propose
    changes** -> **Create pull request**. Do not try to approve it (GitHub never lets an author approve their own).
23. **Wait for the agent's comment** (about 2 minutes): your pull request changes only that one file, byte-identical
    to the reviewed copy on `main`, and the agent has approved it. Then **Merge pull request** -> **Create a merge
    commit** -> **Confirm merge**. Note the short id.
24. **Approve its run** (same short id) -> **Review deployments** -> **Approve and deploy**. Expected: it stops at
    "approval gate: a40b5b1... (pull request 3) was merged by weird-ways, not benculbert". That is the proof: the
    deploy job refuses the real agent-merged commit still in `main`'s history.
25. **Approve and merge the agent's anchor pull request** (link from the agent), as step 20. It changes one line of
    the reviewed copy: the anchor becomes your step-23 merge, which accepts `a40b5b1`'s one README space as history.
26. **Your second workflow-only pull request**, as steps 22-23.
27. **Approve its run**, as step 24. Expected: the gate passes ("every change on main since ... was merged by
    benculbert and approved by benculbert") and the run stops at "CF_ACCOUNT_ID is not set or malformed" (no
    variables yet).
28. **Branches** (Code -> Branches -> trash icon): delete `benculbert-patch-1` (pull request #3, merged),
    `benculbert-patch-2` (pull request #4, closed; holds an agent test commit) and the step-21 test branch once the
    agent has closed it. Keeping them is harmless: they deploy nothing.

Next: the front desk's card (Face ID) to accept the new team and rulesets, the agent's refusal-proof report (plan
v5.1 section 12, M7-A1 to M7-A9), then Visit 3.

## Each deployment afterwards (about 3 minutes of taps, plus 2 to 5 minutes waiting)

The agent sends the pull request link (an agent's pull request, kept up to date with `main` by the agent).
Open it in **Safari, not the GitHub app**: paste the address into Safari's address bar, so the app does not capture
the link (FROM MEMORY: the app does not show every merge option the web page does, including the bypass box).

0. **First, reject older waiting runs (agent's reminder, you do it).** **Actions** -> filter **Status: Waiting** -> open
   each older `deploy` run -> **Review deployments** -> tick `share-production` -> **Reject**. Why: the workflow's
   `concurrency` setting queues a new run behind any run still waiting, so an approved run would sit pending behind
   the old one and you would approve nothing useful. Skip only when the list shows no waiting run. (FROM MEMORY.)
1. **Never tap Update branch.** If the page says the branch is out of date, tell the agent and wait.
2. **Files changed** (read the final version) -> **Approve** -> **Merge pull request** -> **Create a merge commit**.
   Note the short id in "benculbert merged commit `<id>` into main".
3. **Wait for the independent check's comment** on the pull request (2 to 5 minutes). It must say **PASS** and
   carry a run link. If it says FAIL, or never comes, approve nothing and tell the agent.
4. Open the run from that link; check it shows the same short id as step 2 -> **Review deployments** -> **Approve
   and deploy**. Approve no other run. The job's own approval gate refuses anything you did not approve and merge.
5. **A tool-only change: reject its run instead.** When the agent says the merged change is a tool (for example the
   checker), not the service, steps 3-4 do not apply: **Actions** -> the new `deploy` run -> **Review deployments** ->
   tick `share-production` -> **Reject**. Why: nothing in the service changed, so nothing should be deployed; until
   sitting 2 such a run fails closed anyway (the Cloudflare ids are not set).

**When the workflow changes** (two pull requests, about 10 minutes): first the agent's pull request with the new
reviewed copy (steps 1-2 above; approve no run for it), then your workflow-only pull request (Visit 2b steps 22-23),
then steps 3-4 above for your pull request's merge; the independent check then also includes its own Codex review of
the workflow GitHub stored. Never open a pull request of your own that changes anything else: the gate refuses every
later deployment until a workflow change moves the anchor.

## Visit 3 -- variables, then the key (sitting 2, after the Cloudflare account exists; about 5 minutes)

Start only after Visit 2b and the agent's message with the passing refusal-proof report and the independent check of the
workflow GitHub stored on `main` (PASS, and its own Codex review with no fix-now finding).

29. Settings -> Environments -> `share-production` -> **Environment variables** -> **Add environment variable**,
    once each (values from the Cloudflare step of sitting 2; identifiers, not passwords):
    - `CF_ACCOUNT_ID` -- 32 characters, digits and letters a-f
    - `GATE_WORKER_NAME` and `DASHBOARD_WORKER_NAME` -- the two Worker names the sheet gives (lowercase, different)
30. **Last:** same page -> **Environment secrets** -> **Add environment secret** -> name `CLOUDFLARE_API_TOKEN` ->
    paste the deploy key. Paste it **only** into this GitHub field, never into the chat. Shape: one line of about 40
    letters, digits, `-` and `_`. Never add it as a repository secret.
31. **The inert deployment.** **Actions** -> the run whose commit id is the current tip of `main` (the agent's message
    names it and links it) -> **Re-run all jobs** -> **Review deployments** -> tick `share-production` -> **Approve
    and deploy**. Green after about a minute.

## Facts for the checker (C3a/C3b), not for Ben

- The D1 registry database must have read replication **off** (Cloudflare's default, FROM MEMORY); C3b reads the
  database's setting and records it (plan 2.2.2).
- The refusal proofs that run before step 29 are listed in DESIGN-deploy-boundary.md section 4.7.
- The real gate's variables (`REGISTRY_D1_ID`, `STATS_D1_ID`, `RELEASES_KV_ID`, `REGISTRY_GENERATION`) arrive with
  the C7 workflow change, not before.
