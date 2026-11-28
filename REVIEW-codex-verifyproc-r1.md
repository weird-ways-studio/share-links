**Not ready: 3 fix-now findings.** The Git object comparisons are sound, but the trusted review instructions and command failure handling need tightening.

Scope: supplied file at `168b826` and supplied design excerpts. No files changed. Runtime checks were blocked by the sandbox startup error; command conclusions below rely on official documentation.

1. **Fix-now — the protection for review criteria was dropped.**  
   **Location:** verifier rule 3 and “Then run your own Codex review.”

   Section 10b item 4 protects “the commands, the review criteria or the target.” The procedure instead protects “these commands, the PASS conditions or the target,” then supplies `DESIGN-deploy-boundary.md` as context without specifying an authenticated version.

   This leaves a steering route: a builder can supply a modified design that presents an unsafe workflow behavior as intended. The fetched workflow bytes remain authentic, but the criteria used to judge them can change. This is weaker than 10b item 4.

   **Concrete fix:** restore the explicit protection for review criteria. Include the required workflow review criteria in the pinned procedure, or identify an authenticated design version and hash obtained independently of candidate content. Require the verifier to construct the Codex instructions itself, treating workflow comments, candidate designs and builder bundles as untrusted evidence.

2. **Fix-now — the procedure hash command hides the producer’s failure.**  
   **Location:** `sha256sum <(git show …)` and the command block generally.

   Bash runs process substitution asynchronously. `sha256sum` reports its own status, not `git show`’s status. A failed `git show` can therefore produce a successful checksum of an empty stream. Also, the block does not stop after failed fetch, revision resolution or extraction commands. Adding `set -euo pipefail` alone does **not** fix the process-substitution case. [Bash documentation](https://www.gnu.org/software/bash/manual/bash.html)

   A missing procedure would normally cause a hash mismatch, so this is **not evidence of a complete false-PASS exploit**. It nevertheless fails to reliably expose every failure that the procedure explicitly requires to withhold PASS.

   **Concrete fix:** specify Bash, stop on failure, and extract before hashing:

   ```bash
   git show "${merge}^1:deploy/VERIFY-PROCEDURE.md" > ../procedure.md || exit 1
   test -s ../procedure.md || exit 1
   sha256sum ../procedure.md || exit 1
   ```

   Apply explicit failure checks to the other commands and require successful, nonempty workflow extraction. Record stderr and exit status alongside stdout.

3. **Fix-now — disabling credential helpers does not establish anonymous fetch.**  
   **Location:** the fetch command.

   The two helper resets address helpers. They do not remove inherited authorization headers, cookies, URL rewrites or other authentication configuration. Git documents these as separate settings. Thus a fetch can succeed while using credentials despite the procedure’s anonymous-fetch requirement. This is an environment-boundary defect; PR content alone does not establish control over those settings. [Git configuration documentation](https://git-scm.com/docs/git-config)

   **Concrete fix:** specify a clean fetch environment: empty temporary home, disabled system/global Git configuration, no inherited Git configuration or credential environment, no prompting, and the literal public HTTPS URL. Keep the authenticated `gh api` lookup separate from that environment.

The remaining assessment:

4. **Later — setup order is implied, but should be explicit.**  
   First-parent retrieval plus the pinned hash correctly prevents the setup merge from supplying its own trusted procedure. However, the file omits the design’s explicit sequence.

   **Fix:** add: merge this file in its own setup PR; pin its exact hash afterward; keep the key absent throughout setup; only a later deploy merge whose first parent contains the pinned procedure is eligible for PASS. The existing conditions already fail closed, so this is clarification rather than a demonstrated bypass.

5. **Later — run discovery remains unspecified.**  
   The record requires a run link but supplies no command to discover and bind it. This is the already acknowledged design limitation, not a new implementation regression.

   **Fix:** obtain the run independently from GitHub and verify its full `head_sha` equals the verified merge, its workflow is the deploy workflow, and its repository is `weird-ways-studio/share-links`. No matching run means no run-approval request.

6. **Command and design checks that pass inspection.**
   
   The `gh api` endpoint and jq projection are valid. Use an independently identified PR number; validate it as numeric, validate returned commit IDs as full hexadecimal IDs, and insert them as quoted variables without `eval`. Explicitly checking `merged`, base repository and `base.ref == "main"` would make the stated precondition auditable. [GitHub CLI documentation](https://cli.github.com/manual/gh_api)

   In a fresh repository, a successful depth-2 fetch provides the merge and its immediate parents, sufficient for `<merge>^1:path` and `<merge>^@`; deeper ancestry is unnecessary here. [Git fetch documentation](https://git-scm.com/docs/git-fetch)

   The revision forms are correct. Prefer separate `git rev-parse --verify --end-of-options` calls for individual tree/blob resolutions; do not apply `--verify` directly to the multi-parent expansion. [Git revision documentation](https://git-scm.com/docs/git-rev-parse)

   Requiring `merged_by == benculbert` is an additional restriction beyond 10b’s listed PASS conditions. Requiring the stored workflow to equal the merge’s reviewed copy implements 4.4 step 3 and 4.10; it is not unsupported scope growth. Neither addition is drift.

**What it means:** the protected-base/hash mechanism and exact executable-blob target preserve the intended boundary. Close the three findings above before making this file the trusted gate for handing over the deploy key.

Ready to ask Ben to merge the setup PR: no  
Open fix-now count: 3