Two fix-now findings remain. The recheck is not aligned.

1. **Fix-now — matching arguments still does not prove the running environment.**  
   `collectLaunchers()` assigns `u.base` from the unit’s **current** definition to a running process whose arguments match. As the new comment acknowledges, a process can retain `TUNNEL_TOKEN` after that variable is removed from the unit and `daemon-reload` runs without a restart. The checker then sees clean environment keys, scans the named YAML and can pass while the running tunnel uses the token.

   This leaves round-1 finding 1 unresolved. Documenting the residual does not establish the inventory. Keep the process `not-run` when its effective configuration cannot be established through an authorized route; do not revisit the refused environment read. Add a fixture for unchanged arguments with an unverifiable running environment.

2. **Fix-now — system and user units overwrite each other in the resolver.**  
   `units.set(u.Id, ...)` keys both managers by unit name alone. The user-manager entry overwrites a system-manager entry with the same name; the process lookup also uses only the cgroup’s terminal service name.

   A concrete continuation of round-1 finding 1:
   - System `t.service` currently names `/safe.yml`, but its running process still names `relative.yml`.
   - User `t.service` names `relative.yml` under a different working directory.
   - The system process matches the user entry and is resolved using the user’s directory.

   The checker can scan both current definitions and miss the running system process’s configuration. Preserve manager identity in collection and cgroup matching; unmatched processes must remain `not-run`. Add a fixture with distinct system/user definitions sharing one unit name.

The other round-1 findings are addressed in the supplied code:

| Finding | Recheck result |
|---|---|
| 2 — incomplete collection | Separate listing statuses are checked; unreadable process and linger entries leave inventory unproven. |
| 3 — unbounded probes | Reads have a 256 KiB limit and deadline; oversized and stalled responses become unknown/unreadable. |
| 4 — skipped bodies | Every successfully bounded body reaches the scan, including app-classified bodies. The specifically requested recognised-release-body/error-status fixture is not shown in the added tests. |
| 5 — empty pagination | Empty results now require the requested `per_page`. |
| 6 — instruction ordering | The tool-only branch now precedes deployment approval and states its completion point. |

**Drift remains:** the builder reports 251 production code lines against the card’s 200-line bound. No cut-or-keep approval is supplied.

**What it means:** the pasted logs report 31/31 targeted and 253/253 overall tests passing. I ran no commands or network requests. Those results do not cover the two collector cases above, and no independent `/verify` result was supplied. The fake-only Outcome remains unproven.

fix-now count: 2
## Builder response

1 fixed: a running process is resolved only when it is the MainPID of an inspected unit, its arguments equal the unit's
ExecStart, and no unit file or drop-in changed since the unit's ExecMainStartTimestamp (`systemctl --timestamp=unix show`);
a manager config (system.conf, user.conf and their .d directories) that sets any TUNNEL_ variable makes the row not-run.
Otherwise unresolved. The process environment is still never read. 2 fixed: processes are matched by MainPID (unique
across managers), not by unit name; the cgroup read is gone. Fixtures: unchanged arguments with a unit changed after start;
the same unit name in both managers with different definitions; a manager config with a TUNNEL_ variable. Also added the
requested fixture: a recognised release body under a 403 fails both the probe and the error-text rows. Drift: code now 261.
