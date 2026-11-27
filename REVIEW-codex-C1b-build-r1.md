# Codex review of the C1b build, round 1

Reviewer: Codex, `codex exec --sandbox read-only`, 2026-11-26. Input: REFINE-C1b.md, diff main..c1b @88fa4cc (src, schema, test, scripts, package.json, README), C1a gate-auth.mjs, fake registry, npm test output (58/58). Fix-now open: 6; refinement gap: 1.

The evidence does **not** show C1b’s Outcome is met. The 58 passing tests support much of the implementation, but several contract violations and fixture gaps remain. Open counting is correctly disabled by default; its existing decision hold also keeps the card open.

1. **Fix-now — pointer validation accepts malformed pointers.**  
   In `src/serve.mjs`, `VERSION.test()` coerces values to strings: `VERSION.test(undefined)` and `VERSION.test(1)` both pass. For example, `{"current":"1","seq":1}` incorrectly passes despite missing `previous`, and can redirect to a readable release instead of returning the incomplete page. Require string types before testing both version fields. Add missing-field and non-string cases. **Reason:** violates Outcome 1’s malformed-pointer behavior and the shared KV contract.

2. **Fix-now — a current-manifest read error skips the required fallback.**  
   If `releases.get()` throws while reading the current manifest, execution jumps to `serve()`’s outer catch and returns 503 without trying a readable previous manifest. The existing fallback test covers a missing manifest, while the error test makes every KV read fail. Catch manifest-read failures at the individual lookup and test a current-only failure with a readable previous release. **Reason:** Outcome 1 explicitly requires fallback when current is unreadable.

3. **Fix-now — stats use authorization-completion time, not request-arrival time.**  
   `counter.entry()` and `counter.link()` call `now()` after C1a finishes authorization. A registry read spanning midnight therefore assigns the event to the wrong UTC day and records the wrong `last_seen`. The supplied boundary test delays the stats write, not authorization. Capture the arrival instant at the outer request boundary and pass it to counting; test authorization held across midnight. **Reason:** directly violates Outcome 8’s timestamp requirement.

4. **Fix-now — the content-type table exposes inherited properties.**  
   `TYPES[extension]` uses a normal object without an own-property check. An unknown extension such as `.constructor` resolves to the inherited `Object` constructor rather than `application/octet-stream`. Use a `Map`, a null-prototype object, or an own-property check, and add this case. **Reason:** violates Outcome 5’s fixed extension-table contract. This is a MIME correctness defect; the pasted evidence does not establish an execution bypass.

5. **Fix-now — the hostile fixture does not exercise actual counting under both rules.**  
   The harness constructs only `openRule: 'plan'`. Its reported `fetch-site` counts come from calling `isOpen()` while logging requests; `env.counted` is never inspected. Thus the report presents predicate results as counter results. Run the production composition under each rule and assert actual stats writes, distinguishing the initial open from release-made navigation. **Reason:** Outcome 10 explicitly requires both configurations and the stats fake’s observed counts.

6. **Fix-now — receiver instrumentation and positive-control reporting overstate coverage.**  
   Three related defects affect Outcome 10:
   
   - `secureConnection` logs completed TLS handshakes, not all TCP connections. Connections that end before TLS completion are invisible, despite the required TCP connection log.
   - The preconnect control succeeds on a DNS lookup alone; the STUN control likewise succeeds on a lookup without requiring a UDP packet. Those observations establish DNS activity, not transport receiver liveness.
   - `ctlNote(c.dnsPrefetch, h.dns.length)` treats any hostile DNS lookup as evidence for the speculative-DNS channel. Chromium’s STUN lookup therefore suppresses the required “unproven” qualification for its inactive dns-prefetch control.
   
   Record TCP acceptance, distinguish DNS/TCP/TLS/UDP controls, and report each channel separately. **Reason:** the fixture is part of the delivered Outcome, and its current observations do not support all its coverage claims.

7. **Refinement gap — preview counting needs a release-origin spoofing test.**  
   Preview counting depends solely on `User-Agent`, without a Fetch Metadata restriction, and remains enabled while opens are held. If an engine permits a release’s same-origin `fetch()` to supply a preview-looking `User-Agent`, that cookie-authorized request records a preview. The fixture never attempts this, so browser reachability remains **unproven here**. Probe it in both engines; a successful write becomes fix-now under M6(iii). If preventing it changes genuine-preview semantics, return that conflict for a decision. **Reason:** the refinement addresses release-made document navigation but misses this separate potential stats-write path.

8. **Later — Workers CPU capacity belongs to C3b, with consequences for C6.**  
   The local 25 MiB measurement raises a credible capacity concern, but no live Worker is delivered here. C3b should measure both the adopted app’s largest file and the proposed cap; C6 must consume the resulting publishing limit. **Reason:** real deployment risk, explicitly assigned to later cards. Keep mandatory digest checking.

9. **Note — the existing holds and merge prerequisites remain distinct.**  
   `OPEN_RULE` unset correctly disables opens; neither tested alternative is Ben’s decision. STUN, speculative connections, and navigation are expressly named residuals, so their occurrence alone is not a new C1b blocker. The pasted bundle contains no `/verify` result, and this review performed no execution. No material implementation drift beyond the planned machinery is established.

After the fixes, the evidence needs focused regression tests and a corrected, passing two-engine report. Full card closure still requires resolution of the existing open-counting hold.

Ready to merge: no
