<!-- Codex refinement review r3 (narrowed recheck of r2 findings, the r2->r3 diff and consequential effects) of card C3b-1 (1cfdf029), 2026-11-28. Same invocation as r1. -->

**Not ready for Defined.**

1. **Fix-now — Authority (#2) remains incomplete.** The revised sentence authorizes creating **keys in** namespaces and deleting namespaces, but no longer explicitly authorizes **creating namespaces**, required by B9 and Outcome 5. Name namespace creation separately. Also distinguish expected scratch mutations from the claim that every attempt should be refused or change nothing. Run cancellation is now covered.

2. **Fix-now — P1’s containment claim remains unproven (#3).** The supplied gate contract checks merges after the anchor; it does not establish rejection of an empty, single-parent commit pushed directly to `main`. Before authorizing P1, identify the gate condition that rejects that commit and require evidence for it. Otherwise the authority line promises a deployment stop the pasted material does not establish.

3. **Drift — Sizing (#4) remains unresolved.** The stated maximum totals approximately **575 changed lines**, including tests, units and documentation. `instruction.size-gates` v3 says: “If a change exceeds this, pause and explain why before proceeding.” The justification must acknowledge exceeding the 200-line feature threshold; a plan’s exclusion of tests does not itself settle that requirement. The proposed split correctly retains refinement, review and launch gates.

Coverage (#1) is resolved at refinement level: operations and credentials are separated, merge attempts are explicitly excluded with their residual unproven, and credential discovery fails closed. Verified-unused canaries, captured membership and conditional restoration resolve the pre-existing-state recovery concern.

fix-now count: 2