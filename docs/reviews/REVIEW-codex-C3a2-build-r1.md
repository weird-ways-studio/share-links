The fake-only Outcome is not yet demonstrated. The supplied logs report 30/30 targeted tests and 252/252 overall, but these cases remain uncovered.

1. **Fix-now — running tunnels can be falsely treated as resolved.**  
   In `collectLaunchers()`, `units.has(unit)` causes a running cloudflared process to be skipped. Its actual arguments are never compared with the inspected unit. A unit can currently name `/safe.yml` while its running process still uses `/other.yml`, or uses `--token`; the checker scans `/safe.yml` and can pass.

   Cgroup membership establishes which service contains the process, not its current configuration or environment. The builder’s “stricter, not weaker” claim is therefore unsupported. Keep unverifiable processes `not-run` without revisiting the refused environment-read route. Add a fixture where unit configuration and running arguments differ.

2. **Fix-now — incomplete tunnel collection can pass.**  
   The collector ignores the exit statuses of both listing commands. If `list-unit-files` fails while `list-units` succeeds, the surviving names can produce a passing inventory that omits installed services. Similarly, the linger catch treats permission failures as absence, and `/proc` read failures silently omit processes.

   Check each collection operation separately. An incomplete inventory must remain unproven; distinguish a genuinely vanished process from an unreadable one. Add collector-level fixtures—the current tests exercise the parser and resolver, not these collection failures.

3. **Fix-now — probe response size is unbounded.**  
   `probe()` calls `r.arrayBuffer()` without a byte limit, then retains response strings. A discovered endpoint can exhaust memory or leave the checker waiting indefinitely. This also misses design v4’s explicit “bounded size” requirement for digest recognition.

   Add bounded response reading and cancellation, with a request deadline. Oversized or unfinished responses must produce an unproven result without including their contents. Test both oversized and stalled responses.

4. **Fix-now — M10 skips some public response bodies and can report pass.**  
   `if (c !== 'app') bodies.push(...)` excludes every body classified as app bytes. For example, a gate response of `200` containing “check the 1Password vault” fails the probe row, while clean dashboard responses allow the public-error-text row to pass.

   The reviewed design requires scanning **every probe response body**. Scan all bounded bodies independently of refusal/app classification. Add a fixture asserting both failures, including a recognised release body returned under an error status.

5. **Fix-now — empty pagination bypasses required consistency validation.**  
   In `api().list()`, the empty-list early return occurs before checking `i.per_page === PER`. Thus an answer with zero rows, `page: 1`, `total_count: 0`, `total_pages: 0` or `1`, and `per_page: 0` passes the domains/zones checks.

   Validate the requested page size before accepting the empty-list exception. Add mutations for zero and incorrect positive `per_page` values.

6. **Fix-now — the tool-only deployment branch appears after deployment approval.**  
   `GITHUB-SETTINGS.md` step 4 instructs Ben to approve deployment; step 5 then says tool-only changes should skip steps 3–4 and reject instead. Someone following the instructions sequentially encounters the exception after taking the action it prohibits.

   Put the tool-only branch immediately after merging, before the checker/deployment steps. Each branch should lead directly to its own action and completion state.

7. **Drift — implementation exceeds the card’s code bound.**  
   The builder reports 233 nonblank, non-comment production JavaScript lines against the card’s maximum of 200. The additional safeguards explain the growth, but do not settle acceptance. Ben must decide cut or keep; this review supplies no such approval.

The explicit `not-run` rows for aliases, real asset paths and release readers correctly preserve the reviewed boundary for later cards. Live proof remains outside this review. No independent `/verify` result was supplied.

fix-now count: 6
## Builder response (commit after 732a457)

1 fixed: a running cloudflared process is a launcher only when it runs in an inspected unit (cgroup) AND its own argument
vector equals that unit's ExecStart; it is then resolved from its own arguments; otherwise unresolved (not-run). Its
environment is still never read (a studio hook refused that); the remaining residual (an Environment= edit applied with
daemon-reload but no restart) is stated in the collector's comment. 2 fixed: each listing's exit status is checked; the
linger list, the process list and each process entry distinguish vanished (ENOENT/ESRCH) from unreadable; collector is
injectable and has its own fixtures. 3 fixed: bounded read (256 KiB) with an abort deadline (10 s, injectable); oversized
and stalled answers are unreadable. 4 fixed: every bounded probe body is scanned, app-classified or not. 5 fixed: the
empty-list exception requires the requested per_page. 6 fixed: the tool-only branch is step 2a, straight after the merge.
7 drift: now 251 code lines (207 + 44); for Ben (cut or keep).
