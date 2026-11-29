<!-- Codex build review r2 (narrowed recheck of r1 + all changes since + the coordinator security fix) of card C3b-1 Step A, 2026-11-28. Same invocation as r1. Reviewed share-links d35ca27, studio-os 0d3e546. -->

**Step A is not ready: 10 fix-now findings remain.** The changes close several r1 gaps, but recovery, evidence storage and alert ownership still have concrete failure paths.

Review basis: supplied code, diffs and test output. Local execution again failed at sandbox startup with `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`; I did not independently rerun tests or inspect repository heads. No live writes were performed.

1. **Fix-now — B3/B4 cleanup can delete a pre-existing table.**  
   Location: `responders.mjs`, B3/B4.  
   A random name does not establish absence. If that table already exists, `CREATE TABLE` fails, then the unconditional `DROP TABLE IF EXISTS` deletes it. This leaves r1 #4 unresolved. Establish absence before attempting creation, never delete a known pre-existing target, and reconcile uncertain creation against that captured state. Add a collision fixture proving the existing table survives.

2. **Fix-now — E2 can count a failed prerequisite as a refused secret write.**  
   Location: `ghSecretSet()` and E2.  
   `ghSecretSet()` extracts an HTTP status from any CLI failure. A public-key GET failure such as `failed to fetch public key: HTTP 403` becomes a held E2 write even though the PUT never happened. Separately, E2.anon still sends `{}`, leaving r1’s valid-canary requirement unmet. Prepare valid ciphertext separately, then retain the answer from the actual PUT with the row’s credential. An unreadable prerequisite means `not run`. GitHub requires an encrypted value and key ID; the CLI supports local encryption with `--no-store`. [GitHub secret API](https://docs.github.com/en/rest/actions/secrets#create-or-update-an-environment-secret), [CLI documentation](https://cli.github.com/manual/gh_secret_set).

3. **Fix-now — B1/B2 do not establish that their upload preserves the captured configuration.**  
   Location: `stageBResponders()`, B1/B2.  
   Matching the module bytes does not establish empty bindings. The upload always sends `bindings: []` and only selected settings, without checking that the captured configuration matches those assumptions. An accepted upload can therefore change more than the permitted inert-version addition, with no recovery for those changes. Require the exact allowed inert configuration before uploading, or preserve and reconcile the affected configuration. Add a fixture with identical code and a pre-existing binding. These upload fields configure the deployed Worker. [Cloudflare upload metadata](https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/).

4. **Fix-now — A timeout stops later rows but can still terminate recovery.**  
   Locations: `runStage()` and the `m7-run.mjs` CLI entry point.  
   `Promise.race()` leaves the responder running. The runner then finishes its report, `drive()` returns, and `process.exit()` terminates that responder—including any pending reconciliation or cleanup. This fixes the “later roster rows run” portion of r1 #5, but not the write lifecycle. Introduce cancellation and reconciliation handling that completes before final exit; aborting a request alone does not establish whether the provider committed it. Test a delayed accepted write followed by cleanup through the CLI lifecycle.

5. **Fix-now — Evidence-write failure bypasses reconciliation after mutation.**  
   Location: `withRecovery()`.  
   Both `save(id.answer, ans)` and `save(id.after, after)` can throw after the provider accepted or changed state. Either exception skips restoration and becomes only `error / unproven` in `runStage()`. Stopping later rows helps, but loses the known acceptance and abandons recovery. Preserve the outcome in memory and run reconciliation even when evidence persistence fails. Add failing-save fixtures immediately after acceptance and immediately before restoration.

6. **Fix-now — Unknown workflow-write outcomes are not reconciled, and cancellation is not confirmed.**  
   Location: `approve()` and X2a.  
   A lost response or 5xx returns immediately through `verdict()`. The approval or rerun may nevertheless have succeeded remotely; subsequent rows then proceed without reconciliation. X2a also treats a successful cancellation response as completed cleanup without rereading the run. GitHub returns **202 Accepted**, which does not itself prove the run has stopped. Reconcile uncertain writes, confirm cancellation, and stop when that cannot be established. Test a committed rerun with a lost response and delayed or ineffective cancellation. [GitHub workflow-run API](https://docs.github.com/en/rest/actions/workflow-runs#cancel-a-workflow-run).

7. **Fix-now — Recovery evidence and provider answers are still discarded.**  
   Locations: `responders.mjs` and `drive()`.  
   Keeping result flags is useful, but the claimed “every provider answer” journal is incomplete. Examples include C1’s PR creation/closure, X2a’s cancellation, P1’s commit creation, B3/B4’s cleanup answers, and B9’s discovered namespace identities and deletion answers. After an uncertain CREATE, B9’s saved POST response may contain no identity, while the later identity used for deletion is never saved. Retain the relevant request phase, target identity and provider answers outside the repository so recovery conclusions can be independently checked.

8. **Fix-now — The driver does not enforce its evidence-storage boundary.**  
   Location: `m7-run.mjs`, `drive()`.  
   An output directory named `<repo>/..evidence` passes because its relative path starts with `..`, although it remains inside the repository. That can place raw captured evidence in the public checkout. Also, `writeFileSync(..., {mode: 0o600})` does not correct permissions on an existing file; the fixture checks only fresh files. Use path-component containment checks and enforce private permissions on reused outputs. Test an in-repo `..evidence` directory and a pre-existing permissive evidence file.

9. **Fix-now — The SECURITY ownership fix still permits alert suppression by changing the owner.**  
   Location: `share-check-alert.py`, `ours()`.  
   A Brain writer can change a genuinely wrapper-filed task’s `owner` away from `ben` while retaining its ID, source, kind, title, blocking flag and open status. Every ownership check still passes, so the wrapper reports “already open,” although the item no longer meets the Ben-owned alert condition. Require the expected owner before counting an item as covering the alert, and test this mutation. The supplied fix closes forged-new-item suppression, but not this existing-item case.

10. **Fix-now — The required verification evidence is incomplete at the reviewed heads.**  
    Location: supplied test evidence and fixtures.  
    The expanded fixtures are useful, but omit the counterexamples above; the timeout fixture never completes late. The full studio-os suite was run at `6ce50d9`, whereas the reviewed wrapper is at `0d3e546`. Add the relevant regression fixtures and rerun the required repository checks at the final submitted heads. Independent `/verify` remains a subsequent gate.

The r1 disposition is:

| r1 item | Recheck result |
|---|---|
| 1 — approval prechecks | Original inconclusive-precheck paths addressed; uncertain outcomes remain finding 6. |
| 2 — refusal classification | Narrower classifiers addressed; E2 attribution remains finding 2. |
| 3 — valid captured requests | Partially addressed; findings 2 and 3 remain. |
| 4 — canary preparation/cleanup | B9 improved; B3/B4 remain finding 1. |
| 5 — acceptance and timeout handling | Partially addressed; findings 4–6 remain. |
| 6 — immutable first capture | Addressed on the supplied code. |
| 7 — D1 containment | Addressed: current anchor, merged PR and approval identity are checked. |
| 8 — complete INV inspection | Addressed on the supplied code: bounded pagination and failed-inspection handling. |
| 9 — retained evidence | Partially addressed; findings 7 and 8 remain. |
| 10 — Brain availability every run | Addressed on the supplied code and outage fixtures. |
| 11 — state-loss deduplication | Intentional behavior change; refinement gap below. |
| 12 — fixtures and final-head checks | Improved but incomplete; finding 10. |
| 13 — size drift | Still open; drift below. |
| 14 — unrelated N1 deletions | Cleared on the supplied merge-base stat; no independent diff inspection. |

**Refinement gap — B5/B6 cannot perform their specified experiments.** Returning `not run` is the correct containment behavior when capture is unavailable. This does not block implementing safe responder behavior, but it keeps Stage B’s real-build approval closed until the card defines and authorizes an achievable experiment.

**Refinement gap — State loss now deliberately sacrifices deduplication and later resolution.** The security change prefers a duplicate alert over trusting caller-settable provenance. That is a defensible tradeoff, but it does not satisfy r1 #11’s original requirement: an orphaned item cannot subsequently be identified and resolved. Record the changed acceptance condition explicitly rather than marking the original requirement met.

**Drift — The recorded size stop remains unresolved.** The supplied refinement says, “if code passes 200 lines the build stops and is re-split.” A forced justification under the studio’s general size gate does not itself amend that card-specific condition. The internal Step A/Step B division needs a compliant re-cut or Ben’s identified acceptance of the departure.

**What it means:** The supplied evidence supports that the reported fake tests passed and that several original failure paths were corrected. It does **not** yet establish Step A’s required safe recovery, faithful permission experiments, complete evidence or dependable alert coverage. Nothing here approves live execution, Visit 3, Stage B approval or timer activation.

fix-now count: 10