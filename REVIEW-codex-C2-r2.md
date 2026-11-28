# Codex review r2 -- C2 refinement v1.1 (narrowed recheck)

Reviewer: Codex (codex exec, read-only; prompt = r1 findings + diff v1->v1.1 + full v1.1 @6d1d62f). Verbatim final answer. Open fix-now: 2 (r1 #1, r1 #3); refinement gaps: r1 #7, #8, #9.

**v1.1 resolves five r1 findings; five remain partly open.** This is a refinement review of the pasted changes and their consequences. No commands were run; implementation claims remain unverified.

1. **r1 #1 — Partly resolved. Open: fix-now.**  
   The exact-approved-SHA guarantee is now clear, and the tip check correctly admits its race. However, “the next run (for the newer commit) deploys after it” still assumes execution order that concurrency does not guarantee. Serialization also does not guarantee that another run receives approval or succeeds.

   Remove the promised successor deployment. State that an approved SHA can become stale during deployment and can remain deployed until a subsequent successful deployment. Align T5b with that residual, and require tests covering delayed approvals, reruns and a push during deployment. Reason: the stated recovery behavior still exceeds the protocol’s guarantees.

2. **r1 #2 — Resolved at refinement level.**  
   Every renderer input must now have an explicit step-level `vars` mapping. Checkout, Node setup and installation are specified. The separate `test` runner no longer exists, so its setup gap is withdrawn.

3. **r1 #3 — Partly resolved. Open: fix-now.**  
   Keeping the workflow off bootstrap `main` is a useful activation barrier. But the revised sequence does not establish that `CODEOWNERS` already exists on the PR’s **base branch** when C2 is reviewed. Bootstrap `main` is described as C1a, C1b and the fetch-site change; `CODEOWNERS` remains a C2 deliverable. Adding it in C2 does not make that PR itself subject to the newly added ownership file.

   Require the ownership file on bootstrap `main` before relying on code-owner enforcement, plus explicit verification of the reviewed bootstrap SHA and C2 merge SHA. Before installing the secret, require all bootstrap runs to be terminal, with none running, pending or awaiting approval. Reason: the current sequence still leaves the first workflow’s review provenance incomplete.

4. **r1 #4 — Resolved at refinement level.**  
   Explicit outbound refs, complete object-closure scanning, tree-entry and ref-name checks, binary coverage, tag refusal and redacted-output fixtures address the finding. Implementation must inspect tree entries themselves; the path annotations from `rev-list --objects` alone would not satisfy the stated requirement.

5. **r1 #5 — Resolved at refinement level.**  
   Refusing all tags removes the annotated-tag problem. The old-to-new mapping, unchanged trees, mapped parent relationships and signature checks provide the requested preservation evidence.

6. **r1 #6 — Resolved at refinement level.**  
   The shared runner is now explicitly trusted, including actions, tooling, dependencies and the renderer. Final-step secret mapping is correctly described as environment scoping, without a process-isolation claim.

7. **r1 #7 — Partly resolved. Open: refinement gap.**  
   The inert configuration allowlist addresses unenumerated binding types. Require refusal fixtures for additional bindings and assets explicitly; “no binding keys” assertions on valid outputs alone do not establish rejection.

   The transition condition still requires only a **linked report**. Specify that C7 blocks real-mode approval/deployment unless the report records passing Access coverage and hostname discovery for the actual deployment targets. Update T5f accordingly. Reason: report presence and available resource IDs do not establish that exposure prerequisites passed.

8. **r1 #8 — Partly resolved. Open: refinement gap.**  
   Selected branch semantics, action restrictions, reusable-workflow exclusion and agent-triggered merging are addressed. However, “an agent attempts to edit an environment variable” gives no expected result or consequence. Require refusal, or a stop and resolution before credentials are activated.

   Also distinguish the tag checks: refusal to create `main` proves the tag ruleset; it does not independently exercise the environment’s branch-only restriction. Reason: the changed settings need explicit pass rules, especially for mutable deployment targets.

9. **r1 #9 — Partly resolved. Open: refinement gap.**  
   Strict JSON input plus parsed-object assertions can replace line matching. GitHub workflow acceptance remains unverified, though, and the described first push to `c2` intentionally starts no run; it cannot establish acceptance.

   Add workflow-schema validation and an explicit acceptance check before calling the pipeline usable. Reject duplicate JSON keys or establish consistent parser behavior. Reason: successful `JSON.parse` and selected semantic assertions do not establish a valid GitHub workflow.

10. **r1 #10 — Resolved at refinement level.**  
    One job conforms to the quoted plan constraint. Local test gates are explicit, and checking version flags against pinned Wrangler moves that verification into C2. Those checks remain build evidence to produce.

**Ready to be Defined: no**  
**Open fix-now count: 2**
