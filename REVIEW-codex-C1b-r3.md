# Codex review of REFINE-C1b.md, round 3 (narrowed recheck)

Reviewer: Codex, `codex exec --sandbox read-only`, 2026-11-26. Input: r2 review, diff a7c5473..HEAD of REFINE-C1b.md, the new file, park-and-continue step 2 text. Fix-now open: 2 (down from 4).

Two fix-now items remain: the stats decision and the DNS evidence contract.

1. **Fix-now — R2 finding 3 remains unresolved: calling the stats change provisional does not establish authority.**  
   `instruction.park-and-continue` v3 step 2 applies to “A choice inside the card's scope that can be fully undone, and is not a Ben-gated action”. The refinement acknowledges that the open definition is Ben’s approved product/measure definition, but provides no authority to change it or accept the remaining M6(iii) gap. `playbook.rules` v6, rules.10.3 says: “Each changes only within authority Ben already gave or by his new decision.”

   Reversibility is also unproven: deleting the condition restores future counting, but cannot recover legitimate opens previously excluded; the specified storage retains no evidence for backfilling them. A pending digest entry does not resolve either issue.

   Resolve the definition and M6(iii) exception through the applicable Ben decision before building the affected behavior. Identify legitimate excluded opens explicitly, including user-initiated navigation from another release on the gate. One hostname serving only releases does not establish that such navigation cannot occur. Likewise, “a user tapping the link … is `none`” needs qualification by navigation context.

2. **Note — R2 finding 4 resolved at refinement level: query counting.**  
   The blanket exclusion of query strings is removed. The single predicate makes unrelated parameters irrelevant and distinguishes link requests through the first `s` value. The evidence list now explicitly covers empty queries, unrelated duplicate parameters, mixed parameters, and empty-first versus valid-first duplicate tokens. Implementation must demonstrate those outcomes.

3. **Fix-now — R2 finding 5 partially resolved: DNS observation still needs a mandatory successful control.**  
   Browser-generated controls and explicit limits on Chromium’s modified resolver configuration address substantial parts of the finding. However, the text permits a non-firing control to become “unproven” without clearly requiring **each engine to produce a fresh-name lookup logged by the shim** before its DNS observations count as successful evidence. A shim that loads but observes no browser lookups must not satisfy that requirement.

   Also remove the retained statement “so the whole run stays on the machine.” The later qualification correctly acknowledges that interception does not establish direct-IP confinement or observation of bypassing resolver paths; both claims cannot stand together. Require the per-engine shim-log control, retain channel-specific unproven results, and describe loopback destinations as the fixture’s configured scope.

4. **Note — R2 finding 6 resolved at refinement level: browser completion gate.**  
   C1b now explicitly cannot meet its Outcome or close without passing Chromium and WebKit runs and their committed report, regardless of a surrounding command’s exit status. The development-only skip no longer substitutes for completion evidence.

5. **Note — Remaining changed wording is acceptable.**  
   Pause is now described as bounded revocation, and reload recovery is conditional on pointer visibility. The added query and browser evidence requirements strengthen verification. Mandatory serving-time digest checks remain intact.

Ready to build: no
