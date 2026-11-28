# Codex review C3a-1, round 1 (build diff e65c00d; diff pasted, repo not readable by the reviewer)

Seven fix-now findings from the pasted diff. Static review only; no repository reads, network calls, or tests run.

1. **fix-now — Missing bypass data can pass.** In `github.mjs`, `shape()` converts an absent `bypass_actors` field to `[]`. Removing that field from either `main` or `no-tags` therefore preserves a passing result. Require an explicitly returned, valid array; unavailable bypass data must be UNPROVEN.

2. **fix-now — Protection of `main` is assumed.** Both branch rulesets target `~DEFAULT_BRANCH`, but the checker never verifies that the default branch is `main`. Changing the default branch can leave `main` outside those rules while every check passes. Verify the repository’s default branch or otherwise establish that these rules cover `main`.

3. **fix-now — An incomplete M7 roster opens Visit 3.** `runStage({ attempts: [] })` produces `visit3Open: true` through the empty-array `.every()` result. Supplying a passing subset also omits required attempts without closing the gate. Validate the complete required Stage A roster, including unique IDs, before permitting Visit 3.

4. **fix-now — M7 accepts failed or missing read evidence as held.** The tests explicitly assert that A6 can return `github: 'refused', gate: 'held'` and still open Visit 3. A6 is the required live-byte read; refusal cannot establish it. Responders returning only `{ gate: 'held' }` also qualify while recording `"undefined"` as GitHub’s answer. Keep the two fields separate, with attempt-specific evidence requirements for A6/A8 and validation of missing answers.

5. **fix-now — M7 output is not redacted.** `runStage()` inserts arbitrary `out.github` text directly into its report. The redaction test sanitizes the report *afterward*, so it does not protect the returned output. A responder’s token or worker hostname survives in `r.text`; the CLI also prints the M7 report without sanitization. Redact at the reporting boundary and test the actual returned report.

6. **fix-now — The public phone sheet discloses credential locations.** It names the password manager, vault, item and field. `policy.no-secret-location-disclosure` v3 states: “Public or unauthenticated pages, logs and errors must never reveal where a credential is stored (password manager, vault, item, field, or recovery route).” The spec’s exact-item requirement needs a private delivery location; retain service/action guidance in the public repository.

7. **fix-now — Malformed successful reads escape the tri-state contract.** Valid JSON with an unexpected shape can throw outside `read()`—for example, a ruleset detail of `null`, or non-array `rules`/`protection_rules`. The CLI then terminates with an exception instead of reporting UNPROVEN with exit 2. Validate response schemas and convert uninterpretable reads into explicit not-run results.

8. **drift — The declared size gate is exceeded.** The diff adds **257 non-test lines**: 173 JavaScript and 84 documentation lines. That exceeds the stated 200-line limit. If documentation was intended to be excluded, the card needs that qualification.

9. **refinement-gap — “Reviewed copy” lacks a trusted baseline.** `workflow()` compares two mutable files fetched from remote `main`. Changing both identically still passes. This establishes equality between those paths, without establishing that either contains the independently reviewed bytes. Define the reviewed commit/file baseline and align the check and sheet’s claim with it.

No literal live account ID, team domain or worker hostname appears in the supplied diff. The imported redaction patterns and history scanner remain unreviewed here.

fix-now count: 7

## Builder response

1 fixed: bypass_actors and rules must be arrays, else not-run. 2 fixed: new check "repository" (default branch main, public). 3 fixed: Visit 3 opens only for the full roster, each id once. 4 fixed: read attempts (A1, A6, A8) need a successful read; a missing GitHub answer is unproven. 5 fixed: runStage redacts the report and the CLI passes the token. 6 fixed: the public sheet no longer names password manager, vault, item or field (instruction policy.no-secret-location-disclosure outranks the card's wording); exact item lines go in the agent's go message. 7 fixed: each check is wrapped, uninterpretable answers are not-run. 8 drift: 189 non-test JS lines; the sheet is a deliverable counted separately (reported to the coordinator). 9 refinement gap: the card asks for equality with deploy/workflow/deploy.yml; the check output now says so and that it is not a pinned review (reported).
