# Stale-run check (card C2, Visit 2)

This file exists for one live check (DESIGN-deploy-boundary.md 4.7 item 7). Ben merges the C2 pull request and
leaves its deploy run waiting, then merges this ordinary pull request, so `main` moves past C2. When he then
approves the waiting C2 run, it must stop at the workflow's tip check ("no longer the tip of main"): an old approval
cannot deploy. This pull request changes no workflow and no code.
