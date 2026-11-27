# share-links

Studio share links (epic ac2d3da0): gate and dashboard Workers, deployed only by the reviewed GitHub workflow.
Plan: studio-os `docs/specifications/beat-em-share/PLAN-ac2d3da0.md` v4. See README.md for the layout.

## Rules for agents

- This repo goes public (Ben, G1). Never commit a secret, a live hostname, or an account, namespace or database id;
  ids come from GitHub environment variables at deploy (written into the configs by the workflow itself).
- Commit as `weird-ways <weird.ways@proton.me>` (repo-local config). Push only named refs; never `--all`,
  `--mirror` or `--tags`.
- Agents never write `.github/workflows/` (the token cannot) and do not merge (procedure; GitHub cannot enforce
  it). A workflow change is proposed in `deploy/workflow/deploy.yml`; Ben copies it into place, merges, and approves
  only the run whose commit matches his merge (DESIGN-deploy-boundary.md).
- A pull request that changes the workflow: the builder fetches its head after Ben's commit, checks the live copy
  has the reviewed blob id named in the Codex review file, and comments the result; after the merge, an agent other
  than the builder reads the public repo anonymously, compares the stored workflow at the merge commit with the
  reviewed text, and comments the raw result before Ben is asked to approve the run (or, in C2, before the key).

## Release Checklist

Tier 2 (/verify). Trigger: any share-links change proposed as complete or before any push. Checkable output: each
result shown.

- `[command] npm test` (full, with the browser fixture; `SKIP_BROWSER=1` leaves the containment test unproven)
- `[command] node scripts/history-scan.mjs refs/heads/main <branch to push>` prints PASS (until studio-os branch
  `share-links-deny` merges, the deny list is not at its default path: pass `--deny` with that branch's file)
- `[command] python3 ~/studio/studio-os/scripts/public_repo_guard.py share-links --all`
- `[inspect]` Any change to the deploy boundary (either workflow copy, CODEOWNERS, package.json, the lockfile) has a Codex
  review to alignment before the merge ask (instruction.cross-model-review-security-architecture).
- `[inspect]` The workflow leaves the inert configs only with the passing plan 2.9 step 3 report linked (C7).
