<!-- Codex refinement review r5 of card C3b-1 (1cfdf029), 2026-11-28: one narrowed round authorised by Ben (chat 2026-11-28, "Yes go ahead!", coordinator item ad3114c9), scope r4 #2 only (P1 containment). Same invocation as r1. Bundle: r4 #2 text; the stored approval-gate step (name and run at .github/workflows/deploy.yml line 64 @06afbd9, verbatim); the job's step order; byte-equality of the stored and reviewed approval steps (sha256 6d9ab09a...c2d); node --test one-parent and three-parent fixtures (2 pass); test/approval-gate.test.mjs harness; the card diff r4 -> r5. -->

**r4 #2 is resolved. The refinement is ready for Defined within this narrowed review.**

1. The correct stored step supplies the executing condition: it walks first-parent history to the anchor and requires exactly two parents at each commit. A one-parent direct push fails both at the tip and beneath a later merge.
2. The supplied byte-equality result connects the tested reviewed copy to the stored approval step; the reported tests demonstrate one-parent and three-parent refusals.
3. The changed wording accurately separates existing evidence from the ancestor fixture the build must add. That fixture must refuse against re-extracted stored-workflow bytes **before P1 runs**. It remains a build prerequisite, with no refinement blocker identified here.

No findings arise from the changed wording or its consequential effects. This conclusion relies solely on the pasted code and reported results.

fix-now count: 0