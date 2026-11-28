The refinement needs changes before Defined. The main risks are incomplete discovery and checks that could pass without examining the release actually served. This review uses only the pasted material.

1. **Fix-now — Discovery can omit reachable hostnames.**  
   Versions are deliberately limited to “newest N,” and pagination handling is unspecified for the other list calls. An older version URL or an unexpected script beyond the first page could escape inspection. That contradicts M8’s “every hostname” coverage.  
   **Required change:** enumerate complete results, validate pagination, and return UNPROVEN when a bound prevents completion. Add mutations with an unexpected script on page two and a reachable version beyond N.

2. **Fix-now — Response validation stops short of the security-relevant fields.**  
   Checking `success` and array-versus-object shape does not establish that `enabled`, `previews_enabled`, version identifiers, or binding fields exist and have valid types. For example, `{result: {}}` could satisfy the stated object check while a missing preview flag is treated as false.  
   **Required change:** specify required fields and types for each endpoint. Missing, null, or malformed security fields must never pass. Include empty version results and missing pagination information in the fixtures.

3. **Fix-now — Alias coverage rests on an unproven equivalence.**  
   The design substitutes `previews_enabled === false` for discovering or checking aliases, based explicitly on memory. The card nevertheless promises discovery of aliases. Deferring live proof to C3b is reasonable, but the checker needs an honest result when this coverage remains unknown.  
   **Required change:** define how alias exposure is conclusively covered. Until that condition is established, report alias coverage as UNPROVEN rather than treating the preview flag alone as complete discovery.

4. **Fix-now — Probe success would overstate coverage.**  
   The fixed `/a/hello/v/1/index.html` path need not be a real asset. A gate could refuse these sample paths while serving an actual release path without authorization. Also, “a version preview URL … must not answer 200” is weaker than the earlier byte-exact refusal rules: app bytes served with another status still violate M8.  
   **Required change:** distinguish sample-path checks from real-asset coverage. Require trusted actual asset paths for the latter, or report that coverage as not-run until C7 supplies them. Apply exact permitted response rules to version URLs too; status alone cannot establish absence of app bytes.

5. **Fix-now — The digest function does not compare the served manifest.**  
   Hashing every file named in the publisher’s record detects changes to those files, but it does not detect a served manifest that adds another path while preserving the original version and files. That can pass the proposed function despite manifest drift—the condition section 2.3.5 says it detects.  
   **Required change:** compare the served manifest’s complete relevant contents with the trusted publisher record, including file membership, then verify served bytes. Test an added hostile file with the original version and original file hashes unchanged.

6. **Refinement gap — “Urgent Ben item” has no defined delivery responsibility.**  
   Returning `fail "urgent Ben item: pause the app"` produces text; it does not establish that an item was filed. The stated outcome leaves the responsible agent or consumer unspecified.  
   **Required change:** name who files the item, what evidence accompanies it, and how filing failure is represented. This can use an injected handoff in fixtures; it does not require adding a Brain client or timer to this card.

7. **Refinement gap — The no-identifier output guarantee needs a concrete boundary.**  
   The listed redactions cover known inputs and particular hostname shapes. They do not inherently cover an unexpected custom domain or an Access team hostname. Discovery failure paths are precisely where unexpected identifiers may appear.  
   **Required change:** specify that diagnostics never echo remote names, URLs, response bodies, exception messages, or local file contents. Test unexpected custom domains, redirect locations, and thrown errors across every returned output surface, including rows if callers can serialize them.

8. **Refinement gap — Tunnel-config coverage is not established.**  
   Scanning two directories and caller-supplied paths does not establish that these are all configurations used by the c-box. Finding one clean file could therefore produce a pass while another active configuration remains unchecked.  
   **Required change:** identify the authoritative configuration inventory or launcher sources, and make incomplete inventory UNPROVEN. Include an active configuration outside the default directories in the fixtures.

9. **Refinement gap — The card and intended design describe different acceptance boundaries.**  
   Outcome 1 requires bindings exactly `{registry, stats, releases}`, while the intended design correctly distinguishes inert and live phases and adds dashboard bindings. M10 also includes observability and label checks that this design does not implement.  
   **Required change:** make the phase-specific binding expectations explicit in the card, identify the authority for the dashboard set, and map which M10 portions this card checks versus those established elsewhere. A passing error-word scan must not imply all of M10 passed.

Interpretation 1 is reasonable: the cited release-integrity requirement concerns published content, so a deployed Worker-script hash is not a substitute. Phase-specific expectations are also appropriate; they need to appear consistently in the refined outcome. Neither warrants unrelated scope expansion.

The fixture-first approach and explicit absence of live evidence are sound. These findings concern what those fixtures must establish and what the checker may honestly report.

fix-now count: 5  
Ready to mark Defined: no