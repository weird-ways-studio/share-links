<!-- Codex review r3 of the deploy workflow change (reviewed copy deploy/workflow/deploy.yml), card C3b-1, 2026-11-29. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle. Scope: criteria 2, 8 (setup-node part) and 10 plus the review-shape refusal; the checkout token (criterion 8) waits on Ben's route choice. -->

The supplied diff closes r2’s only finding. The new case passes `reviews: {}` as the entire response on the workflow-only path, exactly as requested.

The reported before/after results demonstrate the intended regression: accepted before the fix, refused afterward. I could not independently rerun tests because sandbox startup failed (`bwrap: … Operation not permitted`); the reported 105 passes and one environmental failure remain unverified here.

What it means: no fix-now finding remains within this narrowed recheck.

fix-now count: 0