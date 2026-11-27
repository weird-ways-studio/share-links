# Codex review r3 -- C2 refinement v1.2 (narrowed recheck)

Reviewer: Codex (codex exec, read-only; prompt = r2 recheck + diff v1.1->v1.2 @89a3bb1). Verbatim final answer. Open fix-now: 1 (r1 #3 provenance).

**v1.2 resolves four of the five r2 open items. One fix-now remains: the bootstrap and merge provenance checks.** This review covers only the pasted changes and their consequences. No commands were run; implementation and live-test claims remain unverified.

1. **r1 #1 — Resolved at refinement level.**  
   The successor-deployment promise is removed, and T5b now states the stale-deployment residual accurately. Delayed approvals, reruns and pushes during deployment are explicitly assigned to C3b’s live tests. Their results remain evidence to produce.

2. **r1 #3 — Partly resolved. Open: fix-now.**  
   Placing `CODEOWNERS` on bootstrap `main` establishes ownership on the C2 PR’s base branch. Requiring every existing workflow run to be completed before installing the secret addresses the pending-run gap.

   Two provenance checks still need correction:

   1. “The C2 merge SHA equals the PR head Ben approved” generally fails for GitHub merge commits and squash merges, which create a different SHA. Specify the permitted merge method and verify its actual relationship: the approved PR head, the expected base/bootstrap ancestry, and the resulting `main` SHA used by the acceptance run.
   2. “The bootstrap `main` SHA equals the scanned one” establishes scanning, not the **reviewed bootstrap SHA** requested in r2. Identify the reviewed bootstrap SHA, including `CODEOWNERS`, and require the published bootstrap to match it.

   **Reason:** the activation procedure currently contains a generally unsatisfiable equality and still conflates scanning with review. Both affect the first workflow’s review provenance.

3. **r1 #7 — Resolved at refinement level.**  
   Explicit refusal fixtures now cover extra bindings and assets. C7’s transition condition requires passing results for the actual Workers’ discovered hostnames, and T5f acknowledges that IDs and reviewed mode changes do not establish those results. C7 must carry and satisfy this prerequisite; C2 does not prove it.

4. **r1 #8 — Resolved at refinement level.**  
   Environment-variable mutation now has an explicit refusal pass rule and a stop condition before credentials are activated. The text correctly separates tag-ruleset evidence from the environment restriction test.

5. **r1 #9 — Resolved at refinement level.**  
   Exact canonical reserialization rejects duplicate-key input. Key allowlists add structural checking, while the C2 merge run supplies the actual GitHub acceptance check. “Built, acceptance pending” appropriately limits the claim until that run is recorded.

**Ready to be Defined: no**  
**Open fix-now count: 1**
