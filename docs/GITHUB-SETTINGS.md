# GitHub settings for share-links (Ben, as benculbert)

Card C2 (Brain task ed1f8b0e), epic ac2d3da0, plan v4 sections 2.5 and 2.9. These settings are the deploy boundary:
they make your personal GitHub login, **benculbert**, the only one that can approve code into `main` and approve a
deployment. No agent holds that login. Every step is **FROM MEMORY** (the repository does not exist yet, so none of
these screens has been checked); C3a turns this into the reviewed step sheet for sitting 2 and C3b proves each
setting refuses an agent (M7).

Where: github.com in Safari on your iPhone, signed in with your personal GitHub sign-in (benculbert -- not a studio
vault item). If a repository page shows no **Settings** tab, scroll to the bottom and tap **Desktop version**.
Repository: `weird-ways-studio/share-links`.

## Before you start (agent)

The agent sends you, in one message: the history scan result (PASS) for the exact `main` and `c2` commits it pushed,
and those two commit ids. Nothing below starts before that message.

## Visit 1 -- protect the repository (one sitting, about 10 minutes)

You are making the repository public and putting the locks on before any deploy workflow exists on `main`.

1. **Make it public (call G1).** Settings -> General -> scroll to **Danger Zone** -> **Change visibility** ->
   **Public** -> confirm. Why: rulesets and environment reviewers are free only on public repositories.
2. **Protect `main`.** Settings -> Rules -> Rulesets -> **New ruleset** -> **New branch ruleset**.
   - Name `main`; Enforcement status **Active**; Bypass list **empty** (do not add yourself or any role).
   - Target branches: **Add target** -> **Include default branch**.
   - Tick **Restrict deletions** and **Block force pushes**.
   - Tick **Require a pull request before merging**, then: Required approvals **1**; tick **Dismiss stale pull
     request approvals when new commits are pushed**; tick **Require review from Code Owners**; tick **Require
     approval of the most recent reviewable push**; Allowed merge methods: **Merge** only (untick Squash and Rebase).
   - **Create**.
3. **No tags.** Rulesets -> **New ruleset** -> **New tag ruleset**. Name `no-tags`; **Active**; bypass list empty;
   Target tags: **Add target** -> **Include all tags**; tick **Restrict creations**, **Restrict updates**,
   **Restrict deletions**. **Create**. Why: a tag could carry old history or be mistaken for `main`.
4. **Actions.** Settings -> Actions -> General.
   - Actions permissions: **Allow weird-ways-studio, and select non-weird-ways-studio, actions and reusable
     workflows**; untick **Allow actions created by GitHub** and **Allow actions by Marketplace verified creators**;
     in the allowed list paste exactly:
     `actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683, actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020`
   - If shown, tick **Require actions to be pinned to a full-length commit SHA**.
   - Fork pull request workflows: **Require approval for all external contributors**.
   - Workflow permissions: **Read repository contents and packages permissions**; untick **Allow GitHub Actions to
     create and approve pull requests**. **Save** each section.
   - Residual: this option also allows actions and reusable workflows from other weird-ways-studio repositories
     (FROM MEMORY: GitHub offers nothing narrower that still admits the two). The workflow uses none: the agent's
     checker requires the exact reviewed workflow, and every change needs your code-owner review. If the page offers
     a narrower choice that still allows exactly these two, take it.
5. **The production environment.** Settings -> Environments -> **New environment** (or open `share-production` if
   it is already listed) -> name `share-production`.
   - **Required reviewers**: tick, add **benculbert** only. Tick **Prevent self-review**.
   - Untick **Allow administrators to bypass configured protection rules**.
   - Deployment branches and tags: **Selected branches and tags** -> **Add deployment branch or tag rule** -> Ref
     type **Branch**, name pattern `main`. Add no tag rule.
   - **Save protection rules**. Do not add any secret or variable yet.

Result: `main` only changes through a pull request you approve; no tag can be made; a deployment runs only for
`main` after you approve it. Next: the agent opens the C2 pull request.

## Visit 2 -- approve the C2 pull request (when the agent sends the link)

6. Open the link the agent sends -> **Files changed** -> **Review changes** -> **Approve** -> **Submit review**.
   **Do not tap Merge**: the agent merges, so the deployment run is started by the agent's login and you can approve
   it (Prevent self-review stops you approving a run you started yourself).
   That first run deploys nothing: there is no deploy key yet. If it asks for your approval, tap **Reject**.

## Visit 3 -- variables, then the key (sitting 2, after the Cloudflare account exists)

The agent first confirms, by reading the public repository: the rulesets and environment rules are as above, `main`
is the reviewed commit, and no run is waiting. Then:

7. Settings -> Environments -> `share-production` -> **Environment variables** -> **Add environment variable**, once
   each (values from the Cloudflare step of sitting 2; they are identifiers, not passwords):
   - `CF_ACCOUNT_ID` -- 32 characters, digits and letters a-f
   - `GATE_WORKER_NAME` and `DASHBOARD_WORKER_NAME` -- the two Worker names the sheet gives (lowercase, different)
   - Later, for the real gate (C7): `REGISTRY_D1_ID`, `STATS_D1_ID` (each 36 characters with four dashes),
     `RELEASES_KV_ID` (32 characters, 0-9 and a-f), `REGISTRY_GENERATION` (a whole number).
8. **Last:** same page -> **Environment secrets** -> **Add environment secret** -> name `CLOUDFLARE_API_TOKEN` ->
   paste the deploy key. Paste it **only** into this GitHub field, never into the chat. Shape: one line of about 40
   letters, digits, `-` and `_`. Never add it as a repository secret (only the environment releases it, after your
   approval).

## Each deployment afterwards

The agent tells you the commit id it merged. In GitHub: Actions -> the `deploy` run -> **Review deployments** -> tick
`share-production` -> check the commit id matches the agent's message -> **Approve and deploy**.

## Facts for the checker (C3a/C3b), not for Ben

- The D1 registry database must have read replication **off** (Cloudflare's default, FROM MEMORY); C3b reads the
  database's setting and records it (plan 2.2.2).
- M7 additions from this card's review: an agent edits an environment variable (pass = refused; if accepted, the
  secret is not added, or is removed, until Ben decides); an agent creates a tag `main` (pass = refused, proves the
  tag ruleset only); a branch workflow naming the environment (pass = refused the environment); a re-run of an old
  run, a delayed approval and a push during a deployment (record what deploys).
