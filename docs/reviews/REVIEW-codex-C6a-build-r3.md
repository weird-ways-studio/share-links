1. **R1-1 — Resolved.** `PROTO_REL` no longer requires a dotted hostname. It covers localhost, IPv6 literals, IPv4 with ports, and intranet names; the added planted refusals cover each form.

2. **R1-2 — Remains resolved.** Descendant symlinks remain non-regular entries and are refused before byte comparison.

3. **R2 frozen-root symlink — Resolved.** `lstatSync(dir).isDirectory()` rejects a symlink replacing the frozen directory, including dangling links through the existence fallback. The added regression uses an intact relocated copy. The parent-directory checks also reject linked frozen-store and app directories.

**Changes since round 2:** No new fix-now, later, drift, or refinement-gap findings identified in section D or its consequential effects.

**Verification limits:** Shell execution again failed during sandbox initialization: `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`. The 19 passing tests and mutation refusal remain builder evidence. Independent `/verify` is not established by this bundle.

**What it means:** The reviewed code findings are cleared. Merge readiness still requires the outstanding independent `/verify` gate.

Ready to merge: no