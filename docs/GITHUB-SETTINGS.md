# GitHub settings and steps for share-links (Ben, as benculbert)

Card C2 (Brain task ed1f8b0e), epic ac2d3da0, plan v4 sections 2.5 and 2.9, as changed by DESIGN-deploy-boundary.md.
These settings are the deploy boundary: your personal GitHub login, **benculbert**, is the only one that can approve
code into `main`, write the deploy workflow, merge, and approve a deployment. No agent holds that login. Every step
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
2. **See which apps can act on the organization.** Open
   `https://github.com/organizations/weird-ways-studio/settings/installations` and tell the agent the app names
   listed (names only). Why: an app with admin rights could change these locks; the agent records each one.
3. **Make it public (call G1).** Settings -> General -> scroll to **Danger Zone** -> **Change visibility** ->
   **Public** -> confirm. Why: rulesets and environment reviewers are free only on public repositories.
4. **Protect `main`.** Settings -> Rules -> Rulesets -> **New ruleset** -> **New branch ruleset**.
   - Name `main`; Enforcement status **Active**; Bypass list **empty** (do not add yourself or any role).
   - Target branches: **Add target** -> **Include default branch**.
   - Tick **Restrict deletions** and **Block force pushes**.
   - Tick **Require a pull request before merging**, then: Required approvals **1**; tick **Dismiss stale pull
     request approvals when new commits are pushed**; tick **Require review from Code Owners**; leave **Require
     approval of the most recent reviewable push** unticked (you will commit the workflow yourself and then approve;
     this box would stop you, and it adds nothing against agents, who can never give the code-owner review);
     Allowed merge methods: **Merge** only (untick Squash and Rebase).
   - **Create**.
5. **No tags.** Rulesets -> **New ruleset** -> **New tag ruleset**. Name `no-tags`; **Active**; bypass list empty;
   Target tags: **Add target** -> **Include all tags**; tick **Restrict creations**, **Restrict updates**,
   **Restrict deletions**. **Create**. Why: a tag could carry old history or be mistaken for `main`.
6. **Actions.** Settings -> Actions -> General.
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
7. **The production environment.** Settings -> Environments -> **New environment** -> name `share-production`.
   - **Required reviewers**: tick, add **benculbert** only. Leave **Prevent self-review** unticked (you merge, so you
     start each run; this box would stop you approving it; agents are not reviewers either way).
   - Untick **Allow administrators to bypass configured protection rules**.
   - Deployment branches and tags: **Selected branches and tags** -> **Add deployment branch or tag rule** -> Ref
     type **Branch**, name pattern `main`. Add no tag rule.
   - **Save protection rules**. Do not add any secret or variable yet.

Result: `main` only changes through a pull request you approve and merge; no tag can be made; a deployment runs
only for `main` after you approve it. Next: the agent opens the C2 pull request.

## Visit 2 -- add the workflow and merge C2 (when the agent sends the link; about 10 minutes)

The agents cannot write workflow files (GitHub refuses them), so you copy the reviewed one into place yourself.

8. **Copy.** Open the link the agent sends to `deploy/workflow/deploy.yml` on the pull request's branch -> tap the
   **Copy raw file** button above the file (if you cannot see it: **Raw**, then long-press -> **Select All** ->
   **Copy**).
9. **Paste.** On the same branch: **Add file** -> **Create new file** -> name it `.github/workflows/deploy.yml` ->
   paste -> **Commit changes...** -> **Commit directly to the** pull request's branch -> **Commit changes**.
10. **Wait for the agent's check** (about 2 minutes): a comment on the pull request saying the file you committed is
    byte-identical to the reviewed copy and the tests pass. If it says they differ, tell the agent; only you can fix
    a workflow file.
11. **Approve and merge.** **Files changed** -> **Review changes** -> **Approve** -> **Submit review**. Then **Merge
    pull request** -> **Create a merge commit** -> **Confirm merge**.
12. **Approve the first run.** **Actions** -> the `deploy` run at the top (started by you, "Merge pull request #...")
    -> **Review deployments** -> tick `share-production` -> **Approve and deploy**. It stops at "CF_ACCOUNT_ID is
    not set or malformed": that is the expected result. It proves GitHub accepted the workflow and its checks ran;
    nothing can deploy, because no deploy key exists.

Next: the agent runs the refusal proofs with its own token (no key exists yet) and sends you the report.

## Visit 3 -- variables, then the key (sitting 2, after the Cloudflare account exists; about 5 minutes)

Start only after the agent's message with the passing refusal-proof report.

13. Settings -> Environments -> `share-production` -> **Environment variables** -> **Add environment variable**,
    once each (values from the Cloudflare step of sitting 2; identifiers, not passwords):
    - `CF_ACCOUNT_ID` -- 32 characters, digits and letters a-f
    - `GATE_WORKER_NAME` and `DASHBOARD_WORKER_NAME` -- the two Worker names the sheet gives (lowercase, different)
14. **Last:** same page -> **Environment secrets** -> **Add environment secret** -> name `CLOUDFLARE_API_TOKEN` ->
    paste the deploy key. Paste it **only** into this GitHub field, never into the chat. Shape: one line of about 40
    letters, digits, `-` and `_`. Never add it as a repository secret.
15. **The inert deployment.** **Actions** -> the latest `deploy` run -> **Re-run all jobs** -> **Review
    deployments** -> tick `share-production` -> **Approve and deploy**. Green after about a minute. If it stops at
    "no longer the tip of main", approve the newest run instead.

## Each deployment afterwards (about 3 minutes)

The agent sends the pull request link. **Files changed** -> **Approve** -> **Merge pull request** -> **Create a merge
commit** -> **Actions** -> the run you just started -> **Review deployments** -> **Approve and deploy**. If the pull
request changes `deploy/workflow/deploy.yml`, do steps 8-10 first.

## Facts for the checker (C3a/C3b), not for Ben

- The D1 registry database must have read replication **off** (Cloudflare's default, FROM MEMORY); C3b reads the
  database's setting and records it (plan 2.2.2).
- The refusal proofs that run before step 13 are listed in DESIGN-deploy-boundary.md section 4.7.
- The real gate's variables (`REGISTRY_D1_ID`, `STATS_D1_ID`, `RELEASES_KV_ID`, `REGISTRY_GENERATION`) arrive with
  the C7 workflow change, not before.
