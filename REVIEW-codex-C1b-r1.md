# Codex review of REFINE-C1b.md, round 1

Reviewer: Codex (other model family), `codex exec --sandbox read-only`, 2026-11-26. Input: REFINE-C1b.md @848a344, plan v4 sections 1, 2.1-2.3, 2.8, 2.10, 4, 5 (C1b row), 7, and C1a src/gate-auth.mjs, src/index.mjs pasted verbatim. Fix-now open: 6.

I’ll review only the pasted material and use no tools. I could not check the Brain for open security tasks under that constraint.
The digest check stays mandatory, as the plan requires. I found blocking gaps in the rollback guarantee, stats attribution, and required DNS fixture evidence. I’m checking the version-path contract and C1a integration before giving the verdict.
Six fix-now findings prevent build readiness.

1. **Fix-now — Valid version names can break routing.**  
   The version regex accepts `.` and `..`. A redirect to `/a/app/v/../` normalizes back to `/a/app/`, creating a redirect loop; `.` also loses the intended version segment. This breaks the versioned-path contract in plan 2.3.1–2.3.2. Exclude these names, align C6’s contract, and test both redirect normalization and direct requests.

2. **Fix-now — The rollback guarantee is false.**  
   Serving only `current` and `previous` does not establish that a rolled-back bad release “stops serving at once.” It may remain `previous`, and stale KV pointer reads may continue authorizing it even after both fields change. The restriction also adds pointer-dependent refusals during an otherwise pinned page load. Specify the rollback pointer semantics with C6, test stale reads and pointer changes during loads, and remove the instantaneous-stop claim. Any stronger guarantee needs evidence beyond this KV membership check.

3. **Fix-now — Release-generated navigation can increment opens.**  
   A hostile release can execute `location.replace('/a/<app>/')`. The browser sends the authorized HttpOnly cookie and `Sec-Fetch-Dest: document`, satisfying the proposed open definition. A same-origin popup can do likewise. Consequently, item 8 cannot promise that “every request a release can make” records nothing, as M6(iii) requires. Add these cases to the handler/browser fixture and resolve the conflict between the approved open definition and M6(iii); do not silently narrow the measure. HttpOnly prevents reading the cookie, not using it through browser requests.

4. **Fix-now — Query handling gives contradictory counting rules.**  
   Item 7 says queries are ignored for stats, while item 8 says requests with query strings record nothing. For an authorized document request to `/a/app/?x=1`, ignoring the query would ordinarily produce an open; excluding queried requests would not. Define the exact behavior for unrelated, empty, mixed and duplicate query parameters, including `?s=`. Then test it against section 1’s open definition.

5. **Fix-now — DNS observation is required C1b scope.**  
   Plan 2.3.4 explicitly requires a logging DNS name and a per-browser report of what gets through. Reporting “not instrumented” honestly identifies missing evidence, but does not deliver that requirement or establish which browsers honor the blocking controls. Instrument DNS attempts and report them separately from TCP preconnects and HTTP requests. Deferring this requirement would need an approved scope change; it is not covered by the existing later live-header checks.

6. **Fix-now — Required browser evidence can disappear behind a passing test run.**  
   The current `PLAYWRIGHT_CORE` condition permits the hostile fixture to skip entirely. C1b’s exit must require successful Chromium **and** WebKit runs with their reports; a skipped or unavailable engine leaves that outcome unproven. Also require that no **non-residual** request reaches either the outside server or the studio stand-in. The current assertion explicitly covers only the outside server; arbitrary traffic to the stand-in must not be excused merely because navigation there is an accepted residual.

7. **Note — Digest handling complies with section 7.**  
   Every served file retains serving-time SHA-256 and size verification, with no disable switch or weaker substitute. Choosing `previous` before starting a page load when the current manifest is unavailable is plan 2.3.2’s explicit fallback, not the forbidden digest fallback. Corrupt or missing assets must remain 503 responses without substitution from another version. Node measurements are appropriately identified as local evidence; Workers Free feasibility remains C3b’s responsibility, blocking C7/C8 if it fails.

8. **Note — C1a integration must cover its early returns.**  
   C1a bypasses `serve` for token exchanges, authorization refusals and invalid paths. It also currently accepts methods without checking them, and `index.mjs` receives no execution context. Implement method rejection, response headers and HEAD body removal at the outer request boundary, with request-scoped `waitUntil` wiring. The preview hook must receive the authorized link row and run only after successful authorization. Exercise the production composition in tests, including early returns—not just the serving callback.

9. **Note — Strengthen evidence for exact stats and containment claims.**  
   Add concurrent increments and reversed completion-order tests: counts must not be lost, and `last_seen` must remain the latest open. Capture the event’s UTC day before asynchronous work. Verify that ordinary Safari user agents containing `AppleWebKit` are not classified as previews. For browser probes, establish that the authenticated page and probe script actually ran, that a real cookie was present but unreadable, and that logging receivers work; otherwise silence can produce a false pass. Deriving days active from UTC rows with opens is consistent with the allowed schema.

10. **Later — Range compatibility belongs to C7.**  
    Whole-file 200 responses preserve digest verification and do not themselves violate the supplied serving plan. Whether Beat-em’s actual media flows tolerate them remains an adoption check in C7. Keep that result pending until exercised.

11. **Note — The remaining deviations fit the supplied scope.**  
    The authenticated, uncounted `/version` endpoint supports M1. The additional headers and `Retry-After` introduce no identified conflict. Counting authorized preview fetches at the token-bearing link addresses C1a’s redirect path, provided those fetches never become opens. Publisher retention and frozen local releases remain C6 responsibilities under 2.3.3; this card should not claim to prove them.

Ready to build: no
