# Codex review of REFINE-C1b.md, round 2 (narrowed recheck)

Reviewer: Codex, `codex exec --sandbox read-only`, 2026-11-26. Input: r1 review, diff 848a344..a7c5473 of REFINE-C1b.md, the new file, plan 2.3.4 and section 1 open definition. Fix-now open: 4 (r1 3-6 partly open; r1 1-2 resolved).

Four fix-now items remain. R1 findings 1 and 2 are resolved at refinement level; findings 3–6 remain open.

1. **Note — R1 finding 1 resolved: version names.**  
   The revised regex excludes `.` and `..`, and the shared C6 contract now includes it. Manifest path restrictions also remove ambiguous segments. Retain the requested redirect-normalization and direct-request tests in the implementation evidence.

2. **Note — R1 finding 2 resolved: rollback semantics.**  
   Rollback now removes the bad version from both pointer fields, acknowledges stale authorization, and requires stale-read and mid-load pointer-change tests. This resolves the false instantaneous-stop guarantee. Tighten two consequential claims: pausing “within 30 s” is bounded revocation, not an immediate stop; a reload **may** recover after visibility catches up, rather than necessarily recovering.

3. **Fix-now — R1 finding 3 unresolved: the stats contract has been changed without resolving the plan conflict.**  
   `Sec-Fetch-Site` filtering addresses direct same-origin navigation and popups. However, it excludes requests that satisfy section 1’s approved open definition, and the refinement explicitly admits release-generated cross-site bounce opens. Therefore, “The `Sec-Fetch-Site` condition … is how M6(iii) holds” and “every request a release can make … record nothing” remain unsupported.

   N1’s acceptance of navigation/exfiltration residuals does not itself authorize a stats-integrity exception. Resolve the open-definition/M6(iii) conflict explicitly through the applicable plan decision, including legitimate opens excluded by the filter and release-generated opens still possible. “Ben-free: yes” cannot currently stand: this change needs that decision.

4. **Fix-now — R1 finding 4 unresolved: query counting still contradicts itself.**  
   Item 7 says `/a/app/?x=1` can count as an open. Item 8 still includes “query strings” among requests that record nothing. Remove that contradiction and express counting through one consistent predicate.

   First-`s` handling now specifies duplicate-token behavior, but the evidence list must explicitly cover empty queries, unrelated duplicate parameters, mixed parameters, and both duplicate-`s` orders—including empty first versus valid first. “One test per case” currently refers only to the listed examples.

5. **Fix-now — R1 finding 5 partially addressed: DNS observation is specified, but its coverage remains unproven.**  
   Adding per-channel names and separate DNS/TCP/HTTP reporting is appropriate. However, intercepting `getaddrinfo` does not by itself establish observation of every browser DNS path. Disabling Chromium’s built-in resolver also changes the behavior being measured. The claim that this changes only *where*, rather than relevant observable behavior, lacks supporting evidence.

   Require positive controls **from each running browser** demonstrating that an allowed lookup of a fresh probe name reaches the shim and is logged; directly exercising a receiver is insufficient. Identify resolver paths the shim cannot observe and keep their results unproven. Also qualify “the whole run stays on the machine”: name-resolution interception alone does not establish confinement of direct-IP or alternate-resolution traffic.

6. **Fix-now — R1 finding 6 partially addressed: a skipped fixture can still accompany a passing suite.**  
   Missing engines now fail by default, and the stand-in assertion correctly excludes arbitrary non-residual traffic. However, `SKIP_BROWSER=1` still permits skipping without an explicit C1b completion gate. Printing “UNPROVEN” is disclosure, not successful exit evidence.

   State that C1b cannot satisfy its Outcome or close without successful Chromium **and** WebKit reports, regardless of the surrounding test command’s exit status. A development-only skip can remain.

7. **Note — The other changed wording improves integration and evidence.**  
   The outer production entry covers C1a’s early returns; authorization precedes preview counting; request-time UTC capture and atomic increments/latest-time updates address concurrency. Browser authentication, probe execution, cookie unreadability and receiver liveness are now explicit. These remain implementation obligations, not evidence already obtained.

8. **Note — The digest requirement remains intact.**  
   Serving-time SHA-256 and size verification remain mandatory, with no disable switch or cross-version asset substitution. Entry selection of `previous` remains distinct from the prohibited digest fallback. No changed wording weakens section 7.

Ready to build: no
