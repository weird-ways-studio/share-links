The round-3 fix is resolved, but its accompanying removal creates another false-PASS path. Round 4 is not aligned.

1. **Resolved — running processes no longer inherit an inferred environment.**  
   Every discovered running cloudflared process now gets `env: null`. `tunnelCheck` holds the row as not-run unless it finds a hostname or an unreadable config. Neither current file timestamps nor removed drop-ins can make that process pass. The replacement fixture checks this invariant; the misleading inference comment is gone.

2. **Fix-now — removing manager-environment checks lets non-running launchers falsely pass.**  
   The diff removes both `MANAGER_CONF` inspection and the fixture for `DefaultEnvironment=TUNNEL_TOKEN=x`.

   Consider an inactive system service whose `ExecStart` names cloudflared and a clean YAML file. Its unit-level `Environment` is empty, but the manager supplies `TUNNEL_TOKEN` through `DefaultEnvironment`. With no running cloudflared process, nothing adds the new `env: null` launcher. The service launcher can therefore have `env: []`, no environment files, clean unit text and clean YAML; `held` stays null and the row passes.

   **Reason:** the collector claims a resolved inventory without establishing this configured launcher’s effective environment. Making every *running* tunnel unresolved does not cover configured services that are stopped. Keep those launchers unresolved when manager-provided environment cannot be established through an authorized route, and cover this counterexample without revisiting the refused process-environment read.

3. **Resolved — known hostname findings survive incomplete inventory.**  
   The checker now continues scanning available configs despite `others`, unknown environment or an earlier unreadable config. A discovered hostname produces urgent fail. The added unresolved-inventory fixture supports that behavior.

4. **Drift — production code remains above the card’s bound.**  
   The builder reports 251 lines against 200. No cut-or-keep approval is supplied.

**What it means:** the pasted output reports 31/31 targeted and 253/253 overall tests passing. I ran no commands or network requests. Those fixtures do not cover the non-running launcher counterexample, and no independent `/verify` result was supplied. This is the final permitted round; the submission remains unaligned, with the fix-now finding and drift requiring the stop-and-decision route.

fix-now count: 1
## Builder response -- review STOPPED (instruction.review-rounds-until-aligned)

Round 4 left 1 fix-now, as many as round 3, and four rounds have run: both stop conditions. The open finding goes to Ben
with the drift. The builder applied a fail-closed fix after this round, which is UNREVIEWED: whenever any tunnel launcher
exists, the tunnel row is not-run ("a tunnel's process and service-manager environment are not read here"), because the
manager environment (DefaultEnvironment, `systemctl set-environment`) reaches stopped services too and is not read. The
row can now never pass on a machine with a tunnel; it still fails, urgent, when a share hostname is found in any config
or unit it can locate. A pass needs an authorised route to the environments (reading them was refused by a studio hook):
Ben's call, together with cut-or-keep on the size drift.
