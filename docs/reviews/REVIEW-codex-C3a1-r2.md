# Codex review C3a-1, round 2 (narrowed recheck of the r1 fixes; delta diff pasted)

**One fix-now remains: M7 checks roster IDs but trusts caller-supplied safety flags.** This is a static review of the pasted delta; I did not run tests.

1. **Finding 1 — closed.** Missing or non-array `rules` / `bypass_actors` now produces `not-run`; exceptions during interpretation are caught.

2. **Finding 2 — closed.** The new repository check requires `default_branch === 'main'` and `visibility === 'public'`. Missing fields remain unproven.

3. **Finding 3 — closed.** Visit 3 requires every canonical ID exactly once and the exact roster length. Empty, partial and duplicate rosters cannot open it.

4. **Finding 4 — fix-now, partly closed.** Missing GitHub answers are rejected, and canonical read attempts require `accepted`. However, `runStage` takes `read` from caller-supplied `attempts`. A full roster constructed with:
   ```js
   attempts: STAGE_A.map(a => ({ ...a, read: false }))
   ```
   can report A6 as `{ github: 'refused', gate: 'held' }` and still open Visit 3 when the others hold. Resolve each ID against canonical metadata for read and authorization requirements; reject altered descriptors or ignore their policy fields. The same issue affects caller-supplied `ben` flags.

5. **Finding 5 — closed for the rendered report.** `runStage().text` now passes through redaction, and the CLI supplies the token. Structured `results` remain raw; this delta establishes redaction of text output only.

6. **Finding 6 — closed in the changed sheet.** Specific credential locations are removed. Putting exact credential instructions in a private go message addresses the public-sheet conflict. That private message is not supplied here, so its completeness remains unverified.

7. **Finding 7 — closed for the interpretation exceptions addressed here.** Each GitHub check is wrapped, converting thrown interpretation errors into `not-run`. The added malformed-response tests cover the reported cases; their execution is not evidenced here.

8. **Size — drift remains unresolved by the builder’s counting argument.** `instruction.size-gates` v3 says: “50-line threshold for bugfixes, 200 for features.” It supplies no JS-only exemption. Reporting 189 non-test JS lines separately from the phone sheet does not establish compliance. Report the complete change size and justification; the coordinator still needs to resolve the drift disposition.

9. **Workflow — refinement-gap clarification accepted.** Given the stated card requirement, equality between the two files is sufficient. The success message now accurately limits its claim. **Later:** replace “reviewed copy” in the failure message too, for consistent wording.

fix-now count: 1

## Builder response

4 fixed: runStage takes ben/read/label from STAGE_A by id, ignoring the caller's descriptor (test added). 9 later: failure message now names deploy/workflow/deploy.yml. 8 drift: reported to the coordinator with the full size (189-191 JS lines, 84 sheet lines).
