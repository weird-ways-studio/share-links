The Outcome is not fully met: one round-1 finding remains open, and the recheck identifies one additional fix-now gap.

1. **R1-1 — Still open, fix-now: protocol-relative detection requires a dotted hostname.**  
   In `scripts/publish/eligible.mjs`, `PROTO_REL` catches the reported `fetch("//cdn.test/x")`, but misses valid protocol-relative URLs such as `fetch("//localhost/x")` and `fetch("//[::1]/x")`. I executed the supplied regex against these examples: neither matched.

   **Reason:** item 2 forbids protocol-relative outside references, including these host forms. Detect them without requiring a dotted hostname and add planted refusals. This remains an eligibility-contract failure; it does not establish a CSP escape.

2. **R1-2 — Resolved for the reported file-symlink case.**  
   The descendant `lstatSync()` checks classify symlinks as non-regular entries, and `!odd` refuses them before byte comparison. The added identical-byte regression and count-padding case cover the original finding.

3. **New fix-now — the frozen directory itself can still be a symlink.**  
   In `scripts/publish/freeze.mjs`, `readdirSync(dir, { recursive: true })` enumerates descendants; it never includes `dir` itself in `kinds`. Move the intact frozen directory elsewhere and replace it with a symlink to that location, leaving `.source.json` unchanged: the shown validation follows the directory link and sees matching regular files.

   **Reason:** this preserves the same independently mutable-target problem identified in round 1. Require `lstatSync(dir).isDirectory()` before traversal and add a regression for a symlink replacing the entire frozen directory.

No additional scope drift found in section D.

**Verification limits:** I checked the regex independently and reviewed the directory-validation logic statically. Shell execution failed at sandbox initialization, so I could not rerun the repository tests or reproduce the filesystem case. The reported 19 passing tests and mutation results remain builder evidence; independent `/verify` remains outstanding.

**What it means:** the original file-symlink example is addressed, but protocol-relative coverage and frozen-root validation still need fixes before C6a becomes C6’s release source.

Ready to merge: no