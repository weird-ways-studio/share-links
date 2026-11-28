# Codex review -- share-links history-scan expected GitHub commits, round 2 (narrowed recheck)

Model: codex exec (codex-cli 0.172.0), `codex exec --skip-git-repo-check -s read-only - < REVIEW-codex-C2-histscan-r2-bundle.md`, 2026-11-27, reviewed the diff 319d68e..cc127d0 (amended to the commit carrying this file). Verbatim:

**R1 fix-now #1: resolved.** The supplied diff corrects the content-check exemption.

1. `hits(text, rules, allow)` receives the untouched commit text. The exemption applies only inside the email detector, requiring both the validated address position and exact value. Denied-identifier and secret-pattern checks run before that exemption and still see both addresses.

2. The new regression fixtures cover deny rules and secret patterns matching inside **each** permitted address. The repeated-address fixture checks that the author-name occurrence still fails. The ordinary-rules positive case checks that the intended exemption survives. The reported mutants support these checks; the surviving value-check mutant does not weaken the submitted implementation, which retains both conditions.

3. The comment change addresses r1’s later finding: “web edit” and “web merge” describe parent count without claiming browser origin or Ben’s personal approval.

**New findings caused by these changes: none.**

Verification limit: sandbox startup failed, so I could not independently rerun tests or inspect the checkout. The 134 passing tests, workflow PASS, mutation results and history-scan PASS remain builder evidence. The history scan covered zero expected GitHub commits; positive exemption coverage therefore remains fixture-based.

**What it means:** this narrowed recheck clears the identified content-gate violation. It supports proceeding to the merge request for the history-scan part; it does not establish completion of other C2 gates.

Ready to ask Ben to merge C2 (history-scan part): yes  
Open fix-now count: 0
