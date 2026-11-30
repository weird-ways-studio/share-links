<!-- Codex build review r2, share-links build/c3b1-checker-live (checker live shapes; Stage B B1/B2 per-part content), card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. Fix-now: r1 3, r2 0. -->

All three r1 fix-now findings are addressed in the supplied diff.

1. **r1 #1 — resolved:** `inertParts` now requires both captured parts’ SHA-256 values to match the pinned inert bundle before the structural checks pass. Changing executable bytes while retaining the original map fails that check. The added negatives cover that attack and rejection of fixture bytes under the production pins.

2. **r1 #2 — resolved:** the heading regex is replaced with a whole-body digest check, still restricted to version URLs, previews disabled, and HTTP 404. Appended content, truncation and unrelated heading pages are rejected. The existing application-body digest check retains precedence.

3. **r1 #3 — resolved:** `/settings.logpush` must now be boolean. Removing it produces `unreadable`, even with valid `/script-settings` data. The regression test covers the reported case.

No new **fix-now**, **later**, **drift**, or **refinement gap** findings in the supplied delta. Passing the fixture pins through the affected functions is consistent with testing the stricter production defaults.

Independent execution remains unavailable: the shell sandbox failed to initialize; read-only source inspection was rejected because its tool requires approval and this session’s policy is `never`. The reported 395/396 test result, environmental-failure attribution, live results and pinned-digest provenance remain builder-reported.

**What it means:** this static recheck clears the three r1 findings. It does not independently establish the production pins’ contents or replace the required verification gate.

fix-now count: 0