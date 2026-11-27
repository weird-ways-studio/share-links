# Codex review of the C1b build, round 2 (narrowed recheck)

Reviewer: Codex, `codex exec --sandbox read-only`, 2026-11-26. Input: build r1 review, diff da465f1~1..d16e8d6 (src, test, REFINE), current serve/stats/gate, npm test (61/61). Fix-now open: 1 (down from 6); refinement gap resolved.

The six r1 defects have targeted fixes, and the preview-spoofing gap is addressed in the tested flows. One **fix-now** remains in the revised fixture report: it claims agreement between configurations beyond what its checks establish.

1. **Note — r1 pointer validation resolved.** `isVersion()` requires strings, and the added tests cover missing and non-string fields. **Reason:** malformed pointers now fail validation without coercion.

2. **Note — r1 manifest fallback resolved.** Each manifest lookup catches its own read failure. The regression test exercises a failing current manifest with a readable previous manifest. **Reason:** the required fallback remains reachable after a current-only KV error.

3. **Note — r1 arrival timestamp resolved.** The outer request handler captures `t` before authorization and passes it to both counting paths. The new test holds authorization across midnight. **Reason:** UTC day and event time now derive from arrival.

4. **Note — r1 inherited MIME properties resolved.** The `Map` lookup cannot expose object-prototype properties, and the added cases verify the fallback type. **Reason:** unknown extensions receive `application/octet-stream`.

5. **Note — r1 actual counting under both rules resolved.** The fixture creates the production composition for each rule, observes `stats.add()` writes, and asserts two opens versus one in both engines. **Reason:** these are counter observations rather than predicate-derived estimates.

6. **Fix-now — r1 instrumentation is corrected, but the revised report still overstates comparison coverage.** TCP acceptance is now logged separately from TLS completion; preconnect and STUN controls require the relevant transport observation; speculative DNS has its own qualification. However, the report says the second configuration “agreed on every channel unless noted,” while `summary()` compares only HTTP count, cookie visibility, service-worker result, and studio paths. It does **not** compare DNS-prefetch observations, preconnect DNS/TLS, TCP accepts, STUN observations, or preview-spoof header behavior. Those second-run observations are also omitted from the report. **Reason:** Outcome 10’s corrected report must distinguish observed agreement from unchecked agreement. Report each run separately, compare every claimed channel with suitable normalization, or explicitly limit the agreement statement to the fields checked.

7. **Note — r1 refinement gap resolved for the tested release-origin spoof.** The evidence shows WebKit accepts the spoofed User-Agent, while the new Fetch Metadata restriction prevents preview writes. Both configurations assert zero previews in both engines; unit tests also cover the link and cookie paths. **Reason:** the identified reachable write has a targeted guard and browser evidence. The statement that *no genuine preview fetcher* sends Fetch Metadata remains an unsupported compatibility claim; the supplied tests establish narrower behavior.

The supplied test output reports **61 passed, zero failed or skipped**. I performed no execution. No additional fix-now code defect or material drift is established by this narrowed review.

What it means: fix the report’s unsupported agreement claim before advancing to independent `/verify` and merge. The held open-counting decision remains separate and does not drive this verdict.

Ready to merge: no
