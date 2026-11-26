# Codex review r1 -- REFINE-C1a.md

Reviewer: Codex (other model family), codex exec --sandbox read-only, 2026-11-26. Files pasted into the prompt (the Codex shell sandbox cannot start on the c-box: bwrap loopback error). Scope: REFINE-C1a.md @a06a7cd against PLAN-ac2d3da0.md v4.

Open fix-now after this round: 2.

C1a covers most of the authorization scope, but two evidence gaps should be closed before building. This is a review of the refinement, not proof of an implementation.

1. **Fix-now — Include renewal in the authorization contract and fixtures.**  
   Outcome 5 covers expiry, but nothing explicitly proves plan §2.2.4: changing only the registry expiry restores access through the existing cookie or original link, including after expiry. This contract affects C4 and belongs in C1a even though C4 performs the writes.

   Add fake-registry tests for renewal before expiry, renewal after expiry, reopening the same link, and eventual observation of the new expiry after any positive cache expires. Also prove that extending a revoked row’s expiry never restores access. **Reason:** the current fixtures could pass while the promised renewal behavior remains broken.

2. **Fix-now — Define and test cache age across delayed and overlapping reads.**  
   Outcome 4 repeats “from the read,” but its fixtures exercise only instantaneous reads. A read can obtain an allowed snapshot, remain in flight while Ben revokes or pauses, then return late. Starting a fresh 30-second TTL on completion could extend access beyond the intended bound. An older response could also overwrite a newer refusal.

   Anchor the freshness deadline conservatively to read initiation, or an equally reliable snapshot time. Test delayed completion and out-of-order responses, including revoke, pause and `closed`. An authorization result already outside its freshness bound must not authorize the pending request or populate a fresh cache entry. **Reason:** ordinary asynchronous completion can otherwise defeat the stated revocation bound without a sliding cache.

3. **Note — Make malformed-registry acceptance criteria explicit.**  
   Outcomes 6–7 correctly require refusal for unexpected shapes. Specify the shared row contract and representative fixtures: missing state/app/link data, invalid expiry, invalid generation, and missing or invalid revocation/pause/closed values. Distinguish legitimate “not found” from an unavailable or malformed registry response.  
   **Reason:** this is already required by the Outcome; concrete criteria will prevent permissive JavaScript coercion and give C4 an unambiguous write contract.

4. **Note — Test fixed error responses directly.**  
   Keep the deny-word scan, but also assert the exact approved 403 and 503 bodies and required headers across refusal cases, including exceptions containing sensitive-looking diagnostic text.  
   **Reason:** a deny-word list alone cannot establish that a credential location is absent; an item title or location can contain none of those words. The fixed-response design itself is appropriate.

5. **Note — The listed deviations are acceptable within the stated boundaries.**  
   The 400-day cookie value matches the plan. Hashing the canonical token string is sound if minting and lookup share that exact contract; the helper must use cryptographically secure randomness. Per-app and global pause implement the intended control, and refusing duplicate matching cookies removes ambiguity. Deferring replication configuration to C2 is appropriate, provided authoritative-read behavior remains pending live proof rather than being claimed from the D1-shaped fake.

The remaining scope is appropriately covered: hash-only lookup/storage, cookie attributes and app equality, expiry on cached requests, generation mismatch, pause, and fail-closed responses. Serving, containment headers, stats, provider behavior and the live restore drill remain correctly assigned to later cards. No additional architecture-level threat needs to be imported into C1a.

Ready to build: no
