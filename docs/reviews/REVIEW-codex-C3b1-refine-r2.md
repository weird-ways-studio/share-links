<!-- Codex refinement review r2 (narrowed recheck of r1 findings, the r1->r2 diff and consequential effects) of card C3b-1 (1cfdf029), 2026-11-28. Same invocation as r1. -->

**Not ready for Defined.** R1 #2, #3, #6 and #7 are resolved at refinement level. Coverage (#1), authority (#4) and recovery (#5) still need changes.

1. **Fix-now — Stage A coverage remains incomplete (#1).** The roster omits explicit merge attempts after approval, merge without approval, and review dismissal. Setting a team’s repository permission does not test collaborator edits. Several rows still bundle operations: X1e/f combines two rulesets × two credentials; X1k/l combines secrets and variables; X1m/n combines repository and organization settings. Deployment, branch-workflow and X2 attempts omit anonymous cases. The single-token roster also needs evidence that it covers **every** agent-held GitHub credential. Give every required operation × credential a unique row and evidence requirement.

2. **Fix-now — The authority proposal still omits mutations (#4).** B8, B9 and namespace deletion are now covered, but Outcome 5 also writes and deletes **keys inside** the scratch namespace; authorizing namespace creation/deletion does not explicitly authorize those data mutations. Add those bounded operations and X2a’s planned run cancellation. Replace the promise that “anything accepted is undone” with the actual recovery limits, including the accepted-main-push case.

3. **Fix-now — Recovery can damage pre-existing state (#5).** Fixed canary names lack an explicit absence check: creating an environment secret could replace an existing secret whose value cannot be recovered. “Team add → remove the member” could remove pre-existing membership after an accepted no-op. Require verified-unused canary targets, captured prior membership, and restoration conditional on what actually changed. Reconcile the claim “never … real … team membership” with the explicitly planned real-team addition.

4. **Drift — Revised sizing understates the change.** The estimates allow 360 share-links code/test lines and 210 studio-os code/test lines, before units and documentation. Two PRs do not establish compliance with the 200-line feature gate. State the total expected change and the required justification; any subsequent card split must retain its review and launch gates.

The timer reconciliation and bounded integration evidence address the earlier gaps without importing C3b-2 experiments.

fix-now count: 3