# Codex review r1: who adds the deploy workflow (Reco A vs B), 2026-11-26

Reviewer: Codex (codex exec, no tools: its sandbox failed with 'bwrap: loopback: Failed RTM_NEWADDR', so the full bundle was supplied in the prompt). Bundle: c2 deploy.yml, GITHUB-SETTINGS.md, package.json, check-workflow.mjs, file list. Verbatim final answer below. Open fix-now: 8.

**A preserves a useful permission boundary, but needs changes before use.** B avoids phone copying and the approval conflict below, but gives a compromised agent token direct workflow-editing power. Neither option replaces Ben’s approval of the complete deployed code and the production environment gate.

This is a review of the supplied material only. Live settings, token identity, action pins and refusal tests remain unverified.

1. **Fix-now — Ben’s paste conflicts with the last-pusher approval rule.**

   A makes Ben the most recent reviewable pusher. The proposed protection requires approval from someone other than that pusher. With Ben as the sole eligible code owner, he cannot then supply the required approval.

   **Change:** arrange a legitimate final agent push containing remaining substantive changes after Ben adds the workflow; Ben then reviews the complete final PR. Do not use an empty or cosmetic push merely to defeat the separation. If that sequence cannot work, the workflow-update process needs another explicitly authorized arrangement. “Ben pastes again” is not a complete future-change procedure.

2. **Fix-now — establish the token’s actual GitHub identity and bootstrap CODEOWNERS.**

   A PAT acts as its owner. Keeping it in an Agents vault does not establish a separate identity. If it belongs to `benculbert`, “agents cannot approve as Ben” is unsupported; review and self-review behavior may also differ from the proposed process.

   CODEOWNERS is evaluated from the PR’s base branch. Because bootstrap `main` lacks it, the initial PR does not acquire code-owner protection merely by adding CODEOWNERS itself. The general one-review requirement still applies, but does not establish “only Ben.”

   **Change:** prove the agent principal is distinct from Ben and cannot approve as the required owner. Establish the CODEOWNERS baseline before relying on it for the workflow PR, with no production credential available during bootstrap.

3. **Fix-now — unchanged workflow text does not mean unchanged deployment behavior.**

   Agents can change the deploy’s effective program through:

   1. Worker source, including removing the gate.
   2. `scripts/render-wrangler.mjs`, configuration templates and `deploy/mode.json`.
   3. `package.json`, the lockfile and the installed Wrangler dependency tree.

   A concrete route: a modified renderer replaces `node_modules/.bin/wrangler`; the later deploy step executes that replacement with `CLOUDFLARE_API_TOKEN`. Earlier steps can also leave files or processes that influence later steps. Step-local secret assignment does not isolate the token from code executed earlier in the same job.

   `npm ci --ignore-scripts` usefully blocks installation lifecycle scripts. It does not make the installed code safe when Wrangler subsequently executes. Changing an unused package script alone does nothing here; whether configuration can invoke build scripts depends on renderer restrictions that were not supplied.

   **Change:** treat the entire deployment dependency chain as security-sensitive in Ben’s final review. If the intended guarantee is that repository code cannot obtain the deploy credential, this job does not deliver it; credential-bearing deployment needs a separately trusted execution boundary. Record that distinction explicitly.

4. **Fix-now — “checks run on that file” is not established.**

   The supplied workflow runs only after a push to `main`, and never invokes `check-workflow.mjs` or the tests. The settings specify no required status check.

   The checker also trusts its own mutable `EXPECTED` definition and imports executable repository code from the renderer. An agent can change the file and its expected definition together. It is useful regression coverage, but not an independent authorization control.

   **Change:** require a passing check on the final candidate before merge, using a trusted verifier and reviewed baseline outside the candidate’s control. Run candidate-code validation without production secrets or ambient credentials. Changes to the expected workflow must receive explicit security review.

5. **Fix-now — phone copying needs an independent integrity check.**

   A Copy button reduces selection mistakes, but proves neither the page’s provenance nor the clipboard’s contents. A modified page can supply different, perfectly canonical JSON. A checker modified to match would accept it.

   **Change:** bind the review to an immutable workflow blob and an independently recorded digest. After Ben commits the paste, compare GitHub’s stored bytes with that reviewed blob. Repeat after the final agent push. Any difference invalidates the review. A digest displayed only beside the same mutable Copy button is insufficient.

6. **Fix-now — prove the production gate before adding the credential.**

   The proposed environment settings are the strongest deployment control described: Ben alone reviews, self-review and administrator bypass are disabled, and only branch `main` is eligible. The token must remain an environment secret.

   However, the document describes intended settings, not observed enforcement. No-admin access alone is not a complete inventory of the agent’s permissions.

   **Change:** complete the refusal proofs before adding the real token. Cover agent attempts to approve a deployment, alter environment settings or variables, bypass branch protection, merge without Ben, and deploy from another branch. Inspect secret placement, other principals and applicable bypass permissions. Establish rerun and delayed-approval behavior experimentally; the workflow text does not establish it.

7. **Fix-now — the tip check leaves a race, and deployment is not atomic.**

   `main` can advance after `git ls-remote` passes and before or during deployment. Concurrency serializes these deployment jobs; it does not prevent pushes to `main`.

   Separately, the gate can deploy successfully and the dashboard fail, leaving a mixed release. A failed job therefore does not establish that production stayed unchanged.

   **Change:** prevent another merge during the approved deployment window, or implement an equivalent enforced release process. Define recovery for partial deployment of both Workers and any affected state. If “still the tip” is only a best-effort freshness check, say so; do not present it as a guaranteed invariant.

8. **Fix-now — bind approval to the actual merged release.**

   Ben’s PR approval and environment approval serve different purposes. The agent can merge after PR approval, but Ben must approve the resulting deployment commit. With merge commits required, that SHA differs from the PR branch head.

   **Change:** provide the resulting merge SHA and its relationship to the reviewed final candidate. Ben approves that exact run. Preserve stale-approval dismissal, independent last-push approval, empty bypass lists and protection against direct pushes. A message naming a SHA is orientation, not evidence that its contents were reviewed.

9. **Note — A remains meaningfully narrower than B.**

   A prevents the agent token from directly adding arbitrary triggers or rewriting the workflow. That is useful containment for token compromise.

   B broadens that capability, but does **not by itself** bypass a correctly enforced main-branch review and production-environment approval. Conversely, A does not stop malicious application or deployment-tool changes that Ben approves. Its benefit should be stated at that narrower level.

10. **Later — reduce recurring phone work after the boundary is proven.**

   A trusted mechanism for Ben to authorize an exact reviewed workflow blob could reduce paste errors without granting agents general workflow permission. That is a separate design, not a prerequisite for fixing the present proposal.

   Also correct the document’s stale “repository does not exist yet” statement before using it as a step sheet. Making the repository public remains a separate Ben-approved disclosure, supported by a history scan of the exact material being published.

**Recommendation: A-with-changes — resolve the last-pusher sequence; establish separate identity and base-branch CODEOWNERS; independently verify the pasted blob and final candidate; review the full deployment dependency chain; prove environment enforcement before adding the token; and define merge serialization and partial-deployment recovery.**
