# Codex review r2 (narrowed recheck) -- REFINE-C1a.md

Reviewer: Codex, codex exec --sandbox read-only, 2026-11-26. Scope: round-1 findings, the diff since r1 (commit after a06a7cd), consequential effects; plan 2.2 and 2.6 pasted. Files pasted into the prompt (Codex shell sandbox cannot start on the c-box).

Rounds: r1 open fix-now 2 -> r2 open fix-now 0.

Open fix-now findings: **0**. The revised refinement resolves round 1; implementation and live-provider proof remain pending.

1. **Note — Renewal finding resolved.** Outcome 6a explicitly covers renewal before and after expiry, existing cookies, reopening the original link, observing changed expiry, and revocation remaining final. Each has required fixture evidence.

2. **Note — Delayed/overlapping-read finding resolved.** Freshness starts at read initiation. Results aged 30 seconds cannot authorize their pending request or populate the cache. Ordered writes and refusal tombstones prevent older positive results from replacing newer refusals. Expiring a tombstone cannot resurrect an older result: that result will already exceed its own freshness deadline.

3. **Note — Malformed-registry criteria resolved.** The shared contract defines required fields, accepted types, and flag values, and distinguishes legitimate absence (403) from malformed or unavailable state (503). No consequential authorization gap identified.

4. **Note — Fixed-error-response testing resolved.** Exact body and header assertions across refusal cases, including sensitive-looking exception messages, address the deny-word scan’s limitation.

5. **Note — Existing deviations remain acceptable.** Live authoritative-read behavior is explicitly unproven until C3b/C7. Nothing changed weakens §2.6’s generation lock, closed-state refusal, or restore sequence. Tombstone handling must satisfy Outcome 6a’s renewal fixtures as well as the ordering fixtures; the refinement already requires both behaviors.

Ready to build: yes
