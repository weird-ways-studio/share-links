# Codex review -- share-links history-scan expected GitHub commits, round 1

Model: codex exec (codex-cli 0.172.0), `codex exec --skip-git-repo-check -s read-only - < REVIEW-codex-C2-histscan-r1-bundle.md`, 2026-11-27, reviewed 319d68e. Verbatim:

The evidence does **not yet show full compliance with 2.5.8**. One fix-now finding remains.

1. **Fix-now — the identity exemption also suppresses content checks.**  
   Location: `scripts/history-scan.mjs`, the two `text.replace(...)` calls before `hits(text, rules)`.

   2.5.8 requires: “Every other check still runs on the whole commit … an exempt identity never exempts content.”

   The replacements remove both permitted addresses before **all** secret, denied-identifier and shape checks run. Consequently, a rule matching bytes inside either address cannot fire. I reproduced this using the supplied replacement code in memory:

   ```text
   Author-address deny match: before=true, after=false
   Committer-address pattern match: before=true, after=false
   ```

   This demonstrates a contract violation; it does **not** establish that today’s private deny list contains either match.

   **Concrete fix:** run secret, denied-identifier and shape rules against the untouched commit text. Exempt only the email detector’s exact matches at the validated author/committer address positions. Add regression fixtures showing that a deny rule or secret pattern matching within either permitted address still causes failure.

2. **Later — clarify what the GitHub signature establishes.**  
   C1 is supported at the required strength: GitHub defines `wasSignedByGitHub` as indicating its signing key. It does not establish that Ben personally used the browser. [GitHub signature reference](https://docs.github.com/en/graphql/reference/git#gitsignature).

   GitHub also documents automatically signed API commits through `createCommitOnBranch`; that mutation fixes authorship to the credential owner. REST Contents permits custom author/committer fields, but the documentation reviewed does not settle whether the proposed custom-author case receives GitHub signing. C2 therefore remains **unproven**, rather than a demonstrated bypass. [GraphQL commit creation](https://docs.github.com/en/graphql/reference/commits#createcommitonbranch), [REST Contents](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents).

   **Concrete fix:** document that “web edit” and “web merge” classify matching signed commits by parent count; they do not independently prove browser origin or human approval. Given the supplied main-protection boundary and the card’s explicit predicates, I would not add an authorization mechanism to this scan.

The exact-address comparison, exact committer, full-OID lookup, strict boolean checks and failure on unavailable evidence otherwise match the supplied scope. The additional header restrictions are conservative. Leaving the author name unpinned matches the address-only requirement.

Verification limits: the reported 133 passing tests and mutations are builder evidence. Local commands failed during sandbox startup, so I could not independently rerun them or verify C3’s `gh` wrapper claim. The real-history scan exercised zero expected commits; the positive cases rely on injected signature answers.

**What it means:** the exemption is narrowly bounded, but its implementation currently weakens the content gate. Correct finding 1, add its regression fixtures, and submit that change for recheck.

Ready to ask Ben to merge C2 (history-scan part): no  
Open fix-now count: 1

