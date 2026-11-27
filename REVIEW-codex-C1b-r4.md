# Codex review of REFINE-C1b.md, round 4 (narrowed recheck; four-round stop)

Reviewer: Codex, `codex exec --sandbox read-only`, 2026-11-26. Input: r3 review, diff r3..HEAD of REFINE-C1b.md, the new file. Fix-now open: 1 (down from 2). Four rounds reached: stop condition of instruction.review-rounds-until-aligned; the open finding goes to Ben and the affected part is held (see REFINE-C1b.md, 'Review status').

Round 4 narrowed recheck: **1 fix-now remains, down from 2.**

1. **Fix-now — R3 stats finding remains partially unresolved.** Restoring the approved open definition removes the unauthorized definition change and its reversibility problem. The revised text also correctly acknowledges legitimate user navigation from inside releases.

   However, item 8 and “Ben moments” still authorize building the conflicting behavior before Ben decides, calling the decision “not blocking this card.” Reporting M6(iii) unmet does not authorize accepting that gap. `playbook.rules` v6, rules.10.3 says: “Each changes only within authority Ben already gave or by his new decision.”

   Make Ben’s decision a prerequisite for the affected stats behavior, or identify existing approval explicitly permitting this exception. Preserve unaffected work. At this fourth-round stop, escalate the remaining finding; the affected submission stays held.

2. **Note — R3 DNS finding resolved at refinement level.** Each engine must now produce both a fresh navigation-name lookup in the shim log and its request at the outside server; failure fails that engine’s fixture. Channel-specific non-firing controls remain unproven. The blanket confinement claim is removed, and loopback addresses are correctly described as configured fixture scope. Implementation must demonstrate these controls.

3. **Note — Other changed wording is acceptable, subject to finding 1.** The counting predicate, unit-test expectations, hostile-fixture reporting and deviations consistently reflect the restored definition. Reporting the navigation count instead of asserting zero honestly exposes the gap, but supplies evidence rather than approval to accept it. Existing mandatory browser-completion gates remain intact.

Ready to build: no
