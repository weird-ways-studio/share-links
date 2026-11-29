The Outcome is not fully met: two **fix-now** findings remain.

1. **Fix-now — protocol-relative URLs escape the lexical check.**  
   In `scripts/publish/eligible.mjs`, `URL_RE` detects only URLs containing `://`; protocol-relative checks run only on extracted HTML/CSS/import references. Consequently, a valid bundle containing `fetch("//cdn.test/x")` passes this check.

   **Reason:** item 2 explicitly forbids protocol-relative outside references. This misses the P6 tripwire; CSP still provides containment, but the app can be accepted with a broken dependency. Add text-wide detection and a planted refusal for this JS literal.

2. **Fix-now — existing frozen copies can contain symlinks.**  
   In `scripts/publish/freeze.mjs`, existing-copy validation uses `fs.statSync()` and `fs.readFileSync()`, which follow symlinks. Replace a frozen `app.js` with a symlink to a file containing identical bytes: the validation accepts it. The target can subsequently change independently of the frozen directory.

   **Reason:** the frozen-file contract forbids symlinks, and accepting this copy weakens the promised snapshot integrity. Validate the existing tree with `lstat`, reject symlinks throughout it, and add a regression test for a symlink whose target initially matches.

The manifest and child-environment work are justified dependencies of freezing; I found no additional scope drift requiring a decision.

Verification limits: these are static findings against the supplied diff. Execution tools were blocked, so I did not independently reproduce them or rerun the reported 272 passing tests. Independent `/verify` also remains outstanding.

**What it means:** the supplied evidence supports ordinary pushed-tag freezing and ledger refusals, but eligibility and existing-copy integrity need the fixes above before this becomes C6’s release source.

Ready to merge: no