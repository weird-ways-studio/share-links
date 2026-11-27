# share-links

Studio share links (epic ac2d3da0): gate and dashboard Workers, deployed only by the reviewed GitHub workflow.
Plan: studio-os `docs/specifications/beat-em-share/PLAN-ac2d3da0.md` v4. See README.md for the layout.

## Rules for agents

- This repo goes public (Ben, G1). Never commit a secret, a live hostname, or an account, namespace or database id;
  ids come from GitHub environment variables at deploy (`scripts/render-wrangler.mjs`).
- Commit as `weird-ways <weird.ways@proton.me>` (repo-local config). Push only named refs; never `--all`,
  `--mirror` or `--tags`.
- A change to `.github/workflows/deploy.yml` is a change to `EXPECTED` in `scripts/check-workflow.mjs` as well.
- Ben never presses Merge: an agent merges after his code-owner approval, so he can approve the deployment.

## Release Checklist

Tier 2 (/verify). Trigger: any share-links change proposed as complete or before any push. Checkable output: each
result shown.

- `[command] npm test` (full, with the browser fixture; `SKIP_BROWSER=1` leaves the containment test unproven)
- `[command] node scripts/history-scan.mjs refs/heads/main <branch to push>` prints PASS (until studio-os branch
  `share-links-deny` merges, the deny list is not at its default path: pass `--deny` with that branch's file)
- `[command] python3 ~/studio/studio-os/scripts/public_repo_guard.py share-links --all`
- `[inspect]` Any change to the deploy boundary (workflow, CODEOWNERS, templates, mode.json, renderer) has a Codex
  review to alignment before the merge ask (instruction.cross-model-review-security-architecture).
- `[inspect]` `deploy/mode.json` leaves `inert` only with the passing plan 2.9 step 3 report linked (C7).
