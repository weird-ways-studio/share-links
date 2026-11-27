**Not ready: 3 fix-now findings remain—one from r1 and two introduced by the rewrite.**

Scope: supplied rewritten procedure, supplied design excerpts, and consequential effects. No files changed. Independent runtime checks were blocked by `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`; the builder’s reported tests were not independently reproduced.

1. **R1 #1 — resolved: protected review criteria.**  
   Rule 3 explicitly protects the criteria, the pinned procedure now contains them, and the verifier constructs its own instructions. Candidate designs and builder bundles are evidence only.

2. **R1 #2 — resolved: extraction failure handling.**  
   A3 and A5 extract before hashing and require nonempty files. The standalone Bash invocation with `set -euo pipefail` addresses the original unchecked failures. Recording stdout, stderr and status is now explicit.

3. **R1 #3 — still open, fix-now: A2 does not establish an isolated Git environment.**  
   **Location:** A2’s environment setup and `git init`.

   The cleanup leaves variables such as `GIT_DIR`, `GIT_COMMON_DIR` and `GIT_TEMPLATE_DIR` inherited. `GIT_DIR` can select another repository despite changing directories; templates can populate the fresh repository with files, including local configuration. Disabling system/global configuration does not disable that configuration. [Git environment documentation](https://git-scm.com/docs/git), [Git initialization documentation](https://git-scm.com/docs/git-init)

   **Reason:** this remains the anonymous-fetch boundary defect identified in r1. The observed refusal against the private repository establishes the result in that tested environment, not isolation from other inherited settings. No complete false-PASS exploit is demonstrated here.

   **Concrete fix:** run the Git portion in a separate process with an explicitly allowlisted environment, no inherited repository-selection/configuration variables, and initialization using an explicitly empty template directory. Keep authenticated GitHub CLI calls outside that process.

4. **R1 #4 — resolved: setup order.**  
   The dedicated setup PR, subsequent hash pin, absent key and later-merge requirement are explicit.

5. **R1 #5 — resolved as specified; new execution defect below.**  
   A6 and PASS condition 8 now require independently discovered run identity, exact merge/path/repository matching, uniqueness and withholding approval requests when no run matches.

6. **New — fix-now: A2 removes authentication needed by A6.**  
   **Location:** A2’s exported environment and A6’s `gh api`.

   A2 changes the home directory and unsets both GitHub token variables for the remainder of the script. In the ordinary configuration—no separate `GH_CONFIG_DIR` or `XDG_CONFIG_HOME`—A6 consequently loses access to the authentication that made A1 work. GitHub documents `gh api` as authenticated and its default configuration location under the home directory. [GitHub CLI environment](https://cli.github.com/manual/gh_help_environment), [API command](https://cli.github.com/manual/gh_api)

   **Reason:** the newly required run-discovery step cannot reliably complete. This fails closed; it is not a false-PASS route.

   **Concrete fix:** confine Git isolation to its own process, leaving A1 and A6 in the verifier’s original authenticated environment. Update “the only authenticated call” accordingly, or explicitly implement anonymous public API discovery for A6.

7. **New — fix-now: criterion 10 contradicts the required live tip checks.**  
   **Location:** review criteria 4, 8 and 10.

   Criteria 4 and 8 require checking the current tip of `main`, including immediately before key use. Criterion 10 permits only action/npm downloads and Cloudflare deployment traffic. It omits the GitHub read needed to learn whether `main` moved. Checking an existing local ref cannot establish the current remote tip; `git ls-remote`, for example, queries the remote repository. [Git remote-reference documentation](https://git-scm.com/docs/git-ls-remote)

   **Reason:** a compliant live tip check would itself receive a mandatory fix-now finding under criterion 10.

   **Concrete fix:** explicitly allow the narrowly scoped GitHub reads required by those two tip checks, before key use. Preserve the prohibition on unrelated network operations.

No additional later or drift findings. R1’s object-comparison assessment remains unchanged on inspection.

**What it means:** the protected procedure now supplies trusted review criteria and fails closed on missing extraction/run evidence. Its environment isolation and network criteria still need correction before it becomes the trusted deploy gate.

Ready to ask Ben to merge the setup PR: no  
Open fix-now count: 3