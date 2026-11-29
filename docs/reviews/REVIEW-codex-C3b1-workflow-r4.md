<!-- Codex review r4 of the deploy workflow change (criterion 8 reworded per Ben's choice B, 2026-11-29), card C3b-1. Same invocation. -->

The supplied workflow satisfies criteria 1–10 under the revised criterion 8, retaining the r3 alignment. No new findings.

1. **Token use:** checkout also uses `github.token`, through its default input. The revised wording explicitly permits this. At the pinned commit, `persist-credentials: false` removes authentication before checkout finishes. [Pinned action definition](https://github.com/actions/checkout/blob/11bd71901bbe5b1630ceea73d27597364c9af683/action.yml#L11), [cleanup implementation](https://github.com/actions/checkout/blob/11bd71901bbe5b1630ceea73d27597364c9af683/src/git-source-provider.ts#L255).
2. **Other run steps:** only the approval gate receives the workflow token, as step-local `GH_TOKEN`. Neither tip check uses it. The last step receives only the Cloudflare secret. `setup-node` remains absent, and the review-shape refusal remains present.
3. **Wording soundness:** criterion 8 now accurately describes the shown workflow. It describes permitted token use; it does not establish isolation against arbitrary modified code.

**Classification:** fix-now: none; later: none; drift: none; refinement gap: none.

**What it means:** the narrowed static review clears A7 for the supplied copy. It does not establish A1–A6 or independently verify commit `3335016`. Tests and hash checks were not rerun: the shell refused execution with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`.

fix-now count: 0