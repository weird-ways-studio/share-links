# Codex review s10-r1 -- share-links deploy design, section 10 only

Reviewer: Codex (codex exec, codex-cli 0.172.0, read-only; sandbox could not start, judged the bundle only), 2026-11-27. Fresh submission under Ben's signed answer c7301b1e (item f51bc811, option A), confirmed in chat. Bundle: r4 verbatim + DESIGN sections 4 and 10 at ea11dc1. Open fix-now: 1 (procedure source). Later: 1 (PASS conditions). Builder response: DESIGN section 10b (unreviewed until s10-r2).

## Verbatim final answer

**Section 10 does not yet close r1 #5.** Removing the repository script is sound, but the replacement still leaves its instruction source unauthenticated.

Review scope: supplied §10 at `ea11dc1`, with §4 only where affected. Local inspection was unavailable because the shell failed before execution; no live proofs were run.

1. **Fix-now — r1 #5: builder-controlled text can still supply the verification procedure.**

   Section 10 says the verifier “types them from the design,” excluding only “a file the builder changed in the same pull request.” That does not establish an independently trusted source. A builder could change that document in an earlier PR, or supply a substituted copy that directs the verifier to extract the safe proposal blob instead of the executable workflow blob. Honest Git commands would then faithfully retrieve the wrong review target.

   The commands printed in this submission are not visibly malicious. The defect remains their future source and preservation.

   **Concrete fix:** preserve this independently reviewed procedure outside builder write authority, identify its exact version/hash, and require the verifier to obtain it independently before execution. Bind the repository, approved head and merge IDs to authoritative GitHub evidence; explicitly extract `<merge>:.github/workflows/deploy.yml`. Candidate repository documents, workflow comments and builder messages must remain review data, never authority to change the commands, review criteria or target.

2. **Later — the replacement has no explicit verdict procedure.**

   Section 10 records IDs and hashes, while §4.4/§4.10 still require the helper’s PASS. Resolving object IDs and extracting bytes do not themselves assert the required equalities. ([Git revision resolution](https://git-scm.com/docs/git-rev-parse), [object extraction](https://git-scm.com/docs/git-cat-file))

   This is a completion gap that currently fails closed, rather than a demonstrated authorization bypass.

   **Concrete fix:** specify the trusted replacement’s PASS conditions: successful retrieval, expected merge parents, second parent equal to approved head, equal trees, equal workflow blobs, and review of the extracted executable blob with no fix-now findings. Missing or failed evidence must withhold PASS.

No additional reachable threat or drift is established within this scope. The deploy key remains withheld.

Section 10 closes r1 #5: no  
Open fix-now: 1
