Not ready for Defined. Three fix-now findings remain, plus the tunnel-inventory refinement gap. This recheck uses only the pasted material.

1. **Fix-now — R1 #1 partially resolved: pagination needs consistency checks.**  
   Removing “newest N” and making bounds return UNPROVEN resolves deliberate truncation. However, integer metadata and “pages read equal `total_pages`” do not establish completeness. A repeated page, a response whose `page` differs from the requested page, or inconsistent totals can still satisfy the stated rule.

   **Required change:** validate requested versus returned page, valid ranges, consistent totals, and collected membership/counts. Inconsistency must produce unreadable/not-run. Add fixtures for repeated pages, wrong page numbers, and contradictory totals.

2. **Fix-now — R1 #2 partially resolved: empty version results still lack an acceptance rule.**  
   The required field types address the missing/null/mistyped cases. But an empty versions array satisfies the new schema, and the design names an empty-list fixture without specifying its expected result. It could therefore produce zero version targets while its discovery row passes.

   **Required change:** explicitly make an empty version list unreadable/not-run unless evidence establishes that it legitimately represents complete coverage for that script. Assert the resulting row state in the fixture.

3. **Resolved — R1 #3, formerly fix-now: aliases remain explicitly unproven.**  
   The dedicated not-run row prevents the preview flag from being presented as complete alias coverage. Requiring C3b evidence before changing that result is an honest boundary.

4. **Fix-now — R1 #4 partially resolved: dashboard redirects still use status as evidence of no app bytes.**  
   Separating sample paths from trusted real asset paths resolves the path-coverage issue. Applying recognized refusals to version hosts also improves coverage. However, dashboard acceptance explicitly says “body … non-app, i.e. status 302 only.” A response can contain app bytes while returning 302 with an otherwise acceptable Access location. That contradicts “Status alone never passes.”

   **Required change:** define and validate the dashboard response-body condition independently of status and location. Until that condition is established, report coverage as unproven. Add a mutation returning actual asset bytes with 302 and a valid Access location; it must fail and carry urgency when unauthorized app bytes are established.

5. **Resolved — R1 #5, formerly fix-now: manifest membership is compared.**  
   Exact comparison of version, complete path membership, hashes and sizes closes the added-file hole. Verifying served bytes then checks the files themselves. Keeping the CLI row not-run until its inputs and live source exist avoids overstating current coverage.

6. **Resolved — R1 #6, formerly refinement gap: filing responsibility is named.**  
   C3b’s daily timer owns filing, including non-zero exits, crashes and missing output. Fixed urgency metadata provides a suitable handoff without adding a Brain client here. This establishes responsibility; it does not claim delivery is already proven.

7. **Resolved — R1 #7, formerly refinement gap: diagnostics have a concrete output boundary.**  
   Constructing outputs from fixed strings and counts addresses unexpected identifiers directly. Testing returned text and serialized rows covers the previously identified leak surfaces; redaction remains a secondary defense.

8. **Refinement gap — R1 #8 partially resolved: the new inventory is still not authoritative.**  
   Reading unit-referenced paths fixes the named outside-directory case. But scanning the two listed unit directories does not establish the effective systemd configuration: vendor units, drop-ins, and wrapper or environment-based launch arguments can supply another active config.

   **Required change:** establish the effective launcher/config inventory, including relevant fragments and drop-ins. Unresolved launch indirection or uncovered launch mechanisms must make completeness UNPROVEN. Add fixtures for a vendor unit, a drop-in changing the config, and an unresolved wrapper.

9. **Resolved — R1 #9, formerly refinement gap: acceptance boundaries are explicit.**  
   The stated card annotation supplies phase-specific bindings and the dashboard set’s authority. Separate observability, logpush and error-text rows, with label checks assigned elsewhere, avoid claiming all of M10 passed.

fix-now count: 3  
Ready to mark Defined: no