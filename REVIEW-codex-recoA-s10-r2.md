# Codex recheck s10-r2 -- share-links deploy design, section 10b

Reviewer: Codex (codex exec, codex-cli 0.172.0, read-only; shell inspection failed, judged the bundle), 2026-11-27, on ed738b9 (section 10b). Result: both s10-r1 findings resolved; open fix-now 0; one later (setup sequence) answered in section 10b's last paragraph.

## Verbatim final answer

**Section 10b closes both s10-r1 findings at the design level.** No fix-now finding remains within this narrowed scope.

Review basis: supplied text and your CODEOWNERS context. No files changed or live proofs run; local shell inspection failed before execution.

1. **Resolved — procedure source unauthenticated.** Items 1–4 establish a Ben-controlled source: the protected pre-PR base file, checked against a separately pinned, Ben-approved hash. Earlier builder changes cannot silently substitute a procedure, and candidate documents or messages cannot change the commands, criteria or executable target.

2. **Resolved — no explicit PASS conditions.** Item 5 requires the parent, tree and workflow-blob comparisons, successful retrieval, procedure-hash equality, and review of the actual executable blob with no fix-now findings. Missing, failed or empty evidence withholds PASS.

3. **Later — specify the first-run setup sequence.** C2 introduces `deploy/VERIFY-PROCEDURE.md`, but verification reads that file from the verification merge’s **first parent**. If both happen in the same PR, that parent lacks the file. This blocks PASS; it does not authorize unsafe deployment.

   **Concrete fix:** state that a separate setup PR first places the reviewed procedure on protected `main` and establishes its Ben-approved hash. A subsequent verification merge uses that base. Keep the deploy key absent throughout setup.

**What it means:** the stated trust gap and verdict gap are closed in the design. Implementation and live enforcement remain unproven; the setup sequence needs clarification.

Section 10 closes r1 #5: yes  
Open fix-now: 0
