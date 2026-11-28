<!-- Codex refinement review r4 (narrowed recheck of r3 findings, the r3->r4 diff and consequential effects) of card C3b-1 (1cfdf029), 2026-11-28. Same invocation as r1. STOP: four rounds on this submission with 1 fix-now open (instruction.review-rounds-until-aligned); C3b-1 is not Defined. -->

**Not ready for Defined.**

1. **Resolved — Authority (r3 #1).** Namespace creation is explicit. The revised wording distinguishes expected release-key scratch mutations from Stage A/B refusal checks.

2. **Fix-now — P1 containment remains unsupported (r3 #2).** The pasted stored gate checks the ref, HEAD, current tip, allowed files and workflow-copy equality. It contains no anchor walk or two-parent check and invokes no implementation providing them. An empty direct-push commit could pass these checks. The fixture declaration and promised future tests do not establish that the stored workflow enforces the claimed condition. Supply the actual executing condition and connect the tip/ancestor fixtures to it before relying on this containment in P1’s authority wording.

3. **Resolved — Sizing drift (r3 #3).** The refinement now explicitly acknowledges approximately 575 changed lines exceeding the 200-line threshold and supplies the required justification. The plan’s separate code-only stop remains clearly distinguished.

Round 4 still has an open fix-now finding; the affected submission must pause under the review-round stop rule.

fix-now count: 1
## Builder note (a claim for the next reviewer to test, not a resolution)

The r4 bundle pasted the wrong step: its extraction took the first `set -euo pipefail` run step of `.github/workflows/deploy.yml` (the tip check: ref, HEAD, tip, files, workflow-copy equality), not the approval-gate step. The approval-gate step is the run script on line 64 of the stored workflow at main 06afbd9; it walks first-parent history from `$GITHUB_SHA` to the anchor and fails `"$c is not a two-parent pull request merge"` unless `read -r base head extra` yields two 40-hex parents and no third. So r4 #2 was judged on missing evidence. It stays open: a fifth round needs Ben's decision under the stop rule, with the correct step pasted.
